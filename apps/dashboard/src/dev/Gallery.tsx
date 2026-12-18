/** DEV-ONLY dashboard component gallery (Phase 1 review). Not included in production builds. */
import { JobStatus } from "@viora/contracts";
import { Button } from "../components/ui/Button.tsx";
import { Checkbox, SelectField, TextArea, TextField } from "../components/ui/Field.tsx";
import { Avatar, Panel, StatTile } from "../components/ui/Panel.tsx";
import { StatusBadge } from "../components/ui/StatusBadge.tsx";

export default function Gallery() {
  return (
    <main className="mx-auto max-w-6xl space-y-8 p-8">
      <header>
        <p className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">Dashboard design system · dev only</p>
        <h1 className="mt-2 text-[2rem] font-bold text-navy">Component Gallery</h1>
      </header>

      <Panel title="Stat Tiles">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Awaiting your review" value="2" hint="Proofs ready for you" />
          <StatTile label="In progress" value="3" hint="With the studio" />
          <StatTile label="Delivered this month" value="7" />
          <StatTile label="Overdue" value="1" hint="Needs attention" tone="danger" />
        </div>
      </Panel>

      <Panel title="Job Status Badges">
        <div className="flex flex-wrap gap-2">
          {JobStatus.options.map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
        </div>
      </Panel>

      <Panel title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost link</Button>
          <Button variant="success">✓ Approve proof</Button>
          <Button variant="danger">Cancel job</Button>
          <Button size="sm">Small</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
        </div>
      </Panel>

      <Panel title="Form Fields">
        <form className="grid gap-5 md:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
          <TextField label="Request title" required placeholder="Weekly community paper — issue 2" />
          <TextField label="Email" type="email" required defaultValue="not-an-email" error="Please enter a valid email address" />
          <SelectField
            label="Priority"
            options={[
              { value: "standard", label: "Standard" },
              { value: "urgent", label: "Urgent" },
            ]}
          />
          <TextField label="Deadline" type="datetime-local" hint="Shown in your time zone" />
          <TextArea label="Brief" required className="md:col-span-2" placeholder="Format, page count, house style…" />
          <Checkbox label="Keep me signed in" defaultChecked />
        </form>
      </Panel>

      <Panel title="Data Table, Avatars" flush>
        <table className="w-full text-left text-small">
          <thead className="bg-offwhite text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-5 py-3 font-semibold">Job</th>
              <th className="px-5 py-3 font-semibold">Title</th>
              <th className="px-5 py-3 font-semibold">Status</th>
              <th className="px-5 py-3 font-semibold">Assignee</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["JOB-0142", "Weekly community paper — 24pp", "proof_ready", "Arjun Mehta"],
                ["JOB-0139", "Spring catalogue refresh", "in_design", "Rahul Kumar"],
                ["JOB-0137", "Supplement: Business Awards", "changes_requested", "Sneha Joshi"],
              ] as const
            ).map(([id, title, status, who]) => (
              <tr key={id} className="border-t border-rule">
                <td className="px-5 py-3.5 font-semibold whitespace-nowrap text-muted tabular-nums">{id}</td>
                <td className="px-5 py-3.5 font-semibold text-navy">{title}</td>
                <td className="px-5 py-3.5">
                  <StatusBadge status={status} />
                </td>
                <td className="px-5 py-3.5">
                  <span className="inline-flex items-center gap-2">
                    <Avatar name={who} size="sm" />
                    {who}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </main>
  );
}
