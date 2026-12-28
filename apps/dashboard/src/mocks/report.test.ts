import type { JobSummary, Report, ReportFigures } from "@viora/contracts";
import { Report as ReportSchema } from "@viora/contracts";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db, DbJob, DbProof, DbStage } from "./db.ts";

class MemStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
  clear = () => this.m.clear();
}
Object.assign(globalThis, { localStorage: new MemStorage(), sessionStorage: new MemStorage() });
const { handle } = await import("./handlers.ts");
const { reportCsv } = await import("../lib/report.ts");
const { buildReport } = await import("@viora/studio");

const NOW = Date.parse("2027-01-15T12:00:00Z");
const at = (h: number) => new Date(NOW + h * 3_600_000).toISOString();

/** Two jobs worked out by hand. A: late once its due date is put back, one return, one round, held for 10 hours. B: straight through, late. */
const history = (jobId: string, steps: [DbStage["to"], number][]) => steps.map(([to, h], i): DbStage => ({ jobId, from: steps[i - 1]?.[0] ?? null, to, byId: "x", at: at(h) }));
const job = (id: string, over: object) => ({ id, status: "delivered", organisation: { id: "o1", name: "One" }, service: { category: "creative_design", name: "" }, assignee: { id: "d1", name: "Dee", role: "designer" }, ...over }) as unknown as DbJob;
const proof = (jobId: string, status: string, from: number, to: number) => ({ jobId, createdAt: at(from), check: { status, by: { id: "k" }, at: at(to) } }) as unknown as DbProof;
const db = {
  users: [{ id: "d1", name: "Dee", role: "designer" }, { id: "k", name: "Kay", role: "proofreader" }],
  jobs: [job("A", { dueAt: at(-20), revisions: { used: 1 } }), job("B", { dueAt: at(-60), revisions: { used: 0 }, organisation: { id: "o2", name: "Two" } })],
  stages: [
    ...history("A", [["submitted", -130], ["in_design", -110], ["on_hold", -100], ["in_design", -90], ["internal_check", -80], ["in_design", -78], ["internal_check", -70], ["proof_ready", -69], ["changes_requested", -60], ["internal_check", -50], ["proof_ready", -48], ["approved", -40], ["delivered", -24]]),
    ...history("B", [["submitted", -110], ["in_design", -98], ["internal_check", -70], ["proof_ready", -68], ["approved", -60], ["printing", -58], ["delivered", -50]]),
  ],
  dueChanges: [{ jobId: "A", from: at(-22), to: at(-20), at: at(-40) }, { jobId: "A", from: at(-30), to: at(-22), at: at(-60) }],
  proofs: [proof("A", "returned", -80, -78), proof("A", "passed", -70, -69), proof("A", "passed", -50, -48), proof("B", "skipped", -70, -68)],
} as unknown as Db;

describe("figures, checked by hand", () => {
  const r = buildReport(db, { weeks: 4 }, NOW);
  it("works out each agreed figure", () => {
    expect(r.current).toEqual({
      delivered: 2,
      onTime: 1, // A, by its last due date
      onTimeOriginal: 0, // A's first date was -30, before it was moved twice
      turnaroundDays: expect.closeTo((76 + 48) / 2 / 24, 9), // A: 86 hours less 10 on hold
      firstTime: 1, // B
      revisionRounds: 0.5, // A's internal return isn't a round
      checked: 3, // B's check was skipped, so it isn't one
      returned: 1,
    });
    expect(r.previous).toBeNull();
    expect(r.late.map((j) => j.id)).toEqual(["B"]);
    expect(r.proofreaders).toEqual([{ person: { id: "k", name: "Kay", role: "proofreader" }, checked: 3, returned: 1 }]); // too few to say what's usual
  });
  it("averages the time in each stage, and leaves out holds", () => {
    const h = Object.fromEntries(r.stages.map((s) => [s.stage, s.hours]));
    expect(h).toEqual({ submitted: 16, in_design: (10 + 10 + 8 + 28) / 2, internal_check: 3.5, proof_ready: 12.5, changes_requested: 5, approved: 9, printing: 4 });
    expect(r.stages.filter((s) => s.waitingOn === "client").map((s) => s.stage)).toEqual(["proof_ready"]);
  });
  it("filters by client, service, designer and proofreader", () => {
    const n = (f: object) => buildReport(db, { weeks: 4, ...f }, NOW).current?.delivered ?? 0;
    expect([n({ org: "o1" }), n({ service: "creative_design" }), n({ service: "digital_design" }), n({ assignee: "d1" }), n({ assignee: "k" }), n({ checker: "k" })]).toEqual([1, 2, 0, 2, 0, 1]);
  });
});

describe("report on the demo data", () => {
  const as = (who: string) => handle("POST", "/auth/login", { email: `${who}@example.test`, password: "x" });
  const report = (qs = "") => ReportSchema.parse(handle("GET", `/reports?${qs}`, undefined)) as Report;
  const count = (qs: string) => (handle("GET", `/jobs?${qs}`, undefined) as { items: JobSummary[] }).items.length;
  beforeAll(() => void as("neha"));

  it("opens exactly the jobs behind every number, for every row and filter", () => {
    const same = (f: ReportFigures, qs: string) => {
      expect([f.delivered, f.onTime, f.onTimeOriginal, f.delivered - f.onTime, f.firstTime], qs).toEqual(["delivered", "on_time", "on_time_original", "late", "first_time"].map((s) => count(`report=${s}&${qs}`)));
      const returned = count(`report=returned&${qs}`); // proofs, so at least one for each job
      expect(returned <= f.returned && returned > 0 === f.returned > 0, qs).toBe(true);
    };
    for (const [weeks, bar, bars] of [[4, 1, 4], [12, 1, 12], [26, 2, 13]] as const) {
      const r = report(`weeks=${weeks}`);
      expect(r.weeks).toHaveLength(bars);
      expect(r.weeks.reduce((n, w) => n + w.onTime + w.late, 0)).toBe(r.current!.delivered);
      same(r.current!, `weeks=${weeks}`);
      for (const c of r.clients) same(c.figures, `weeks=${weeks}&org=${c.organisation.id}`);
      for (const s of r.services) same(s.figures, `weeks=${weeks}&service=${s.service}`);
      for (const d of r.designers) same(d.figures, `weeks=${weeks}&assignee=${d.person.id}`);
      for (const [i, w] of r.weeks.entries()) expect(w.onTime + w.late).toBe(count(`report=delivered&weeks=${weeks}&week=${(bars - 1 - i) * bar}`));
    }
    const kavya = report("checker=usr_kavya");
    same(kavya.current!, "checker=usr_kavya");
    same(report("org=org_northshire&service=print_marketing&assignee=usr_sneha").current!, "org=org_northshire&service=print_marketing&assignee=usr_sneha");
  }, 20_000); // hundreds of queries: 3 s alone, longer when the computer is busy

  it("adds up, and agrees with the overview", () => {
    const r = report();
    for (const g of [r.clients, r.services, r.designers]) for (const k of ["delivered", "onTime", "firstTime", "checked", "returned"] as const) expect(g.reduce((n, x) => n + x.figures[k], 0)).toBe(r.current![k]);
    const o = handle("GET", "/overview", undefined) as { performance: { current: { delivered: number; onTimeRate: number; turnaroundDays: number } } };
    expect(o.performance.current).toMatchObject({ delivered: r.current!.delivered, turnaroundDays: r.current!.turnaroundDays, onTimeRate: r.current!.onTime / r.current!.delivered });
    expect(r.current!.onTimeOriginal).toBeLessThan(r.current!.onTime); // the demo shows moved dates
  });

  it("puts the same figures in the CSV, and defuses formulas", () => {
    const r = report();
    r.clients[0]!.organisation.name = '=HYPERLINK("x"), Ltd';
    const csv = reportCsv(r, ["Last 12 weeks"], "Asia/Kolkata", 12);
    const lines = csv.split("\r\n");
    const c = r.current!;
    expect(lines.find((l) => l.startsWith("This period"))).toBe(`This period,${c.delivered},${c.onTime},${Math.round((c.onTime / c.delivered) * 100)},${c.onTimeOriginal},${c.turnaroundDays.toFixed(1)},${c.firstTime},${Math.round((c.firstTime / c.delivered) * 100)},${c.revisionRounds.toFixed(1)},${c.checked},${c.returned}`);
    expect(csv).toContain(`"'=HYPERLINK(""x""), Ltd",${r.clients[0]!.figures.delivered},`);
    for (const d of r.designers) expect(lines.some((l) => l.startsWith(`${d.person.name},${d.figures.delivered},${d.figures.onTime},`))).toBe(true);
  });

  it("refuses anyone else, and bad filters", () => {
    for (const bad of ["weeks=5", "service=nope"]) expect(() => report(bad)).toThrow();
    expect(() => count("report=nope")).toThrow();
    for (const who of ["arjun", "kavya", "priya"]) {
      as(who);
      expect(() => report()).toThrow("access");
      expect(() => count("report=delivered")).toThrow("access");
    }
    as("vikram");
  });
});
