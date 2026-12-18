import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "test",
  testMatch: "**/*.spec.js",
  use: {
    baseURL: "http://127.0.0.1:3399",
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  },
  webServer: { command: "npm run demo", port: 3399, env: { PORT: "3399" } },
  projects: [
    { name: "computador", use: { viewport: { width: 1366, height: 850 } } },
    { name: "celular", use: { viewport: { width: 390, height: 844 } } },
  ],
});
