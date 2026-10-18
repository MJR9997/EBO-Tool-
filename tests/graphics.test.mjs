import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { graphicsReply } from "../server/graphics.mjs";
const dir = mkdtempSync(path.join(os.tmpdir(), "ebo-graphics-"));
const base = "http://127.0.0.1:34729/api";
let child,
  cookie = "";
const fixture =
  '<Tgml Width="700"><Script Name="RootHelper"><![CDATA[function rootHelper(){return 7;}]]></Script><Component Name="OriginalFan" Width="100" Height="80"><Ellipse Width="70" Height="70" Fill="#789bcc"/><Bind Name="Run"/><Script><![CDATA[function animate(evt){return evt;}]]></Script></Component><Component Name="DoNotUse" Width="50" Height="50"><Rectangle Width="40" Height="40"/></Component></Tgml>';
async function req(route, method = "GET", body, token = cookie) {
  return fetch(base + route, {
    method,
    headers: {
      ...(token ? { Cookie: token } : {}),
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });
}
async function ok(route, method = "GET", body, token = cookie) {
  const r = await req(route, method, body, token);
  assert(r.ok, await r.clone().text());
  return r.json();
}
const form = (cat = "Fan", name = "My supply fan", xml = fixture) => {
  const f = new FormData();
  f.set("file", new Blob([xml]), "my-symbol.tgml");
  f.set("name", name);
  f.set("category", cat);
  f.set("componentIndex", "0");
  return f;
};
before(async () => {
  const source = path.resolve(process.env.EBO_TEST_LOCAL_APP || ".");
  child = spawn(process.execPath, [path.join(source, "server/index.mjs")], {
    cwd: source,
    env: {
      ...process.env,
      PORT: "34729",
      HOST: "127.0.0.1",
      DATA_DIR: dir,
      NODE_ENV: "production",
      ALLOW_REGISTRATION: "1",
      OPENAI_API_KEY: "",
      BOOTSTRAP_TOKEN: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base + "/status")).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error(log);
});
after(async () => {
  if (child?.exitCode === null) {
    await new Promise((r) => {
      child.once("exit", r);
      child.kill();
    });
  }
  rmSync(dir, { recursive: true, force: true });
});

test("manual reusable TGML library, missing-symbol chat, generation, snapshots, export and account isolation", async () => {
  assert.equal((await req("/graphics/library")).status, 401);
  let r = await req("/auth/register", "POST", {
    email: "graphics@example.test",
    password: "graphics-test-password-123",
  });
  assert.equal(r.status, 200);
  cookie = r.headers.get("set-cookie").split(";")[0];
  assert.deepEqual(await ok("/graphics/library"), []);
  const bad = form(
    "Fan",
    "Bad",
    '<!DOCTYPE Tgml [<!ENTITY x SYSTEM "file:///etc/passwd">]><Tgml/>',
  );
  assert.equal((await req("/graphics/inspect", "POST", bad)).status, 400);
  assert.deepEqual(await ok("/graphics/library"), []);
  const inspected = await ok("/graphics/inspect", "POST", form());
  assert.equal(inspected.length, 2);
  assert.equal(inspected[0].xml, undefined);
  const fan = await ok("/graphics/library", "POST", form());
  assert.equal(fan.category, "Fan");
  assert.equal(fan.name, "My supply fan");
  assert.equal(fan.xml, undefined);
  assert.equal(fan.original, undefined);
  r = await req(`/graphics/library/${fan.id}/preview`);
  assert.match(await r.text(), /<ellipse/);
  let p = await ok("/projects", "POST", { name: "Graphics AHU" });
  p = await ok(`/projects/${p.id}/graphics/add`, "POST", { assetId: fan.id });
  assert.equal(p.instances.length, 1);
  assert.equal(p.symbols[0].original, undefined);
  const firstId = p.instances[0].id;
  const slots = [
    {
      id: "fan-one",
      label: "SF-01",
      category: "Fan",
      assetId: fan.id,
      x: 100,
      y: 200,
      width: 180,
      height: 120,
      rotation: 0,
    },
    {
      id: "filter-one",
      label: "Filter-01",
      category: "Filter",
      assetId: null,
      x: 400,
      y: 200,
      width: 140,
      height: 120,
      rotation: 0,
    },
  ];
  let t = await ok("/graphics/templates", "POST", {
    name: "AHU",
    slots,
    connections: [{ from: "filter-one", to: "fan-one" }],
  });
  assert.equal(
    (await req("/graphics/templates", "POST", { ...t, name: "ahu" })).status,
    409,
  );
  assert.equal(
    (
      await req(`/graphics/templates/${t.id}`, "PUT", {
        ...t,
        slots: [{ ...slots[0], category: "Filter" }],
        connections: [],
      })
    ).status,
    400,
  );
  let chat = await ok(`/projects/${p.id}/graphics/chat`, "POST", {
    message: "Generate AHU",
  });
  assert.equal(chat.generated, false);
  assert.equal(chat.messages.at(-1).missing[0].category, "Filter");
  assert.equal(chat.project.instances[0].id, firstId);
  const filter = await ok(
    "/graphics/library",
    "POST",
    form(
      "Filter",
      "My filter",
      '<Tgml><Component Name="ChosenFilter" Width="90" Height="100"><Rectangle Width="90" Height="100" Fill="#a0b0c0"/></Component></Tgml>',
    ),
  );
  t.slots[1].assetId = filter.id;
  t = await ok(`/graphics/templates/${t.id}`, "PUT", t);
  chat = await ok(`/projects/${p.id}/graphics/chat`, "POST", {
    message: "please generate the AHU graphic.",
  });
  assert.equal(chat.generated, true);
  p = chat.project;
  assert.equal(p.instances.length, 2);
  assert.equal(p.connections.length, 1);
  assert.deepEqual(
    p.instances.map((i) => i.tag),
    ["SF-01", "Filter-01"],
  );
  assert(!p.symbols.some((s) => "original" in s));
  const revisions = await ok(`/projects/${p.id}/revisions`);
  assert(revisions.some((r) => r.label === "Before generating AHU"));
  r = await req(`/projects/${p.id}/graphics/export`);
  assert.equal(r.status, 200);
  const tgml = await r.text();
  assert.match(tgml, /function rootHelper/);
  assert.match(tgml, /function animate/);
  assert.match(tgml, /<Bind Name="Run"/);
  assert.match(tgml, /<Line/);
  assert.doesNotMatch(tgml, /DoNotUse/);
  const p2 = await ok("/projects", "POST", { name: "Second AHU" });
  const chat2 = await ok(`/projects/${p2.id}/graphics/chat`, "POST", {
    message: "Generate AHU",
  });
  assert.equal(chat2.project.instances.length, 2);
  assert.equal((await ok(`/projects/${p.id}/graphics/chat`)).length, 4);
  assert.equal((await ok(`/projects/${p2.id}/graphics/chat`)).length, 2);
  assert.notEqual(chat2.project.instances[0].id, p.instances[0].id);
  // Library deletion cannot destroy an existing project's independent copy.
  await ok(`/graphics/library/${fan.id}`, "DELETE", {});
  r = await req(`/projects/${p.id}/graphics/export`);
  assert.match(await r.text(), /function animate/);
  chat = await ok(`/projects/${p.id}/graphics/chat`, "POST", {
    message: "Generate AHU",
  });
  assert.equal(chat.generated, false);
  assert.equal(chat.project.instances.length, 2);
  assert.equal(chat.messages.at(-1).missing[0].category, "Fan");
  const config = await ok("/graphics/ai", "POST", {
    apiKey: "test-key-never-sent-to-provider",
    model: "gpt-4.1-mini",
  });
  assert.equal(config.configured, true);
  assert.equal(config.apiKey, undefined);
  assert.equal(
    readFileSync(path.join(dir, "graphics-ai.json"), "utf8").includes(
      "test-key-never-sent-to-provider",
    ),
    true,
  );
  assert.equal(
    statSync(path.join(dir, "graphics-ai.json")).mode & 0o777,
    0o600,
  );
  assert.equal((await ok("/graphics/ai")).apiKey, undefined);
  await ok("/graphics/ai", "DELETE", {});
  assert.equal((await ok("/graphics/ai")).configured, false);
  r = await req("/auth/register", "POST", {
    email: "other-graphics@example.test",
    password: "graphics-test-password-456",
  });
  const other = r.headers.get("set-cookie").split(";")[0];
  assert.deepEqual(await ok("/graphics/library", "GET", undefined, other), []);
  assert.deepEqual(
    await ok("/graphics/templates", "GET", undefined, other),
    [],
  );
  assert.equal(
    (
      await req(
        `/graphics/library/${filter.id}/preview`,
        "GET",
        undefined,
        other,
      )
    ).status,
    404,
  );
  assert.equal(
    (await req(`/graphics/templates/${t.id}`, "PUT", t, other)).status,
    404,
  );
  assert.equal(
    (
      await req(
        `/projects/${p.id}/graphics/chat`,
        "POST",
        { message: "Generate AHU" },
        other,
      )
    ).status,
    404,
  );
  assert.equal(
    (await req(`/projects/${p.id}/graphics/export`, "GET", undefined, other))
      .status,
    404,
  );
});

test("AI advice calls provider with scoped metadata, rejects errors, and cannot invent canvas mutations", async () => {
  const template = {
    id: "known-template",
    name: "AHU",
    slots: [],
    connections: [],
  };
  let calls = 0;
  const options = {
    apiKey: "fake-api-key-used-only-in-test",
    model: "gpt-4.1-mini",
    fetch: async (url, request) => {
      calls++;
      assert.equal(url, "https://api.openai.com/v1/chat/completions");
      const body = JSON.parse(request.body);
      assert.equal(request.headers.Authorization, "Bearer " + options.apiKey);
      assert.equal(JSON.stringify(body).includes("do-not-send-xml"), false);
      assert.match(body.messages[0].content, /graphics-only/);
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  content: "Please add a Fan TGML symbol.",
                  templateId: "invented-template",
                }),
              },
            },
          ],
        }),
      );
    },
  };
  const assets = [
    { id: "fan", name: "Fan", category: "Fan", xml: "do-not-send-xml" },
  ];
  const advice = await graphicsReply(
    "What should I add next?",
    [template],
    assets,
    [],
    options,
  );
  assert.equal(advice.mode, "ai");
  assert.equal(advice.templateId, undefined);
  assert.match(advice.content, /Fan TGML/);
  assert.equal(calls, 1);
  const command = await graphicsReply(
    "Generate AHU",
    [template],
    assets,
    [],
    options,
  );
  assert.equal(command.templateId, "known-template");
  assert.equal(calls, 1);
  await assert.rejects(
    graphicsReply("Help", [], [], [], {
      ...options,
      fetch: async () => new Response("{}", { status: 401 }),
    }),
    /key was rejected/,
  );
  await assert.rejects(
    graphicsReply("Help", [], [], [], {
      ...options,
      fetch: async () =>
        new Response(
          JSON.stringify({ choices: [{ message: { content: "not-json" } }] }),
        ),
    }),
    /No graphic was changed/,
  );
});
