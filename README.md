# EBO Studio

A local web workspace for building **TGML graphics for Schneider Electric EcoStruxure™ Building Operation (EBO)**. Keep your own TGML symbol library, define reusable equipment templates, generate graphics from simple chat commands, and export TGML files ready to open in EBO Graphics Editor.

> EBO Studio is an independent engineering aid. It is **not** a Schneider Electric product, and no Schneider symbol library or production equipment graphics are bundled — you supply your own TGML files and define your own equipment.

## The problem

Graphics work in EBO is repetitive and manual. Engineers rebuild similar equipment pages — air handling units, fans, dampers, filters, coils, sensors — one by one in EBO Graphics Editor, re-placing the same symbols and re-typing the same labels for every project, with no easy reuse from one job to the next.

EBO Studio tackles that repetition: build a symbol library and equipment templates **once**, then generate consistent graphics from them in seconds, on every project.

## Features

- **Your own TGML symbol library** — upload TGML files, select the component to save (a selected parent includes its nested components), and give each symbol your own name and category. The library is shared across your graphics and private to your account.
- **Visual canvas editor** — place library symbols on the canvas, drag to position them, and set each component's equipment label, position, size and rotation. Duplicate or remove components and draw graphic connections manually (up to 250 components per graphic).
- **Reusable equipment templates** — define a template such as `AHU` as rows of library symbols with their labels and TGML variants (up to 100 rows), or save a canvas you have drawn as a template.
- **Chat-driven generation** — the built-in template assistant works fully offline with no API key. Type `Generate AHU` and it checks the template's required symbols, asks you to upload any that are missing, and generates the graphic on the canvas only when the template is complete. The previous canvas is kept in **Graphic history**, so generation is always reversible.
- **TGML export** — download the finished graphic as a `.tgml` file. Original component XML, nested content, bindings, converters, scripts and supported root dependencies are preserved semantically, and every placed instance gets its own root component name.
- **Optional AI assistant** — for open-ended graphics advice you can plug in your own OpenAI API key. The key is stored server-side only and is never exposed to the frontend. Template generation does not need it.
- **Accounts and local data** — registration closes after the first account; projects, library and templates are owned per account. On the Windows package your data lives outside the app folder (`%LOCALAPPDATA%\EBOStudio\data`), so updating the app never touches your work.

## Tech stack

- **Frontend:** React 19, TypeScript, Vite 7
- **Backend:** Node.js 24, Express 5, Zod validation; SQLite storage for the local/Node deployment
- **Also in the repo:** an optional Cloudflare Workers deployment (Worker + D1 + R2, currently paused — see [CLOUDFLARE.md](CLOUDFLARE.md)) and a `Dockerfile` for the Node server
- **Tests:** Node's built-in test runner and Playwright

## Run it

### Portable Windows package (no Node.js install needed)

The Windows package bundles Node.js and the production dependencies. Extract the ZIP, open the `EBO-Studio` folder and double-click **START-EBO-STUDIO.cmd**; the app opens in your browser on `127.0.0.1`. Full instructions, data locations and update steps are in [LOCAL-PC.md](LOCAL-PC.md).

You can build the package from source with:

```sh
npm run package:windows
```

### From source (Windows, macOS or Linux)

Requires Node.js 24 or later:

```sh
npm ci
npm run build
npm run local
```

`npm run local` picks a free loopback port, uses the persistent per-user data directory and opens your browser. For development, `npm run dev` runs Vite with the same authenticated Node backend; `npm start` starts the production backend (build first).

### Docker

```sh
docker build -t ebo-studio .
docker run -p 3000:3000 -v ebo-data:/app/data ebo-studio
```

Configuration is through environment variables — see `.env.example`. Never commit a real `.env` file or a real API key.

## Workflow in short

1. Add your TGML symbols in **My symbol library** (name and category are yours to choose).
2. Define a **Template** (for example `AHU`) from those symbols, or save a drawn canvas as a template.
3. In **Graphics chat**, type `Generate AHU`. Upload any symbols the assistant asks for, then generate.
4. Adjust the result on the canvas if needed, and choose **Export TGML**.

## Limitations — read before relying on output

- The browser preview is a static, sanitised rendering: it never executes TGML scripts and does not reproduce every EBO feature or animation. **Always review generated TGML in EBO Graphics Editor**; external images, cross-component references and resizing need checking there.
- No EBO import or runtime validation is performed by this tool.
- This graphics workflow does **not** produce AUT/function-block programs, sequences of operation, or I/O schedules. (Earlier engineering project APIs from the original build remain in the codebase for compatibility, but the interface exposes the graphics workflow.)
- TGML uploads are limited to 12 MB; malformed XML, DTDs and entities are rejected.

## Development and verification

```sh
npm run build
npm test
EBO_PLATFORM=local npm run test:browser
```

Tests cover symbol import, missing-symbol requests, generation, library/template reuse across graphics, account isolation, secure key storage, retained TGML scripts and dependencies, exports, and the local launcher. AI transport is tested against a mocked provider; a real AI connection requires your own credential.

## License

[MIT](LICENSE) © 2026 Moustafa Ezzat
