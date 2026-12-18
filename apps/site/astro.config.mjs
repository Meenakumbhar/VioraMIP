// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

/** Dev-only routes (component gallery). Never injected into production builds. */
const devRoutes = {
  name: "viora-dev-routes",
  hooks: {
    /** @param {{ command: string, injectRoute: (r: { pattern: string, entrypoint: string }) => void }} opts */
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command === "dev") {
        injectRoute({ pattern: "/dev/gallery", entrypoint: "./src/dev/gallery.astro" });
      }
    },
  },
};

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
    devRoutes,
    sitemap({
      filter: (page) => !/\/(dev|contact\/thank-you|404|legal)(\/|$)/.test(page),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    build: {
      // Keep scripts as external files so the CSP can stay `script-src 'self'` (blueprint 05 §5).
      assetsInlineLimit: 0,
    },
  },
});
