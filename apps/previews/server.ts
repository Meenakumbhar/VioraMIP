/**
 * Turns one proof into a picture and a thumbnail for each page.
 * It is given links to that one file and to its pictures, and nothing else: a harmful PDF finds no keys and no other files here.
 */
import { execFile } from "node:child_process";
import { createHash, timingSafeEqual } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdtemp, open, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { json } from "node:stream/consumers";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";

/** Where to read the file, and where to put each page's picture and thumbnail. As many as there may be pages. */
interface Order {
  source: string;
  pages: { full: string; thumb: string }[];
}
/** A problem with the file itself, so trying again won't help. */
class BadFile extends Error {}

const SECRET = process.env.PREVIEW_SECRET ?? "";
const STORAGE = process.env.STORAGE_HOST ?? ".r2.cloudflarestorage.com";
/** The container's disk is its memory, so this has to stay well below what Cloud Run gives it. */
const MAX_BYTES = 1024 ** 3;
const run = async (tool: string, ...args: string[]) => (await promisify(execFile)(tool, args, { timeout: 180_000 })).stdout;

const hash = (s: string) => createHash("sha256").update(s).digest();
const allowed = (header = "") => SECRET.length >= 32 && timingSafeEqual(hash(header), hash(`Bearer ${SECRET}`));

function check(link: string) {
  if (!`.${new URL(link).hostname}`.endsWith(STORAGE)) throw new Error("That link isn't to our storage.");
  return link;
}

async function download(link: string, to: string) {
  const res = await fetch(check(link), { redirect: "error" });
  if (!res.ok || !res.body) throw new Error(`Storage answered ${res.status}`);
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _, next) {
      size += chunk.length;
      next(size > MAX_BYTES ? new BadFile("Files over 1 GB are too large for page pictures.") : null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]), limit, createWriteStream(to));
}
async function upload(link: string, file: string) {
  const res = await fetch(check(link), { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: await readFile(file), redirect: "error" });
  if (!res.ok) throw new Error(`Storage answered ${res.status}`);
}

async function draw({ source, pages }: Order, dir: string) {
  const file = join(dir, "source");
  await download(source, file);
  const f = await open(file);
  const isPdf = (await f.read(Buffer.alloc(5), 0, 5, 0)).buffer.toString("latin1") === "%PDF-";
  await f.close();

  let count = 1;
  if (isPdf) {
    const info = await run("pdfinfo", file).catch((e: { stderr?: string }) => {
      throw new BadFile(/password/i.test(e.stderr ?? "") ? "This PDF needs a password. Export it without one." : "This PDF is damaged. Export it again.");
    });
    count = Number(/^Pages:\s+(\d+)/m.exec(info)?.[1] ?? 0);
    if (!count) throw new BadFile("This PDF has no pages.");
  }
  if (count > pages.length) throw new BadFile(`This PDF has ${count} pages. Page pictures work up to ${pages.length}.`);

  const sizes: [number, number][] = [];
  let next = 0;
  const lane = async () => {
    while (next < count) {
      const i = next++;
      const [full, thumb] = [join(dir, `${i}.jpg`), join(dir, `${i}s.jpg`)];
      if (isPdf) await run("pdftoppm", "-f", `${i + 1}`, "-l", `${i + 1}`, "-singlefile", "-cropbox", "-scale-to", "2400", "-jpeg", "-jpegopt", "quality=82", file, join(dir, `${i}`));
      else await run("vipsthumbnail", file, "--size", "2400x2400>", "--export-profile", "srgb", "-o", `${full}[Q=82,strip]`);
      await run("vipsthumbnail", full, "--size", "260x400", "-o", `${thumb}[Q=75,strip]`);
      sizes[i] = [Number(await run("vipsheader", "-f", "width", full)), Number(await run("vipsheader", "-f", "height", full))];
      await Promise.all([upload(pages[i]!.full, full), upload(pages[i]!.thumb, thumb)]);
      await Promise.all([rm(full), rm(thumb)]);
    }
  };
  await Promise.all([lane(), lane()]);
  return sizes;
}

export const server = createServer(async (req, res) => {
  if (req.method !== "POST" || !allowed(req.headers.authorization)) return void res.writeHead(req.method === "POST" ? 401 : 404).end();
  // The answer can take minutes. A space now and then keeps the line open, and JSON ignores it.
  res.writeHead(200, { "Content-Type": "application/json" });
  res.write(" ");
  const beat = setInterval(() => res.write(" "), 15_000);
  const dir = await mkdtemp(join(tmpdir(), "proof-"));
  try {
    res.end(JSON.stringify({ sizes: await draw((await json(req)) as Order, dir) }));
  } catch (e) {
    const err = e as Error;
    if (!(e instanceof BadFile)) console.error("Drawing failed:", err.message.replaceAll(/https?:\S+/g, "(link)").slice(0, 500)); // links open files, so they stay out of the log
    res.end(JSON.stringify(e instanceof BadFile ? { bad: err.message } : { failed: true }));
  } finally {
    clearInterval(beat);
    await rm(dir, { recursive: true, force: true });
  }
});
if (import.meta.main) {
  if (SECRET.length < 32) throw new Error("PREVIEW_SECRET is missing or shorter than 32 characters.");
  server.listen(Number(process.env.PORT ?? 8080));
  process.on("SIGTERM", () => server.close());
}
