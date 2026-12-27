import { Link } from "@tanstack/react-router";
import { can, type JobStatus, type JobSummary } from "@viora/contracts";
import { useState } from "react";
import { useJobs, useMe, useMoveJob } from "../api.ts";
import { Avatar } from "../components/ui/Panel.tsx";
import { ErrorState, FormError, Loading, PageHeader } from "../components/ui/States.tsx";
import { STATUS_LABEL } from "../components/ui/StatusBadge.tsx";
import { fmtDate, isOverdue } from "../lib/format.ts";

const COLUMNS: JobStatus[] = ["submitted", "in_design", "internal_check", "proof_ready", "changes_requested", "approved", "printing"];
/** Moves the studio can make directly; the rest happen through actions (assign the job, upload a proof, client decision). */
const MOVES: Partial<Record<JobStatus, JobStatus[]>> = { changes_requested: ["in_design"], approved: ["printing", "delivered"], printing: ["delivered"] };

/** D7 Board: drag a card between columns, or use its "Move to" menu (keyboard alternative). */
export default function Board() {
  const me = useMe();
  const q = useJobs({ status: COLUMNS });
  const move = useMoveJob();
  const [over, setOver] = useState<JobStatus | null>(null);

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={q.refetch} />;
  const by = (s: JobStatus) => q.data.items.filter((j) => j.status === s).sort((a, b) => a.dueAt.localeCompare(b.dueAt));

  // Designers can only pick returned work back up; the other moves are job management.
  const moves = (s: JobStatus) => (s === "changes_requested" || can(me.role, "jobs.manage") ? MOVES[s] : undefined);

  const card = (j: JobSummary) => (
    <li
      key={j.id}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", j.id)}
      className="cursor-grab rounded-md border border-rule bg-white p-3 text-small shadow-1 active:cursor-grabbing"
    >
      <p className="text-xs text-muted">
        {j.number} · {j.organisation.name}
      </p>
      <Link to="/jobs/$jobId" params={{ jobId: j.id }} className="mt-1 block font-semibold text-navy hover:text-blue hover:underline">
        {j.title}
      </Link>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className={`text-xs ${isOverdue(j.dueAt, j.status) ? "font-semibold text-danger" : "text-muted"}`}>Due {fmtDate(j.dueAt, me.timeZone)}</span>
        {j.assignee ? <Avatar name={j.assignee.name} size="sm" /> : <span className="text-xs text-muted">Unassigned</span>}
      </div>
      {moves(j.status) && (
        <label className="mt-2 block text-xs">
          <span className="sr-only">Move {j.number} to</span>
          <select value="" onChange={(e) => e.target.value && move.mutate({ id: j.id, status: e.target.value as JobStatus })} className="h-8 w-full rounded-sm border border-rule bg-offwhite px-2">
            <option value="">Move to…</option>
            {moves(j.status)!.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      )}
    </li>
  );

  return (
    <>
      <PageHeader title="Board" crumb="Active jobs by stage" />
      <div className="mb-3">
        <FormError error={move.error} />
      </div>
      <div className="flex gap-4 overflow-x-auto pb-4">
        {COLUMNS.map((s) => (
          <section
            key={s}
            aria-label={STATUS_LABEL[s]}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(s);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const id = e.dataTransfer.getData("text/plain");
              const j = q.data.items.find((x) => x.id === id);
              if (j && j.status !== s) move.mutate({ id, status: s });
            }}
            className={`w-72 shrink-0 rounded-md p-3 ${over === s ? "bg-blue-50 ring-2 ring-blue" : "bg-rule/40"}`}
          >
            <h2 className="mb-3 flex items-center justify-between text-small font-semibold text-navy">
              {STATUS_LABEL[s]}
              <span className="rounded-pill bg-white px-2 text-xs text-muted">{by(s).length}</span>
            </h2>
            <ul className="grid gap-2.5">{by(s).map(card)}</ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-muted">Assigning, proofs and approvals move jobs automatically. Drag only works for moves the studio can make directly; other moves explain what's needed.</p>
    </>
  );
}
