/**
 * All public-site content in one place. Sources: the business model document and the
 * Viora Website Project AI Handoff (positioning, US-first audiences, service catalog, tone).
 * US English. Prefer "design / creative / publication / digital" over "production".
 * Unconfirmed facts are wrapped in <Tbc> on the pages (or `tbc: true` on FAQs) until the business confirms them.
 */
import type { ServiceKey } from "../components/ServiceImage.astro";

/** PLACEHOLDER until the new-domain mailbox is confirmed — rendered inside <Tbc>. */
export const EMAIL = "hello@vioramemoriesinprints.com";
/** The only dashboard URL the public site may contain (enforced by scripts/check-isolation.mjs). */
export const CLIENT_LOGIN = "https://dashboard.vioramemoriesinprints.com/login";
export const COMPANY = "Viora Memories In Prints Pvt Ltd";

export const CORE_LINE = "Your projects. Your standards. Our creative team working behind the scenes.";

export interface Faq {
  q: string;
  a: string;
  /** Answer states a policy the business hasn't approved yet — shown highlighted as "to be confirmed". */
  tbc?: boolean;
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
    summary: "Newspaper pagination, editorial layouts, ads, supplements, magazines and books — built to your style guide and your press deadlines.",
    deliverables: [
      "Newspaper pagination and page layout",
      "Editorial layouts and page composition",
      "Display and classified advertisements",
      "Supplements and special editions",
      "Magazine layout and design",
      "Books, directories and newsletters",
      "Annual reports",
      "Digital publication artwork and e-editions",
      "Page amendments and corrections",
      "Final file preparation to your press specifications",
    ],
    industries: ["Newspaper publishers", "Magazine & book publishers", "Commercial printers"],
    related: ["C", "D", "G"],
    faq: [
      { q: "Can you follow our existing style guide and templates?", a: "Yes. We work from your style guide, page plans and templates, and agree file specifications during scoping." },
      { q: "Can you support recurring daily or weekly deadlines?", a: "Yes. Monthly design support gives you recurring capacity for regular publications, with schedules agreed up front." },
      { q: "Who is responsible for editorial accuracy?", a: "You are. We check layout, typography, images, dimensions and export settings against the brief; factual accuracy, legal review, ad approval and final sign-off stay with the publisher." },
    ],
  },
  {
    key: "B",
    slug: "creative-design",
    href: "/services/creative-design",
    name: "Creative design",
    short: "Creative design",
    summary: "Advertising artwork, campaigns, brochures, presentations and visual assets — creative work for brands, agencies and communications teams.",
    deliverables: [
      "Advertising artwork and campaign design",
      "Brochures, flyers and posters",
      "Presentations and pitch decks",
      "Infographics",
      "Illustration and visual assets",
      "Social media creative",
      "Packaging and merchandise artwork",
    ],
    industries: ["Creative & marketing agencies", "Corporate teams", "Brands & organizations"],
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
    name: "Print & marketing design",
    short: "Print & marketing",
    summary: "Catalogs, direct mail, stationery and exhibition artwork — press-ready files checked against your printer's specifications.",
    deliverables: [
      "Catalogs and product guides",
      "Direct mail and promotional materials",
      "Business stationery",
      "Posters and exhibition artwork",
      "Resizing and adaptation of existing artwork",
      "Document setup",
      "Checks for dimensions, bleed, margins and agreed export settings",
    ],
    industries: ["Commercial printers", "Creative & marketing agencies", "Brands & organizations"],
    related: ["A", "E", "G"],
    faq: [
      { q: "Is printing included?", a: "No. We supply press-ready artwork; printing, physical fulfillment and shipping are not part of our service." },
      { q: "Can you prepare files to our printer's specification?", a: "Yes. File specifications are agreed during scoping and checked before handover." },
    ],
  },
  {
    key: "D",
    slug: "digital-design",
    href: "/services/digital-design",
    name: "Digital design",
    short: "Digital design",
    summary: "Website banners, landing-page graphics, social and email artwork — assets sized and exported for each platform.",
    deliverables: [
      "Website banners and display ads",
      "Landing-page graphics",
      "Social media assets",
      "Email artwork and digital newsletters",
      "Digital brochures and publication assets",
      "Infographics",
    ],
    industries: ["Creative & marketing agencies", "Newspaper publishers", "Corporate teams", "Brands & organizations"],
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
    summary: "Logo applications, company profiles, reports, presentations and proposal templates — consistent communications across your organization.",
    deliverables: [
      "Logo applications and refinement",
      "Brand guideline applications",
      "Company profiles",
      "Annual reports and corporate brochures",
      "Presentations and proposal templates",
      "Corporate communications",
    ],
    industries: ["Corporate teams", "Brands & organizations", "Creative & marketing agencies"],
    related: ["B", "C", "D"],
    faq: [
      { q: "Can you create templates our team can reuse?", a: "Yes. Presentation and communication templates can be supplied in the formats your team already uses, agreed during scoping." },
      { q: "Do you provide brand strategy?", a: "We apply and extend existing brands — logo applications, guidelines, templates and collateral. Brand strategy is not part of the standard service." },
    ],
  },
  {
    key: "F",
    slug: "specialist-stationery",
    href: "/services/specialist-stationery",
    name: "Specialist & personal stationery",
    short: "Specialist stationery",
    summary: "Orders of service, memorial cards, tribute boards and wedding stationery — careful, respectful design for funeral directors, celebrants and stationery providers.",
    deliverables: [
      "Orders of service",
      "Memorial, acknowledgment and attendance cards",
      "Register books and tribute boards",
      "Bookmarks and keepsakes",
      "Funeral service materials",
      "Wedding stationery",
      "Photo clean-up, restoration and retouching",
    ],
    industries: ["Funeral directors & memorial providers", "Celebrants & stationery providers", "Commercial printers"],
    related: ["C", "G", "A"],
    faq: [
      { q: "Do you work directly with families?", a: "No. We work with businesses — funeral directors, celebrants, stationery providers and printers — who serve families. The work can be delivered under your brand." },
      { q: "Can you work to short turnarounds?", a: "Turnaround is agreed per engagement. Overflow and urgent support is scoped around availability." },
    ],
  },
];

/** G is a service category, but its page is the top-level /white-label. */
export const WHITE_LABEL = {
  key: "G" as ServiceKey,
  href: "/white-label",
  name: "White-label design",
  short: "White-label",
  summary: "Behind-the-scenes design under your brand for publishers, printers and agencies — project, overflow or ongoing.",
  deliverables: [
    "Publication design and pagination",
    "Advertising artwork",
    "Print design and artwork adaptation",
    "Digital creative",
    "Corporate publications",
    "Overflow support during busy periods",
  ],
};

/** All seven categories (A–G) for menus, footer and the home bento. */
export const ALL_SERVICES = [...SERVICES.map(({ key, href, name, short, summary }) => ({ key, href, name, short, summary })), WHITE_LABEL];
export const byKey = (k: ServiceKey) => ALL_SERVICES.find((s) => s.key === k)!;

/** Priority order from the handoff: US newspaper publishers first, then commercial printers. */
export const INDUSTRIES = [
  { name: "Newspaper publishers", needs: "Pagination, editorial layout, display and classified ads, supplements, special editions and recurring schedules.", services: ["A", "G"] },
  { name: "Commercial printers", needs: "Extra design capacity for customer jobs — brochures, catalogs, flyers, stationery and artwork adaptation.", services: ["C", "G"] },
  { name: "Magazine & book publishers", needs: "Editorial layouts, covers, pagination, directories, annual reports and newsletters.", services: ["A", "D"] },
  { name: "Creative & marketing agencies", needs: "Discreet campaign, collateral, presentation and digital support under your brand.", services: ["B", "D", "G"] },
  { name: "Corporate teams", needs: "Reports, presentations, company profiles, brochures and digital communications.", services: ["E", "B"] },
  { name: "Funeral directors & memorial providers", needs: "Orders of service, memorial cards, tribute boards and retouching — handled with care.", services: ["F"] },
  { name: "Celebrants & stationery providers", needs: "Wedding and personal stationery designed for your customers, under your brand.", services: ["F", "C"] },
  { name: "Brands & organizations", needs: "Ongoing creative support across print, digital and campaigns.", services: ["B", "D", "E"] },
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
  { name: "Understand", short: "Brief, audience, specifications, volume and deadline.", detail: "We learn your brief, audience, specifications, volume and deadlines." },
  { name: "Agree scope", short: "Deliverables, schedule, fees, revisions and approval contacts.", detail: "We agree deliverables, schedule, fees, revision rounds and approval contacts — in writing, before work begins." },
  { name: "Set up", short: "Templates, brand assets, formats and communication.", detail: "We set up your templates, brand assets, file formats and the way we'll communicate." },
  { name: "Design & proof", short: "Design to the agreed brief and share proofs.", detail: "We design to the agreed brief and share proofs for your review." },
  { name: "Review & amend", short: "Consolidated feedback and agreed revision rounds.", detail: "You send consolidated feedback; we make the amendments within the agreed revision rounds." },
  { name: "Deliver", short: "Agreed formats, with support for future cycles.", detail: "We deliver the approved files in the agreed formats and support future cycles where required." },
];

/** What clients typically supply (How We Work). */
export const CLIENT_INPUTS = ["Copy and editorial content", "Images and advertisements", "Brand assets and templates", "Specifications and schedules", "Approval contacts"];

/** Quality checks we run before handover (How We Work). */
export const QUALITY_CHECKS = ["Layout consistency and typography", "Image placement and resolution", "Dimensions, bleed and margins", "File formats and export settings", "Comparison with the brief"];

export const MODELS = [
  { name: "Project-based", text: "Defined assignments with agreed deliverables, milestones and fees." },
  { name: "Monthly design support", text: "Recurring capacity for regular publications and ongoing creative requirements." },
  { name: "Overflow & urgent", text: "Extra capacity for busy periods, staff absence, special editions and tight deadlines." },
  { name: "Ongoing partnership", text: "A long-term arrangement scoped to your volume, workflow and standards." },
];

export const PRINCIPLES = [
  "Scope, deadlines, file specifications and revision rounds agreed before work begins",
  "Quotes based on volume, complexity, frequency, turnaround and delivery requirements",
  "Project fees and recurring monthly arrangements both available",
  "Overflow and urgent support scoped around availability",
  "Design only: printing, physical fulfillment and shipping are not included",
];

export const REMOTE_TOOLS = [
  { icon: "mail", name: "Email & cloud folders", text: "Briefs, content and file exchange." },
  { icon: "globe", name: "Video & messaging", text: "Discussions and approvals." },
  { icon: "clock", name: "Project tools", text: "Task tracking and status updates." },
  { icon: "check", name: "Digital proofing", text: "Proofs and revision cycles." },
] as const;

/** Rendered inside <Tbc> until confirmed. */
export const REGIONS = ["United States", "United Kingdom & Ireland", "Europe", "Asia-Pacific", "Middle East"];

export const WHY = [
  "One partner across publication, print and digital design",
  "Specialist support for newspapers, magazines and publications",
  "Flexible capacity for recurring work and changing workloads",
  "White-label delivery that protects your customer relationship",
  "Remote collaboration across countries and time zones",
  "Project-based and ongoing engagement options",
];

export const PILLARS = [
  { name: "Your projects", text: "Publications, print artwork and digital campaigns — delivered to your brief and your deadlines." },
  { name: "Your standards", text: "We work in your templates, style guides and file specifications, under your brand." },
  { name: "Our creative team", text: "Dependable design capacity behind the scenes, without adding to your headcount." },
];

export const HOME_FAQ: Faq[] = [
  { q: "Can you use our templates?", a: "Yes. We work in your templates, style guides and page plans, and agree file specifications during scoping." },
  { q: "Can we start with a trial project?", a: "Many partnerships start with a single project, so you can see our work and process before committing to more. Tell us what would be useful." },
  { q: "Do you support recurring newspaper deadlines?", a: "Yes. Monthly design support gives you recurring capacity for daily, weekly or monthly titles, with schedules agreed up front." },
  { q: "Can you work under our brand?", a: "Yes. White-label delivery means no Viora branding on your files; we follow your standards and processes." },
  { q: "Who speaks to our end client?", a: "You do. In white-label work we stay behind the scenes and communicate with your team; any other arrangement is agreed in writing.", tbc: true },
  { q: "Can you sign an NDA?", a: "Yes. An NDA is available for every engagement.", tbc: true },
  { q: "Who owns final and source files?", a: "Ownership and licensing of final and source files are set out in your written agreement before work begins.", tbc: true },
  { q: "How do we share files securely?", a: "Through the cloud folders or secure links agreed during scoping. File retention and handling follow your written agreement.", tbc: true },
  { q: "Which formats can you deliver?", a: "Approved files are supplied in the press-ready or digital formats agreed during scoping." },
  { q: "How are revisions handled?", a: "Revision rounds are agreed during scoping, before work begins. Consolidated feedback per round keeps things fast and clear." },
  { q: "Can you support multiple publications or brands?", a: "Yes. Each publication or brand keeps its own templates, specifications and approval contacts." },
  { q: "What if a brief or deadline changes?", a: "Tell us as early as possible. We'll confirm what's achievable and any effect on schedule or fees before we continue." },
  { q: "Is printing included?", a: "No. We supply design and press-ready files only; printing, physical fulfillment and shipping are not part of our service." },
];

export const WHITE_LABEL_AUDIENCES = [
  { name: "Newspaper & magazine publishers", text: "Overflow pagination, special editions and recurring titles." },
  { name: "Commercial printers & print management", text: "Design capacity for your print customers." },
  { name: "Creative, marketing & advertising agencies", text: "Design capacity behind your creative team." },
  { name: "Corporate communications teams", text: "Reports, decks and collateral on demand." },
  { name: "Specialist publishers & independent media", text: "Books, directories and specialist titles." },
];
