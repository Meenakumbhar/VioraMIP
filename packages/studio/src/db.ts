/** Everything the rules work on, as plain lists. The API fills these from Postgres, the demo from the browser's storage. */
import type { ActivityEvent, Agreement, FileRef, Job, JobStatus, Message, Notification, OrganisationType, Proof, ProofCheck, ProofComment, ServiceCategory, StudioSettings, TeamMember } from "@viora/contracts";
import { fmtDate } from "./format.ts";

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
export type DbProof = Omit<Proof, "pages" | "file" | "attempt" | "check"> & { fileId: string; attempt: number; check: ProofCheck; /** Width and height of each page picture in storage. */ pictures?: [number, number][] };
export type DbMessage = Omit<Message, "attachments"> & { attachmentIds: string[] };
export type DbNotification = Notification & { userId: string };
export interface DbUpload {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  purpose: FileRef["kind"];
  /** Only this person can use the upload. */
  byId: string;
  jobId?: string;
  at: string;
  /** Set until the whole file has reached storage. The demo sends nothing, so it never sets this. */
  waiting?: true;
  /** How many page pictures were promised, and their sizes once they are there. */
  pages?: number;
  pictures?: [number, number][];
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
  /** Who is asking. Set for one request, never saved. */
  viewer?: string | undefined;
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

/** Until an owner changes them. */
export const DEFAULT_SETTINGS: StudioSettings = { engagementModel: "project", standardTurnaround: "3 business days", maxUploadMb: 2048, askAfterMonths: 12 };

export const id = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;
export const summary = (u: DbUser) => ({ id: u.id, name: u.name, role: u.role });
