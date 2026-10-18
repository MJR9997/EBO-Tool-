# EBO Studio — Graphics workspace

A local PC workspace for **manually building your own TGML symbol library**, defining reusable equipment graphics, and generating them through an integrated chatbot. The current interface is graphics only. It follows the supplied visual reference: navy navigation, a slate-blue header, larger self-hosted fonts, summary cards, and spacious rounded panels.

This is an independent engineering aid, not a Schneider Electric product. No Schneider symbol library or production equipment is bundled. You supply the actual TGML files and define your system's equipment.

## Run on your Windows PC

Download the **Graphics v2** portable ZIP from the private repository download branch, use **Extract All**, open the extracted `EBO-Studio` folder, and double-click **START-EBO-STUDIO.cmd**. Keep the console window open while using the website. Node.js and the application dependencies are included. No Cloudflare account, separate Node installation, or EBO setup code is required.

Use the same existing account when updating. Projects, the new shared library, templates, chat history, and optional AI settings live under `%LOCALAPPDATA%\EBOStudio\data`, outside the extracted application folder. Back up this entire directory with the app stopped before updating. Do not delete it. See [LOCAL-PC.md](LOCAL-PC.md).

## Graphics workflow

1. Create a graphic with a name you choose.
2. In **My symbol library**, click **Add TGML symbol**. Enter the symbol name and category yourself; upload your TGML file and select the actual Component to save. A selected parent includes its nested components. Repeat for your fan, damper, filter, coil, sensors, and other equipment. The library is shared across your graphics and private to your account.
3. Add library symbols to the canvas. Drag to position them; select a component to enter its equipment label, position, size, and rotation. Duplicate or remove components and define graphic connections manually. Save your edits.
4. In **Templates**, name a template such as `AHU` and add every equipment row manually. Choose its category, label, and TGML variant. No AHU topology, equipment quantities, I/O, or control sequence is inferred. Templates can be saved with missing symbols so the chatbot can request them. Arrange/connect explicitly, edit coordinates, or use **Save canvas as template** to reuse a layout you have drawn.
5. Type **Generate AHU** in **Graphics chat**. The exact saved template name is matched without needing an AI key. Missing symbols produce specific upload requests and leave the current canvas intact. Adding a symbol through such a request assigns it to that template row. Press **Try generation again** after completing the library.
6. A complete template generates directly on the current canvas, replacing its contents. The previous canvas is recorded in **Graphic history** before generation; restore it there if needed. Library items are copied into the project, so later removal from the shared library does not destroy an existing graphic.
7. Choose **Export TGML** to download `graphic.tgml` directly. This graphics workflow does not produce AUT, function-block programs, SOP documents, or I/O schedules.

Templates retain independent component labels and placement. Multiple graphics can reuse the same library and template. The canvas supports up to 250 components; a template supports up to 100 rows. Physical connections are graphics lines, not operating logic.

## Integrated chatbot and optional AI

The chatbot has two clearly identified modes:

- **Template assistant:** available offline with no API key. It recognizes commands such as `Generate AHU` or `Please generate the AHU graphic`, checks your template's required symbols, requests missing TGML, and generates only the complete user-defined template. Unknown names prompt you to define a template first.
- **AI assistant:** optional open-ended graphics advice through OpenAI. Open **Chat settings** from the local browser and enter your own API key and model. The key is saved server-side as `graphics-ai.json` inside the private data directory with restrictive file permissions where supported. The frontend never receives the saved key. Saving marks it configured; a real provider request verifies whether the key/model works. Environment `OPENAI_API_KEY` and `OPENAI_MODEL` remain supported as fallback settings. API usage may incur charges on your account.

AI advice sends chat messages and library/template metadata to OpenAI, excluding original TGML XML and credentials from the conversation payload. It cannot create library symbols or execute changes from arbitrary model-generated actions. Canvas generation is restricted to an explicit named-template command. Provider failures leave the canvas unchanged. Chat history is persisted per graphic, with the latest 100 messages retained; the last 12 messages are used as AI context. This chatbot does not inherit this ChatGPT conversation, browse external websites, or perform EBO runtime validation.

## TGML handling and review

Original selected Component XML, nested content, bindings, converters, scripts and supported root dependencies are preserved semantically in the generated TGML. Each instance gets an independent root component name. The static browser preview sanitizes supported geometry, never executes TGML scripts, and does not reproduce every EBO feature or animation. External images, cross-component references, root dependencies, transforms, and resizing require review in EBO Graphics Editor. A graphic currently uses a 1600 × 1000 export canvas.

TGML uploads are limited to 12 MB. Malformed XML, DTDs and entities are rejected. Choose a TGML export with Component elements; symbols are never invented from an image. Original files are retained in the private library. Actual user symbols have not been provided in this session; automated checks use synthetic fixtures only. **No actual EBO import or runtime validation has been performed.**

Existing project data and earlier engineering APIs remain available for compatibility, but the current interface and chatbot expose only the graphics workflow. Existing project symbols remain usable on their canvases; add the corresponding TGML to the new shared library before using them in a reusable template. The earlier Cloudflare Worker does not implement the new shared graphics routes; this version targets the local Node server and portable Windows package. Cloudflare deployment remains paused.

## Development and verification

Requires Node.js 24 or later. Use the existing checkout, with no additional worktree:

```sh
npm ci --cache /workspace/.npm-cache --no-audit --no-fund
npm run build
npm run local
```

The local launcher uses a free loopback port, opens the browser, and preserves per-user data. `npm run dev` runs Vite with the same authenticated Node backend. `npm start` starts the production backend; build first. Account registration closes after the first account; use a password of at least 12 characters. Hosted remote bootstrap is locked unless explicitly configured. Authentication, project/library/template ownership, session cookies, same-origin checks, and upload restrictions apply to the new graphics routes.

```sh
npm run build
npm test
EBO_PLATFORM=local npm run test:browser
npm run package:windows
```

Tests exercise manual imports, missing-symbol requests, generation, persistent chat/library reuse across graphics, account isolation, secure key storage, retained TGML scripts/dependencies, exports, browser interaction, responsive layout, and launcher persistence. AI transport/schema validation uses a mocked provider; a real AI connection requires the user's own credential. The assembled Windows package's application workflow is exercised with Linux Node in the build environment; execution of `node.exe` and desktop browser opening on Windows remain untested.
