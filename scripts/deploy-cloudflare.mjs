import { parse as parseJSONC } from "jsonc-parser";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { setGlobalDispatcher, EnvHttpProxyAgent } from "undici";
if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY)
  setGlobalDispatcher(new EnvHttpProxyAgent());
const fail = (message) => {
  throw new Error(message);
};
const token = process.env.CLOUDFLARE_API_TOKEN;
const setupCode = process.env.EBO_SETUP_CODE;
async function cf(route, optional = false, options = {}) {
  const res = await fetch("https://api.cloudflare.com/client/v4" + route, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
  let data;
  try {
    data = await res.json();
  } catch {
    fail(`Cloudflare returned an unreadable response (HTTP ${res.status}).`);
  }
  if (
    optional &&
    (res.status === 404 || data.errors?.some((e) => e.code === 10007))
  )
    return null;
  if (!res.ok || data.success === false)
    fail(
      `Cloudflare access failed (HTTP ${res.status}; error codes ${(data.errors || []).map((e) => e.code).join(", ") || "unavailable"}). Check token permissions and account scope.`,
    );
  return data.result;
}
function command(args, input) {
  const r = spawnSync(process.execPath, ["scripts/wrangler.mjs", ...args], {
    stdio: input === undefined ? "inherit" : ["pipe", "inherit", "inherit"],
    input,
    env: { ...process.env, CI: "1" },
    encoding: "utf8",
  });
  if (r.status !== 0)
    fail(
      `Cloudflare command '${args.slice(0, 3).join(" ")}' failed. No resources are deleted by this script.`,
    );
}
async function main() {
  if (!token)
    fail(
      "Cloudflare is not connected. Add CLOUDFLARE_API_TOKEN securely in environment settings. Do not put it in chat or source code.",
    );
  if (!setupCode)
    fail(
      "Add EBO_SETUP_CODE securely in environment settings. Choose a private code you will also use for first-account registration.",
    );
  // A proxy-backed placeholder is expected here; do not inspect, print or persist secrets.
  let accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!accountId) {
    const accounts = await cf("/accounts?per_page=50");
    if (accounts.length !== 1)
      fail(
        "Set CLOUDFLARE_ACCOUNT_ID in environment settings to select the intended account.",
      );
    accountId = accounts[0].id;
  }
  if (!/^[a-fA-F0-9]{32}$/.test(accountId))
    fail(
      "CLOUDFLARE_ACCOUNT_ID must be the 32-character account ID from Cloudflare.",
    );
  const base = parseJSONC(readFileSync("wrangler.jsonc", "utf8"));
  const existing = await cf(
    `/accounts/${accountId}/workers/scripts/${base.name}/settings`,
    true,
  );
  if (
    existing &&
    !existing.bindings?.some(
      (b) =>
        b.name === "EBO_STUDIO_MANAGED" && b.text === "engineering-studio/v1",
    )
  )
    fail(
      "A Worker with this name already exists and is not marked as this application. Deployment stopped to preserve it.",
    );
  const deploymentDir = path.resolve(".wrangler/deployment");
  mkdirSync(deploymentDir, { recursive: true, mode: 0o700 });
  const configPath = path.join(deploymentDir, "wrangler.json");
  let previous = null;
  if (existsSync(configPath)) {
    previous = JSON.parse(readFileSync(configPath, "utf8"));
    if (previous.account_id !== accountId || previous.name !== base.name)
      fail(
        "Existing local deployment metadata belongs to another account or Worker. Review it before proceeding.",
      );
  }
  const config = {
    ...base,
    account_id: accountId,
    main: path.resolve(base.main),
    assets: { ...base.assets, directory: path.resolve(base.assets.directory) },
    d1_databases: base.d1_databases.map((binding) => ({
      ...binding,
      migrations_dir: path.resolve(binding.migrations_dir),
      ...(previous?.d1_databases?.find((b) => b.binding === binding.binding)
        ?.database_id
        ? {
            database_id: previous.d1_databases.find(
              (b) => b.binding === binding.binding,
            ).database_id,
          }
        : {}),
    })),
  };
  delete config.$schema;
  writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", {
    mode: 0o600,
  });
  if (!existsSync("dist/index.html"))
    fail("Build the application first with npm run build.");
  console.log(
    "Deploying EBO Studio to the selected Cloudflare account. Existing unrelated Workers are preserved.",
  );
  command(["deploy", "--config", configPath, "--keep-vars"]);
  command([
    "d1",
    "migrations",
    "apply",
    "DB",
    "--remote",
    "--config",
    configPath,
  ]);
  // Send the setup code directly so it cannot enter CLI debug logs or argv.
  await cf(
    `/accounts/${accountId}/workers/scripts/${base.name}/secrets`,
    false,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "BOOTSTRAP_TOKEN",
        text: setupCode,
        type: "secret_text",
      }),
    },
  );
  const subdomain = await cf(`/accounts/${accountId}/workers/subdomain`);
  if (!subdomain?.subdomain)
    fail(
      "Worker uploaded, but this account has no workers.dev subdomain. Configure one in Cloudflare Workers settings before enabling the URL.",
    );
  const url = `https://${base.name}.${subdomain.subdomain}.workers.dev`;
  console.log(
    "Deployment commands completed. Verifying the returned workers.dev address…",
  );
  const status = await fetch(url + "/api/status");
  if (!status.ok)
    fail(
      `Deployment verification failed (HTTP ${status.status}). The Worker URL has not been marked ready.`,
    );
  const state = await status.json();
  if (state.platform !== "cloudflare")
    fail("The deployed URL did not return the expected application status.");
  const page = await fetch(url);
  if (!page.ok || !(await page.text()).includes('id="root"'))
    fail("The deployed application HTML did not pass its smoke check.");
  console.log(`Verified application URL: ${url}`);
  console.log(
    "Create your owner account using the setup code you supplied securely. AI and EBO compatibility are not claimed as verified.",
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
