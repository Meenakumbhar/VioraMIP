import { SERVICE_LABEL, type EnquiryRequest } from "@viora/contracts";

export interface Mail {
  to: string;
  /** Where "Reply" goes, when not to the sender. */
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}
export type Send = (m: Mail) => Promise<void>;

export const resend =
  (key: string, from: string): Send =>
  async ({ replyTo, ...m }) => {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, ...m, ...(replyTo ? { reply_to: replyTo } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend refused the email: ${res.status} ${((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? ""}`);
  };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function inviteMail(who: { name: string; email: string }, by: string, link: string, client?: string): Mail {
  const about = client ? `the Viora dashboard for ${client}, where you can send requests, review proofs and download finished files` : "the Viora studio dashboard";
  const how = `Choose "Sign in with Google" and use this email address: ${who.email}`;
  return {
    to: who.email,
    subject: "You're invited to the Viora dashboard",
    text: `Hello ${who.name},\n\n${by} invited you to ${about}.\n\nSign in: ${link}\n${how}\n\nIf you weren't expecting this, you can ignore this email.\n\nViora Memories in Prints`,
    html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#222b36;max-width:520px"><p>Hello ${esc(who.name)},</p><p>${esc(by)} invited you to ${esc(about)}.</p><p style="margin:28px 0"><a href="${esc(link)}" style="background:#1d4068;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold">Sign in</a></p><p>${esc(how)}</p><p style="color:#5e6c7c;font-size:14px">If you weren't expecting this, you can ignore this email.</p><p>Viora Memories in Prints</p></div>`,
  };
}

const words = (s: string) => (s[0]!.toUpperCase() + s.slice(1)).replaceAll("_", " ");

export function enquiryMail(e: EnquiryRequest, to: string): Mail {
  const country = new Intl.DisplayNames(["en-US"], { type: "region" }).of(e.country) ?? e.country;
  const rows = (
    [
      ["Name", e.name],
      ["Email", e.email],
      ["Phone", e.phone],
      ["Prefers", words(e.preferredContact)],
      ["Company", `${e.company} (${words(e.organisationType)}, ${country})`],
      ["Needs", e.services.map((s) => SERVICE_LABEL[s]).join(", ")],
      ["Way of working", words(e.engagement)],
      ["Volume", e.volume && words(e.volume)],
      ["Start or deadline", e.deadline],
      ["Files", e.filesUrl],
    ] as [string, string | undefined][]
  ).filter((r): r is [string, string] => !!r[1]);
  return {
    to,
    replyTo: e.email,
    subject: `New inquiry from ${e.company}`.replace(/\s+/g, " "),
    text: `${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${e.brief}\n\nReply to this email to answer ${e.name}.`,
    html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#222b36;max-width:600px"><table style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#5e6c7c;vertical-align:top;white-space:nowrap">${k}</td><td style="padding:4px 0">${esc(v)}</td></tr>`).join("")}</table><p style="white-space:pre-wrap;border-top:1px solid #d3dbe5;padding-top:16px">${esc(e.brief)}</p><p style="color:#5e6c7c;font-size:14px">Reply to this email to answer ${esc(e.name)}.</p></div>`,
  };
}
