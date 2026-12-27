import { useAllFiles, useMe } from "../api.ts";
import { FileTable } from "../components/FileTable.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";

/** D9 Files: delivered (final) files across all visible jobs. */
export default function Files() {
  const me = useMe();
  const q = useAllFiles();
  return (
    <>
      <PageHeader title="Files" crumb="Final files you can download" />
      <Panel flush>
        {q.isPending ? (
          <Loading />
        ) : q.isError ? (
          <ErrorState error={q.error} retry={q.refetch} />
        ) : !q.data.items.length ? (
          <Empty title="No files to download yet">Final files appear here once the Viora team marks a job as printing or delivered.</Empty>
        ) : (
          <FileTable files={q.data.items} tz={me.timeZone} />
        )}
      </Panel>
    </>
  );
}
