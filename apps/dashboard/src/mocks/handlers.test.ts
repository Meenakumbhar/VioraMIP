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
type J = { id: string; status: string; revisions: { used: number; allowed: number }; service: { category: string } };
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

  it("runs submit → scope → accept → proof → changes → proof → approve → deliver, enforcing the rules", () => {
    as("priya@example.test");
    const due = new Date(Date.now() + 86_400_000).toISOString();
    const job = handle("POST", "/jobs", { title: "Test paper", brief: { description: "Twenty-four pages of local news please." }, priority: "standard", dueAt: due, timeZone: "Europe/London" }) as J;
    expect(job.status).toBe("submitted");
    expect(job.service.category).toBe("publication_design"); // Northshire's main service — the client never picks one
    expect(err(() => handle("PATCH", `/jobs/${job.id}`, { status: "scoping" })).status).toBe(403); // clients can't manage jobs

    as("arjun@example.test");
    expect(err(() => handle("PATCH", `/jobs/${job.id}`, { status: "approved" })).code).toBe("invalid_transition");
    handle("PATCH", `/jobs/${job.id}`, { scope: { summary: "24pp pagination, 1 revision round" }, revisionsAllowed: 1 });

    as("priya@example.test");
    expect((handle("POST", `/jobs/${job.id}/accept-scope`, {}) as J).status).toBe("in_design");

    as("arjun@example.test");
    const v1 = handle("POST", `/jobs/${job.id}/proofs`, { uploadId: upload("proof", job.id) }) as { id: string };

    as("priya@example.test");
    expect(err(() => handle("POST", `/proofs/${v1.id}/decision`, { decision: "request_changes" })).code).toBe("comment_required");
    handle("POST", `/proofs/${v1.id}/comments`, { body: "Bigger headline", page: 1, x: 0.5, y: 0.2 });
    const after = handle("POST", `/proofs/${v1.id}/decision`, { decision: "request_changes" }) as { job: J };
    expect(after.job).toMatchObject({ status: "changes_requested", revisions: { used: 1, allowed: 1 } });

    as("arjun@example.test");
    const v2 = handle("POST", `/jobs/${job.id}/proofs`, { uploadId: upload("proof", job.id) }) as { id: string; version: number };
    expect(v2.version).toBe(2);

    as("priya@example.test");
    expect(err(() => handle("POST", `/proofs/${v2.id}/decision`, { decision: "request_changes", note: "more" })).code).toBe("revision_limit_reached");
    expect((handle("POST", `/proofs/${v2.id}/decision`, { decision: "approve" }) as { job: J }).job.status).toBe("approved");

    as("arjun@example.test");
    expect(err(() => handle("PATCH", `/jobs/${job.id}`, { status: "printing" })).code).toBe("no_deliverables");
    const final = handle("POST", `/uploads/${upload("deliverable", job.id)}/complete`, {}) as { id: string };

    as("priya@example.test"); // approved but not yet printing: downloads stay locked
    expect(err(() => handle("GET", `/files/${final.id}/download`, undefined)).code).toBe("download_locked");
    expect((handle("GET", "/files", undefined) as { items: { id: string }[] }).items.some((f) => f.id === final.id)).toBe(false);

    as("arjun@example.test");
    expect((handle("PATCH", `/jobs/${job.id}`, { status: "printing" }) as J).status).toBe("printing");

    as("priya@example.test"); // printing unlocks downloads
    expect(handle("GET", `/files/${final.id}/download`, undefined)).toEqual({ name: "f.pdf" });

    as("arjun@example.test");
    expect((handle("PATCH", `/jobs/${job.id}`, { status: "delivered" }) as J).status).toBe("delivered");

    as("priya@example.test");
    const notes = handle("GET", "/notifications", undefined) as { items: { title: string }[] };
    expect(notes.items.some((n) => n.title.startsWith("Final files delivered"))).toBe(true);
  });

  it("scopes clients to their own organisation", () => {
    as("priya@example.test");
    const theirs = (handle("GET", "/jobs", undefined) as { items: { id: string }[] }).items[0]!;
    as("grace@example.test");
    expect(err(() => handle("GET", `/jobs/${theirs.id}`, undefined)).status).toBe(404);
    expect(err(() => handle("GET", "/organisations", undefined)).status).toBe(403);
  });

  it("returns a held job to the stage where it was paused", () => {
    as("arjun@example.test");
    const submitted = (handle("GET", "/jobs?status=submitted", undefined) as { items: { id: string }[] }).items[0]!;
    handle("PATCH", `/jobs/${submitted.id}`, { status: "on_hold" });
    expect((handle("PATCH", `/jobs/${submitted.id}`, { status: "in_design" }) as J).status).toBe("submitted");
  });
});
