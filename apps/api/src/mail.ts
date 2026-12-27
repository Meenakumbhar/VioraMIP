export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}
export type Send = (m: Mail) => Promise<void>;

export const resend =
  (key: string, from: string): Send =>
  async (m) => {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, ...m }),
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
