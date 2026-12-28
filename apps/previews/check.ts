/** Draws a two-page PDF and a picture through the real server, against a pretend storage. Runs each time the container is built. */
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { buffer } from "node:stream/consumers";

process.env.PREVIEW_SECRET = "check".repeat(8);
process.env.STORAGE_HOST = ".localhost";
const { server } = await import("./server.ts");

const files = new Map<string, Buffer>();
const storage = createServer(async (req, res) => {
  if (req.method === "PUT") files.set(req.url!, await buffer(req));
  const file = files.get(req.url!);
  res.writeHead(file ? 200 : 404).end(req.method === "GET" ? file : undefined);
});
const listen = (s: Server) => new Promise<string>((ok) => s.listen(0, () => ok(`http://localhost:${(s.address() as AddressInfo).port}`)));
const [here, bucket] = [await listen(server), await listen(storage)];

const draw = async (source: string, max: number, token = process.env.PREVIEW_SECRET) => {
  const pages = Array.from({ length: max }, (_, i) => ({ full: `${bucket}/${i + 1}.jpg`, thumb: `${bucket}/${i + 1}s.jpg` }));
  const res = await fetch(here, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ source, pages }) });
  return res.ok ? res.json() : res.status;
};
const page = (w: number, h: number) => `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]>>`;
files.set("/two.pdf", Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>endobj\n3 0 obj${page(600, 800)}endobj\n4 0 obj${page(800, 400)}endobj\ntrailer<</Root 1 0 R>>\n%%EOF`));
files.set("/broken.pdf", Buffer.from("%PDF-1.4 nothing here"));

assert.deepEqual(await draw(`${bucket}/two.pdf`, 5), { sizes: [[1800, 2400], [2400, 1200]] });
for (const f of ["/1.jpg", "/1s.jpg", "/2.jpg", "/2s.jpg"]) assert.equal(files.get(f)?.subarray(0, 3).toString("hex"), "ffd8ff", f);
assert.ok(files.get("/1s.jpg")!.length < files.get("/1.jpg")!.length);
assert.match(((await draw(`${bucket}/two.pdf`, 1)) as { bad: string }).bad, /2 pages/);
assert.match(((await draw(`${bucket}/broken.pdf`, 5)) as { bad: string }).bad, /damaged/);
files.set("/photo.jpg", files.get("/2.jpg")!);
assert.deepEqual(await draw(`${bucket}/photo.jpg`, 5), { sizes: [[2400, 1200]] });
assert.deepEqual(await draw("https://example.com/x.pdf", 5), { failed: true }); // only our own storage
assert.equal(await draw(`${bucket}/two.pdf`, 5, "wrong"), 401);
console.log("Page pictures work.");
process.exit(0);
