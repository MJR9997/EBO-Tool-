import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
const state = mkdtempSync(path.join(os.tmpdir(), "ebo-cf-browser-"));
const env = {
  ...process.env,
  XDG_CONFIG_HOME: path.join(state, "config"),
  WRANGLER_SEND_METRICS: "false",
};
let result = spawnSync(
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
  { env, stdio: "inherit" },
);
if (result.status !== 0) process.exit(result.status || 1);
result = spawnSync(
  process.execPath,
  [
    "scripts/wrangler.mjs",
    "dev",
    "--local",
    "--port",
    "34722",
    "--persist-to",
    state,
    "--var",
    "BOOTSTRAP_TOKEN:cloudflare-browser-code",
  ],
  { env, stdio: "inherit" },
);
process.exit(result.status || 0);
