import { can, type ClientOverview as ClientData, type ManagerOverview as ManagerData, type StaffOverview, type WorkItem } from "@viora/contracts";
import { useMe, useOverview } from "../api.ts";
import { ActivityFeed } from "../components/Activity.tsx";
import { JobTable } from "../components/JobTable.tsx";
import { Panel, StatTile } from "../components/ui/Panel.tsx";
import { ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";
import { fmtRelative, greeting } from "../lib/format.ts";
import { ClientOverview } from "./ClientOverview.tsx";
import { ManagerOverview } from "./ManagerOverview.tsx";

export default function Overview() {
  const me = useMe();
  const q = useOverview<ClientData | StaffOverview | ManagerData>();
  const first = me.name.split(" ")[0];
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  if (me.role === "client") return <ClientOverview data={q.data as ClientData} tz={me.timeZone} />;
  if (can(me.role, "jobs.viewAll")) return <ManagerOverview data={q.data as ManagerData} tz={me.timeZone} />;
  const d = q.data as StaffOverview;
  const proofreader = me.role === "proofreader";

  const comments = (n: number) => (n ? `, ${n} open comment${n === 1 ? "" : "s"}` : "");
  const table = (items: WorkItem[], note: (w: WorkItem) => string, empty: string) => <JobTable jobs={items.map((w) => w.job)} notes={Object.fromEntries(items.map((w) => [w.job.id, note(w)]))} tab="proof" staff tz={me.timeZone} empty={empty} />;
  const toCheck = (
    <Panel title="Proofs to check" flush>
      {table(d.toCheck, (w) => `Proof v${w.version}, uploaded ${fmtRelative(w.uploadedAt)}`, "No proofs waiting to be checked.")}
    </Panel>
  );
  const returned = (
    <Panel title="Returned by the internal check" flush>
      {table(d.returned, (w) => `Proof v${w.version}${comments(w.openComments)}`, "Nothing returned.")}
    </Panel>
  );
  const mine = (
    <Panel title="My work" flush action={<span className="text-xs text-muted">By due date</span>}>
      <JobTable jobs={d.myQueue} staff tz={me.timeZone} empty="Nothing assigned to you." />
    </Panel>
  );
  const changes = (
    <Panel title="Changes requested by clients" flush>
      {table(d.changesRequested, (w) => `Proof v${w.version}${comments(w.openComments)}`, "No open change requests.")}
    </Panel>
  );

  return (
    <>
      <PageHeader crumb="Viora studio" title={`${greeting()}, ${first}`} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {proofreader ? (
          <StatTile label="To check" value={d.toCheck.length} hint="Proofs waiting for you" />
        ) : (
          <StatTile label="To fix" value={d.returned.length + d.changesRequested.length} hint="Returned or changes requested" />
        )}
        <StatTile label="Due in 48 hours" value={d.counts.dueIn48h} />
        <StatTile label="Awaiting client" value={d.counts.awaitingClient} hint="Proofs out for review" />
        <StatTile label="Overdue" value={d.counts.overdue} tone={d.counts.overdue ? "danger" : "default"} hint={d.counts.overdue ? "Needs attention" : "All on track"} />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:col-span-2">
          {proofreader ? (
            <>
              {toCheck}
              {mine}
            </>
          ) : (
            <>
              {returned}
              {changes}
              {mine}
            </>
          )}
        </div>
        <Panel title="Recent activity">
          <ActivityFeed items={d.activity} />
        </Panel>
      </div>
    </>
  );
}
