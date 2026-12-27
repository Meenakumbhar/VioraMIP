import { z } from "zod";

/** Spec: docs/blueprint/07-api-contracts-draft.md §2 */

export const ServiceCategory = z.enum([
  "publication_design",
  "creative_design",
  "print_marketing",
  "digital_design",
  "branding_corporate",
  "specialist_stationery",
  "white_label",
]);
export type ServiceCategory = z.infer<typeof ServiceCategory>;
export const SERVICE_LABEL: Record<ServiceCategory, string> = {
  publication_design: "Newspaper, editorial & publication design",
  creative_design: "Creative design services",
  print_marketing: "Print, marketing & production design",
  digital_design: "Digital design solutions",
  branding_corporate: "Branding & corporate communications",
  specialist_stationery: "Specialist & personal stationery",
  white_label: "White-label design & outsourcing",
};

export const EngagementModel = z.enum(["project", "monthly", "overflow_urgent", "dedicated_white_label"]);
export type EngagementModel = z.infer<typeof EngagementModel>;

export const OrganisationType = z.enum([
  "newspaper_publisher",
  "magazine_publisher",
  "commercial_printer",
  "book_specialist_publisher",
  "agency",
  "corporate_in_house",
  "funeral_memorial",
  "brand_organisation",
  "other",
]);
export type OrganisationType = z.infer<typeof OrganisationType>;

export const Role = z.enum(["owner", "admin", "designer", "proofreader", "client"]);
export type Role = z.infer<typeof Role>;

export const JobStatus = z.enum([
  "submitted",
  "in_design",
  "internal_check", // studio only: clients see the stage before it (see 09 §3)
  "proof_ready",
  "changes_requested",
  "approved",
  "printing", // set by Viora after approval; unlocks client downloads (as does "delivered")
  "delivered",
  "closed",
  "on_hold",
  "cancelled",
]);
export type JobStatus = z.infer<typeof JobStatus>;
