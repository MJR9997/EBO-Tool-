import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  use: {
    baseURL: "http://127.0.0.1:34722",
    headless: true,
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || "/usr/bin/chromium",
      args: ["--no-sandbox"],
    },
  },
  webServer: {
    command:
      process.env.EBO_PLATFORM === "cloudflare"
        ? "node tests/cloudflare-browser-server.mjs"
        : process.env.EBO_PLATFORM === "local"
          ? "node tests/local-browser-server.mjs"
          : "node tests/browser-server.mjs",
    url: "http://127.0.0.1:34722",
    reuseExistingServer: false,
  },
  workers: 1,
});
