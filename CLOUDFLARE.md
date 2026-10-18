# Cloudflare deployment

Cloudflare deployment is an optional, paused alternative. The current selected workflow is [local PC hosting](LOCAL-PC.md). The application runs as a **Worker**, with **D1** for account/session/project metadata and a **private R2 bucket** for uploaded references, project states and revisions. Project JSON is kept in R2 rather than D1 rows, which avoids D1's per-row size limit. The Vite frontend is served through Worker static assets on the same origin.

The old `.chatgpt.site` address has not been deployed or modified. No Render service is used. Registration at Cloudflare alone does not connect that account to this workspace.

## Connect securely so the agent can deploy

The environment draft declares these fields:

- `CLOUDFLARE_API_TOKEN`: secret sent only to `api.cloudflare.com`. Create a scoped token in [Cloudflare API tokens](https://dash.cloudflare.com/profile/api-tokens). The intended account needs **Workers Scripts: Edit**, **D1: Edit**, **Workers R2 Storage: Edit**, and **Account Settings: Read**. Restrict the token to the intended account. Do not grant access to unrelated accounts or domains.
- `CLOUDFLARE_ACCOUNT_ID`: non-secret account ID, optional when the token can list exactly one accessible account. The account ID is shown in the Cloudflare dashboard; it is not a zone ID or token.
- `EBO_SETUP_CODE`: a private setup code **you choose**, not a Schneider/EBO license or an issued activation code. Enter it as a secret in the environment settings. It is deployed as the Worker's `BOOTSTRAP_TOKEN` and is needed once to create the first owner account. Use a long, unique code and remember it. Do not paste it or the API token into chat or source control.

Save the values in the secure environment settings. Proxy-backed placeholders are supported by using the secrets only through HTTPS to their configured Cloudflare destination. The agent checks presence and the actual scoped API operation without printing credential values. Environment draft saving does not itself execute deployment or publish a website.

## Deploy

From this repository:

```sh
npm ci
npm run build
npm run cf:deploy
```

The script refuses to proceed without the token and setup code. It selects the explicitly configured account or the sole accessible account, checks for an existing Worker with the same name, and refuses to overwrite a Worker lacking this app's `EBO_STUDIO_MANAGED` marker. It writes resource IDs only into the ignored `.wrangler/deployment/` directory. Wrangler provisions the configured D1/R2 bindings, runs additive D1 migrations, and installs the setup code using a secret API call. Existing unrelated Workers are not modified, and the script never deletes databases or buckets. Existing Worker secrets and dashboard variables are retained.

Cloudflare must allow Workers, D1 and R2 in your account. If R2 is not enabled, Cloudflare may require you to enable it and review any billing terms in its dashboard. The script does not upgrade plans, subscribe to paid services or supply billing information. Resource usage remains subject to your account's limits and charges. No paid plan is automatically selected. Large Excel/TGML workloads may exceed free Worker CPU or memory limits and need a smaller input or a separately approved plan change; real project workloads have not been profiled.

A `workers.dev` subdomain must be available in the account. If initial Cloudflare onboarding or subdomain registration requires an account-owner action, finish that step in Cloudflare rather than guessing a URL or changing the old Site's access settings.

After deployment, the script obtains the account's actual subdomain from Cloudflare and checks both `/api/status` and the application HTML. It prints a URL as verified only after those checks pass. A restricted egress policy may need that exact new hostname allowed for verification. No live deployment is claimed until remote verification succeeds.

Open the returned URL, create your owner account using your email, a password of at least 12 characters and the same setup code. Public visitors cannot claim the first account without that code; subsequent registration is closed. The client shell and login page are public, while all projects, files and exports require authentication. D1/R2 are not publicly exposed. Cloudflare Access, custom domains and organizational SSO are not configured automatically.

Optional AI: add `OPENAI_API_KEY` as a **Cloudflare Worker secret**, never a frontend variable. No key is required for other workflows. If the agent's deployment network proxy is used to send this key, declare the appropriate secret requirement before use. Current live AI remains unverified.

## Local Cloudflare development and tests

```sh
npm run build
npm run cf:migrate:local
npm run cf:dev
```

Local development stores D1/R2 state under ignored `.wrangler/state`. The default local-only setup code is `local-development-only`, passed only to `wrangler dev --local`; it is not used in hosted deployments. Never point migrations at production unless deployment is authorized.

```sh
npm run cf:check
npm test
EBO_PLATFORM=cloudflare npm run test:browser
```

The dry run compiles the real Worker and checks its bindings without uploading it. Tests run actual local Cloudflare D1/R2 bindings in isolated temporary directories. The browser scenario exercises account setup, PDF text extraction in the browser, authenticated uploads, design/mapping persistence, downloads and mobile layout. These checks are not a real Cloudflare account deployment and do not establish EBO compatibility.

The Node/SQLite implementation remains available for local development and other hosts. It uses scrypt for passwords; the Worker uses Web Crypto PBKDF2-SHA256 with 100,000 iterations (the supported Cloudflare cap), random 128-bit salts, 256-bit hashes, hashed session tokens, secure HttpOnly SameSite cookies, D1-backed login throttling and per-request ownership checks. Node SQLite files/accounts are not automatically migrated into D1/R2.

PDF paragraph text is extracted in the browser from up to 50 pages to avoid native Node/PDF dependencies in the Worker; originals are privately stored and previewable. Scanned images still require visual review. TGML dependency/runtime limitations, engineering approvals, optional AI and pending native AUT/EBO validation are unchanged; see README.md.
