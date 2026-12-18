import { Link } from "@tanstack/react-router";
import type { ActivityEvent } from "@viora/contracts";
import { fmtRelative } from "../lib/format.ts";
import { Avatar } from "./ui/Panel.tsx";
import { Empty } from "./ui/States.tsx";

export function ActivityFeed({ items, showJob = true }: { items: ActivityEvent[]; showJob?: boolean }) {
  if (!items.length) return <Empty title="No activity yet" />;
  return (
    <ol className="grid gap-4">
      {items.map((a) => (
        <li key={a.id} className="flex gap-3 text-small">
          <Avatar name={a.actor.name} size="sm" />
          <div>
            <p>
              <b className="font-semibold text-navy">{a.actor.name}</b> {a.text}
              {showJob && (
                <>
                  {" "}
                  on{" "}
                  <Link to="/jobs/$jobId" params={{ jobId: a.jobId }} className="font-semibold text-blue hover:underline">
                    {a.jobNumber}
                  </Link>
                </>
              )}
            </p>
            <p className="text-xs text-muted">
              <time dateTime={a.at}>{fmtRelative(a.at)}</time>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
