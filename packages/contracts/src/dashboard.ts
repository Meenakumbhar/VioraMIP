import { z } from "zod";
import { EngagementModel, JobStatus, OrganisationType, Role, ServiceCategory } from "./enums.ts";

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
  revisions: z.object({ used: z.number().int(), allowed: z.number().int() }),
  assignee: UserSummary.optional(),
  scope: z.object({ summary: z.string(), quoteRef: z.string().optional(), acceptedAt: z.iso.datetime().optional() }).optional(),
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

export const JobPatch = z.object({
  status: JobStatus.optional(),
  serviceCategory: ServiceCategory.optional(),
  assigneeId: z.string().optional(),
  dueAt: z.iso.datetime().optional(),
  scope: z.object({ summary: z.string().trim().min(10), quoteRef: z.string().optional() }).optional(),
  revisionsAllowed: z.number().int().min(0).max(20).optional(),
});
export type JobPatch = z.infer<typeof JobPatch>;

export const ActivityType = z.enum(["created", "status_changed", "proof_uploaded", "proof_decision", "comment_added", "message_posted", "file_delivered", "assigned", "scope_set", "scope_accepted"]);
export const ActivityEvent = z.object({
  id: z.string(),
  at: z.iso.datetime(),
  actor: UserSummary,
  type: ActivityType,
  jobId: z.string(),
  jobNumber: z.string(),
  text: z.string(),
});
export type ActivityEvent = z.infer<typeof ActivityEvent>;

export const ProofPage = z.object({ number: z.number().int(), previewUrl: z.string(), width: z.number(), height: z.number() });
export const Proof = z.object({
  id: z.string(),
  jobId: z.string(),
  version: z.number().int(),
  file: FileRef,
  pageCount: z.number().int(),
  pages: z.array(ProofPage),
  note: z.string().optional(),
  decision: z.object({ value: z.enum(["approved", "changes_requested"]), by: UserSummary, at: z.iso.datetime(), note: z.string().optional() }).optional(),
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
  createdAt: z.iso.datetime(),
});
export type ProofComment = z.infer<typeof ProofComment>;

export const Message = z.object({ id: z.string(), jobId: z.string(), author: UserSummary, body: z.string(), attachments: z.array(FileRef), createdAt: z.iso.datetime() });
export type Message = z.infer<typeof Message>;

export const Notification = z.object({ id: z.string(), type: ActivityType, jobId: z.string(), title: z.string(), at: z.iso.datetime(), readAt: z.iso.datetime().optional() });
export type Notification = z.infer<typeof Notification>;

export const Agreement = z.object({
  engagementModel: EngagementModel,
  revisionsAllowedDefault: z.number().int().min(0).max(20),
  standardTurnaround: z.string().max(100).optional(),
  whiteLabelNotes: z.string().max(2000).optional(),
  fileSpecs: z.string().max(2000).optional(),
});
export type Agreement = z.infer<typeof Agreement>;

export const Organisation = z.object({
  id: z.string(),
  name: z.string(),
  type: OrganisationType,
  /** Captured when the client is set up; every new request uses it. */
  mainService: ServiceCategory,
  country: z.string(),
  contacts: z.array(UserSummary.extend({ email: z.email() })),
  agreement: Agreement,
  activeJobs: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type Organisation = z.infer<typeof Organisation>;

export const TeamMember = UserSummary.extend({ email: z.email(), active: z.boolean() });
export type TeamMember = z.infer<typeof TeamMember>;

export const ApiError = z.object({ error: z.object({ code: z.string(), message: z.string(), fields: z.record(z.string(), z.string()).optional() }) });
export type ApiError = z.infer<typeof ApiError>;

export const Page = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), nextCursor: z.string().nullable() });
