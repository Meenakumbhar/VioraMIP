import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // External files only, so the dashboard CSP can stay `script-src 'self'`.
    assetsInlineLimit: 0,
  },
});
