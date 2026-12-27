import { getRouteApi, Link } from "@tanstack/react-router";
import { can, LOG_DAYS, LogKind, type LogEntry } from "@viora/contracts";
import { useRef, useState } from "react";
import { useClients, useLog, useMe, useTeam, useWholeLog } from "../api.ts";
import { Button } from "../components/ui/Button.tsx";
import { Icon } from "../components/ui/Icon.tsx";
import { Avatar, Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, FormError, Loading, PageHeader } from "../components/ui/States.tsx";
import { Filter, type Option } from "../components/ui/Views.tsx";
import { dayDiff, plural } from "../lib/format.ts";
import { KIND_LABEL, logCsv, saveCsv, sentence } from "../lib/report.ts";

const route = getRouteApi("/authed/shell/log");
const PAGE = 50;
const link = "font-semibold text-blue hover:underline";

/** S7: every change, newest first. Read-only for everyone. */
export default function ActivityLog() {
  const me = useMe();
  const tz = me.timeZone;
  const f = route.useSearch();
  const navigate = route.useNavigate();
  const [limit, setLimit] = useState(PAGE);
  const q = useLog({ ...f, limit });
  const whole = useWholeLog();
  const orgs = useClients().data?.items ?? [];
  const team = useTeam().data?.items ?? [];
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);

  const set = (change: Partial<typeof f>) => {
    setLimit(PAGE);
    navigate({ search: (s) => ({ ...s, ...change }), replace: true });
  };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format();
  const download = () => whole.mutate(f, { onSuccess: (r) => saveCsv(`viora-activity-${today}.csv`, logCsv(r.items, tz)) });

  const entries = q.data?.items ?? [];
  const total = q.data?.total ?? 0;
  return (
    <>
      <PageHeader
        title="Activity log"
        sub="Who changed what, and when. Nobody can edit or delete entries, including owners."
        action={
          <Button size="sm" variant="secondary" disabled={!total || q.isPlaceholderData} loading={whole.isPending} onClick={download}>
            Download CSV
          </Button>
        }
      />
      <FormError error={whole.error} />
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter the log">
        <div className="relative w-full sm:w-64">
          <Icon name="search" className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" />
          <input
            type="search"
            aria-label="Search the log"
            placeholder="Search the log"
            maxLength={200}
            defaultValue={f.q}
            onChange={(e) => {
              const text = e.target.value.trim();
              clearTimeout(typing.current);
              typing.current = setTimeout(() => set({ q: text || undefined }), 250);
            }}
            className="h-9 w-full rounded-md border border-input-border bg-white pr-2 pl-9 text-small placeholder:text-muted hover:border-navy"
          />
        </div>
        <Filter label="Period" value={String(f.days ?? 30)} onChange={(v) => set({ days: Number(v) })} options={LOG_DAYS.map((n): Option => [String(n), n ? `Last ${n} days` : "All time"])} />
        <Filter
          label="Person"
          value={f.by ?? ""}
          onChange={(v) => set({ by: v || undefined })}
          options={[["", "Everyone"], ...team.map((p): Option => [p.id, p.name]), ...orgs.flatMap((o) => o.contacts.map((c): Option => [c.id, `${c.name}, ${o.name}`]))]}
        />
        <Filter label="Client" value={f.org ?? ""} onChange={(v) => set({ org: v || undefined })} options={[["", "All clients"], ...orgs.map((o): Option => [o.id, o.name])]} />
        <Filter label="Kind of change" value={f.kind ?? ""} onChange={(v) => set({ kind: (v || undefined) as LogKind | undefined })} options={[["", "All changes"], ...LogKind.options.map((k): Option => [k, KIND_LABEL[k]])]} />
        <p className="ml-auto text-xs text-muted" aria-live="polite">
          {q.data && plural(total, "change")}
        </p>
      </div>

      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={q.refetch} />
      ) : (
        <Panel flush className={q.isPlaceholderData ? "opacity-60" : ""}>
          {entries.length ? (
            <Entries entries={entries} tz={tz} owner={can(me.role, "settings.manage")} />
          ) : (
            <Empty title="No changes match">Choose a longer period or fewer filters.</Empty>
          )}
          {entries.length < total && (
            <div className="border-t border-rule px-5 py-3">
              <button type="button" onClick={() => setLimit(limit + PAGE)} className={`text-small ${link}`}>
                Show {Math.min(PAGE, total - entries.length)} more
              </button>
            </div>
          )}
        </Panel>
      )}
    </>
  );
}

function dayName(iso: string, timeZone: string) {
  const ago = -dayDiff(iso, timeZone);
  const year = (d: Date) => new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone }).format(d);
  const at = new Date(iso);
  const date = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", ...(ago > 1 ? { weekday: "long" } : {}), ...(year(at) === year(new Date()) ? {} : { year: "numeric" }), timeZone }).format(at);
  return ago === 0 ? `Today, ${date}` : ago === 1 ? `Yesterday, ${date}` : date;
}

function Entries({ entries, tz, owner }: { entries: LogEntry[]; tz: string; owner: boolean }) {
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz });
  const days = new Map<string, LogEntry[]>();
  for (const e of entries) {
    const day = dayName(e.at, tz);
    days.set(day, [...(days.get(day) ?? []), e]);
  }
  const cell = "px-3 py-2.5 align-middle first:pl-5 last:pr-5";
  return (
    <table className="w-full text-left text-small">
      <thead className="text-xs text-muted">
        <tr>
          <th className={`${cell} font-semibold`}>Time</th>
          <th className={`${cell} font-semibold max-md:hidden`}>Who</th>
          <th className={`${cell} font-semibold`}>What changed</th>
          <th className={`${cell} font-semibold max-md:hidden`}>Kind</th>
          <th className={`${cell} font-semibold max-lg:hidden`}>Where</th>
        </tr>
      </thead>
      {[...days].map(([day, list]) => (
        <tbody key={day}>
          <tr className="border-t border-rule bg-offwhite">
            <th colSpan={5} scope="rowgroup" className="px-5 py-2 text-xs font-semibold text-muted">
              {day}
            </th>
          </tr>
          {list.map((e) => (
            <tr key={e.id} className="border-t border-rule">
              <td className={`${cell} whitespace-nowrap text-muted tabular-nums max-md:align-top`}>
                <time dateTime={e.at}>{time.format(new Date(e.at))}</time>
              </td>
              <td className={`${cell} max-md:hidden`}>
                <div className="flex items-center gap-2.5">
                  <Avatar name={e.actor.name} size="sm" />
                  <div>
                    <p className="font-semibold whitespace-nowrap text-navy">{e.actor.name}</p>
                    <p className="text-xs text-muted first-letter:uppercase">{e.actor.role}</p>
                  </div>
                </div>
              </td>
              <td className={cell}>
                <p className="text-xs font-semibold text-navy md:hidden">{e.actor.name}</p>
                <p className="break-words text-navy">{sentence(e.text)}</p>
                {e.note && <p className="text-xs break-words text-muted">{e.note}</p>}
                <div className="mt-1 text-xs lg:hidden">
                  <Where e={e} owner={owner} />
                </div>
              </td>
              <td className={`${cell} max-md:hidden`}>
                <span className={`inline-block rounded-sm px-2 py-0.5 text-xs font-semibold ${e.job ? "bg-[#e8f0fa] text-[#1f5aa6]" : "bg-offwhite text-charcoal ring-1 ring-rule"}`}>{KIND_LABEL[e.kind]}</span>
              </td>
              <td className={`${cell} max-lg:hidden`}>
                <Where e={e} owner={owner} />
              </td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}

/** Where the change was made, linked when this person can open it. */
function Where({ e, owner }: { e: LogEntry; owner: boolean }) {
  if (e.job)
    return (
      <>
        <p>
          <Link to="/jobs/$jobId" params={{ jobId: e.job.id }} className={link}>
            {e.job.number}
          </Link>{" "}
          {e.job.title}
        </p>
        <p className="text-xs text-muted">{e.organisation?.name}</p>
      </>
    );
  if (e.organisation)
    return (
      <Link to="/clients/$clientId" params={{ clientId: e.organisation.id }} className={link}>
        {e.organisation.name}
      </Link>
    );
  if (e.kind === "team")
    return (
      <Link to="/team" className={link}>
        Team
      </Link>
    );
  return owner ? (
    <Link to="/settings" className={link}>
      Settings
    </Link>
  ) : (
    <>Settings</>
  );
}
