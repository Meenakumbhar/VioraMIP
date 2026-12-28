// node render.mjs <scene> <out folder> [comma-separated seconds]   Renders the frames; README.md has the ffmpeg step.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
const SCENES = { home: ["home.html", 1600, 760, 12], banner: ["home.html#banner", 1920, 800, 12], "banner-tall": ["home.html#banner-tall", 800, 700, 12], industries: ["industries.html", 1200, 720, 10], "how-we-work": ["how-we-work.html", 1200, 720, 12] };
const [, , name, out, only] = process.argv, [file, width, height, secs] = SCENES[name];
mkdirSync(out, { recursive: true });
const times = only ? only.split(",").map(Number) : Array.from({ length: secs * 30 }, (_, i) => i / 30);
const b = await chromium.launch({ channel: "chrome" });
await Promise.all([0, 1, 2, 3].map(async (w) => {
  const pg = await b.newPage({ viewport: { width, height } });
  await pg.goto(pathToFileURL(import.meta.dirname + "/").href + file);
  await pg.evaluate(() => Promise.all([document.fonts.load("700 20px Inter"), ...[...document.images].map((i) => i.decode())]));
  for (let i = w; i < times.length; i += 4) {
    await pg.evaluate((t) => window.seek(t), times[i]);
    await pg.screenshot({ path: `${out}/${String(i).padStart(4, "0")}.png` });
  }
}));
await b.close();
