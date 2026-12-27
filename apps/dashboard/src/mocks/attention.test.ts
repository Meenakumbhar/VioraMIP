import type { JobSummary, ManagerOverview } from "@viora/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import type { DbJob, DbStage } from "./db.ts";

class MemStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
  clear = () => this.m.clear();
}
Object.assign(globalThis, { localStorage: new MemStorage(), sessionStorage: new MemStorage() });
const { handle } = await import("./handlers.ts");
const { openJobs, usualTimes } = await import("./attention.ts");

const NOW = Date.parse("2027-01-15T12:00:00Z");
const at = (h: number) => new Date(NOW + h * 3_600_000).toISOString();
const st = (jobId: string, to: DbStage["to"], h: number): DbStage => ({ jobId, from: null, to, byId: "u", at: at(h) });

describe("which jobs need a decision", () => {
  /** Five finished design stays of 10 hours, so 10 hours is usual and over 20 is slow. */
  const history = Array.from({ length: 5 }, (_, i) => [st(`old${i}`, "in_design", -500), st(`old${i}`, "internal_check", -490)]).flat();
  const why = (over: Partial<DbJob>, since = -1) => {
    const job = { id: "j", status: "in_design", dueAt: at(100), createdAt: at(-50), priority: "standard", revisions: { used: 0 }, assignee: { id: "a" }, ...over } as DbJob;
    return openJobs({ jobs: [job], stages: [...history, st("j", job.status, since)] }, NOW)[0]?.reasons;
  };

  it("gives each reason, and none for a job on track", () => {
    expect(why({})).toEqual([]);
    expect(why({ dueAt: at(-1) })).toEqual(["overdue"]);
    expect(why({ assignee: undefined })).toEqual(["no_designer"]);
    expect(why({ status: "internal_check" })).toEqual(["no_proofreader"]);
    expect(why({ dueAt: at(24) })).toEqual(["due_soon"]);
    expect(why({ dueAt: at(25) })).toEqual([]);
    expect(why({ dueAt: at(5), status: "approved" })).toEqual([]); // the client has signed it off
    expect(why({ status: "proof_ready", revisions: { used: 9 } })).toEqual([]); // clients can ask for changes as often as they like
    expect(why({}, -20)).toEqual([]);
    expect(why({}, -21)).toEqual(["slow"]);
  });

  it("leaves out jobs on hold and finished jobs", () => {
    expect(why({ status: "on_hold", dueAt: at(-10), assignee: undefined })).toEqual([]);
    for (const status of ["delivered", "closed", "cancelled"] as const) expect(why({ status, dueAt: at(-10) })).toBeUndefined();
  });

  it("doesn't call anything usual from a few jobs, or from a stay cut short by a hold", () => {
    expect(usualTimes(history).in_design).toBe(10 * 3_600_000);
    expect(usualTimes(history.slice(0, 8)).in_design).toBeUndefined();
    const held = Array.from({ length: 5 }, (_, i) => [st(`h${i}`, "in_design", -500), st(`h${i}`, "on_hold", -499)]).flat();
    expect(usualTimes(held).in_design).toBeUndefined();
  });
});

describe("managers' overview", () => {
  beforeEach(() => handle("POST", "/auth/login", { email: "neha@example.test", password: "x" }));
  const overview = () => handle("GET", "/overview", undefined) as ManagerOverview;
  const count = (qs: string) => (handle("GET", `/jobs?${qs}`, undefined) as { items: JobSummary[] }).items.length;

  it("opens exactly the jobs behind every number", () => {
    const o = overview();
    expect(o.counts).toEqual({ open: count("view=open"), attention: count("view=attention"), onTrack: count("view=on_track"), onHold: count("status=on_hold") });
    expect(o.attention).toHaveLength(o.counts.attention);
    expect(o.schedule).toHaveLength(o.counts.open);
    for (const s of o.stages) expect(s.jobs, s.status).toBe(count(`status=${s.status}`));
    expect(o.stages.reduce((n, s) => n + s.jobs, 0)).toBe(o.counts.open);
    for (const w of o.workload) {
      const total = w.overdue + w.soon + w.later + w.held;
      expect(total, w.person?.name).toBe(count(w.person?.role === "proofreader" ? `proofreader=${w.person.id}&status=internal_check` : `view=open&assignee=${w.person?.id ?? "none"}`));
    }
    const designing = o.workload.filter((w) => w.person?.role !== "proofreader");
    expect(designing.reduce((n, w) => n + w.overdue + w.soon + w.later + w.held, 0)).toBe(o.counts.open);
    for (const c of o.clients) {
      expect(c.overdue).toBe(count(`view=overdue&org=${c.organisation.id}`));
      expect(c.requests + c.requestsBefore).toBe(count(`view=requested_60d&org=${c.organisation.id}`));
    }
    expect(o.performance.current!.delivered).toBe(count("view=delivered_12w"));
  });

  it("puts overdue jobs first and names the clients in the demo that need watching", () => {
    const o = overview();
    expect(o.attention.slice(0, 2).map((a) => a.reasons[0])).toEqual(["overdue", "overdue"]);
    expect(o.clients.map((c) => c.organisation.name)).toEqual(["Meridian Funeral Care", "Calder Print Works", "Harborline Agency"]);
  });

  it("is for managers only, lists included", () => {
    for (const who of ["arjun", "kavya", "priya"]) {
      handle("POST", "/auth/login", { email: `${who}@example.test`, password: "x" });
      expect(handle("GET", "/overview", undefined)).not.toHaveProperty("workload");
      expect(() => handle("GET", "/jobs?view=attention", undefined)).toThrow();
    }
    // As a client, asking about a person changes nothing, so it can't reveal who is on a job.
    expect(count("assignee=usr_arjun")).toBe(count(""));
    expect(count("proofreader=usr_kavya")).toBe(count(""));
  });

  it("copes with an empty studio", () => {
    const before = localStorage.getItem("viora.demo.db.v11")!;
    localStorage.setItem("viora.demo.db.v11", JSON.stringify({ ...JSON.parse(before), jobs: [], stages: [], proofs: [] }));
    const o = overview();
    localStorage.setItem("viora.demo.db.v11", before);
    expect(o).toMatchObject({ counts: { open: 0, attention: 0, onTrack: 0, onHold: 0 }, attention: [], clients: [], performance: { current: null } });
  });
});
