import type { ReactNode } from "react";

export function Panel({ title, action, children, className = "", flush = false }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`rounded-md border border-rule bg-white shadow-1 ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-4 border-b border-rule px-5 py-4">
          <h2 className="text-[0.9375rem] font-semibold text-navy">{title}</h2>
          {action}
        </header>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

export function StatTile({ label, value, hint, tone = "default" }: { label: string; value: ReactNode; hint?: string; tone?: "default" | "danger" }) {
  return (
    <div className="rounded-md border border-rule bg-white p-5 shadow-1">
      <p className="text-small font-semibold text-muted">{label}</p>
      <p className={`mt-1.5 text-[2.125rem] leading-tight font-bold ${tone === "danger" ? "text-danger" : "text-navy"}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-full bg-blue font-bold text-white ${size === "sm" ? "size-7 text-[0.625rem]" : "size-9 text-xs"}`}
      title={name}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
