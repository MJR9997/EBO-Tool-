import { spawnSync } from "node:child_process";
import path from "node:path";
const result = spawnSync(
  process.execPath,
  [
    path.resolve("node_modules/wrangler/bin/wrangler.js"),
    ...process.argv.slice(2),
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      XDG_CONFIG_HOME:
        process.env.XDG_CONFIG_HOME || path.resolve(".wrangler/config"),
      WRANGLER_SEND_METRICS: "false",
    },
  },
);
process.exit(result.status ?? 1);
