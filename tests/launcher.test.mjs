import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, cp, mkdir, symlink, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
test("local PC launcher preserves accounts/projects, reopens one instance and handles an occupied port", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "ebo-local-"));
  const source = path.resolve(process.env.EBO_TEST_LOCAL_APP || "."),
    app = path.join(temporary, "Application folder with spaces"),
    data = path.join(temporary, "Windows user data");
  await mkdir(path.join(app, "scripts"), { recursive: true });
  for (const dir of ["server", "shared", "dist"])
    await cp(path.join(source, dir), path.join(app, dir), { recursive: true });
  for (const file of ["start-local.mjs", "start-server.mjs"])
    await cp(
      path.join(source, "scripts", file),
      path.join(app, "scripts", file),
    );
  await cp(path.join(source, "package.json"), path.join(app, "package.json"));
  await symlink(
    path.join(source, "node_modules"),
    path.join(app, "node_modules"),
    process.platform === "win32" ? "junction" : "dir",
  );
  const env = {
    ...process.env,
    EBO_NO_BROWSER: "1",
    EBO_LOCAL_DATA_DIR: data,
    EBO_LOCAL_PORT: "0",
    BOOTSTRAP_TOKEN: "unneeded-inherited-value",
    COOKIE_SECURE: "1",
    OPENAI_API_KEY: "",
  };
  let current,
    log = "",
    blocker;
  function launch() {
    log = "";
    current = spawn(
      process.execPath,
      [path.join(app, "scripts", "start-local.mjs")],
      { cwd: temporary, env, stdio: ["ignore", "pipe", "pipe"] },
    );
    current.stdout.on("data", (d) => (log += d));
    current.stderr.on("data", (d) => (log += d));
    return current;
  }
  async function ready() {
    for (let n = 0; n < 150; n++) {
      try {
        const lock = JSON.parse(
          await readFile(path.join(data, "launcher.lock"), "utf8"),
        );
        const url = `http://127.0.0.1:${lock.port}`;
        const r = await fetch(url + "/api/status");
        const status = await r.json();
        if (status.application === "ebo-engineering-studio" && status.localPC)
          return { url, lock, status };
      } catch {}
      if (current.exitCode !== null) throw Error(log);
      await delay(100);
    }
    throw Error("Launcher did not become ready: " + log);
  }
  async function stop() {
    if (!current || current.exitCode !== null) return;
    const child = current;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Launcher did not stop")),
        6000,
      );
      child.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
      child.kill("SIGTERM");
    });
  }
  try {
    launch();
    let { url, lock, status } = await ready();
    assert.equal(status.bootstrapRequired, false);
    assert.equal(status.registrationOpen, true);
    let r = await fetch(url + "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "local@example.test",
        password: "local-test-password-123",
      }),
    });
    assert.equal(r.status, 200, await r.clone().text());
    const cookie = r.headers.get("set-cookie").split(";")[0];
    assert.doesNotMatch(r.headers.get("set-cookie"), /; Secure/);
    r = await fetch(url + "/api/projects", {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Persistent PC project" }),
    });
    assert.equal(r.status, 201);
    const project = await r.json();
    const duplicate = spawnSync(
      process.execPath,
      [path.join(app, "scripts", "start-local.mjs")],
      { cwd: temporary, env, encoding: "utf8", timeout: 10000 },
    );
    assert.equal(duplicate.status, 0, duplicate.stdout + duplicate.stderr);
    assert.match(duplicate.stdout, /already running/);
    assert.equal(
      JSON.parse(await readFile(path.join(data, "launcher.lock"), "utf8"))
        .token,
      lock.token,
    );
    await stop();
    assert.equal(existsSync(path.join(data, "launcher.lock")), false);
    assert(existsSync(path.join(data, "studio.sqlite")));
    blocker = createServer();
    await new Promise((resolve) => blocker.listen(0, "127.0.0.1", resolve));
    env.EBO_LOCAL_PORT = String(blocker.address().port);
    launch();
    ({ url, lock, status } = await ready());
    assert.notEqual(lock.port, Number(env.EBO_LOCAL_PORT));
    assert.equal(status.registrationOpen, false);
    r = await fetch(url + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "local@example.test",
        password: "local-test-password-123",
      }),
    });
    assert.equal(r.status, 200);
    const newCookie = r.headers.get("set-cookie").split(";")[0];
    r = await fetch(url + "/api/projects/" + project.id, {
      headers: { Cookie: newCookie },
    });
    assert.equal((await r.json()).name, "Persistent PC project");
  } finally {
    await stop();
    if (blocker) await new Promise((resolve) => blocker.close(resolve));
    await rm(temporary, { recursive: true, force: true });
  }
});
