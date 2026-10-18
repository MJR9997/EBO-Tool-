// Cross-platform production startup (works in Windows cmd, PowerShell and Unix).
process.env.NODE_ENV = "production";
await import("../server/index.mjs");
