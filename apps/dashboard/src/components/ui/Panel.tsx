import type { ReactNode } from "react";

export function Panel({ title, action, children, className = "", flush = false }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`rounded-[10px] border border-rule bg-white ${flush ? "overflow-hidden" : ""} ${className}`}>
      {title && (
        <header className="flex items-center justify-between flex-wrap gap-x-4 gap-y-2 border-b border-rule px-5 py-3.5">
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
    <div className="rounded-[10px] border border-rule bg-white p-5">
      <p className="text-small font-semibold text-muted">{label}</p>
      <p className={`mt-1.5 text-[2.125rem] leading-tight font-bold ${tone === "danger" ? "text-danger" : "text-navy"}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

const AVATAR = ["bg-blue", "bg-plum", "bg-[#45617f]", "bg-[#2e6b5e]", "bg-[#8a4a2e]"];
/** Same person, same color, everywhere. */
const tint = (name: string) => AVATAR[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR.length];

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-full font-bold text-white ${tint(name)} ${size === "sm" ? "size-7 text-[0.625rem]" : "size-9 text-xs"}`}
      title={name}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
