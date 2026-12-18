/** Placeholder proof page images (SVG data URLs) — stand-ins until the backend renders real PDF pages. */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function pagePreview(title: string, version: number, page: number, w: number, h: number, booklet: boolean): string {
  const m = 48;
  const lines = (x: number, y: number, width: number, count: number) =>
    Array.from({ length: count }, (_, i) => `<rect x="${x}" y="${y + i * 16}" width="${i % 5 === 4 ? width * 0.6 : width}" height="6" rx="3" fill="#d6dce4"/>`).join("");
  let body: string;
  if (booklet) {
    body =
      page === 1
        ? `<ellipse cx="${w / 2}" cy="${h * 0.34}" rx="120" ry="150" fill="#dce2e9"/><rect x="${w / 2 - 180}" y="${h * 0.58}" width="360" height="22" rx="4" fill="#14243A"/>${lines(w / 2 - 140, h * 0.64, 280, 3)}`
        : `<rect x="${m}" y="${m + 40}" width="${w - 2 * m}" height="20" rx="4" fill="#14243A"/>${lines(m, m + 90, w - 2 * m, 30)}`;
  } else {
    const col = (w - 2 * m - 40) / 3;
    body =
      `<rect x="${m}" y="${m}" width="${w - 2 * m}" height="54" fill="#14243A"/>` +
      `<rect x="${m}" y="${m + 76}" width="${(w - 2 * m) * 0.8}" height="26" rx="4" fill="#222B36"/>` +
      `<rect x="${m}" y="${m + 122}" width="${w - 2 * m}" height="300" fill="url(#g)"/>` +
      [0, 1, 2].map((i) => lines(m + i * (col + 20), m + 446, col, 34)).join("") +
      (page % 2 === 0 ? `<rect x="${m + 2 * (col + 20)}" y="${h - m - 220}" width="${col}" height="220" fill="#F4F6F8" stroke="#B4C3D2" stroke-dasharray="6 4"/><text x="${m + 2 * (col + 20) + col / 2}" y="${h - m - 104}" font-family="Open Sans, Arial" font-size="18" fill="#5E6C7C" text-anchor="middle">ADVERT</text>` : "");
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bfd3ec"/><stop offset="1" stop-color="#3478C8"/></linearGradient></defs><rect width="${w}" height="${h}" fill="#fff"/>${body}<text x="${w - m}" y="${h - 18}" font-family="Open Sans, Arial" font-size="14" fill="#5E6C7C" text-anchor="end">${esc(title)} · proof v${version} · page ${page}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
