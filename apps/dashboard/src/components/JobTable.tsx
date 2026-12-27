import { Link } from "@tanstack/react-router";
import type { JobSummary } from "@viora/contracts";
import { fmtDate, fmtRelative, isOverdue } from "../lib/format.ts";
import { Avatar } from "./ui/Panel.tsx";
import { StatusBadge } from "./ui/StatusBadge.tsx";
import { Empty } from "./ui/States.tsx";

/** Jobs as a table on desktop, stacked cards on mobile. `notes`: an extra line per job; `tab`: the job page tab to open; `oneClient`: leave the client out, the page already says it. */
export function JobTable({ jobs, staff = false, oneClient = false, tz, empty = "No jobs yet", notes, tab }: { jobs: JobSummary[]; staff?: boolean; oneClient?: boolean; tz: string; empty?: string; notes?: Record<string, string>; tab?: string }) {
  if (!jobs.length) return <Empty title={empty} />;
  const due = (j: JobSummary) => (
    <span className={isOverdue(j.dueAt, j.status) ? "font-semibold text-danger" : ""}>
      {fmtDate(j.dueAt, tz)}
      {isOverdue(j.dueAt, j.status) && <span className="md:block"><span className="md:sr-only"> · </span>overdue</span>}
    </span>
  );
  return (
    <>
      <div className="@container hidden overflow-x-auto md:block">
      <table className="w-full text-left text-small">
        <thead className="bg-offwhite text-xs tracking-wide text-muted uppercase">
          <tr>
            <th className="px-3 first:pl-5 last:pr-5 py-3 font-semibold">Job</th>
            <th className="px-3 first:pl-5 last:pr-5 py-3 font-semibold">Title</th>
            {staff && !oneClient && <th className="px-3 first:pl-5 last:pr-5 py-3 font-semibold">Client</th>}
            <th className="px-3 first:pl-5 last:pr-5 py-3 font-semibold">Status</th>
            <th className="px-3 first:pl-5 last:pr-5 py-3 font-semibold">Due</th>
            {staff && <th className="px-3 first:pl-5 last:pr-5 py-3 font-semibold">Designer</th>}
            <th className="hidden px-3 py-3 font-semibold last:pr-5 @3xl:table-cell">Updated</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.id} className="border-t border-rule hover:bg-offwhite/60">
              <td className="px-3 first:pl-5 last:pr-5 py-3.5 font-semibold whitespace-nowrap text-muted tabular-nums">{j.number}</td>
              <td className="px-3 first:pl-5 last:pr-5 py-3.5">
                <Link to="/jobs/$jobId" params={{ jobId: j.id }} search={tab ? { tab } : {}} className="font-semibold text-navy hover:text-blue hover:underline">
                  {j.title}
                </Link>
                <div className="text-xs text-muted">
                  {j.service.name}
                  {j.priority === "urgent" && <span className="ml-2 font-semibold text-danger">Urgent</span>}
                </div>
                {notes?.[j.id] && <div className="mt-1 text-xs font-semibold text-warning">{notes[j.id]}</div>}
              </td>
              {staff && !oneClient && <td className="px-3 first:pl-5 last:pr-5 py-3.5">{j.organisation.name}</td>}
              <td className="px-3 first:pl-5 last:pr-5 py-3.5">
                <StatusBadge status={j.status} client={!staff} />
              </td>
              <td className="px-3 first:pl-5 last:pr-5 py-3.5 whitespace-nowrap">{due(j)}</td>
              {staff && (
                <td className="px-3 first:pl-5 last:pr-5 py-3.5">
                  {j.assignee ? (
                    <span className="inline-flex items-center gap-2">
                      <Avatar name={j.assignee.name} size="sm" />
                      {j.assignee.name.split(" ")[0]}
                    </span>
                  ) : (
                    <span className="text-muted">Unassigned</span>
                  )}
                </td>
              )}
              <td className="hidden px-3 py-3.5 whitespace-nowrap text-muted last:pr-5 @3xl:table-cell">{fmtRelative(j.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <ul className="divide-y divide-rule md:hidden">
        {jobs.map((j) => (
          <li key={j.id}>
            <Link to="/jobs/$jobId" params={{ jobId: j.id }} search={tab ? { tab } : {}} className="block p-4 hover:bg-offwhite">
              <div className="flex items-start justify-between gap-3">
                <span className="font-semibold text-navy">{j.title}</span>
                <StatusBadge status={j.status} client={!staff} />
              </div>
              <p className="mt-1 text-xs text-muted">
                {j.number} · {staff && !oneClient ? `${j.organisation.name} · ` : ""}Due {due(j)}
              </p>
              {notes?.[j.id] && <p className="mt-1 text-xs font-semibold text-warning">{notes[j.id]}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
