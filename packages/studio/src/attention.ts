/** Which open jobs need a manager, and why. The overview and the job lists behind its numbers both read this, so they always agree. */
import type { AttentionReason, JobStatus } from "@viora/contracts";
import type { Db, DbJob, DbStage } from "./db.ts";

const HOUR = 3_600_000;
const DUE_SOON = 24 * HOUR;
/** Too few finished stays to say what is usual. */
const MIN_SAMPLE = 5;
/** The median, once there are enough to call it usual. */
export const usual = (v: number[]) => (v.length >= MIN_SAMPLE ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]! : undefined);

/** The usual (median) time in each stage, from finished stays. Stays cut short by a hold or a cancellation don't count. */
export function usualTimes(stages: DbStage[]): Partial<Record<JobStatus, number>> {
  const last = new Map<string, DbStage>();
  const stays = new Map<JobStatus, number[]>();
  for (const s of stages) {
    const from = last.get(s.jobId);
    if (from && s.to !== "on_hold" && s.to !== "cancelled") stays.set(from.to, [...(stays.get(from.to) ?? []), Date.parse(s.at) - Date.parse(from.at)]);
    last.set(s.jobId, s);
  }
  return Object.fromEntries([...stays].flatMap(([k, v]) => (usual(v) === undefined ? [] : [[k, usual(v)!]])));
}

export interface OpenJob {
  job: DbJob;
  /** Time in the present stage. */
  waited: number;
  usual: number | undefined;
  slow: boolean;
  /** Empty when the job is on track or on hold. */
  reasons: AttentionReason[];
}

/** Every open job, most urgent first: overdue, then urgent requests, then by deadline. */
export function openJobs(db: Pick<Db, "jobs" | "stages">, now = Date.now()): OpenJob[] {
  const usualFor = usualTimes(db.stages);
  const entered = new Map(db.stages.map((s) => [s.jobId, s.at])); // the last one wins
  const overdue = (j: DbJob) => Date.parse(j.dueAt) < now;
  return db.jobs
    .filter((j) => !["delivered", "closed", "cancelled"].includes(j.status))
    .map((job) => {
      const waited = now - Date.parse(entered.get(job.id) ?? job.createdAt);
      const held = job.status === "on_hold";
      const normal = held ? undefined : usualFor[job.status];
      const slow = normal !== undefined && waited > 2 * normal;
      const checks: [AttentionReason, boolean][] = [
        ["overdue", overdue(job)],
        ["no_designer", !job.assignee],
        ["no_proofreader", job.status === "internal_check" && !job.proofreader],
        ["due_soon", !overdue(job) && Date.parse(job.dueAt) - now <= DUE_SOON && !["approved", "printing"].includes(job.status)],
        ["slow", slow],
      ];
      return { job, waited, usual: normal, slow, reasons: held ? [] : checks.filter(([, on]) => on).map(([r]) => r) };
    })
    .sort((a, b) => Number(overdue(b.job)) - Number(overdue(a.job)) || (overdue(a.job) ? 0 : Number(b.job.priority === "urgent") - Number(a.job.priority === "urgent")) || a.job.dueAt.localeCompare(b.job.dueAt));
}
