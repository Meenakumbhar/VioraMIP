/**
 * All public-site content in one place. Source: Viora_Memories_In_Prints_Updated_Global_Business_Model.docx.
 * Copy is DRAFT (blueprint 04) — final copy is a separate task; edit here, pages pick it up.
 */
import type { ServiceKey } from "../components/ServiceImage.astro";

/** PLACEHOLDER until the new-domain mailbox is confirmed (blueprint 08, dependency #4). */
export const EMAIL = "hello@vioramemoriesinprints.com";
/** The only dashboard URL the public site may contain (enforced by scripts/check-isolation.mjs). */
export const CLIENT_LOGIN = "https://dashboard.vioramemoriesinprints.com/login";
export const COMPANY = "Viora Memories In Prints Pvt Ltd";

export interface Faq {
  q: string;
  a: string;
}
export interface Service {
  key: ServiceKey;
  slug: string;
  href: string;
  name: string;
  short: string;
  summary: string;
  deliverables: string[];
  industries: string[];
  related: ServiceKey[];
  faq: Faq[];
}

export const SERVICES: Service[] = [
  {
    key: "A",
    slug: "publication-design",
    href: "/services/publication-design",
    name: "Newspaper, editorial & publication design",
    short: "Publication design",
    summary: "Pagination, editorial pages, supplements, magazines, books and annual reports — built to your style guide and your press deadlines.",
    deliverables: [
      "Newspaper layout, page composition and pagination",
      "Editorial pages, supplements, special editions and advertising layouts",
      "Magazine layout and design",
      "Newsletters and digital editions",
      "Books, directories and other publications",
      "Annual reports, brochures and catalogues",
    ],
    industries: ["Newspaper publishers", "Magazine publishers", "Book & specialist publishers", "Commercial printers"],
    related: ["C", "D", "G"],
    faq: [
      { q: "Can you follow our existing style guide and templates?", a: "Yes. We work from your style guide, page plans and templates, and agree file specifications during scoping." },
      { q: "Can you support recurring daily or weekly titles?", a: "Yes. Monthly design support gives you recurring capacity for regular publications, with turnaround agreed up front." },
      { q: "Can you cover special editions and staff absence?", a: "Yes. Overflow and deadline-led support adds capacity for peaks, special editions, absences and urgent workloads." },
    ],
  },
  {
    key: "B",
    slug: "creative-design",
    href: "/services/creative-design",
    name: "Creative design services",
    short: "Creative design",
    summary: "Ad and social creative, presentations, illustration, concepts and packaging — visual work for campaigns, brands and communications.",
    deliverables: [
      "Ad creative for advertising and campaigns",
      "Social media creative and platform-ready assets",
      "Presentation and pitch slide design",
      "Illustration and visual storytelling",
      "Brand identity applications and custom design",
      "eBooks and report design",
      "Concept creation for campaigns, brands and communications",
      "Print design for physical applications",
      "Packaging and merchandise artwork",
    ],
    industries: ["Creative & marketing agencies", "Corporate & in-house teams", "Brands & organisations"],
    related: ["D", "E", "G"],
    faq: [
      { q: "Can you work from our brand guidelines?", a: "Yes. Artwork is created from your guidelines, references and approved templates." },
      { q: "Do you handle one-off projects as well as ongoing work?", a: "Both. Engagements can be project-based, monthly, or overflow support during busy periods." },
    ],
  },
  {
    key: "C",
    slug: "print-marketing",
    href: "/services/print-marketing",
    name: "Print, marketing & production design",
    short: "Print & marketing",
    summary: "Flyers, posters, stationery, direct mail and print-ready artwork — prepared to your printer's specifications.",
    deliverables: [
      "Flyers, leaflets, posters and banners",
      "Business cards, letterheads and business stationery",
      "Direct mail, promotional materials and campaign collateral",
      "Pre-press preparation and print-ready artwork",
      "Print advertisements and production layouts",
      "Product catalogues, guides and marketing materials",
    ],
    industries: ["Commercial printers", "Creative & marketing agencies", "Brands & organisations"],
    related: ["A", "E", "G"],
    faq: [
      { q: "Is printing included?", a: "No. We supply print-ready artwork; printing, physical fulfilment and shipping are not included unless separately scoped and agreed." },
      { q: "Can you prepare files to our printer's specification?", a: "Yes. File specifications are agreed during scoping and checked before handover." },
    ],
  },
  {
    key: "D",
    slug: "digital-design",
    href: "/services/digital-design",
    name: "Digital design solutions",
    short: "Digital design",
    summary: "Web banners, email campaigns, infographics and digital editions — assets sized and exported for each platform.",
    deliverables: [
      "Digital advertising creatives and web banners",
      "Website graphics and digital visual assets",
      "Email newsletter and email campaign design",
      "Infographics and digital communication materials",
      "Digital publications and interactive-content artwork",
      "Social and other platform-specific creative assets",
    ],
    industries: ["Creative & marketing agencies", "Newspaper publishers", "Corporate & in-house teams", "Brands & organisations"],
    related: ["B", "A", "E"],
    faq: [
      { q: "Which formats do you deliver?", a: "Digital assets are delivered in the formats and sizes agreed during scoping — for example PNG, JPG, SVG or interactive PDF." },
      { q: "Do you build websites?", a: "We design website graphics and digital assets. Website development is not part of the standard service." },
    ],
  },
  {
    key: "E",
    slug: "branding-corporate",
    href: "/services/branding-corporate",
    name: "Branding & corporate communications",
    short: "Branding & corporate",
    summary: "Brand applications, company profiles, pitch decks, reports and templates — consistent communications across your organisation.",
    deliverables: [
      "Brand identity and logo applications",
      "Company profiles and corporate presentations",
      "Pitch decks and business communication templates",
      "Corporate reports and internal communication materials",
      "Campaign visual systems and branded collateral",
    ],
    industries: ["Corporate & in-house teams", "Brands & organisations", "Creative & marketing agencies"],
    related: ["B", "C", "D"],
    faq: [
      { q: "Can you create templates our team can reuse?", a: "Yes. Presentation and communication templates can be supplied in the formats your team already uses, agreed during scoping." },
      { q: "Can you support an ongoing internal communications calendar?", a: "Yes. Monthly design support gives you recurring capacity for regular communications." },
    ],
  },
  {
    key: "F",
    slug: "specialist-stationery",
    href: "/services/specialist-stationery",
    name: "Specialist & personal stationery",
    short: "Specialist stationery",
    summary: "Memorial booklets, order of service, wedding stationery and retouching — careful, personal work delivered for funeral directors and stationery providers.",
    deliverables: [
      "Funeral and memorial stationery",
      "Order of Service booklets and memorial booklets",
      "Memorial boards, photo boards and memorial portraits",
      "Memory cards, thank-you cards, bookmarks and attendance cards",
      "Wedding stationery, invitations and personal keepsakes",
      "Photo retouching and related personalised design work",
    ],
    industries: ["Funeral directors & memorial providers", "Commercial printers"],
    related: ["C", "G", "A"],
    faq: [
      { q: "Do you work directly with families?", a: "We work with businesses — funeral directors, memorial-stationery providers and printers — who serve families. The work can be delivered under your brand." },
      { q: "Can you work to short turnarounds?", a: "Turnaround is agreed per engagement. Overflow and urgent support is scoped around availability." },
    ],
  },
];

/** G is a service category, but its page is the top-level /white-label. */
export const WHITE_LABEL = {
  key: "G" as ServiceKey,
  href: "/white-label",
  name: "White-label design & outsourcing",
  short: "White-label",
  summary: "Production under your brand for agencies, publishers and printers — overflow, recurring or dedicated.",
  deliverables: [
    "White-label creative production for agencies, publishers and print providers",
    "Outsourced editorial, newspaper and magazine design",
    "Bulk and recurring design production",
    "Agency and in-house marketing team support",
    "Overflow design capacity and ongoing production partnerships",
  ],
};

/** All seven categories (A–G) for menus, footer and the home bento. */
export const ALL_SERVICES = [...SERVICES.map(({ key, href, name, short, summary }) => ({ key, href, name, short, summary })), WHITE_LABEL];
export const byKey = (k: ServiceKey) => ALL_SERVICES.find((s) => s.key === k)!;

export const INDUSTRIES = [
  { name: "Newspaper publishers", needs: "Daily and weekly pagination, editorial pages, supplements and advertising layouts.", services: ["A", "G"] },
  { name: "Magazine publishers", needs: "Magazine layout, recurring issues, special editions and digital editions.", services: ["A", "D"] },
  { name: "Commercial printers", needs: "Pre-press, print-ready artwork and design overflow for print customers.", services: ["C", "G"] },
  { name: "Book & specialist publishers", needs: "Books, directories, catalogues and independent media.", services: ["A", "C"] },
  { name: "Creative & marketing agencies", needs: "Production scale behind your creative team, under your brand.", services: ["B", "D", "G"] },
  { name: "Corporate & in-house teams", needs: "Reports, presentations, templates and internal communications on demand.", services: ["E", "B"] },
  { name: "Funeral directors & memorial providers", needs: "Order of Service and memorial booklets, boards, cards and retouching.", services: ["F"] },
  { name: "Brands & organisations", needs: "Ongoing creative support across print, digital and campaigns.", services: ["B", "D", "E"] },
] satisfies { name: string; needs: string; services: ServiceKey[] }[];

export const DECISION_MAKERS = [
  "Business owners, founders & managing directors",
  "Operations & production managers",
  "Publishing & editorial managers",
  "Creative & art directors",
  "Print production managers",
  "Marketing & communications managers",
];

export const STEPS = [
  { name: "Discover", short: "Your publication, brand, formats, volume and deadlines.", detail: "We learn your brand, publication, formats, workload, workflow and deadlines." },
  { name: "Scope", short: "Deliverables, turnaround, file specs, review stages and terms.", detail: "We agree deliverables, volume, turnaround, file specifications, review stages and commercial terms — before any work begins." },
  { name: "Design", short: "Artwork built from your content, references and templates.", detail: "We create artwork from your supplied content, references, brand guidelines and approved templates." },
  { name: "Review", short: "Proofs, agreed revision rounds and final approval.", detail: "We share proofs, collect your feedback, complete the agreed revisions and obtain your approval." },
  { name: "Handover", short: "Approved files in print-ready or digital formats.", detail: "We supply the approved files in the agreed print-ready or digital formats." },
];

export const MODELS = [
  { name: "Project-based", text: "Defined assignments with agreed deliverables, milestones and fees." },
  { name: "Monthly design support", text: "Recurring capacity for regular publications and ongoing creative requirements." },
  { name: "Overflow & urgent", text: "Extra capacity for peak periods, staff absence, special editions and urgent workloads." },
  { name: "Dedicated / white-label", text: "An ongoing arrangement scoped to your volume, workflow and service standards." },
];

export const PRINCIPLES = [
  "Scope, deadlines, file specifications and revision allowances agreed before work begins",
  "Quotes based on volume, complexity, frequency, turnaround and delivery requirements",
  "Project fees and recurring monthly arrangements both available",
  "Overflow and urgent support scoped around availability",
  "Printing, physical fulfilment and shipping not included unless separately agreed",
];

export const REMOTE_TOOLS = [
  { icon: "mail", name: "Email & cloud folders", text: "Briefs, content and file exchange." },
  { icon: "globe", name: "Video & messaging", text: "Discussions and approvals." },
  { icon: "clock", name: "Project tools", text: "Task tracking and status updates." },
  { icon: "check", name: "Digital proofing", text: "Proofs and revision cycles." },
] as const;

export const REGIONS = ["North America", "United Kingdom & Ireland", "Europe", "Asia-Pacific", "Middle East"];

export const WHY = [
  "One partner across multiple creative disciplines",
  "Specialist support for newspapers, magazines and publications",
  "Flexible capacity for recurring work and changing workloads",
  "White-label delivery that protects your customer relationship",
  "Remote collaboration across countries and time zones",
  "Project-based and ongoing engagement options",
];

export const PILLARS = [
  { name: "Global design partner", text: "Remote creative support across markets, industries and time zones." },
  { name: "White-label capability", text: "Work delivered under your brand and your agreed service standards." },
  { name: "Flexible engagement", text: "Project-based, recurring, overflow and deadline-led support." },
];

export const HOME_FAQ: Faq[] = [
  { q: "How is pricing calculated?", a: "Quotes are based on volume, complexity, frequency, turnaround and delivery requirements. Project fees and monthly arrangements are both available." },
  { q: "Can you work under our brand and NDA?", a: "Yes. White-label delivery means no Viora branding on your files, and an NDA is available for every engagement." },
  { q: "Which file formats do you deliver?", a: "Approved files are supplied in the print-ready, digital or production formats agreed during scoping." },
  { q: "Is printing included?", a: "No. Printing, physical fulfilment and shipping are not included in the standard remote design service unless separately scoped and agreed." },
  { q: "How do you handle time zones?", a: "Our India-based hub works remotely with clients worldwide. Scheduling and communication are agreed to suit your project and time zone." },
  { q: "How many revisions are included?", a: "Revision allowances are agreed during scoping, before work begins, so there are no surprises." },
];

export const WHITE_LABEL_AUDIENCES = [
  { name: "Newspaper & magazine publishers", text: "Overflow pagination, special editions and recurring titles." },
  { name: "Commercial printers & print management", text: "Pre-press and design capacity for your print customers." },
  { name: "Creative, marketing & advertising agencies", text: "Production scale behind your creative team." },
  { name: "Corporate communications & in-house teams", text: "Reports, decks and collateral on demand." },
  { name: "Specialist publishers & independent media", text: "Books, directories and specialist titles." },
];
