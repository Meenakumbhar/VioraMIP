import { useJobs, useMe } from "../api.ts";
import { JobTable } from "../components/JobTable.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";

/** New requests waiting for an owner or admin to assign them. */
export default function Queue() {
  const me = useMe();
  const incoming = useJobs({ status: ["submitted"] });
  return (
    <>
      <PageHeader title="Queue" crumb="New requests to assign" />
      <Panel flush>{incoming.isPending ? <Loading /> : incoming.isError ? <ErrorState error={incoming.error} retry={incoming.refetch} /> : <JobTable jobs={incoming.data.items} staff tz={me.timeZone} empty="No new requests." />}</Panel>
    </>
  );
}
