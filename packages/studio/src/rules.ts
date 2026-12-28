/**
 * The studio's rules, one route at a time (docs/blueprint/07 §4 and 09): who may see and do what, how a job moves, what is logged.
 * Pure functions over the lists in db.ts. The API runs them on real data inside a transaction; the demo runs them in the browser.
 */
import { can, canClientDownload, clientChanges, ClientPatch, ContactPatch, Invite, JobPatch, JobView, LogFilter, SettingsPatch, NewClient, NewClientJob, NewJobRequest, NewUpload, ProofCheckRequest, ProofComment as ProofCommentSchema, ReportFilter, ReportSet, SERVICE_LABEL, TeamInvite, TeamPatch, type ActivityEvent, type ClientOverview, type ClientRecord, type DesignerChoice, type FileKind, type HistoryEvent, type Job, type JobStatus, type LogEntry, type LogKind, type ManagerOverview, type Me, type Permission, type Proof, type Role, type StaffOverview, type StudioSettings, type TeamRecord, type WorkItem, type Workload } from "@viora/contracts";
import { keptAtClose, id, movedDue, summary, type Db, type DbJob, type DbOrg, type DbProof, type DbUser } from "./db.ts";
import { fmtLimit } from "./format.ts";
import { openJobs } from "./attention.ts";
import { buildReport, reportJobs } from "./report.ts";
import { deliveredInWindow, deliveriesFrom, deliveryPerformance } from "./performance.ts";

export class HttpError extends Error {
  status: number;
  code: string;
  fields: Record<string, string> | undefined;
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** What differs between the demo and the real thing. */
const config = {
  /** False when no file storage is connected. */
  uploads: true,
  /** Whether real page pictures are made after an upload. The demo draws its own. */
  pictures: false,
  /** Draws a page of a proof. Without it, proofs have no page pictures. */
  preview: undefined as ((title: string, version: number, page: number, w: number, h: number, booklet: boolean) => string) | undefined,
};
export const configure = (c: Partial<typeof config>) => void Object.assign(config, c);

const now = () => new Date().toISOString();
const ACTIVE: JobStatus[] = ["submitted", "in_design", "internal_check", "proof_ready", "changes_requested", "approved", "printing"];

// ---------------------------------------------------------------- helpers
const newestFirst = (a: DbProof, b: DbProof) => b.version - a.version || b.attempt - a.attempt;
/** Checked on every request, so losing access works at once. */
export const canSignIn = (db: Db, u: DbUser) => u.active && !db.orgs.find((o) => o.id === u.orgId)?.archivedAt;
/** Has access and has signed in at least once, so work can be given to them. */
const ready = (u: DbUser) => u.active && !u.invitedAt;
function me(db: Db): DbUser {
  const u = db.users.find((x) => x.id === db.viewer && canSignIn(db, x));
  if (!u) throw new HttpError(401, "unauthenticated", "Please sign in.");
  return u;
}
const isStaff = (u: DbUser) => u.role !== "client";
function need(u: DbUser, action: Permission, message = "You don't have access to do that.") {
  if (!can(u.role, action)) throw new HttpError(403, "forbidden", message);
}

/** Clients deal with "Viora studio", never with named team members. Applied to every response a client gets. */
const STUDIO = { id: "viora_studio", name: "Viora studio", role: "designer" as Role };
export function asStudio(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(asStudio);
  if (!v || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  if (typeof o.id === "string" && typeof o.name === "string" && typeof o.role === "string" && o.role !== "client") return STUDIO;
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, asStudio(x)]));
}
export const toMe = (db: Db, u: DbUser): Me => {
  const org = db.orgs.find((o) => o.id === u.orgId);
  return { ...summary(u), email: u.email, timeZone: u.timeZone, notificationPrefs: u.notificationPrefs, maxUploadMb: db.settings.maxUploadMb, uploads: config.uploads, ...(org ? { organisation: { id: org.id, name: org.name } } : {}) };
};

function visibleJobs(db: Db, u: DbUser) {
  if (can(u.role, "jobs.viewAll")) return db.jobs;
  if (isStaff(u)) return db.jobs.filter((j) => j.assignee?.id === u.id || j.proofreader?.id === u.id);
  return db.jobs.filter((j) => j.organisation.id === u.orgId);
}
function getJob(db: Db, u: DbUser, jobId: string): DbJob {
  const j = visibleJobs(db, u).find((x) => x.id === jobId);
  if (!j) throw new HttpError(404, "not_found", "Job not found.");
  return j;
}

/** Clients may see a proof only once it has passed the internal check, or the check was skipped. */
const released = (p: DbProof) => p.check.status === "passed" || p.check.status === "skipped";
const canSeeProof = (u: DbUser, p: DbProof) => isStaff(u) || released(p);
/** Every proof route goes through here, so an unchecked proof doesn't exist as far as a client can tell. */
function getProof(db: Db, u: DbUser, proofId: string) {
  const p = db.proofs.find((x) => x.id === proofId);
  if (!p || !canSeeProof(u, p)) throw new HttpError(404, "not_found", "Proof not found.");
  return { p, j: getJob(db, u, p.jobId) };
}
const canSeeFile = (db: Db, u: DbUser, f: Db["files"][number]) => isStaff(u) || f.kind !== "proof" || db.proofs.some((p) => p.fileId === f.id && released(p));

/** A job as this person may see it. For clients the internal check, and any return, look like design work carrying on. */
function view(db: Db, u: DbUser, j: DbJob): DbJob {
  if (isStaff(u)) return j;
  const designing = j.status === "in_design" || j.status === "internal_check";
  const changing = db.proofs.some((p) => p.jobId === j.id && p.decision?.value === "changes_requested");
  const hiddenMoves = db.stages.filter((x) => x.jobId === j.id && ((x.to === "internal_check" && x.from !== "on_hold") || (x.from === "internal_check" && x.to === "in_design"))).length;
  return {
    ...j,
    version: Math.max(1, j.version - hiddenMoves),
    status: designing ? (changing ? "changes_requested" : "in_design") : j.status,
    updatedAt: db.activity.find((a) => a.jobId === j.id && !a.internal)?.at ?? j.createdAt, // the last thing they could see happen
  };
}
const jobsFor = (db: Db, u: DbUser) => visibleJobs(db, u).map((j) => view(db, u, j));
/** Activity this person may see, newest first. */
const eventsFor = (db: Db, u: DbUser) => db.activity.filter((a) => isStaff(u) || !a.internal).map((a) => toEvent(u, a));

const latestProof = (db: Db, u: DbUser, j: DbJob) => db.proofs.filter((p) => p.jobId === j.id && canSeeProof(u, p)).sort(newestFirst)[0];
function nextAction(db: Db, u: DbUser, j: DbJob): Job["nextAction"] {
  const latest = latestProof(db, u, j);
  switch (j.status) {
    case "submitted": return { actor: "staff", label: "Assign the job to start design" };
    case "in_design": return { actor: "staff", label: latest?.check.status === "returned" ? "Fix the internal comments and upload again" : latest ? "Upload a revised proof" : "Upload the first proof" };
    case "internal_check": return { actor: "staff", label: j.proofreader ? `${j.proofreader.name} to check proof v${latest?.version ?? 1}` : `Choose a proofreader for proof v${latest?.version ?? 1}` };
    case "proof_ready": return { actor: "client", label: `Review proof v${latest?.version ?? 1}` };
    case "changes_requested": return { actor: "staff", label: "Upload a revised proof" };
    case "approved": return { actor: "staff", label: "Upload final files, then mark printing or delivered" };
    case "printing": return { actor: "staff", label: "Mark delivered when printing is complete" };
    case "delivered": return { actor: "client", label: "Download your final files" };
    default: return null;
  }
}
const toJob = (db: Db, u: DbUser, raw: DbJob): Job => {
  const j = view(db, u, raw);
  const { heldFrom: _held, proofreader, ...rest } = j;
  return {
    ...rest,
    ...(proofreader && isStaff(u) ? { proofreader } : {}),
    nextAction: nextAction(db, u, j),
  };
};
const toSummary = (j: DbJob) => ({ id: j.id, number: j.number, title: j.title, status: j.status, dueAt: j.dueAt, timeZone: j.timeZone, updatedAt: j.updatedAt, organisation: j.organisation, service: j.service, assignee: j.assignee, priority: j.priority });

/**
 * Record an event and notify the other side of the job.
 * `note` is studio-only detail; `internal` hides the whole event from clients; `both` also tells the studio when a team member acts for the client.
 */
function log(db: Db, actor: DbUser, j: DbJob, type: ActivityEvent["type"], text: string, notifyTitle?: string, { note, both = false, internal = false }: { note?: string; both?: boolean; internal?: boolean } = {}) {
  const at = now();
  j.updatedAt = at;
  db.activity.unshift({ id: id("act"), at, actor: summary(actor), type, jobId: j.id, jobNumber: j.number, text, ...(note ? { note } : {}), ...(internal ? { internal } : {}) });
  if (!notifyTitle || internal) return;
  const managers = db.users.filter((u) => can(u.role, "jobs.manage"));
  const studio = [...db.users.filter((u) => u.id === j.assignee?.id), ...(!j.assignee || type === "created" ? managers : [])];
  const clients = db.users.filter((u) => u.orgId === j.organisation.id);
  const recipients = isStaff(actor) ? [...clients, ...(both ? studio : [])] : studio;
  for (const r of new Set(recipients)) if (canSignIn(db, r) && r.id !== actor.id) notify(db, r.id, j, type, notifyTitle, at);
}
function notify(db: Db, userId: string, j: DbJob, type: ActivityEvent["type"], title: string, at = now()) {
  db.notifications.unshift({ id: id("ntf"), userId, type, jobId: j.id, title: `${title} — ${j.number}`, at });
}
/** Changes that aren't part of a job. There is deliberately no route that edits or deletes these. */
export const audit = (db: Db, u: DbUser, text: string, orgId?: string) => void db.audit.unshift({ id: id("aud"), at: now(), byId: u.id, text, ...(orgId ? { orgId } : {}) });
/** Clients never receive the studio-only note. */
const toEvent = (u: DbUser, { note, ...a }: ActivityEvent): ActivityEvent => (note && isStaff(u) ? { ...a, note } : a);

/** The only way a job changes stage, so the history is always complete. */
function setStatus(db: Db, u: DbUser, j: DbJob, to: JobStatus) {
  db.stages.push({ jobId: j.id, from: j.status, to, byId: u.id, at: now() });
  j.status = to;
  j.version++;
}

/** The job is finished: only the final files stay. Decisions and comments are kept as the record. */
function deleteVersions(db: Db, j: DbJob) {
  const all = db.files.filter((f) => f.jobId === j.id);
  const gone = all.filter((f) => !keptAtClose(f));
  db.files = db.files.filter((f) => !gone.includes(f));
  return `${gone.length} proof ${gone.length === 1 ? "file" : "files"} deleted. Kept: ${all.filter((f) => f.kind === "deliverable").map((f) => f.name).join(", ")}`;
}

function toProof(db: Db, u: DbUser, p: DbProof): Proof {
  const job = db.jobs.find((j) => j.id === p.jobId)!;
  const file = db.files.find((f) => f.id === p.fileId);
  const tall = job.service.category === "specialist_stationery";
  const [w, h] = tall ? [700, 990] : [800, 1100];
  const name = p.fileId.replace("fil_", "pages/");
  const pages = !file
    ? []
    : p.pictures
      ? p.pictures.map(([width, height], i) => ({ number: i + 1, thumbUrl: `${name}/${i + 1}s.jpg`, previewUrl: `${name}/${i + 1}.jpg`, width, height })) // the API turns these names into links
      : Array.from({ length: config.preview ? p.pageCount : 0 }, (_, i) => {
          const url = config.preview!(job.title, p.version, i + 1, w, h, tall); // vector demo art, so one image serves both sizes
          return { number: i + 1, thumbUrl: url, previewUrl: url, width: w, height: h };
        });
  const { fileId: _f, pictures: _p, check, attempt, preview: saved, ...rest } = p;
  const missing = file && !pages.length && config.pictures ? (saved ?? { status: "failed" as const }) : undefined; // sent before pictures were connected: offer to make them
  const preview = missing ? { preview: isStaff(u) ? missing : { status: missing.status } } : {};
  // To a client, a proof begins when it reaches them.
  return isStaff(u) ? { ...rest, check, attempt, ...(file ? { file } : {}), pages, ...preview } : { ...rest, createdAt: check.at ?? p.createdAt, ...(file ? { file } : {}), pages, ...preview };
}

function parse<T>(schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } } }, body: unknown): T {
  const r = schema.safeParse(body);
  if (r.success) return r.data;
  const fields = Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
  throw new HttpError(422, "validation_failed", [...new Set(Object.values(fields))].join(". ") + ".", fields);
}

/** Free text from a request, trimmed. Undefined when there is none. */
function freeText(v: unknown, field: string, max: number): string | undefined {
  const t = typeof v === "string" ? v.trim() : "";
  if (t.length > max) throw new HttpError(422, "validation_failed", `Use at most ${max} characters.`, { [field]: `Use at most ${max} characters.` });
  return t || undefined;
}

const words = (s: JobStatus) => s.replaceAll("_", " ");

// ---------------------------------------------------------------- transitions staff may set directly (PATCH)
function assertPatchTransition(j: DbJob, to: JobStatus, db: Db) {
  const from = j.status;
  const ok =
    (from === "submitted" && to === "in_design") ||
    (ACTIVE.includes(from) && to === "on_hold") ||
    (from === "on_hold" && ACTIVE.includes(to)) ||
    (from === "changes_requested" && to === "in_design") ||
    (from === "approved" && (to === "printing" || to === "delivered")) ||
    (from === "printing" && to === "delivered") ||
    (from === "delivered" && to === "closed") ||
    (to === "cancelled" && !["delivered", "closed", "cancelled"].includes(from));
  if (ok && from === "submitted" && to === "in_design" && !(j.assignee && j.proofreader)) {
    throw new HttpError(422, "validation_failed", "Open the job and choose a designer and a proofreader to start design.", { ...(j.assignee ? {} : { assigneeId: "Choose a designer." }), ...(j.proofreader ? {} : { proofreaderId: "Choose a proofreader." }) });
  }
  if (!ok) throw new HttpError(409, "invalid_transition", `A job can't move from ${words(from)} to ${words(to)}.`);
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

on("GET", "/auth/session", ({ db }) => ({ user: toMe(db, me(db)), csrfToken: "" })); // other websites are stopped by their address (hono/csrf), so there is no token to pass

// overview
const openComments = (db: Db, p: DbProof) => db.comments.filter((c) => c.proofId === p.id && !c.parentId && !c.resolved).length;
const STAGES: JobStatus[] = [...ACTIVE, "on_hold"];

const isLate = (j: DbJob, t = Date.now()) => j.status !== "on_hold" && Date.parse(j.dueAt) < t;
function workload(jobs: DbJob[], t = Date.now()): Workload {
  const n = { overdue: 0, soon: 0, later: 0, held: 0 };
  for (const j of jobs) n[j.status === "on_hold" ? "held" : isLate(j, t) ? "overdue" : Date.parse(j.dueAt) - t <= 48 * 3_600_000 ? "soon" : "later"]++;
  return n;
}
/** What is on someone's desk: proofs to check for a proofreader, jobs to design for anyone else. */
const onDesk = (open: DbJob[], p: DbUser) => open.filter((j) => (p.role === "proofreader" ? j.status === "internal_check" && j.proofreader?.id === p.id : j.assignee?.id === p.id));

/** Open work and recent requests of one client. */
function clientNow(db: Db, orgId: string, open: DbJob[], t = Date.now()) {
  const month = 30 * 86_400_000;
  const all = db.jobs.filter((j) => j.organisation.id === orgId);
  const asked = (from: number, to: number) => all.filter((j) => t - Date.parse(j.createdAt) >= from && t - Date.parse(j.createdAt) < to).length;
  const [requests, requestsBefore] = [asked(0, month), asked(month, 2 * month)];
  const mine = open.filter((j) => j.organisation.id === orgId);
  return {
    open: mine.length,
    overdue: mine.filter((j) => isLate(j, t)).length,
    requests,
    requestsBefore,
    fewer: requestsBefore >= 2 && requests * 2 <= requestsBefore, // one request fewer isn't a pattern
    lastRequestAt: all.map((j) => j.createdAt).sort().at(-1),
  };
}

function managerOverview(db: Db, u: DbUser): ManagerOverview {
  const t = Date.now();
  const hours = (ms: number) => ms / 3_600_000;
  const open = openJobs(db, t);
  const waitingOn = (j: DbJob) => (j.status === "on_hold" ? "hold" : nextAction(db, u, j)?.actor === "client" ? "client" : "studio");
  const attention = open.filter((o) => o.reasons.length);
  const held = open.filter((o) => o.job.status === "on_hold").length;

  const jobs = open.map((o) => o.job);
  const people = db.users.filter((x) => isStaff(x)).sort((a, b) => a.name.localeCompare(b.name));
  const designing = people.map((p) => ({ p, own: jobs.filter((j) => j.assignee?.id === p.id) })).filter(({ p, own }) => own.length || (ready(p) && p.role === "designer"));
  const noDesigner = jobs.filter((j) => !j.assignee);

  const clients = db.orgs.flatMap((o) => {
    const { lastRequestAt, ...c } = clientNow(db, o.id, jobs, t);
    return o.archivedAt || !lastRequestAt || !(c.overdue || c.fewer) ? [] : [{ organisation: { id: o.id, name: o.name }, ...c, lastRequestAt }];
  });
  const { current, previous } = deliveryPerformance(deliveriesFrom(db.jobs, db.stages), t);

  return {
    at: new Date(t).toISOString(),
    counts: { open: open.length, attention: attention.length, onTrack: open.length - attention.length - held, onHold: held },
    attention: attention.map((o) => {
      const p = latestProof(db, u, o.job);
      return {
        job: toSummary(o.job),
        reasons: o.reasons,
        waitedHours: hours(o.waited),
        ...(o.usual !== undefined ? { usualHours: hours(o.usual) } : {}),
        ...(p ? { proof: { version: p.version, returned: p.check.status === "returned", openComments: openComments(db, p) } } : {}),
        ...(o.job.proofreader ? { proofreader: o.job.proofreader } : {}),
      };
    }),
    workload: [
      ...designing.map(({ p, own }) => ({ person: summary(p), ...workload(own, t) })),
      ...people.filter((p) => ready(p) && p.role === "proofreader").map((p) => ({ person: summary(p), ...workload(onDesk(jobs, p), t) })),
      ...(noDesigner.length ? [workload(noDesigner, t)] : []),
    ],
    stages: STAGES.map((status) => {
      const here = open.filter((o) => o.job.status === status);
      const usual = here[0]?.usual;
      return {
        status,
        jobs: here.length,
        withClient: here.filter((o) => waitingOn(o.job) === "client").length,
        ...(here.length ? { longestHours: hours(Math.max(...here.map((o) => o.waited))) } : {}),
        ...(usual !== undefined ? { usualHours: hours(usual) } : {}),
        slow: here.some((o) => o.slow),
      };
    }),
    schedule: [...jobs].sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map((j) => ({ job: toSummary(j), waitingOn: waitingOn(j) })),
    clients: clients.sort((a, b) => b.overdue - a.overdue || a.organisation.name.localeCompare(b.organisation.name)),
    performance: { current, previous },
  };
}

/** The jobs behind a number on the managers' overview. */
function inView(db: Db, view: JobView): (j: DbJob) => boolean {
  if (view === "requested_60d") return (j) => Date.now() - Date.parse(j.createdAt) < 60 * 86_400_000;
  const ids = new Set(
    view === "delivered_12w"
      ? deliveriesFrom(db.jobs, db.stages).filter((d) => deliveredInWindow(d)).map((d) => d.jobId)
      : openJobs(db)
          .filter((o) => view === "open" || (view === "attention" ? o.reasons.length : view === "overdue" ? o.reasons.includes("overdue") : !o.reasons.length && o.job.status !== "on_hold"))
          .map((o) => o.job.id),
  );
  return (j) => ids.has(j.id);
}
on("GET", "/overview", ({ db }) => {
  const u = me(db);
  if (can(u.role, "jobs.viewAll")) return managerOverview(db, u);
  const jobs = jobsFor(db, u);
  const activity = eventsFor(db, u).filter((a) => jobs.some((j) => j.id === a.jobId)).slice(0, 10);
  const soon = Date.now() + 48 * 3_600_000;
  const overdue = (j: DbJob) => ACTIVE.includes(j.status) && Date.parse(j.dueAt) < Date.now();
  if (!isStaff(u)) {
    const open = jobs.filter((j) => ACTIVE.includes(j.status) || j.status === "on_hold").sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    return {
      openJobs: open.map(toSummary),
      needsYou: open.flatMap((j) => {
        const p = j.status === "proof_ready" && latestProof(db, u, j);
        if (!p) return [];
        const { file, pages, createdAt } = toProof(db, u, p);
        if (!file) return [];
        return [{ job: toSummary(j), version: p.version, thumbUrl: pages[0]?.thumbUrl ?? "", uploadedBy: file.uploadedBy, uploadedAt: createdAt }];
      }),
      activity,
    } satisfies ClientOverview;
  }
  const byDue = (a: { dueAt: string }, b: { dueAt: string }) => a.dueAt.localeCompare(b.dueAt);
  const work = (list: DbJob[]): WorkItem[] =>
    [...list].sort(byDue).flatMap((j) => {
      const p = latestProof(db, u, j);
      if (!p) return [];
      return [{ job: toSummary(j), version: p.version, uploadedAt: p.createdAt, openComments: openComments(db, p), ...(j.proofreader ? { proofreader: j.proofreader } : {}) }];
    });
  return {
    counts: {
      dueIn48h: jobs.filter((j) => ACTIVE.includes(j.status) && Date.parse(j.dueAt) <= soon && Date.parse(j.dueAt) >= Date.now()).length,
      awaitingClient: jobs.filter((j) => nextAction(db, u, j)?.actor === "client" && j.status !== "delivered").length,
      overdue: jobs.filter(overdue).length,
    },
    myQueue: jobs.filter((j) => (j.assignee?.id === u.id || j.proofreader?.id === u.id) && ACTIVE.includes(j.status)).sort(byDue).map(toSummary),
    toCheck: work(jobs.filter((j) => j.status === "internal_check")),
    returned: work(jobs.filter((j) => j.status === "in_design" && latestProof(db, u, j)?.check.status === "returned")),
    changesRequested: work(jobs.filter((j) => j.status === "changes_requested")),
    activity,
  } satisfies StaffOverview;
});

// reports
on("GET", "/reports", ({ db, query }) => {
  need(me(db), "reports.view");
  const r = buildReport(db, parse(ReportFilter, Object.fromEntries(query)));
  return { ...r, late: (r.late as DbJob[]).map(toSummary) };
});

// jobs
on("GET", "/jobs", ({ db, query }) => {
  const u = me(db);
  const status = query.get("status")?.split(",").filter(Boolean);
  const q = query.get("q")?.toLowerCase().trim();
  const view = query.get("view");
  if (view) need(u, "jobs.viewAll");
  const set = query.get("report");
  if (set) need(u, "reports.view");
  const week = query.get("week");
  if (week && !/^\d{1,2}$/.test(week)) throw new HttpError(422, "validation_failed", "Unknown week.");
  const reported = set && reportJobs(db, parse(ReportSet, set), parse(ReportFilter, Object.fromEntries(query)), week ? Number(week) : undefined);
  const matches = view ? inView(db, parse(JobView, view)) : (j: DbJob) => !reported || reported.has(j.id);
  const assignee = query.get("assignee");
  const proofreader = isStaff(u) ? query.get("proofreader") : null; // clients can't ask about people
  const org = query.get("org");
  const items = jobsFor(db, u)
    .filter((j) => !status?.length || status.includes(j.status))
    .filter((j) => !q || `${j.number} ${j.title} ${j.organisation.name} ${j.service.name}`.toLowerCase().includes(q))
    .filter(matches)
    .filter((j) => !assignee || !isStaff(u) || (assignee === "none" ? !j.assignee : j.assignee?.id === assignee))
    .filter((j) => !proofreader || j.proofreader?.id === proofreader)
    .filter((j) => !org || j.organisation.id === org)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(toSummary);
  return { items, nextCursor: null };
});

on("POST", "/jobs", ({ db, body }) => {
  const u = me(db);
  need(u, "jobs.request", "Requests are submitted by clients.");
  const data = parse(NewJobRequest, body);
  const j = createJob(db, u, db.orgs.find((o) => o.id === u.orgId)!, data);
  log(db, u, j, "created", "submitted a new request", data.priority === "urgent" ? "New urgent request" : "New request");
  return toJob(db, u, j);
});
/** Saves the job as submitted. The caller logs it, because who should hear about it differs. */
function createJob(db: Db, u: DbUser, org: DbOrg, data: NewJobRequest): DbJob {
  if (Date.parse(data.dueAt) < Date.now()) throw new HttpError(422, "validation_failed", "Choose a deadline in the future.", { dueAt: "Choose a deadline in the future." });
  if (!isTimeZone(data.timeZone)) throw new HttpError(422, "validation_failed", "Unknown time zone.");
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
    revisions: { used: 0 },
    createdAt: at,
    updatedAt: at,
  };
  db.jobs.unshift(j);
  db.stages.push({ jobId: j.id, from: null, to: "submitted", byId: u.id, at });
  for (const upId of data.uploadIds ?? []) completeUpload(db, u, getUpload(db, u, upId, "brief_asset"), j.id);
  return j;
}

on("GET", "/jobs/:id", ({ db, params }) => toJob(db, me(db), getJob(db, me(db), params.id!)));

/** Fewer finished jobs than this doesn't make someone the client's usual designer. */
const USUAL_DESIGNER = 3;
function designersFor(db: Db, orgId: string, proofreaderId?: string): DesignerChoice {
  const open = openJobs(db).map((o) => o.job);
  const items = db.users
    .filter((x) => canTake(x, "designer") && x.id !== proofreaderId)
    .sort((a, b) => Number(b.role === "designer") - Number(a.role === "designer") || a.name.localeCompare(b.name))
    .map((x) => ({
      person: summary(x),
      openJobs: open.filter((o) => o.assignee?.id === x.id).length,
      finishedForClient: db.jobs.filter((o) => o.organisation.id === orgId && o.assignee?.id === x.id && ["delivered", "closed"].includes(o.status)).length,
    }));
  const [best] = [...items].sort((a, b) => b.finishedForClient - a.finishedForClient || a.openJobs - b.openJobs);
  return { items, ...(best && best.finishedForClient >= USUAL_DESIGNER ? { suggestedId: best.person.id } : {}) };
}
on("GET", "/jobs/:id/designers", ({ db, params }) => {
  const u = me(db);
  need(u, "jobs.manage");
  const j = getJob(db, u, params.id!);
  return designersFor(db, j.organisation.id, j.proofreader?.id);
});
on("GET", "/organisations/:id/designers", ({ db, params }) => {
  need(me(db), "jobs.manage");
  return designersFor(db, getOrg(db, params.id!).id);
});

type Part = "designer" | "proofreader";
const FIELD = { designer: "assignee", proofreader: "proofreader" } as const;
const canTake = (x: DbUser, part: Part) => ready(x) && (part === "designer" ? can(x.role, "jobs.work") : x.role === "proofreader" || can(x.role, "jobs.manage"));
/** The only way someone gets a job, whether by hand, with a new job or when a colleague leaves. */
function assign(db: Db, u: DbUser, j: DbJob, part: Part, personId: string) {
  const a = db.users.find((x) => x.id === personId && canTake(x, part));
  if (!a) throw new HttpError(422, "validation_failed", `Choose an active ${part}.`);
  if (a.id === j[FIELD[part === "designer" ? "proofreader" : "designer"]]?.id) throw new HttpError(422, "validation_failed", `The designer and proofreader must be different people. ${a.name} already has the other part on ${j.number}.`);
  j[FIELD[part]] = summary(a);
  log(db, u, j, "assigned", `assigned a ${part}`, undefined, { note: a.name, internal: part === "proofreader" });
  if (a.id !== u.id) notify(db, a.id, j, "assigned", `You're the ${part}`);
}
function startDesign(db: Db, u: DbUser, j: DbJob) {
  setStatus(db, u, j, "in_design");
  log(db, u, j, "status_changed", "started design", "Design has started");
}

/** Work that came by phone or email, entered for the client. They hear about it once. */
on("POST", "/organisations/:id/jobs", ({ db, params, body }) => {
  const u = me(db);
  need(u, "jobs.manage");
  const org = activeOrg(db, params.id!);
  const { askedById, start, ...data } = parse(NewClientJob, body);
  const contact = db.users.find((x) => x.id === askedById && x.orgId === org.id && x.active);
  if (!contact) throw new HttpError(422, "validation_failed", "Choose one of this client's contacts.", { askedById: "Choose one of this client's contacts." });
  const j = createJob(db, u, org, data);
  log(db, u, j, "created", "created the job", start ? undefined : "New job added", { note: `asked for by ${contact.name}`, both: true });
  if (start) {
    j.service = { category: start.serviceCategory, name: SERVICE_LABEL[start.serviceCategory] };
    assign(db, u, j, "designer", start.assigneeId);
    assign(db, u, j, "proofreader", start.proofreaderId);
    startDesign(db, u, j);
  }
  return toJob(db, u, j);
});

on("PATCH", "/jobs/:id", ({ db, params, body }) => {
  const u = me(db);
  const j = getJob(db, u, params.id!);
  const p = parse(JobPatch, body);
  // Designers may only pick a returned proof back up; everything else is job management.
  const pickUp = j.status === "changes_requested" && p.status === "in_design" && Object.keys(p).length === 1;
  need(u, pickUp ? "jobs.work" : "jobs.manage");
  if (p.assigneeId) assign(db, u, j, "designer", p.assigneeId);
  if (p.proofreaderId) assign(db, u, j, "proofreader", p.proofreaderId);
  if (p.dueAt && p.dueAt !== j.dueAt) {
    if (!p.dueReason) throw new HttpError(422, "validation_failed", "Say why the due date is moving.", { dueReason: "Say why the due date is moving." });
    db.dueChanges.push({ jobId: j.id, from: j.dueAt, to: p.dueAt, reason: p.dueReason, byId: u.id, at: now() });
    const moved = movedDue(j.dueAt, p.dueAt, j.timeZone);
    j.dueAt = p.dueAt;
    log(db, u, j, "due_changed", moved, "Due date changed", { note: p.dueReason, both: true });
  }
  if (p.serviceCategory && p.serviceCategory !== j.service.category) {
    j.service = { category: p.serviceCategory, name: SERVICE_LABEL[p.serviceCategory] };
    log(db, u, j, "status_changed", `changed the service to ${SERVICE_LABEL[p.serviceCategory]}`);
  }
  // Resuming a held job returns it to the stage where it was paused.
  if (p.status && j.status === "on_hold" && ACTIVE.includes(p.status)) p.status = j.heldFrom ?? p.status;
  if (p.status && p.status !== j.status) {
    assertPatchTransition(j, p.status, db);
    const resumed = j.status === "on_hold";
    if (j.status === "submitted" && p.status === "in_design") {
      startDesign(db, u, j);
      return toJob(db, u, j);
    }
    if (p.status === "on_hold") j.heldFrom = j.status;
    setStatus(db, u, j, p.status);
    const note = p.status === "closed" ? deleteVersions(db, j) : undefined;
    const titles: Partial<Record<JobStatus, string>> = { delivered: "Final files delivered", printing: "Sent to print — final files ready to download", on_hold: "Job put on hold", cancelled: "Job cancelled" };
    const text = p.status === "delivered" ? "delivered the final files" : p.status === "printing" ? "marked the job as printing" : p.status === "on_hold" ? "put the job on hold" : p.status === "closed" ? "closed the job" : resumed ? "resumed the job" : `moved the job to ${words(p.status)}`;
    log(db, u, j, p.status === "delivered" || p.status === "printing" ? "file_delivered" : "status_changed", text, titles[p.status], note ? { note } : {});
  }
  return toJob(db, u, j);
});

on("POST", "/jobs/:id/cancel", ({ db, params, body }) => {
  const u = me(db);
  const j = getJob(db, u, params.id!);
  if (isStaff(u)) need(u, "jobs.manage");
  const allowed = isStaff(u) ? !["delivered", "closed", "cancelled"].includes(j.status) : j.status === "submitted";
  if (!allowed) throw new HttpError(409, "invalid_transition", "This job can no longer be cancelled here. Message the team instead.");
  const reason = freeText(body.reason, "reason", 500);
  setStatus(db, u, j, "cancelled");
  log(db, u, j, "status_changed", `cancelled the job${reason ? `: ${reason}` : ""}`, "Job cancelled");
  return toJob(db, u, j);
});

on("GET", "/jobs/:id/activity", ({ db, params }) => {
  const u = me(db);
  const j = getJob(db, u, params.id!);
  return { items: eventsFor(db, u).filter((a) => a.jobId === j.id), nextCursor: null };
});

// uploads + files
on("POST", "/uploads", ({ db, body }) => {
  const u = me(db);
  if (!config.uploads) throw new HttpError(409, "uploads_off", "Files can't be uploaded yet. Add a link to a shared folder instead.");
  const max = db.settings.maxUploadMb;
  if (!(Number(body.sizeBytes) <= max * 1024 ** 2)) throw new HttpError(413, "too_large", `Files can be up to ${fmtLimit(max)} each.`);
  const { mimeType, ...data } = parse(NewUpload, body);
  if (data.purpose === "proof" || data.purpose === "deliverable") need(u, "jobs.work");
  if (data.jobId) getJob(db, u, data.jobId);
  // Uploads nobody used within two days are dropped, and their files with them
  db.uploads = db.uploads.filter((x) => Date.now() - Date.parse(x.at) < 2 * 86_400_000);
  const up = { id: id("upl"), byId: u.id, at: now(), mimeType: mimeType || "application/octet-stream", ...data };
  db.uploads.push(up);
  return { uploadId: up.id };
});
/** Someone's own upload, made for this purpose, and for this job if it named one. */
function getUpload(db: Db, u: DbUser, uploadId: unknown, purpose?: FileKind, jobId?: string) {
  const up = db.uploads.find((x) => x.id === uploadId && x.byId === u.id && (!purpose || x.purpose === purpose) && (!jobId || !x.jobId || x.jobId === jobId));
  if (!up) throw new HttpError(404, "not_found", "Upload not found.");
  if (up.waiting) throw new HttpError(409, "not_stored", "The file hasn't finished uploading.");
  return up;
}
function completeUpload(db: Db, u: DbUser, up: Db["uploads"][number], jobId = up.jobId) {
  // The part of the id they share names the file in storage
  const f = { id: up.id.replace("upl", "fil"), name: up.fileName, sizeBytes: up.sizeBytes, mimeType: up.mimeType, kind: up.purpose, uploadedBy: summary(u), uploadedAt: now(), ...(jobId ? { jobId } : {}) };
  db.files.push(f);
  db.uploads = db.uploads.filter((x) => x.id !== up.id);
  return f;
}
on("POST", "/uploads/:id/complete", ({ db, params }) => {
  const u = me(db);
  const up = getUpload(db, u, params.id);
  if (up.purpose === "proof") throw new HttpError(422, "validation_failed", "Send proofs from the job page.");
  const job = up.jobId ? getJob(db, u, up.jobId) : undefined;
  if (up.purpose === "deliverable") {
    need(u, "jobs.work");
    if (!job || !["approved", "printing", "delivered"].includes(job.status)) throw new HttpError(409, "invalid_transition", "Final files can be added once a proof is approved.");
  }
  const { jobId: _j, ...f } = completeUpload(db, u, up);
  if (job) log(db, u, job, "file_uploaded", `uploaded ${f.kind === "deliverable" ? "a final file" : "a file"}`, undefined, { note: f.name });
  return f;
});
on("GET", "/jobs/:id/files", ({ db, params, query }) => {
  const u = me(db);
  const j = getJob(db, u, params.id!);
  const kind = query.get("kind");
  return { items: db.files.filter((f) => f.jobId === j.id && canSeeFile(db, u, f) && (!kind || f.kind === kind)).map(({ jobId: _j, ...f }) => f) };
});
on("GET", "/files", ({ db, query }) => {
  const u = me(db);
  const org = query.get("org"); // everything for one client, not only final files
  if (org) need(u, "clients.manage");
  const jobs = jobsFor(db, u).filter((j) => !org || j.organisation.id === org);
  const items = db.files
    .filter((f) => org || f.kind === "deliverable")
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
  if (!f || (f.jobId && !j) || !canSeeFile(db, u, f)) throw new HttpError(404, "not_found", "File not found.");
  // Clients can download only once Viora marks the job printing or delivered.
  if (!isStaff(u) && !(j && canClientDownload(j.status))) throw new HttpError(403, "download_locked", "Downloads open once your job is marked printing or delivered.");
  return { name: f.name };
});

// proofs
on("GET", "/jobs/:id/proofs", ({ db, params }) => {
  const u = me(db);
  const j = getJob(db, u, params.id!);
  return { items: db.proofs.filter((p) => p.jobId === j.id && canSeeProof(u, p)).sort(newestFirst).map((p) => toProof(db, u, p)) };
});
on("POST", "/jobs/:id/proofs", ({ db, params, body }) => {
  const u = me(db);
  need(u, "jobs.work");
  const j = getJob(db, u, params.id!);
  if (!["in_design", "changes_requested"].includes(j.status)) throw new HttpError(409, "invalid_transition", "A proof can be uploaded while the job is in design or after changes are requested.");
  const note = freeText(body.note, "note", 2000);
  const f = completeUpload(db, u, getUpload(db, u, body.uploadId, "proof", j.id), j.id);
  const earlier = db.proofs.filter((p) => p.jobId === j.id);
  const version = earlier.filter(released).length + 1; // returned proofs don't use up a number the client would miss
  const attempt = earlier.filter((p) => p.version === version).length + 1;
  const pageCount = !config.preview ? 1 : j.service.category === "publication_design" ? 4 : 2; // the real number comes with the page pictures
  const p: DbProof = { id: id("prf"), jobId: j.id, version, attempt, check: { status: "waiting" }, fileId: f.id, pageCount, createdAt: now(), ...(config.pictures ? { preview: { status: "making" } } : {}), ...(note ? { note } : {}) };
  db.proofs.push(p);
  setStatus(db, u, j, "internal_check");
  log(db, u, j, "proof_uploaded", `uploaded proof v${version} for the internal check`, undefined, { internal: true });
  if (j.proofreader) notify(db, j.proofreader.id, j, "proof_uploaded", `Proof v${version} is ready to check`);
  else for (const m of db.users) if (m.active && m.id !== u.id && can(m.role, "jobs.manage")) notify(db, m.id, j, "proof_uploaded", `Proof v${version} needs a proofreader`);
  return toProof(db, u, p);
});
on("POST", "/proofs/:id/check", ({ db, params, body }) => {
  const u = me(db);
  const { result, note } = parse(ProofCheckRequest, body);
  need(u, result === "skip" ? "proofs.skipCheck" : "proofs.check");
  const { p, j } = getProof(db, u, params.id!);
  if (j.status !== "internal_check" || p.check.status !== "waiting") throw new HttpError(409, "invalid_transition", "This proof isn't waiting for the internal check.");
  const uploader = db.files.find((f) => f.id === p.fileId)?.uploadedBy.id;
  if (result !== "skip" && uploader === u.id) throw new HttpError(403, "own_proof", "Someone else has to check a proof you uploaded.");
  const done = { by: summary(u), at: now(), ...(note ? { note } : {}) };
  if (result === "return") {
    if (!note && !db.comments.some((c) => c.proofId === p.id && !c.resolved)) throw new HttpError(422, "comment_required", "Add at least one comment or a note, so the designer knows what to fix.");
    p.check = { status: "returned", ...done };
    setStatus(db, u, j, "in_design"); // not a client revision round
    log(db, u, j, "proof_check", `returned proof v${p.version} to the designer`, undefined, { internal: true, ...(note ? { note } : {}) });
    for (const to of new Set([uploader, j.assignee?.id])) if (to && to !== u.id) notify(db, to, j, "proof_check", `Proof v${p.version} was returned by the internal check`);
    return toJob(db, u, j);
  }
  if (result === "skip" && (note ?? "").length < 5) throw new HttpError(422, "reason_required", "Say why this proof skips the check.");
  p.check = { status: result === "skip" ? "skipped" : "passed", ...done };
  setStatus(db, u, j, "proof_ready");
  // The first the client hears of this proof.
  log(db, u, j, "proof_uploaded", `shared proof v${p.version} for review`, `Proof v${p.version} is ready for review`, { note: `${result === "skip" ? "Internal check skipped" : "Passed the internal check"}${note ? `: ${note}` : ""}` });
  if (j.assignee && j.assignee.id !== u.id) notify(db, j.assignee.id, j, "proof_check", `Proof v${p.version} was sent to the client`);
  return toJob(db, u, j);
});
/** Try again to make the page pictures. */
on("POST", "/proofs/:id/pictures", ({ db, params }) => {
  const u = me(db);
  if (!can(u.role, "proofs.check")) need(u, "jobs.work"); // anyone in the studio who has the job
  const { p } = getProof(db, u, params.id!);
  if (!config.pictures || p.pictures || !db.files.some((f) => f.id === p.fileId)) throw new HttpError(409, "no_pictures", "Page pictures can't be made for this proof.");
  p.preview = { status: "making" };
  return toProof(db, u, p);
});
on("GET", "/proofs/:id", ({ db, params }) => {
  const u = me(db);
  return toProof(db, u, getProof(db, u, params.id!).p);
});
on("GET", "/proofs/:id/comments", ({ db, params }) => {
  const u = me(db);
  const { p } = getProof(db, u, params.id!);
  return { items: db.comments.filter((c) => c.proofId === p.id && (isStaff(u) || !c.internal)) };
});
on("POST", "/proofs/:id/comments", ({ db, params, body }) => {
  const u = me(db);
  const { p, j } = getProof(db, u, params.id!);
  // Proofreaders comment during the check only; after that the conversation is with the client.
  if (released(p) || !can(u.role, "proofs.check")) need(u, "proofs.comment");
  if (p.decision || p.check.status === "returned") throw new HttpError(409, "proof_closed", "This proof already has a decision.");
  const parentId = body?.parentId;
  const parent = db.comments.find((c) => c.id === parentId && c.proofId === p.id && !c.parentId && (isStaff(u) || !c.internal));
  const internal = !released(p) || !!parent?.internal;
  if (parentId !== undefined && !parent) throw new HttpError(422, "validation_failed", "That comment can't be replied to.");
  // Only body/page/x/y/parentId come from the request; identity fields are set by the server.
  const c = parse(ProofCommentSchema, { body: body?.body, page: body?.page, x: body?.x, y: body?.y, parentId, id: id("cmt"), proofId: p.id, author: summary(u), resolved: false, createdAt: now(), ...(internal ? { internal } : {}) });
  db.comments.push(c);
  log(db, u, j, "comment_added", `${parentId ? "replied" : "commented"} on proof v${p.version}`, undefined, { internal });
  return c;
});
on("PATCH", "/proof-comments/:id", ({ db, params, body }) => {
  const u = me(db);
  need(u, "jobs.work");
  const c = db.comments.find((x) => x.id === params.id);
  const p = db.proofs.find((x) => x.id === c?.proofId);
  if (!c || !p) throw new HttpError(404, "not_found", "Comment not found.");
  const j = getJob(db, u, p.jobId);
  c.resolved = Boolean(body.resolved);
  log(db, u, j, "comment_resolved", `${c.resolved ? "marked a comment as fixed" : "reopened a comment"} on proof v${p.version}`, undefined, { note: c.body, internal: !!c.internal });
  return c;
});
on("POST", "/proofs/:id/decision", ({ db, params, body }) => {
  const u = me(db);
  const onBehalf = can(u.role, "proofs.decideOnBehalf");
  if (!onBehalf) need(u, "proofs.decide", "Only the client approves or requests changes.");
  const { p, j } = getProof(db, u, params.id!);
  if (j.status !== "proof_ready" || !released(p) || p.decision) throw new HttpError(409, "invalid_transition", "This proof isn't waiting for a decision.");
  const note = freeText(body.note, "note", 2000);
  if (onBehalf && (!note || note.length < 5)) throw new HttpError(422, "reason_required", "Say how and when the client gave this decision.");
  const decided = { by: summary(u), at: now(), ...(note ? { note } : {}), ...(onBehalf ? { onBehalf } : {}) };
  const suffix = onBehalf ? " on behalf of the client" : "";
  const opts = { both: onBehalf, ...(onBehalf && note ? { note } : {}) };
  if (body.decision === "request_changes") {
    if (!note && !db.comments.some((c) => c.proofId === p.id && !c.internal)) throw new HttpError(422, "comment_required", "Add at least one comment or a note describing the changes.");
    j.revisions.used++;
    p.decision = { value: "changes_requested", ...decided };
    setStatus(db, u, j, "changes_requested");
    log(db, u, j, "proof_decision", `requested changes on proof v${p.version}${suffix}`, `Changes requested on proof v${p.version}`, opts);
  } else if (body.decision === "approve") {
    p.decision = { value: "approved", ...decided };
    setStatus(db, u, j, "approved");
    log(db, u, j, "proof_decision", `approved proof v${p.version}${suffix}`, `Proof v${p.version} approved`, opts);
  } else throw new HttpError(422, "validation_failed", "Choose approve or request changes.");
  return { proof: toProof(db, u, p), job: toJob(db, u, j) };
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
  const text = freeText(body.body, "body", 5000);
  if (!text) throw new HttpError(422, "validation_failed", "Write a message first.", { body: "Write a message first." });
  const m = { id: id("msg"), jobId: j.id, author: summary(u), body: text, attachmentIds: [], createdAt: now() };
  db.messages.push(m);
  log(db, u, j, "message_posted", "posted a message", `New message from ${isStaff(u) ? STUDIO.name : u.name}`);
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
  for (const n of db.notifications) if (n.userId === u.id && !n.readAt && (body.all || (Array.isArray(body.ids) && body.ids.includes(n.id)))) n.readAt = now();
  return null;
});

// clients, team, account
const openNow = (db: Db) => openJobs(db).map((o) => o.job);
const access = (u: DbUser) => ({ ...summary(u), email: u.email, active: u.active, ...(u.invitedAt ? { invitedAt: u.invitedAt } : {}) });
const toOrg = (db: Db, o: DbOrg) => ({
  ...o,
  contacts: db.users.filter((u) => u.orgId === o.id).map(access),
  openJobs: openNow(db).filter((j) => j.organisation.id === o.id).length,
});
/** The client as owners and admins see it: with how the work is going. */
function toClients(db: Db, orgs: DbOrg[]): ClientRecord[] {
  const open = openNow(db);
  const report = buildReport(db, { weeks: 12 }).clients;
  return orgs.map((o) => {
    const { overdue, fewer, lastRequestAt } = clientNow(db, o.id, open);
    const f = report.find((c) => c.organisation.id === o.id)?.figures;
    return { ...toOrg(db, o), overdue, fewer: fewer && !o.archivedAt, ...(lastRequestAt ? { lastRequestAt } : {}), delivered: f?.delivered ?? 0, onTime: f?.onTime ?? 0 };
  });
}
function getOrg(db: Db, orgId: string) {
  const o = db.orgs.find((x) => x.id === orgId);
  if (!o) throw new HttpError(404, "not_found", "Client not found.");
  return o;
}
function activeOrg(db: Db, orgId: string) {
  const o = getOrg(db, orgId);
  if (o.archivedAt) throw new HttpError(409, "archived", "This client is archived. Restore it first.");
  return o;
}
function uniqueName(db: Db, name: string, except?: string) {
  if (db.orgs.some((o) => o.id !== except && o.name.toLowerCase() === name.toLowerCase())) throw new HttpError(422, "validation_failed", "There is already a client with this name.", { name: "There is already a client with this name." });
}
/** Adds someone who can sign in once they accept. The API emails everyone whose `invitedAt` changed. */
function invitePerson(db: Db, who: Invite, rest: Pick<DbUser, "role" | "timeZone"> & { orgId?: string }) {
  if (db.users.some((x) => x.email.toLowerCase() === who.email.toLowerCase())) throw new HttpError(422, "validation_failed", "Someone already uses this email.", { email: "Someone already uses this email." });
  const u: DbUser = { id: id("usr"), name: who.name, email: who.email.toLowerCase(), active: true, invitedAt: now(), notificationPrefs: { email: true }, ...rest };
  db.users.push(u);
  return u;
}
/** Access on, access off, or the invite again: the same for contacts and the team. */
function setAccess(db: Db, by: DbUser, p: DbUser, { active, resendInvite }: ContactPatch) {
  if (resendInvite) {
    if (!p.active || !p.invitedAt) throw new HttpError(409, "not_invited", `${p.name} isn't waiting for an invite.`);
    p.invitedAt = now();
    audit(db, by, `sent ${p.name} the invite again`, p.orgId);
  }
  if (active === undefined || active === p.active) return;
  p.active = active;
  if (active && p.invitedAt) p.invitedAt = now(); // never signed in, so they need a new invite
  audit(db, by, `${active ? "gave access back to" : "removed access for"} ${p.name}`, p.orgId);
}

on("GET", "/organisations", ({ db }) => {
  need(me(db), "clients.manage");
  return { items: toClients(db, db.orgs).sort((a, b) => a.name.localeCompare(b.name)), nextCursor: null };
});
on("GET", "/organisations/:id", ({ db, params }) => {
  need(me(db), "clients.manage");
  return toClients(db, [getOrg(db, params.id!)])[0];
});
on("POST", "/organisations", ({ db, body }) => {
  const u = me(db);
  need(u, "clients.manage");
  const { contact, ...data } = parse(NewClient, body);
  uniqueName(db, data.name);
  const o: DbOrg = { ...data, id: id("org"), createdAt: now() };
  db.orgs.push(o);
  audit(db, u, "added the client", o.id);
  const c = invitePerson(db, contact, { role: "client", orgId: o.id, timeZone: "Europe/London" });
  audit(db, u, `invited ${c.name}`, o.id);
  return toClients(db, [o])[0];
});
on("PATCH", "/organisations/:id", ({ db, params, body }) => {
  const u = me(db);
  need(u, "clients.manage");
  const { archived, agreement, ...details } = parse(ClientPatch, body);
  if (archived === false) {
    const o = getOrg(db, params.id!);
    if (o.archivedAt) audit(db, u, "restored the client", o.id);
    delete o.archivedAt;
  }
  const o = activeOrg(db, params.id!);
  if (details.name) uniqueName(db, details.name, o.id);
  const before = structuredClone(o);
  Object.assign(o, details);
  o.agreement = { ...o.agreement, ...agreement };
  if (o.name !== before.name) for (const j of db.jobs) if (j.organisation.id === o.id) j.organisation = { id: o.id, name: o.name };
  for (const text of clientChanges(before, o)) audit(db, u, text, o.id);
  if (archived) {
    const n = openNow(db).filter((j) => j.organisation.id === o.id).length;
    if (n) throw new HttpError(409, "open_jobs", `Finish or cancel the ${n === 1 ? "open job" : `${n} open jobs`} first.`);
    o.archivedAt = now();
    audit(db, u, "archived the client", o.id);
  }
  return toClients(db, [o])[0];
});
on("GET", "/organisations/:id/history", ({ db, params }) => {
  const u = me(db);
  need(u, "clients.manage");
  const o = getOrg(db, params.id!);
  const jobs = new Set(db.jobs.filter((j) => j.organisation.id === o.id).map((j) => j.id));
  const changes = db.audit.filter((a) => a.orgId === o.id).map((a): HistoryEvent => ({ id: a.id, at: a.at, actor: summary(db.users.find((x) => x.id === a.byId)!), text: a.text }));
  return { items: [...changes, ...eventsFor(db, u).filter((a) => jobs.has(a.jobId))].sort((a, b) => b.at.localeCompare(a.at)), nextCursor: null };
});
on("POST", "/organisations/:id/invites", ({ db, params, body }) => {
  const by = me(db);
  need(by, "clients.manage");
  const o = activeOrg(db, params.id!);
  const u = invitePerson(db, parse(Invite, body), { role: "client", orgId: o.id, timeZone: db.users.find((x) => x.orgId === o.id)?.timeZone ?? "Europe/London" });
  audit(db, by, `invited ${u.name}`, o.id);
  return access(u);
});
on("PATCH", "/organisations/:id/contacts/:contactId", ({ db, params, body }) => {
  const by = me(db);
  need(by, "clients.manage");
  const o = activeOrg(db, params.id!);
  const c = db.users.find((x) => x.id === params.contactId && x.orgId === o.id);
  if (!c) throw new HttpError(404, "not_found", "Contact not found.");
  setAccess(db, by, c, parse(ContactPatch, body));
  return access(c);
});
on("GET", "/organisation", ({ db }) => {
  const u = me(db);
  const o = db.orgs.find((x) => x.id === u.orgId);
  if (!o) throw new HttpError(404, "not_found", "No organization.");
  const org = toOrg(db, o);
  const { whiteLabelNotes: _notes, ...agreement } = org.agreement; // notes about white-label work are for the studio only
  return { ...org, agreement, contacts: org.contacts.filter((c) => c.active) };
});

function toMember(db: Db, u: DbUser, open = openNow(db)): TeamRecord {
  const has = (part: Part) => open.filter((j) => j[FIELD[part]]?.id === u.id).length;
  return { ...access(u), load: workload(onDesk(open, u)), designing: has("designer"), proofreading: has("proofreader") };
}
on("GET", "/team", ({ db }) => {
  need(me(db), "team.manage");
  const open = openNow(db);
  return { items: db.users.filter(isStaff).map((u) => toMember(db, u, open)).sort((a, b) => a.name.localeCompare(b.name)) };
});
const senior = (r: Role) => r === "owner" || r === "admin";
on("POST", "/team/invites", ({ db, body }) => {
  const by = me(db);
  need(by, "team.manage");
  const { role, ...who } = parse(TeamInvite, body);
  if (senior(role)) need(by, "team.manageAdmins", "Only an owner can add admins or owners.");
  const u = invitePerson(db, who, { role, timeZone: "Asia/Kolkata" });
  audit(db, by, `invited ${u.name} to the team as ${role}`);
  return toMember(db, u);
});
on("PATCH", "/team/:id", ({ db, params, body }) => {
  const by = me(db);
  need(by, "team.manage");
  const p = db.users.find((x) => x.id === params.id && isStaff(x));
  if (!p) throw new HttpError(404, "not_found", "Person not found.");
  const { role = p.role, active = p.active, resendInvite, ...to } = parse(TeamPatch, body);
  if (senior(p.role) || senior(role)) need(by, "team.manageAdmins", "Only an owner can add, change or deactivate admins and owners.");
  // An owner who hasn't accepted the invite can't run anything yet, so they don't count.
  const lastOwner = p.role === "owner" && ready(p) && !db.users.some((x) => x.id !== p.id && x.role === "owner" && ready(x));
  if (lastOwner && (role !== "owner" || !active)) throw new HttpError(409, "last_owner", `${p.name} is the only owner. Add a second owner first.`);
  if (role !== p.role) {
    audit(db, by, `changed ${p.name}'s role from ${p.role} to ${role}`);
    p.role = role;
  }
  setAccess(db, by, p, { active, resendInvite });
  // Nothing may be left with someone who can no longer do it.
  for (const part of ["designer", "proofreader"] as const) {
    if (canTake(p, part)) continue;
    const jobs = openNow(db).filter((j) => j[FIELD[part]]?.id === p.id);
    const next = to[`${part}Id`];
    if (jobs.length && !next) throw new HttpError(422, "handover_required", `Choose a ${part} for ${p.name}'s ${jobs.length === 1 ? "open job" : `${jobs.length} open jobs`}.`, { [`${part}Id`]: `Choose a ${part}.` });
    for (const j of jobs) assign(db, by, j, part, next!);
  }
  return toMember(db, p);
});
export function isTimeZone(v: unknown): v is string {
  try {
    return typeof v === "string" && !!new Intl.DateTimeFormat("en-US", { timeZone: v });
  } catch {
    return false;
  }
}
on("GET", "/me", ({ db }) => toMe(db, me(db)));
on("PATCH", "/me", ({ db, body }) => {
  const u = me(db);
  const before = { ...u };
  if (body.name !== undefined) {
    const name = freeText(body.name, "name", 100);
    if (!name) throw new HttpError(422, "validation_failed", "Enter your name.", { name: "Enter your name." });
    u.name = name;
  }
  if (body.timeZone) {
    if (!isTimeZone(body.timeZone)) throw new HttpError(422, "validation_failed", "Choose a time zone.", { timeZone: "Choose a time zone." });
    u.timeZone = body.timeZone;
  }
  if (body.notificationPrefs) u.notificationPrefs = { email: Boolean(body.notificationPrefs.email) };
  if (u.name !== before.name) audit(db, u, `changed their name from ${before.name} to ${u.name}`, u.orgId);
  if (u.timeZone !== before.timeZone) audit(db, u, `changed their time zone from ${before.timeZone} to ${u.timeZone}`, u.orgId);
  if (u.notificationPrefs.email !== before.notificationPrefs.email) audit(db, u, `turned email notifications ${u.notificationPrefs.email ? "on" : "off"}`, u.orgId);
  return toMe(db, u);
});

// settings and activity log
on("GET", "/settings", ({ db }) => {
  need(me(db), "settings.manage", "Only an owner can open settings.");
  return db.settings;
});
on("GET", "/settings/new-client", ({ db }) => {
  need(me(db), "clients.manage");
  const { engagementModel, standardTurnaround } = db.settings;
  return { engagementModel, standardTurnaround };
});
const SETTING: { [K in keyof StudioSettings]: { name: string; show: (v: StudioSettings[K]) => string } } = {
  engagementModel: { name: "the default engagement", show: (v) => v.replaceAll("_", " ") },
  standardTurnaround: { name: "the default turnaround", show: String },
  maxUploadMb: { name: "the largest upload", show: fmtLimit },
  askAfterMonths: { name: "when to ask about final files", show: (v) => `${v} months` },
};
on("PATCH", "/settings", ({ db, body }) => {
  const u = me(db);
  need(u, "settings.manage", "Only an owner can change settings.");
  const p = parse(SettingsPatch, body);
  const change = <K extends keyof StudioSettings>(k: K, to: StudioSettings[K] | undefined) => {
    const from = db.settings[k];
    if (to === undefined || to === from) return;
    db.settings[k] = to;
    audit(db, u, `changed ${SETTING[k].name} from ${SETTING[k].show(from)} to ${SETTING[k].show(to)}`);
    db.audit[0]!.settings = true;
  };
  for (const k of Object.keys(SETTING) as (keyof StudioSettings)[]) change(k, p[k]);
  return db.settings;
});

const PROOF_EVENTS: ActivityEvent["type"][] = ["proof_uploaded", "proof_check", "proof_decision", "comment_added", "comment_resolved"];
/** Job events and every other change as one list, newest first. */
function fullLog(db: Db): LogEntry[] {
  const jobs = new Map(db.jobs.map((j) => [j.id, j]));
  const people = new Map(db.users.map((x) => [x.id, x]));
  const orgs = new Map(db.orgs.map((o) => [o.id, { id: o.id, name: o.name }]));
  return [
    ...db.activity.map(({ id, at, actor, type, jobId, text, note }): LogEntry => {
      const j = jobs.get(jobId)!;
      return { id, at, actor, text, ...(note ? { note } : {}), kind: PROOF_EVENTS.includes(type) ? "proof" : "job", job: { id: j.id, number: j.number, title: j.title }, organisation: j.organisation };
    }),
    ...db.audit.map(({ id, at, byId, text, orgId, settings }): LogEntry => {
      const kind: LogKind = settings ? "settings" : orgId ? "client" : "team";
      return { id, at, actor: summary(people.get(byId)!), text, kind, ...(orgId ? { organisation: orgs.get(orgId)! } : {}) };
    }),
  ].sort((a, b) => b.at.localeCompare(a.at));
}
on("GET", "/log", ({ db, query }) => {
  need(me(db), "log.view");
  const f = parse(LogFilter, Object.fromEntries(query));
  const since = f.days ? new Date(Date.now() - f.days * 86_400_000).toISOString() : "";
  const q = f.q?.toLowerCase();
  const found = fullLog(db).filter(
    (e) =>
      e.at >= since &&
      (!f.by || e.actor.id === f.by) &&
      (!f.org || e.organisation?.id === f.org) &&
      (!f.kind || e.kind === f.kind) &&
      (!q || [e.text, e.note, e.actor.name, e.job?.number, e.job?.title, e.organisation?.name].some((v) => v?.toLowerCase().includes(q))),
  );
  // ponytail: "show more" asks for a longer list. Page with a cursor once the log has many thousands of entries.
  return { items: f.limit ? found.slice(0, f.limit) : found, total: found.length };
});

// ---------------------------------------------------------------- entry
/**
 * Answer one request for `db.viewer`. Changes are made to `db` itself: the caller saves it when this returns,
 * and throws it away when this throws, so a refused change leaves nothing behind.
 */
export function run(db: Db, method: string, url: string, body: unknown): unknown {
  const [path, qs] = url.split("?");
  for (const [m, re, h] of routes) {
    const match = m === method && re.exec(path!);
    if (!match) continue;
    const result = h({ db, params: match.groups ?? {}, query: new URLSearchParams(qs), body: body && typeof body === "object" ? body : {} });
    const viewer = db.users.find((x) => x.id === db.viewer);
    return viewer && !isStaff(viewer) ? asStudio(result) : result;
  }
  throw new HttpError(404, "not_found", `There is no ${method} ${path}.`);
}
