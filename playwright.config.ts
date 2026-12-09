import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:3100", locale: "pt-BR" },
  webServer: { command: "npx next dev -p 3100", url: "http://localhost:3100/login", reuseExistingServer: true, timeout: 120_000 },
});
