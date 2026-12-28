import { isRiskyFile, riskyFileMessage } from "@viora/contracts";
import { useState } from "react";
import { useMe } from "../api.ts";
import { fmtLimit, fmtSize } from "../lib/format.ts";

/** Shown in place of every upload box when no file storage is connected. */
export const NoUploads = () => <p className="rounded-md bg-offwhite p-4 text-small text-muted">Files can't be uploaded right now. Share a link to a folder instead, such as Dropbox, Google Drive or WeTransfer.</p>;

/** Choose files or drop them on the box: the browser's own file input covers it, so both work. */
export function FilePicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const me = useMe();
  const [refused, setRefused] = useState<string[]>([]);
  if (!me.uploads) return <NoUploads />;
  return (
    <div className="grid gap-5">
      <label className="relative grid place-items-center rounded-md border-2 border-dashed border-input-border bg-offwhite p-8 text-center text-small text-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue hover:border-blue">
        <span className="font-semibold text-navy">Drop files here, or choose files</span>
        <span className="mt-1">Content, images, logos and references · up to {fmtLimit(me.maxUploadMb)} per file</span>
        <input
          type="file"
          multiple
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={(e) => {
            const chosen = Array.from(e.target.files ?? []);
            setRefused(chosen.map((f) => f.name).filter(isRiskyFile));
            onChange([...files, ...chosen.filter((f) => !isRiskyFile(f.name))]);
            e.target.value = ""; // so the same file can be chosen again after removing it
          }}
        />
      </label>
      {refused.length > 0 && (
        <div role="alert" className="grid gap-1 rounded-sm bg-danger-50 px-3 py-2 text-small font-semibold text-danger">
          {refused.map((name, i) => <p key={i} className="break-words">{riskyFileMessage(name)}</p>)}
        </div>
      )}
      {files.length > 0 && (
        <ul className="divide-y divide-rule rounded-md border border-rule">
          {files.map((f, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-4 py-3 text-small">
              <span className="truncate font-semibold text-navy">{f.name}</span>
              <span className="flex items-center gap-3 text-muted">
                {fmtSize(f.size)}
                <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} className="font-semibold text-danger hover:underline" aria-label={`Remove ${f.name}`}>
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
