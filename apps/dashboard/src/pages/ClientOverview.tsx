import { Link } from "@tanstack/react-router";
import type { ClientOverview as Data, JobStatus, JobSummary } from "@viora/contracts";
import { useState } from "react";
import { useAllFiles } from "../api.ts";
import { ActivityFeed } from "../components/Activity.tsx";
import { JobTable } from "../components/JobTable.tsx";
import { Avatar, Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, Loading } from "../components/ui/States.tsx";
import { STATUS_LABEL } from "../components/ui/StatusBadge.tsx";
import { dayDiff, fmtDate, fmtDue, fmtRelative, fmtSize, isOverdue, plural } from "../lib/format.ts";
import { downloadFile } from "../lib/http.ts";
import { STAGE_INDEX } from "../lib/stages.ts";

export function ClientOverview({ data, tz }: { data: Data; tz: string }) {
  const { openJobs, needsYou, activity } = data;
  const mine = new Set(needsYou.map((n) => n.job.id));
  const held = openJobs.filter((j) => j.status === "on_hold").length;
  const overdue = openJobs.filter((j) => !mine.has(j.id) && isOverdue(j.dueAt, j.status)).length;
  const onTrack = openJobs.length - mine.size - held - overdue;
  const next = openJobs.find((j) => j.status !== "on_hold" && !isOverdue(j.dueAt, j.status));

  const headline = !openJobs.length
    ? "No open jobs right now."
    : [
        mine.size ? `${plural(mine.size, "job needs", "jobs need")} you.` : "Nothing needs you.",
        overdue && `${overdue} ${overdue === 1 ? "is" : "are"} overdue.`,
        onTrack && `${onTrack} ${onTrack === 1 ? "is" : "are"} on track.`,
      ]
        .filter(Boolean)
        .join(" ");

  return (
    <>
      <h1 className="text-2xl leading-tight font-semibold tracking-tight text-navy">{headline}</h1>
      <p className="mt-1 mb-6 text-small text-muted">{next ? `Next deadline: ${fmtDue(next.dueAt, tz)}` : "Send a request and the studio will start on it."}</p>

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Needs you" flush className="lg:col-span-2">
          {needsYou.length ? (
            <ul className="divide-y divide-rule">
              {needsYou.map((n) => (
                <NeedsYouRow key={n.job.id} item={n} tz={tz} />
              ))}
            </ul>
          ) : (
            <Empty title="You're all caught up">We'll notify you when a proof is ready.</Empty>
          )}
        </Panel>
        <Panel title={plural(openJobs.length, "open job")}>
          <OpenJobsSplit
            parts={[
              { label: "On track", n: onTrack, color: "bg-success" },
              { label: "Needs you", n: mine.size, color: "bg-gold" },
              { label: "On hold", n: held, color: "bg-[#b9c3ce]" },
              { label: "Overdue with the studio", n: overdue, color: "bg-danger" },
            ]}
          />
        </Panel>

        <Schedule jobs={openJobs} mine={mine} tz={tz} />

        <ReadyFiles tz={tz} />
        <Panel title="Activity">
          <ActivityFeed items={activity.slice(0, 6)} />
        </Panel>
      </div>
    </>
  );
}

function NeedsYouRow({ item, tz }: { item: Data["needsYou"][number]; tz: string }) {
  const { job } = item;
  const late = isOverdue(job.dueAt, job.status);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      <span className="grid size-[5.5rem] shrink-0 justify-items-center overflow-hidden rounded-md border border-rule bg-[#eef1f4] pt-2.5" aria-hidden="true">
        {item.thumbUrl && <img src={item.thumbUrl} alt="" className="w-[4.25rem] shadow-1" />}
      </span>
      <div className="min-w-48 flex-1">
        <p className="font-semibold text-navy">{job.title}</p>
        <p className="mt-0.5 text-small text-muted">
          {job.number} · Proof v{item.version} uploaded by {item.uploadedBy.name} {fmtRelative(item.uploadedAt)}
        </p>
        <p className={`mt-2 inline-block rounded-sm px-2 py-0.5 text-xs font-semibold ${late ? "bg-danger-50 text-danger" : "bg-warning-50 text-warning"}`}>
          {late ? "Was due" : "Due"} {fmtDue(job.dueAt, tz)}
        </p>
      </div>
      <Link
        to="/jobs/$jobId"
        params={{ jobId: job.id }}
        search={{ tab: "proof" }}
        className="inline-flex h-10 items-center rounded-md bg-blue px-4 text-small font-semibold text-white hover:bg-blue-hover"
      >
        Review proof v{item.version}
        <span className="sr-only"> for {job.title}</span>
      </Link>
    </li>
  );
}

function OpenJobsSplit({ parts }: { parts: { label: string; n: number; color: string }[] }) {
  return (
    <>
      <div className="flex h-3 gap-0.5" aria-hidden="true">
        {parts.map((p) => p.n > 0 && <span key={p.label} className={`rounded-[3px] ${p.color}`} style={{ flexGrow: p.n }} />)}
        {parts.every((p) => !p.n) && <span className="grow rounded-[3px] bg-rule" />}
      </div>
      <dl className="mt-4 grid gap-2.5 text-small">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center gap-2.5 last:border-t last:border-rule last:pt-2.5">
            <span className={`size-2.5 rounded-[3px] ${p.color}`} aria-hidden="true" />
            <dt>{p.label}</dt>
            <dd className="ml-auto font-semibold text-navy tabular-nums">{p.n}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

// ---------------------------------------------------------------- schedule
const DAYS = 14;
type Tone = { meter: string; bar: string };
const TONE = {
  you: { meter: "bg-gold", bar: "bg-[#fbe6c3]" },
  studio: { meter: "bg-blue", bar: "bg-[#d6e5f7]" },
  done: { meter: "bg-success", bar: "bg-[#d2eadd]" },
  idle: { meter: "bg-[#8595a6]", bar: "bg-[#e4e8ed]" },
  late: { meter: "bg-danger", bar: "bg-[#f7d5d1]" },
} satisfies Record<string, Tone>;

function toneOf(j: JobSummary, mine: boolean): Tone {
  if (mine) return TONE.you;
  if (isOverdue(j.dueAt, j.status)) return TONE.late;
  if (j.status === "approved" || j.status === "printing") return TONE.done;
  if (j.status === "submitted" || j.status === "on_hold") return TONE.idle;
  return TONE.studio;
}
const CLIENT_LABEL: Partial<Record<JobStatus, string>> = { changes_requested: "Changes in progress" };

function Schedule({ jobs, mine, tz }: { jobs: JobSummary[]; mine: Set<string>; tz: string }) {
  const [view, setView] = useState<"all" | "mine" | "week">("all");
  const views = {
    all: { label: "All open", jobs },
    mine: { label: "Needs me", jobs: jobs.filter((j) => mine.has(j.id)) },
    week: { label: "Next 7 days", jobs: jobs.filter((j) => dayDiff(j.dueAt, tz) < 7) },
  };
  const shown = views[view].jobs;
  const [now] = useState(Date.now);
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(now + i * 86_400_000);
    const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...o, timeZone: tz }).format(d);
    const wd = part({ weekday: "short" });
    const date = part({ day: "numeric" });
    return { wd, date: date === "1" ? part({ month: "short", day: "numeric" }) : date, weekend: wd === "Sat" || wd === "Sun" };
  });

  return (
    <Panel
      flush
      className="lg:col-span-3"
      title="Schedule"
      action={
        <>
          <div className="mr-auto flex gap-1" role="group" aria-label="Show">
            {(Object.keys(views) as (keyof typeof views)[]).map((k) => (
              <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className="rounded-md px-2.5 py-1.5 text-small text-muted hover:text-navy aria-pressed:bg-[#e8ecf1] aria-pressed:font-semibold aria-pressed:text-navy">
                {views[k].label} <span className="tabular-nums">{views[k].jobs.length}</span>
              </button>
            ))}
          </div>
          <Link to="/jobs" className="text-small font-semibold text-blue hover:underline">
            All jobs
          </Link>
        </>
      }
    >
      {/* The timeline needs room; smaller screens get the ordinary table and cards. */}
      <div className="xl:hidden">
        <JobTable jobs={shown} tz={tz} empty="Nothing here" />
      </div>
      <div className="hidden xl:block">
        {shown.length ? (
          <table className="w-full table-fixed text-left text-small">
            <colgroup>
              <col className="w-[24%]" />
              <col className="w-[14%]" />
              <col className="w-14" />
              <col />
            </colgroup>
            <thead className="text-xs text-muted">
              <tr>
                <th className="px-5 font-normal">Job</th>
                <th className="font-normal">Stage</th>
                <th>
                  <span className="sr-only">Designer</span>
                </th>
                <th className="p-0 font-normal">
                  <span className="sr-only">Due date, over the next {DAYS} days</span>
                  <span className="grid grid-cols-14 text-center" aria-hidden="true">
                    {days.map((d, i) => (
                      <span key={i} className={`border-l border-[#eef1f4] py-2 leading-tight ${d.weekend ? "bg-[#f7f9fb]" : ""} ${i ? "" : "font-semibold text-blue-hover"}`}>
                        {i ? d.wd : "Today"}
                        <br />
                        {d.date}
                      </span>
                    ))}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((j) => (
                <ScheduleRow key={j.id} j={j} tone={toneOf(j, mine.has(j.id))} label={CLIENT_LABEL[j.status] ?? STATUS_LABEL[j.status]} days={days} tz={tz} />
              ))}
            </tbody>
          </table>
        ) : (
          <Empty title="Nothing here" />
        )}
      </div>
    </Panel>
  );
}

function ScheduleRow({ j, tone, label, days, tz }: { j: JobSummary; tone: Tone; label: string; days: { weekend: boolean }[]; tz: string }) {
  const stage = STAGE_INDEX[j.status];
  const span = Math.min(DAYS, Math.max(1, dayDiff(j.dueAt, tz) + 1));
  const beyond = dayDiff(j.dueAt, tz) >= DAYS;
  const late = isOverdue(j.dueAt, j.status);
  const date = `${late ? "Overdue, " : ""}${fmtDate(j.dueAt, tz, false)}${beyond ? " →" : ""}`;
  const inside = span >= 3;
  return (
    <tr className="border-t border-rule hover:bg-offwhite/60">
      <td className="px-5 py-2.5">
        <Link to="/jobs/$jobId" params={{ jobId: j.id }} className="block truncate font-semibold text-navy hover:text-blue hover:underline">
          {j.title}
        </Link>
        <span className="text-xs text-muted tabular-nums">{j.number}</span>
      </td>
      <td>
        {label}
        <span className="mt-1.5 flex max-w-32 gap-0.5" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${stage !== undefined && i <= stage ? tone.meter : "bg-[#e1e6ec]"}`} />
          ))}
        </span>
      </td>
      <td>
        {j.assignee ? (
          <>
            <Avatar name={j.assignee.name} size="sm" />
            <span className="sr-only">{j.assignee.name}</span>
          </>
        ) : (
          <span className="sr-only">Not yet assigned</span>
        )}
      </td>
      <td className="h-px p-0">
        <div className="relative grid h-full min-h-13 grid-cols-14 items-center">
          {days.map((d, i) => (
            <span key={i} className={`h-full border-l border-[#eef1f4] ${d.weekend ? "bg-[#f7f9fb]" : ""}`} aria-hidden="true" />
          ))}
          <div className="absolute inset-x-0 flex items-center">
            <span className={`flex h-6 shrink-0 items-center justify-end rounded-r-md pr-2.5 text-xs font-semibold text-navy ${tone.bar}`} style={{ width: `${(span / DAYS) * 100}%` }}>
              {inside && date}
            </span>
            {!inside && <span className="pl-2 text-xs font-semibold whitespace-nowrap text-navy">{date}</span>}
          </div>
        </div>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------- finished work
const LATEST = 5;
/** The newest final files, one click from download. The studio's own performance figures are never sent to clients. */
function ReadyFiles({ tz }: { tz: string }) {
  const q = useAllFiles();
  return (
    <Panel
      flush
      className="lg:col-span-2"
      title="Ready to download"
      action={
        !!q.data?.items.length && (
          <Link to="/files" className="text-small font-semibold text-blue hover:underline">
            All {plural(q.data.items.length, "file")}
          </Link>
        )
      }
    >
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={q.refetch} />
      ) : q.data.items.length ? (
        <ul className="divide-y divide-rule">
          {q.data.items.slice(0, LATEST).map((f) => (
            <li key={f.id} className="flex items-center gap-4 px-5 py-3.5 text-small">
              <div className="min-w-0 flex-1">
                <Link to="/jobs/$jobId" params={{ jobId: f.job.id }} className="font-semibold text-navy hover:text-blue hover:underline">
                  {f.job.title}
                </Link>
                <p className="mt-0.5 text-xs break-words text-muted">
                  {f.name} · {fmtSize(f.sizeBytes)} · {fmtDate(f.uploadedAt, tz, false)}
                </p>
              </div>
              <button type="button" onClick={() => downloadFile(f.id)} className="inline-flex h-9 items-center rounded-md border border-input-border px-3.5 font-semibold text-navy hover:border-navy">
                Download<span className="sr-only"> {f.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No finished files yet">They appear here as soon as a job is marked printing or delivered.</Empty>
      )}
    </Panel>
  );
}
