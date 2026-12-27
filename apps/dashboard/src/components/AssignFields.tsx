import { can, SERVICE_LABEL, type DesignerChoice, type ServiceCategory } from "@viora/contracts";
import { useState } from "react";
import { useTeam } from "../api.ts";
import { plural } from "../lib/format.ts";
import { SelectField } from "./ui/Field.tsx";

export const SERVICES = Object.entries(SERVICE_LABEL).map(([value, label]) => ({ value, label }));
/** For datetime-local inputs, which work in the computer's own time zone. */
export const local = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Service, designer and proofreader: what design needs to start. Used in a form, under the names `service`, `designer` and `proofreader`. */
export function AssignFields({ choice, service, designerId = "", proofreaderId = "" }: { choice: DesignerChoice; service: ServiceCategory; designerId?: string | undefined; proofreaderId?: string | undefined }) {
  const [designer, setDesigner] = useState(designerId);
  const team = useTeam().data?.items ?? [];
  const suggested = choice.items.find((d) => d.person.id === choice.suggestedId);
  const proofreaders = team.filter((m) => m.active && !m.invitedAt && m.id !== designer && (m.role === "proofreader" || can(m.role, "jobs.manage")));
  return (
    <>
      <SelectField label="Service" name="service" defaultValue={service} options={SERVICES} />
      <SelectField
        label="Designer"
        name="designer"
        required
        value={designer}
        onChange={(e) => setDesigner(e.target.value)}
        {...(suggested ? { hint: `Suggested: ${suggested.person.name}, who did ${plural(suggested.finishedForClient, "finished job")} for this client.` } : {})}
        options={[{ value: "", label: "Choose a designer" }, ...choice.items.map((d) => ({ value: d.person.id, label: `${d.person.name} (${d.openJobs ? plural(d.openJobs, "open job") : "free"})` }))]}
      />
      <SelectField key={team.length ? "ready" : "loading"} label="Proofreader" name="proofreader" required defaultValue={proofreaderId} options={[{ value: "", label: "Choose a proofreader" }, ...proofreaders.map((m) => ({ value: m.id, label: m.name }))]} />
    </>
  );
}
