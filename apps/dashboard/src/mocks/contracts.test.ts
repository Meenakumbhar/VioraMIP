/** Phase 7 contract review: every mock GET response must parse against @viora/contracts, for every role. */
import { ActivityEvent, FileRef, Job, JobSummary, Me, Message, Notification, Organisation, Proof, ProofComment, TeamMember } from "@viora/contracts";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

class MemStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
  clear = () => this.m.clear();
}
Object.assign(globalThis, { localStorage: new MemStorage(), sessionStorage: new MemStorage() });
const { handle } = await import("./handlers.ts");

/** Lists: every item must match (cursor paging isn't used by the demo yet). */
const Page = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) });
const check = <T extends z.ZodType>(schema: T, path: string) => {
  const r = schema.safeParse(handle("GET", path, undefined));
  if (!r.success) throw new Error(`${path} breaks its contract:\n${r.error.message}`);
  return r.data as z.infer<T>;
};

describe.each(["priya@example.test", "arjun@example.test", "neha@example.test"])("contracts as %s", (email) => {
  beforeAll(() => {
    localStorage.clear();
    sessionStorage.clear();
    handle("POST", "/auth/login", { email, password: "x" });
  });

  it("session, account and notifications", () => {
    check(Me, "/me");
    check(Page(Notification), "/notifications");
  });

  it("every visible job and everything hanging off it", () => {
    const jobs = check(Page(JobSummary), "/jobs").items;
    expect(jobs.length).toBeGreaterThan(0);
    check(Page(FileRef.extend({ job: JobSummary })), "/files");
    for (const j of jobs) {
      check(Job, `/jobs/${j.id}`);
      check(Page(ActivityEvent), `/jobs/${j.id}/activity`);
      check(Page(FileRef), `/jobs/${j.id}/files`);
      check(Page(Message), `/jobs/${j.id}/messages`);
      for (const p of check(Page(Proof), `/jobs/${j.id}/proofs`).items) {
        check(Proof, `/proofs/${p.id}`);
        check(Page(ProofComment), `/proofs/${p.id}/comments`);
      }
    }
  });

  it("organisations and team (by role)", () => {
    if (email.startsWith("priya")) return void check(Organisation, "/organisation");
    for (const o of check(Page(Organisation), "/organisations").items) check(Organisation, `/organisations/${o.id}`);
    check(Page(TeamMember), "/team");
  });
});
