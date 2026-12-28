import type { DeliveryPerformance } from "@viora/contracts";
import type { DbJob, DbStage } from "./db.ts";

const DAY = 86_400_000;
const WEEKS = 12;

export type Delivery = { jobId?: string; startedAt: string; dueAt: string; deliveredAt: string; revisions: number };

/** Finished jobs, read from the stage history. Turnaround runs from the start of design (when the job is assigned) to first delivered, without time on hold. */
export function deliveriesFrom(jobs: DbJob[], stages: DbStage[]): Delivery[] {
  return jobs.flatMap((j) => {
    const own = stages.filter((s) => s.jobId === j.id);
    const end = own.findIndex((s) => s.to === "delivered");
    const start = own.findIndex((s) => s.from === "submitted" && s.to === "in_design");
    if (end < 0 || start < 0) return [];
    const held = own.slice(start, end).reduce((ms, s, i) => (s.to === "on_hold" ? ms + Date.parse(own[start + i + 1]!.at) - Date.parse(s.at) : ms), 0);
    return [{ jobId: j.id, startedAt: new Date(Date.parse(own[start]!.at) + held).toISOString(), dueAt: j.dueAt, deliveredAt: own[end]!.at, revisions: j.revisions.used }];
  });
}

export const deliveredInWindow = (d: Delivery, now = Date.now()) => now - Date.parse(d.deliveredAt) < WEEKS * 7 * DAY;

/** Delivery figures for the last 12 weeks, with the 12 weeks before for comparison. Reports ask for other lengths. */
export function deliveryPerformance(all: Delivery[], now = Date.now(), length = WEEKS): DeliveryPerformance {
  const weeksAgo = (d: { deliveredAt: string }) => Math.floor((now - Date.parse(d.deliveredAt)) / (7 * DAY));
  const late = (d: { deliveredAt: string; dueAt: string }) => Date.parse(d.deliveredAt) > Date.parse(d.dueAt);

  const stats = (from: number) => {
    const set = all.filter((d) => weeksAgo(d) >= from && weeksAgo(d) < from + length);
    if (!set.length) return null;
    const mean = (f: (d: (typeof set)[number]) => number) => set.reduce((n, d) => n + f(d), 0) / set.length;
    return {
      delivered: set.length,
      onTimeRate: mean((d) => (late(d) ? 0 : 1)),
      turnaroundDays: mean((d) => (Date.parse(d.deliveredAt) - Date.parse(d.startedAt)) / DAY),
      revisionRounds: mean((d) => d.revisions),
    };
  };
  return {
    weeks: Array.from({ length }, (_, i) => {
      const ago = length - 1 - i;
      const set = all.filter((d) => weeksAgo(d) === ago);
      const n = set.filter(late).length;
      return { start: new Date(now - (ago + 1) * 7 * DAY).toISOString(), onTime: set.length - n, late: n };
    }),
    current: stats(0),
    previous: stats(length),
  };
}
