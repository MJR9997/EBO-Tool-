# Run EBO Studio on your Windows PC

Local PC hosting is the selected workflow. This runs the same website in your browser, with its server and saved projects on your own PC. Cloudflare is not used for this workflow, and no hosting token or EBO setup code is required.

## The Windows package

1. Download **EBO-Graphics-Studio-v2-Windows-x64.zip**.
2. Right-click the ZIP and choose **Extract All**. Keep the extracted `EBO-Studio` folder together; do not run files from inside the ZIP viewer.
3. Open that folder and double-click **START-EBO-STUDIO.cmd**.
4. A console stays open and your default browser opens the website. On first use, create your account using your email and a password of at least 12 characters.

The package includes Node.js 24 and the production dependencies. It does not require a separate Node installation, npm commands, a hosting account, administrator installation or an internet connection for the core workflow. The optional AI assistant needs its own server-side API key and internet access; it remains disconnected without one.

Keep the console window open while using the application. Press **Ctrl+C** in that window to stop the server. Reopen the same launcher next time. Starting it again while it is already running opens the existing instance rather than creating another server.

Your projects, account and uploaded files are stored under:

```text
%LOCALAPPDATA%\EBOStudio\data
```

This is outside the application folder so replacing the extracted application folder preserves the saved data. To back up, stop the application and copy the entire data folder, including SQLite/WAL files and uploads. Keep backups private. Do not delete that folder to update the application. Team sharing and password recovery are not implemented.

The website listens only on `127.0.0.1`, so it is available on your PC. It normally uses port 3000; if that port is busy, it selects another available port and opens the actual address automatically. No firewall exception or router port forwarding is needed.

## Graphics workflow

Open **My symbol library**, add your own TGML symbols with manually chosen names and categories, then define **Templates** using that library. In **Graphics chat**, type **Generate AHU** after saving your AHU template. Missing symbols produce upload requests; a complete template generates on the canvas. Generation replaces the canvas and keeps the previous version in **Graphic history**. Choose **Export TGML** to download the graphic.

The Graphics v2 interface uses a navy sidebar, slate-blue header and larger fonts to match the supplied reference image. I/O schedules and control programming are outside this version’s interface.

## Optional assistant

The built-in template chatbot works without a key or internet. For open-ended AI graphics advice, open **Chat settings** from the local browser, enter your own OpenAI API key, and save. The key is stored privately on your PC; saving does not prove the provider accepted it. API usage may be billed to your own OpenAI account.

An environment file remains an alternative:

Create `assistant.env` inside the data folder above if you want to configure the separate API assistant:

```dotenv
OPENAI_API_KEY=your-own-key
OPENAI_MODEL=gpt-4.1-mini
```

Put the real key only in that private local file, never in a chat or the application source. Restart the launcher after editing. It reads only these two assistant settings from the file. The assistant does not inherit this ChatGPT conversation or verify EBO compatibility.

## If you already have Node.js 24

From the complete source checkout on Windows, macOS or Linux:

```sh
npm ci
npm run build
npm run local
```

`npm start` is also cross-platform and starts the production server for advanced use. `npm run local` is recommended for PC use because it selects a free loopback port, uses the persistent per-user data directory and opens the browser. Set `EBO_LOCAL_DATA_DIR` or `EBO_LOCAL_PORT` only if you intentionally need a different local data directory or port. `EBO_NO_BROWSER=1` disables automatic browser opening for headless testing.

## Packaging and validation

`npm run package:windows` builds the frontend and creates the Windows x64 ZIP under `release/`. The builder installs the pinned Windows production dependencies using the frozen lockfile, excludes development dependencies and user data, and verifies the official Node.js Windows runtime ZIP against both its pinned SHA-256 and the official HTTPS checksum manifest. Production dependencies in this lockfile have no install scripts; the cross-platform packaging step does not execute platform-specific installers. The Windows canvas native module is included for PDF handling. The executable's PE machine type is checked as x64.

The launcher and local account/persistence flow are tested in the cloud Linux workspace, including paths with spaces, duplicate startup, restarts and occupied-port fallback. A real Windows execution cannot be claimed because this session cannot access your Windows desktop. The `.cmd` launcher is prepared for Windows 10/11 x64; report the exact message if your PC cannot run it. No application files are installed on your PC until you download and extract the package.

TGML graphics handling and EBO review limitations are described in README.md. This version is graphics only; add your actual TGML symbol files through My symbol library.

## Updating from the first package

1. Stop the old application with Ctrl+C in its console window.
2. Back up the entire data folder listed above.
3. Extract the new Graphics v2 ZIP into a new application folder.
4. Run the new START-EBO-STUDIO.cmd. Use your existing account.

The first package may reopen itself if it is still running, so stop its console before opening the new version. Keep your data folder; existing canvas graphics are preserved. Add symbols to the new shared library to use them in new templates.
