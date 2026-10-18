import { spawn } from "node:child_process";
import { createServer } from "node:net";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appId = "ebo-engineering-studio";
const dataBase =
  process.platform === "win32"
    ? process.env.LOCALAPPDATA || path.join(homedir(), "AppData", "Local")
    : process.env.XDG_DATA_HOME || path.join(homedir(), ".local", "share");
const data = path.resolve(
  process.env.EBO_LOCAL_DATA_DIR || path.join(dataBase, "EBOStudio", "data"),
);
const lockFile = path.join(data, "launcher.lock");
let child,
  lockToken,
  stopping = false;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function release() {
  if (!lockToken) return;
  try {
    const state = JSON.parse(readFileSync(lockFile, "utf8"));
    if (state.app === appId && state.token === lockToken) unlinkSync(lockFile);
  } catch {}
}
function live(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}
async function statusAt(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/status`, {
      signal: AbortSignal.timeout(1000),
    });
    if (res.ok) return await res.json();
  } catch {}
  return null;
}
function openBrowser(url) {
  if (process.env.EBO_NO_BROWSER === "1") return;
  let command, args;
  if (process.platform === "win32") {
    command = "rundll32.exe";
    args = ["url.dll,FileProtocolHandler", url];
  } else if (process.platform === "darwin") {
    command = "open";
    args = [url];
  } else {
    command = "xdg-open";
    args = [url];
  }
  const browser = spawn(command, args, {
    stdio: "ignore",
    detached: true,
    windowsHide: true,
  });
  browser.on("error", () =>
    console.log(`Open this address in your browser: ${url}`),
  );
  browser.unref();
}
function freePort(preferred) {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.once("error", (e) => {
      if (e.code === "EADDRINUSE" && preferred !== 0)
        freePort(0).then(resolve, reject);
      else reject(e);
    });
    probe.listen(preferred, "127.0.0.1", () => {
      const port = probe.address().port;
      probe.close(() => resolve(port));
    });
  });
}
async function run() {
  if (Number(process.versions.node.split(".")[0]) < 24)
    throw Error(
      "EBO Studio needs Node.js 24 or newer. Use the bundled START-EBO-STUDIO.cmd launcher.",
    );
  if (!existsSync(path.join(root, "dist", "index.html")))
    throw Error(
      "The built website is missing. Extract the complete Windows package before starting it.",
    );
  if (!existsSync(path.join(root, "node_modules", "express", "package.json")))
    throw Error(
      "Application dependencies are missing. Extract the complete Windows package before starting it.",
    );
  mkdirSync(data, { recursive: true, mode: 0o700 });
  if (existsSync(lockFile)) {
    let previous;
    try {
      previous = JSON.parse(readFileSync(lockFile, "utf8"));
    } catch {
      throw Error(
        `The launcher record is unreadable. Preserve your data and review ${lockFile}.`,
      );
    }
    if (previous.app !== appId)
      throw Error(
        "An unknown launcher record exists. It has been left unchanged.",
      );
    if (live(previous.pid)) {
      for (let n = 0; n < 20; n++) {
        const current = await statusAt(previous.port);
        if (current?.application === appId && current.localPC) {
          const url = `http://127.0.0.1:${previous.port}`;
          console.log(`EBO Studio is already running: ${url}`);
          openBrowser(url);
          return;
        }
        await wait(250);
      }
      throw Error(
        "EBO Studio is already starting, or its previous window is still open. Use that window or close it before trying again.",
      );
    }
    unlinkSync(lockFile);
  }
  const requested =
    process.env.EBO_LOCAL_PORT === undefined
      ? 3000
      : Number(process.env.EBO_LOCAL_PORT);
  if (!Number.isInteger(requested) || requested < 0 || requested > 65535)
    throw Error("EBO_LOCAL_PORT must be a port number between 0 and 65535.");
  const port = await freePort(requested),
    url = `http://127.0.0.1:${port}`;
  lockToken = crypto.randomUUID();
  writeFileSync(
    lockFile,
    JSON.stringify({ app: appId, pid: process.pid, port, token: lockToken }),
    { flag: "wx", mode: 0o600 },
  );
  process.once("exit", release);
  const env = { ...process.env };
  const assistantEnv = path.join(data, "assistant.env");
  if (existsSync(assistantEnv)) {
    const values = parseEnv(readFileSync(assistantEnv, "utf8"));
    for (const key of ["OPENAI_API_KEY", "OPENAI_MODEL"])
      if (values[key]) env[key] = values[key];
  }
  Object.assign(env, {
    NODE_ENV: "production",
    EBO_LOCAL_PC: "1",
    HOST: "127.0.0.1",
    PORT: String(port),
    DATA_DIR: data,
    COOKIE_SECURE: "0",
    TRUST_PROXY: "0",
    BOOTSTRAP_TOKEN: "",
    ALLOW_REGISTRATION: "0",
  });
  console.log("\nEBO STUDIO - LOCAL PC\n");
  console.log("Starting your private website...");
  console.log(`Your projects and uploads are stored here: ${data}`);
  console.log(
    "Keep this window open while using EBO Studio. Press Ctrl+C here to stop.\n",
  );
  child = spawn(
    process.execPath,
    [path.join(root, "scripts", "start-server.mjs")],
    { cwd: root, env, stdio: "inherit" },
  );
  const finished = new Promise((resolve) => {
    child.once("error", (e) => {
      console.error("Cannot start EBO Studio: " + e.message);
      resolve(1);
    });
    child.once("exit", (code) => resolve(code ?? 0));
  });
  const stop = () => {
    if (stopping) return;
    stopping = true;
    child.kill("SIGTERM");
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  let ready = false;
  for (let n = 0; n < 120; n++) {
    if (child.exitCode !== null || child.signalCode) break;
    const state = await statusAt(port);
    if (state?.application === appId && state.localPC) {
      ready = true;
      break;
    }
    await wait(250);
  }
  if (!ready) {
    stop();
    await finished;
    throw Error(
      "The local website could not start. Read the error above; your saved project data has been kept.",
    );
  }
  console.log(`\nReady: ${url}`);
  console.log(
    "First use: create your account with your email and a password of at least 12 characters.",
  );
  console.log("No EBO setup code or hosting token is needed for local use.\n");
  openBrowser(url);
  const code = await finished;
  release();
  process.exitCode = code;
}
run().catch((e) => {
  release();
  console.error("\n" + e.message);
  process.exitCode = 1;
});
