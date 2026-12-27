/**
 * In-browser mock database (DEMO DATA). Seeded with fictional fixtures; persisted to localStorage so
 * two tabs (e.g. client + staff) share one demo world. "Reset demo data" re-seeds.
 * Every email is @example.test — no real people or credentials.
 */
import { pastJobs, type Trace } from "./history.ts";
import { fmtDate } from "../lib/format.ts";
import type { ActivityEvent, Agreement, FileRef, Job, JobStatus, Message, Notification, OrganisationType, Proof, ProofCheck, ProofComment, Role, ServiceCategory, StudioSettings, TeamMember } from "@viora/contracts";

export interface DbUser extends Omit<TeamMember, "invitedAt"> {
  /** Set until they first sign in. */
  invitedAt?: string;
  orgId?: string;
  timeZone: string;
  notificationPrefs: { email: boolean };
}
export interface DbOrg {
  id: string;
  name: string;
  type: OrganisationType;
  mainService: ServiceCategory;
  country: string;
  agreement: Agreement;
  createdAt: string;
  archivedAt?: string;
}
export type DbJob = Omit<Job, "nextAction"> & { heldFrom?: Job["status"] };
export type DbFile = FileRef & { jobId?: string };
/** Says the old and new dates, with the times when only the time moved. */
export const movedDue = (from: string, to: string, timeZone: string) => {
  const sameDay = fmtDate(from, timeZone, false) === fmtDate(to, timeZone, false);
  return `changed the due date from ${fmtDate(from, timeZone, sameDay)} to ${fmtDate(to, timeZone, sameDay)}`;
};
/** Closing a job deletes every proof version for good. Final files and what the client sent stay. */
export const keptAtClose = (f: DbFile) => f.kind !== "proof";
export type DbProof = Omit<Proof, "pages" | "file" | "attempt" | "check"> & { fileId: string; attempt: number; check: ProofCheck };
export type DbMessage = Omit<Message, "attachments"> & { attachmentIds: string[] };
export type DbNotification = Notification & { userId: string };
export interface DbUpload {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  purpose: FileRef["kind"];
  jobId?: string;
}

/** Every stage change, with who and when. Append-only: reports are calculated from it and it can't be rebuilt later. */
export interface DbStage {
  jobId: string;
  from: JobStatus | null;
  to: JobStatus;
  byId: string;
  at: string;
}
/** Every moved deadline, so reports can show the original date too. */
export interface DbDueChange {
  jobId: string;
  from: string;
  to: string;
  reason: string;
  byId: string;
  at: string;
}
/** Changes that aren't part of one job (clients, contacts, team). Append-only; job events live in `activity`. */
export interface DbAudit {
  id: string;
  /** The client it is about, if any. */
  orgId?: string;
  at: string;
  byId: string;
  text: string;
  /** About the studio settings. Without this or `orgId`, it is about the team. */
  settings?: true;
}

export interface Db {
  settings: StudioSettings;
  users: DbUser[];
  orgs: DbOrg[];
  jobs: DbJob[];
  files: DbFile[];
  proofs: DbProof[];
  comments: ProofComment[];
  messages: DbMessage[];
  activity: ActivityEvent[];
  notifications: DbNotification[];
  uploads: DbUpload[];
  stages: DbStage[];
  dueChanges: DbDueChange[];
  audit: DbAudit[];
  seq: number;
}

const KEY = "viora.demo.db.v11"; // bump when the shape changes, so old demo data re-seeds

export const id = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
export const summary = (u: DbUser) => ({ id: u.id, name: u.name, role: u.role });

/** One in this many finished demo jobs had its deadline moved. */
const MOVED_EVERY = 18;

function seed(): Db {
  const now = Date.now();
  const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();

  const user = (uid: string, name: string, role: Role, orgId?: string, timeZone = "Asia/Kolkata"): DbUser => ({
    id: uid,
    name,
    role,
    email: `${name.split(" ")[0]!.toLowerCase()}@example.test`,
    active: true,
    ...(orgId ? { orgId } : {}),
    timeZone,
    notificationPrefs: { email: true },
  });
  const users: DbUser[] = [
    user("usr_priya", "Priya Shah", "client", "org_northshire", "Europe/London"),
    user("usr_tom", "Tom Reid", "client", "org_northshire", "Europe/London"),
    user("usr_grace", "Grace Okafor", "client", "org_meridian", "Europe/Dublin"),
    user("usr_daniel", "Daniel Price", "client", "org_calder", "Europe/London"),
    user("usr_maya", "Maya Ellis", "client", "org_harborline", "America/New_York"),
    user("usr_arjun", "Arjun Mehta", "designer"),
    user("usr_rahul", "Rahul Kumar", "designer"),
    user("usr_sneha", "Sneha Joshi", "designer"),
    user("usr_neha", "Neha Patel", "owner"),
    user("usr_vikram", "Vikram Iyer", "admin"),
    user("usr_kavya", "Kavya Menon", "proofreader"),
    { ...user("usr_dev", "Dev Rao", "designer"), invitedAt: at(-24) },
  ];
  const U = Object.fromEntries(users.map((u) => [u.id, u])) as Record<string, DbUser>;
  const S = (uid: string) => summary(U[uid]!);

  const orgs: DbOrg[] = [
    {
      id: "org_northshire",
      name: "Northshire Press",
      type: "newspaper_publisher",
      mainService: "publication_design",
      country: "GB",
      agreement: { engagementModel: "monthly", standardTurnaround: "48 hours", whiteLabelNotes: "No Viora branding. Files named to Northshire's convention.", fileSpecs: "PDF/X-1a, 289×380 mm tabloid, 5-column grid, house style v3." },
      createdAt: at(-24 * 200),
    },
    {
      id: "org_meridian",
      name: "Meridian Funeral Care",
      type: "funeral_memorial",
      mainService: "specialist_stationery",
      country: "IE",
      agreement: { engagementModel: "overflow_urgent", standardTurnaround: "Next business day", whiteLabelNotes: "Delivered under Meridian's brand to families.", fileSpecs: "Print-ready PDF with 3 mm bleed; A5 booklets." },
      createdAt: at(-24 * 205),
    },
    {
      id: "org_calder",
      name: "Calder Print Works",
      type: "commercial_printer",
      mainService: "print_marketing",
      country: "GB",
      agreement: { engagementModel: "overflow_urgent", standardTurnaround: "3 business days", whiteLabelNotes: "Files go to Calder's customers. No Viora branding.", fileSpecs: "Print-ready PDF, CMYK, 3 mm bleed." },
      createdAt: at(-24 * 205),
    },
    {
      id: "org_harborline",
      name: "Harborline Agency",
      type: "agency",
      mainService: "creative_design",
      country: "US",
      agreement: { engagementModel: "project", standardTurnaround: "5 business days" },
      createdAt: at(-24 * 205),
    },
  ];
  const ORG = { org_northshire: { id: "org_northshire", name: "Northshire Press" }, org_meridian: { id: "org_meridian", name: "Meridian Funeral Care" }, org_calder: { id: "org_calder", name: "Calder Print Works" }, org_harborline: { id: "org_harborline", name: "Harborline Agency" } };

  const cat = (c: ServiceCategory, svc: string) => ({ category: c, name: svc });
  let n = 0;
  const job = (o: Partial<DbJob> & Pick<DbJob, "number" | "title" | "status" | "service" | "dueAt"> & { org: keyof typeof ORG }): DbJob => {
    n++;
    const { org, ...rest } = o;
    return {
      id: `job_${String(n).padStart(3, "0")}`,
      version: TRACES[o.number]!.length,
      organisation: ORG[org],
      brief: { description: "See attached brief and page plan. Follow the house style and the agreed file specifications." },
      priority: "standard",
      timeZone: org === "org_northshire" ? "Europe/London" : "Europe/Dublin",
      revisions: { used: 0 },
      createdAt: at(TRACES[o.number]![0]![1]),
      updatedAt: at(TRACES[o.number]!.at(-1)![1]),
      ...rest,
    };
  };

  const CHECK_HOURS = 2;
  /** How each open job got to its present stage, in hours from now. */
  const TRACES: Record<string, Trace> = {
    "JOB-0142": [["submitted", -145], ["in_design", -120], ["proof_ready", -50], ["changes_requested", -40], ["proof_ready", -1]],
    "JOB-0139": [["submitted", -110], ["in_design", -60], ["internal_check", -4]],
    "JOB-0137": [["submitted", -125], ["in_design", -90], ["proof_ready", -30], ["changes_requested", -10]],
    "JOB-0131": [["submitted", -170], ["in_design", -142], ["proof_ready", -110], ["changes_requested", -100], ["proof_ready", -90], ["approved", -80], ["delivered", -70]],
    "JOB-0128": [["submitted", -330], ["in_design", -300], ["proof_ready", -200], ["changes_requested", -180], ["proof_ready", -150], ["changes_requested", -130], ["proof_ready", -60], ["approved", -20]],
    "JOB-0144": [["submitted", -48], ["in_design", -20]],
    "JOB-0146": [["submitted", -26]],
    "JOB-0120": [["submitted", -590], ["in_design", -562], ["proof_ready", -530], ["changes_requested", -520], ["proof_ready", -510], ["approved", -500], ["delivered", -490], ["closed", -300]],
    "JOB-0133": [["submitted", -120], ["in_design", -80], ["on_hold", -30]],
    "JOB-0145": [["submitted", -28]],
    "JOB-0141": [["submitted", -44], ["in_design", -30], ["proof_ready", -3]],
    "JOB-0138": [["submitted", -100], ["in_design", -80], ["internal_check", -9], ["in_design", -5]],
    "JOB-0135": [["submitted", -200], ["in_design", -170], ["proof_ready", -100], ["approved", -70], ["printing", -46]],
    "JOB-0129": [["submitted", -250], ["cancelled", -200]],
    "JOB-0143": [["submitted", -30], ["in_design", -22]],
  };
  // Every proof that reached a client was uploaded and checked first.
  for (const [num, trace] of Object.entries(TRACES)) TRACES[num] = trace.flatMap((s): Trace => (s[0] === "proof_ready" ? [["internal_check", s[1] - CHECK_HOURS], s] : [s]));

  const jobs: DbJob[] = [
    job({ org: "org_northshire", number: "JOB-0142", title: "Weekly community paper, issue 2", status: "proof_ready", service: cat("publication_design", "Newspaper pagination"), dueAt: at(30), assignee: S("usr_arjun"), revisions: { used: 1 }, brief: { description: "24pp tabloid, 5-column grid, house style v3. Ads per the booking sheet; editorial copy and photos in the shared folder.", format: "tabloid 289 × 380 mm", quantity: "24 pages", cloudFolderUrl: "https://example.test/shared/northshire-issue-2" } }),
    job({ org: "org_northshire", number: "JOB-0139", title: "Spring catalog refresh", status: "internal_check", service: cat("print_marketing", "Catalogs & guides"), dueAt: at(96), assignee: S("usr_rahul") }),
    job({ org: "org_northshire", number: "JOB-0137", title: "Supplement: Business Awards", status: "changes_requested", service: cat("publication_design", "Editorial pages & supplements"), dueAt: at(20), assignee: S("usr_sneha"), revisions: { used: 1 } }),
    job({ org: "org_northshire", number: "JOB-0131", title: "Social pack, January", status: "delivered", service: cat("creative_design", "Social media creative"), dueAt: at(-66), assignee: S("usr_arjun"), revisions: { used: 1 } }),
    job({ org: "org_northshire", number: "JOB-0128", title: "Annual report 2026", status: "approved", service: cat("branding_corporate", "Corporate reports"), dueAt: at(48), assignee: S("usr_arjun"), revisions: { used: 2 } }),
    job({ org: "org_northshire", number: "JOB-0144", title: "Email newsletter template", status: "in_design", service: cat("digital_design", "Email campaign design"), dueAt: at(24 * 8), assignee: S("usr_rahul") }),
    job({ org: "org_northshire", number: "JOB-0146", title: "Weekly community paper, issue 3", status: "submitted", service: cat("publication_design", "Newspaper pagination"), dueAt: at(24 * 6) }),
    job({ org: "org_northshire", number: "JOB-0120", title: "Christmas gift guide", status: "closed", service: cat("publication_design", "Editorial pages & supplements"), dueAt: at(-24 * 20), assignee: S("usr_sneha"), revisions: { used: 1 } }),
    job({ org: "org_northshire", number: "JOB-0133", title: "Classified ads restyle", status: "on_hold", heldFrom: "in_design", service: cat("publication_design", "Editorial pages & supplements"), dueAt: at(24 * 10), assignee: S("usr_rahul") }),
    job({ org: "org_meridian", number: "JOB-0145", title: "Order of Service template set", status: "submitted", priority: "urgent", service: cat("specialist_stationery", "Order of Service booklets"), dueAt: at(40) }),
    job({ org: "org_meridian", number: "JOB-0141", title: "Memorial booklet, R. Hughes", status: "proof_ready", service: cat("specialist_stationery", "Memorial booklets"), dueAt: at(18), assignee: S("usr_sneha") }),
    job({ org: "org_meridian", number: "JOB-0138", title: "Thank-you cards, spring range", status: "in_design", service: cat("specialist_stationery", "Cards & bookmarks"), dueAt: at(-6), assignee: S("usr_arjun") }),
    job({ org: "org_meridian", number: "JOB-0135", title: "Memorial photo board", status: "printing", service: cat("specialist_stationery", "Memorial boards & portraits"), dueAt: at(-48), assignee: S("usr_sneha") }),
    job({ org: "org_meridian", number: "JOB-0129", title: "Website banner set", status: "cancelled", service: cat("digital_design", "Web banners & digital ads"), dueAt: at(-24 * 5) }),
    job({ org: "org_meridian", number: "JOB-0143", title: "Bookmark & attendance card set", status: "in_design", service: cat("specialist_stationery", "Cards & bookmarks"), dueAt: at(24 * 5), assignee: S("usr_sneha") }),
  ];
  for (const j of jobs) if (["JOB-0142", "JOB-0139", "JOB-0138", "JOB-0137", "JOB-0128", "JOB-0141", "JOB-0143", "JOB-0144"].includes(j.number)) j.proofreader = S("usr_kavya");
  const J = (num: string) => jobs.find((j) => j.number === num)!;

  const files: DbFile[] = [];
  const file = (name: string, kind: DbFile["kind"], by: string, jobNum: string, hours: number, sizeBytes = 4_200_000): DbFile => {
    const f: DbFile = { id: id("fil"), name, kind, sizeBytes, mimeType: name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".zip") ? "application/zip" : "image/png", uploadedBy: S(by), uploadedAt: at(hours), jobId: J(jobNum).id };
    files.push(f);
    return f;
  };
  file("editorial-copy-issue2.pdf", "brief_asset", "usr_priya", "JOB-0142", -130);
  file("ad-bookings-issue2.pdf", "brief_asset", "usr_priya", "JOB-0142", -130, 1_100_000);
  file("social-pack-jan.zip", "deliverable", "usr_arjun", "JOB-0131", -70, 86_000_000);
  file("photo-board-final.pdf", "deliverable", "usr_sneha", "JOB-0135", -46, 22_000_000);

  const proofs: DbProof[] = [];
  const proof = (jobNum: string, version: number, by: string, hours: number, pageCount: number, decision?: DbProof["decision"], note?: string, check: ProofCheck = { status: "passed", by: S("usr_kavya"), at: at(hours + CHECK_HOURS) }, attempt = 1) => {
    const f = file(`${J(jobNum).number.toLowerCase()}-proof-v${version}${attempt > 1 ? `-${attempt}` : ""}.pdf`, "proof", by, jobNum, hours, 9_800_000);
    const p: DbProof = { id: id("prf"), jobId: J(jobNum).id, version, attempt, check, fileId: f.id, pageCount, createdAt: at(hours), ...(decision ? { decision } : {}), ...(note ? { note } : {}) };
    proofs.push(p);
    return p;
  };
  const p142v1 = proof("JOB-0142", 1, "usr_arjun", -52, 24, { value: "changes_requested", by: S("usr_priya"), at: at(-40), note: "A few fixes — see pins." });
  const p142v2 = proof("JOB-0142", 2, "usr_arjun", -3, 24, undefined, "All pinned changes from v1 applied.");
  const p137v1 = proof("JOB-0137", 1, "usr_sneha", -32, 4, { value: "changes_requested", by: S("usr_tom"), at: at(-10), note: "Swap the lead winner photo." });
  proof("JOB-0128", 1, "usr_arjun", -202, 4, { value: "changes_requested", by: S("usr_priya"), at: at(-180) });
  proof("JOB-0128", 2, "usr_arjun", -152, 4, { value: "changes_requested", by: S("usr_priya"), at: at(-130) });
  proof("JOB-0128", 3, "usr_arjun", -62, 4, { value: "approved", by: S("usr_priya"), at: at(-20) });
  proof("JOB-0141", 1, "usr_sneha", -5, 2);
  proof("JOB-0139", 1, "usr_rahul", -4, 2, undefined, "Prices on page 2 follow the January sheet.", { status: "waiting" });
  const p138v1 = proof("JOB-0138", 1, "usr_arjun", -9, 2, undefined, undefined, { status: "returned", by: S("usr_kavya"), at: at(-5), note: "Two small fixes, then it's ready." });

  const comments: ProofComment[] = [
    { id: id("cmt"), proofId: p142v1.id, author: S("usr_priya"), body: "Headline runs to three lines. Please cut it to two.", page: 1, x: 0.88, y: 0.2, resolved: true, createdAt: at(-41) },
    { id: id("cmt"), proofId: p142v1.id, author: S("usr_priya"), body: "Use the cropped version of this photo.", page: 1, x: 0.12, y: 0.35, resolved: true, createdAt: at(-41) },
    { id: id("cmt"), proofId: p137v1.id, author: S("usr_tom"), body: "Replace with the photo of Sarah Lin (in the folder).", page: 1, x: 0.5, y: 0.35, resolved: false, createdAt: at(-10) },
  ];

  comments.push(
    { id: id("cmt"), proofId: p142v1.id, parentId: comments[0]!.id, author: S("usr_arjun"), body: "Shortened, now two lines.", resolved: false, createdAt: at(-2) },
    { id: id("cmt"), proofId: p142v2.id, author: S("usr_priya"), body: "Please brighten this photo. The boat gets lost against the water.", page: 1, x: 0.5, y: 0.31, resolved: false, createdAt: at(-0.2) },
    { id: id("cmt"), proofId: p142v2.id, author: S("usr_tom"), body: "Is this the final ad? The booking sheet has it as a half page.", page: 1, x: 0.9, y: 0.62, resolved: false, createdAt: at(-0.08) },
  );

  comments.push(
    { id: id("cmt"), proofId: p138v1.id, author: S("usr_kavya"), body: "Missing apostrophe in the heading.", page: 1, x: 0.5, y: 0.2, resolved: false, createdAt: at(-5.2), internal: true },
    { id: id("cmt"), proofId: p138v1.id, author: S("usr_kavya"), body: "This line sits too close to the trim edge.", page: 2, x: 0.3, y: 0.85, resolved: false, createdAt: at(-5.1), internal: true },
  );

  const messages: DbMessage[] = [
    { id: id("msg"), jobId: J("JOB-0142").id, author: S("usr_priya"), body: "Copy for pages 14–15 is in the folder now.", attachmentIds: [], createdAt: at(-100) },
    { id: id("msg"), jobId: J("JOB-0142").id, author: S("usr_arjun"), body: "Thanks Priya — v2 is up with all pinned changes applied.", attachmentIds: [], createdAt: at(-1) },
  ];

  const activity: ActivityEvent[] = [];
  const ev = (jobNum: string, by: string, type: ActivityEvent["type"], text: string, hours: number, internal = false) =>
    activity.push({ id: id("act"), at: at(hours), actor: S(by), type, jobId: J(jobNum).id, jobNumber: jobNum, text, ...(internal ? { internal } : {}) });
  ev("JOB-0142", "usr_arjun", "proof_uploaded", "uploaded proof v2 for the internal check", -3, true);
  ev("JOB-0142", "usr_kavya", "proof_uploaded", "shared proof v2 for review", -1);
  ev("JOB-0141", "usr_sneha", "proof_uploaded", "uploaded proof v1 for the internal check", -5, true);
  ev("JOB-0141", "usr_kavya", "proof_uploaded", "shared proof v1 for review", -3);
  ev("JOB-0139", "usr_rahul", "proof_uploaded", "uploaded proof v1 for the internal check", -4, true);
  ev("JOB-0138", "usr_arjun", "proof_uploaded", "uploaded proof v1 for the internal check", -9, true);
  ev("JOB-0138", "usr_kavya", "proof_check", "returned proof v1 to the designer", -5, true);
  ev("JOB-0137", "usr_tom", "proof_decision", "requested changes on proof v1", -10);
  ev("JOB-0128", "usr_priya", "proof_decision", "approved proof v3", -20);
  ev("JOB-0146", "usr_priya", "created", "submitted a new request", -26);
  ev("JOB-0145", "usr_grace", "created", "submitted a new request", -28);
  ev("JOB-0142", "usr_priya", "proof_decision", "requested changes on proof v1", -40);
  ev("JOB-0131", "usr_vikram", "file_delivered", "delivered final files", -70);

  const notifications: DbNotification[] = [
    { id: id("ntf"), userId: "usr_priya", type: "proof_uploaded", jobId: J("JOB-0142").id, title: "Proof v2 is ready for review — JOB-0142", at: at(-1) },
    { id: id("ntf"), userId: "usr_priya", type: "status_changed", jobId: J("JOB-0144").id, title: "Design has started — JOB-0144", at: at(-20) },
    { id: id("ntf"), userId: "usr_priya", type: "file_delivered", jobId: J("JOB-0131").id, title: "Final files delivered — JOB-0131", at: at(-70), readAt: at(-60) },
    { id: id("ntf"), userId: "usr_grace", type: "proof_uploaded", jobId: J("JOB-0141").id, title: "Proof v1 is ready for review — JOB-0141", at: at(-3) },
    { id: id("ntf"), userId: "usr_sneha", type: "proof_decision", jobId: J("JOB-0137").id, title: "Changes requested on proof v1 — JOB-0137", at: at(-10) },
    { id: id("ntf"), userId: "usr_arjun", type: "proof_decision", jobId: J("JOB-0128").id, title: "Proof v3 approved — JOB-0128", at: at(-20) },
    { id: id("ntf"), userId: "usr_kavya", type: "proof_uploaded", jobId: J("JOB-0139").id, title: "Proof v1 is ready to check — JOB-0139", at: at(-4) },
    { id: id("ntf"), userId: "usr_arjun", type: "proof_check", jobId: J("JOB-0138").id, title: "Proof v1 was returned by the internal check — JOB-0138", at: at(-5) },
    { id: id("ntf"), userId: "usr_neha", type: "created", jobId: J("JOB-0145").id, title: "New urgent request — JOB-0145", at: at(-28) },
  ];

  // ---- stage history, plus six months of finished jobs
  const stages: DbStage[] = [];
  const clientOf = (orgId: string) => users.find((u) => u.orgId === orgId)!.id;
  const CLIENT_STEPS: JobStatus[] = ["submitted", "changes_requested", "approved"];
  const record = (j: DbJob, trace: Trace) =>
    trace.map(([to, hours], i) => {
      const from = trace[i - 1]?.[0] ?? null;
      const byClient = CLIENT_STEPS.includes(to);
      const byChecker = from === "internal_check" && ["proof_ready", "in_design"].includes(to);
      const byManager = from === "submitted" || ["on_hold", "printing", "delivered", "closed"].includes(to) || from === "on_hold" || !j.assignee;
      const st: DbStage = { jobId: j.id, from, to, byId: byClient ? clientOf(j.organisation.id) : byChecker ? "usr_kavya" : byManager ? "usr_vikram" : j.assignee!.id, at: at(hours) };
      stages.push(st);
      return st;
    });
  for (const j of jobs) record(j, TRACES[j.number]!);

  const dueChanges: DbDueChange[] = [];
  const past = pastJobs();
  past.forEach((h, i) => {
    const step = (to: JobStatus) => h.trace.find(([t]) => t === to)![1];
    const j: DbJob = {
      id: `job_p${String(i + 1).padStart(3, "0")}`,
      number: `JOB-${String(120 - past.length + i).padStart(4, "0")}`,
      title: h.title,
      status: h.trace.at(-1)![0],
      version: h.trace.length,
      organisation: ORG[h.org as keyof typeof ORG],
      service: h.service,
      brief: { description: "Artwork and copy supplied by the client. Follow the agreed file specifications." },
      priority: "standard",
      dueAt: at(h.dueHours),
      timeZone: users.find((u) => u.orgId === h.org)!.timeZone,
      revisions: { used: h.rounds },
      assignee: S(h.designer),
      proofreader: S("usr_kavya"),
      createdAt: at(h.trace[0]![1]),
      updatedAt: at(h.trace.at(-1)![1]),
    };
    jobs.push(j);
    const delivered = step("delivered");
    if (i % MOVED_EVERY === 9 && h.dueHours > delivered) {
      // Delivered by the new date but not by the first one, so reports have both to show.
      const moved = delivered - 20;
      dueChanges.push({ jobId: j.id, from: at(delivered - 12), to: j.dueAt, reason: "Client sent the final copy late", byId: "usr_vikram", at: at(moved) });
      activity.push({ id: id("act"), at: at(moved), actor: S("usr_vikram"), type: "due_changed", jobId: j.id, jobNumber: j.number, text: movedDue(at(delivered - 12), j.dueAt, j.timeZone), note: "Client sent the final copy late" });
    }
    let version = 1;
    let attempt = 0;
    let current: DbProof | undefined;
    for (const [k, st] of record(j, h.trace).entries()) {
      const hours = h.trace[k]![1];
      const log = (type: ActivityEvent["type"], text: string, internal = false) => activity.push({ id: id("act"), at: st.at, actor: S(st.byId), type, jobId: j.id, jobNumber: j.number, text, ...(internal ? { internal } : {}) });
      if (st.to === "submitted") log("created", "submitted a new request");
      if (st.from === "submitted") log("status_changed", "started design");
      if (st.to === "on_hold") log("status_changed", "put the job on hold");
      if (st.from === "on_hold") log("status_changed", "resumed the job");
      if (st.to === "proof_ready") {
        const [next, nextHours] = h.trace[k + 1]!;
        current!.decision = { value: next === "approved" ? "approved" : "changes_requested", by: S(clientOf(h.org)), at: at(nextHours) };
        log("proof_uploaded", `shared proof v${version} for review`);
      }
      if (st.to === "internal_check") {
        const [next, nextHours] = h.trace[k + 1]!;
        current = proof(j.number, version, h.designer, hours, 2, undefined, undefined, { status: next === "proof_ready" ? "passed" : "returned", by: S("usr_kavya"), at: at(nextHours) }, ++attempt);
        log("proof_uploaded", `uploaded proof v${version} for the internal check`, true);
      }
      if (st.from === "internal_check" && st.to === "in_design") log("proof_check", `returned proof v${version} to the designer`, true);
      if (st.to === "changes_requested") {
        log("proof_decision", `requested changes on proof v${version}`);
        version++;
        attempt = 0;
      }
      if (st.to === "approved") log("proof_decision", `approved proof v${version}`);
      if (st.to === "delivered") {
        file(`${j.number.toLowerCase()}-final.pdf`, "deliverable", h.designer, j.number, hours, 18_000_000);
        log("file_delivered", "delivered the final files");
      }
      if (st.to === "closed") log("status_changed", "closed the job");
    }
  });
  activity.sort((a, b) => b.at.localeCompare(a.at));
  const audit: DbAudit[] = [
    { id: id("aud"), at: at(-0.4), byId: "usr_neha", text: "changed the default turnaround from 5 business days to 3 business days", settings: true },
    { id: id("aud"), at: at(-24), byId: "usr_neha", text: "invited Dev Rao to the team as designer" },
    { id: id("aud"), orgId: "org_meridian", at: at(-24 * 13), byId: "usr_vikram", text: "changed the standard turnaround from 2 business days to Next business day" },
  ];

  const closed = new Set(jobs.filter((j) => j.status === "closed").map((j) => j.id));
  const settings: StudioSettings = { engagementModel: "project", standardTurnaround: "3 business days", maxUploadMb: 2048, askAfterMonths: 12 };
  return { settings, users, orgs, jobs, files: files.filter((f) => keptAtClose(f) || !closed.has(f.jobId!)), proofs, comments, messages, activity, notifications, uploads: [], stages, dueChanges, audit, seq: 146 };
}

export function loadDb(): Db {
  const raw = localStorage.getItem(KEY);
  if (raw) return JSON.parse(raw) as Db;
  const db = seed();
  saveDb(db);
  return db;
}
export const saveDb = (db: Db) => localStorage.setItem(KEY, JSON.stringify(db));
export const resetDb = () => saveDb(seed());
