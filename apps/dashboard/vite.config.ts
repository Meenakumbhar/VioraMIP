import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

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
