/**
 * Mock API (DEMO). Implements the dashboard endpoints of docs/blueprint/07 §4 in the browser,
 * including the rules the real backend must enforce: org scoping, status transitions, revision limits.
 */
import { Agreement, canClientDownload, JobPatch, NewJobRequest, ProofComment as ProofCommentSchema, SERVICE_LABEL, type ActivityEvent, type Job, type JobStatus, type Me, type Proof } from "@viora/contracts";
import { id, loadDb, resetDb, saveDb, summary, type Db, type DbJob, type DbUser } from "./db.ts";
import { pagePreview } from "./pages.ts";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

const SESSION_KEY = "viora.demo.session"; // per tab, so a client and a staff tab can sit side by side
const now = () => new Date().toISOString();
const ACTIVE: JobStatus[] = ["submitted", "scoping", "in_design", "proof_ready", "changes_requested", "approved", "printing"];

// ---------------------------------------------------------------- helpers
function me(db: Db): DbUser {
  const uid = sessionStorage.getItem(SESSION_KEY);
  const u = db.users.find((x) => x.id === uid && x.active);
  if (!u) throw new HttpError(401, "unauthenticated", "Please sign in.");
  return u;
}
const isStaff = (u: DbUser) => u.role !== "client";
function staffOnly(u: DbUser) {
  if (!isStaff(u)) throw new HttpError(403, "forbidden", "Only the Viora team can do that.");
}
function adminOnly(u: DbUser) {
  if (u.role !== "admin") throw new HttpError(403, "forbidden", "Admins only.");
}
const toMe = (db: Db, u: DbUser): Me => {
  const org = db.orgs.find((o) => o.id === u.orgId);
  return { ...summary(u), email: u.email, timeZone: u.timeZone, notificationPrefs: u.notificationPrefs, ...(org ? { organisation: { id: org.id, name: org.name } } : {}) };
};

function visibleJobs(db: Db, u: DbUser) {
  return isStaff(u) ? db.jobs : db.jobs.filter((j) => j.organisation.id === u.orgId);
}
function getJob(db: Db, u: DbUser, jobId: string): DbJob {
  const j = visibleJobs(db, u).find((x) => x.id === jobId);
  if (!j) throw new HttpError(404, "not_found", "Job not found.");
  return j;
}

function nextAction(db: Db, j: DbJob): Job["nextAction"] {
  const latest = db.proofs.filter((p) => p.jobId === j.id).sort((a, b) => b.version - a.version)[0];
  switch (j.status) {
    case "submitted": return { actor: "staff", label: "Review the request and set the scope" };
    case "scoping": return j.scope ? { actor: "client", label: "Review and accept the scope" } : { actor: "staff", label: "Set the scope and quote" };
    case "in_design": return { actor: "staff", label: "Upload the first proof" };
    case "proof_ready": return { actor: "client", label: `Review proof v${latest?.version ?? 1}` };
    case "changes_requested": return { actor: "staff", label: "Upload a revised proof" };
    case "approved": return { actor: "staff", label: "Upload final files, then mark printing or delivered" };
    case "printing": return { actor: "staff", label: "Mark delivered when printing is complete" };
    case "delivered": return { actor: "client", label: "Download your final files" };
    default: return null;
  }
}
const toJob = (db: Db, j: DbJob): Job => {
  const { heldFrom: _held, ...rest } = j;
  return { ...rest, nextAction: nextAction(db, j) };
};
const toSummary = (j: DbJob) => ({ id: j.id, number: j.number, title: j.title, status: j.status, dueAt: j.dueAt, timeZone: j.timeZone, updatedAt: j.updatedAt, organisation: j.organisation, service: j.service, assignee: j.assignee, priority: j.priority });

/** Record an event and notify the other side of the job. */
function log(db: Db, actor: DbUser, j: DbJob, type: ActivityEvent["type"], text: string, notifyTitle?: string) {
  const at = now();
  j.updatedAt = at;
  db.activity.unshift({ id: id("act"), at, actor: summary(actor), type, jobId: j.id, jobNumber: j.number, text });
  if (!notifyTitle) return;
  const recipients = isStaff(actor)
    ? db.users.filter((u) => u.orgId === j.organisation.id)
    : db.users.filter((u) => (j.assignee ? u.id === j.assignee.id : u.role === "admin") || (u.role === "admin" && type === "created"));
  for (const r of recipients) db.notifications.unshift({ id: id("ntf"), userId: r.id, type, jobId: j.id, title: `${notifyTitle} — ${j.number}`, at });
}

function setStatus(j: DbJob, to: JobStatus) {
  j.status = to;
  j.version++;
}

function toProof(db: Db, p: Db["proofs"][number]): Proof {
  const job = db.jobs.find((j) => j.id === p.jobId)!;
  const file = db.files.find((f) => f.id === p.fileId)!;
  const tall = job.service.category === "specialist_stationery";
  const [w, h] = tall ? [700, 990] : [800, 1100];
  const pages = Array.from({ length: p.pageCount }, (_, i) => ({ number: i + 1, previewUrl: pagePreview(job.title, p.version, i + 1, w, h, tall), width: w, height: h }));
  const { fileId: _f, ...rest } = p;
  return { ...rest, file, pages };
}

function parse<T>(schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } } }, body: unknown): T {
  const r = schema.safeParse(body);
  if (r.success) return r.data;
  const fields = Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
  throw new HttpError(422, "validation_failed", "Please check the highlighted fields.", fields);
}

// ---------------------------------------------------------------- transitions staff may set directly (PATCH)
function assertPatchTransition(u: DbUser, j: DbJob, to: JobStatus, db: Db) {
  const from = j.status;
  const ok =
    (from === "submitted" && to === "scoping") ||
    (ACTIVE.includes(from) && to === "on_hold") ||
    (from === "on_hold" && ACTIVE.includes(to)) ||
    (from === "changes_requested" && to === "in_design") ||
    (from === "approved" && (to === "printing" || to === "delivered")) ||
    (from === "printing" && to === "delivered") ||
    (from === "delivered" && to === "closed") ||
    (u.role === "admin" && to === "cancelled" && ![
      "delivered", "closed", "cancelled"].includes(from));
  if (!ok) throw new HttpError(409, "invalid_transition", `A job can't move from ${from.replace("_", " ")} to ${to.replace("_", " ")}.`);
  if ((to === "delivered" || to === "printing") && !db.files.some((f) => f.jobId === j.id && f.kind === "deliverable")) {
    throw new HttpError(409, "no_deliverables", `Upload the final files before marking the job ${to}.`);
  }
}

// ---------------------------------------------------------------- routes
// Request bodies are untrusted JSON: handlers validate them (zod or explicit checks) before use.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ctx = { db: Db; params: Record<string, string>; query: URLSearchParams; body: any };
type Handler = (c: Ctx) => unknown;
const routes: [string, RegExp, Handler][] = [];
const on = (method: string, pattern: string, h: Handler) =>
  routes.push([method, new RegExp("^" + pattern.replace(/:(\w+)/g, "(?<$1>[^/]+)") + "$"), h]);

// auth
on("POST", "/auth/login", ({ db, body }) => {
  const u = db.users.find((x) => x.email.toLowerCase() === String(body?.email ?? "").trim().toLowerCase() && x.active);
  if (!u || !body?.password) throw new HttpError(401, "invalid_credentials", "That email and password don't match a demo account.");
  sessionStorage.setItem(SESSION_KEY, u.id);
  return { user: toMe(db, u) };
});
on("POST", "/auth/logout", () => {
  sessionStorage.removeItem(SESSION_KEY);
  return null;
});
on("GET", "/auth/session", ({ db }) => ({ user: toMe(db, me(db)), csrfToken: "demo" }));
on("POST", "/demo/reset", () => {
  resetDb();
  return null;
});

// overview
on("GET", "/overview", ({ db }) => {
  const u = me(db);
  const jobs = visibleJobs(db, u);
  const activity = db.activity.filter((a) => jobs.some((j) => j.id === a.jobId)).slice(0, 10);
  const soon = Date.now() + 48 * 3_600_000;
  const overdue = (j: DbJob) => ACTIVE.includes(j.status) && Date.parse(j.dueAt) < Date.now();
  if (!isStaff(u)) {
    const month = new Date().toISOString().slice(0, 7);
    return {
      counts: {
        awaitingReview: jobs.filter((j) => j.status === "proof_ready" || (j.status === "scoping" && j.scope)).length,
        inProgress: jobs.filter((j) => ["submitted", "scoping", "in_design", "changes_requested", "approved", "printing"].includes(j.status)).length,
        deliveredThisMonth: jobs.filter((j) => j.status === "delivered" && j.updatedAt.startsWith(month)).length,
      },
      actionNeeded: jobs.filter((j) => nextAction(db, j)?.actor === "client" && j.status !== "delivered").map((j) => ({ job: toSummary(j), label: nextAction(db, j)!.label })),
      recentJobs: [...jobs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6).map(toSummary),
      activity,
    };
  }
  return {
    counts: {
      newRequests: jobs.filter((j) => j.status === "submitted").length,
      dueIn48h: jobs.filter((j) => ACTIVE.includes(j.status) && Date.parse(j.dueAt) <= soon && Date.parse(j.dueAt) >= Date.now()).length,
      awaitingClient: jobs.filter((j) => nextAction(db, j)?.actor === "client" && j.status !== "delivered").length,
      overdue: jobs.filter(overdue).length,
    },
    myQueue: jobs.filter((j) => j.assignee?.id === u.id && ACTIVE.includes(j.status)).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map(toSummary),
    changesRequested: jobs.filter((j) => j.status === "changes_requested").map(toSummary),
    activity,
  };
});

// jobs

on("GET", "/jobs", ({ db, query }) => {
  const u = me(db);
  const status = query.get("status")?.split(",").filter(Boolean);
  const q = query.get("q")?.toLowerCase().trim();
  const mine = query.get("assignee") === "me";
  const items = visibleJobs(db, u)
    .filter((j) => !status?.length || status.includes(j.status))
    .filter((j) => !q || `${j.number} ${j.title} ${j.organisation.name} ${j.service.name}`.toLowerCase().includes(q))
    .filter((j) => !mine || j.assignee?.id === u.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(toSummary);
  return { items, nextCursor: null };
});

on("POST", "/jobs", ({ db, body }) => {
  const u = me(db);
  if (isStaff(u)) throw new HttpError(403, "forbidden", "Requests are submitted by clients.");
  const data = parse(NewJobRequest, body);
  const org = db.orgs.find((o) => o.id === u.orgId)!;
  db.seq++;
  const at = now();
  const j: DbJob = {
    id: id("job"),
    number: `JOB-${String(db.seq).padStart(4, "0")}`,
    title: data.title,
    status: "submitted",
    version: 1,
    organisation: { id: org.id, name: org.name },
    service: { category: org.mainService, name: SERVICE_LABEL[org.mainService] }, // the client's main service
    brief: data.brief,
    priority: data.priority,
    dueAt: data.dueAt,
    timeZone: data.timeZone,
    revisions: { used: 0, allowed: org.agreement.revisionsAllowedDefault },
    createdAt: at,
    updatedAt: at,
  };
  db.jobs.unshift(j);
  for (const upId of data.uploadIds ?? []) completeUpload(db, u, upId, j.id);
  log(db, u, j, "created", "submitted a new request", data.priority === "urgent" ? "New urgent request" : "New request");
  return toJob(db, j);
});

on("GET", "/jobs/:id", ({ db, params }) => toJob(db, getJob(db, me(db), params.id!)));

on("PATCH", "/jobs/:id", ({ db, params, body }) => {
  const u = me(db);
  staffOnly(u);
  const j = getJob(db, u, params.id!);
  const p = parse(JobPatch, body);
  if (p.scope) {
    if (!["submitted", "scoping"].includes(j.status)) throw new HttpError(409, "invalid_transition", "The scope can only be set before design starts.");
    j.scope = { summary: p.scope.summary, ...(p.scope.quoteRef ? { quoteRef: p.scope.quoteRef } : {}) };
    if (p.revisionsAllowed !== undefined) j.revisions.allowed = p.revisionsAllowed;
    if (j.status === "submitted") setStatus(j, "scoping");
    log(db, u, j, "scope_set", "set the scope", "Scope ready to accept");
  } else if (p.revisionsAllowed !== undefined) {
    j.revisions.allowed = Math.max(p.revisionsAllowed, j.revisions.used);
    log(db, u, j, "scope_set", `set the revision allowance to ${j.revisions.allowed}`);
  }
  if (p.assigneeId) {
    const a = db.users.find((x) => x.id === p.assigneeId && isStaff(x));
    if (!a) throw new HttpError(422, "validation_failed", "Choose a team member.");
    j.assignee = summary(a);
    log(db, u, j, "assigned", `assigned the job to ${a.name}`);
  }
  if (p.dueAt) j.dueAt = p.dueAt;
  if (p.serviceCategory && p.serviceCategory !== j.service.category) {
    j.service = { category: p.serviceCategory, name: SERVICE_LABEL[p.serviceCategory] };
    log(db, u, j, "status_changed", `changed the service to ${SERVICE_LABEL[p.serviceCategory]}`);
  }
  // Resuming a held job returns it to the stage where it was paused.
  if (p.status && j.status === "on_hold" && ACTIVE.includes(p.status)) p.status = j.heldFrom ?? p.status;
  if (p.status && p.status !== j.status) {
    assertPatchTransition(u, j, p.status, db);
    if (p.status === "on_hold") j.heldFrom = j.status;
    setStatus(j, p.status);
    const titles: Partial<Record<JobStatus, string>> = { delivered: "Final files delivered", printing: "Sent to print — final files ready to download", on_hold: "Job put on hold", cancelled: "Job cancelled" };
    const text = p.status === "delivered" ? "delivered the final files" : p.status === "printing" ? "marked the job as printing" : `moved the job to ${p.status.replace("_", " ")}`;
    log(db, u, j, p.status === "delivered" || p.status === "printing" ? "file_delivered" : "status_changed", text, titles[p.status]);
  }
  return toJob(db, j);
});

on("POST", "/jobs/:id/accept-scope", ({ db, params }) => {
  const u = me(db);
  if (isStaff(u)) throw new HttpError(403, "forbidden", "The client accepts the scope.");
  const j = getJob(db, u, params.id!);
  if (j.status !== "scoping" || !j.scope) throw new HttpError(409, "invalid_transition", "There's no scope waiting for acceptance.");
  j.scope.acceptedAt = now();
  setStatus(j, "in_design");
  log(db, u, j, "scope_accepted", "accepted the scope — design has started", "Scope accepted");
  return toJob(db, j);
});

on("POST", "/jobs/:id/cancel", ({ db, params, body }) => {
  const u = me(db);
  const j = getJob(db, u, params.id!);
  const allowed = u.role === "admin" ? !["delivered", "closed", "cancelled"].includes(j.status) : !isStaff(u) && ["submitted", "scoping"].includes(j.status);
  if (!allowed) throw new HttpError(409, "invalid_transition", "This job can no longer be cancelled here. Message the team instead.");
  setStatus(j, "cancelled");
  log(db, u, j, "status_changed", `cancelled the job${body?.reason ? `: ${body.reason}` : ""}`, "Job cancelled");
  return toJob(db, j);
});

on("GET", "/jobs/:id/activity", ({ db, params }) => {
  const j = getJob(db, me(db), params.id!);
  return { items: db.activity.filter((a) => a.jobId === j.id), nextCursor: null };
});

// uploads + files
on("POST", "/uploads", ({ db, body }) => {
  me(db);
  const up = { id: id("upl"), fileName: String(body.fileName), mimeType: String(body.mimeType || "application/octet-stream"), sizeBytes: Number(body.sizeBytes), purpose: body.purpose, ...(body.jobId ? { jobId: body.jobId } : {}) };
  if (up.sizeBytes > 2 * 1024 ** 3) throw new HttpError(413, "too_large", "Files can be up to 2 GB each.");
  db.uploads.push(up);
  return { uploadId: up.id, uploadUrl: `mock://storage/${up.id}`, method: "PUT", headers: {}, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
});
function completeUpload(db: Db, u: DbUser, uploadId: string, jobId?: string) {
  const up = db.uploads.find((x) => x.id === uploadId);
  if (!up) throw new HttpError(404, "not_found", "Upload not found.");
  const f = { id: id("fil"), name: up.fileName, sizeBytes: up.sizeBytes, mimeType: up.mimeType, kind: up.purpose, uploadedBy: summary(u), uploadedAt: now(), ...((jobId ?? up.jobId) ? { jobId: jobId ?? up.jobId } : {}) };
  db.files.push(f);
  db.uploads = db.uploads.filter((x) => x.id !== uploadId);
  return f;
}
on("POST", "/uploads/:id/complete", ({ db, params }) => {
  const u = me(db);
  const up = db.uploads.find((x) => x.id === params.id);
  if (up?.purpose === "deliverable") {
    staffOnly(u);
    const j = getJob(db, u, up.jobId!);
    if (!["approved", "printing", "delivered"].includes(j.status)) throw new HttpError(409, "invalid_transition", "Final files can be added once a proof is approved.");
  }
  if (up?.jobId) getJob(db, u, up.jobId);
  const { jobId: _j, ...f } = completeUpload(db, u, params.id!);
  return f;
});
on("GET", "/jobs/:id/files", ({ db, params, query }) => {
  const j = getJob(db, me(db), params.id!);
  const kind = query.get("kind");
  return { items: db.files.filter((f) => f.jobId === j.id && (!kind || f.kind === kind)).map(({ jobId: _j, ...f }) => f) };
});
on("GET", "/files", ({ db }) => {
  const u = me(db);
  const jobs = visibleJobs(db, u);
  const items = db.files
    .filter((f) => f.kind === "deliverable")
    .flatMap(({ jobId, ...f }) => {
      const j = jobs.find((x) => x.id === jobId);
      return j && (isStaff(u) || canClientDownload(j.status)) ? [{ ...f, job: toSummary(j) }] : [];
    })
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  return { items, nextCursor: null };
});
on("GET", "/files/:id/download", ({ db, params }) => {
  const u = me(db);
  const f = db.files.find((x) => x.id === params.id);
  const j = f?.jobId ? visibleJobs(db, u).find((x) => x.id === f.jobId) : undefined;
  if (!f || (f.jobId && !j)) throw new HttpError(404, "not_found", "File not found.");
  // Clients can download only once Viora marks the job printing or delivered.
  if (!isStaff(u) && !(j && canClientDownload(j.status))) throw new HttpError(403, "download_locked", "Downloads open once your job is marked printing or delivered.");
  return { name: f.name };
});

// proofs
on("GET", "/jobs/:id/proofs", ({ db, params }) => {
  const j = getJob(db, me(db), params.id!);
  return { items: db.proofs.filter((p) => p.jobId === j.id).sort((a, b) => b.version - a.version).map((p) => toProof(db, p)) };
});
on("POST", "/jobs/:id/proofs", ({ db, params, body }) => {
  const u = me(db);
  staffOnly(u);
  const j = getJob(db, u, params.id!);
  if (!["in_design", "changes_requested"].includes(j.status)) throw new HttpError(409, "invalid_transition", "A proof can be uploaded while the job is in design or after changes are requested.");
  const f = completeUpload(db, u, body.uploadId, j.id);
  const version = db.proofs.filter((p) => p.jobId === j.id).length + 1;
  const pageCount = j.service.category === "publication_design" ? 4 : 2;
  const p = { id: id("prf"), jobId: j.id, version, fileId: f.id, pageCount, createdAt: now(), ...(body.note ? { note: String(body.note) } : {}) };
  db.proofs.push(p);
  setStatus(j, "proof_ready");
  log(db, u, j, "proof_uploaded", `uploaded proof v${version}`, `Proof v${version} is ready for review`);
  return toProof(db, p);
});
on("GET", "/proofs/:id", ({ db, params }) => {
  const u = me(db);
  const p = db.proofs.find((x) => x.id === params.id);
  if (!p) throw new HttpError(404, "not_found", "Proof not found.");
  getJob(db, u, p.jobId);
  return toProof(db, p);
});
on("GET", "/proofs/:id/comments", ({ db, params }) => {
  const u = me(db);
  const p = db.proofs.find((x) => x.id === params.id);
  if (!p) throw new HttpError(404, "not_found", "Proof not found.");
  getJob(db, u, p.jobId);
  return { items: db.comments.filter((c) => c.proofId === p.id) };
});
on("POST", "/proofs/:id/comments", ({ db, params, body }) => {
  const u = me(db);
  const p = db.proofs.find((x) => x.id === params.id);
  if (!p) throw new HttpError(404, "not_found", "Proof not found.");
  const j = getJob(db, u, p.jobId);
  if (p.decision) throw new HttpError(409, "proof_closed", "This proof already has a decision.");
  // Only body/page/x/y come from the request; identity fields are set by the server.
  const c = parse(ProofCommentSchema, { body: body?.body, page: body?.page, x: body?.x, y: body?.y, id: id("cmt"), proofId: p.id, author: summary(u), resolved: false, createdAt: now() });
  db.comments.push(c);
  log(db, u, j, "comment_added", `commented on proof v${p.version}`);
  return c;
});
on("PATCH", "/proof-comments/:id", ({ db, params, body }) => {
  const u = me(db);
  staffOnly(u);
  const c = db.comments.find((x) => x.id === params.id);
  if (!c) throw new HttpError(404, "not_found", "Comment not found.");
  c.resolved = Boolean(body.resolved);
  return c;
});
on("POST", "/proofs/:id/decision", ({ db, params, body }) => {
  const u = me(db);
  if (isStaff(u)) throw new HttpError(403, "forbidden", "Only the client approves or requests changes.");
  const p = db.proofs.find((x) => x.id === params.id);
  if (!p) throw new HttpError(404, "not_found", "Proof not found.");
  const j = getJob(db, u, p.jobId);
  if (j.status !== "proof_ready" || p.decision) throw new HttpError(409, "invalid_transition", "This proof isn't waiting for a decision.");
  const note = body.note ? String(body.note).trim() : undefined;
  if (body.decision === "request_changes") {
    if (!note && !db.comments.some((c) => c.proofId === p.id)) throw new HttpError(422, "comment_required", "Add at least one comment or a note describing the changes.");
    if (j.revisions.used >= j.revisions.allowed) throw new HttpError(409, "revision_limit_reached", `All ${j.revisions.allowed} revision rounds in the scope have been used. Message the team to extend the scope.`);
    j.revisions.used++;
    p.decision = { value: "changes_requested", by: summary(u), at: now(), ...(note ? { note } : {}) };
    setStatus(j, "changes_requested");
    log(db, u, j, "proof_decision", `requested changes on proof v${p.version}`, `Changes requested on proof v${p.version}`);
  } else if (body.decision === "approve") {
    p.decision = { value: "approved", by: summary(u), at: now(), ...(note ? { note } : {}) };
    setStatus(j, "approved");
    log(db, u, j, "proof_decision", `approved proof v${p.version}`, `Proof v${p.version} approved`);
  } else throw new HttpError(422, "validation_failed", "Choose approve or request changes.");
  return { proof: toProof(db, p), job: toJob(db, j) };
});

// messages
on("GET", "/jobs/:id/messages", ({ db, params }) => {
  const j = getJob(db, me(db), params.id!);
  const items = db.messages.filter((m) => m.jobId === j.id).map(({ attachmentIds, ...m }) => ({ ...m, attachments: db.files.filter((f) => attachmentIds.includes(f.id)) }));
  return { items, nextCursor: null };
});
on("POST", "/jobs/:id/messages", ({ db, params, body }) => {
  const u = me(db);
  const j = getJob(db, u, params.id!);
  const text = String(body.body ?? "").trim();
  if (!text) throw new HttpError(422, "validation_failed", "Write a message first.", { body: "Write a message first." });
  const m = { id: id("msg"), jobId: j.id, author: summary(u), body: text, attachmentIds: [], createdAt: now() };
  db.messages.push(m);
  log(db, u, j, "message_posted", "posted a message", `New message from ${u.name}`);
  return { ...m, attachments: [] };
});

// notifications
on("GET", "/notifications", ({ db, query }) => {
  const u = me(db);
  const mine = db.notifications.filter((n) => n.userId === u.id);
  const items = (query.get("unread") === "true" ? mine.filter((n) => !n.readAt) : mine).map(({ userId: _u, ...n }) => n);
  return { items, nextCursor: null, unreadCount: mine.filter((n) => !n.readAt).length };
});
on("POST", "/notifications/read", ({ db, body }) => {
  const u = me(db);
  for (const n of db.notifications) if (n.userId === u.id && !n.readAt && (body.all || body.ids?.includes(n.id))) n.readAt = now();
  return null;
});

// organisations, team, account
const toOrg = (db: Db, o: Db["orgs"][number]) => ({
  ...o,
  contacts: db.users.filter((u) => u.orgId === o.id).map((u) => ({ ...summary(u), email: u.email })),
  activeJobs: db.jobs.filter((j) => j.organisation.id === o.id && ACTIVE.includes(j.status)).length,
});
on("GET", "/organisations", ({ db }) => {
  staffOnly(me(db));
  return { items: db.orgs.map((o) => toOrg(db, o)), nextCursor: null };
});
on("GET", "/organisations/:id", ({ db, params }) => {
  staffOnly(me(db));
  const o = db.orgs.find((x) => x.id === params.id);
  if (!o) throw new HttpError(404, "not_found", "Client not found.");
  return toOrg(db, o);
});
on("PATCH", "/organisations/:id", ({ db, params, body }) => {
  adminOnly(me(db));
  const o = db.orgs.find((x) => x.id === params.id);
  if (!o) throw new HttpError(404, "not_found", "Client not found.");
  if (body.agreement) {
    const a = Agreement.partial().safeParse(body.agreement);
    if (!a.success) throw new HttpError(422, "validation_failed", "Check the agreement fields.");
    o.agreement = { ...o.agreement, ...a.data };
  }
  if (body.mainService && body.mainService in SERVICE_LABEL) o.mainService = body.mainService;
  return toOrg(db, o);
});
on("POST", "/organisations/:id/invites", ({ db, params, body }) => {
  adminOnly(me(db));
  const o = db.orgs.find((x) => x.id === params.id);
  if (!o) throw new HttpError(404, "not_found", "Client not found.");
  if (!/^\S+@\S+\.\S+$/.test(body.email ?? "") || !String(body.name ?? "").trim()) throw new HttpError(422, "validation_failed", "Enter a name and a valid email.");
  const u: DbUser = { id: id("usr"), name: String(body.name).trim(), email: body.email, role: "client", active: true, orgId: o.id, timeZone: "Europe/London", notificationPrefs: { email: true } };
  db.users.push(u);
  return { inviteId: id("inv") };
});
on("GET", "/organisation", ({ db }) => {
  const u = me(db);
  const o = db.orgs.find((x) => x.id === u.orgId);
  if (!o) throw new HttpError(404, "not_found", "No organisation.");
  return toOrg(db, o);
});
on("GET", "/team", ({ db }) => {
  staffOnly(me(db));
  return { items: db.users.filter(isStaff).map((u) => ({ ...summary(u), email: u.email, active: u.active })) };
});
on("POST", "/team/invites", ({ db, body }) => {
  adminOnly(me(db));
  if (!/^\S+@\S+\.\S+$/.test(body.email ?? "") || !String(body.name ?? "").trim() || !["staff", "admin"].includes(body.role)) throw new HttpError(422, "validation_failed", "Enter a name, a valid email and a role.");
  db.users.push({ id: id("usr"), name: String(body.name).trim(), email: body.email, role: body.role, active: true, timeZone: "Asia/Kolkata", notificationPrefs: { email: true } });
  return { inviteId: id("inv") };
});
on("GET", "/me", ({ db }) => toMe(db, me(db)));
on("PATCH", "/me", ({ db, body }) => {
  const u = me(db);
  if (body.name !== undefined) {
    if (!String(body.name).trim()) throw new HttpError(422, "validation_failed", "Enter your name.", { name: "Enter your name." });
    u.name = String(body.name).trim();
  }
  if (body.timeZone) u.timeZone = body.timeZone;
  if (body.notificationPrefs) u.notificationPrefs = body.notificationPrefs;
  return toMe(db, u);
});

// ---------------------------------------------------------------- entry
/** Handle one request against the demo DB. Mutations persist only if the handler succeeds. */
export function handle(method: string, url: string, body: unknown): unknown {
  const [path, qs] = url.split("?");
  const db = loadDb();
  for (const [m, re, h] of routes) {
    const match = m === method && re.exec(path!);
    if (!match) continue;
    const result = h({ db, params: match.groups ?? {}, query: new URLSearchParams(qs), body });
    if (method !== "GET") saveDb(db);
    return result;
  }
  throw new HttpError(404, "not_found", `No mock for ${method} ${path}`);
}
