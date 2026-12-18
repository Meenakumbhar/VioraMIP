import { Link } from "@tanstack/react-router";
import { useMarkRead, useNotifications } from "../api.ts";
import { Button } from "../components/ui/Button.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { Empty, ErrorState, Loading, PageHeader } from "../components/ui/States.tsx";
import { fmtRelative } from "../lib/format.ts";

export default function Notifications() {
  const q = useNotifications();
  const read = useMarkRead();
  return (
    <>
      <PageHeader
        title="Notifications"
        action={
          !!q.data?.unreadCount && (
            <Button variant="secondary" size="sm" onClick={() => read.mutate({ all: true })} loading={read.isPending}>
              Mark all as read
            </Button>
          )
        }
      />
      <Panel flush>
        {q.isPending ? (
          <Loading />
        ) : q.isError ? (
          <ErrorState error={q.error} retry={q.refetch} />
        ) : !q.data.items.length ? (
          <Empty title="You're all caught up" />
        ) : (
          <ul className="divide-y divide-rule">
            {q.data.items.map((n) => (
              <li key={n.id} className={`flex items-center gap-3 px-5 py-4 ${n.readAt ? "" : "bg-blue-50/60"}`}>
                <span className={`size-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-blue"}`} aria-hidden="true" />
                <Link to="/jobs/$jobId" params={{ jobId: n.jobId }} onClick={() => !n.readAt && read.mutate({ ids: [n.id] })} className={`flex-1 text-small hover:underline ${n.readAt ? "text-charcoal" : "font-semibold text-navy"}`}>
                  {n.title}
                  {!n.readAt && <span className="sr-only"> (unread)</span>}
                </Link>
                <time dateTime={n.at} className="text-xs whitespace-nowrap text-muted">
                  {fmtRelative(n.at)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
