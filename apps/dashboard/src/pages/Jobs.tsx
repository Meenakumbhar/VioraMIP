import { getRouteApi } from "@tanstack/react-router";
import { can, reportBarWeeks, SERVICE_LABEL, type JobStatus, type JobView, type ReportSet } from "@viora/contracts";
import { useState } from "react";
import { useJobs, useMe, useTeam } from "../api.ts";
import { JobTable } from "../components/JobTable.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";
import { STATUS_LABEL } from "../components/ui/StatusBadge.tsx";

const route = getRouteApi("/authed/shell/jobs");
const FIRST = 50;
const CHECK = { label: "Internal check", status: ["internal_check"] as JobStatus[] }; // studio only
const FILTERS: { label: string; status?: JobStatus[] }[] = [
  { label: "All" },
  { label: "Needs review", status: ["proof_ready"] },
  { label: "In progress", status: ["submitted", "in_design", "internal_check", "changes_requested", "approved", "printing"] },
  { label: "Delivered", status: ["delivered", "closed"] },
  { label: "On hold / cancelled", status: ["on_hold", "cancelled"] },
];

const VIEW: Record<JobView, string> = { open: "open", attention: "needs a decision", on_track: "on track", overdue: "overdue", delivered_12w: "delivered in the last 12 weeks", requested_60d: "requested in the last 60 days" };

const REPORT: Record<ReportSet, string> = { delivered: "delivered", on_time: "delivered on time", on_time_original: "delivered by the original date", late: "delivered late", first_time: "approved at v1", checked: "with a checked proof", returned: "with a proof returned by the internal check" };
const barName = (n: number, size: number) => (n === 0 ? `in the last ${size * 7} days` : `${n} to ${n + size} weeks ago`);

/** D4 Jobs list: status filters + search, both kept in the URL. */
export default function Jobs() {
  const me = useMe();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const q = useJobs(search);
  const staff = me.role !== "client";
  const [all, setAll] = useState(false);
  const shown = all ? q.data?.items : q.data?.items.slice(0, FIRST);
  const filters = staff ? [...FILTERS.slice(0, 1), CHECK, ...FILTERS.slice(1)] : FILTERS;
  // Arriving from a number on the overview: say what the list is, since no button shows it.
  const { view, assignee, proofreader, org, report, week, weeks, service, checker } = search;
  const linked = view || assignee || proofreader || org || report;
  const team = useTeam(!!(assignee || proofreader || checker) && can(me.role, "team.manage")).data?.items;
  const name = (id: string) => team?.find((p) => p.id === id)?.name ?? "one person";
  const showing = [
    org && (q.data?.items[0]?.organisation.name ?? "one client"),
    assignee && (assignee === "none" ? "no designer" : `designer ${name(assignee)}`),
    proofreader && `proofreader ${name(proofreader)}`,
    service && report && SERVICE_LABEL[service],
    checker && report && `checked by ${name(checker)}`,
    report && `${REPORT[report]} ${week === undefined ? `in the last ${weeks ?? 12} weeks` : barName(week, reportBarWeeks(weeks ?? 12))}`,
    view && VIEW[view],
  ].filter(Boolean);
  const current = linked ? null : (search.status ?? []).join(",");

  return (
    <>
      <PageHeader title={!staff ? "Jobs" : can(me.role, "jobs.viewAll") ? "All Jobs" : "My Jobs"} />
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
        {filters.map((f) => {
          const on = (f.status ?? []).join(",") === current;
          return (
            <button
              key={f.label}
              type="button"
              aria-pressed={on}
              onClick={() => navigate({ search: (s) => ({ ...(s.q ? { q: s.q } : {}), ...(f.status ? { status: f.status } : {}) }) })}
              className="h-9 rounded-md border border-rule bg-white px-4 text-small font-semibold text-charcoal hover:border-input-border aria-pressed:border-navy aria-pressed:bg-navy aria-pressed:text-white"
            >
              {f.label}
            </button>
          );
        })}
        {search.status?.length === 1 && (linked || !filters.some((f) => f.status?.join(",") === current)) && <span className="text-small text-muted">Status: {STATUS_LABEL[search.status[0]!]}</span>}
        {linked && (
          <p className="text-small text-charcoal">
            Showing: <b className="font-semibold text-navy">{showing.join(", ")}</b>
          </p>
        )}
        {search.q && (
          <button type="button" onClick={() => navigate({ search: (s) => ({ ...s, q: undefined }) })} className="ml-auto text-small font-semibold text-blue hover:underline">
            Clear search “{search.q}” ✕
          </button>
        )}
      </div>
      <Panel flush>{q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={q.refetch} /> : <JobTable jobs={shown ?? []} staff={staff} tz={me.timeZone} empty={search.q ? `No jobs match “${search.q}”` : "No jobs in this view"} />}</Panel>
      {!all && (q.data?.items.length ?? 0) > FIRST && (
        <button type="button" onClick={() => setAll(true)} className="mt-4 text-small font-semibold text-blue-hover underline underline-offset-4">
          Show all {q.data!.items.length} jobs
        </button>
      )}
    </>
  );
}
