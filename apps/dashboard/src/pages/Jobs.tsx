import { getRouteApi, Link } from "@tanstack/react-router";
import type { JobStatus } from "@viora/contracts";
import { useJobs, useMe } from "../api.ts";
import { JobTable } from "../components/JobTable.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";
import { STATUS_LABEL } from "../components/ui/StatusBadge.tsx";

const route = getRouteApi("/authed/shell/jobs");
const FILTERS: { label: string; status?: JobStatus[] }[] = [
  { label: "All" },
  { label: "Needs review", status: ["proof_ready"] },
  { label: "In progress", status: ["submitted", "scoping", "in_design", "changes_requested", "approved", "printing"] },
  { label: "Delivered", status: ["delivered", "closed"] },
  { label: "On hold / cancelled", status: ["on_hold", "cancelled"] },
];

/** D4 Jobs list: status filters + search, both kept in the URL. */
export default function Jobs() {
  const me = useMe();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const q = useJobs({ ...(search.status ? { status: search.status } : {}), ...(search.q ? { q: search.q } : {}) });
  const staff = me.role !== "client";
  const current = (search.status ?? []).join(",");

  return (
    <>
      <PageHeader
        title={staff ? "All Jobs" : "Jobs"}
        action={
          !staff && (
            <Link to="/requests/new" className="inline-flex h-11 items-center rounded-pill bg-blue px-5 font-semibold text-white hover:bg-blue-hover">
              + New request
            </Link>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => {
          const on = (f.status ?? []).join(",") === current;
          return (
            <button
              key={f.label}
              type="button"
              aria-pressed={on}
              onClick={() => navigate({ search: (s) => ({ ...(s.q ? { q: s.q } : {}), ...(f.status ? { status: f.status } : {}) }) })}
              className="h-9 rounded-pill border border-rule bg-white px-4 text-small font-semibold text-charcoal hover:border-input-border aria-pressed:border-navy aria-pressed:bg-navy aria-pressed:text-white"
            >
              {f.label}
            </button>
          );
        })}
        {search.status?.length === 1 && !FILTERS.some((f) => f.status?.join(",") === current) && <span className="text-small text-muted">Status: {STATUS_LABEL[search.status[0]!]}</span>}
        {search.q && (
          <button type="button" onClick={() => navigate({ search: (s) => ({ ...(s.status ? { status: s.status } : {}) }) })} className="ml-auto text-small font-semibold text-blue hover:underline">
            Clear search “{search.q}” ✕
          </button>
        )}
      </div>
      <Panel flush>{q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={q.refetch} /> : <JobTable jobs={q.data.items} staff={staff} tz={me.timeZone} empty={search.q ? `No jobs match “${search.q}”` : "No jobs in this view"} />}</Panel>
    </>
  );
}
