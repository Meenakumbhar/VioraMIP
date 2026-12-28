import { Link } from "@tanstack/react-router";
import { can, type Job, type Proof, type ProofCheckRequest, type ProofComment } from "@viora/contracts";
import { useState, type FormEvent, type MouseEvent } from "react";
import { useAddComment, useCheckProof, useComments, useDecision, useMakePictures, useMe, useResolveComment } from "../api.ts";
import { downloadFile } from "../lib/http.ts";
import { fmtRelative } from "../lib/format.ts";
import { Button } from "./ui/Button.tsx";
import { Dialog } from "./ui/Dialog.tsx";
import { TextArea } from "./ui/Field.tsx";
import { Icon } from "./ui/Icon.tsx";
import { FormError } from "./ui/States.tsx";

type Thread = ProofComment & { n: number; replies: ProofComment[]; from: Proof };

/** Returned proofs share a version with their replacement, so the studio sees them as drafts. Clients never see them. */
export const versionName = (p: Proof) => `v${p.version}${p.check?.status === "returned" ? ` draft ${p.attempt}` : ""}`;

/** Top-level comments with their replies. Older versions' come first, so numbers never shift as new ones are added. */
function threads(sources: [Proof | undefined, ProofComment[] | undefined][]): Thread[] {
  const all = sources.flatMap(([from, items]) => (from ? (items ?? []).map((c) => ({ ...c, from })) : []));
  return all.filter((c) => !c.parentId).map((c, i) => ({ ...c, n: i + 1, replies: all.filter((r) => r.parentId === c.id) }));
}

const seg = "inline-flex h-9 items-center gap-2 px-3 text-small text-charcoal hover:bg-offwhite aria-[current=true]:bg-navy aria-[current=true]:font-semibold aria-[current=true]:text-white aria-pressed:bg-navy aria-pressed:text-white disabled:opacity-40";
const group = "flex divide-x divide-rule overflow-hidden rounded-md border border-rule bg-white";

/** Page thumbnails, the page with numbered pins, and the comment rail. `proofs` is newest first. */
export function ProofViewer({ j, proofs, proof: p }: { j: Job; proofs: Proof[]; proof: Proof }) {
  const me = useMe();
  const older = proofs.slice(proofs.indexOf(p) + 1);
  const previous = older[0];
  // After a return, the previous one is a draft: the client's own comments are on the version they last saw.
  const lastSeen = previous?.check?.status === "returned" ? older.find((x) => x.check?.status !== "returned") : undefined;
  const comments = useComments(p.id);
  const earlier = useComments(previous?.id);
  const seen = useComments(lastSeen?.id);
  const add = useAddComment(p.id);
  const resolve = useResolveComment();

  const [wanted, setPage] = useState(1);
  const page = Math.min(wanted, p.pageCount); // versions can differ in length
  const [zoom, setZoom] = useState(1);
  const [comparing, setCompare] = useState(false);
  const compare = comparing && !!previous;
  const [composing, setComposing] = useState(false);
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null);
  const [text, setText] = useState("");
  const [active, setActive] = useState<string | null>(null);

  const list = threads([
    [lastSeen, seen.data?.items],
    [previous, earlier.data?.items],
    [p, comments.data?.items],
  ]);
  const openCount = list.filter((c) => !c.resolved).length;
  const checking = p.check?.status === "waiting"; // comments now are for the designer, not the client
  // Comments close with the client's decision, or when the check returns the proof.
  const canComment = checking ? can(me.role, "proofs.check") || can(me.role, "proofs.comment") : !p.decision && p.check?.status !== "returned" && can(me.role, "proofs.comment");
  const current = p.pages[page - 1]; // none until page pictures are made
  const onPage = list.filter((c) => c.page === page && c.x !== undefined);

  function goTo(n: number) {
    setPage(n);
    setPin(null);
  }
  function place(e: MouseEvent<HTMLDivElement>) {
    if (!canComment) return;
    const r = e.currentTarget.getBoundingClientRect();
    setPin({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
    setComposing(true);
  }
  function closeComposer() {
    setComposing(false);
    setPin(null);
    setText("");
    add.reset();
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (text.trim()) add.mutate({ body: text.trim(), page, ...(pin ?? {}) }, { onSuccess: closeComposer });
  }

  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[6.5rem_minmax(0,1fr)_18rem] xl:grid-cols-[6.5rem_minmax(0,1fr)_21rem]">
      <nav aria-label="Pages" className="border-r border-rule bg-[#eef1f4] max-lg:hidden">
        <ol className="sticky top-14 grid max-h-[calc(100svh-3.5rem)] gap-3 overflow-y-auto p-3">
          {p.pages.map((pg) => (
            <li key={pg.number}>
              <button type="button" onClick={() => goTo(pg.number)} aria-current={pg.number === page ? "page" : undefined} className="group block w-full text-center text-xs text-muted" aria-label={`Page ${pg.number}`}>
                <img src={pg.thumbUrl} alt="" loading="lazy" width={pg.width} height={pg.height} className="h-auto w-full border border-rule bg-white group-aria-[current=page]:outline-2 group-aria-[current=page]:outline-blue" />
                <span className="mt-1 block tabular-nums">{pg.number}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section className="min-w-0 bg-[#dde2ea] pb-8" aria-label={`Proof v${p.version}, page ${page}`}>
        <div className="z-10 flex xl:sticky xl:top-14 flex-wrap items-center justify-between gap-2 bg-[#dde2ea] p-4">
          <div className={group}>
            {[...proofs].reverse().map((v) => (
              <Link key={v.id} to="/jobs/$jobId" params={{ jobId: j.id }} search={{ tab: "proof", proof: v.id }} replace resetScroll={false} onClick={closeComposer} aria-current={v.id === p.id ? "true" : undefined} className={seg}>
                {versionName(v)}
              </Link>
            ))}
            {previous && (
              <button type="button" aria-pressed={compare} onClick={() => setCompare(!comparing)} className={seg}>
                <Icon name="compare" className="size-4" />
                Compare
              </button>
            )}
          </div>
          {/* The thumbnails already do this job where space is tight. */}
          <div className={`${group} lg:max-xl:hidden`}>
            <button type="button" disabled={page === 1} onClick={() => goTo(page - 1)} aria-label="Previous page" className={seg}>
              <Icon name="chevron" className="size-4 rotate-180" />
            </button>
            <span className="inline-flex h-9 items-center px-3 text-small whitespace-nowrap tabular-nums" aria-live="polite">
              {page} of {p.pageCount}
            </span>
            <button type="button" disabled={page === p.pageCount} onClick={() => goTo(page + 1)} aria-label="Next page" className={seg}>
              <Icon name="chevron" className="size-4" />
            </button>
          </div>
          <div className={group}>
            {canComment && (
              <button type="button" onClick={() => setComposing(true)} className={seg}>
                <Icon name="pin" className="size-4" />
                Add comment
              </button>
            )}
            <button type="button" disabled={zoom <= 0.5} onClick={() => setZoom(zoom - 0.25)} aria-label="Zoom out" className={seg}>
              −
            </button>
            <span className="inline-flex h-9 w-14 items-center justify-center text-small tabular-nums">{zoom * 100}%</span>
            <button type="button" disabled={zoom >= 2} onClick={() => setZoom(zoom + 0.25)} aria-label="Zoom in" className={seg}>
              +
            </button>
          </div>
        </div>

        {/* tabIndex: when zoomed in, keyboard users can scroll the page with the arrow keys. */}
        <div className="overflow-x-auto px-4 pt-1 pb-4" tabIndex={0} role="group" aria-label="Page view">
          {compare ? (
            <div className="mx-auto grid grid-cols-2 gap-4" style={{ width: `${zoom * 100}%` }}>
              {[previous, p].map((v) => (
                <figure key={v.id}>
                  <figcaption className="mb-2 text-small font-semibold text-navy">
                    {versionName(v)}
                    {v.id === p.id ? ", this version" : ", before"}
                  </figcaption>
                  {v.pages[page - 1] ? <img src={v.pages[page - 1]!.previewUrl} alt={`Version ${v.version}, page ${page}`} className="w-full bg-white shadow-1" /> : <p className="bg-white p-6 text-small text-muted">Version {v.version} has no page {page}.</p>}
                </figure>
              ))}
            </div>
          ) : !current ? (
            <NoPages key={p.id} proof={p} client={me.role === "client"} />
          ) : (
            <div className={`relative mx-auto shadow-1 ${canComment ? "cursor-crosshair" : ""}`} style={{ width: `min(${zoom * 100}%, ${zoom * 44}rem)` }} onClick={place}>
              <img src={current.previewUrl} alt={`Proof v${p.version}, page ${page}`} width={current.width} height={current.height} className="block h-auto w-full bg-white select-none" draggable={false} />
              {onPage.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActive(c.id);
                    document.getElementById(`c-${c.id}`)?.scrollIntoView({ block: "nearest" });
                  }}
                  className={`absolute grid size-8 -translate-y-full place-items-center rounded-full rounded-bl-none border-2 border-white text-xs font-bold text-white shadow-1 ${c.resolved ? "bg-success" : "bg-blue"} ${active === c.id ? "ring-3 ring-navy" : ""}`}
                  style={{ left: `${c.x! * 100}%`, top: `${c.y! * 100}%` }}
                  aria-label={`Comment ${c.n}: ${c.body}`}
                >
                  {c.n}
                </button>
              ))}
              {pin && <span className="absolute size-8 -translate-y-full animate-pulse rounded-full rounded-bl-none border-2 border-dashed border-blue bg-blue/25 motion-reduce:animate-none" style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }} aria-hidden="true" />}
            </div>
          )}
        </div>
      </section>

      <aside className="border-l border-rule bg-white" aria-label="Comments">
        <div className="flex flex-col lg:sticky lg:top-14 lg:h-[calc(100svh-3.5rem)]">{rail()}</div>
      </aside>
    </div>
  );

  function studioCheck() {
    const c = p.check;
    if (!c) return null;
    if (c.status === "waiting") return <p className="font-semibold text-navy">Waiting for {j.proofreader ? j.proofreader.name : "a proofreader"} to check. The client can't see this proof yet.</p>;
    const word = { returned: "Returned to the designer", passed: "Passed the internal check", skipped: "Internal check skipped" }[c.status];
    return (
      <p className={`font-semibold ${c.status === "passed" ? "text-success" : "text-warning"}`}>
        {word} by {c.by?.name} {c.at && fmtRelative(c.at)}
        {c.note && <span className="mt-1 block font-normal text-charcoal">{c.note}</span>}
      </p>
    );
  }

  // A render function, not a component: a nested component would remount (and drop focus) on every keystroke.
  function rail() {
    return (
      <>
        <div className="flex items-baseline justify-between border-b border-rule px-5 py-3.5">
          <h2 className="font-semibold text-navy">Comments</h2>
          <p className="text-small text-muted">
            {openCount} open, {list.length - openCount} fixed
          </p>
        </div>
        {checking && (
          <details open className="border-b border-rule px-5 py-3.5 text-small">
            <summary className="cursor-pointer font-semibold text-navy">Brief</summary>
            <p className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap" tabIndex={0} role="group" aria-label="Brief text">
              {[j.brief.description, [j.brief.quantity, j.brief.format].filter(Boolean).join(", "), j.brief.brandGuidelines, p.note && `Designer's note: ${p.note}`].filter(Boolean).join("\n\n")}
            </p>
          </details>
        )}
        {composing && canComment && (
          <form onSubmit={submit} className="grid gap-2 border-b border-rule bg-blue-50 px-5 py-4" onKeyDown={(e) => e.key === "Escape" && closeComposer()}>
            <label htmlFor="comment-box" className="text-small font-semibold text-navy">
              {pin ? `New comment, pinned on page ${page}` : `New comment on page ${page}`}
            </label>
            {/* Keyed by the pin, so clicking a new spot moves focus back to the box. */}
            <textarea key={pin ? `${pin.x},${pin.y}` : "page"} autoFocus id="comment-box" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000} className="w-full rounded-md border border-input-border bg-white px-3 py-2 text-small" placeholder="What should change?" />
            {!pin && current && <p className="text-xs text-charcoal">Click the page to pin it to a spot.</p>}
            {checking && <p className="text-xs text-charcoal">Only the studio sees this.</p>}
            <FormError error={add.error} />
            <div className="flex justify-end gap-4">
              <Button size="sm" variant="ghost" onClick={closeComposer}>
                Cancel
              </Button>
              <Button size="sm" type="submit" loading={add.isPending} disabled={!text.trim()}>
                Add comment
              </Button>
            </div>
          </form>
        )}
        <ol className="divide-y divide-rule lg:flex-1 lg:overflow-y-auto">
          {[...list].sort((a, b) => Number(a.resolved) - Number(b.resolved)).map((c) => (
            <li key={c.id} id={`c-${c.id}`} className={`px-5 py-4 text-small ${active === c.id ? "bg-[#f3f7fc]" : ""}`}>
              <button
                type="button"
                className="block w-full text-left"
                onClick={() => {
                  setActive(c.id);
                  if (c.page) goTo(c.page);
                }}
              >
                <span className="flex items-center gap-2.5">
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${c.resolved ? "bg-success" : "bg-blue"}`}>{c.n}</span>
                  <b className="font-semibold text-navy">{c.author.name}</b>
                  {c.resolved ? (
                    <span className="ml-auto rounded-sm bg-success-50 px-2 py-0.5 text-xs font-semibold text-success">{c.from === p ? "Fixed" : `Fixed in ${versionName(p)}`}</span>
                  ) : (
                    <span className="ml-auto text-xs text-muted">{c.from === p ? fmtRelative(c.createdAt) : `Open since ${versionName(c.from)}`}</span>
                  )}
                </span>
                <span className="mt-2 block">{c.body}</span>
                {c.internal && <span className="mt-1 block text-xs font-semibold text-plum">Studio only</span>}
                {c.page && c.page !== page && <span className="mt-1 block text-xs text-muted">Page {c.page}</span>}
              </button>
              {c.replies.map((r) => (
                <p key={r.id} className="mt-2 border-l-2 border-rule pl-3 text-muted">
                  <b className="font-semibold text-charcoal">{r.author.name}:</b> {r.body}
                </p>
              ))}
              {can(me.role, "jobs.work") && (
                <label className="mt-2 inline-flex items-center gap-2 text-xs text-muted">
                  <input type="checkbox" className="accent-success" checked={c.resolved} onChange={(e) => resolve.mutate({ id: c.id, resolved: e.target.checked })} />
                  Fixed
                </label>
              )}
              {canComment && c.from === p && active === c.id && <ReplyForm proofId={p.id} parentId={c.id} to={c.author.name} />}
            </li>
          ))}
          {!list.length && !comments.isPending && <li className="px-5 py-8 text-center text-small text-muted">{canComment ? (current ? "No comments yet. Click the page to leave one." : "No comments yet.") : "No comments on this version."}</li>}
        </ol>
        <div className="grid gap-3 border-t border-rule px-5 py-4 text-small">
          {studioCheck()}
          {p.check && !["passed", "skipped"].includes(p.check.status) ? null : p.decision ? (
            <p role="status" className={`font-semibold ${p.decision.value === "approved" ? "text-success" : "text-warning"}`}>
              {p.decision.value === "approved" ? "Approved" : "Changes requested"} by {p.decision.by.name}
              {p.decision.onBehalf && (me.role === "client" ? " on your behalf" : " on the client's behalf")} {fmtRelative(p.decision.at)}
              {p.decision.note && <span className="mt-1 block font-normal text-charcoal">{p.decision.note}</span>}
            </p>
          ) : (
            <p className="text-xs text-muted">Requesting changes sends all open comments to {(me.role !== "client" && j.assignee?.name.split(" ")[0]) || "the studio"}. There is no limit on how many times.</p>
          )}
        </div>
      </>
    );
  }
}

/** In place of the pages, while there are no pictures of them. */
function NoPages({ proof: p, client }: { proof: Proof; client: boolean }) {
  const again = useMakePictures(p.id);
  const making = p.preview?.status === "making";
  return (
    <div className="mx-auto grid max-w-lg justify-items-center gap-4 rounded-md bg-white p-8 text-center text-small shadow-1">
      <p className="font-semibold break-all text-navy">{p.file?.name}</p>
      <p role="status">
        {making
          ? "Preparing the pages. This usually takes a minute or two, and they appear here by themselves."
          : client
            ? "This proof can't be shown here right now. Viora will send you the file. Once you've looked at it, comment, approve or ask for changes on this page."
            : `${p.preview?.why ?? "The pages can't be shown here right now."} You can download the file to look at it.`}
      </p>
      {!client && (
        <div className="flex flex-wrap justify-center gap-3">
          {p.preview?.status === "failed" && (
            <Button size="sm" onClick={() => again.mutate(undefined)} loading={again.isPending}>
              Try again
            </Button>
          )}
          {p.file && (
            <Button size="sm" variant="secondary" onClick={() => downloadFile(p.file!.id)}>
              Download proof
            </Button>
          )}
        </div>
      )}
      <FormError error={again.error} />
    </div>
  );
}

function ReplyForm({ proofId, parentId, to }: { proofId: string; parentId: string; to: string }) {
  const add = useAddComment(proofId);
  const [text, setText] = useState("");
  return (
    <form
      className="mt-3 grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) add.mutate({ body: text.trim(), parentId }, { onSuccess: () => setText("") });
      }}
    >
      <div className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label={`Reply to ${to}`} placeholder="Reply" className="h-9 min-w-0 flex-1 rounded-md border border-input-border bg-white px-3 text-small placeholder:text-muted" />
        {text.trim() && (
          <Button size="sm" type="submit" loading={add.isPending}>
            Send
          </Button>
        )}
      </div>
      <FormError error={add.error} />
    </form>
  );
}

/** The client's two buttons while a proof waits for them. `onBehalf`: a manager records what the client decided elsewhere. */
export function ProofDecision({ proof: p, onBehalf = false }: { proof: Proof; onBehalf?: boolean }) {
  const decide = useDecision(p.id);
  const count = (useComments(p.id).data?.items ?? []).filter((c) => !c.parentId && !c.internal).length;
  const [dialog, setDialog] = useState<"approve" | "changes" | null>(null);
  const [note, setNote] = useState("");
  const reasonMissing = onBehalf && note.trim().length < 5;
  const reason = { label: "How and when did the client decide?", required: true, hint: "Saved in the job history and shown to the client." };
  const words = onBehalf ? { approve: "Record approval", changes: "Record changes" } : { approve: "Approve proof", changes: "Request changes" };
  const close = () => {
    setDialog(null);
    decide.reset();
  };
  // Once decided, the job leaves "proof ready" and the page removes this component, dialogs included.
  const send = (decision: "approve" | "request_changes") => decide.mutate({ decision, ...(note.trim() ? { note: note.trim() } : {}) });

  return (
    <div className="flex flex-wrap gap-2.5">
      <Button variant="secondary" onClick={() => setDialog("changes")}>
        {words.changes}
      </Button>
      <Button onClick={() => setDialog("approve")}>
        <Icon name="check" className="size-4" />
        {words.approve}
      </Button>

      <Dialog
        open={dialog === "approve"}
        onClose={close}
        title={onBehalf ? `Record approval of proof v${p.version}` : `Approve proof v${p.version}?`}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Not yet
            </Button>
            <Button loading={decide.isPending} disabled={reasonMissing} onClick={() => send("approve")}>
              {words.approve}
            </Button>
          </>
        }
      >
        <p>{onBehalf ? "Only record a decision the client has given you. It appears in the history as recorded on their behalf." : "Approving confirms this version is final. The studio will prepare your final files."}</p>
        {count > 0 && !onBehalf && <p className="mt-3 rounded-md bg-warning-50 p-3 font-semibold text-warning">You have {count === 1 ? "1 comment" : `${count} comments`} on this version. Approving means no more changes will be made for {count === 1 ? "it" : "them"}.</p>}
        <TextArea className="mt-4" {...(onBehalf ? reason : { label: "Note (optional)" })} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <FormError error={decide.error} />
      </Dialog>
      <Dialog
        open={dialog === "changes"}
        onClose={close}
        title={words.changes}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Back
            </Button>
            <Button loading={decide.isPending} disabled={reasonMissing || (!count && !note.trim())} onClick={() => send("request_changes")}>
              {words.changes}
            </Button>
          </>
        }
      >
        <p>This sends {count === 1 ? "1 comment" : `${count} comments`} to the studio.</p>
        <TextArea className="mt-4" {...(onBehalf ? reason : { label: count ? "Overall note (optional)" : "Describe the changes", required: !count })} value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
        <FormError error={decide.error} />
      </Dialog>
    </div>
  );
}

/** The internal check. Nobody checks a proof they uploaded; owners and admins may skip the check with a reason. */
export function ProofCheckActions({ proof: p }: { proof: Proof }) {
  const me = useMe();
  const check = useCheckProof(p.id);
  const open = (useComments(p.id).data?.items ?? []).filter((c) => !c.parentId && !c.resolved).length;
  const [dialog, setDialog] = useState<ProofCheckRequest["result"] | null>(null);
  const [note, setNote] = useState("");
  const own = p.file?.uploadedBy.id === me.id;
  const show = (d: typeof dialog) => {
    setDialog(d);
    setNote("");
    check.reset();
  };
  // Once checked, the job changes stage and the page removes this component, dialog included.
  const send = () => dialog && check.mutate({ result: dialog, ...(note.trim() ? { note: note.trim() } : {}) });

  const comments = open === 1 ? "1 open comment" : `${open} open comments`;
  const COPY = {
    pass: { title: `Pass proof v${p.version}?`, action: "Pass and send to client", text: "The client is told straight away that it's ready to review.", label: "Note for the studio (optional)", blocked: false },
    return: { title: `Return proof v${p.version} to the designer`, action: "Return to designer", text: `This sends ${comments} to the designer. The client isn't told.`, label: open ? "Overall note (optional)" : "What needs fixing?", blocked: !open && !note.trim() },
    skip: { title: `Skip the check on proof v${p.version}?`, action: "Skip and send to client", text: "The proof goes to the client unchecked. Your reason is saved in the job history for the studio.", label: "Why skip the check?", blocked: note.trim().length < 5 },
  };
  const c = COPY[dialog ?? "pass"];

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {own && <p className="text-small text-muted">You uploaded this proof, so someone else has to check it.</p>}
      {can(me.role, "proofs.skipCheck") && (
        <Button variant="ghost" onClick={() => show("skip")}>
          Skip check
        </Button>
      )}
      {!own && (
        <>
          <Button variant="secondary" onClick={() => show("return")}>
            Return
          </Button>
          <Button onClick={() => show("pass")}>
            <Icon name="check" className="size-4" />
            Pass
          </Button>
        </>
      )}
      <Dialog
        open={dialog !== null}
        onClose={() => show(null)}
        title={c.title}
        footer={
          <>
            <Button variant="secondary" onClick={() => show(null)}>
              Not yet
            </Button>
            <Button loading={check.isPending} disabled={c.blocked} onClick={send}>
              {c.action}
            </Button>
          </>
        }
      >
        <p>{c.text}</p>
        {dialog === "pass" && open > 0 && <p className="mt-3 rounded-md bg-warning-50 p-3 font-semibold text-warning">There {open === 1 ? "is" : "are"} {comments} on this proof. Return it if they still need fixing.</p>}
        <TextArea className="mt-4" label={c.label} required={dialog === "skip" || (dialog === "return" && !open)} value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={2000} />
        <FormError error={check.error} />
      </Dialog>
    </div>
  );
}
