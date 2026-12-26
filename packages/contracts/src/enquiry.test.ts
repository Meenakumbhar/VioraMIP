import { describe, expect, it } from "vitest";
import { EnquiryRequest } from "./enquiry.ts";

const valid = {
  name: "Jane Smith",
  email: "jane@publisher.example",
  company: "Northshire Press",
  country: "GB",
  organisationType: "newspaper_publisher",
  services: ["publication_design"],
  engagement: "monthly",
  brief: "Weekly 24-page community paper, 5-column grid, house style v3.",
  consent: true,
} as const;

describe("EnquiryRequest", () => {
  it("accepts a complete enquiry", () => {
    expect(EnquiryRequest.safeParse(valid).success).toBe(true);
  });

  it("defaults the preferred contact method to email", () => {
    const r = EnquiryRequest.parse({ ...valid, preferredContact: undefined });
    expect(r.preferredContact).toBe("email");
    expect(EnquiryRequest.safeParse({ ...valid, preferredContact: "fax" }).success).toBe(false);
  });

  it("rejects a filled honeypot (bot)", () => {
    expect(EnquiryRequest.safeParse({ ...valid, website: "spam.example" }).success).toBe(false);
  });

  it("requires consent and at least one service", () => {
    const r = EnquiryRequest.safeParse({ ...valid, consent: false, services: [] });
    expect(r.success).toBe(false);
    const fields = r.error!.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["consent", "services"]));
  });

  it("only accepts https file links", () => {
    expect(EnquiryRequest.safeParse({ ...valid, filesUrl: "http://files.example/x" }).success).toBe(false);
    expect(EnquiryRequest.safeParse({ ...valid, filesUrl: "https://files.example/x" }).success).toBe(true);
  });
});
