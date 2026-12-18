#!/usr/bin/env node
/**
 * Build-output guardrails (blueprint 03 §4.2, 06 §6). Run after `pnpm build`.
 * Fails if the PUBLIC site contains dashboard code/routes/data, or if dev-only pages leaked into production.
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

const TEXT = new Set([".html", ".js", ".mjs", ".css", ".xml", ".txt", ".json", ".svg", ".webmanifest"]);

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : TEXT.has(extname(p)) ? [p] : [];
  });
}

const failures = [];
function scan(dir, rules) {
  if (!existsSync(dir)) {
    failures.push(`${dir} does not exist — run \`pnpm build\` first`);
    return;
  }
  for (const file of files(dir)) {
    const text = readFileSync(file, "utf8");
    for (const [why, re] of rules) {
      const m = text.match(re);
      if (m) failures.push(`${file}: ${why} → "${m[0].slice(0, 80)}"`);
    }
  }
}

// 1. Public site: only ONE allowed dashboard reference — the Client login link.
scan("apps/site/dist", [
  ["dashboard URL other than the client login link", /dashboard\.vioramemoriesinprints\.com(?!\/login(?=["'?#\s<]))[^"'\s<]*/],
  ["React runtime on the public site", /react-dom|__REACT_DEVTOOLS|react\.production/],
  ["dashboard-only library", /@radix-ui|@tanstack|mockServiceWorker|\bmsw\b/],
  ["dashboard API path", /\/api\/v1\//],
  ["dev-only gallery", /\/dev\/gallery|Component gallery/i],
]);

// 2. Dashboard: no dev gallery or mock worker in production, and it must be noindex.
scan("apps/dashboard/dist", [
  ["dev-only gallery", /Component Gallery/],
  ["mock service worker in a production build", /mockServiceWorker\.js/],
]);
const dashIndex = "apps/dashboard/dist/index.html";
if (existsSync(dashIndex) && !/<meta name="robots" content="noindex, nofollow"/.test(readFileSync(dashIndex, "utf8"))) {
  failures.push(`${dashIndex}: missing noindex meta`);
}

if (failures.length) {
  console.error(`✗ Isolation check failed (${failures.length}):\n  ` + failures.join("\n  "));
  process.exit(1);
}
console.log("✓ Isolation check passed: public site has no dashboard code/routes/data; no dev pages in production; dashboard is noindex.");
