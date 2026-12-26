import { z } from "zod";
import { EngagementModel, OrganisationType, ServiceCategory } from "./enums.ts";

/**
 * POST /api/public/v1/enquiries — the only endpoint the public site calls.
 * Spec: docs/blueprint/07-api-contracts-draft.md §3
 */
export const EnquiryRequest = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(120),
  email: z.email("Please enter a valid email address").max(254),
  company: z.string().trim().min(2, "Please enter your company").max(160),
  country: z.string().regex(/^[A-Z]{2}$/, "Please choose a country"),
  organisationType: OrganisationType,
  services: z.array(ServiceCategory).min(1, "Choose at least one service"),
  engagement: z.union([EngagementModel, z.literal("not_sure")]),
  volume: z.enum(["one_off", "weekly", "monthly", "ongoing_high_volume"]).optional(),
  deadline: z.iso.date().optional(),
  brief: z.string().trim().min(20, "Tell us a little more (at least 20 characters)").max(5000),
  filesUrl: z.url({ protocol: /^https$/, message: "Use a secure https:// link" }).optional(),
  preferredContact: z.enum(["email", "phone", "video_call"]).default("email"),
  phone: z.string().trim().max(40).optional(),
  consent: z.literal(true, "Please agree so we can reply"),
  /** Honeypot: real people never fill this in. */
  website: z.string().max(0).optional(),
});
export type EnquiryRequest = z.infer<typeof EnquiryRequest>;

export const EnquiryAccepted = z.object({
  id: z.string(),
  receivedAt: z.iso.datetime(),
});
export type EnquiryAccepted = z.infer<typeof EnquiryAccepted>;
