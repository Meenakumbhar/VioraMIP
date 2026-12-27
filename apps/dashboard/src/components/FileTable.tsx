import { Link } from "@tanstack/react-router";
import type { FileRef } from "@viora/contracts";
import type { FileWithJob } from "../api.ts";
import { fmtDate, fmtSize } from "../lib/format.ts";
import { downloadFile } from "../lib/http.ts";

const KIND: Record<FileRef["kind"], string> = { brief_asset: "From the client", proof: "Proof", deliverable: "Final file", attachment: "Attachment" };

/** Files across jobs. `kinds` adds what each file is, for lists that aren't only final files. */
export function FileTable({ files, tz, kinds = false }: { files: FileWithJob[]; tz: string; kinds?: boolean }) {
  return (
    <table className="w-full text-left text-small">
      <thead className="bg-offwhite text-xs tracking-wide text-muted uppercase">
        <tr>
          <th className="px-5 py-3 font-semibold">File</th>
          <th className="hidden px-5 py-3 font-semibold md:table-cell">Job</th>
          {kinds && <th className="hidden px-5 py-3 font-semibold sm:table-cell">Kind</th>}
          <th className="hidden px-5 py-3 font-semibold sm:table-cell">Size</th>
          <th className="hidden px-5 py-3 font-semibold md:table-cell">{kinds ? "Added" : "Delivered"}</th>
          <th className="px-5 py-3">
            <span className="sr-only">Download</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {files.map((f) => (
          <tr key={f.id} className="border-t border-rule">
            <td className="px-5 py-3.5 font-semibold break-all text-navy">{f.name}</td>
            <td className="hidden px-5 py-3.5 md:table-cell">
              <Link to="/jobs/$jobId" params={{ jobId: f.job.id }} className="text-blue hover:underline">
                {f.job.number}
              </Link>{" "}
              <span className="text-muted">{f.job.title}</span>
            </td>
            {kinds && <td className="hidden px-5 py-3.5 whitespace-nowrap sm:table-cell">{KIND[f.kind]}</td>}
            <td className="hidden px-5 py-3.5 text-muted sm:table-cell">{fmtSize(f.sizeBytes)}</td>
            <td className="hidden px-5 py-3.5 text-muted md:table-cell">{fmtDate(f.uploadedAt, tz)}</td>
            <td className="px-5 py-3.5 text-right">
              <button type="button" onClick={() => downloadFile(f.id)} className="font-semibold text-blue hover:underline">
                Download<span className="sr-only"> {f.name}</span>
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
