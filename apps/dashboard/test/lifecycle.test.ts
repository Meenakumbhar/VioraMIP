import { beforeEach, describe, expect, it } from "vitest";

// Minimal Web Storage for Node (the mock API persists to local/sessionStorage in the browser).
class MemStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
  clear = () => this.m.clear();
}
Object.assign(globalThis, { localStorage: new MemStorage(), sessionStorage: new MemStorage() });

const { handle } = await import("./handlers.ts");
type J = { id: string; status: string; revisions: { used: number }; service: { category: string } };
const as = (email: string) => handle("POST", "/auth/login", { email, password: "x" });
const err = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e as { status: number; code: string };
  }
  throw new Error("expected an error");
};
const upload = (purpose: string, jobId?: string) => (handle("POST", "/uploads", { fileName: "f.pdf", mimeType: "application/pdf", sizeBytes: 10, purpose, jobId }) as { uploadId: string }).uploadId;

describe("mock API — job lifecycle rules (blueprint 03 §3.2, 07 §4)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("runs submit → assign → proof → changes → proof → approve → deliver, enforcing the rules", () => {
    as("priya@example.test");
    const due = new Date(Date.now() + 86_400_000).toISOString();
    const job = handle("POST", "/jobs", { title: "Test paper", brief: { description: "Twenty-four pages of local news please." }, priority: "standard", dueAt: due, timeZone: "Europe/London" }) as J;
    expect(job.status).toBe("submitted");
    expect(job.service.category).toBe("publication_design"); // Northshire's main service — the client never picks one
    expect(err(() => handle("PATCH", `/jobs/${job.id}`, { status: "in_design" })).status).toBe(403); // clients can't manage jobs

    as("vikram@example.test");
    expect(err(() => handle("PATCH", `/jobs/${job.id}`, { status: "approved" })).code).toBe("invalid_transition");
    const start = { status: "in_design", serviceCategory: "publication_design", assigneeId: "usr_arjun", proofreaderId: "usr_kavya" };
    for (const missing of ["assigneeId", "proofreaderId"]) expect(err(() => handle("PATCH", `/jobs/${job.id}`, { ...start, [missing]: undefined })).status).toBe(422);
    expect(handle("GET", `/jobs/${job.id}`, undefined)).toMatchObject({ status: "submitted" }); // a refused start changes nothing
    const sooner = new Date(Date.now() + 40_000_000).toISOString();
    expect(err(() => handle("PATCH", `/jobs/${job.id}`, { ...start, dueAt: sooner })).status).toBe(422); // moving the client's date needs a reason
    expect(handle("PATCH", `/jobs/${job.id}`, { ...start, dueAt: sooner, dueReason: "Press slot moved" })).toMatchObject({ status: "in_design", dueAt: sooner });

    as("priya@example.test"); // told, not asked
    expect(handle("GET", `/jobs/${job.id}`, undefined)).toMatchObject({ status: "in_design", nextAction: { actor: "staff" } });
    expect((handle("GET", "/notifications", undefined) as { items: { title: string }[] }).items.some((n) => n.title === `Design has started — ${(job as unknown as { number: string }).number}`)).toBe(true);
    as("arjun@example.test"); // the designer does the design work
    const v1 = handle("POST", `/jobs/${job.id}/proofs`, { uploadId: upload("proof", job.id) }) as { id: string };
    as("kavya@example.test"); // nothing reaches the client unchecked
    handle("POST", `/proofs/${v1.id}/check`, { result: "pass" });

    as("priya@example.test");
    expect(err(() => handle("POST", `/proofs/${v1.id}/decision`, { decision: "request_changes" })).code).toBe("comment_required");
    handle("POST", `/proofs/${v1.id}/comments`, { body: "Bigger headline", page: 1, x: 0.5, y: 0.2 });
    const c = handle("POST", `/proofs/${v1.id}/comments`, { body: "And bolder", page: 1 }) as { id: string };
    const reply = handle("POST", `/proofs/${v1.id}/comments`, { body: "Agreed", parentId: c.id }) as { id: string };
    expect(err(() => handle("POST", `/proofs/${v1.id}/comments`, { body: "x", parentId: reply.id })).status).toBe(422); // one level only
    const after = handle("POST", `/proofs/${v1.id}/decision`, { decision: "request_changes" }) as { job: J };
    expect(after.job).toMatchObject({ status: "changes_requested", revisions: { used: 1 } });

    as("vikram@example.test");
    as("arjun@example.test");
    const v2 = handle("POST", `/jobs/${job.id}/proofs`, { uploadId: upload("proof", job.id) }) as { id: string; version: number };
    expect(v2.version).toBe(2);
    as("kavya@example.test");
    handle("POST", `/proofs/${v2.id}/check`, { result: "pass" });

    as("priya@example.test");
    let last = v2;
    for (let round = 2; round <= 6; round++) {
      // no limit on changes
      const { job: j } = handle("POST", `/proofs/${last.id}/decision`, { decision: "request_changes", note: "more" }) as { job: J };
      expect(j).toMatchObject({ status: "changes_requested", revisions: { used: round } });
      as("arjun@example.test");
      last = handle("POST", `/jobs/${job.id}/proofs`, { uploadId: upload("proof", job.id) }) as typeof v2;
      as("kavya@example.test");
      handle("POST", `/proofs/${last.id}/check`, { result: "pass" });
      as("priya@example.test");
    }
    expect((handle("POST", `/proofs/${last.id}/decision`, { decision: "approve" }) as { job: J }).job.status).toBe("approved");
    type Files = { items: { id: string; kind: string }[] };
    const files = () => (handle("GET", `/jobs/${job.id}/files`, undefined) as Files).items;
    for (const f of files()) expect(err(() => handle("GET", `/files/${f.id}/download`, undefined)).code).toBe("download_locked"); // proofs too

    as("vikram@example.test");
    expect(err(() => handle("PATCH", `/jobs/${job.id}`, { status: "printing" })).code).toBe("no_deliverables");
    const final = handle("POST", `/uploads/${upload("deliverable", job.id)}/complete`, {}) as { id: string };

    as("priya@example.test"); // approved but not yet printing: downloads stay locked
    expect(err(() => handle("GET", `/files/${final.id}/download`, undefined)).code).toBe("download_locked");
    expect((handle("GET", "/files", undefined) as { items: { id: string }[] }).items.some((f) => f.id === final.id)).toBe(false);

    as("vikram@example.test");
    expect((handle("PATCH", `/jobs/${job.id}`, { status: "printing" }) as J).status).toBe("printing");

    as("priya@example.test"); // printing unlocks downloads
    expect(handle("GET", `/files/${final.id}/download`, undefined)).toEqual({ name: "f.pdf" });

    as("vikram@example.test");
    expect((handle("PATCH", `/jobs/${job.id}`, { status: "delivered" }) as J).status).toBe("delivered");

    as("priya@example.test");
    const notes = handle("GET", "/notifications", undefined) as { items: { title: string }[] };
    expect(notes.items.some((n) => n.title.startsWith("Final files delivered"))).toBe(true);
    const proofFiles = files().filter((f) => f.kind === "proof");
    expect(proofFiles).toHaveLength(7);

    as("vikram@example.test"); // closing deletes every version for good and keeps the final file and the record
    handle("PATCH", `/jobs/${job.id}`, { status: "closed" });
    expect(files().filter((f) => f.kind !== "brief_asset").map((f) => f.id)).toEqual([final.id]);
    for (const f of proofFiles) expect(err(() => handle("GET", `/files/${f.id}/download`, undefined)).status).toBe(404);
    const kept = (handle("GET", `/jobs/${job.id}/proofs`, undefined) as { items: { file?: object; pages: object[]; decision?: { value: string } }[] }).items;
    expect(kept).toHaveLength(7);
    expect(kept.every((p) => !p.file && !p.pages.length && p.decision)).toBe(true);
    expect((handle("GET", `/jobs/${job.id}/activity`, undefined) as { items: object[] }).items[0]).toMatchObject({ text: "closed the job", note: "7 proof files deleted. Kept: f.pdf" });
    as("priya@example.test");
    expect(handle("GET", `/files/${final.id}/download`, undefined)).toEqual({ name: "f.pdf" });
  });

  it("scopes clients to their own organisation", () => {
    as("priya@example.test");
    const theirs = (handle("GET", "/jobs", undefined) as { items: { id: string }[] }).items[0]!;
    as("grace@example.test");
    expect(err(() => handle("GET", `/jobs/${theirs.id}`, undefined)).status).toBe(404);
    expect(err(() => handle("GET", "/organisations", undefined)).status).toBe(403);
  });

  it("returns a held job to the stage where it was paused", () => {
    as("vikram@example.test");
    const submitted = (handle("GET", "/jobs?status=submitted", undefined) as { items: { id: string }[] }).items[0]!;
    handle("PATCH", `/jobs/${submitted.id}`, { status: "on_hold" });
    expect((handle("PATCH", `/jobs/${submitted.id}`, { status: "in_design" }) as J).status).toBe("submitted");
  });
});
