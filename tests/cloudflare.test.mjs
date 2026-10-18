import ExcelJS from "exceljs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
const state = mkdtempSync(path.join(os.tmpdir(), "ebo-cloudflare-")),
  port = 34723,
  base = `http://127.0.0.1:${port}/api`;
let server,
  cookie = "",
  projectId = "",
  logs = "";
const env = {
  ...process.env,
  XDG_CONFIG_HOME: path.join(state, "config"),
  WRANGLER_SEND_METRICS: "false",
};
async function request(route, method = "GET", body, session = cookie) {
  return fetch(base + route, {
    method,
    headers: {
      ...(session ? { Cookie: session } : {}),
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
before(async () => {
  const migration = spawnSync(
    process.execPath,
    [
      "scripts/wrangler.mjs",
      "d1",
      "migrations",
      "apply",
      "DB",
      "--local",
      "--persist-to",
      state,
    ],
    { env, encoding: "utf8", timeout: 60000 },
  );
  assert.equal(migration.status, 0, migration.stdout + "\n" + migration.stderr);
  server = spawn(
    process.execPath,
    [
      "scripts/wrangler.mjs",
      "dev",
      "--local",
      "--port",
      String(port),
      "--persist-to",
      state,
      "--var",
      "BOOTSTRAP_TOKEN:cloudflare-test-code",
      "--var",
      "ALLOW_REGISTRATION:1",
    ],
    { env, detached: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  server.stdout.on("data", (d) => (logs += d));
  server.stderr.on("data", (d) => (logs += d));
  for (let n = 0; n < 200; n++) {
    try {
      const r = await fetch(base + "/status");
      if (r.ok) {
        assert.equal((await r.json()).platform, "cloudflare");
        return;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error("Cloudflare local runtime did not become ready: " + logs);
});
after(async () => {
  if (server?.pid) {
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  rmSync(state, { recursive: true, force: true });
});
test("Cloudflare D1/R2 authentication, actual TGML uploads, independent mapping, export and revision restore", async () => {
  let r = await request("/projects");
  assert.equal(r.status, 401);
  r = await request("/auth/register", "POST", {
    email: "worker@example.test",
    password: "valid-worker-test-password",
  });
  assert.equal(r.status, 403);
  r = await request("/auth/register", "POST", {
    email: "worker@example.test",
    password: "valid-worker-test-password",
    setupCode: "cloudflare-test-code",
  });
  assert.equal(r.status, 200, await r.clone().text());
  cookie = r.headers.get("set-cookie").split(";")[0];
  r = await request("/projects", "POST", { name: "Cloudflare AHU" });
  assert.equal(r.status, 201, await r.clone().text());
  let p = await r.json();
  projectId = p.id;
  const form = new FormData();
  form.append("kind", "tgml");
  form.append(
    "file",
    new Blob([
      '<Tgml><Component Name="SupplyFan" Width="100" Height="80"><Ellipse Width="80" Height="80"/><Bind Name="Run"/><Script><![CDATA[function tick(){ return 1; }]]></Script></Component><Component Name="UnusedReturnFan" Width="100" Height="80"/></Tgml>',
    ]),
    "equipment.tgml",
  );
  r = await request(`/projects/${projectId}/uploads`, "POST", form);
  assert.equal(r.status, 201, await r.clone().text());
  p = (await r.json()).project;
  assert.equal(p.symbols.length, 2);
  const fileId = p.documents[0].id;
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet("Field IO").addRows([
    ["Equipment", "Actual name", "Type"],
    ["SF-01", "Physical_Run", "DI"],
  ]);
  const ioForm = new FormData();
  ioForm.append("kind", "io");
  ioForm.append(
    "file",
    new Blob([await workbook.xlsx.writeBuffer()]),
    "actual-io.xlsx",
  );
  r = await request(`/projects/${projectId}/uploads`, "POST", ioForm);
  assert.equal(r.status, 201, await r.clone().text());
  const ioUpload = await r.json();
  assert.equal(ioUpload.analysis.sheets[0].rows[1][1], "Physical_Run");
  p = ioUpload.project;
  const point = {
    id: "point1",
    name: "User_Actual_Run",
    tag: "SF-01",
    description: "Provided feedback",
    type: "DI",
    units: "",
    range: "",
    controller: "AS-P",
    address: "",
    path: "/AHU/SF/Run",
    signal: "Run",
  };
  p.points = [point];
  p.instances = [
    {
      id: "fan-one",
      tag: "SF-01",
      symbolId: p.symbols[0].id,
      x: 30,
      y: 40,
      width: 100,
      height: 80,
      rotation: 0,
      mappings: { Run: "point1" },
    },
  ];
  p.sequence.Startup =
    "Test requirement: check run proof, timeout still unresolved.";
  r = await request(`/projects/${projectId}`, "PUT", p);
  assert.equal(r.status, 200, await r.clone().text());
  p = await r.json();
  r = await request(`/projects/${projectId}`);
  assert.equal((await r.json()).instances[0].mappings.Run, "point1");
  r = await request(
    `/projects/${projectId}/symbols/${p.symbols[0].id}/preview`,
  );
  assert.match(await r.text(), /<ellipse/);
  r = await request(`/projects/${projectId}/validation`);
  assert.equal(r.status, 200);
  assert((await r.json()).issues.some((i) => i.severity === "pending"));
  r = await request(`/projects/${projectId}/export`);
  assert.equal(r.status, 200);
  const zip = await JSZip.loadAsync(await r.arrayBuffer());
  const graphic = await zip.file("graphic.tgml").async("string");
  assert.match(graphic, /function tick/);
  assert.doesNotMatch(graphic, /UnusedReturnFan/);
  assert.match(
    await zip.file("binding-schedule.csv").async("string"),
    /User_Actual_Run/,
  );
  r = await request(`/projects/${projectId}/revisions`);
  const rev = (await r.json())[0].id;
  p.instances = [];
  r = await request(`/projects/${projectId}`, "PUT", p);
  assert.equal((await r.json()).points.length, 0);
  r = await request(
    `/projects/${projectId}/revisions/${rev}/restore`,
    "POST",
    {},
  );
  assert.equal((await r.json()).points[0].name, "User_Actual_Run");
  r = await request(`/projects/${projectId}/files/${fileId}`);
  assert.equal(r.status, 200);
  assert.match(await r.text(), /UnusedReturnFan/);
  r = await request(`/projects/${projectId}/assistant`, "POST", {
    message: "Explain the project.",
  });
  assert.equal(r.status, 503);
  r = await request(
    "/auth/register",
    "POST",
    {
      email: "second-worker@example.test",
      password: "valid-second-test-password",
    },
    "",
  );
  const other = r.headers.get("set-cookie").split(";")[0];
  r = await request(`/projects/${projectId}`, "GET", undefined, other);
  assert.equal(r.status, 404);
  r = await request(
    `/projects/${projectId}/files/${fileId}`,
    "GET",
    undefined,
    other,
  );
  assert.equal(r.status, 404);
  r = await request("/auth/logout", "POST", {});
  assert.equal(r.status, 200);
  r = await request("/projects");
  assert.equal(r.status, 401);
  r = await request(
    "/auth/login",
    "POST",
    { email: "worker@example.test", password: "valid-worker-test-password" },
    "",
  );
  assert.equal(r.status, 200, await r.clone().text());
  cookie = r.headers.get("set-cookie").split(";")[0];
  r = await request(`/projects/${projectId}`);
  assert.equal((await r.json()).instances.length, 1);
});
