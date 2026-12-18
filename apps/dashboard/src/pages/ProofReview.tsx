import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent, type MouseEvent } from "react";
import { useAddComment, useComments, useDecision, useJob, useMe, useProof, useProofs, useResolveComment } from "../api.ts";
import { Button } from "../components/ui/Button.tsx";
import { Dialog } from "../components/ui/Dialog.tsx";
import { TextArea } from "../components/ui/Field.tsx";
import { ErrorState, FormError, Loading } from "../components/ui/States.tsx";
import { StatusBadge } from "../components/ui/StatusBadge.tsx";
import { fmtRelative } from "../lib/format.ts";

const route = getRouteApi("/authed/jobs/$jobId/proofs/$proofId");

/** D6 Proof review: click the page to pin a comment, then approve or request changes. */
export default function ProofReview() {
  const { jobId, proofId } = route.useParams();
  const me = useMe();
  const navigate = useNavigate();
  const job = useJob(jobId);
  const proof = useProof(proofId);
  const versions = useProofs(jobId);
  const comments = useComments(proofId);
  const add = useAddComment(proofId);
  const resolve = useResolveComment();
  const decide = useDecision(proofId);

  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null);
  const [text, setText] = useState("");
  const [dialog, setDialog] = useState<"approve" | "changes" | null>(null);
  const [note, setNote] = useState("");
  const [active, setActive] = useState<string | null>(null);

  if (job.isPending || proof.isPending) return <Loading />;
  if (job.isError) return <ErrorState error={job.error} retry={job.refetch} />;
  if (proof.isError) return <ErrorState error={proof.error} retry={proof.refetch} />;
  const j = job.data;
  const p = proof.data;
  const list = comments.data?.items ?? [];
  const isClient = me.role === "client";
  const open = !p.decision; // comments allowed until a decision is made
  const canDecide = isClient && open && j.status === "proof_ready";
  const current = p.pages[page - 1]!;
  const numbered = list.map((c, i) => ({ ...c, n: i + 1 }));
  const onPage = numbered.filter((c) => c.page === page && c.x !== undefined);
  const atLimit = j.revisions.used >= j.revisions.allowed;

  function place(e: MouseEvent<HTMLDivElement>) {
    if (!open) return;
    const r = e.currentTarget.getBoundingClientRect();
    setPin({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
    document.getElementById("comment-box")?.focus();
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await add.mutateAsync({ body: text.trim(), page, ...(pin ?? {}) });
    setText("");
    setPin(null);
  }
  async function decideNow(decision: "approve" | "request_changes") {
    await decide.mutateAsync({ decision, ...(note.trim() ? { note: note.trim() } : {}) });
    setDialog(null);
    navigate({ to: "/jobs/$jobId", params: { jobId } });
  }

  return (
    <div className="flex h-svh flex-col bg-offwhite">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule bg-white px-4 py-3">
        <Link to="/jobs/$jobId" params={{ jobId }} search={{ tab: "proofs" }} className="text-small font-semibold text-blue hover:underline">
          ← Back to job
        </Link>
        <h1 className="font-bold text-navy">
          Proof v{p.version} · {j.number}
        </h1>
        <StatusBadge status={j.status} />
        {versions.data && versions.data.items.length > 1 && (
          <label className="text-small">
            <span className="sr-only">Version</span>
            <select value={p.id} onChange={(e) => navigate({ to: "/jobs/$jobId/proofs/$proofId", params: { jobId, proofId: e.target.value } })} className="h-9 rounded-sm border border-input-border bg-white px-2">
              {versions.data.items.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.version}
                  {v.decision ? (v.decision.value === "approved" ? " · approved" : " · changes requested") : " · latest"}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="ml-auto flex items-center gap-2 text-small">
          <span className="text-muted">
            Page {page} / {p.pageCount}
          </span>
          <Button size="sm" variant="secondary" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} aria-label="Zoom out">
            −
          </Button>
          <span className="w-12 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
          <Button size="sm" variant="secondary" onClick={() => setZoom((z) => Math.min(2, z + 0.25))} aria-label="Zoom in">
            +
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <nav aria-label="Pages" className="hidden w-28 shrink-0 overflow-y-auto border-r border-rule bg-white p-3 lg:block">
          <ol className="grid gap-3">
            {p.pages.map((pg) => (
              <li key={pg.number}>
                <button type="button" onClick={() => setPage(pg.number)} aria-current={pg.number === page ? "page" : undefined} className="w-full rounded-sm border-2 border-transparent p-0.5 aria-[current=page]:border-blue">
                  <img src={pg.previewUrl} alt="" className="w-full" />
                  <span className="text-xs text-muted">Page {pg.number}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <section className="min-w-0 flex-1 overflow-auto p-6" aria-label={`Page ${page}`}>
          <div className="mx-auto" style={{ width: `${Math.round(560 * zoom)}px` }}>
            <div className={`relative shadow-2 ${open ? "cursor-crosshair" : ""}`} onClick={place}>
              <img src={current.previewUrl} alt={`Proof v${p.version}, page ${page}`} className="block w-full select-none" draggable={false} />
              {onPage.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActive(c.id);
                    document.getElementById(`c-${c.id}`)?.scrollIntoView({ block: "nearest" });
                  }}
                  className={`absolute grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-xs font-bold text-white ring-2 ring-white ${c.resolved ? "bg-success" : "bg-blue"} ${active === c.id ? "scale-125" : ""}`}
                  style={{ left: `${c.x! * 100}%`, top: `${c.y! * 100}%` }}
                  aria-label={`Comment ${c.n}: ${c.body}`}
                >
                  {c.n}
                </button>
              ))}
              {pin && <span className="absolute size-7 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full border-2 border-dashed border-blue bg-blue/20" style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }} aria-hidden="true" />}
            </div>
            <div className="mt-4 flex justify-between lg:hidden">
              <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>
                ← Prev
              </Button>
              <Button size="sm" variant="secondary" disabled={page === p.pageCount} onClick={() => setPage(page + 1)}>
                Next →
              </Button>
            </div>
          </div>
        </section>

        <aside className="flex max-h-[45svh] shrink-0 flex-col border-t border-rule bg-white lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l" aria-label="Comments">
          {commentPanel()}
        </aside>
      </div>

      {(canDecide || p.decision) && (
        <footer className="flex flex-wrap items-center gap-3 border-t border-rule bg-white px-4 py-3">
          {p.decision ? (
            <p className={`text-small font-semibold ${p.decision.value === "approved" ? "text-success" : "text-warning"}`}>
              {p.decision.value === "approved" ? "✓ Approved" : "Changes requested"} by {p.decision.by.name} {fmtRelative(p.decision.at)}
              {p.decision.note && ` — “${p.decision.note}”`}
            </p>
          ) : (
            <>
              <p className="text-small text-muted">
                Revisions used <b className="text-navy">{j.revisions.used} of {j.revisions.allowed}</b>
              </p>
              <div className="ml-auto flex gap-3">
                <Button variant="secondary" onClick={() => setDialog("changes")}>
                  Request changes
                </Button>
                <Button variant="success" onClick={() => setDialog("approve")}>
                  ✓ Approve proof
                </Button>
              </div>
            </>
          )}
        </footer>
      )}

      <Dialog
        open={dialog === "approve"}
        onClose={() => setDialog(null)}
        title={`Approve proof v${p.version}?`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Not yet
            </Button>
            <Button variant="success" loading={decide.isPending} onClick={() => decideNow("approve")}>
              Approve
            </Button>
          </>
        }
      >
        <p>Approving confirms this version is final for handover. The studio will prepare your final files.</p>
        <TextArea className="mt-4" label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <FormError error={decide.error} />
      </Dialog>
      <Dialog
        open={dialog === "changes"}
        onClose={() => setDialog(null)}
        title="Request changes"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Back
            </Button>
            <Button loading={decide.isPending} disabled={atLimit} onClick={() => decideNow("request_changes")}>
              Send to studio
            </Button>
          </>
        }
      >
        {atLimit ? (
          <p className="rounded-sm bg-warning-50 p-3 font-semibold text-warning">
            All {j.revisions.allowed} revision rounds in your scope have been used. Message the team on the job to extend the scope.
          </p>
        ) : (
          <>
            <p>
              This uses revision round {j.revisions.used + 1} of {j.revisions.allowed}. You have {list.length} comment{list.length === 1 ? "" : "s"} on this proof.
            </p>
            <TextArea className="mt-4" label={list.length ? "Overall note (optional)" : "Describe the changes"} required={!list.length} value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
          </>
        )}
        <FormError error={decide.error} />
      </Dialog>
    </div>
  );

  // A render function, not a component: a nested component would remount (and drop focus) on every keystroke.
  function commentPanel() {
    return (
      <>
        <div className="border-b border-rule px-4 py-3">
          <h2 className="font-semibold text-navy">Comments ({list.length})</h2>
          {open && <p className="text-xs text-muted">Click the page to pin a comment, or add a general one below.</p>}
        </div>
        <ol className="flex-1 divide-y divide-rule overflow-y-auto">
          {numbered.map((c) => (
            <li key={c.id} id={`c-${c.id}`} className={`px-4 py-3 text-small ${active === c.id ? "bg-blue-50" : ""}`}>
              <button
                type="button"
                className="w-full text-left"
                onClick={() => {
                  setActive(c.id);
                  if (c.page) setPage(c.page);
                }}
              >
                <span className={`mr-2 inline-grid size-5 place-items-center rounded-full text-[0.625rem] font-bold text-white ${c.resolved ? "bg-success" : "bg-blue"}`}>{c.n}</span>
                <b className="font-semibold text-navy">{c.author.name}</b>
                <span className="text-xs text-muted"> · {c.page ? `page ${c.page}` : "general"} · {fmtRelative(c.createdAt)}</span>
                <span className="mt-1 block">{c.body}</span>
              </button>
              {!isClient && (
                <label className="mt-1.5 inline-flex items-center gap-2 text-xs text-muted">
                  <input type="checkbox" className="accent-success" checked={c.resolved} onChange={(e) => resolve.mutate({ id: c.id, resolved: e.target.checked })} />
                  Resolved
                </label>
              )}
            </li>
          ))}
          {!list.length && <li className="p-4 text-small text-muted">No comments on this proof.</li>}
        </ol>
        {open && (
          <form onSubmit={submit} className="grid gap-2 border-t border-rule p-4">
            <label htmlFor="comment-box" className="text-small font-semibold text-navy">
              {pin ? `Pinned comment on page ${page}` : "General comment"}
            </label>
            <textarea id="comment-box" value={text} onChange={(e) => setText(e.target.value)} rows={3} className="w-full rounded-sm border border-input-border px-3 py-2 text-small focus-visible:outline-2 focus-visible:outline-blue" placeholder="Describe the change…" />
            <FormError error={add.error} />
            <div className="flex justify-between gap-2">
              {pin ? (
                <Button size="sm" variant="ghost" onClick={() => setPin(null)}>
                  Remove pin
                </Button>
              ) : (
                <span />
              )}
              <Button size="sm" type="submit" loading={add.isPending} disabled={!text.trim()}>
                Add comment
              </Button>
            </div>
          </form>
        )}
      </>
    );
  }
}
