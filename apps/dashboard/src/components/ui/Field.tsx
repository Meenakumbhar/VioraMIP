import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const control =
  "w-full rounded-sm border bg-white px-3 text-[0.9375rem] text-charcoal placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue aria-invalid:border-danger";

interface FieldShellProps {
  label: string;
  required?: boolean | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  className?: string | undefined;
  children: (ids: { id: string; describedBy: string }) => ReactNode;
}

/** Always-visible label, optional hint, error linked via aria-describedby. */
function FieldShell({ label, required, hint, error, className = "", children }: FieldShellProps) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(" ");
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-small font-semibold text-navy">
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {children({ id, describedBy })}
      {error && (
        <p id={`${id}-err`} role="alert" className="text-small font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

type Common = { label: string; hint?: string; error?: string; className?: string };

export function TextField({ label, hint, error, className, required, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy }) => (
        <input id={id} required={required} aria-invalid={!!error || undefined} aria-describedby={describedBy || undefined} className={`${control} h-11 border-input-border`} {...rest} />
      )}
    </FieldShell>
  );
}

export function TextArea({ label, hint, error, className, required, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy }) => (
        <textarea id={id} required={required} aria-invalid={!!error || undefined} aria-describedby={describedBy || undefined} className={`${control} min-h-28 border-input-border py-2.5`} {...rest} />
      )}
    </FieldShell>
  );
}

export function SelectField({ label, hint, error, className, required, options, ...rest }: Common & SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy }) => (
        <select id={id} required={required} aria-invalid={!!error || undefined} aria-describedby={describedBy || undefined} className={`${control} h-11 border-input-border`} {...rest}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

export function Checkbox({ label, ...rest }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-small text-charcoal">
      <input type="checkbox" className="size-4 accent-blue" {...rest} />
      {label}
    </label>
  );
}
