import { Link } from "@tanstack/react-router";
import type { JobSummary } from "@viora/contracts";
import { fmtDate, fmtRelative, isOverdue } from "../lib/format.ts";
import { Avatar } from "./ui/Panel.tsx";
import { StatusBadge } from "./ui/StatusBadge.tsx";
import { Empty } from "./ui/States.tsx";

/** Jobs as a table on desktop, stacked cards on mobile. */
export function JobTable({ jobs, staff = false, tz, empty = "No jobs yet" }: { jobs: JobSummary[]; staff?: boolean; tz: string; empty?: string }) {
  if (!jobs.length) return <Empty title={empty} />;
  const due = (j: JobSummary) => (
    <span className={isOverdue(j.dueAt, j.status) ? "font-semibold text-danger" : ""}>
      {fmtDate(j.dueAt, tz)}
      {isOverdue(j.dueAt, j.status) && " · overdue"}
    </span>
  );
  return (
    <>
      <table className="hidden w-full text-left text-small md:table">
        <thead className="bg-offwhite text-xs tracking-wide text-muted uppercase">
          <tr>
            <th className="px-5 py-3 font-semibold">Job</th>
            <th className="px-5 py-3 font-semibold">Title</th>
            {staff && <th className="px-5 py-3 font-semibold">Client</th>}
            <th className="px-5 py-3 font-semibold">Status</th>
            <th className="px-5 py-3 font-semibold">Due</th>
            {staff && <th className="px-5 py-3 font-semibold">Assignee</th>}
            <th className="px-5 py-3 font-semibold">Updated</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.id} className="border-t border-rule hover:bg-offwhite/60">
              <td className="px-5 py-3.5 font-semibold whitespace-nowrap text-muted tabular-nums">{j.number}</td>
              <td className="px-5 py-3.5">
                <Link to="/jobs/$jobId" params={{ jobId: j.id }} className="font-semibold text-navy hover:text-blue hover:underline">
                  {j.title}
                </Link>
                <div className="text-xs text-muted">
                  {j.service.name}
                  {j.priority === "urgent" && <span className="ml-2 font-semibold text-danger">Urgent</span>}
                </div>
              </td>
              {staff && <td className="px-5 py-3.5">{j.organisation.name}</td>}
              <td className="px-5 py-3.5">
                <StatusBadge status={j.status} />
              </td>
              <td className="px-5 py-3.5 whitespace-nowrap">{due(j)}</td>
              {staff && (
                <td className="px-5 py-3.5">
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
              <td className="px-5 py-3.5 whitespace-nowrap text-muted">{fmtRelative(j.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-rule md:hidden">
        {jobs.map((j) => (
          <li key={j.id}>
            <Link to="/jobs/$jobId" params={{ jobId: j.id }} className="block p-4 hover:bg-offwhite">
              <div className="flex items-start justify-between gap-3">
                <span className="font-semibold text-navy">{j.title}</span>
                <StatusBadge status={j.status} />
              </div>
              <p className="mt-1 text-xs text-muted">
                {j.number} · {staff ? `${j.organisation.name} · ` : ""}Due {due(j)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
