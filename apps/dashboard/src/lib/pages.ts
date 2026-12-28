/** Draws the pages of a proof in the browser: a picture and a thumbnail each. Loaded only when a designer sends a proof. */
import { MAX_PROOF_PAGES } from "@viora/contracts";
import * as pdfjs from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ApiError } from "./http.ts";

pdfjs.GlobalWorkerOptions.workerSrc = worker;
/** Fonts, color profiles and decoders that some PDFs need. vite.config.ts puts them here. */
const EXTRAS = `/assets/pdf-${pdfjs.version}`;

export interface Page {
  full: Blob;
  thumb: Blob;
  size: [width: number, height: number];
}

/** Reads the PDF from disk piece by piece, so a large one doesn't fill the memory. */
class FromFile extends pdfjs.PDFDataRangeTransport {
  constructor(private file: File) {
    super(file.size, null);
  }
  override requestDataRange(begin: number, end: number) {
    void this.file.slice(begin, end).arrayBuffer().then((b) => this.onDataRange(begin, new Uint8Array(b)));
  }
}

const LONGEST = 2400; // small newspaper text stays readable at the viewer's largest zoom

function canvas(width: number, height: number) {
  const c = document.createElement("canvas");
  [c.width, c.height] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
  const ctx = c.getContext("2d", { alpha: false })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  return { c, ctx };
}
const jpeg = (c: HTMLCanvasElement, quality: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("No picture"))), "image/jpeg", quality));
async function finish(c: HTMLCanvasElement): Promise<Page> {
  const k = Math.min(1, 260 / c.width, 400 / c.height);
  const small = canvas(c.width * k, c.height * k);
  small.ctx.imageSmoothingQuality = "high";
  small.ctx.drawImage(c, 0, 0, small.c.width, small.c.height);
  const page: Page = { full: await jpeg(c, 0.82), thumb: await jpeg(small.c, 0.75), size: [c.width, c.height] };
  c.width = small.c.width = 0; // gives the memory back now, not some time later
  return page;
}

async function fromPicture(file: File): Promise<Page[]> {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
  const { c, ctx } = canvas(bitmap.width * k, bitmap.height * k);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  return [await finish(c)];
}

async function fromPdf(file: File, progress: (percent: number) => void): Promise<Page[]> {
  const task = pdfjs.getDocument({ range: new FromFile(file), rangeChunkSize: 1024 ** 2, disableAutoFetch: true, disableStream: true, cMapUrl: `${EXTRAS}/cmaps/`, standardFontDataUrl: `${EXTRAS}/standard_fonts/`, wasmUrl: `${EXTRAS}/wasm/`, iccUrl: `${EXTRAS}/iccs/` });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > MAX_PROOF_PAGES) throw new ApiError(0, "no_pictures", `This PDF has ${pdf.numPages} pages. Pages can be shown on screen up to ${MAX_PROOF_PAGES}.`);
    const pages: Page[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: LONGEST / Math.max(width, height) });
      const { c } = canvas(viewport.width, viewport.height);
      await page.render({ canvas: c, viewport, intent: "print" }).promise; // "print" keeps going while the designer is in another tab
      pages.push(await finish(c));
      page.cleanup();
      progress(Math.round((n / pdf.numPages) * 100));
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

/** Throws `no_pictures` when it can't. The proof can still be sent without them. */
export async function drawPages(file: File, progress: (percent: number) => void): Promise<Page[]> {
  try {
    const isPdf = (await file.slice(0, 5).text()) === "%PDF-";
    return await (isPdf ? fromPdf(file, progress) : fromPicture(file));
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error("Drawing the pages failed:", e);
    const name = (e as Error | null)?.name;
    throw new ApiError(0, "no_pictures", name === "PasswordException" ? "This PDF needs a password. Export it without one." : name === "InvalidPDFException" ? "This PDF is damaged. Export it again." : "The pages of this file couldn't be shown on screen.");
  }
}
