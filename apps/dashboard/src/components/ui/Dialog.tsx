import { useEffect, useId, useRef, type ReactNode } from "react";

/** Native modal <dialog>: focus trapping, Esc to close and the inert background come from the browser. */
export function Dialog({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby={titleId} className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-md border border-rule bg-white p-0 text-charcoal shadow-2 backdrop:bg-navy/50">
      <div className="p-6">
        <h2 id={titleId} className="text-lg font-bold text-navy">
          {title}
        </h2>
        <div className="mt-3 text-small">{children}</div>
      </div>
      {footer && <div className="flex justify-end gap-3 border-t border-rule bg-offwhite px-6 py-4">{footer}</div>}
    </dialog>
  );
}
