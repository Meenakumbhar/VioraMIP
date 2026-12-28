/** Step A1 "done when": each role can do only what blueprint 09 §2 allows, tried against the API rather than the list. */
import type { ActivityEvent, Job, JobSummary, Proof, ProofComment } from "@viora/contracts";
import { beforeEach, describe, expect, it } from "vitest";

class MemStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
  clear = () => this.m.clear();
}
Object.assign(globalThis, { localStorage: new MemStorage(), sessionStorage: new MemStorage() });
const { handle } = await import("./handlers.ts");
const { loadDb, saveDb } = await import("./db.ts");

const WHO = { owner: "neha", admin: "vikram", designer: "arjun", proofreader: "kavya", client: "priya" } as const;
type R = keyof typeof WHO;
const as = (r: R) => void handle("POST", "/auth/login", { email: `${WHO[r]}@example.test`, password: "x" });
const get = <T>(path: string) => handle("GET", path, undefined) as T;
const list = <T>(path: string) => get<{ items: T[] }>(path).items;
const status = (fn: () => unknown) => {
  try {
    fn();
    return 200;
  } catch (e) {
    return (e as { status: number }).status;
  }
};
const db = () => loadDb();
const job = (number: string) => db().jobs.find((j) => j.number === number)!;
/** Waiting for the client, designed by Arjun, proofread by Kavya, belongs to Priya's organisation. */
const J = "JOB-0142";
const upload = (purpose: string, jobId: string) => (handle("POST", "/uploads", { fileName: "f.pdf", mimeType: "application/pdf", sizeBytes: 10, purpose, jobId }) as { uploadId: string }).uploadId;
const setStage = (s: Job["status"]) => {
  const d = db();
  d.jobs.find((j) => j.number === J)!.status = s;
  saveDb(d);
};

// Seed once and restore the copy: building six months of history for every case is slow.
const seeded = JSON.stringify(loadDb());
beforeEach(() => {
  sessionStorage.clear();
  saveDb(JSON.parse(seeded));
});

const soon = () => new Date(Date.now() + 9 * 86_400_000).toISOString();
const latestProof = () => {
  const d = db();
  const { id } = d.jobs.find((j) => j.number === J)!;
  return d.proofs.filter((p) => p.jobId === id).sort((a, b) => b.version - a.version)[0]!;
};
const latestComment = () => {
  const proof = latestProof();
  return db().comments.find((c) => c.proofId === proof.id)! as ProofComment;
};
const invite = (role: string) => handle("POST", "/team/invites", { name: "New Person", email: "new@example.test", role });

/** Puts an unchecked proof on J, uploaded by its designer, whoever is signed in. */
const waiting = () => {
  const session = sessionStorage.getItem("viora.demo.session")!;
  as("designer");
  setStage("in_design");
  const p = sendProof();
  sessionStorage.setItem("viora.demo.session", session);
  return p.id;
};
const sendProof = () => handle("POST", `/jobs/${job(J).id}/proofs`, { uploadId: upload("proof", job(J).id) }) as Proof;
const check = (proofId: string, result: "pass" | "return" | "skip", note?: string) => handle("POST", `/proofs/${proofId}/check`, { result, note }) as Job;

/** Every action, and exactly who may do it. Anyone not listed must be refused. */
const ACTIONS: [name: string, allowed: R[], act: () => unknown, stage?: Job["status"]][] = [
  ["submit a request", ["client"], () => handle("POST", "/jobs", { title: "Test paper", brief: { description: "Twenty-four pages of local news please." }, priority: "standard", dueAt: soon(), timeZone: "Europe/London" })],
  ["assign and start a new request", ["owner", "admin"], () => handle("PATCH", `/jobs/${job(J).id}`, { status: "in_design", assigneeId: "usr_sneha", proofreaderId: "usr_vikram" }), "submitted"],
  ["assign a designer", ["owner", "admin"], () => handle("PATCH", `/jobs/${job(J).id}`, { assigneeId: "usr_sneha" })],
  ["assign a proofreader", ["owner", "admin"], () => handle("PATCH", `/jobs/${job(J).id}`, { proofreaderId: "usr_vikram" })],
  ["change the due date", ["owner", "admin"], () => handle("PATCH", `/jobs/${job(J).id}`, { dueAt: soon(), dueReason: "Client sent files late" })],
  ["see who could design a job", ["owner", "admin"], () => get(`/jobs/${job(J).id}/designers`)],
  ["put on hold", ["owner", "admin"], () => handle("PATCH", `/jobs/${job(J).id}`, { status: "on_hold" })],
  ["pick returned work back up", ["owner", "admin", "designer"], () => handle("PATCH", `/jobs/${job(J).id}`, { status: "in_design" }), "changes_requested"],
  ["upload a proof", ["owner", "admin", "designer"], () => handle("POST", `/jobs/${job(J).id}/proofs`, { uploadId: upload("proof", job(J).id) }), "in_design"],
  ["upload a final file", ["owner", "admin", "designer"], () => handle("POST", `/uploads/${upload("deliverable", job(J).id)}/complete`, {}), "approved"],
  ["comment on a proof", ["owner", "admin", "designer", "client"], () => handle("POST", `/proofs/${latestProof().id}/comments`, { body: "Hello", page: 1 })],
  ["mark a comment fixed", ["owner", "admin", "designer"], () => handle("PATCH", `/proof-comments/${latestComment().id}`, { resolved: true })],
  ["comment during the internal check", ["owner", "admin", "designer", "proofreader"], () => handle("POST", `/proofs/${waiting()}/comments`, { body: "Hello", page: 1 })],
  ["pass a proof", ["owner", "admin", "proofreader"], () => handle("POST", `/proofs/${waiting()}/check`, { result: "pass" })],
  ["return a proof", ["owner", "admin", "proofreader"], () => handle("POST", `/proofs/${waiting()}/check`, { result: "return", note: "Fix the folio" })],
  ["skip the check", ["owner", "admin"], () => handle("POST", `/proofs/${waiting()}/check`, { result: "skip", note: "Goes to press at noon" })],
  ["decide on a proof", ["owner", "admin", "client"], () => handle("POST", `/proofs/${latestProof().id}/decision`, { decision: "approve", note: "Confirmed by phone" })],
  ["cancel after design starts", ["owner", "admin"], () => handle("POST", `/jobs/${job(J).id}/cancel`, {})],
  ["list clients", ["owner", "admin"], () => get("/organisations")],
  ["edit a client", ["owner", "admin"], () => handle("PATCH", "/organisations/org_northshire", { mainService: "creative_design" })],
  ["add a client", ["owner", "admin"], () => handle("POST", "/organisations", { name: "New Client", type: "agency", country: "GB", mainService: "creative_design", agreement: { engagementModel: "project" }, contact: { name: "New Contact", email: "contact@example.test" } })],
  ["see a client's history", ["owner", "admin"], () => get("/organisations/org_northshire/history")],
  ["see all of a client's files", ["owner", "admin"], () => get("/files?org=org_northshire")],
  ["invite a contact", ["owner", "admin"], () => handle("POST", "/organisations/org_northshire/invites", { name: "New Contact", email: "contact@example.test" })],
  ["remove a contact's access", ["owner", "admin"], () => handle("PATCH", "/organisations/org_northshire/contacts/usr_tom", { active: false })],
  ["archive a client", ["owner", "admin"], () => handle("PATCH", "/organisations/org_calder", { archived: true })],
  ["create a job for a client", ["owner", "admin"], () => handle("POST", "/organisations/org_calder/jobs", { title: "Phoned in", brief: { description: "A leaflet like the one from last month." }, priority: "standard", dueAt: soon(), timeZone: "Europe/London", askedById: "usr_daniel" })],
  ["change a designer's role", ["owner", "admin"], () => handle("PATCH", "/team/usr_dev", { role: "proofreader" })],
  ["deactivate a designer", ["owner", "admin"], () => handle("PATCH", "/team/usr_dev", { active: false })],
  ["make someone an admin", ["owner"], () => handle("PATCH", "/team/usr_dev", { role: "admin" })],
  ["deactivate an admin", ["owner"], () => handle("PATCH", "/team/usr_vikram", { active: false })],
  ["see the team", ["owner", "admin"], () => get("/team")],
  ["see the activity log", ["owner", "admin"], () => get("/log")],
  ["see what a new client starts with", ["owner", "admin"], () => get("/settings/new-client")],
  ["see the settings", ["owner"], () => get("/settings")],
  ["change the settings", ["owner"], () => handle("PATCH", "/settings", { maxUploadMb: 500 })],
  ["invite a designer", ["owner", "admin"], () => invite("designer")],
  ["invite an admin", ["owner"], () => invite("admin")],
  ["invite an owner", ["owner"], () => invite("owner")],
];

describe.each(ACTIONS)("%s", (_name, allowed, act, stage) => {
  it.each(Object.keys(WHO) as R[])("as %s", (r) => {
    as(r);
    if (stage) setStage(stage);
    // Uploads in progress and notifications aren't changes to anyone's work.
    const state = () => JSON.stringify({ ...db(), activity: 0, audit: 0, uploads: 0, notifications: 0 });
    const entries = () => db().activity.length + db().audit.length;
    const [before, logged] = [state(), entries()];
    const s = status(act);
    if (state() !== before) expect(entries(), "a change that isn't in the log").toBeGreaterThan(logged);
    if (allowed.includes(r)) expect(s).toBe(200);
    // 409: a client may cancel, just not once design has started.
    else expect(r === "client" ? [403, 404, 409] : [403, 404]).toContain(s);
  });
});

describe("who sees what", () => {
  it("limits designers and proofreaders to their own jobs", () => {
    for (const [r, field] of [["designer", "assignee"], ["proofreader", "proofreader"]] as const) {
      as(r);
      const ids = list<JobSummary>("/jobs").map((j) => j.id).sort();
      const mine = db().jobs.filter((j) => j[field]?.id === `usr_${WHO[r]}`).map((j) => j.id).sort();
      expect(ids.length).toBeGreaterThan(0);
      expect(ids).toEqual(mine);
      const other = db().jobs.find((j) => !mine.includes(j.id))!;
      for (const path of ["", "/activity", "/files", "/messages", "/proofs"]) expect(status(() => get(`/jobs/${other.id}${path}`))).toBe(404);
    }
  });

  it("never gives a client a team member's name, email or a studio note", () => {
    // Do the things that name people first, so new records are covered as well as the seed.
    as("admin");
    const id = job(J).id;
    handle("PATCH", `/jobs/${id}`, { assigneeId: "usr_sneha" });
    handle("PATCH", `/jobs/${id}`, { dueAt: soon(), dueReason: "SECRET reason" });
    handle("POST", `/jobs/${id}/messages`, { body: "Hello from us" });

    as("client");
    const names = db().users.filter((u) => u.role !== "client").flatMap((u) => [u.name, u.email, u.id]);
    const paths = ["/me", "/overview", "/jobs", "/files", "/notifications", "/organisation"];
    for (const j of list<JobSummary>("/jobs")) {
      if (j.status === "closed") continue;
      paths.push(...["", "/activity", "/files", "/messages", "/proofs"].map((s) => `/jobs/${j.id}${s}`));
      for (const p of list<Proof>(`/jobs/${j.id}/proofs`)) paths.push(`/proofs/${p.id}`, `/proofs/${p.id}/comments`);
    }
    for (const path of paths) {
      const seen = JSON.stringify(get(path));
      for (const n of [...names, "SECRET", '"proofreader"', '"note":"SECRET']) expect(seen, `${path} shows ${n}`).not.toContain(n);
    }
    expect(get<Job>(`/jobs/${id}`).assignee?.name).toBe("Viora studio");
  });

  it("holds no money: a quote sent with a change is dropped, whoever sends it", () => {
    as("owner");
    const { id } = job(J);
    handle("PATCH", `/jobs/${id}`, { serviceCategory: "digital_design", quote: { amountMinor: 1, currency: "GBP" } });
    expect(JSON.stringify(db())).not.toMatch(/amountMinor|"quote"|adminsSeeMoney/);
  });
});

describe("history", () => {
  it("records every stage change, with who and when", () => {
    as("admin");
    const { id, status: from } = job(J);
    const before = db().stages.length;
    handle("PATCH", `/jobs/${id}`, { status: "on_hold" });
    expect(db().stages).toHaveLength(before + 1);
    expect(db().stages.at(-1)).toMatchObject({ jobId: id, from, to: "on_hold", byId: "usr_vikram" });
    // The last saved stage of every job is its current stage.
    for (const j of db().jobs) expect(db().stages.filter((s) => s.jobId === j.id).at(-1)?.to, j.number).toBe(j.status);
  });

  it("needs a reason to move a deadline, and keeps the old date", () => {
    as("admin");
    const { id, dueAt } = job(J);
    expect(status(() => handle("PATCH", `/jobs/${id}`, { dueAt: soon() }))).toBe(422);
    handle("PATCH", `/jobs/${id}`, { dueAt: soon(), dueReason: "Client sent files late" });
    expect(db().dueChanges.at(-1)).toMatchObject({ jobId: id, from: dueAt, reason: "Client sent files late", byId: "usr_vikram" });
  });

  it("marks a decision made for the client, and refuses one without a reason", () => {
    as("owner");
    const p = latestProof();
    expect(status(() => handle("POST", `/proofs/${p.id}/decision`, { decision: "approve" }))).toBe(422);
    handle("POST", `/proofs/${p.id}/decision`, { decision: "approve", note: "Confirmed by phone" });
    as("client");
    expect(get<Proof>(`/proofs/${p.id}`).decision).toMatchObject({ value: "approved", onBehalf: true, note: "Confirmed by phone", by: { name: "Viora studio" } });
    expect(list<ActivityEvent>(`/jobs/${job(J).id}/activity`)[0]!.text).toContain("on behalf of the client");
  });

  it("keeps the designer and proofreader apart", () => {
    as("admin");
    expect(status(() => handle("PATCH", `/jobs/${job(J).id}`, { assigneeId: "usr_kavya" }))).toBe(422);
    handle("PATCH", `/jobs/${job(J).id}`, { proofreaderId: "usr_vikram" });
    expect(status(() => handle("PATCH", `/jobs/${job(J).id}`, { assigneeId: "usr_vikram" }))).toBe(422);
  });

  it("logs comment fixes, file uploads and changes outside jobs", () => {
    as("owner");
    const c = latestComment();
    handle("PATCH", `/proof-comments/${c.id}`, { resolved: true });
    expect(db().activity[0]!.type).toBe("comment_resolved");
    handle("POST", `/uploads/${upload("attachment", job(J).id)}/complete`, {});
    expect(db().activity[0]!.type).toBe("file_uploaded");
    const n = db().audit.length;
    handle("PATCH", "/organisations/org_northshire", { mainService: "creative_design" });
    invite("designer");
    expect(db().audit).toHaveLength(n + 2);
  });
});

describe("internal check", () => {
  /** Everything Priya's screens can ask for about this job, and every list it could appear in. */
  const clientSees = () => {
    const id = job(J).id;
    const proofs = list<Proof>(`/jobs/${id}/proofs`);
    const paths = ["/overview", "/jobs", "/jobs?status=in_design", "/jobs?status=changes_requested", "/files", "/notifications", "/organisation"];
    paths.push(...["", "/activity", "/files", "/messages", "/proofs"].map((s) => `/jobs/${id}${s}`), ...proofs.flatMap((p) => [`/proofs/${p.id}`, `/proofs/${p.id}/comments`]));
    // As sent over the wire. The chart's week labels follow the clock, so they're left out.
    return JSON.parse(JSON.stringify(Object.fromEntries(paths.map((p) => [p, get(p)])), (k, v) => (k === "weeks" ? undefined : v))) as Record<string, unknown>;
  };

  it.each([["the first version", true], ["a later version", false]])("shows the client nothing at all while %s is checked, returned and sent again", (_n, first) => {
    const d = db();
    const id = job(J).id;
    if (first) {
      const old = d.proofs.filter((p) => p.jobId === id);
      d.files = d.files.filter((f) => !old.some((p) => p.fileId === f.id));
      d.proofs = d.proofs.filter((p) => p.jobId !== id);
      d.activity = d.activity.filter((a) => a.jobId !== id || !/proof/.test(a.text));
    }
    d.jobs.find((j) => j.id === id)!.status = first ? "in_design" : "changes_requested";
    saveDb(d);

    as("client");
    const before = clientSees();
    const same = () => {
      as("client");
      expect(clientSees()).toEqual(before);
      expect(list<JobSummary>("/jobs?status=internal_check")).toEqual([]);
    };

    as("designer");
    const p1 = sendProof();
    same();
    as("admin");
    handle("PATCH", `/jobs/${id}`, { proofreaderId: "usr_vikram" });
    handle("PATCH", `/jobs/${id}`, { proofreaderId: "usr_kavya" });
    same();
    as("proofreader");
    const c = handle("POST", `/proofs/${p1.id}/comments`, { body: "SECRET typo", page: 1 }) as ProofComment;
    expect(c.internal).toBe(true);
    same();
    as("proofreader");
    expect(check(p1.id, "return").status).toBe("in_design");
    same();
    as("designer");
    handle("PATCH", `/proof-comments/${c.id}`, { resolved: true });
    same();
    as("designer");
    const p2 = sendProof();
    expect(p2).toMatchObject({ version: p1.version, attempt: 2 }); // the client never sees a gap in the numbers
    same();

    // Knowing the ids doesn't help: neither proof, its file nor its comments can be reached.
    const files = [p1, p2].map((p) => p.file!.id);
    for (const p of [p1, p2]) {
      expect(status(() => get(`/proofs/${p.id}`))).toBe(404);
      expect(status(() => get(`/proofs/${p.id}/comments`))).toBe(404);
      expect(status(() => handle("POST", `/proofs/${p.id}/comments`, { body: "Hi" }))).toBe(404);
      expect(status(() => handle("POST", `/proofs/${p.id}/decision`, { decision: "approve" }))).toBe(404);
    }

    as("proofreader");
    handle("POST", `/proofs/${p2.id}/comments`, { body: "SECRET note", page: 1 });
    check(p2.id, "pass", "SECRET summary");
    as("client");
    const after = clientSees();
    expect(after[`/jobs/${id}`]).toMatchObject({ status: "proof_ready" });
    expect(list<Proof>(`/jobs/${id}/proofs`)[0]).toMatchObject({ id: p2.id, version: p1.version });
    expect(get<{ items: { title: string }[] }>("/notifications").items[0]!.title).toContain(`Proof v${p1.version} is ready for review`);
    const seen = JSON.stringify(after);
    for (const hidden of ["SECRET", p1.id, '"check"', '"attempt"', '"internal"', "internal check"]) expect(seen).not.toContain(hidden);

    // Even once downloads open, the returned file stays hidden.
    setStage("delivered");
    expect(status(() => get(`/files/${files[1]}/download`))).toBe(200);
    expect(status(() => get(`/files/${files[0]}/download`))).toBe(404);
  });

  it("looks the same to the client when a check is paused and resumed", () => {
    waiting();
    const id = job(J).id;
    as("admin");
    handle("PATCH", `/jobs/${id}`, { status: "on_hold" });
    expect((handle("PATCH", `/jobs/${id}`, { status: "in_design" }) as Job).status).toBe("internal_check");
    as("client");
    expect(JSON.stringify(clientSees())).not.toMatch(/internal.check/);
  });

  it("doesn't count as a client change when a proof is returned", () => {
    const p = waiting();
    const used = job(J).revisions.used;
    as("proofreader");
    expect(status(() => check(p, "return"))).toBe(422); // needs a comment or a note
    check(p, "return", "Fix the folio");
    expect(job(J).revisions.used).toBe(used);
  });

  it("won't let anyone check a proof they uploaded, but an admin can skip with a reason", () => {
    setStage("in_design");
    as("admin");
    const p = sendProof();
    expect(status(() => check(p.id, "pass"))).toBe(403);
    expect(status(() => check(p.id, "return", "Fix the folio"))).toBe(403);
    expect(status(() => check(p.id, "skip"))).toBe(422);
    expect(check(p.id, "skip", "Goes to press at noon").status).toBe("proof_ready");
    expect(db().activity[0]!.note).toContain("Goes to press at noon");
    expect(status(() => check(p.id, "skip", "Goes to press at noon"))).toBe(409); // once only
  });

  it("asks the managers for a proofreader when none is set", () => {
    const d = db();
    delete d.jobs.find((j) => j.number === J)!.proofreader;
    saveDb(d);
    waiting();
    const told = db().notifications.filter((n) => n.title.includes("needs a proofreader")).map((n) => n.userId).sort();
    expect(told).toEqual(["usr_neha", "usr_vikram"]);
  });

  it("can't be bypassed by changing the stage", () => {
    waiting();
    as("owner");
    for (const s of ["proof_ready", "approved", "printing", "delivered"]) expect(status(() => handle("PATCH", `/jobs/${job(J).id}`, { status: s }))).toBe(409);
  });
});
