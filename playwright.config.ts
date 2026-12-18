import { defineConfig } from "@playwright/test";

/** Accessibility scan (axe) of the built apps. Uses the installed Chrome, so no browser download is needed. */
export default defineConfig({
  testDir: "e2e",
  reporter: "list",
  use: { channel: "chrome" },
  webServer: [
    { command: "pnpm --filter @viora/site exec astro preview --port 4400", url: "http://localhost:4400", reuseExistingServer: false },
    { command: "pnpm --filter @viora/dashboard exec vite preview --port 5400 --strictPort", url: "http://localhost:5400", reuseExistingServer: false },
  ],
});
