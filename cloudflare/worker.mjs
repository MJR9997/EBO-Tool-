import { z } from "zod";
import { Buffer } from "node:buffer";
import { credentials, editable, proposalSchema } from "../shared/schemas.mjs";
import { analyzeReference } from "../shared/references.mjs";
import { requestProposal } from "../shared/assistant.mjs";
import {
  newProject,
  extractTGML,
  previewSVG,
  validateProject,
  exportProject,
  categories,
} from "../server/engineering.mjs";

const err = (message, status = 400) =>
  Object.assign(new Error(message), { status });
const uuid = () => crypto.randomUUID();
const enc = new TextEncoder();
const hex = (buffer) =>
  Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
const unhex = (s) =>
  Uint8Array.from(s.match(/.{2}/g) || [], (v) => parseInt(v, 16));
const hash = async (s) =>
  hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const equal = (a, b) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
async function passwordHash(password, salt, iterations = 100000) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: unhex(salt), iterations },
      key,
      256,
    ),
  );
}
async function jsonBody(req) {
  const length = Number(req.headers.get("Content-Length")) || 0;
  if (length > 18e6) throw err("Project request exceeds 18 MB.", 413);
  const text = await req.text();
  if (text.length > 18e6) throw err("Project request exceeds 18 MB.", 413);
  return JSON.parse(text);
}
function response(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}
function protect(res, isAPI) {
  const h = new Headers(res.headers);
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "same-origin");
  h.set("X-Frame-Options", "SAMEORIGIN");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  h.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; frame-src 'self'; object-src 'none'; worker-src 'self' blob:; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
  );
  if (isAPI) h.set("Cache-Control", "no-store");
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers: h,
  });
}
async function loginSession(env, user, url) {
  const raw = random();
  await env.DB.prepare(
    "INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)",
  )
    .bind(await hash(raw), user.id, Date.now() + 7 * 86400000)
    .run();
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return response({ user: { id: user.id, email: user.email } }, 200, {
    "Set-Cookie": `ebo_session=${raw}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${local ? "" : "; Secure"}`,
  });
}
async function authenticated(req, env) {
  const raw = req.headers
    .get("Cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith("ebo_session="))
    ?.slice(12);
  if (!raw) return null;
  return env.DB.prepare(
    "SELECT u.id,u.email FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.token=? AND s.expires>?",
  )
    .bind(await hash(raw), Date.now())
    .first();
}
async function rateLimit(req, env) {
  const ip = req.headers.get("CF-Connecting-IP") || "local";
  const key = await hash(ip),
    now = Date.now();
  await env.DB.prepare(
    "INSERT INTO auth_attempts(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<? THEN ? ELSE expires END",
  )
    .bind(key, now + 900000, now, now, now + 900000)
    .run();
  const row = await env.DB.prepare(
    "SELECT count FROM auth_attempts WHERE key=?",
  )
    .bind(key)
    .first();
  if (row.count > 30)
    throw err("Too many sign-in attempts. Try again in 15 minutes.", 429);
}
async function loadProject(env, user, id) {
  const row = await env.DB.prepare(
    "SELECT state_key FROM projects WHERE id=? AND user_id=?",
  )
    .bind(id, user.id)
    .first();
  if (!row) throw err("Project not found.", 404);
  const object = await env.FILES.get(row.state_key);
  if (!object)
    throw err(
      "Project storage is unavailable. Contact the administrator.",
      503,
    );
  return object.json();
}
async function saveProject(env, user, p, label) {
  p.updatedAt = new Date().toISOString();
  const body = JSON.stringify(p);
  if (body.length > 18e6)
    throw err(
      "This project exceeds the 18 MB design-state limit. Split the library across projects.",
      413,
    );
  const key = `users/${user.id}/projects/${p.id}/states/${uuid()}.json`;
  await env.FILES.put(key, body, {
    httpMetadata: { contentType: "application/json" },
  });
  try {
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE projects SET name=?,updated_at=?,state_key=? WHERE id=? AND user_id=?",
      ).bind(p.name, p.updatedAt, key, p.id, user.id),
      env.DB.prepare(
        "INSERT INTO revisions(project_id,label,state_key,created_at) VALUES(?,?,?,?)",
      ).bind(p.id, label, key, p.updatedAt),
    ]);
  } catch (e) {
    await env.FILES.delete(key);
    throw e;
  }
  const stale = await env.DB.prepare(
    "SELECT id,state_key FROM revisions WHERE project_id=? ORDER BY id DESC LIMIT -1 OFFSET 50",
  )
    .bind(p.id)
    .all();
  if (stale.results.length) {
    await env.DB.prepare(
      "DELETE FROM revisions WHERE project_id=? AND id NOT IN (SELECT id FROM revisions WHERE project_id=? ORDER BY id DESC LIMIT 50)",
    )
      .bind(p.id, p.id)
      .run();
    await env.FILES.delete(stale.results.map((r) => r.state_key));
  }
  return p;
}
async function fileFor(env, user, projectId, fileId) {
  const file = await env.DB.prepare(
    "SELECT * FROM files WHERE id=? AND user_id=? AND project_id=?",
  )
    .bind(fileId, user.id, projectId)
    .first();
  if (!file) throw err("File not found.", 404);
  return file;
}
function applyDesign(p, body) {
  const changes = editable.parse(body);
  for (const i of changes.instances)
    if (!p.symbols.some((s) => s.id === i.symbolId))
      throw err("Choose a symbol from this project library.");
  const removed = p.instances.filter(
    (i) => !changes.instances.some((n) => n.id === i.id),
  );
  for (const i of removed) {
    const ids = new Set(
      p.points.filter((pt) => pt.tag === i.tag).map((pt) => pt.id),
    );
    changes.points = changes.points.filter((pt) => !ids.has(pt.id));
    changes.rules = changes.rules.filter(
      (r) => !ids.has(r.input) && !ids.has(r.output),
    );
    changes.loops = changes.loops.filter(
      (l) => !ids.has(l.pv) && !ids.has(l.actuator),
    );
  }
  const ids = new Set(changes.instances.map((i) => i.id));
  changes.connections = changes.connections.filter(
    (c) => ids.has(c.from) && ids.has(c.to),
  );
  if (removed.length) changes.sequenceApproved = false;
  return Object.assign(p, changes);
}
async function handle(req, env) {
  const url = new URL(req.url),
    parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent),
    method = req.method;
  if (parts[0] !== "api") return env.ASSETS.fetch(req);
  if (!env.DB || !env.FILES)
    throw err("Cloudflare D1/R2 bindings are not configured.", 503);
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const origin = req.headers.get("Origin");
    if (origin && origin !== url.origin)
      throw err("Cross-origin request rejected.", 403);
    const type = req.headers.get("Content-Type") || "";
    if (
      !type.startsWith("application/json") &&
      !type.startsWith("multipart/form-data")
    )
      throw err("Use JSON or multipart/form-data.", 415);
  }
  const user = await authenticated(req, env);
  if (parts[1] === "status" && method === "GET") {
    const existing = await env.DB.prepare(
      "SELECT id FROM users LIMIT 1",
    ).first();
    return response({
      authenticated: !!user,
      user,
      registrationOpen: env.ALLOW_REGISTRATION === "1" || !existing,
      bootstrapRequired: true,
      assistant: {
        connected: !!env.OPENAI_API_KEY,
        model: env.OPENAI_MODEL || "gpt-4.1-mini",
        chatMemoryShared: false,
      },
      eboValidation: false,
      platform: "cloudflare",
    });
  }
  if (parts[1] === "auth") {
    if (parts[2] === "register" && method === "POST") {
      await rateLimit(req, env);
      const body = await jsonBody(req),
        { email, password } = credentials.parse(body);
      const existing = await env.DB.prepare(
        "SELECT id FROM users LIMIT 1",
      ).first();
      if (existing && env.ALLOW_REGISTRATION !== "1")
        throw err(
          "Registration is closed. Ask the administrator for access.",
          403,
        );
      if (!existing) {
        if (!env.BOOTSTRAP_TOKEN)
          throw err(
            "First-account setup is locked. The owner must configure BOOTSTRAP_TOKEN in Cloudflare secrets.",
            403,
          );
        if (
          typeof body.setupCode !== "string" ||
          !equal(await hash(body.setupCode), await hash(env.BOOTSTRAP_TOKEN))
        )
          throw err("A valid workspace setup code is required.", 403);
      }
      const salt = hex(crypto.getRandomValues(new Uint8Array(16))),
        record = `pbkdf2:100000:${salt}:${await passwordHash(password, salt)}`,
        newUser = { id: uuid(), email };
      try {
        await env.DB.batch([
          env.DB.prepare(
            "INSERT INTO users(id,email,password) SELECT ?,?,? WHERE ?=1 OR NOT EXISTS(SELECT 1 FROM users)",
          ).bind(
            newUser.id,
            email,
            record,
            env.ALLOW_REGISTRATION === "1" ? 1 : 0,
          ),
        ]);
      } catch {
        throw err("Unable to register this account.", 409);
      }
      const inserted = await env.DB.prepare("SELECT id FROM users WHERE id=?")
        .bind(newUser.id)
        .first();
      if (!inserted) throw err("Registration is already closed.", 403);
      return loginSession(env, newUser, url);
    }
    if (parts[2] === "login" && method === "POST") {
      await rateLimit(req, env);
      const { email, password } = credentials.parse(await jsonBody(req)),
        account = await env.DB.prepare("SELECT * FROM users WHERE email=?")
          .bind(email)
          .first();
      const [algorithm, iterations, salt, expected] = (
        account?.password || `pbkdf2:100000:${"0".repeat(32)}:${"0".repeat(64)}`
      ).split(":");
      const computed = await passwordHash(password, salt, Number(iterations));
      if (!account || algorithm !== "pbkdf2" || !equal(expected, computed))
        throw err("Email or password is incorrect.", 401);
      return loginSession(env, account, url);
    }
    if (parts[2] === "logout" && method === "POST") {
      if (!user) throw err("Sign in to access this project.", 401);
      const token =
        req.headers
          .get("Cookie")
          ?.split(";")
          .map((s) => s.trim())
          .find((s) => s.startsWith("ebo_session="))
          ?.slice(12) || "";
      await env.DB.prepare("DELETE FROM sessions WHERE token=?")
        .bind(await hash(token))
        .run();
      return response({ ok: true }, 200, {
        "Set-Cookie":
          "ebo_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0; Secure",
      });
    }
  }
  if (parts[1] !== "projects") throw err("API route not found.", 404);
  if (!user) throw err("Sign in to access this project.", 401);
  if (parts.length === 2) {
    if (method === "GET") {
      const rows = await env.DB.prepare(
        "SELECT id,name,updated_at AS updatedAt FROM projects WHERE user_id=? ORDER BY updated_at DESC",
      )
        .bind(user.id)
        .all();
      return response(rows.results);
    }
    if (method === "POST") {
      const { name } = z
        .object({ name: z.string().trim().min(1).max(120) })
        .parse(await jsonBody(req));
      const p = newProject(name);
      await env.DB.prepare(
        "INSERT INTO projects(id,user_id,name,updated_at,state_key) VALUES(?,?,?,?,?)",
      )
        .bind(p.id, user.id, p.name, p.updatedAt, "pending")
        .run();
      try {
        return response(
          await saveProject(env, user, p, "Project created"),
          201,
        );
      } catch (e) {
        await env.DB.prepare("DELETE FROM projects WHERE id=? AND state_key=?")
          .bind(p.id, "pending")
          .run();
        throw e;
      }
    }
  }
  const projectId = parts[2];
  if (!projectId) throw err("Project not found.", 404);
  const p = await loadProject(env, user, projectId);
  if (parts.length === 3) {
    if (method === "GET") return response(p);
    if (method === "PUT")
      return response(
        await saveProject(
          env,
          user,
          applyDesign(p, await jsonBody(req)),
          "Design / mapping / sequence edit",
        ),
      );
  }
  if (parts[3] === "revisions") {
    if (parts.length === 4 && method === "GET") {
      const rows = await env.DB.prepare(
        "SELECT id,label,created_at FROM revisions WHERE project_id=? ORDER BY id DESC",
      )
        .bind(p.id)
        .all();
      return response(rows.results);
    }
    if (parts.length === 6 && parts[5] === "restore" && method === "POST") {
      const r = await env.DB.prepare(
        "SELECT state_key FROM revisions WHERE project_id=? AND id=?",
      )
        .bind(p.id, parts[4])
        .first();
      if (!r) throw err("Revision not found.", 404);
      const obj = await env.FILES.get(r.state_key);
      if (!obj) throw err("Revision storage unavailable.", 503);
      return response(
        await saveProject(
          env,
          user,
          await obj.json(),
          "Restored revision " + parts[4],
        ),
      );
    }
  }
  if (parts[3] === "uploads" && method === "POST") {
    if ((Number(req.headers.get("Content-Length")) || 0) > 13e6)
      throw err("Upload is too large (12 MB maximum).", 413);
    const form = await req.formData(),
      file = form.get("file");
    if (!file || typeof file.arrayBuffer !== "function")
      throw err("Select a reference file.");
    if (file.size > 12 * 1024 * 1024)
      throw err("Upload is too large (12 MB maximum).", 413);
    const kind = z
      .enum(["schematic", "io", "sop", "tgml", "reference"])
      .parse(form.get("kind"));
    const buffer = Buffer.from(await file.arrayBuffer()),
      name = file.name.split(/[\\/]/).pop();
    const analysis = await analyzeReference(
      { originalname: name, buffer },
      {
        pdfText:
          typeof form.get("extractedText") === "string"
            ? form.get("extractedText")
            : "",
      },
    );
    const id = uuid(),
      objectKey = `users/${user.id}/projects/${p.id}/files/${id}`,
      analysisKey = objectKey + ".analysis.json";
    const doc = {
      id,
      name,
      kind,
      size: file.size,
      format: analysis.format,
      uploadedAt: new Date().toISOString(),
    };
    if (analysis.format === "TGML")
      p.symbols.push(...extractTGML(buffer.toString(), id));
    p.documents.push(doc);
    if (JSON.stringify(p).length > 18e6)
      throw err(
        "The imported components exceed the 18 MB project limit. Use a smaller equipment export.",
        413,
      );
    await Promise.all([
      env.FILES.put(objectKey, buffer),
      env.FILES.put(analysisKey, JSON.stringify(analysis), {
        httpMetadata: { contentType: "application/json" },
      }),
    ]);
    try {
      await env.DB.prepare("INSERT INTO files VALUES(?,?,?,?,?,?,?)")
        .bind(id, user.id, p.id, name, file.size, objectKey, analysisKey)
        .run();
    } catch (e) {
      await env.FILES.delete([objectKey, analysisKey]);
      throw e;
    }
    try {
      return response(
        {
          project: await saveProject(env, user, p, "Uploaded " + name),
          analysis,
          document: doc,
        },
        201,
      );
    } catch (e) {
      await env.DB.prepare("DELETE FROM files WHERE id=?").bind(id).run();
      await env.FILES.delete([objectKey, analysisKey]);
      throw e;
    }
  }
  if (parts[3] === "files" && method === "GET") {
    const file = await fileFor(env, user, p.id, parts[4]);
    if (url.searchParams.has("analysis")) {
      const obj = await env.FILES.get(file.analysis_key);
      if (!obj) throw err("Reference analysis unavailable.", 503);
      return response(await obj.json());
    }
    const object = await env.FILES.get(file.object_key);
    if (!object) throw err("File unavailable.", 503);
    const headers = {};
    if (parts[5] === "preview") {
      const ext = file.name.split(".").pop().toLowerCase(),
        types = {
          png: "image/png",
          jpg: "image/jpeg",
          jpeg: "image/jpeg",
          webp: "image/webp",
          pdf: "application/pdf",
        };
      if (!types[ext])
        throw err(
          "Inline preview is available for supported images and PDF only.",
        );
      headers["Content-Type"] = types[ext];
      headers["Content-Disposition"] = "inline";
    } else {
      headers["Content-Type"] = "application/octet-stream";
      headers["Content-Disposition"] =
        `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`;
    }
    return new Response(object.body, { headers });
  }
  if (parts[3] === "symbols") {
    const s = p.symbols.find((s) => s.id === parts[4]);
    if (!s) throw err("Symbol not found.", 404);
    if (method === "GET" && parts[5] === "preview")
      return new Response(previewSVG(s), {
        headers: { "Content-Type": "image/svg+xml" },
      });
    if (method === "PATCH") {
      s.category = z.enum(categories).parse((await jsonBody(req)).category);
      return response(await saveProject(env, user, p, "Symbol categorized"));
    }
  }
  if (parts[3] === "validation" && method === "GET")
    return response(validateProject(p));
  if (parts[3] === "export" && method === "GET")
    return new Response(await exportProject(p), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="ebo-review-package.zip"',
      },
    });
  if (parts[3] === "assistant" && method === "POST") {
    if (parts[4] === "apply") {
      const proposal = proposalSchema.parse(await jsonBody(req));
      for (const c of proposal.changes) {
        if (!(c.section in p.sequence)) throw err("Unknown sequence section.");
        p.sequence[c.section] = c.text;
      }
      p.sequenceApproved = false;
      p.notes +=
        "\n\nReviewed AI proposal: " +
        proposal.summary +
        "\nSources: " +
        proposal.sources.join("; ") +
        "\nAssumptions: " +
        proposal.assumptions.join("; ");
      for (const q of proposal.questions)
        p.openQuestions.push({
          id: uuid(),
          text: q,
          source: "AI proposal; requires engineering confirmation",
          resolved: false,
        });
      return response(
        await saveProject(env, user, p, "Applied reviewed AI proposal"),
      );
    }
    if (!env.OPENAI_API_KEY)
      throw err(
        "Assistant is disconnected. Configure OPENAI_API_KEY as a Cloudflare Worker secret. No model response is simulated.",
        503,
      );
    const { message } = z
      .object({ message: z.string().min(1).max(8000) })
      .parse(await jsonBody(req));
    const files = await env.DB.prepare(
      "SELECT name,analysis_key FROM files WHERE project_id=? AND user_id=?",
    )
      .bind(p.id, user.id)
      .all();
    const docs = [];
    let remaining = 150000;
    for (const f of files.results) {
      if (remaining <= 0) break;
      const obj = await env.FILES.get(f.analysis_key);
      if (!obj) continue;
      const text = (await obj.text()).slice(0, remaining);
      docs.push({ name: f.name, content: text });
      remaining -= text.length;
    }
    return response(
      await requestProposal(p, docs, message, {
        apiKey: env.OPENAI_API_KEY,
        model: env.OPENAI_MODEL,
      }),
    );
  }
  throw err("API route not found.", 404);
}
export default {
  async fetch(req, env) {
    let res;
    try {
      res = await handle(req, env);
    } catch (e) {
      const status = e instanceof z.ZodError ? 400 : e.status || 500;
      const message =
        e instanceof z.ZodError
          ? "Invalid project data: " +
            e.issues
              .slice(0, 4)
              .map((i) => i.path.join(".") + " " + i.message)
              .join("; ")
          : status === 500
            ? "The server could not complete this request. Contact the administrator."
            : e.message;
      res = response({ error: message }, status);
    }
    return protect(res, new URL(req.url).pathname.startsWith("/api"));
  },
};
