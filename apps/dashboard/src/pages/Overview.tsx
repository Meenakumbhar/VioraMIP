import { Link } from "@tanstack/react-router";
import { useMe, useOverview, type ClientOverview, type StaffOverview } from "../api.ts";
import { ActivityFeed } from "../components/Activity.tsx";
import { JobTable } from "../components/JobTable.tsx";
import { Panel, StatTile } from "../components/ui/Panel.tsx";
import { ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";
import { StatusBadge } from "../components/ui/StatusBadge.tsx";
import { fmtDate, greeting } from "../lib/format.ts";

const linkBtn = "inline-flex h-11 items-center rounded-pill bg-blue px-5 text-[0.9375rem] font-semibold text-white hover:bg-blue-hover";

export default function Overview() {
  const me = useMe();
  const q = useOverview<ClientOverview & StaffOverview>();
  const first = me.name.split(" ")[0];
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  const d = q.data;

  if (me.role === "client") {
    return (
      <>
        <PageHeader
          crumb={me.organisation?.name}
          title={`${greeting()}, ${first}`}
          action={
            <Link to="/requests/new" className={linkBtn}>
              + New request
            </Link>
          }
        />
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
          <StatTile label="Awaiting your review" value={d.counts.awaitingReview} hint="Proofs and scopes" />
          <StatTile label="In progress" value={d.counts.inProgress} hint="With the studio" />
          <StatTile label="Delivered this month" value={d.counts.deliveredThisMonth} hint="Files ready to download" />
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-3">
          <div className="grid gap-6 lg:col-span-2">
            <Panel title="Action needed" flush>
              {d.actionNeeded.length ? (
                <ul className="divide-y divide-rule">
                  {d.actionNeeded.map(({ job, label }) => (
                    <li key={job.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-navy">{job.title}</p>
                        <p className="text-xs text-muted">
                          {job.number} · due {fmtDate(job.dueAt, me.timeZone)}
                        </p>
                      </div>
                      <StatusBadge status={job.status} />
                      <Link to="/jobs/$jobId" params={{ jobId: job.id }} className="inline-flex h-9 items-center rounded-pill bg-blue px-4 text-small font-semibold text-white hover:bg-blue-hover">
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-5 text-small text-muted">Nothing needs you right now. We'll notify you when a proof is ready.</p>
              )}
            </Panel>
            <Panel
              title="Recent jobs"
              flush
              action={
                <Link to="/jobs" className="text-small font-semibold text-blue hover:underline">
                  View all →
                </Link>
              }
            >
              <JobTable jobs={d.recentJobs} tz={me.timeZone} empty="No jobs yet — submit your first request." />
            </Panel>
          </div>
          <Panel title="Recent activity">
            <ActivityFeed items={d.activity} />
          </Panel>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader crumb="Viora studio" title={`${greeting()}, ${first}`} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="New requests" value={d.counts.newRequests} hint="To review and scope" />
        <StatTile label="Due in 48 hours" value={d.counts.dueIn48h} />
        <StatTile label="Awaiting client" value={d.counts.awaitingClient} hint="Proofs and scopes out" />
        <StatTile label="Overdue" value={d.counts.overdue} tone={d.counts.overdue ? "danger" : "default"} hint={d.counts.overdue ? "Needs attention" : "All on track"} />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="grid gap-6 lg:col-span-2">
          <Panel title="My queue" flush action={<span className="text-xs text-muted">Assigned to you · by due date</span>}>
            <JobTable jobs={d.myQueue} staff tz={me.timeZone} empty="Nothing assigned to you." />
          </Panel>
          <Panel title="Changes requested" flush>
            <JobTable jobs={d.changesRequested} staff tz={me.timeZone} empty="No open change requests." />
          </Panel>
        </div>
        <Panel title="Recent activity">
          <ActivityFeed items={d.activity} />
        </Panel>
      </div>
    </>
  );
}
