import { getRouteApi, Link } from "@tanstack/react-router";
import { can, REPORT_WEEKS, reportBarWeeks, SERVICE_LABEL, type Report, type ReportFigures } from "@viora/contracts";
import type { ReactNode } from "react";
import { useClients, useMe, useReport, useTeam, type JobsFilter } from "../api.ts";
import { Button } from "../components/ui/Button.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, Loading } from "../components/ui/States.tsx";
import { Filter, type Option } from "../components/ui/Views.tsx";
import { fmtDate, plural } from "../lib/format.ts";
import { one, percent, reportCsv, saveCsv, STAGE_LABEL } from "../lib/report.ts";

const route = getRouteApi("/authed/shell/reports");
const link = "hover:underline hover:underline-offset-4";

/** S2: delivery, workflow, quality, clients and team. Every number opens its jobs. */
export default function Reports() {
  const me = useMe();
  const f = route.useSearch();
  const navigate = route.useNavigate();
  const q = useReport(f);
  const orgs = useClients().data?.items ?? [];
  const team = (useTeam().data?.items ?? []).filter((p) => !p.invitedAt);
  const weeks = f.weeks ?? 12;
  const tz = me.timeZone;

  const set = (change: Partial<typeof f>) => navigate({ search: (s) => ({ ...s, ...change }), replace: true });
  const who = f.assignee ? `assignee:${f.assignee}` : f.checker ? `checker:${f.checker}` : "";
  const person = team.find((p) => p.id === (f.assignee ?? f.checker))?.name;
  const chosen = [`Last ${weeks} weeks`, orgs.find((o) => o.id === f.org)?.name ?? (f.org ? "One client" : "All clients"), f.service ? SERVICE_LABEL[f.service] : "All services", person ?? (who ? "One person" : "Whole team")];

  const r = q.data;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <h1 className="text-2xl leading-tight font-semibold tracking-tight text-navy">Reports</h1>
          {r && (
            <p className="mt-1 text-small text-muted" aria-live="polite">
              {plural(r.current?.delivered ?? 0, "job")} delivered, {fmtDate(r.from, tz, false)} – {fmtDate(r.to, tz, false)}
              {r.previous ? `, compared with the ${weeks} weeks before` : ". Nothing to compare with from before"}
            </p>
          )}
        </div>
        <Button size="sm" variant="secondary" disabled={!r?.current || q.isPlaceholderData} onClick={() => saveCsv(`viora-report-${r!.to.slice(0, 10)}.csv`, reportCsv(r!, chosen, tz, weeks))}>
          Download CSV
        </Button>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filter the report">
        <Filter label="Period" value={String(weeks)} onChange={(v) => set({ weeks: Number(v) })} options={REPORT_WEEKS.map((n) => [String(n), `Last ${n} weeks`])} />
        <Filter label="Client" value={f.org ?? ""} onChange={(v) => set({ org: v || undefined })} options={[["", "All clients"], ...orgs.map((o): Option => [o.id, o.name])]} />
        <Filter label="Service" value={f.service ?? ""} onChange={(v) => set({ service: (v || undefined) as typeof f.service })} options={[["", "All services"], ...(Object.entries(SERVICE_LABEL) as Option[])]} />
        <Filter
          label="Team member"
          value={who}
          onChange={(v) => {
            const [part, id] = v.split(":");
            set({ assignee: part === "assignee" ? id : undefined, checker: part === "checker" ? id : undefined });
          }}
          options={[["", "Whole team"], ...team.flatMap((p): Option[] => [...(can(p.role, "jobs.work") ? [[`assignee:${p.id}`, `${p.name}, designer`] as Option] : []), ...(p.role === "proofreader" ? [[`checker:${p.id}`, `${p.name}, proofreader`] as Option] : [])])]}
        />
        <p className="ml-auto text-xs text-muted">Select any number to see its jobs</p>
      </div>

      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={q.refetch} />
      ) : r?.current ? (
        <div className={`grid grid-cols-1 gap-5 lg:grid-cols-2 ${q.isPlaceholderData ? "opacity-60" : ""}`}>
          <Headline c={r.current} b={r.previous} f={f} />
          <Weekly r={r} f={f} tz={tz} />
          <Stages stages={r.stages} f={f} />
          <Table title="By client" first="Client" rows={r.clients.map((c) => ({ id: c.organisation.id, name: c.organisation.name, figures: c.figures, f: { ...f, org: c.organisation.id } }))} action={<Link to="/clients" className="text-small font-semibold text-blue-hover hover:underline">All clients</Link>} />
          <Table title="By service" first="Service" rows={r.services.map((s) => ({ id: s.service, name: SERVICE_LABEL[s.service], figures: s.figures, f: { ...f, service: s.service } }))} />
          <Table title={<>By team member <span className="ml-2 text-xs font-normal text-muted">In name order, not ranked</span></>} first="Designer" rows={r.designers.map((d) => ({ id: d.person.id, name: d.person.name, figures: d.figures, f: { ...f, assignee: d.person.id } }))}>
            {r.proofreaders.map((p) => (
              <p key={p.person.id} className="border-t border-rule px-5 py-3 text-small text-muted">
                {p.person.name}, internal checks: <JobsLink f={{ ...f, checker: p.person.id }} set="checked">{plural(p.checked, "proof")} checked</JobsLink>, <JobsLink f={{ ...f, checker: p.person.id }} set="returned">{p.returned} returned</JobsLink>.
                {p.usualHours !== undefined && ` A check usually takes ${p.usualHours < 1 ? "under an hour" : plural(Math.round(p.usualHours), "hour")}.`}
              </p>
            ))}
          </Table>
        </div>
      ) : (
        <Panel>
          <Empty title="Nothing delivered in this period">Choose a longer period or fewer filters.</Empty>
        </Panel>
      )}
    </>
  );
}

function JobsLink({ f, set = "delivered", week, children, className = link, title }: { f: JobsFilter; set?: JobsFilter["report"]; week?: number; children: ReactNode; className?: string; title?: string }) {
  return (
    <Link to="/jobs" search={{ ...f, report: set, ...(week === undefined ? {} : { week }) }} className={className} title={title}>
      {children}
    </Link>
  );
}

function Key({ items }: { items: [color: string, label: string][] }) {
  return (
    <ul className="flex gap-4 text-xs text-muted">
      {items.map(([color, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className={`size-2.5 rounded-[3px] ${color}`} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- the five agreed figures
function Headline({ c, b, f }: { c: ReportFigures; b: ReportFigures | null; f: JobsFilter }) {
  /** `better`: 1 when a rise is good, -1 when a fall is. Compares the rounded figures, as shown. */
  const change = (now: number, before: number | undefined, better: number, unit = "", digits = 0) => {
    if (before === undefined) return null;
    const d = Number((Number(now.toFixed(digits)) - Number(before.toFixed(digits))).toFixed(digits));
    return <span className={d ? (d * better > 0 ? "text-success" : "text-danger") : "text-muted"}>{d ? `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(digits)}${unit}` : "No change"}</span>;
  };
  const items: { label: string; value: string; set?: JobsFilter["report"]; diff: ReactNode; note: ReactNode }[] = [
    {
      label: "On time",
      value: `${percent(c.onTime, c.delivered)}%`,
      set: "on_time",
      diff: change(percent(c.onTime, c.delivered), b ? percent(b.onTime, b.delivered) : undefined, 1, " pts"),
      note: <>{c.onTime} of {plural(c.delivered, "job")}<br /><JobsLink f={f} set="on_time_original">{percent(c.onTimeOriginal, c.delivered)}% against the original dates</JobsLink></>,
    },
    { label: "Turnaround", value: `${one(c.turnaroundDays)} days`, diff: change(c.turnaroundDays, b?.turnaroundDays, -1, " days", 1), note: "Assigned to delivered, without time on hold" },
    { label: "First-time approval", value: `${percent(c.firstTime, c.delivered)}%`, set: "first_time", diff: change(percent(c.firstTime, c.delivered), b ? percent(b.firstTime, b.delivered) : undefined, 1, " pts"), note: <>{c.firstTime} of {plural(c.delivered, "job")}<br />approved at v1</> },
    { label: "Client revision rounds", value: one(c.revisionRounds), diff: change(c.revisionRounds, b?.revisionRounds, -1, "", 1), note: <>Average per job<br />Internal returns not counted</> },
    // More caught is neither good nor bad on its own, so it isn't colored.
    { label: "Caught internally", value: plural(c.returned, "proof"), set: "returned", diff: b && <span className="text-muted">{b.returned} before</span>, note: c.checked ? `${percent(c.returned, c.checked)}% of ${plural(c.checked, "proof")} checked, before the client saw them` : "No proofs checked" },
  ];
  return (
    <Panel flush className="lg:col-span-2">
      <dl className="-mr-px -mb-px grid sm:grid-cols-2 xl:grid-cols-5">
        {items.map((i) => (
          <div key={i.label} className="border-r border-b border-rule px-5 py-4">
            <dt className="text-small text-muted">{i.label}</dt>
            <dd>
              <span className="block text-[1.75rem] leading-tight font-semibold tracking-tight text-navy">
                <JobsLink f={f} set={i.set ?? "delivered"}>{i.value}</JobsLink>
              </span>
              <span className="block min-h-4.5 text-xs font-semibold">{i.diff}</span>
              <span className="mt-1.5 block text-xs text-muted">{i.note}</span>
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

// ---------------------------------------------------------------- weekly deliveries
function Weekly({ r, f, tz }: { r: Report; f: JobsFilter; tz: string }) {
  const n = r.weeks.length;
  const bar = reportBarWeeks(f.weeks ?? 12);
  const max = Math.max(2, ...r.weeks.map((w) => w.onTime + w.late));
  const step = Math.ceil(max / 4); // whole numbers only
  const top = Math.ceil(max / step) * step;
  const every = Math.ceil(n / 6);
  return (
    <Panel title={bar > 1 ? "Delivered every two weeks" : "Delivered each week"} action={<Key items={[["bg-blue", "On time"], ["bg-danger", "Late"]]} />} flush className="flex flex-col [&>div]:flex [&>div]:flex-1 [&>div]:flex-col">
      <div className="flex flex-1 flex-col px-2 pt-6 pb-4 sm:px-5">
        <div className="relative ml-5 min-h-52 flex-1">
          {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((t) => (
            <span key={t} className="absolute inset-x-0 border-t border-[#e9edf1]" style={{ bottom: `${(t / top) * 100}%` }} aria-hidden="true">
              <span className="absolute -left-5 -translate-y-1/2 text-xs text-muted tabular-nums">{t}</span>
            </span>
          ))}
          <ol className="absolute inset-0 flex">
            {r.weeks.map((w, i) => {
              const label = `${bar > 1 ? "Two weeks from" : "Week of"} ${fmtDate(w.start, tz, false)}: ${w.onTime} on time, ${w.late} late`;
              return (
                <li key={w.start} className="relative flex-1">
                  {w.onTime + w.late > 0 ? (
                    <JobsLink f={f} week={(n - 1 - i) * bar} className="group flex h-full flex-col items-center justify-end gap-0.5 hover:bg-navy/5 focus-visible:bg-navy/5">
                      {w.late > 0 && <span className="w-3/5 max-w-6 rounded-t-sm bg-danger" style={{ height: `${(w.late / top) * 100}%` }} />}
                      {w.onTime > 0 && <span className={`w-3/5 max-w-6 bg-blue ${w.late ? "" : "rounded-t-sm"}`} style={{ height: `${(w.onTime / top) * 100}%` }} />}
                      <span className="sr-only">{label}</span>
                      <span aria-hidden="true" className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md bg-navy px-2.5 py-1.5 text-xs whitespace-nowrap text-white group-hover:block group-focus-visible:block ${i < n / 3 ? "left-0" : i > (2 * n) / 3 ? "right-0" : ""}`}>
                        {label}
                      </span>
                    </JobsLink>
                  ) : (
                    <span className="sr-only">{label}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <div className="mt-2 ml-5 flex text-xs text-muted" aria-hidden="true">
          {r.weeks.map((w, i) => (
            <span key={w.start} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
              {i % every === 0 && fmtDate(w.start, tz, false)}
            </span>
          ))}
        </div>
      </div>
      {r.late.length > 0 && (
        <p className="border-t border-rule px-5 py-3 text-small text-muted">
          <JobsLink f={f} set="late">{r.late.length} late</JobsLink>:{" "}
          {r.late.slice(0, 3).map((j, i) => (
            <span key={j.id}>
              {i > 0 && "; "}
              <Link to="/jobs/$jobId" params={{ jobId: j.id }} className={link}>
                {j.number} {j.title}
              </Link>
            </span>
          ))}
          {r.late.length > 3 && ` and ${r.late.length - 3} more`}
        </p>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- time by stage
function Stages({ stages, f }: { stages: Report["stages"]; f: JobsFilter }) {
  const max = Math.max(1, ...stages.map((s) => s.hours));
  const total = (w: string) => stages.reduce((n, s) => n + (s.waitingOn === w ? s.hours : 0), 0);
  const [us, client] = [total("studio"), total("client")];
  const share = percent(us, us + client || 1);
  return (
    <Panel title={<>Where the time goes <span className="ml-2 text-xs font-normal text-muted">Average per job</span></>} action={<Key items={[["bg-blue", "Us"], ["bg-gold", "Client"]]} />} flush>
      <dl className="grid gap-2.5 px-5 py-4 text-small">
        {stages.map((s) => (
          <div key={s.stage} className="grid grid-cols-[10.5rem_minmax(0,1fr)_3rem] items-center gap-3">
            <dt>
              {STAGE_LABEL[s.stage]}
              <span className="sr-only">, waiting on {s.waitingOn === "client" ? "the client" : "us"}</span>
            </dt>
            <dd className="contents">
              <span className={`h-3.5 rounded-r-sm ${s.waitingOn === "client" ? "bg-gold" : "bg-blue"}`} style={{ width: `${(s.hours / max) * 100}%` }} aria-hidden="true" />
              <span className="text-right text-muted tabular-nums">{Math.round(s.hours)} h</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-rule px-5 py-3 text-small text-muted">
        <JobsLink f={f}><b className="font-semibold text-navy">{one(us / 24)} days</b> with us ({share}%)</JobsLink>
        <JobsLink f={f}><b className="font-semibold text-navy">{one(client / 24)} days</b> with the client ({100 - share}%)</JobsLink>
        <span className="text-xs sm:ml-auto">Not counting holds</span>
      </p>
    </Panel>
  );
}

// ---------------------------------------------------------------- breakdowns
function Table({ title, first, rows, action, children }: { title: ReactNode; first: string; rows: { id: string; name: string; figures: ReportFigures; f: JobsFilter }[]; action?: ReactNode; children?: ReactNode }) {
  const cols: [string, NonNullable<JobsFilter["report"]>, (x: ReportFigures) => string][] = [
    ["Delivered", "delivered", (x) => String(x.delivered)],
    ["On time", "on_time", (x) => `${x.onTime} of ${x.delivered}`],
    ["Turnaround", "delivered", (x) => `${one(x.turnaroundDays)} days`],
    ["First-time approval", "first_time", (x) => `${x.firstTime} of ${x.delivered}`],
    ["Client rounds", "delivered", (x) => one(x.revisionRounds)],
    ["Caught internally", "returned", (x) => String(x.returned)],
  ];
  return (
    <Panel title={title} action={action} flush className="lg:col-span-2">
      {/* Focusable, so it can be scrolled sideways with the keyboard on a small screen. */}
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`Figures by ${first.toLowerCase()}`}>
        <table className="w-full min-w-[46rem] text-small tabular-nums">
          <thead>
            <tr className="border-b border-rule text-xs text-muted">
              <th scope="col" className="px-5 py-2.5 text-left font-medium">{first}</th>
              {cols.map(([h]) => (
                <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap last:pr-5">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="px-5 py-3 text-left font-semibold text-navy">{r.name}</th>
                {cols.map(([h, set, show]) => (
                  <td key={h} className="px-3 py-3 text-right whitespace-nowrap last:pr-5">
                    {/^0( |$)/.test(show(r.figures)) ? <span className="text-muted">{show(r.figures)}</span> : <JobsLink f={r.f} set={set} className={`text-blue-hover ${link}`}>{show(r.figures)}</JobsLink>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {children}
    </Panel>
  );
}
