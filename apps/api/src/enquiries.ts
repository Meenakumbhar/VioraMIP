/** The public site's quote form: checked, limited, then emailed to the studio. Nothing is stored. Spec: docs/blueprint/07 §3 */
import { randomUUID } from "node:crypto";
import { EnquiryRequest, type EnquiryAccepted } from "@viora/contracts";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { body, Refused } from "./http.ts";
import type { Limit } from "./limit.ts";
import { enquiryMail, type Send } from "./mail.ts";

const HOUR = 3600;

export function enquiries(send: Send, limit: Limit, studioEmail: string) {
  const app = new Hono();
  app.post("/enquiries", bodyLimit({ maxSize: 64 * 1024 }), async (c) => {
    const e = await body(c, EnquiryRequest);
    // Vercel puts the visitor's address first. Someone calling the API directly can fake it, so there is a daily total too:
    // it also keeps spam from using up the day's emails (100 on Resend's free plan), which invitations need.
    const ip = c.req.header("x-forwarded-for")?.split(",")[0]!.trim() || "unknown";
    if (!(await limit(`enquiry:${ip}`, 5, HOUR)) || !(await limit("enquiry:all", 50, 24 * HOUR))) throw new Refused(429, "rate_limited", "Too many inquiries. Please try again later, or email us.");
    try {
      await send(enquiryMail(e, studioEmail));
    } catch (err) {
      console.error("Inquiry email failed:", err instanceof Error ? err.message : err);
      throw new Refused(502, "not_sent", "We couldn't send your inquiry. Please email us instead.");
    }
    return c.json({ id: randomUUID(), receivedAt: new Date().toISOString() } satisfies EnquiryAccepted, 202);
  });
  return app;
}
