import { z } from "zod";
import { EngagementModel, JobStatus, OrganisationType, Role, SERVICE_LABEL, ServiceCategory } from "./enums.ts";

/** Client downloads unlock only at these stages (decided 2026-12-19). */
export const DOWNLOADABLE_STATUSES = ["printing", "delivered", "closed"] as const satisfies readonly JobStatus[];
export const canClientDownload = (status: JobStatus) => (DOWNLOADABLE_STATUSES as readonly string[]).includes(status);

/** Dashboard API shapes. Spec: docs/blueprint/07-api-contracts-draft.md §2, §4. Mock API and future backend both implement these. */

export const UserSummary = z.object({ id: z.string(), name: z.string(), role: Role });
export type UserSummary = z.infer<typeof UserSummary>;

export const OrgRef = z.object({ id: z.string(), name: z.string() });

export const Me = UserSummary.extend({
  email: z.email(),
  organisation: OrgRef.optional(),
  timeZone: z.string(),
  notificationPrefs: z.object({ email: z.boolean() }),
  /** The owner's setting, so upload boxes can say it. The API enforces it. */
  maxUploadMb: z.number().int(),
  /** False until file storage is connected: the screens then say so instead of offering an upload. */
  uploads: z.boolean(),
});
export type Me = z.infer<typeof Me>;

export const FileKind = z.enum(["brief_asset", "proof", "deliverable", "attachment"]);
export type FileKind = z.infer<typeof FileKind>;

export const FileRef = z.object({
  id: z.string(),
  name: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  mimeType: z.string(),
  kind: FileKind,
  uploadedBy: UserSummary,
  uploadedAt: z.iso.datetime(),
});
export type FileRef = z.infer<typeof FileRef>;

export const Job = z.object({
  id: z.string(),
  number: z.string(),
  title: z.string(),
  status: JobStatus,
  version: z.number().int(),
  organisation: OrgRef,
  service: z.object({ category: ServiceCategory, name: z.string() }),
  brief: z.object({
    description: z.string(),
    format: z.string().optional(),
    quantity: z.string().optional(),
    brandGuidelines: z.string().optional(),
    cloudFolderUrl: z.string().optional(),
  }),
  priority: z.enum(["standard", "urgent"]),
  dueAt: z.iso.datetime(),
  timeZone: z.string(),
  /** How many times the client has asked for changes. There is no limit (decided 2026-12-27). */
  revisions: z.object({ used: z.number().int() }),
  /** The designer. Clients see "Viora studio" in place of any team member. */
  assignee: UserSummary.optional(),
  /** Never sent to clients. */
  proofreader: UserSummary.optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  nextAction: z.object({ actor: z.enum(["client", "staff"]), label: z.string() }).nullable(),
});
export type Job = z.infer<typeof Job>;
/** List rows (GET /jobs, overview, file → job links). */
export const JobSummary = Job.pick({ id: true, number: true, title: true, status: true, dueAt: true, timeZone: true, updatedAt: true, organisation: true, service: true, assignee: true, priority: true });
export type JobSummary = z.infer<typeof JobSummary>;

/** Clients don't choose a service: the job uses their organisation's main service (staff can change it). */
export const NewJobRequest = z.object({
  title: z.string().trim().min(3, "Give the request a title").max(160),
  brief: z.object({
    description: z.string().trim().min(20, "Describe the work (at least 20 characters)").max(5000),
    format: z.string().max(200).optional(),
    quantity: z.string().max(100).optional(),
    brandGuidelines: z.string().max(500).optional(),
    cloudFolderUrl: z.url({ protocol: /^https$/, message: "Use a secure https:// link" }).optional(),
  }),
  priority: z.enum(["standard", "urgent"]),
  dueAt: z.iso.datetime({ message: "Choose a deadline" }),
  timeZone: z.string(),
  uploadIds: z.array(z.string()).optional(),
});
export type NewJobRequest = z.infer<typeof NewJobRequest>;

/** POST /organisations/:id/jobs: work a client sent by phone or email, entered by an owner or admin. With `start` design begins at once; without it the job waits in the Queue. */
export const NewClientJob = NewJobRequest.extend({
  /** The contact who asked for it. Kept in the studio's history. */
  askedById: z.string().min(1, "Choose who asked for it"),
  start: z.object({ serviceCategory: ServiceCategory, assigneeId: z.string().min(1, "Choose a designer"), proofreaderId: z.string().min(1, "Choose a proofreader") }).optional(),
});
export type NewClientJob = z.infer<typeof NewClientJob>;

/** Who could design a job (GET /jobs/:id/designers, or /organisations/:id/designers before there is a job), for the person choosing. */
export const DesignerChoice = z.object({
  /** Designers first, then owners and admins, each by name. */
  items: z.array(z.object({ person: UserSummary, openJobs: z.number().int(), finishedForClient: z.number().int() })),
  /** Whoever finished most of this client's jobs. Absent when there's too little history. */
  suggestedId: z.string().optional(),
});
export type DesignerChoice = z.infer<typeof DesignerChoice>;

/** Starting design (`status: "in_design"` on a new request) needs a designer and a proofreader, already on the job or in the same request. The client isn't asked again. */
export const JobPatch = z.object({
  status: JobStatus.optional(),
  serviceCategory: ServiceCategory.optional(),
  assigneeId: z.string().optional(),
  proofreaderId: z.string().optional(),
  dueAt: z.iso.datetime().optional(),
  /** Required with dueAt: moving a deadline is always explained. */
  dueReason: z.string().trim().min(3).max(500).optional(),
});
export type JobPatch = z.infer<typeof JobPatch>;

export const ActivityType = z.enum(["created", "status_changed", "proof_uploaded", "proof_decision", "comment_added", "message_posted", "file_delivered", "assigned", "due_changed", "comment_resolved", "file_uploaded", "proof_check"]);
export const ActivityEvent = z.object({
  id: z.string(),
  at: z.iso.datetime(),
  actor: UserSummary,
  type: ActivityType,
  jobId: z.string(),
  jobNumber: z.string(),
  text: z.string(),
  /** Detail for the studio only. Never sent to clients. */
  note: z.string().optional(),
  /** The whole event is for the studio only. Never sent to clients. */
  internal: z.boolean().optional(),
});
export type ActivityEvent = z.infer<typeof ActivityEvent>;
/** GET /organisations/:id/history: the client's job events, plus changes to the client itself, which have no job. */
export const HistoryEvent = ActivityEvent.partial({ type: true, jobId: true, jobNumber: true });
export type HistoryEvent = z.infer<typeof HistoryEvent>;

/** `thumbUrl` is a small rendering for lists; load `previewUrl` only for the page being viewed. */
export const ProofPage = z.object({ number: z.number().int(), thumbUrl: z.string(), previewUrl: z.string(), width: z.number(), height: z.number() });
/** The internal check. Clients can't see a proof, its file or its comments until it is passed or skipped. */
export const ProofCheck = z.object({ status: z.enum(["waiting", "returned", "passed", "skipped"]), by: UserSummary.optional(), at: z.iso.datetime().optional(), note: z.string().optional() });
export type ProofCheck = z.infer<typeof ProofCheck>;
export const ProofCheckRequest = z.object({ result: z.enum(["pass", "return", "skip"]), note: z.string().trim().max(2000).optional() });
export type ProofCheckRequest = z.infer<typeof ProofCheckRequest>;

export const Proof = z.object({
  id: z.string(),
  jobId: z.string(),
  /** What the client will know it as. A returned proof and its replacement share a version. */
  version: z.number().int(),
  /** 1 for the first upload of a version, 2 after one return, and so on. Never sent to clients. */
  attempt: z.number().int().optional(),
  /** Never sent to clients. */
  check: ProofCheck.optional(),
  /** Gone, with the pages, once the job is closed: only the final files are kept. */
  file: FileRef.optional(),
  pageCount: z.number().int(),
  /** Empty when the proof was sent without page pictures. */
  pages: z.array(ProofPage),
  note: z.string().optional(),
  decision: z.object({ value: z.enum(["approved", "changes_requested"]), by: UserSummary, at: z.iso.datetime(), note: z.string().optional(), onBehalf: z.boolean().optional() }).optional(),
  createdAt: z.iso.datetime(),
});
export type Proof = z.infer<typeof Proof>;

export const ProofComment = z.object({
  id: z.string(),
  proofId: z.string(),
  author: UserSummary,
  body: z.string().trim().min(1).max(2000),
  page: z.number().int().optional(),
  x: z.number().min(0).max(1).optional(),
  y: z.number().min(0).max(1).optional(),
  resolved: z.boolean(),
  /** Written during the internal check. Never sent to clients. */
  internal: z.boolean().optional(),
  /** Set on replies: the comment being answered (one level only). */
  parentId: z.string().optional(),
  createdAt: z.iso.datetime(),
});
export type ProofComment = z.infer<typeof ProofComment>;

const DeliveryStats = z.object({ delivered: z.number().int(), onTimeRate: z.number(), turnaroundDays: z.number(), revisionRounds: z.number() });
/** Two back-to-back 12-week windows. Stats are null when nothing was delivered in the window. */
export const DeliveryPerformance = z.object({
  weeks: z.array(z.object({ start: z.iso.datetime(), onTime: z.number().int(), late: z.number().int() })),
  current: DeliveryStats.nullable(),
  previous: DeliveryStats.nullable(),
});
export type DeliveryPerformance = z.infer<typeof DeliveryPerformance>;

/** GET /overview for clients. Delivery figures are for the studio only (decided 2026-12-27). */
export const ClientOverview = z.object({
  /** Soonest deadline first. */
  openJobs: z.array(JobSummary),
  /** Proofs waiting for this client's decision. */
  needsYou: z.array(z.object({ job: JobSummary, version: z.number().int(), thumbUrl: z.string(), uploadedBy: UserSummary, uploadedAt: z.iso.datetime() })),
  activity: z.array(ActivityEvent),
});
export type ClientOverview = z.infer<typeof ClientOverview>;

/** A job with the state of its latest proof. */
export const WorkItem = z.object({ job: JobSummary, version: z.number().int(), uploadedAt: z.iso.datetime(), openComments: z.number().int(), proofreader: UserSummary.optional() });
export type WorkItem = z.infer<typeof WorkItem>;
/** GET /overview for designers and proofreaders. Every list holds only jobs the person may see. */
export const StaffOverview = z.object({
  counts: z.object({ dueIn48h: z.number().int(), awaitingClient: z.number().int(), overdue: z.number().int() }),
  /** Waiting for the internal check, soonest deadline first. */
  toCheck: z.array(WorkItem),
  /** Sent back by the internal check and not yet replaced. */
  returned: z.array(WorkItem),
  changesRequested: z.array(WorkItem),
  myQueue: z.array(JobSummary),
  activity: z.array(ActivityEvent),
});
export type StaffOverview = z.infer<typeof StaffOverview>;

/** Named job lists (GET /jobs?view=…): the jobs behind the numbers on the managers' overview. */
export const JobView = z.enum(["open", "attention", "on_track", "overdue", "delivered_12w", "requested_60d"]);
export type JobView = z.infer<typeof JobView>;
/** Why an open job needs a manager, most pressing first (docs/blueprint/09 §4). */
export const AttentionReason = z.enum(["overdue", "no_designer", "no_proofreader", "due_soon", "slow"]);
export type AttentionReason = z.infer<typeof AttentionReason>;

/** Open jobs by due date. For a proofreader: the proofs waiting for their check. */
export const Workload = z.object({ overdue: z.number().int(), soon: z.number().int(), later: z.number().int(), held: z.number().int() });
export type Workload = z.infer<typeof Workload>;

/** GET /overview for owners and admins. Hours are fractions, so the screen decides how to round. */
export const ManagerOverview = z.object({
  /** When these figures were worked out. "Overdue" and "today" are as of this moment. */
  at: z.iso.datetime(),
  counts: z.object({ open: z.number().int(), attention: z.number().int(), onTrack: z.number().int(), onHold: z.number().int() }),
  /** Most urgent first. */
  attention: z.array(
    z.object({
      job: JobSummary,
      reasons: z.array(AttentionReason).min(1),
      waitedHours: z.number(),
      usualHours: z.number().optional(),
      /** The latest proof, if there is one. */
      proof: z.object({ version: z.number().int(), returned: z.boolean(), openComments: z.number().int() }).optional(),
      proofreader: UserSummary.optional(),
    }),
  ),
  /** One row per person by name, then the jobs without a designer (no `person`). Never ranked. */
  workload: z.array(Workload.extend({ person: UserSummary.optional() })),
  stages: z.array(z.object({ status: JobStatus, jobs: z.number().int(), withClient: z.number().int(), longestHours: z.number().optional(), usualHours: z.number().optional(), slow: z.boolean() })),
  /** Every open job, soonest deadline first. */
  schedule: z.array(z.object({ job: JobSummary, waitingOn: z.enum(["studio", "client", "hold"]) })),
  clients: z.array(z.object({ organisation: OrgRef, open: z.number().int(), overdue: z.number().int(), requests: z.number().int(), requestsBefore: z.number().int(), fewer: z.boolean(), lastRequestAt: z.iso.datetime() })),
  performance: DeliveryPerformance.pick({ current: true, previous: true }),
});
export type ManagerOverview = z.infer<typeof ManagerOverview>;

export const REPORT_WEEKS = [4, 12, 26] as const;
/** Weeks in one bar of the delivery chart: half a year of weekly bars is too narrow to read or tap. */
export const reportBarWeeks = (weeks: number) => (weeks > 12 ? 2 : 1);
/** GET /reports?… A designer (`assignee`) or a proofreader (`checker`), not both. */
export const ReportFilter = z.object({
  weeks: z.coerce.number().refine((n) => (REPORT_WEEKS as readonly number[]).includes(n), "Choose 4, 12 or 26 weeks").default(12),
  org: z.string().optional(),
  service: ServiceCategory.optional(),
  assignee: z.string().optional(),
  checker: z.string().optional(),
});
export type ReportFilter = z.infer<typeof ReportFilter>;
/** The delivered jobs behind one number on the report (GET /jobs?report=…, with the report's own filters). */
export const ReportSet = z.enum(["delivered", "on_time", "on_time_original", "late", "first_time", "checked", "returned"]);
export type ReportSet = z.infer<typeof ReportSet>;

/** Meanings: docs/blueprint/09 §4. Counts come with `delivered`, so the screen can show "8 of 9". */
export const ReportFigures = z.object({
  delivered: z.number().int(),
  onTime: z.number().int(),
  /** Against the first due date, where it was moved. */
  onTimeOriginal: z.number().int(),
  turnaroundDays: z.number(),
  firstTime: z.number().int(),
  revisionRounds: z.number(),
  /** Proofs, not jobs. Skipped checks aren't counted. */
  checked: z.number().int(),
  returned: z.number().int(),
});
export type ReportFigures = z.infer<typeof ReportFigures>;
export const ReportStage = z.enum(["submitted", "in_design", "internal_check", "proof_ready", "changes_requested", "approved", "printing"]);
export type ReportStage = z.infer<typeof ReportStage>;

export const Report = z.object({
  from: z.iso.datetime(),
  to: z.iso.datetime(),
  /** Null when nothing was delivered. */
  current: ReportFigures.nullable(),
  /** The same length of time just before. */
  previous: ReportFigures.nullable(),
  /** One entry per bar (see reportBarWeeks), oldest first. */
  weeks: DeliveryPerformance.shape.weeks,
  late: z.array(JobSummary),
  /** Average hours per delivered job, without time on hold. */
  stages: z.array(z.object({ stage: ReportStage, hours: z.number(), waitingOn: z.enum(["studio", "client"]) })),
  /** Most jobs first. */
  clients: z.array(z.object({ organisation: OrgRef, figures: ReportFigures })),
  services: z.array(z.object({ service: ServiceCategory, figures: ReportFigures })),
  /** By name, never ranked. */
  designers: z.array(z.object({ person: UserSummary, figures: ReportFigures })),
  proofreaders: z.array(z.object({ person: UserSummary, checked: z.number().int(), returned: z.number().int(), usualHours: z.number().optional() })),
});
export type Report = z.infer<typeof Report>;

export const Message = z.object({ id: z.string(), jobId: z.string(), author: UserSummary, body: z.string(), attachments: z.array(FileRef), createdAt: z.iso.datetime() });
export type Message = z.infer<typeof Message>;

export const Notification = z.object({ id: z.string(), type: ActivityType, jobId: z.string(), title: z.string(), at: z.iso.datetime(), readAt: z.iso.datetime().optional() });
export type Notification = z.infer<typeof Notification>;

export const Agreement = z.object({
  engagementModel: EngagementModel,
  standardTurnaround: z.string().max(100).optional(),
  whiteLabelNotes: z.string().max(2000).optional(),
  fileSpecs: z.string().max(2000).optional(),
});
export type Agreement = z.infer<typeof Agreement>;

/** Name and email for an invite. An email belongs to one person only. */
export const Invite = z.object({ name: z.string().trim().min(1, "Enter a name").max(100), email: z.string().trim().pipe(z.email("Enter a valid email")) });
export type Invite = z.infer<typeof Invite>;
/** `invitedAt` is there until they first sign in. */
const Access = z.object({ email: z.email(), active: z.boolean(), invitedAt: z.iso.datetime().optional() });
export const Contact = UserSummary.extend(Access.shape);
export type Contact = z.infer<typeof Contact>;

export const Organisation = z.object({
  id: z.string(),
  name: z.string().trim().min(2, "Enter the client's name").max(120),
  type: OrganisationType,
  /** Captured when the client is set up; every new request uses it. */
  mainService: ServiceCategory,
  country: z.string().regex(/^[A-Z]{2}$/, "Choose a country"),
  /** Clients see only colleagues who still have access. */
  contacts: z.array(Contact),
  agreement: Agreement,
  openJobs: z.number().int(),
  /** Contacts of an archived client can't sign in. Everything else is kept. */
  archivedAt: z.iso.datetime().optional(),
  createdAt: z.iso.datetime(),
});
export type Organisation = z.infer<typeof Organisation>;

// ---------------------------------------------------------------- settings and activity log (docs/blueprint/09 S7, S8)
export const UPLOAD_LIMITS_MB = [250, 500, 1024, 2048] as const;
export const ASK_AFTER_MONTHS = [6, 12, 24, 36] as const;
const oneOf = (values: readonly number[]) => z.number().refine((n) => values.includes(n), "Choose one of the options");
/** What a new client's agreement starts with. Changing it never touches a client that already exists. */
export const NewClientDefaults = Agreement.pick({ engagementModel: true }).extend({ standardTurnaround: z.string().trim().min(1, "Enter a turnaround").max(100) });
export type NewClientDefaults = z.infer<typeof NewClientDefaults>;
/** GET /settings, owners only. Admins read just the new-client part, from GET /settings/new-client, to fill in the form. */
export const StudioSettings = NewClientDefaults.extend({
  maxUploadMb: oneOf(UPLOAD_LIMITS_MB),
  /** Months after a job closes until owners are asked whether to keep its files. */
  askAfterMonths: oneOf(ASK_AFTER_MONTHS),
});
export type StudioSettings = z.infer<typeof StudioSettings>;
export const SettingsPatch = StudioSettings.partial();
export type SettingsPatch = z.infer<typeof SettingsPatch>;

export const LogKind = z.enum(["job", "proof", "client", "team", "settings"]);
export type LogKind = z.infer<typeof LogKind>;
/** One change. Read-only: there is deliberately no route that edits or deletes one. */
export const LogEntry = z.object({
  id: z.string(),
  at: z.iso.datetime(),
  actor: UserSummary,
  text: z.string(),
  note: z.string().optional(),
  kind: LogKind,
  job: Job.pick({ id: true, number: true, title: true }).optional(),
  organisation: OrgRef.optional(),
});
export type LogEntry = z.infer<typeof LogEntry>;
/** 0 is everything. */
export const LOG_DAYS = [7, 30, 90, 0] as const;
/** GET /log?… Without `limit`, every match is returned (for the CSV). */
export const LogFilter = z.object({
  days: z.coerce.number().refine((n) => (LOG_DAYS as readonly number[]).includes(n), "Choose 7, 30, 90 or 0 days").default(30),
  q: z.string().trim().max(200).optional(),
  by: z.string().optional(),
  org: z.string().optional(),
  kind: LogKind.optional(),
  limit: z.coerce.number().int().positive().optional(),
});
export type LogFilter = z.infer<typeof LogFilter>;

/** GET /organisations and /organisations/:id, for owners and admins. `delivered` and `onTime` cover the last 12 weeks. */
export const ClientRecord = Organisation.extend({
  overdue: z.number().int(),
  /** Half as many requests as the month before, or fewer (docs/blueprint/09 §4). */
  fewer: z.boolean(),
  lastRequestAt: z.iso.datetime().optional(),
  delivered: z.number().int(),
  onTime: z.number().int(),
});
export type ClientRecord = z.infer<typeof ClientRecord>;

const ClientDetails = Organisation.pick({ name: true, type: true, country: true, mainService: true });
/** POST /organisations. The first contact is invited at the same time. */
export const NewClient = ClientDetails.extend({ agreement: Agreement, contact: Invite });
export type NewClient = z.infer<typeof NewClient>;
/** PATCH /organisations/:id. Archiving is refused while the client has open jobs. An archived client can only be restored. */
export const ClientPatch = ClientDetails.extend({ agreement: Agreement.partial(), archived: z.boolean() }).partial();
export type ClientPatch = z.infer<typeof ClientPatch>;
type ClientDetailsAndTerms = z.infer<typeof ClientDetails> & { agreement: Agreement };
/** How each change reads in the history. Long texts aren't repeated there. */
const CLIENT_FIELDS: Record<string, { name: string; show?: (v: string) => string }> = {
  name: { name: "name", show: String },
  type: { name: "type of business", show: (v) => v.replaceAll("_", " ") },
  country: { name: "country", show: String },
  mainService: { name: "main service", show: (v) => SERVICE_LABEL[v as ServiceCategory] },
  engagementModel: { name: "engagement", show: (v) => v.replaceAll("_", " ") },
  standardTurnaround: { name: "standard turnaround", show: String },
  fileSpecs: { name: "file specifications" },
  whiteLabelNotes: { name: "white-label notes" },
};
/** One sentence for each thing that differs. */
export function clientChanges(before: ClientDetailsAndTerms, after: ClientDetailsAndTerms): string[] {
  const flat = (c: ClientDetailsAndTerms) => ({ ...c, ...c.agreement }) as unknown as Record<string, string | undefined>;
  const [a, b] = [flat(before), flat(after)];
  return Object.entries(CLIENT_FIELDS).flatMap(([k, { name, show }]) => {
    const [old, v] = [a[k] ?? "", b[k] ?? ""];
    if (old === v) return [];
    return [show ? `changed the ${name} from ${old ? show(old) : "nothing"} to ${v ? show(v) : "nothing"}` : `changed the ${name}`];
  });
}
/** PATCH /organisations/:id/contacts/:contactId */
export const ContactPatch = z.object({ active: z.boolean().optional(), resendInvite: z.literal(true).optional() });
export type ContactPatch = z.infer<typeof ContactPatch>;

export const TeamMember = UserSummary.extend(Access.shape);
export type TeamMember = z.infer<typeof TeamMember>;
/** GET /team */
export const TeamRecord = TeamMember.extend({
  load: Workload,
  /** Open jobs they hold in each part: what has to be handed over if they stop. */
  designing: z.number().int(),
  proofreading: z.number().int(),
});
export type TeamRecord = z.infer<typeof TeamRecord>;
export const TeamInvite = Invite.extend({ role: Role.exclude(["client"]) });
export type TeamInvite = z.infer<typeof TeamInvite>;
/** PATCH /team/:id. `designerId` and `proofreaderId` take over the open jobs of someone who is deactivated, or whose new role can't do that part. */
export const TeamPatch = z.object({
  role: Role.exclude(["client"]).optional(),
  active: z.boolean().optional(),
  designerId: z.string().optional(),
  proofreaderId: z.string().optional(),
  resendInvite: z.literal(true).optional(),
});
export type TeamPatch = z.infer<typeof TeamPatch>;

export const ApiError = z.object({ error: z.object({ code: z.string(), message: z.string(), fields: z.record(z.string(), z.string()).optional() }) });
export type ApiError = z.infer<typeof ApiError>;

/**
 * Programs, scripts, shortcuts and disk images: a print job never needs one, and opening one can harm a computer.
 * Goes by the name, which is what decides how a computer opens a file. It can't see inside a ZIP.
 */
const RISKY_FILE = /\.(exe|com|scr|pif|cpl|dll|msi|msix|msixbundle|msp|appx|appxbundle|appinstaller|application|bat|cmd|ps1|psm1|vbs?|vbe|jse?|mjs|cjs|jsx|jsxbin|wsf|wsh|wsc|sct|hta|msc|chm|reg|inf|scf|lnk|url|library-ms|search-ms|settingcontent-ms|jar|jnlp|py|pyw|sh|command|app|dmg|pkg|apk|deb|rpm|appimage|iso|img|vhdx?)[\s.]*$/i;
export const isRiskyFile = (name: string) => RISKY_FILE.test(name);
export const riskyFileMessage = (name: string) => `“${name}” can't be uploaded. Programs, scripts and similar files aren't accepted, to keep everyone's computers safe.`;

/** POST /uploads. The browser then sends the file straight to storage in parts, says so with POST /uploads/:id/stored, and uses the id in the request the file is for. */
/** How many pages a proof can show on screen. */
export const MAX_PROOF_PAGES = 400;
export const NewUpload = z.object({ fileName: z.string().trim().min(1).max(255), mimeType: z.string().max(200).default(""), sizeBytes: z.number().int().positive("This file is empty"), purpose: FileKind, jobId: z.string().optional(), /** For a proof: how many page pictures come with it. */ pages: z.number().int().min(1).max(MAX_PROOF_PAGES).optional() });
/** POST /uploads/:id/stored. `pictures` is the size of each page picture. */
export const StoredUpload = z.object({ multipart: z.string().max(2048), pictures: z.array(z.tuple([z.number().int().min(1).max(10_000), z.number().int().min(1).max(10_000)])).default([]) });
export interface OpenUpload {
  uploadId: string;
  /** Storage's own name for the upload. Sent back when every part has arrived. */
  multipart: string;
  partSize: number;
  /** Where to send each part, in order. */
  urls: string[];
  /** Where to send each page's picture and thumbnail. */
  pictures: { full: string; thumb: string }[];
}

export const Page = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), nextCursor: z.string().nullable() });
