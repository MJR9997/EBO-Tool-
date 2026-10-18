# EBO Studio

A private web engineering workspace for EcoStruxure Building Operation graphics, point mapping and control sequence review. Initial target: **EBO 6.0.4.90 / AS-P**. Changing the target does not establish compatibility. This is an independent engineering tool, not a Schneider product.

## Local PC (selected workflow)

The user now wants the website hosted on their own Windows PC. Use the portable Windows package and double-click `START-EBO-STUDIO.cmd`, or follow [LOCAL-PC.md](LOCAL-PC.md). It includes the Node runtime and dependencies, opens the browser, and preserves projects in the per-user data directory. No Cloudflare token or EBO setup code is required for local use. Cloudflare deployment is paused.

## Run from source

Requires Node.js 24 or newer and npm. Use the existing checkout; no worktree is needed.

```sh
cd /workspace/EBO-Tool-
npm ci --cache /workspace/.npm-cache --no-audit --no-fund
npm run build
npm start
```

The server listens on port 3000. `npm run dev` runs the same authenticated backend with Vite development middleware. Use `node --env-file=.env server/index.mjs` to load an optional local environment file; `npm start` does not automatically load it. Production startup requires the build first.

Create your first account through a local browser. Use a password of at least 12 characters. Registration closes after that first account. Remote first-account creation requires a securely configured `BOOTSTRAP_TOKEN` and the matching workspace setup code; absent that token, remote bootstrap is locked. No default account or password is shipped. `ALLOW_REGISTRATION=1` enables supervised additional account registration. Every account has isolated projects and files; team sharing and password recovery are not implemented.

## Workflow

1. Create a private project; import your actual references. This repository contains no supplied engineering references or sample production equipment.
2. Upload a TGML export. The library enumerates each `Component` subtree, categorizes names heuristically (editable), shows Bind elements, and retains component XML, nested content, scripts/converters and root Script/Style/Metadata/Definitions. Choosing a parent includes its nested subtree. Other root geometry is not copied into a generated design.
3. Review your schematic and enter the proposed equipment interpretation. Choose an actual imported variant for every row before applying. Automatic visual equipment detection and CAD conversion are not implemented. Add/remove instances, reorder, drag/resize, rotate, arrange and explicitly define connections/branches. Connections represent physical order, not operating sequence.
4. Import CSV/XLSX, select a sheet/header row and map the columns. Names are preserved. Invalid/unknown signal types become unspecified and are flagged; addresses are never invented. Map each equipment instance’s bindings independently. Suggestions use exact normalized signal names and equipment tags, and require review. Expected signal types are engineering inputs, not inferred from arbitrary TGML scripts.
5. Upload the SOP and edit the structured sequence, logic rules and modulating PID loops. Record requirement sources, unresolved contradictions, support points and decisions. The brief's reported damper and fan ambiguities are initialized as **unverified open questions**, not treated as inspected SOP findings. An engineer explicitly approves the sequence and individual rules/loops.
6. Save changes. Revisions retain the most recent 50 saved states, including reviewed AI changes. Restore from the history control. Removing equipment removes its mappings, points tagged to that equipment and rules/loops using those points. Untagged/shared support points require explicit engineering review.
7. Run structural checks and download the review ZIP. Design edits use explicit Save; navigation within the app retains drafts, while leaving/reloading warns about unsaved edits.

## Supported references and limits

- **TGML:** XML without DTD/entities, maximum 12 MB. Component XML is preserved semantically, not byte-for-byte. Bindings are scoped to an instance component plus relative named ancestor path. External assets, cross-component references, unnamed/duplicate bindings, root dependencies and collisions across source files require EBO review. Browser previews translate supported geometry to sanitized SVG; they do not execute scripts, replicate all gradients/transforms or reproduce the EBO runtime. Export retains original component subtrees and selected-source root dependencies. Connecting lines are explicitly generated. Resizing/orientation behavior must be checked in EBO.
- **CSV/XLSX:** sheet and column selection, 10,000 data rows per sheet. CSV is UTF-8. Formula cached values are read; formulas/macros are not executed. Legacy XLS requires conversion. Excel archive size is limited to 80 MB expanded / 3,000 entries.
- **DOCX:** paragraph text; layout, embedded drawings, tracked changes and table semantics need original-document review. Same archive limits as XLSX.
- **PDF:** text extraction from the first 50 pages. Scanned images are not OCR'd. Original file download is available.
- **PNG/JPEG/WEBP:** stored as visual references, with no automatic visual interpretation. Review the authenticated inline preview or original file and enter the interpretation.
- **AUT:** reference-only XML structure inspection, or stored with an explicit unsupported-parser message. No native program serializer is generated from inherited metadata.
- **TXT/MD:** source text. CAD and RAR need conversion. Files are limited to 12 MB.

Uploads and projects are stored on the **server** in SQLite and private filesystem files under `DATA_DIR` (default `./data`), never solely in browser local storage. Mount persistent storage in hosted deployments. Files are authorized on every request and served as downloads. No public project or reference links exist.

## Export and EBO validation

The ZIP contains:

- `graphic.tgml`: selected component subtrees with independent component instance names and explicit connections.
- `binding-schedule.csv`: per-instance relative bindings and the actual point names/paths/addresses. The schedule must be applied in EBO; no unverified object-path XML attribute is invented.
- `sequence.md`: editable requirements.
- `function-block-plan.json`: explicit rules/PID parameter plan, **not native AUT, not a verified compiler and not importable program code**.
- `validation.json`: structural errors, warnings and pending tests.
- `project.json`: full editable configuration. Restore/clone from this downloaded JSON is not implemented; server revisions provide undo.
- `EBO-IMPORT-CHECKLIST.md`: concrete nonproduction import, mapping, implementation, compile, simulation and commissioning steps.

Structural checks include empty inputs/equipment, duplicate point names/tags, unmatched tags/rows, unmapped bindings, explicitly specified incompatible signal types, invalid references, unresolved questions, sequence/rule approval and PID parameters/actuator types. They **do not prove** completeness of arbitrary SOP logic, fire/HOA safety, controller resource limits or global TGML script dependencies. Missing feedback/interlocks must be identified from the SOP by engineering review or the optional assistant.

**No EBO import, native AUT compilation, local control simulation or site commissioning has been performed.** A verified target-version AUT fixture, official device metadata/schema and access to a nonproduction EBO installation are required before implementing a native serializer. The brief's original reference files were not attached, so authenticity against those particular symbols cannot yet be validated.

## Assistant

Set `OPENAI_API_KEY` securely in the **server** environment; optional `OPENAI_MODEL` defaults to `gpt-4.1-mini`. Restart the server after configuration. Keys never reach the frontend, project downloads or logs. The API sends the current project and extracted reference text to OpenAI over HTTPS and returns a schema-checked proposal. Uploaded content is treated as untrusted reference data. AI requests need network access to `api.openai.com`.

The assistant is disconnected when no key exists; a configured key is not labeled as a verified connection. Proposals show sources/assumptions and current/proposed sequence text; applying is a separate user action, records a revision and resets sequence approval. Revision history supports undo. It does not share this Codex conversation, perform image analysis or search the web. Official Schneider documentation is linked separately. Authenticated tools connecting this chat to hosted projects are not implemented. No canned model replies are used.

## Host privately

Cloudflare was prepared as an earlier alternative; the current user preference is **local PC hosting**. See [CLOUDFLARE.md](CLOUDFLARE.md) for the tested Worker/D1/R2 target and secure deployment prerequisites. No hosted publication has been confirmed. The original Site ID/address remain unverified and have not been modified; Render is not used.

The following requirements apply to the optional standalone Node/Docker host, not the Cloudflare Worker:

Hosting must provide:

1. Node 24, build command `npm ci && npm run build`, start command `npm start`, port 3000 (or `PORT`). A static-only host cannot run the authenticated backend.
2. A persistent writable volume at `DATA_DIR`, with the entire directory backed up together (SQLite WAL files and uploads). Use one service instance; horizontal scaling/shared database support is not implemented.
3. HTTPS and `COOKIE_SECURE=1`. Enable `TRUST_PROXY=1` only behind one trusted proxy which overwrites forwarded headers; configure the external hostname correctly for same-origin request checks.
4. A secure `BOOTSTRAP_TOKEN` for initial remote enrollment. Create the owner account before opening any broader access, then keep registration closed.
5. Optional AI credential in secure environment settings, not source, browser code or chat. Restrict site access using the hosting platform's existing private access setting.

A multi-stage Dockerfile is supplied as an alternative. Mount `/app/data` and configure environment values securely. Docker packaging is not tested in this environment; direct Node startup is tested. For local HTTP Docker use only, override `COOKIE_SECURE=0`. The Dockerfile otherwise assumes HTTPS termination and secure cookies.

The app includes password hashing (scrypt), HttpOnly SameSite cookies, hashed server-side session tokens, server-side authorization, same-origin mutation checks, login throttling, upload limits, a restrictive production CSP, safe static previews and closed registration after bootstrap. This does not replace a deployment security review, TLS, encrypted backups or an organizational authentication policy. Session expiry is seven days. There is no automated password recovery.

## Checks

```sh
npm run build
npm test
npm run test:browser
npm audit --omit=dev
```

`npm test` runs real Node and Cloudflare API/domain checks using temporary SQLite or D1/R2 storage and synthetic TGML fixtures. `EBO_PLATFORM=cloudflare npm run test:browser` runs the browser workflow against Cloudflare’s local runtime. `npm run cf:check` validates the Worker deployment bundle without publishing. The browser test runs a fresh isolated account and project, imports synthetic TGML, edits mappings, reloads persisted state, downloads an export and checks disconnected AI/mobile layout. Fixtures demonstrate the software workflow; they do not claim Schneider authenticity or EBO compatibility. Browser testing uses `/usr/bin/chromium` by default; set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an installed Chromium elsewhere. Screenshots go to `/tmp/ebo-*.png`. No actual engineering project data or credentials are included in tests.
