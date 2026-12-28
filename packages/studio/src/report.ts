/** Work reports (docs/blueprint/09 §4). Everything is worked out from saved history, and the job lists behind the numbers use the same rows. */
import { reportBarWeeks, ReportStage, type Report, type ReportFigures, type ReportFilter, type ReportSet } from "@viora/contracts";
import { usual } from "./attention.ts";
import type { Db, DbJob } from "./db.ts";
import { deliveriesFrom, deliveryPerformance, type Delivery } from "./performance.ts";

const HOUR = 3_600_000;
const WEEK = 7 * 24 * HOUR;
const CLIENT_STAGES: ReportStage[] = ["proof_ready"];

interface Row extends Delivery {
  job: DbJob;
  /** The first due date, if it was moved. */
  originalDueAt: string;
  /** Finished internal checks. */
  checks: { byId: string; returned: boolean; ms: number }[];
  /** Total time in each stage up to delivery. Time on hold isn't in any of them. */
  stays: Partial<Record<ReportStage, number>>;
}

function group<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return m;
}

function rows(db: Pick<Db, "jobs" | "stages" | "dueChanges" | "proofs">): Row[] {
  const jobs = new Map(db.jobs.map((j) => [j.id, j]));
  const history = group(db.stages, (s) => s.jobId);
  const moves = group(db.dueChanges, (c) => c.jobId);
  const proofs = group(db.proofs, (p) => p.jobId);
  return deliveriesFrom(db.jobs, db.stages).map((d) => {
    const job = jobs.get(d.jobId!)!;
    const stays: Row["stays"] = {};
    const own = history.get(job.id)!;
    for (const [i, s] of own.entries()) {
      if (s.to === "delivered") break;
      const [start, end] = [Date.parse(s.at), Date.parse(own[i + 1]!.at)];
      const stage = ReportStage.safeParse(s.to);
      if (!stage.success) continue; // on hold
      stays[stage.data] = (stays[stage.data] ?? 0) + end - start;
    }
    return {
      ...d,
      job,
      originalDueAt: moves.get(job.id)?.reduce((a, b) => (a.at < b.at ? a : b)).from ?? job.dueAt,
      checks: (proofs.get(job.id) ?? []).flatMap((p) => ((p.check.status === "passed" || p.check.status === "returned") && p.check.by && p.check.at ? [{ byId: p.check.by.id, returned: p.check.status === "returned", ms: Date.parse(p.check.at) - Date.parse(p.createdAt) }] : [])),
      stays,
    };
  });
}

/** Rows for the filters, whatever the date. Asking about a proofreader keeps only the checks they did. */
const matching = (all: Row[], f: ReportFilter) =>
  all
    .filter((r) => (!f.org || r.job.organisation.id === f.org) && (!f.service || r.job.service.category === f.service) && (!f.assignee || r.job.assignee?.id === f.assignee))
    .map((r) => (f.checker ? { ...r, checks: r.checks.filter((c) => c.byId === f.checker) } : r))
    .filter((r) => !f.checker || r.checks.length);

const weeksAgo = (r: Row, now: number) => Math.floor((now - Date.parse(r.deliveredAt)) / WEEK);
const between = (list: Row[], now: number, from: number, to: number) => list.filter((r) => weeksAgo(r, now) >= from && weeksAgo(r, now) < to);

const IS: Record<ReportSet, (r: Row) => boolean> = {
  delivered: () => true,
  on_time: (r) => Date.parse(r.deliveredAt) <= Date.parse(r.dueAt),
  on_time_original: (r) => Date.parse(r.deliveredAt) <= Date.parse(r.originalDueAt),
  late: (r) => !IS.on_time(r),
  first_time: (r) => r.revisions === 0,
  checked: (r) => r.checks.length > 0,
  returned: (r) => r.checks.some((c) => c.returned),
};

function figures(list: Row[]): ReportFigures {
  const mean = (f: (r: Row) => number) => list.reduce((n, r) => n + f(r), 0) / list.length;
  const count = (s: ReportSet) => list.filter(IS[s]).length;
  const checks = list.flatMap((r) => r.checks);
  return {
    delivered: list.length,
    onTime: count("on_time"),
    onTimeOriginal: count("on_time_original"),
    turnaroundDays: mean((r) => (Date.parse(r.deliveredAt) - Date.parse(r.startedAt)) / (24 * HOUR)),
    firstTime: count("first_time"),
    revisionRounds: mean((r) => r.revisions),
    checked: checks.length,
    returned: checks.filter((c) => c.returned).length,
  };
}

const bars = (weeks: Report["weeks"], size: number): Report["weeks"] =>
  weeks.flatMap((w, i) => (i % size ? [] : [{ start: w.start, onTime: weeks.slice(i, i + size).reduce((n, x) => n + x.onTime, 0), late: weeks.slice(i, i + size).reduce((n, x) => n + x.late, 0) }]));

export function buildReport(db: Db, f: ReportFilter, now = Date.now()): Report {
  const all = matching(rows(db), f);
  const list = between(all, now, 0, f.weeks);
  const before = between(all, now, f.weeks, 2 * f.weeks);
  const by = (key: (r: Row) => string | undefined) => [...group(list.filter((r) => key(r)), (r) => key(r)!).values()].map((g) => ({ job: g[0]!.job, figures: figures(g) }));
  const mostFirst = (a: { figures: ReportFigures }, b: { figures: ReportFigures }) => b.figures.delivered - a.figures.delivered;
  const person = (id: string) => {
    const u = db.users.find((x) => x.id === id)!;
    return { id: u.id, name: u.name, role: u.role };
  };
  const byName = (a: { person: { name: string } }, b: { person: { name: string } }) => a.person.name.localeCompare(b.person.name);
  return {
    from: new Date(now - f.weeks * WEEK).toISOString(),
    to: new Date(now).toISOString(),
    current: list.length ? figures(list) : null,
    previous: before.length ? figures(before) : null,
    weeks: bars(deliveryPerformance(all, now, f.weeks).weeks, reportBarWeeks(f.weeks)),
    late: list.filter(IS.late).map((r) => r.job),
    stages: list.length ? ReportStage.options.map((stage) => ({ stage, hours: list.reduce((n, r) => n + (r.stays[stage] ?? 0), 0) / list.length / HOUR, waitingOn: CLIENT_STAGES.includes(stage) ? "client" : "studio" })) : [],
    clients: by((r) => r.job.organisation.id).sort(mostFirst).map((g) => ({ organisation: g.job.organisation, figures: g.figures })),
    services: by((r) => r.job.service.category).sort(mostFirst).map((g) => ({ service: g.job.service.category, figures: g.figures })),
    designers: by((r) => r.job.assignee?.id).map((g) => ({ person: person(g.job.assignee!.id), figures: g.figures })).sort(byName),
    proofreaders: [...group(list.flatMap((r) => r.checks), (c) => c.byId)]
      .map(([id, checks]) => {
        const ms = usual(checks.map((c) => c.ms));
        return { person: person(id), checked: checks.length, returned: checks.filter((c) => c.returned).length, ...(ms === undefined ? {} : { usualHours: ms / HOUR }) };
      })
      .sort(byName),
  };
}

/** The jobs behind a number. `week` narrows it to one bar of the delivery chart, by how many weeks ago it ended: 0 is the latest. */
export function reportJobs(db: Db, set: ReportSet, f: ReportFilter, week?: number, now = Date.now()): Set<string> {
  const list = matching(rows(db), f);
  const span = week === undefined ? between(list, now, 0, f.weeks) : between(list, now, week, week + reportBarWeeks(f.weeks));
  return new Set(span.filter(IS[set]).map((r) => r.job.id));
}
