import type { ReactNode } from "react";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 p-8 text-small text-muted">
      <span className="size-4 animate-spin rounded-full border-2 border-blue border-r-transparent" aria-hidden="true" />
      {label}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div role="alert" className="m-5 rounded-md border border-danger/30 bg-danger-50 p-5 text-small text-danger">
      <p className="font-semibold">{error instanceof Error ? error.message : "Something went wrong."}</p>
      {retry && (
        <button type="button" onClick={retry} className="mt-2 font-semibold underline underline-offset-4">
          Try again
        </button>
      )}
    </div>
  );
}

/** Route error boundary. A failed chunk load usually means a new deploy went out, so offer a reload. */
export function AppError({ error, reset }: { error: unknown; reset: () => void }) {
  const stale = error instanceof Error && /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(error.message);
  return (
    <div role="alert" className="mx-auto max-w-lg p-10 text-center">
      <h1 className="text-2xl font-bold text-navy">{stale ? "A New Version Is Available" : "Something Went Wrong"}</h1>
      <p className="mt-2 text-small text-muted">{stale ? "Reload to get the latest dashboard." : "This screen hit an error. Your work on other screens is safe."}</p>
      <div className="mt-5 flex justify-center gap-4 text-small font-semibold">
        <button type="button" onClick={() => (stale ? location.reload() : reset())} className="text-blue underline underline-offset-4">
          {stale ? "Reload" : "Try again"}
        </button>
        <a href="/" className="text-blue underline underline-offset-4">
          Back to overview
        </a>
      </div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="p-10 text-center">
      <p className="font-semibold text-navy">{title}</p>
      {children && <div className="mt-1.5 text-small text-muted">{children}</div>}
    </div>
  );
}

/** Inline error from a failed mutation. */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-sm bg-danger-50 px-3 py-2 text-small font-semibold text-danger">
      {error instanceof Error ? error.message : "Something went wrong."}
    </p>
  );
}

export function PageHeader({ title, crumb, sub, action }: { title: ReactNode; crumb?: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {crumb && <div className="mb-1 text-small text-muted">{crumb}</div>}
        <h1 className="text-[1.75rem] leading-tight font-bold text-navy">{title}</h1>
        {sub && <p className="mt-1 text-small text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
