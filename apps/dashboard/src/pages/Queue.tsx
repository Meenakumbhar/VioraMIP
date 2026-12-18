import { useJobs, useMe } from "../api.ts";
import { JobTable } from "../components/JobTable.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";

/** Staff: incoming requests (submitted + scoping) to triage. */
export default function Queue() {
  const me = useMe();
  const incoming = useJobs({ status: ["submitted"] });
  const scoping = useJobs({ status: ["scoping"] });
  const table = (q: typeof incoming, empty: string) => (q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={q.refetch} /> : <JobTable jobs={q.data.items} staff tz={me.timeZone} empty={empty} />);
  return (
    <>
      <PageHeader title="Queue" crumb="Incoming requests to triage" />
      <div className="grid gap-6">
        <Panel title="New requests — review and set scope" flush>
          {table(incoming, "No new requests.")}
        </Panel>
        <Panel title="Scoping — waiting on scope or client acceptance" flush>
          {table(scoping, "Nothing in scoping.")}
        </Panel>
      </div>
    </>
  );
}
