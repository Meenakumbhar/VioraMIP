/**
 * Six months of finished demo jobs (fictional), so reports have something real to calculate from.
 * Every figure comes from the saved stage changes, never from a number typed in here.
 */
import type { JobStatus, ServiceCategory } from "@viora/contracts";

export type Trace = [status: JobStatus, hours: number][];
export interface PastJob {
  org: string;
  title: string;
  service: { category: ServiceCategory; name: string };
  designer: string;
  /** Stage changes, oldest first, in hours from now (negative). Starts with "submitted". */
  trace: Trace;
  dueHours: number;
  rounds: number;
}

/** Small seeded generator: "Reset demo data" always gives the same history. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CLIENTS: { org: string; perWeek: number; work: [title: string, category: ServiceCategory, service: string][] }[] = [
  { org: "org_northshire", perWeek: 0, work: [["Weekly community paper", "publication_design", "Newspaper pagination"], ["Property supplement", "publication_design", "Editorial pages & supplements"], ["Display ad set", "creative_design", "Advertising design"], ["Subscriber flyer", "print_marketing", "Flyers & leaflets"]] },
  { org: "org_meridian", perWeek: 0.7, work: [["Order of Service set", "specialist_stationery", "Order of Service booklets"], ["Memorial booklet", "specialist_stationery", "Memorial booklets"], ["Attendance cards", "specialist_stationery", "Cards & bookmarks"]] },
  { org: "org_calder", perWeek: 0.8, work: [["Customer brochure", "print_marketing", "Brochures"], ["Catalog update", "print_marketing", "Catalogs & guides"], ["Business stationery set", "print_marketing", "Business stationery"]] },
  { org: "org_harborline", perWeek: 0.55, work: [["Campaign social pack", "creative_design", "Social media creative"], ["Web banner set", "digital_design", "Web banners & digital ads"], ["Pitch deck", "branding_corporate", "Presentations"]] },
];
const DESIGNERS = ["usr_arjun", "usr_rahul", "usr_sneha"];

/** Northshire: [weeks ago, days of work, revision rounds, days late]. Fixed, because the client overview is built around it. */
const NORTHSHIRE: [number, number, number, number][] = [
  [0.7, 2, 1, 0], [1.5, 4, 2, 0], [2.2, 3, 1, 0], [3.3, 4, 2, 0], [3.6, 2, 1, 0], [4.5, 3, 1, 0], [5.2, 6, 3, 1], [5.7, 3, 1, 0], [6.4, 2, 1, 0], [7.3, 4, 2, 0],
  [7.8, 3, 1, 0], [8.5, 3, 1, 0], [9.4, 4, 2, 0], [10.2, 3, 1, 0], [10.7, 2, 1, 0], [11.5, 4, 2, 0], [12.4, 4, 2, 0], [13.3, 3, 1, 0], [14.1, 5, 2, 1], [14.9, 3, 1, 0],
  [15.6, 4, 2, 0], [16.5, 3, 1, 0], [17.4, 4, 2, 0], [18.2, 3, 1, 0], [19.3, 6, 3, 2], [20.1, 3, 1, 0], [21.2, 4, 2, 0], [21.9, 3, 1, 0], [22.6, 4, 2, 0], [23.5, 3, 1, 0],
];

export function pastJobs(): PastJob[] {
  const rand = random(2027);
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)]!;
  const out: PastJob[] = [];

  const add = (c: (typeof CLIENTS)[number], weeksAgo: number, days: number, rounds: number, lateDays: number) => {
    const [title, category, service] = pick(c.work);
    // Share the working days out between the stages this job went through.
    // Every proof is checked before the client sees it; about one in six goes back to the designer first.
    const check = (): [JobStatus, number][] => [...((rand() < 0.17 ? [["internal_check", 0.3], ["in_design", 0.5]] : []) as [JobStatus, number][]), ["internal_check", 0.3], ["proof_ready", 1]];
    const steps: [JobStatus, number][] = [["in_design", 3], ...Array.from({ length: rounds }, () => [...check(), ["changes_requested", 1.5]] as [JobStatus, number][]).flat(), ...check(), ["approved", 0.7]];
    if (category !== "digital_design" && rand() < 0.5) steps.push(["printing", 0.8]);
    const weights = steps.map(([, w]) => w * (0.6 + rand() * 0.8));
    const scale = (days * 24) / weights.reduce((a, b) => a + b, 0);
    const held = rand() < 0.08 ? 24 + rand() * 72 : 0; // some jobs pause for a few days

    const delivered = -weeksAgo * 168;
    const accepted = delivered - days * 24 - held;
    const trace: Trace = [["submitted", accepted - (4 + rand() * 20 + rand() * 12)]];
    let t = accepted;
    steps.forEach(([status], i) => {
      trace.push([status, t]);
      const length = weights[i]! * scale;
      if (i === 0 && held) {
        trace.push(["on_hold", t + length / 2], ["in_design", t + length / 2 + held]);
        t += held;
      }
      t += length;
    });
    trace.push(["delivered", delivered]);
    if (delivered + 72 < 0) trace.push(["closed", delivered + 72]);
    const date = new Date(Date.now() + delivered * 3_600_000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    out.push({
      org: c.org,
      title: `${title}, ${date}`,
      service: { category, name: service },
      designer: pick(DESIGNERS),
      trace,
      dueHours: delivered + (lateDays ? -lateDays * 24 : 6),
      rounds,
    });
    rand(); // keeps every later draw, and so the demo figures, as they were when each job also had a price
  };

  for (const [w, d, r, l] of NORTHSHIRE) add(CLIENTS[0]!, w, d, r, l);
  for (const c of CLIENTS.slice(1)) {
    for (let week = 1; week < 26; week++) {
      if (rand() > c.perWeek) continue;
      add(c, week + rand(), 1.5 + rand() * 4, Math.floor(rand() * 2.6), rand() < 0.14 ? 1 + Math.floor(rand() * 2) : 0);
    }
  }
  return out.sort((a, b) => a.trace[0]![1] - b.trace[0]![1]);
}
