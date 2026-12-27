import { Link } from "@tanstack/react-router";
import type { AttentionReason, JobStatus, ManagerOverview as Data } from "@viora/contracts";
import { useState } from "react";
import type { JobsFilter } from "../api.ts";
import { Avatar, Panel } from "../components/ui/Panel.tsx";
import { Empty } from "../components/ui/States.tsx";
import { STATUS_LABEL } from "../components/ui/StatusBadge.tsx";
import { HOLD, WorkBars, WorkLink } from "../components/WorkBars.tsx";
import { dayDiff, fmtDate, fmtDue, fmtHours, fmtRelative, plural } from "../lib/format.ts";

type Attention = Data["attention"][number];
const more = "text-small font-semibold text-blue-hover hover:underline";

/** S1: what needs a manager now. Every number opens the jobs behind it. */
export function ManagerOverview({ data: d, tz }: { data: Data; tz: string }) {
  const { counts: n } = d;
  const now = Date.parse(d.at);
  const next = d.schedule.find((s) => s.waitingOn !== "hold" && Date.parse(s.job.dueAt) >= now);
  return (
    <>
      <h1 className="text-2xl leading-tight font-semibold tracking-tight text-navy">
        {n.attention ? <JobsLink f={{ view: "attention" }}>{plural(n.attention, "job needs", "jobs need")} a decision.</JobsLink> : "Nothing needs a decision."}{" "}
        {n.onTrack > 0 && (
          <JobsLink f={{ view: "on_track" }}>
            {n.onTrack} {n.onTrack === 1 ? "is" : "are"} on track.
          </JobsLink>
        )}
      </h1>
      <p className="mt-1 mb-6 text-small text-muted">
        <JobsLink f={{ view: "open" }}>{plural(n.open, "open job")}</JobsLink>
        {n.onHold > 0 && (
          <>
            , <JobsLink f={{ status: ["on_hold"] }}>{n.onHold} on hold</JobsLink>
          </>
        )}
        {next && ` · Next deadline: ${fmtDue(next.job.dueAt, tz)}`}
      </p>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
        <NeedsDecision items={d.attention} now={now} tz={tz} />
        <Workload rows={d.workload} />
        <Stages stages={d.stages} />
        <Schedule items={d.schedule} now={now} tz={tz} />
        <Clients clients={d.clients} />
        <Performance p={d.performance} />
      </div>
    </>
  );
}

function JobsLink({ f, children, className = "" }: { f: JobsFilter; children: React.ReactNode; className?: string }) {
  return (
    <Link to="/jobs" search={f} className={`hover:underline hover:underline-offset-4 ${className}`}>
      {children}
    </Link>
  );
}

function Key({ items }: { items: [color: string, label: string][] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map(([color, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className={`size-2.5 rounded-[3px] ${color}`} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- needs a decision
const FIRST = 5;

function reasonTag(r: AttentionReason, dueAt: string, now: number, tz: string) {
  switch (r) {
    case "overdue": return `${fmtHours((now - Date.parse(dueAt)) / 3_600_000)} overdue`;
    case "no_designer": return "No designer";
    case "no_proofreader": return "No proofreader";
    case "due_soon": return dayDiff(dueAt, tz, now) > 0 ? "Due tomorrow" : "Due today";
    case "slow": return "Slow";
  }
}

/** What is going on with the job, in one line. */
function detail(a: Attention, tz: string) {
  const { job, proof } = a;
  const designer = job.assignee?.name.split(" ")[0] ?? "no one";
  const waited = fmtHours(a.waitedHours);
  const comments = proof?.openComments ? `, ${plural(proof.openComments, "comment")} open with ${designer}` : "";
  const slow = a.reasons.includes("slow") && a.usualHours !== undefined ? `, usually ${fmtHours(a.usualHours)}` : "";
  switch (job.status) {
    case "submitted": return `${job.priority === "urgent" ? "Urgent, due" : "Due"} ${fmtDue(job.dueAt, tz)}. Waiting to be assigned for ${waited}${slow}`;
    case "in_design": return proof?.returned ? `Returned by the internal check${comments}` : `In design for ${waited}${slow}`;
    case "internal_check": return `Proof v${proof?.version} waiting for ${a.proofreader?.name ?? "a proofreader"} for ${waited}${slow}`;
    case "proof_ready": return `Client has had proof v${proof?.version} for ${waited}${slow}`;
    case "changes_requested": return `Client changes not started${comments || ` for ${waited}`}${slow}`;
    case "approved": return `Approved ${waited} ago${slow}. Final files not sent yet`;
    default: return `In ${STATUS_LABEL[job.status].toLowerCase()} for ${waited}${slow}`;
  }
}

/** The likely next step. Each opens the job where that step is taken; nothing changes from here. */
function step(a: Attention): { label: string; tab: string; hash?: string } {
  const { status } = a.job;
  if (status === "printing") return { label: "Mark delivered", tab: "brief" };
  if (status === "submitted") return { label: "Assign job", tab: "brief" };
  if (a.reasons.includes("no_proofreader")) return { label: "Choose proofreader", tab: "brief" };
  if (a.reasons.includes("no_designer")) return { label: "Choose designer", tab: "brief" };
  if (status === "proof_ready") return { label: "Message client", tab: "messages" };
  if (status === "approved") return { label: "Send final files", tab: "brief" };
  if (a.reasons.includes("overdue")) return { label: "Change due date", tab: "brief", hash: "due-date" };
  return { label: "Open job", tab: a.proof ? "proof" : "brief" };
}

function NeedsDecision({ items, now, tz }: { items: Attention[]; now: number; tz: string }) {
  const [all, setAll] = useState(false);
  return (
    <Panel title="Needs a decision" action={items.length > 0 && <span className="text-xs text-muted">Most urgent first</span>} flush className="lg:col-span-2">
      {items.length ? (
        <ul className="divide-y divide-rule">
          {(all ? items : items.slice(0, FIRST)).map((a) => {
            const s = step(a);
            const [first] = a.reasons;
            return (
              <li key={a.job.id} className="grid items-center gap-x-4 gap-y-2 px-5 py-3 text-small sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
                <span className={`justify-self-start rounded-sm px-2 py-0.5 text-xs font-semibold ${first === "overdue" ? "bg-danger-50 text-danger" : "bg-warning-50 text-warning"}`}>{reasonTag(first!, a.job.dueAt, now, tz)}</span>
                <div>
                  <p>
                    <Link to="/jobs/$jobId" params={{ jobId: a.job.id }} className="font-semibold text-navy hover:underline">
                      {a.job.title}
                    </Link>{" "}
                    <span className="text-xs whitespace-nowrap text-muted">{a.job.number}</span>
                  </p>
                  <p className="text-muted">
                    {a.job.organisation.name} · {detail(a, tz)}
                  </p>
                </div>
                <Link to="/jobs/$jobId" params={{ jobId: a.job.id }} search={{ tab: s.tab }} {...(s.hash ? { hash: s.hash } : {})} className="inline-flex h-9 items-center justify-self-start rounded-md border border-input-border px-4 font-semibold whitespace-nowrap text-navy hover:border-navy">
                  {s.label}
                  <span className="sr-only">: {a.job.title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty title="You're all caught up">Jobs appear here when they're overdue, unassigned, slow or due within a day.</Empty>
      )}
      {items.length > FIRST && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={`w-full border-t border-rule px-5 py-3 text-left ${more}`}>
          {all ? "Show fewer" : `Show ${items.length - FIRST} more`}
        </button>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- workload
function Workload({ rows }: { rows: Data["workload"] }) {
  return (
    <Panel title="Team workload" action={<Link to="/team" className={more}>Team</Link>} flush>
      <ul className="divide-y divide-rule">
        {rows.map((r) => (
          <li key={r.person?.id ?? "none"} className="px-5 py-3 text-small">
            <p className="flex items-center gap-2.5">
              {r.person ? <Avatar name={r.person.name} size="sm" /> : <span className="grid size-7 place-items-center rounded-full border-[1.5px] border-dashed border-warning text-xs font-bold text-warning" aria-hidden="true">?</span>}
              <span className="font-semibold text-navy">{r.person?.name ?? "No designer"}</span>
              <span className="ml-auto text-muted">
                <WorkLink person={r.person} load={r} />
              </span>
            </p>
            <WorkBars load={r} className="mt-2 ml-9.5" />
          </li>
        ))}
      </ul>
      <div className="border-t border-rule px-5 py-3">
        <Key items={[["bg-danger", "Overdue"], ["bg-gold", "Due in 48 hours"], ["bg-blue", "Later"], [HOLD, "On hold"]]} />
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- stages
const STAGE_NAME: Partial<Record<JobStatus, string>> = { proof_ready: "Client review", changes_requested: "Changes" };

function Stages({ stages }: { stages: Data["stages"] }) {
  const short = (h: number) => (h < 1 ? "< 1 h" : h < 72 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`);
  return (
    <Panel title={<>Jobs by stage <span className="ml-2 text-xs font-normal text-muted">Longest wait now, and the usual time</span></>} action={<Key items={[["bg-blue", "Waiting on us"], ["bg-gold", "Waiting on the client"]]} />} flush className="lg:col-span-3">
      <ul className="-mr-px -mb-px grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8">
        {stages.map((s) => (
          <li key={s.status} className="border-r border-b border-rule text-small">
            <span className="flex h-[3px]" aria-hidden="true">
              {s.status === "on_hold" || !s.jobs ? <span className={`flex-1 ${s.jobs ? HOLD : "bg-rule"}`} /> : <><span className="bg-blue" style={{ flexGrow: s.jobs - s.withClient }} /><span className="bg-gold" style={{ flexGrow: s.withClient }} /></>}
            </span>
            <div className="px-3.5 py-3">
              <p className="font-semibold whitespace-nowrap text-navy" id={`st-${s.status}`}>{STAGE_NAME[s.status] ?? STATUS_LABEL[s.status]}</p>
              <p className="text-2xl leading-tight font-bold text-navy">
                {s.jobs ? <JobsLink f={{ status: [s.status] }}>{s.jobs}<span className="sr-only"> in {STAGE_NAME[s.status] ?? STATUS_LABEL[s.status]}</span></JobsLink> : 0}
              </p>
              {s.longestHours !== undefined && <p className={`text-xs ${s.slow ? "font-semibold text-danger" : "text-muted"}`}>{short(s.longestHours)}{s.slow && ", slow"}</p>}
              {s.usualHours !== undefined && <p className="text-xs text-muted">usually {short(s.usualHours)}</p>}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------- next 14 days
const DAYS = 14;
const WAIT = {
  studio: { chip: "border-blue bg-blue-50 text-[#1f4f8a]", label: "waiting on us" },
  client: { chip: "border-gold bg-warning-50 text-[#7a4700]", label: "waiting on the client" },
  hold: { chip: "border-[#9aa7b4] bg-[#eceff2] text-[#4b5866]", label: "on hold" },
};

function Schedule({ items, now, tz }: { items: Data["schedule"]; now: number; tz: string }) {
  const late = items.filter((s) => s.waitingOn !== "hold" && Date.parse(s.job.dueAt) < now);
  const rest = items.filter((s) => !late.includes(s));
  const on = (day: number) => rest.filter((s) => Math.max(0, dayDiff(s.job.dueAt, tz, now)) === day); // a held job past its date shows today
  const beyond = rest.filter((s) => dayDiff(s.job.dueAt, tz, now) >= DAYS).length;
  const days = Array.from({ length: DAYS }, (_, i) => {
    const t = new Date(now + i * 86_400_000);
    const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...o, timeZone: tz }).format(t);
    const n = part({ day: "numeric" });
    return { key: String(i), top: i ? part({ weekday: "short" }) : "Today", bottom: n === "1" ? part({ month: "short", day: "numeric" }) : n, jobs: on(i), tone: /^S/.test(part({ weekday: "short" })) ? "bg-offwhite/70" : "", head: i ? "text-navy" : "text-blue-hover" };
  });
  const cols = [{ key: "late", top: "Overdue", bottom: String(late.length), jobs: late, tone: "bg-danger-50/50", head: late.length ? "text-danger" : "text-navy" }, ...days];
  return (
    <Panel title={<>Next 14 days <span className="ml-2 text-xs font-normal text-muted">By due date</span></>} action={<Key items={[["bg-blue", "Waiting on us"], ["bg-gold", "Waiting on the client"], ["bg-[#9aa7b4]", "On hold"]]} />} flush className="lg:col-span-3">
      {/* Narrow screens list only the days with work. */}
      <ol className="grid xl:min-h-44 xl:grid-cols-[repeat(15,minmax(0,1fr))]">
        {cols.map((c) => (
          <li key={c.key} className={`border-rule px-4 py-2.5 max-xl:flex max-xl:gap-3 max-xl:border-t xl:border-l xl:px-1 xl:first:border-l-0 ${c.jobs.length ? "" : "max-xl:hidden"} ${c.tone}`}>
            <h3 className="shrink-0 text-xs text-muted max-xl:w-14 xl:mb-2 xl:text-center">
              {c.top}
              <b className={`block text-small font-semibold ${c.head}`}>{c.key === "late" && late.length ? <JobsLink f={{ view: "overdue" }}>{c.bottom}<span className="sr-only"> overdue jobs</span></JobsLink> : c.bottom}</b>
            </h3>
            <ul className="flex min-w-0 flex-wrap gap-1 xl:grid xl:grid-cols-1">
              {c.jobs.map((s) => (
                <li key={s.job.id} className="min-w-0 max-xl:max-w-full">
                  <Link to="/jobs/$jobId" params={{ jobId: s.job.id }} title={`${s.job.title}, ${s.job.organisation.name}, due ${fmtDate(s.job.dueAt, tz)}`} className={`block rounded-[5px] border-l-[3px] px-1.5 py-1 xl:pr-0.5 xl:pl-1 text-[0.6875rem] leading-snug hover:underline ${WAIT[s.waitingOn].chip}`}>
                    <b className="block font-semibold">{s.job.number.replace("JOB-", "")}</b>
                    <span className="line-clamp-3 break-words">{s.job.title}</span>
                    <span className="sr-only">, {WAIT[s.waitingOn].label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {beyond > 0 && <p className="border-t border-rule px-5 py-2.5 text-xs text-muted">{plural(beyond, "more job")} due after that.</p>}
    </Panel>
  );
}

// ---------------------------------------------------------------- clients and figures
function Clients({ clients }: { clients: Data["clients"] }) {
  return (
    <Panel title="Clients to watch" action={<Link to="/clients" className={more}>All clients</Link>} flush className="lg:col-span-2">
      {clients.length ? (
        <ul className="divide-y divide-rule">
          {clients.map((c) => (
            <li key={c.organisation.id} className="grid items-center gap-x-4 gap-y-1 px-5 py-3 text-small sm:grid-cols-[11rem_minmax(0,1fr)]">
              <Link to="/clients/$clientId" params={{ clientId: c.organisation.id }} className="font-semibold text-navy hover:underline">
                {c.organisation.name}
              </Link>
              <div className="grid gap-1.5">
                {c.overdue > 0 && (
                  <p className="flex flex-wrap items-center justify-between gap-2 text-muted">
                    <JobsLink f={{ view: "overdue", org: c.organisation.id }}>
                      {c.overdue} of {plural(c.open, "open job")} {c.overdue === 1 ? "is" : "are"} past the due date
                    </JobsLink>
                    <span className="rounded-sm bg-danger-50 px-2 py-0.5 text-xs font-semibold text-danger">{c.overdue} overdue</span>
                  </p>
                )}
                {c.fewer && (
                  <p className="flex flex-wrap items-center justify-between gap-2 text-muted">
                    <JobsLink f={{ view: "requested_60d", org: c.organisation.id }}>
                      {plural(c.requests, "request")} in the last 30 days, {c.requestsBefore} in the 30 before. Last one {fmtRelative(c.lastRequestAt)}
                    </JobsLink>
                    <span className="rounded-sm bg-warning-50 px-2 py-0.5 text-xs font-semibold text-warning">Fewer requests</span>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No clients to watch">Clients appear here when they have overdue work or send far fewer requests.</Empty>
      )}
    </Panel>
  );
}

function Performance({ p: { current: c, previous: b } }: { p: Data["performance"] }) {
  if (!c) return <Panel title="Last 12 weeks"><p className="text-small text-muted">Nothing delivered yet.</p></Panel>;
  const shown = (n: number) => Number(n.toFixed(1)); // compare the figures people see, as Reports does
  // `better`: +1 when a rise is good, -1 when a fall is, 0 when it's neither.
  const figures: { label: string; value: string; diff?: number; unit?: string; digits?: number; better: number }[] = [
    { label: "Delivered", value: String(c.delivered), diff: b ? c.delivered - b.delivered : undefined, better: 0 },
    { label: "On time", value: `${Math.round(c.onTimeRate * 100)}%`, diff: b ? Math.round(c.onTimeRate * 100) - Math.round(b.onTimeRate * 100) : undefined, unit: " pts", better: 1 },
    { label: "Turnaround", value: `${c.turnaroundDays.toFixed(1)} days`, diff: b ? shown(c.turnaroundDays) - shown(b.turnaroundDays) : undefined, digits: 1, better: -1 },
    { label: "Client rounds", value: c.revisionRounds.toFixed(1), diff: b ? shown(c.revisionRounds) - shown(b.revisionRounds) : undefined, digits: 1, better: -1 },
  ];
  return (
    <Panel title={<>Last 12 weeks {b && <span className="ml-2 text-xs font-normal text-muted">vs the 12 before</span>}</>} action={<Link to="/reports" className={more}>Reports</Link>} flush>
      <dl className="-mr-px -mb-px grid grid-cols-2">
        {figures.map((f) => {
          const change = f.diff === undefined ? 0 : Number(f.diff.toFixed(f.digits ?? 0));
          const tone = !change || !f.better ? "text-muted" : change * f.better > 0 ? "text-success" : "text-danger";
          return (
            <div key={f.label} className="flex flex-col-reverse border-r border-b border-rule px-5 py-3.5">
              <dt className="text-small text-muted">
                {f.label} {f.diff !== undefined && <span className={`text-xs font-semibold whitespace-nowrap ${tone}`}>{change ? `${change > 0 ? "+" : "−"}${Math.abs(change).toFixed(f.digits ?? 0)}${f.unit ?? ""}` : "no change"}</span>}
              </dt>
              <dd className="text-xl font-bold tracking-tight text-navy">
                <JobsLink f={{ view: "delivered_12w" }}>{f.value}</JobsLink>
              </dd>
            </div>
          );
        })}
      </dl>
    </Panel>
  );
}
