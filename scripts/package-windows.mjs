import {
  readFile,
  writeFile,
  mkdir,
  cp,
  readdir,
  rm,
  stat,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import JSZip from "jszip";
import { setGlobalDispatcher, EnvHttpProxyAgent } from "undici";
if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY)
  setGlobalDispatcher(new EnvHttpProxyAgent());
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const version = "24.19.0",
  runtimeName = `node-v${version}-win-x64`,
  runtimeArchive = runtimeName + ".zip";
const pinnedSHA =
  "57f71ab3652e797d84acddc79c81cc9ff1c6ddb2a1974cdb83f00fee9bff4c73";
const stage = path.join(root, ".local-build", "windows", "EBO-Studio"),
  release = path.join(root, "release");
const sha = (b) => createHash("sha256").update(b).digest("hex");
function assertX64PE(buffer, label) {
  if (buffer.toString("ascii", 0, 2) !== "MZ")
    throw Error(label + " is not a Windows executable.");
  const pe = buffer.readUInt32LE(0x3c);
  if (
    buffer.toString("ascii", pe, pe + 4) !== "PE\0\0" ||
    buffer.readUInt16LE(pe + 4) !== 0x8664
  )
    throw Error(label + " is not a Windows x64 binary.");
}
async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw Error(`Download failed: HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}
async function main() {
  const source = JSON.parse(
    await readFile(path.join(root, "package.json"), "utf8"),
  );
  const lock = JSON.parse(
    await readFile(path.join(root, "package-lock.json"), "utf8"),
  );
  if (Object.values(lock.packages).some((p) => !p.dev && p.hasInstallScript))
    throw Error(
      "Production install scripts need a Windows packaging review before proceeding.",
    );
  if (!existsSync(path.join(root, "dist", "index.html")))
    throw Error("Build the client before packaging.");
  await rm(stage, { recursive: true, force: true });
  await mkdir(stage, { recursive: true });
  await mkdir(release, { recursive: true });
  await cp(path.join(root, "package.json"), path.join(stage, "package.json"));
  await cp(
    path.join(root, "package-lock.json"),
    path.join(stage, "package-lock.json"),
  );
  const npmCLI = process.env.npm_execpath;
  if (!npmCLI) throw Error("Run this builder using npm run package:windows.");
  console.log("Installing frozen Windows production dependencies...");
  const install = spawnSync(
    process.execPath,
    [
      npmCLI,
      "ci",
      "--prefix",
      stage,
      "--omit=dev",
      "--ignore-scripts",
      "--os=win32",
      "--cpu=x64",
      "--no-audit",
      "--no-fund",
      "--cache",
      path.join(root, ".local-build", "npm-cache"),
    ],
    { stdio: "inherit", cwd: root },
  );
  if (install.status !== 0)
    throw Error("Windows dependency installation failed.");
  const clientOnly = ["@fontsource", "react", "react-dom", "lucide-react"];
  for (const dependency of clientOnly)
    await rm(path.join(stage, "node_modules", dependency), {
      recursive: true,
      force: true,
    });
  const runtimeDependencies = Object.fromEntries(
    Object.entries(source.dependencies).filter(
      ([name]) =>
        !name.startsWith("@fontsource/") && !clientOnly.includes(name),
    ),
  );
  const canvas = path.join(
    stage,
    "node_modules",
    "@napi-rs",
    "canvas-win32-x64-msvc",
    "skia.win32-x64-msvc.node",
  );
  assertX64PE(await readFile(canvas), "Windows canvas module");
  const base = `https://nodejs.org/dist/v${version}/`;
  const manifest = (await download(base + "SHASUMS256.txt")).toString();
  const line = manifest
    .split(/\r?\n/)
    .find((l) => l.trim().endsWith("  " + runtimeArchive));
  if (!line || line.split(/\s+/)[0] !== pinnedSHA)
    throw Error(
      "The official Node checksum manifest does not match the pinned runtime.",
    );
  const cache = path.join(root, ".local-build", runtimeArchive);
  let archive = existsSync(cache)
    ? await readFile(cache)
    : await download(base + runtimeArchive);
  if (sha(archive) !== pinnedSHA)
    throw Error(
      "Node runtime checksum verification failed. No runtime from this download will be used.",
    );
  await writeFile(cache, archive);
  const runtime = await JSZip.loadAsync(archive);
  const exe = await runtime
    .file(runtimeName + "/node.exe")
    ?.async("nodebuffer");
  if (!exe) throw Error("Official Node archive has no node.exe.");
  assertX64PE(exe, "Node runtime");
  await mkdir(path.join(stage, "runtime"), { recursive: true });
  await writeFile(path.join(stage, "runtime", "node.exe"), exe);
  for (const filename of ["LICENSE", "README.md"]) {
    const file = runtime.file(runtimeName + "/" + filename);
    if (file)
      await writeFile(
        path.join(stage, "runtime", filename),
        await file.async("nodebuffer"),
      );
  }
  for (const directory of ["server", "shared", "dist"])
    await cp(path.join(root, directory), path.join(stage, directory), {
      recursive: true,
    });
  await mkdir(path.join(stage, "scripts"), { recursive: true });
  for (const file of ["start-local.mjs", "start-server.mjs"])
    await cp(
      path.join(root, "scripts", file),
      path.join(stage, "scripts", file),
    );
  const launcher = (
    await readFile(path.join(root, "START-EBO-STUDIO.cmd"), "utf8")
  ).replace(/\r?\n/g, "\r\n");
  await writeFile(path.join(stage, "START-EBO-STUDIO.cmd"), launcher);
  await cp(path.join(root, "LOCAL-PC.md"), path.join(stage, "LOCAL-PC.md"));
  await cp(
    path.join(root, "README.md"),
    path.join(stage, "ENGINEERING-NOTES.md"),
  );
  await mkdir(path.join(stage, "build-info"), { recursive: true });
  for (const file of ["package.json", "package-lock.json"])
    await cp(path.join(root, file), path.join(stage, "build-info", file));
  await writeFile(
    path.join(stage, "package.json"),
    JSON.stringify(
      {
        name: source.name,
        version: source.version,
        private: true,
        type: "module",
        engines: source.engines,
        scripts: { start: "node scripts/start-local.mjs" },
        dependencies: runtimeDependencies,
        overrides: source.overrides,
      },
      null,
      2,
    ) + "\n",
  );
  await rm(path.join(stage, "package-lock.json"), { force: true });
  await writeFile(
    path.join(stage, "START-HERE.txt"),
    "EBO STUDIO - GRAPHICS V2 - WINDOWS LOCAL PC\r\n\r\n1. Extract the entire ZIP using Extract All.\r\n2. Double-click START-EBO-STUDIO.cmd in this folder.\r\n3. Keep the console window open; your browser opens automatically.\r\n4. Sign in to your existing account, or create your first account with a password of at least 12 characters.\r\n\r\nStop the old application console before starting this version.\r\nIn My symbol library, add your actual TGML files. Define a template such as AHU, then type Generate AHU in Graphics chat.\r\nNo hosting token or EBO setup code is needed for local use.\r\nNode.js and application dependencies are already included.\r\nProjects are stored under %LOCALAPPDATA%\\EBOStudio\\data.\r\nStop the application before copying that entire data folder for backup.\r\nRead LOCAL-PC.md for details.\r\n",
  );
  await writeFile(
    path.join(stage, "build-info", "runtime-integrity.json"),
    JSON.stringify(
      {
        source: base + runtimeArchive,
        version,
        archiveSHA256: pinnedSHA,
        nodeExeSHA256: sha(exe),
        target: "Windows x64",
        windowsExecutionTested: false,
      },
      null,
      2,
    ) + "\n",
  );
  const zip = new JSZip();
  let count = 0;
  async function add(directory, relative = "EBO-Studio") {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || entry.name === ".bin") continue;
      const absolute = path.join(directory, entry.name),
        name = relative + "/" + entry.name;
      if (entry.isDirectory()) await add(absolute, name);
      else if (entry.isFile()) {
        zip.file(name, await readFile(absolute));
        count++;
      }
    }
  }
  await add(stage);
  const output = path.join(release, "EBO-Graphics-Studio-v2-Windows-x64.zip");
  console.log("Creating portable Windows ZIP...");
  const bytes = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    platform: "DOS",
  });
  await writeFile(output, bytes);
  await writeFile(
    output + ".sha256",
    sha(bytes) + "  " + path.basename(output) + "\n",
  );
  console.log(
    `Created ${output} (${(bytes.length / 1024 / 1024).toFixed(1)} MB; ${count} files).`,
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
