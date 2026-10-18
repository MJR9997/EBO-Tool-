import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
const data = mkdtempSync(path.join(os.tmpdir(), "ebo-local-browser-"));
const app = path.resolve(process.env.EBO_TEST_LOCAL_APP || ".");
const result = spawnSync(
  process.execPath,
  [path.join(app, "scripts", "start-local.mjs")],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      EBO_LOCAL_DATA_DIR: data,
      EBO_LOCAL_PORT: "34722",
      EBO_NO_BROWSER: "1",
      OPENAI_API_KEY: "",
    },
  },
);
process.exit(result.status || 0);
