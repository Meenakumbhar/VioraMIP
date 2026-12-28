/** Files in a private Cloudflare R2 bucket. Browsers send and fetch them directly, through short-lived links made here. */
import { AwsClient } from "aws4fetch";

export interface Storage {
  /** Opens an upload: one address for each part of the file. */
  begin(key: string, parts: number): Promise<{ multipart: string; urls: string[] }>;
  /** Joins the parts that arrived. Returns the file's size and first bytes, or null if there is no file. Safe to repeat. */
  finish(key: string, multipart: string): Promise<{ size: number; start: string } | null>;
  /** A download link that works for five minutes. */
  link(key: string, name: string): Promise<string>;
  /** Where a proof's page pictures go, for the designer's browser: one place for each page there may be. */
  places(folder: string, pages: number): Promise<{ full: string; thumb: string }[]>;
  /** How many files are in a folder. */
  count(folder: string): Promise<number>;
  /** A link to one page picture. The same for a whole hour, so browsers keep the picture instead of fetching it again. */
  picture(key: string): Promise<string>;
  /** Deletes for good: one file, or everything in a folder when it ends in "/". Fine if it's already gone. */
  remove(key: string): Promise<void>;
}

const DAY = 86_400;

export function r2(account: string, bucket: string, accessKeyId: string, secretAccessKey: string): Storage {
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto", retries: 3 });
  const at = (key: string, query: Record<string, string> = {}) => `https://${account}.r2.cloudflarestorage.com/${bucket}/${key}?${new URLSearchParams(query)}`;
  const ask = (method: string, url: string, init: RequestInit = {}) => client.fetch(url, { method, signal: AbortSignal.timeout(60_000), ...init });
  const must = async (what: string, res: Response) => {
    if (!res.ok) throw new Error(`File storage refused to ${what}: ${res.status}`);
    return res.text();
  };
  const signed = async (method: string, key: string, seconds: number, query: Record<string, string> = {}, datetime?: string) =>
    (await client.sign(at(key, { ...query, "X-Amz-Expires": String(seconds) }), { method, aws: { signQuery: true, ...(datetime ? { datetime } : {}) } })).url;

  /** The files in a folder, up to 1,000. */
  const inside = async (folder: string) =>
    [...(await must("list files", await ask("GET", at("", { "list-type": "2", prefix: folder })))).matchAll(/<Key>(.+?)<\/Key>/g)].map((m) => m[1]!);

  return {
    async begin(key, parts) {
      const multipart = /<UploadId>(.+?)<\/UploadId>/.exec(await must("open an upload", await ask("POST", at(key, { uploads: "" }))))?.[1];
      if (!multipart) throw new Error("File storage gave no upload id");
      // A day is enough for 2 GB on a slow line, and the links stop working once the upload is finished
      return { multipart, urls: await Promise.all(Array.from({ length: parts }, (_, i) => signed("PUT", key, DAY, { partNumber: String(i + 1), uploadId: multipart }))) };
    },
    async finish(key, multipart) {
      const arrived = await ask("GET", at(key, { uploadId: multipart }));
      const list = (await arrived.text()).match(/<Part>.*?<\/Part>/gs) ?? [];
      if (arrived.ok && list.length) {
        const parts = list.map((p) => `<Part>${/<PartNumber>\d+<\/PartNumber>/.exec(p)![0]}${/<ETag>.+?<\/ETag>/.exec(p)![0]}</Part>`);
        await (await ask("POST", at(key, { uploadId: multipart }), { body: `<CompleteMultipartUpload>${parts.join("")}</CompleteMultipartUpload>` })).text();
      }
      // Whatever the answers above said, this is what counts
      const file = await ask("GET", at(key), { headers: { Range: "bytes=0-7" } });
      if (file.status === 404) return null;
      const start = Buffer.from(await file.arrayBuffer()).toString("latin1");
      if (!file.ok) throw new Error(`File storage refused to read a file: ${file.status}`);
      return { size: Number(file.headers.get("content-range")?.split("/")[1]), start };
    },
    link: (key, name) => signed("GET", key, 300, { "response-content-type": "application/octet-stream", "response-content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}` }),
    places: (folder, pages) => Promise.all(Array.from({ length: pages }, async (_, i) => ({ full: await signed("PUT", `${folder}${i + 1}.jpg`, 3600), thumb: await signed("PUT", `${folder}${i + 1}s.jpg`, 3600) }))),
    count: async (folder) => (await inside(folder)).length,
    picture: (key) => signed("GET", key, 3 * 3600, { "response-content-type": "image/jpeg", "response-cache-control": "private, max-age=7200" }, `${new Date().toISOString().slice(0, 13).replaceAll("-", "")}0000Z`),
    async remove(key) {
      if (!key.endsWith("/")) return void (await must("delete a file", await ask("DELETE", at(key))));
      for (;;) {
        const some = (await inside(key)).slice(0, 50);
        if (!some.length) return;
        await Promise.all(some.map((k) => this.remove(k)));
      }
    },
  };
}
