/**
 * Service layer for the only API the public site calls: POST /api/public/v1/enquiries (blueprint 07 §3).
 * - PUBLIC_ENQUIRY_ENDPOINT set at build time → real POST.
 * - Not set, production build (live before the backend exists) → opens the visitor's email app with the enquiry
 *   filled in, addressed to EMAIL, so no lead is lost (blueprint 05 §3.5). Returns `viaEmail: true`.
 * - Not set, dev/preview → MOCK: nothing is sent anywhere; resolves after a short delay.
 * Server-side validation will use EnquiryRequest from @viora/contracts; the browser relies on native constraints.
 */
import type { EnquiryAccepted, EnquiryRequest } from "@viora/contracts";
import { EMAIL } from "../data/site.ts";

const ENDPOINT: string | undefined = import.meta.env.PUBLIC_ENQUIRY_ENDPOINT;
export const IS_MOCK = !ENDPOINT;

export function mailtoFor(d: EnquiryRequest) {
  const body = [
    `Name: ${d.name}`,
    `Email: ${d.email}`,
    `Company: ${d.company} (${d.country})`,
    `Organization: ${d.organisationType}`,
    `Services: ${d.services.join(", ")}`,
    `Engagement: ${d.engagement}`,
    d.volume && `Volume: ${d.volume}`,
    d.deadline && `Deadline: ${d.deadline}`,
    d.filesUrl && `Files: ${d.filesUrl}`,
    `Preferred contact: ${d.preferredContact}${d.phone ? ` (${d.phone})` : ""}`,
    "",
    d.brief,
  ].filter((l) => typeof l === "string").join("\n"); // drops the optional lines that are absent
  return `mailto:${EMAIL}?subject=${encodeURIComponent(`Project inquiry — ${d.company}`)}&body=${encodeURIComponent(body)}`;
}

export async function submitEnquiry(data: EnquiryRequest): Promise<EnquiryAccepted & { viaEmail?: true }> {
  if (!ENDPOINT && import.meta.env.PROD) {
    location.href = mailtoFor(data);
    return { id: "email", receivedAt: new Date().toISOString(), viaEmail: true };
  }
  if (!ENDPOINT) {
    await new Promise((r) => setTimeout(r, 600));
    return { id: `mock-${Date.now()}`, receivedAt: new Date().toISOString() };
  }
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`Enquiry failed: ${res.status}`);
  return (await res.json()) as EnquiryAccepted;
}
