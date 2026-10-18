import { pdfFixture } from "./pdf-fixture.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
const dir = mkdtempSync(path.join(os.tmpdir(), "ebo-test-"));
const port = 34721,
  base = `http://127.0.0.1:${port}/api`;
let child,
  cookie = "",
  pid = "",
  otherCookie = "";
async function request(route, method = "GET", body, token = cookie) {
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
before(async () => {
  child = spawn(process.execPath, ["server/index.mjs"], {
    env: {
      ...process.env,
      DATA_DIR: dir,
      PORT: String(port),
      HOST: "127.0.0.1",
      NODE_ENV: "production",
      ALLOW_REGISTRATION: "1",
      OPENAI_API_KEY: "",
      BOOTSTRAP_TOKEN: "test-bootstrap-code",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(base + "/status")).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error("Server did not start: " + log);
});
after(() => {
  child?.kill();
  rmSync(dir, { recursive: true, force: true });
});
test("authenticated persisted engineering workflow and isolation", async () => {
  let r = await request("/projects");
  assert.equal(r.status, 401);
  r = await request("/auth/register", "POST", {
    email: "engineer@example.test",
    password: "valid-test-password-123",
  });
  assert.equal(r.status, 403);
  r = await request("/auth/register", "POST", {
    setupCode: "test-bootstrap-code",
    email: "engineer@example.test",
    password: "valid-test-password-123",
  });
  assert.equal(r.status, 200);
  cookie = r.headers.get("set-cookie").split(";")[0];
  assert.match(r.headers.get("set-cookie"), /HttpOnly/);
  assert.match(r.headers.get("set-cookie"), /SameSite=Strict/);
  r = await request("/projects", "POST", { name: "Integration AHU" });
  assert.equal(r.status, 201);
  let p = await r.json();
  pid = p.id;
  const form = new FormData();
  form.append("kind", "tgml");
  form.append(
    "file",
    new Blob([
      '<Tgml><Component Name="SupplyFan" Width="100" Height="80"><Ellipse Width="80" Height="80"/><Bind Name="Run"/><Script><![CDATA[function tick(){ return 1; }]]></Script></Component><Component Name="ReturnFan" Width="80" Height="80"/></Tgml>',
    ]),
    "library.tgml",
  );
  r = await request(`/projects/${pid}/uploads`, "POST", form);
  assert.equal(r.status, 201);
  const upload = await r.json();
  p = upload.project;
  assert.equal(p.symbols.length, 2);
  const doc = p.documents[0].id;
  p.points = [
    {
      id: "pt1",
      name: "AHU_SF_Run",
      tag: "SF-01",
      description: "Confirmed feedback",
      type: "DI",
      units: "",
      range: "",
      controller: "AS-P",
      address: "",
      path: "/AHU/SF/Run",
      signal: "Run",
    },
  ];
  p.instances = [
    {
      id: "fan-1",
      symbolId: p.symbols[0].id,
      tag: "SF-01",
      x: 20,
      y: 50,
      width: 100,
      height: 80,
      rotation: 0,
      mappings: { Run: "pt1" },
    },
  ];
  p.rules = [
    {
      id: "rule1",
      label: "Fan rule",
      state: "Startup",
      input: "pt1",
      op: "=",
      threshold: "1",
      output: "pt1",
      value: "1",
      delay: "0",
      source: "Test requirement",
      approved: true,
    },
  ];
  r = await request(`/projects/${pid}`, "PUT", p);
  assert.equal(r.status, 200);
  p = await r.json();
  r = await request(`/projects/${pid}`);
  assert.equal((await r.json()).instances[0].mappings.Run, "pt1");
  r = await request(`/projects/${pid}/validation`);
  const report = await r.json();
  assert(report.issues.some((i) => i.message.includes("incompatible type")));
  r = await request(`/projects/${pid}/symbols/${p.symbols[0].id}/preview`);
  assert.match(await r.text(), /<ellipse/);
  const pdfForm = new FormData();
  pdfForm.append("kind", "sop");
  pdfForm.append("file", new Blob([pdfFixture()]), "sequence.pdf");
  r = await request(`/projects/${pid}/uploads`, "POST", pdfForm);
  assert.equal(r.status, 201, await r.clone().text());
  const pdfUpload = await r.json();
  assert.match(pdfUpload.analysis.text, /SOP sample engineering input/);
  p = pdfUpload.project;
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Field IO");
  sheet.addRow(["Device", "Actual point", "Kind"]);
  sheet.addRow(["SF-01", "PhysicalStatus", "DI"]);
  const form2 = new FormData();
  form2.append("kind", "io");
  form2.append("file", new Blob([await wb.xlsx.writeBuffer()]), "points.xlsx");
  r = await request(`/projects/${pid}/uploads`, "POST", form2);
  assert.equal(r.status, 201);
  const x = await r.json();
  assert.equal(x.analysis.sheets[0].name, "Field IO");
  assert.equal(x.analysis.sheets[0].rows[1][1], "PhysicalStatus");
  p = x.project;
  r = await request(`/projects/${pid}/assistant`, "POST", {
    message: "Explain",
  });
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /disconnected/);
  r = await request(`/projects/${pid}/export`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /zip/);
  assert((await r.arrayBuffer()).byteLength > 1000);
  r = await request(`/projects/${pid}/revisions`);
  const revs = await r.json();
  const beforeRemoval = revs[0].id;
  assert(revs.length >= 3);
  p.instances = [];
  p.connections = [];
  r = await request(`/projects/${pid}`, "PUT", p);
  assert.equal(r.status, 200);
  p = await r.json();
  assert.equal(p.points.length, 0);
  assert.equal(p.rules.length, 0);
  r = await request(
    `/projects/${pid}/revisions/${beforeRemoval}/restore`,
    "POST",
    {},
  );
  p = await r.json();
  assert.equal(p.instances.length, 1);
  assert.equal(p.points[0].name, "AHU_SF_Run");
  r = await request(
    "/auth/register",
    "POST",
    { email: "other@example.test", password: "another-test-password-123" },
    "",
  );
  otherCookie = r.headers.get("set-cookie").split(";")[0];
  r = await request(`/projects/${pid}`, "GET", undefined, otherCookie);
  assert.equal(r.status, 404);
  r = await request(
    `/projects/${pid}/files/${doc}`,
    "GET",
    undefined,
    otherCookie,
  );
  assert.equal(r.status, 404);
  r = await fetch(base + `/projects/${pid}`, {
    method: "PUT",
    headers: {
      Cookie: cookie,
      "Content-Type": "application/json",
      Origin: "https://evil.test",
    },
    body: JSON.stringify(p),
  });
  assert.equal(r.status, 403);
  r = await request("/auth/logout", "POST", {});
  assert.equal(r.status, 200);
  r = await request("/projects");
  assert.equal(r.status, 401);
  r = await request(
    "/auth/login",
    "POST",
    { email: "engineer@example.test", password: "valid-test-password-123" },
    "",
  );
  assert.equal(r.status, 200);
  cookie = r.headers.get("set-cookie").split(";")[0];
  r = await request(`/projects/${pid}`);
  assert.equal((await r.json()).instances.length, 1);
});
test("rejects unsafe upload formats and malformed project state", async () => {
  const form = new FormData();
  form.append("kind", "schematic");
  form.append("file", new Blob(["<script>bad</script>"]), "drawing.svg");
  let r = await request(`/projects/${pid}/uploads`, "POST", form);
  assert.equal(r.status, 400);
  r = await request(`/projects/${pid}`, "PUT", { name: "Invalid" });
  assert.equal(r.status, 400);
});
