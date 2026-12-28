import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cpSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

// PDF.js asks for these by name while it draws a proof (src/lib/pages.ts). The version is in the address, so browsers may keep them.
const pdf = createRequire(import.meta.url).resolve("pdfjs-dist/package.json");
const { version } = createRequire(import.meta.url)(pdf) as { version: string };
for (const folder of ["cmaps", "standard_fonts", "wasm", "iccs"]) cpSync(join(dirname(pdf), folder), join(import.meta.dirname, `public/assets/pdf-${version}`, folder), { recursive: true });

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Same address for the dashboard and the API, as on the live site, so the sign-in cookie works
  server: { proxy: { "/api": "http://localhost:8787" } },
  preview: { proxy: {} }, // the browser tests run without the API
  build: {
    // External files only, so the dashboard CSP can stay `script-src 'self'`.
    assetsInlineLimit: 0,
  },
});
