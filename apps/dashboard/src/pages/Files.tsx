import { Link } from "@tanstack/react-router";
import { useAllFiles, useMe } from "../api.ts";
import { Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";
import { downloadFile } from "../lib/http.ts";
import { fmtDate, fmtSize } from "../lib/format.ts";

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
          <table className="w-full text-left text-small">
            <thead className="bg-offwhite text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-5 py-3 font-semibold">File</th>
                <th className="hidden px-5 py-3 font-semibold md:table-cell">Job</th>
                <th className="hidden px-5 py-3 font-semibold sm:table-cell">Size</th>
                <th className="hidden px-5 py-3 font-semibold md:table-cell">Delivered</th>
                <th className="px-5 py-3">
                  <span className="sr-only">Download</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {q.data.items.map((f) => (
                <tr key={f.id} className="border-t border-rule">
                  <td className="px-5 py-3.5 font-semibold text-navy">{f.name}</td>
                  <td className="hidden px-5 py-3.5 md:table-cell">
                    <Link to="/jobs/$jobId" params={{ jobId: f.job.id }} className="text-blue hover:underline">
                      {f.job.number}
                    </Link>{" "}
                    <span className="text-muted">{f.job.title}</span>
                  </td>
                  <td className="hidden px-5 py-3.5 text-muted sm:table-cell">{fmtSize(f.sizeBytes)}</td>
                  <td className="hidden px-5 py-3.5 text-muted md:table-cell">{fmtDate(f.uploadedAt, me.timeZone)}</td>
                  <td className="px-5 py-3.5 text-right">
                    <button type="button" onClick={() => downloadFile(f.id)} className="font-semibold text-blue hover:underline">
                      Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}
