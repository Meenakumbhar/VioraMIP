/**
 * The only API call the public site makes: POST /api/public/v1/enquiries (blueprint 07 §3), on the site's own address.
 * If it fails, the form offers `mailtoFor`: an email with everything already filled in, so no lead is lost.
 * The server validates with EnquiryRequest from @viora/contracts; the browser relies on native constraints.
 */
import type { EnquiryRequest } from "@viora/contracts";
import { EMAIL } from "../data/site.ts";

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

export async function submitEnquiry(data: EnquiryRequest) {
  const res = await fetch("/api/public/v1/enquiries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(75_000), // a sleeping API server takes about a minute to wake
  });
  if (res.status !== 202) throw new Error(`Enquiry failed: ${res.status}`);
}
