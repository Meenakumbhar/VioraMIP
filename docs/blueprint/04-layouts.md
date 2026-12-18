# 04 · Layouts (wireframe level)

> Stage 1 blueprint · Status: **awaiting approval**

Conventions:
- Desktop is drawn at the 1280 px, 12-column grid. `[n/12]` gives column spans.
- Mobile notes describe the 360–767 px behaviour; tablet (768–1023) follows mobile unless stated.
- Copy in quotes is **draft**, adapted from the business files. Final copy is a separate task.

---

## Public site

### P1 · Global header and footer

```
DESKTOP HEADER (72px, sticky)
┌──────────────────────────────────────────────────────────────────────────────┐
│ [LOGO]   Services ▾  White-label  Industries  How we work  About   (Client login) (Request a quote) │
└──────────────────────────────────────────────────────────────────────────────┘
  Services ▾ opens a 2-column panel: 7 categories × (name + one-line description)

MOBILE HEADER (64px)
┌──────────────────────────────┐
│ [LOGO]                 [☰]  │   ☰ → full-screen panel: nav list, Services expandable
└──────────────────────────────┘     (native <details>), CTA button pinned to the bottom

FOOTER (ink-950)
┌──────────────────────────────────────────────────────────────────────────────┐
│ [LOGO]  one-line positioning                                                  │
│ ─────────────────────────────────────────────────────────────────────────── │
│ SERVICES [3/12]   │ COMPANY [3/12]    │ ENGAGE [3/12]     │ CONTACT [3/12]    │
│ 7 category links  │ About, How we work│ Request a quote   │ email             │
│                   │ Industries, WL    │ Engagement models │ Regions served    │
│ ─────────────────────────────────────────────────────────────────────────── │
│ © Viora Memories In Prints Pvt Ltd · Privacy · Terms · Cookies               │
└──────────────────────────────────────────────────────────────────────────────┘
  Mobile: the 4 columns stack and each becomes a <details> group; contact stays open.
```

### P2 · Home `/`

```
① HERO [navy] ──────────────────────────────────────────────────────────────────
│ 01 — GLOBAL CREATIVE DESIGN & WHITE-LABEL PRODUCTION   (folio)               │
│                                                                              │
│ Your global white-label            [7/12]  │   ┌───────────────────┐ [5/12] │
│ design & creative                          │   │ page-grid SVG:    │        │
│ production partner.   (display, Open Sans) │   │ newspaper spread  │        │
│ ━━━━━━━━━━ blue rule                       │   │ wireframe, ads,   │        │
│ Dependable design capacity for publishers, │   │ social tiles      │        │
│ printers, agencies and brands worldwide.   │   │ (static, <8 KB)   │        │
│ (Request a quote)  (Explore services →)    │   └───────────────────┘        │
│ Project-based · Monthly support · Overflow & urgent                          │
├──────────────────────────────────────────────────────────────────────────────┤
② AUDIENCE STRIP [navy, ruled above]
│ SERVING —  Newspaper publishers · Magazine publishers · Commercial printers · │
│            Book publishers · Agencies · In-house teams · Funeral directors …  │
───────────────────────────────────────────────────────────────────────────────
③ PROPOSITION [white]
│ 02 — OUR PROPOSITION                                                          │
│ One creative partner. A connected design ecosystem.  (h2)                     │
│ ┌ 01 ─────────────┐ ┌ 02 ─────────────┐ ┌ 03 ─────────────┐  each [4/12]     │
│ │Global design    │ │White-label      │ │Flexible         │  hairline top     │
│ │partner          │ │capability       │ │engagement       │  rule + number    │
│ └─────────────────┘ └─────────────────┘ └─────────────────┘                  │
④ SERVICES [offwhite] — bento
│ 03 — SERVICES                                              All services →     │
│ Creative design across formats and industries (h2)                            │
│ ┌──────────── A. Publication design [8/12] ────────┐ ┌─ B. Creative [4/12] ─┐ │
│ │ SPECIALISM chip · newspapers, magazines, …       │ │                      │ │
│ └──────────────────────────────────────────────────┘ └──────────────────────┘ │
│ ┌ C. Print [4/12] ┐ ┌ D. Digital [4/12] ┐ ┌ E. Branding [4/12] ┐            │
│ ┌ F. Specialist stationery [6/12] ┐ ┌ G. White-label [6/12] → /white-label ┐  │
⑤ WHITE-LABEL BAND [navy]
│ Your brand in front.            [6/12] │ WHO WE SUPPORT              [5/12]  │
│ Our creative team behind it.           │ ✓ Newspaper & magazine publishers   │
│ Confidential · Flexible · Scalable     │ ✓ Commercial printers …            │
│ (Explore white-label →) accent CTA     │ "No need to recruit for every peak" │
⑥ HOW WE WORK [white]
│ 04 — HOW WE WORK                                                             │
│  ①──────②──────③──────④──────⑤   Discover · Scope · Design · Review · Handover │
│  (each: number, title, 1-line description; the connecting rule draws once in view) │
⑦ ENGAGEMENT MODELS [offwhite]
│ ┌Project-based┐ ┌Monthly support┐ ┌Overflow & urgent┐ ┌Dedicated / WL┐ [3/12]│
│ Commercial principles (small print, ruled): scope first · transparent quotes  │
│ · revision allowance agreed · printing not included unless agreed            │
⑧ GLOBAL DELIVERY [white]
│ Worldwide reach. One connected team. [5/12] │ North America ─────────── [7/12] │
│ India-based creative hub · time-zone        │ UK & Ireland ───────────          │
│ flexible scheduling                         │ Europe · Asia-Pacific · Middle East│
⑨ PROOF [offwhite] — rendered only if content exists
│ testimonial cards (scroll-snap row) and/or 3 anonymised sample cards           │
⑩ FAQ [white]   6 × <details>, 8/12 centred
⑪ CTA BAND [navy]
│ More creative capacity.          [7/12] │ WHAT TO EXPECT            [5/12]    │
│ Less operational pressure.              │ ✓ Reply within 24 hours             │
│ (Request a quote)  or email us          │ ✓ NDA available ✓ Clear terms       │
⑫ FOOTER
```
Confirmed: reply within 24 hours, and an NDA is available. Terms and conditions will be supplied later.

**Responsive**
- **Hero:** the SVG moves below the CTAs on mobile and is hidden under 400 px tall viewports. The display headline goes from 44 px to 88 px.
- **Audience strip:** wraps as chips on mobile; a slow marquee on desktop (paused on hover and under reduced motion).
- **Pillars and engagement cards:** 1 column on mobile, 2 on tablet, 3 or 4 on desktop.
- **Bento:** a single column on mobile (publication design first), 2 columns on tablet.
- **Timeline:** vertical on mobile, with the rule on the left.
- **CTA band:** stacked on mobile, with the checklist below the button.

### P3 · Services overview `/services`

```
HERO [navy]  folio · H1 "Design services" · lead · (Request a quote)
JUMP ROW [white, sticky under header on desktop]  A · B · C · D · E · F · G  (anchor links)
For each category (alternating white / offwhite):
│ A — PUBLICATION DESIGN                                                       │
│ H2 + 2-line summary [5/12] │ deliverables list in 2 ruled columns [7/12]     │
│ (Explore publication design →)                                               │
ENGAGEMENT TEASER [offwhite] · CTA BAND [navy]
```
Mobile: the jump row becomes a horizontally scrollable chip row (CSS scroll-snap). The deliverables become 1 column.

### P4 · Service detail `/services/[slug]`

```
Breadcrumb: Home / Services / Publication design
HERO [navy]  [7/12] folio, H1, lead, CTAs │ [5/12] category illustration (SVG)
WHAT WE DESIGN [white]   grouped deliverables as ruled 3-column list
WHO IT'S FOR [offwhite]     industry chips → /industries (phase 2: /industries/[slug])
HOW IT WORKS [white]     compact 5-step timeline
FORMATS & HANDOVER [offwhite]  print-ready PDF/X, packaged InDesign, PNG/JPG/SVG, agreed specs
RELATED SERVICES [white] 3 service cards
FAQ [white] · CTA BAND [navy]
```

### P5 · White-label `/white-label`

```
HERO [navy]  "Your brand in front. Our creative team behind it."  + checklist side panel
HOW IT WORKS [white]   3 pillars: Confidential · Your brand · Your client relationship
WHO WE SUPPORT [offwhite] 5 audience rows (numbered, ruled)
WHAT WE PRODUCE [white] service chips grouped by category
PARTNER MODELS [offwhite] Overflow · Recurring · Dedicated (engagement cards)
COMMUNICATION [white]  time zones, tools, proofing cycle
FAQ (NDA, ownership, no Viora branding on files) · CTA BAND
```

### P6 · How we work `/how-we-work`, About `/about`, Industries `/industries`

These reuse the same section components:
- **How we work:** hero → detailed workflow (each step a [4/12] label beside an [8/12] explanation, ruled between) → remote delivery tools (4 icon rows) → engagement models → commercial principles → time zones → CTA.
- **About:** hero → foundation (text [7/12] beside a pull-quote with the mission [5/12]) → pillars → global delivery → "Why partner" (6 numbered points, 2 × 3 grid) → CTA.
- **Industries:** hero → 8 numbered ruled rows (industry [4/12], typical needs [5/12], relevant services [3/12]) → decision-makers (chip list) → CTA. On mobile, each row stacks.

### P7 · Contact `/contact`

```
HERO [offwhite, compact]  H1 "Request a quote" · lead
┌─ FORM [7/12] ────────────────────────────────┐ ┌─ WHAT HAPPENS NEXT [5/12] ─┐
│ About you: name*, email*, company*, country* │ │ 1 We reply within 24 hours │
│ Your organisation: type* (radio cards)       │ │ 2 Short discovery call     │
│ What you need: services (checkbox groups)    │ │ 3 Scope & quote            │
│ Engagement: project / monthly / overflow /   │ │ NDA available on request   │
│             not sure (radio cards)           │ │ Prefer email? [address]    │
│ Volume / frequency (select), deadline (date) │ └────────────────────────────┘
│ Brief (textarea), link to files (URL)        │
│ ☐ Consent to be contacted* (privacy link)    │
│ (Send enquiry)                               │
└──────────────────────────────────────────────┘
```
- The form submits through the service layer (mock now) and shows an inline success state, then goes to `/contact/thank-you`.
- Mobile: the sidebar moves **above** the form, collapsed into a `<details>` summary.
- No file uploads on the public site: a link to a cloud folder only. Uploads belong to the authenticated dashboard.

### P8 · 404 and legal
- **404:** H1, one sentence, links to Home, Services and Contact.
- **Legal pages:** a narrow 760 px text layout with a table of contents.

---

## Dashboard (`dashboard.vioramemoriesinprints.com`)

### Shell

```
┌──────────┬───────────────────────────────────────────────────────────────────┐
│ [LOGO]   │ ⌕ Search jobs…                                  🔔 3   (Avatar ▾) │
│──────────│───────────────────────────────────────────────────────────────────│
│ Overview │  Page header: Title · breadcrumb               [Primary action]  │
│ Jobs     │                                                                   │
│ New req. │  content (max 1280px)                                             │
│ Files    │                                                                   │
│ ──────── │                                                                   │
│ Queue  ⓢ │  ⓢ = staff/admin only                                             │
│ Board  ⓢ │                                                                   │
│ Clients ⓐ│  ⓐ = admin only                                                   │
│ Team   ⓐ │                                                                   │
│──────────│                                                                   │
│ Account  │                                                                   │
└──────────┴───────────────────────────────────────────────────────────────────┘
```
- **Sidebar width:** 240 px on desktop, a 64 px icon rail between 1024 and 1279 px, and an off-canvas drawer under 1024 px.
- **Mobile:** a bottom tab bar (Overview, Jobs, New, Notifications) replaces the sidebar for clients.
- **Dev only:** a role switcher in the user menu (client / staff / admin) while running on the mock API.

### D1 · Login `/login`
A centred 400 px card: logo, email, password, "Sign in" and a "Forgot password?" link (disabled until phase B). A mock hint panel lists the fixture users in dev only. A `noindex` meta tag is always present.

### D2 · Overview `/`

```
CLIENT
│ Good morning, Priya                                              (New request) │
│ ┌ Awaiting your review ┐ ┌ In progress ┐ ┌ Delivered this month ┐  stat tiles  │
│ ACTION NEEDED: proofs awaiting review (list → proof review)                    │
│ RECENT JOBS: table (job, service, status, due, updated)                        │
│ RECENT ACTIVITY: timeline (last 10 events)                                     │

STAFF / ADMIN
│ ┌ New requests ┐ ┌ Due in 48h ┐ ┌ Awaiting client ┐ ┌ Overdue ┐               │
│ MY QUEUE (assigned to me, by due date) │ CHANGES REQUESTED (needs action)      │
│ RECENT ACTIVITY across clients                                                 │
```
Mobile: the stat tiles become a 2×2 grid; the tables become stacked list cards.

### D3 · New request `/requests/new` (client)

```
Stepper: 1 Service · 2 Brief & specs · 3 Files · 4 Review & submit
1 Service: category radio cards (7) → service select within the category
2 Brief: title*, description*, format/size, quantity/pages, brand guidelines ref,
         deadline* (date + time + time zone, default = the user's zone), priority (standard/urgent)
3 Files: dropzone (content, images, logos, references); or a cloud-folder link
4 Review: summary of all fields, edit links per step, (Submit request)
```
Mobile: one step per screen with sticky Back and Next at the bottom. The draft autosaves locally.

### D4 · Jobs list `/jobs`
A filter bar (status chips, service, due date range, search; staff also get client and assignee) sits over a table: Job # · Title · Service · Client *(staff)* · Status badge · Due · Updated. Cursor pagination. Mobile shows list cards with the status badge and due date.

### D5 · Job detail `/jobs/:id`

```
│ JOB-0142 · Weekly community paper — 24 pages       [status badge]   (Action ▾) │
│ Client · Service · Due 12 Jan 18:00 GMT · Revisions 1 of 2 · Assignee         │
│ Tabs: Overview | Proofs (2) | Files | Messages (5) | Activity                  │
│ ┌ Overview [8/12] ───────────────────────┐ ┌ Side [4/12] ───────────────────┐  │
│ │ Brief, specs, deadline, scope summary  │ │ Next step card ("Review proof   │  │
│ │                                        │ │ v2" → button)                   │  │
│ │                                        │ │ Key dates · People · Agreement  │  │
│ └────────────────────────────────────────┘ └─────────────────────────────────┘  │
```
- **Staff actions:** change status, assign, upload proof, upload final files, set the scope or quote.
- **Client actions:** accept the scope, review the proof, download the delivered files.
- **Mobile:** the side card moves to the top as the "Next step" banner, and the tabs become a scrollable row.

### D6 · Proof review `/jobs/:id/proofs/:proofId`

```
│ ← Back to job   Proof v2 of JOB-0142    [v1 | v2 ▾]          Page 3 / 24  ⊖ ⊕ │
│ ┌ thumbnails ┐ ┌──────────── proof canvas (image/PDF page) ────┐ ┌ comments ┐ │
│ │ p1 p2 p3 … │ │   click to drop a pin ①  ②                    │ │ ① text…  │ │
│ │            │ │                                               │ │ ② text…  │ │
│ └────────────┘ └───────────────────────────────────────────────┘ └──────────┘ │
│ STICKY DECISION BAR:  Revisions used 1 of 2   (Request changes)  (Approve ✓)  │
```
- **Approve** opens a confirmation dialog ("Approving confirms this version is final for handover").
- **Request changes** requires at least one comment or a note.
- **Mobile:** the thumbnails are hidden and the comments become a bottom sheet. Pins are placed by tapping (with a list view as the accessible alternative).

### D7 · Staff board `/board`
Columns: Submitted · Scoping · In design · Proof ready · Changes requested · Approved. Each card shows the job #, client, title, due date (red if overdue) and assignee avatar. Cards drag between columns; the keyboard alternative is a status menu on each card. Filters: assignee, client, due. Under 1024 px, the board becomes a grouped list.

### D8 · Clients `/clients` and client detail (admin)
- **List:** organisation, type, engagement model, active jobs, last activity.
- **Detail:** profile · contacts (invite user) · **agreement** (engagement model, revision allowance, standard turnaround, white-label notes, file specs) · jobs table.

### D9 · Files, notifications, account
- **Files:** a table of delivered files across jobs (name, job, version, size, delivered date, download).
- **Notifications:** a list with read/unread status and links.
- **Account:** profile, notification preferences, time zone.
