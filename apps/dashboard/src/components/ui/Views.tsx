/** Two or three views of one list. */
export function ViewButtons<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [value: T, label: string][] }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className="h-9 rounded-md border border-rule bg-white px-4 text-small font-semibold text-charcoal hover:border-input-border aria-pressed:border-navy aria-pressed:bg-navy aria-pressed:text-white">
          {text}
        </button>
      ))}
    </div>
  );
}

const TONE = { good: "bg-success-50 text-success", warn: "bg-warning-50 text-warning", bad: "bg-danger-50 text-danger", plain: "bg-offwhite text-muted ring-1 ring-rule" };
export function Tag({ tone, children }: { tone: keyof typeof TONE; children: React.ReactNode }) {
  return <span className={`inline-block rounded-sm px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE[tone]}`}>{children}</span>;
}

export type Option = [value: string, label: string];
/** One of the filters in a row above a list or report. */
export function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Option[] }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-9 max-w-full rounded-md border border-input-border bg-white px-3 text-small font-semibold text-navy hover:border-navy focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue sm:max-w-56">
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
