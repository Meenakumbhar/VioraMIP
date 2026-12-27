/** Placeholder proof page images (SVG data URLs) — stand-ins until the backend renders real PDF pages. */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Fictional front page for the demo community paper. */
const STORY = "Traders return to the quay this weekend as the restored market hall opens its doors for the first time in two years. Organizers expect more than sixty stalls, with growers, bakers and makers filling both floors. Parking is free on Saturday until noon, and a shuttle will run from the station every twenty minutes. Volunteers spent the past month painting the upper gallery, where a small exhibition tells the story of the building. The clock above the main door has been repaired and will chime again at ten.";
const STORY_2 = "The council will publish the new bus timetable next week after residents asked for later services on Fridays. Two routes gain an extra evening run, and the school service keeps its present stops. The change follows a survey in the fall, when more than half of those who replied said they could not get home after an evening shift or a show. Fares stay the same. The later runs will be reviewed after six months, and the council says it will look at passenger numbers before adding weekend services. A shelter on Mill Lane is also due to be replaced before spring, with better lighting and a timetable screen. Anyone who relies on the present 6:40 service should check the new times, as it moves ten minutes earlier on weekdays.";
const PHOTO = "<rect width='330' height='190' fill='#c9dbe6'/><circle cx='262' cy='42' r='17' fill='#f6e3bd'/><path d='M0 92q60-26 120-8t210-10v60H0z' fill='#8fa9b5'/><path d='M0 118h330v72H0z' fill='#5f8296'/><path d='M0 134h330M20 150h120M170 158h140M60 174h170' stroke='#83a3b4' stroke-width='2'/><path d='M28 62h74v58H28z' fill='#a4553b'/><path d='M22 64l43-26 43 26z' fill='#5d3327'/><path d='M36 76h12v14H36zM58 76h12v14H58zM80 76h12v14H80z' fill='#f0d9b0'/><path d='M34 98h62v6l-8 8-8-8-8 8-8-8-8 8-8-8-8 8-14-8z' fill='#f4efe6'/><path d='M112 74h44v46h-44z' fill='#d2b48a'/><path d='M108 76l26-18 26 18z' fill='#6f4a35'/><path d='M190 136h96l-14 20h-70z' fill='#263c52'/><path d='M236 60v76' stroke='#3a2c22' stroke-width='3'/><path d='M240 66l40 60h-40z' fill='#f4efe6'/><path d='M232 74l-30 52h30z' fill='#dfd3bf'/>";

function column(text: string, x: number, y: number, chars: number, maxLines: number): string {
  const rows: string[] = [""];
  for (const word of text.split(" ")) {
    const row = rows[rows.length - 1]!;
    if ((row + word).length > chars) rows.push(word);
    else rows[rows.length - 1] = row ? `${row} ${word}` : word;
  }
  return rows.slice(0, maxLines).map((r, i) => `<text x="${x}" y="${y + i * 16.5}" font-size="12.5">${esc(r)}</text>`).join("");
}

function frontPage(version: number): string {
  const headline = version === 1 ? ["Market hall reopens on the quay", "after a long and careful two-year", "restoration by local volunteers"] : ["Market hall reopens on the quay", "after two-year restoration"];
  const y = 172 + headline.length * 46; // everything below moves with the headline
  const rule = (at: number, h = 2) => `<rect x="36" y="${at}" width="728" height="${h}"/>`;
  return `<g font-family="Georgia, 'Times New Roman', serif" fill="#1c1c1c">
<text x="36" y="46" font-size="13">Issue 2</text><text x="400" y="46" font-size="13" text-anchor="middle">Community news for Northshire</text><text x="764" y="46" font-size="13" text-anchor="end">Free</text>${rule(54)}
<text x="400" y="112" font-size="62" font-weight="700" text-anchor="middle" textLength="700" lengthAdjust="spacingAndGlyphs">The Northshire Weekly</text>${rule(132, 3)}
${headline.map((h, i) => `<text x="36" y="${180 + i * 46}" font-size="41" font-weight="700">${h}</text>`).join("")}
<svg x="36" y="${y}" width="430" height="248" viewBox="0 0 330 190">${PHOTO}</svg><text x="36" y="${y + 264}" font-size="12" font-style="italic">The restored hall seen from the harbor wall.</text>
${column(STORY.slice(0, STORY.indexOf("Volunteers")), 484, y + 12, 21, 16)}${column(STORY.slice(STORY.indexOf("Volunteers")), 630, y + 12, 21, 16)}${rule(y + 284)}
<text x="36" y="${y + 322}" font-size="21" font-weight="700">Later buses on</text><text x="36" y="${y + 350}" font-size="21" font-weight="700">Fridays from next month</text>
${column(STORY_2.slice(0, STORY_2.indexOf("Fares")), 36, y + 378, 21, Math.floor((680 - y) / 16.5))}${column(STORY_2.slice(STORY_2.indexOf("Fares")), 184, y + 378, 21, Math.floor((680 - y) / 16.5))}
</g><rect x="336" y="${y + 304}" width="428" height="${756 - y}" fill="#f1e2c8" stroke="#b08a45"/><g font-family="Inter, Arial, sans-serif" fill="#553311"><text x="360" y="${y + 490}" font-size="32" font-weight="600">Spring planting</text><text x="360" y="${y + 528}" font-size="32" font-weight="600">weekend</text><text x="360" y="${y + 566}" font-size="17">Your advertisement here</text></g>`;
}

export function pagePreview(title: string, version: number, page: number, w: number, h: number, booklet: boolean): string {
  const m = 48;
  const lines = (x: number, y: number, width: number, count: number) =>
    Array.from({ length: count }, (_, i) => `<rect x="${x}" y="${y + i * 16}" width="${i % 5 === 4 ? width * 0.6 : width}" height="6" rx="3" fill="#d6dce4"/>`).join("");
  let body: string;
  if (page === 1 && /community paper/i.test(title)) body = frontPage(version);
  else if (booklet) {
    body =
      page === 1
        ? `<ellipse cx="${w / 2}" cy="${h * 0.34}" rx="120" ry="150" fill="#dce2e9"/><rect x="${w / 2 - 180}" y="${h * 0.58}" width="360" height="22" rx="4" fill="#14243A"/>${lines(w / 2 - 140, h * 0.64, 280, 3)}`
        : `<rect x="${m}" y="${m + 40}" width="${w - 2 * m}" height="20" rx="4" fill="#14243A"/>${lines(m, m + 90, w - 2 * m, 30)}`;
  } else {
    const col = (w - 2 * m - 40) / 3;
    body =
      `<rect x="${m}" y="${m}" width="${w - 2 * m}" height="54" fill="#14243A"/>` +
      `<rect x="${m}" y="${m + 76}" width="${(w - 2 * m) * 0.8}" height="26" rx="4" fill="#222B36"/>` +
      `<rect x="${m}" y="${m + 122}" width="${w - 2 * m}" height="300" fill="${["#9fb4bf", "#aab99d", "#cdbb9d", "#b6a9bb"][page % 4]}"/>` +
      [0, 1, 2].map((i) => lines(m + i * (col + 20), m + 446, col, 34)).join("") +
      (page % 2 === 0 ? `<rect x="${m + 2 * (col + 20)}" y="${h - m - 220}" width="${col}" height="220" fill="#F4F6F8" stroke="#B4C3D2" stroke-dasharray="6 4"/><text x="${m + 2 * (col + 20) + col / 2}" y="${h - m - 104}" font-family="Inter, Arial" font-size="18" fill="#5E6C7C" text-anchor="middle">ADVERT</text>` : "");
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/>${body}<text x="${w - m}" y="${h - 18}" font-family="Inter, Arial" font-size="14" fill="#5E6C7C" text-anchor="end">${esc(title)} · proof v${version} · page ${page}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
