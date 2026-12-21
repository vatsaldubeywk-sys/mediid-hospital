import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.js",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:3198",
    channel:
      process.env.BROWSER_CHANNEL ||
      (process.platform === "win32" ? "msedge" : undefined),
    headless: true,
  },
  webServer: {
    command: "node server/index.js --production",
    url: "http://127.0.0.1:3198/api/auth/session",
    timeout: 90000,
    env: {
      PORT: "3198",
      DATABASE_URL: "",
      DATA_DIR: "memory://",
      AI_API_KEY: "",
      SECURE_COOKIE: "false",
    },
  },
});
