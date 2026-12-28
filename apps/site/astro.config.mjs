// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://vioramemoriesinprints.com",
  output: "static",
  trailingSlash: "never",
  // G is a service category, but its page is top-level (blueprint 03 §1)
  redirects: { "/services/white-label": "/white-label" },
  build: {
    format: "file", // /services.html served as /services (no trailing slashes)
    inlineStylesheets: "auto",
  },
  integrations: [
    sitemap({
      filter: (page) => !/\/(contact\/thank-you|404|legal)(\/|$)/.test(page),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    // The quote form posts to the site's own address, as on the live site
    server: { proxy: { "/api": "http://localhost:8787" } },
    build: {
      // Keep scripts as external files so the CSP can stay `script-src 'self'` (blueprint 05 §5).
      assetsInlineLimit: 0,
    },
  },
});
