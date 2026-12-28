/**
 * Enquiry form: native constraint validation + "at least one service", then submit via the service layer.
 * Without JS the form still validates natively; submission needs JS (the page shows the email fallback).
 */
import type { EnquiryRequest } from "@viora/contracts";
import { mailtoFor, submitEnquiry } from "../lib/enquiry-service.ts";

const form = document.querySelector<HTMLFormElement>("#enquiry");
if (form) {
  const status = form.querySelector<HTMLElement>("[data-status]")!;
  const submit = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
  const services = [...form.querySelectorAll<HTMLInputElement>("input[name=services]")];
  const checkServices = () => services[0]!.setCustomValidity(services.some((s) => s.checked) ? "" : "Choose at least one service");
  services.forEach((s) => s.addEventListener("change", checkServices));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    checkServices();
    if (!form.reportValidity()) return;

    const fd = new FormData(form);
    const opt = (k: string) => (fd.get(k) as string) || undefined;
    const data = {
      name: fd.get("name") as string,
      email: fd.get("email") as string,
      company: fd.get("company") as string,
      country: fd.get("country") as string,
      organisationType: fd.get("organisationType"),
      services: fd.getAll("services"),
      engagement: fd.get("engagement"),
      volume: opt("volume"),
      deadline: opt("deadline"),
      brief: fd.get("brief") as string,
      filesUrl: opt("filesUrl"),
      preferredContact: opt("preferredContact") ?? "email",
      phone: opt("phone"),
      consent: true,
      website: opt("website"),
    } as EnquiryRequest;

    submit.disabled = true;
    status.textContent = "Sending…";
    try {
      await submitEnquiry(data);
      location.assign("/contact/thank-you");
    } catch {
      submit.disabled = false;
      const link = Object.assign(document.createElement("a"), { href: mailtoFor(data), textContent: "send it by email", className: "text-link underline underline-offset-4" });
      status.replaceChildren("Sorry, that didn't send. Please try again, or ", link, ". Your answers are already filled in.");
    }
  });
}
