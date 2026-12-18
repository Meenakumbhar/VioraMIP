/**
 * In-browser mock database (DEMO DATA). Seeded with fictional fixtures; persisted to localStorage so
 * two tabs (e.g. client + staff) share one demo world. "Reset demo data" re-seeds.
 * Every email is @example.test — no real people or credentials.
 */
import type { ActivityEvent, Agreement, FileRef, Job, Message, Notification, OrganisationType, Proof, ProofComment, Role, ServiceCategory, TeamMember } from "@viora/contracts";

export interface DbUser extends TeamMember {
  orgId?: string;
  timeZone: string;
  notificationPrefs: { email: boolean };
}
export interface DbOrg {
  id: string;
  name: string;
  type: OrganisationType;
  country: string;
  agreement: Agreement;
  createdAt: string;
}
export type DbJob = Omit<Job, "nextAction"> & { heldFrom?: Job["status"] };
export type DbFile = FileRef & { jobId?: string };
export type DbProof = Omit<Proof, "pages" | "file"> & { fileId: string };
export type DbMessage = Omit<Message, "attachments"> & { attachmentIds: string[] };
export type DbNotification = Notification & { userId: string };
export interface DbUpload {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  purpose: FileRef["kind"];
  jobId?: string;
}

export interface Db {
  users: DbUser[];
  orgs: DbOrg[];
  jobs: DbJob[];
  files: DbFile[];
  proofs: DbProof[];
  comments: ProofComment[];
  messages: DbMessage[];
  activity: ActivityEvent[];
  notifications: DbNotification[];
  uploads: DbUpload[];
  seq: number;
}

const KEY = "viora.demo.db.v1";

export const CATALOG: { category: ServiceCategory; name: string; services: string[] }[] = [
  { category: "publication_design", name: "Newspaper, editorial & publication design", services: ["Newspaper pagination", "Editorial pages & supplements", "Magazine layout", "Newsletters & digital editions", "Books & directories", "Annual reports & catalogues"] },
  { category: "creative_design", name: "Creative design services", services: ["Ad creative", "Social media creative", "Presentation design", "Illustration", "eBooks & reports", "Packaging & merchandise"] },
  { category: "print_marketing", name: "Print, marketing & production design", services: ["Flyers, posters & banners", "Business stationery", "Direct mail & collateral", "Pre-press & print-ready artwork", "Print advertisements", "Catalogues & guides"] },
  { category: "digital_design", name: "Digital design solutions", services: ["Web banners & digital ads", "Website graphics", "Email campaign design", "Infographics", "Digital publications", "Platform-specific assets"] },
  { category: "branding_corporate", name: "Branding & corporate communications", services: ["Brand applications", "Company profiles & presentations", "Pitch decks & templates", "Corporate reports", "Campaign visual systems"] },
  { category: "specialist_stationery", name: "Specialist & personal stationery", services: ["Order of Service booklets", "Memorial booklets", "Memorial boards & portraits", "Cards & bookmarks", "Wedding stationery", "Photo retouching"] },
  { category: "white_label", name: "White-label design & outsourcing", services: ["White-label production", "Outsourced editorial design", "Bulk & recurring production", "Overflow capacity"] },
];
export const serviceName = (id: string) => id.split(":")[1] ?? id;

export const id = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
export const summary = (u: DbUser) => ({ id: u.id, name: u.name, role: u.role });

function seed(): Db {
  const now = Date.now();
  const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();

  const user = (uid: string, name: string, role: Role, orgId?: string, timeZone = "Asia/Kolkata"): DbUser => ({
    id: uid,
    name,
    role,
    email: `${name.split(" ")[0]!.toLowerCase()}@example.test`,
    active: true,
    ...(orgId ? { orgId } : {}),
    timeZone,
    notificationPrefs: { email: true },
  });
  const users: DbUser[] = [
    user("usr_priya", "Priya Shah", "client", "org_northshire", "Europe/London"),
    user("usr_tom", "Tom Reid", "client", "org_northshire", "Europe/London"),
    user("usr_grace", "Grace Okafor", "client", "org_meridian", "Europe/Dublin"),
    user("usr_arjun", "Arjun Mehta", "staff"),
    user("usr_rahul", "Rahul Kumar", "staff"),
    user("usr_sneha", "Sneha Joshi", "staff"),
    user("usr_neha", "Neha Patel", "admin"),
    user("usr_vikram", "Vikram Iyer", "admin"),
    user("usr_kavya", "Kavya Menon", "admin"),
  ];
  const U = Object.fromEntries(users.map((u) => [u.id, u])) as Record<string, DbUser>;
  const S = (uid: string) => summary(U[uid]!);

  const orgs: DbOrg[] = [
    {
      id: "org_northshire",
      name: "Northshire Press",
      type: "newspaper_publisher",
      country: "GB",
      agreement: { engagementModel: "monthly", revisionsAllowedDefault: 2, standardTurnaround: "48 hours", whiteLabelNotes: "No Viora branding. Files named to Northshire's convention.", fileSpecs: "PDF/X-1a, 289×380 mm tabloid, 5-column grid, house style v3." },
      createdAt: at(-24 * 200),
    },
    {
      id: "org_meridian",
      name: "Meridian Funeral Care",
      type: "funeral_memorial",
      country: "IE",
      agreement: { engagementModel: "overflow_urgent", revisionsAllowedDefault: 2, standardTurnaround: "Next business day", whiteLabelNotes: "Delivered under Meridian's brand to families.", fileSpecs: "Print-ready PDF with 3 mm bleed; A5 booklets." },
      createdAt: at(-24 * 90),
    },
  ];
  const ORG = { org_northshire: { id: "org_northshire", name: "Northshire Press" }, org_meridian: { id: "org_meridian", name: "Meridian Funeral Care" } };

  const cat = (c: ServiceCategory, svc: string) => ({ category: c, name: svc });
  let n = 0;
  const job = (o: Partial<DbJob> & Pick<DbJob, "number" | "title" | "status" | "service" | "dueAt"> & { org: keyof typeof ORG }): DbJob => {
    n++;
    const { org, ...rest } = o;
    return {
      id: `job_${String(n).padStart(3, "0")}`,
      version: 1,
      organisation: ORG[org],
      brief: { description: "See attached brief and page plan. Follow the house style and the agreed file specifications." },
      priority: "standard",
      timeZone: org === "org_northshire" ? "Europe/London" : "Europe/Dublin",
      revisions: { used: 0, allowed: 2 },
      createdAt: at(-24 * 6 - n),
      updatedAt: at(-n),
      ...rest,
    };
  };

  const jobs: DbJob[] = [
    job({ org: "org_northshire", number: "JOB-0142", title: "Weekly community paper — issue 2, 24pp", status: "proof_ready", service: cat("publication_design", "Newspaper pagination"), dueAt: at(30), assignee: S("usr_arjun"), revisions: { used: 1, allowed: 2 }, brief: { description: "24pp tabloid, 5-column grid, house style v3. Ads per the booking sheet; editorial copy and photos in the shared folder.", format: "Tabloid 289×380 mm", quantity: "24 pages", cloudFolderUrl: "https://example.test/shared/northshire-issue-2" }, scope: { summary: "24pp pagination from supplied copy, photos and ad bookings. 2 revision rounds.", quoteRef: "Q-2027-014", acceptedAt: at(-120) } }),
    job({ org: "org_northshire", number: "JOB-0139", title: "Spring catalogue refresh", status: "in_design", service: cat("print_marketing", "Catalogues & guides"), dueAt: at(96), assignee: S("usr_rahul"), scope: { summary: "Refresh 16pp catalogue with new product photos and prices.", acceptedAt: at(-60) } }),
    job({ org: "org_northshire", number: "JOB-0137", title: "Supplement: Business Awards", status: "changes_requested", service: cat("publication_design", "Editorial pages & supplements"), dueAt: at(20), assignee: S("usr_sneha"), revisions: { used: 1, allowed: 2 }, scope: { summary: "8pp awards supplement with winners' profiles.", acceptedAt: at(-90) } }),
    job({ org: "org_northshire", number: "JOB-0131", title: "Social pack — January", status: "delivered", service: cat("creative_design", "Social media creative"), dueAt: at(-72), assignee: S("usr_arjun"), scope: { summary: "12 social tiles in 3 sizes.", acceptedAt: at(-200) } }),
    job({ org: "org_northshire", number: "JOB-0128", title: "Annual report 2026", status: "approved", service: cat("branding_corporate", "Corporate reports"), dueAt: at(48), assignee: S("usr_arjun"), revisions: { used: 2, allowed: 3 }, scope: { summary: "32pp annual report from supplied copy and financials.", acceptedAt: at(-300) } }),
    job({ org: "org_northshire", number: "JOB-0144", title: "Email newsletter template", status: "scoping", service: cat("digital_design", "Email campaign design"), dueAt: at(24 * 8), assignee: S("usr_rahul"), scope: { summary: "Responsive newsletter template with 3 section layouts, delivered as HTML-ready artwork.", quoteRef: "Q-2027-019" } }),
    job({ org: "org_northshire", number: "JOB-0146", title: "Weekly community paper — issue 3, 24pp", status: "submitted", service: cat("publication_design", "Newspaper pagination"), dueAt: at(24 * 6) }),
    job({ org: "org_northshire", number: "JOB-0120", title: "Christmas gift guide", status: "closed", service: cat("publication_design", "Editorial pages & supplements"), dueAt: at(-24 * 20), assignee: S("usr_sneha") }),
    job({ org: "org_northshire", number: "JOB-0133", title: "Classified ads restyle", status: "on_hold", heldFrom: "in_design", service: cat("publication_design", "Editorial pages & supplements"), dueAt: at(24 * 10), assignee: S("usr_rahul") }),
    job({ org: "org_meridian", number: "JOB-0145", title: "Order of Service — template set", status: "submitted", priority: "urgent", service: cat("specialist_stationery", "Order of Service booklets"), dueAt: at(40) }),
    job({ org: "org_meridian", number: "JOB-0141", title: "Memorial booklet — R. Hughes", status: "proof_ready", service: cat("specialist_stationery", "Memorial booklets"), dueAt: at(18), assignee: S("usr_sneha"), scope: { summary: "8pp A5 memorial booklet with photo retouching.", acceptedAt: at(-30) } }),
    job({ org: "org_meridian", number: "JOB-0138", title: "Thank-you cards — spring range", status: "in_design", service: cat("specialist_stationery", "Cards & bookmarks"), dueAt: at(-6), assignee: S("usr_rahul"), scope: { summary: "4 card designs, front and back.", acceptedAt: at(-80) } }),
    job({ org: "org_meridian", number: "JOB-0135", title: "Memorial photo board", status: "delivered", service: cat("specialist_stationery", "Memorial boards & portraits"), dueAt: at(-48), assignee: S("usr_sneha") }),
    job({ org: "org_meridian", number: "JOB-0129", title: "Website banner set", status: "cancelled", service: cat("digital_design", "Web banners & digital ads"), dueAt: at(-24 * 5) }),
    job({ org: "org_meridian", number: "JOB-0143", title: "Bookmark & attendance card set", status: "scoping", service: cat("specialist_stationery", "Cards & bookmarks"), dueAt: at(24 * 5), assignee: S("usr_sneha") }),
  ];
  const J = (num: string) => jobs.find((j) => j.number === num)!;

  const files: DbFile[] = [];
  const file = (name: string, kind: DbFile["kind"], by: string, jobNum: string, hours: number, sizeBytes = 4_200_000): DbFile => {
    const f: DbFile = { id: id("fil"), name, kind, sizeBytes, mimeType: name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".zip") ? "application/zip" : "image/png", uploadedBy: S(by), uploadedAt: at(hours), jobId: J(jobNum).id };
    files.push(f);
    return f;
  };
  file("editorial-copy-issue2.pdf", "brief_asset", "usr_priya", "JOB-0142", -130);
  file("ad-bookings-issue2.pdf", "brief_asset", "usr_priya", "JOB-0142", -130, 1_100_000);
  file("social-pack-jan.zip", "deliverable", "usr_arjun", "JOB-0131", -70, 86_000_000);
  file("photo-board-final.pdf", "deliverable", "usr_sneha", "JOB-0135", -46, 22_000_000);

  const proofs: DbProof[] = [];
  const proof = (jobNum: string, version: number, by: string, hours: number, pageCount: number, decision?: DbProof["decision"], note?: string) => {
    const f = file(`${J(jobNum).number.toLowerCase()}-proof-v${version}.pdf`, "proof", by, jobNum, hours, 9_800_000);
    const p: DbProof = { id: id("prf"), jobId: J(jobNum).id, version, fileId: f.id, pageCount, createdAt: at(hours), ...(decision ? { decision } : {}), ...(note ? { note } : {}) };
    proofs.push(p);
    return p;
  };
  const p142v1 = proof("JOB-0142", 1, "usr_arjun", -50, 4, { value: "changes_requested", by: S("usr_priya"), at: at(-40), note: "A few fixes — see pins." });
  proof("JOB-0142", 2, "usr_arjun", -1, 4, undefined, "All pinned changes from v1 applied.");
  const p137v1 = proof("JOB-0137", 1, "usr_sneha", -30, 4, { value: "changes_requested", by: S("usr_tom"), at: at(-10), note: "Swap the lead winner photo." });
  proof("JOB-0128", 1, "usr_arjun", -200, 4, { value: "changes_requested", by: S("usr_priya"), at: at(-180) });
  proof("JOB-0128", 2, "usr_arjun", -150, 4, { value: "changes_requested", by: S("usr_priya"), at: at(-130) });
  proof("JOB-0128", 3, "usr_arjun", -60, 4, { value: "approved", by: S("usr_priya"), at: at(-20) });
  proof("JOB-0141", 1, "usr_sneha", -3, 2);

  const comments: ProofComment[] = [
    { id: id("cmt"), proofId: p142v1.id, author: S("usr_priya"), body: "Headline is too long — cut to two lines.", page: 1, x: 0.3, y: 0.14, resolved: true, createdAt: at(-41) },
    { id: id("cmt"), proofId: p142v1.id, author: S("usr_priya"), body: "Use the cropped version of this photo.", page: 1, x: 0.62, y: 0.4, resolved: true, createdAt: at(-41) },
    { id: id("cmt"), proofId: p137v1.id, author: S("usr_tom"), body: "Replace with the photo of Sarah Lin (in the folder).", page: 1, x: 0.5, y: 0.35, resolved: false, createdAt: at(-10) },
  ];

  const messages: DbMessage[] = [
    { id: id("msg"), jobId: J("JOB-0142").id, author: S("usr_priya"), body: "Copy for pages 14–15 is in the folder now.", attachmentIds: [], createdAt: at(-100) },
    { id: id("msg"), jobId: J("JOB-0142").id, author: S("usr_arjun"), body: "Thanks Priya — v2 is up with all pinned changes applied.", attachmentIds: [], createdAt: at(-1) },
  ];

  const activity: ActivityEvent[] = [];
  const ev = (jobNum: string, by: string, type: ActivityEvent["type"], text: string, hours: number) =>
    activity.push({ id: id("act"), at: at(hours), actor: S(by), type, jobId: J(jobNum).id, jobNumber: jobNum, text });
  ev("JOB-0142", "usr_arjun", "proof_uploaded", "uploaded proof v2", -1);
  ev("JOB-0141", "usr_sneha", "proof_uploaded", "uploaded proof v1", -3);
  ev("JOB-0137", "usr_tom", "proof_decision", "requested changes on proof v1", -10);
  ev("JOB-0128", "usr_priya", "proof_decision", "approved proof v3", -20);
  ev("JOB-0146", "usr_priya", "created", "submitted a new request", -26);
  ev("JOB-0145", "usr_grace", "created", "submitted a new request", -28);
  ev("JOB-0142", "usr_priya", "proof_decision", "requested changes on proof v1", -40);
  ev("JOB-0131", "usr_arjun", "file_delivered", "delivered final files", -70);

  const notifications: DbNotification[] = [
    { id: id("ntf"), userId: "usr_priya", type: "proof_uploaded", jobId: J("JOB-0142").id, title: "Proof v2 is ready for review — JOB-0142", at: at(-1) },
    { id: id("ntf"), userId: "usr_priya", type: "scope_set", jobId: J("JOB-0144").id, title: "Scope ready to accept — JOB-0144", at: at(-12) },
    { id: id("ntf"), userId: "usr_priya", type: "file_delivered", jobId: J("JOB-0131").id, title: "Final files delivered — JOB-0131", at: at(-70), readAt: at(-60) },
    { id: id("ntf"), userId: "usr_grace", type: "proof_uploaded", jobId: J("JOB-0141").id, title: "Proof v1 is ready for review — JOB-0141", at: at(-3) },
    { id: id("ntf"), userId: "usr_sneha", type: "proof_decision", jobId: J("JOB-0137").id, title: "Changes requested on proof v1 — JOB-0137", at: at(-10) },
    { id: id("ntf"), userId: "usr_arjun", type: "proof_decision", jobId: J("JOB-0128").id, title: "Proof v3 approved — JOB-0128", at: at(-20) },
    { id: id("ntf"), userId: "usr_neha", type: "created", jobId: J("JOB-0145").id, title: "New urgent request — JOB-0145", at: at(-28) },
  ];

  return { users, orgs, jobs, files, proofs, comments, messages, activity, notifications, uploads: [], seq: 146 };
}

export function loadDb(): Db {
  const raw = localStorage.getItem(KEY);
  if (raw) return JSON.parse(raw) as Db;
  const db = seed();
  saveDb(db);
  return db;
}
export const saveDb = (db: Db) => localStorage.setItem(KEY, JSON.stringify(db));
export const resetDb = () => saveDb(seed());
