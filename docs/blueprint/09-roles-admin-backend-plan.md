# 09 · Roles, Admin, Reports and Backend Plan

> Status: **A1 to A6 and the backend are built; what is left is marked in the tables below. The demo was removed on 2026-12-28** · Written 2026-12-27
>
> This file replaces the role table in 03 §3.1, extends the job stages in 03 §3.2, and proposes a change to the hosting plan in 03 §4.1 and 05 §5. The rest of 01–08 still applies.

**Labels:** **Agreed** = you said yes. **Suggested** = my default, used unless you change it. **Open** = needs your answer (all listed in §9).

---

## 1. Where we are today

- The dashboard runs on **real data only**: Google sign-in, the API on Render, the Neon database and R2 file storage.
- It has the five roles in §2, checked against one shared list: [permissions.ts](../../packages/contracts/src/permissions.ts).
- Designers and proofreaders see only their own jobs. Clients see "Viora studio" instead of team names.
- Stage changes, due date changes and an activity log are saved. Reports are worked out from them.
- The automated tests use a made-up studio (`apps/dashboard/test`). It is never part of the app.
- Owners and admins can add, edit, archive and restore clients, manage contacts, create jobs for a client, and manage the team (rules in §4).
- **No money in the system (decided 2026-12-27).** Prices, contracts, credit and invoices are agreed by email, outside the website and dashboard. The quote value built earlier was removed, and so were the money switch and the Money screen (A7).
- Every change is in the activity log, with search, filters and CSV. Tests fail if a permitted action changes something without logging it.
- Owners can set what new clients start with, the largest upload (2 GB at most) and when to ask about final files. **The question itself isn't asked until B4**, when real storage is connected.
- The list of services isn't in Settings, because the public website uses the same list.
- Invites don't send real emails until B2.
- Every proof goes through the internal check (§3) before the client can see it.
- The client overview and the job page with proof review are finished in the new design.

---

## 2. Roles (agreed)

| Role | Responsibility |
|---|---|
| **Owner** | Runs the business. Full access, including roles and settings |
| **Admin** | Runs daily work: requests, assignments, deadlines, clients, team |
| **Designer** | Designs, uploads proofs, fixes comments |
| **Proofreader** | Checks each proof before the client sees it |
| **Client** | Sends requests, approves proofs |

### Who can do what

"Assigned" means only jobs that person is assigned to.

| Action | Owner | Admin | Designer | Proofreader | Client |
|---|---|---|---|---|---|
| See jobs, files and messages | All | All | Assigned | Assigned | Own organization |
| Create a job | ✓ | ✓ for a client | – | – | ✓ |
| Assign a job to start design, change people or the due date | ✓ | ✓ | – | – | – |
| Upload a proof | ✓ | ✓ | Assigned | – | – |
| Pass or return a proof in the internal check | ✓ | ✓ | – | Assigned | – |
| Skip the internal check, with a reason | ✓ | ✓ | – | – | – |
| Approve a proof or request changes | On behalf, logged | On behalf, logged | – | – | ✓ |
| Upload final files | ✓ | ✓ | Assigned | – | – |
| Mark as printing or delivered | ✓ | ✓ | – | – | – |
| Add, edit or archive a client | ✓ | ✓ | – | – | – |
| Invite or deactivate designers, proofreaders and clients | ✓ | ✓ | – | – | – |
| Add, change or remove admins and owners | ✓ | – | – | – | – |
| Work reports and delivery figures | ✓ | ✓ | Own figures | Own figures | – (decided 2026-12-27: they see their finished files instead) |
| Activity log | ✓ | ✓ | – | – | – |
| Business settings | ✓ | – | – | – | – |

### Rules that can't be switched off
1. There is always at least one active owner. The last one can't be removed or demoted.
2. Nobody can edit or delete the activity log, including owners.
3. Nobody can do the internal check on a proof they uploaded.
4. "Approved on behalf of the client" needs a reason, and always shows who recorded it.
5. Clients never see internal checks, internal notes or other clients.
6. People are deactivated, never deleted, so history stays correct.

Not planned: custom permissions per person, a project manager role, and separate client viewer/approver roles. Add them when there's a real need.

---

## 3. Job flow with the internal check (agreed, built)

```mermaid
flowchart LR
  A[Submitted] -->|owner or admin assigns| C[In design]
  C -->|designer uploads proof| D[Internal check]
  D -->|returned with comments| C
  D -->|passed| E[Client review]
  E -->|changes requested| F[Changes requested]
  F -->|designer uploads proof| D
  E -->|approved| G[Approved]
  G --> H[Printing]
  G --> I[Delivered]
  H --> I
  I --> J[Closed]
```

- **No scoping step (decided 2026-12-27).** Once a client submits a request, they aren't asked to agree to anything before design. An owner or admin sets the service, designer, proofreader and due date, and design starts at once. This removes the `scoping` stage, the scope text and `POST /jobs/:id/accept-scope` from 03, 04 and 07.
- The designer and proofreader are both required, and must be different people. The form suggests whoever finished most of that client's jobs, if they did at least three, and shows how many open jobs each person has.
- Changing the client's due date needs a reason, and the client is told the date changed.
- **No limit on changes (decided 2026-12-27).** A client can ask for changes as many times as they need. The count is kept for reports only. This replaces the revision allowance in 03 and 07.
- **Closing a job deletes its proof versions (decided 2026-12-27).** Every proof file goes for good, including the approved one. The final files, the files the client sent, and the record of comments and approvals stay. Closing asks for confirmation and is logged. Cancelled jobs keep their files.
- **Clients can't download anything until the job is marked printing or delivered.** Before that they can only view proofs on screen.
- New status: `internal_check`. On hold and cancelled work as they do now.
- Clients see "In design" during a first check, and "Changes in progress" during later ones.
- A proof, its file, its comments and its notification stay hidden from the client **until it passes**. The API must leave them out, not just the screen.
- An internal return doesn't count as a client change.
- A returned proof and its replacement share a version number, so the client never sees a gap. The studio sees returned ones as "v1 draft 1".
- Comments made during the check stay studio-only, even after the proof passes.
- Every proof is checked. An owner or admin can skip the check with a reason.
- Each job has a **designer** and a **proofreader**. If no proofreader is set, the job appears in the admin's "needs a decision" list.

---

## 4. New screens

| # | Screen | Who | What it shows |
|---|---|---|---|
| S1 | Overview | Owner, admin | Needs a decision (overdue, unassigned, stuck), jobs by stage, team workload, next 14 days, clients at risk |
| S2 | Reports | Owner, admin | Delivery, workflow, quality, clients, team. Filters for date, client, service and person. CSV export. Every chart opens the jobs behind it |
| S3 | Client page | Owner, admin | Report, jobs, files, contacts, agreement and history. Add, edit, archive |
| S4 | Team page | Owner, admin | Workload, role, access, deactivate |
| S5 | Check queue and check screen | Proofreader | Proofs waiting, the brief beside the page, pinned internal comments, Pass / Return |
| S6 | My work | Designer | Assigned jobs by deadline, returned proofs, open comments |
| S7 | Activity log | Owner, admin | Who changed what and when, with search and export |
| S8 | Settings | Owner | Default engagement and turnaround for new clients, file limits |

### Rules for clients and the team
Agreed 2026-12-27, built in A5.

- **Archiving a client** is refused while they have open jobs, including jobs on hold. Afterwards their contacts can't sign in, everything is kept, and only restoring is possible.
- **Deactivating someone** signs them out at their next request. Their open jobs, as designer or proofreader, must be handed over in the same step. Finished work keeps their name.
- **Changing a role** needs the same handover when the new role can't do the work they hold.
- **The last active owner** can't be deactivated or change role. An owner who hasn't accepted the invite doesn't count.
- **Only owners** can add, change or deactivate admins and owners.
- **A job created for a client** either starts design at once or waits in the Queue. The client gets one notification. Who created it and which contact asked for it are kept in the studio's history only.
- **An invited person** can't be given jobs until they first sign in. One email address belongs to one person.

### How the report figures are defined
Agreed 2026-12-27. Reports cover jobs delivered in the last 4, 12 or 26 weeks.

| Figure | Definition |
|---|---|
| On time | Delivered at or before the due date. If the due date was moved, the report shows both the original and the current date |
| Turnaround | Assigned (design starts) to delivered, not counting time on hold |
| Time in stage | Total time in each status, split into "waiting on us" and "waiting on the client" |
| First-time approval | Client approved v1 without requesting changes |
| Revision rounds | Rounds requested by the client. Internal returns are counted separately |
| Caught internally | Proofs returned in the internal check, out of all proofs checked. Skipped checks aren't counted |
| Usual time in a stage | The median of finished stays in that stage. Needs at least five, and leaves out stays cut short by a hold or cancellation |
| Slow | In its present stage for more than twice the usual time |
| Needs a decision | Overdue, no designer, a proof waiting with no proofreader, due within 24 hours and not approved, or slow. Never a job on hold |
| Client to watch | Has an overdue job, or made half as many requests or fewer in the last 30 days as in the 30 before (when that was at least two) |
| Workload | Open jobs per person, by due date. Shown without a ranking |

### New data to save
- **Stage history:** job, from, to, who, when
- **Due date changes:** old date, new date, who, why
- **Activity log entries for everything**, including agreements, invites, role changes and resolved comments, which aren't logged today
- **Internal check:** passed or returned, by whom, when, and the reason if skipped
- **Proofreader** on each job

History can't be rebuilt later. That's why this comes first in the build order.

---

## 5. Is Redis the right tool here?

**Short answer: it's a useful helper, but it shouldn't be the main place for logins or chat.** Both need a permanent database (Postgres). Redis is best for data you can afford to lose.

| Use | Redis? | Why |
|---|---|---|
| Limiting login, password reset and contact form attempts | **Yes, from day one** | Short-lived counters are exactly what Redis is for |
| Login sessions | **Postgres first** | We need to list sessions, and end them at once when someone leaves. With this team size, a database lookup is fast enough |
| Caching sessions | **Not yet** | It adds a Redis command to every request, and a removed user could stay signed in until the cache clears |
| Passwords | **Never** | Only a hash is stored, in Postgres |
| Chat messages (Jobs → Messages) | **No, use Postgres** | They're client records. They must be permanent, searchable, backed up and linked to the job |
| Showing new messages instantly | **Later, if needed** | Redis can announce "there's a new message" while the message itself lives in Postgres. Start by checking every 10 seconds while the tab is open |
| Caching heavy reports | **Later, if needed** | Only if a report is measurably slow |
| List of PDFs waiting for previews | **No, use Postgres** | Each upload is saved as a task in Postgres, then the API starts the PDF worker. A failed task stays on the list and is retried |

Your free Upstash plan should be enough: it includes 256 MB and 500,000 commands a month.

---

## 6. Cloudflare R2 for files

R2 is a good fit. Downloads out of R2 carry no bandwidth fee, which matters with large print files.

- **Private bucket.** Files open only through short-lived links, made after the server checks permission.
- **Files never pass through our server.** The browser uploads to and downloads from R2 directly.
- **Two buckets:** one for testing, one for live.
- **Download lock stays:** clients get final files only at printing, delivered or closed.
- **Large files upload in parts.** Cloudflare recommends a single upload only below about 100 MB, and our limit is 2 GB. The draft API in 07 §4.4 supports only single uploads, so it needs extending.
- **Check after upload:** size and file type are checked on the server before a file is accepted.
- **Risky file types are refused** (built 2026-12-28): programs, scripts, shortcuts and disk images, by name, for everyone. It can't see inside a ZIP.
- **Virus scan** before anyone on the team opens a client's file. For now by hand, with Microsoft Defender; an automatic paid service later.
- **Page previews:** the PDF worker (Google Cloud Run) turns each PDF into a small thumbnail and a full-size image per page. The proof viewer already expects both.
- **Security header:** the R2 address must be added to the dashboard's allowed list (`connect-src`, `img-src`), or uploads and previews will be blocked.

---

## 7. Services and subscriptions

Prices were checked on 2026-12-27, from provider pages where possible and third-party articles otherwise. Confirm each one before paying.

### You already have
| Service | Use |
|---|---|
| Cloudflare R2 | Files. 10 GB free, then $0.015 per GB each month |
| Upstash Redis | Attempt limits. Free plan is enough to start |
| Vercel | Hosts the site and dashboard. **Check your plan:** the free Hobby plan is for non-commercial use only, so a business needs Pro, at $20 per developer each month |
| GitHub | Code |

### Services to add
| Need | Service | Free to start | After that |
|---|---|---|---|
| **API server** | Render, Ohio | 750 hours a month, 0.1 CPU, 512 MB. Sleeps after 15 idle minutes and takes about a minute to wake | $7 a month, always on, 0.5 CPU |
| **PDF worker** (previews, virus scans) | Google Cloud Run, Columbus, Ohio (`us-east5`) | A monthly allowance, roughly several hundred proofs by our estimate. Needs a payment card | Pay only for the time it runs |
| **Database** | Neon Postgres, Ohio (`us-east-2`) | 1 GB. Undo covers only the last 6 hours | Pay for use, up to about $20 a month at our size. Undo covers up to 7 days |
| **Email sending** (invites, password resets, proof ready) | Resend | 3,000 a month, 100 a day | About $20 a month |
| **Error alerts** | Sentry | One user | About $26 a month |
| **Business mailbox** on your domain | Any provider you like | Depends on provider | Depends on provider |

### Cost stages

| Stage | When | What you pay for | Rough total per month |
|---|---|---|---|
| **1. Build and test** | A1–B7, fictional data only | Nothing new. Vercel Pro applies already if the public site is live for the business | **$0** for the new services, plus $20 if Vercel Pro is needed |
| **2. Pilot and first clients** | From B8 | Vercel Pro $20, Render $7, Neon by use | **$30–50** |
| **3. Growing** | When a free limit is reached | Stage 2, plus email, error alerts, extra file storage and PDF time as each one passes its limit | **About $75–100** |

**Move from stage 1 to stage 2 before the first real client, whatever the traffic.** A sleeping server and a 6-hour undo window aren't acceptable for client work.

**When to upgrade within a stage**

| Service | Upgrade when |
|---|---|
| Render | Before the first real client. After that, if pages feel slow or more than about 50 people are active at once |
| Resend | Close to 100 emails in a day. The free plan stops sending at the limit |
| Neon | Before the first real client, or near 1 GB |
| R2 and Upstash | Nothing to do beyond adding a card: usage above the free allowance is billed |
| Sentry | A second person needs access |

**Capacity of the free API server:** about 10–20 people active at once. This is an estimate, to be replaced by a load test in B8. The 750 hours cover one server running all month, but **not** a test server and a live server both running all month.

**Spending safety:** set a budget alert on Google Cloud, a monthly budget on Upstash, and a cap on how many PDFs are processed at once.

### Free software, no subscription
- **Login:** Better Auth, which keeps users in our own database. It should include two-step login for owners and admins.
- **API:** Hono, sharing the existing `@viora/contracts` rules.

### Not needed now
A paid queue service, a paid chat service, a paid login service, a separate search engine, a second file store, an analytics suite for the dashboard, or a mobile app.

### Hosting change from the original plan
05 planned one server running Caddy. Since then, both apps have moved to Vercel. I suggest keeping them there, with the API on Render and the PDF worker on Google Cloud Run:

```
Browser ──▶ dashboard.vioramemoriesinprints.com (Vercel)
              ├─ screens
              └─ /api/* ──forwarded──▶ API (Render) ──▶ Postgres (Neon)
                                          ├──▶ Redis (Upstash): attempt limits
                                          ├──▶ Resend: emails
                                          └──▶ starts PDF worker (Cloud Run)
                                                 ├─ reads the PDF from R2
                                                 ├─ scans it, saves page images to R2
                                                 └─ tells the API it's done
Browser ◀──── files, direct ────▶ R2
```

- Forwarding `/api` keeps everything on one address, so the secure cookie design in 03 §4.3 still works.
- **Why the API isn't on Vercel:** its functions accept request bodies up to 4.5 MB by default, and a small server is simpler to run.
- **Changed 2026-12-28: no PDF worker.** The designer's browser draws the page pictures (PDF.js) and uploads them with the proof. The worker points below are kept only as a fallback, if proofs become too large for that.
- **Why the PDF worker is separate:** a large PDF can use a lot of memory, and would slow the dashboard down for everyone. On Cloud Run it runs only when a proof is uploaded, so there's no monthly fee for waiting.
- **If the worker fails:** the task is retried, and the team sees "Preview failed, try again" on the proof. The client isn't notified until the previews are ready and the proof has passed the internal check.
- **Decided 2026-12-27:** the API, worker and database are all in Ohio, because most clients will be in the USA. Neon's region can't be changed later without moving the data. UK and EU clients' data is therefore stored in the USA, so the privacy terms must cover that transfer (§9, question 10).

---

## 8. Build order

Two tracks. **Track A** improves the demo and needs no accounts. **Track B** makes it real.

```mermaid
flowchart TD
  A1[A1 Roles, permissions, history] --> A2[A2 Internal check]
  A1 --> A4[A4 Reports]
  A2 --> A3[A3 Owner and admin overview]
  A2 --> A4
  A1 --> A5[A5 Clients and team]
  A1 --> A6[A6 Activity log and settings]
  A2 --> B1[B1 Database and API base]
  B0[B0 Accounts and hosting] --> B1
  B1 --> B2[B2 Login and email]
  B2 --> B3[B3 Jobs, clients, team]
  B3 --> B4[B4 Files on R2]
  B4 --> B5[B5 PDF previews and scans]
  B3 --> B6[B6 Messages and notifications]
  B3 --> B7[B7 Reports from real data]
  A4 --> B7
  B5 --> B8[B8 Security check and pilot]
  B6 --> B8
  B7 --> B8
```

### Track A: screens, on demo data

| Step | Build | Needs first | Done when |
|---|---|---|---|
| **A1 ✓ built** | Five roles, one shared permission list, stage history, full logging, proofreader on jobs, six months of demo data | – | Tests prove each role can do only what §2 allows |
| **A2 ✓ built** | Internal check, S5 and S6 | A1 | Tests prove a client can't see an unchecked proof by any route |
| **A3 ✓ built** | S1 Overview | A1, A2 | Every number opens the jobs behind it |
| **A4 ✓ built** | S2 Reports | A1, A2, figures in §4 agreed | Every figure has a test, and CSV matches the screen |
| **A5 ✓ built** | S3 Clients, S4 Team | A1 | The last owner can't be removed |
| **A6 ✓ built** | S7 Activity log, S8 Settings | A1 | Every change in A1–A5 appears in the log |

### Track B: the real system

| Step | Build | Needs first | Done when |
|---|---|---|---|
| **B0** (code built, accounts in progress) | Accounts on free plans, regions, test setup, Google budget alert, dashboard domain | §9 answers | Empty test setup is reachable |
| **B1** | Database tables, API base, backups | A1, A2, B0 | The existing contract tests run against the real API |
| **B2** (Sign in with Google, real team and client invitations by email, and the activity log for them built 2026-12-27; by invitation only. The public quote form is emailed to the studio, with attempt limits, built 2026-12-28. Password login, reset and sign-in limits still to do) | Login, invites, password reset, attempt limits, email | B1 | A deactivated person is signed out at once |
| **B3** (Built 2026-12-28: requests, assigning, stages, due dates, checks, approvals, messages, reports, settings and the log, on the same rules as the demo. Sending a proof or a final file waits for B4) | Jobs, checks, clients, team | B2 | The demo's rule tests pass on the real API |
| **B4** (Uploads in parts, downloads, the client lock and deleting proofs at closing built 2026-12-28. Asking owners about old final files is still to do: the first could be due 6 months after a job closes) | Uploads and downloads on R2 | B3 | A 2 GB file uploads, owners are asked about old final files, locked files can't be opened, and closing a job removes its proof files and page previews from R2 |
| **B5** (Changed 2026-12-28: the designer's browser draws the page pictures while uploading, so Google Cloud Run isn't needed. Built. The virus scan is still to do, and needs a new home) | PDF worker on Google Cloud Run: previews and virus scan | B4 | A 24-page tabloid PDF opens quickly in the viewer, and a failed PDF can be retried |
| **B6** | Messages, notifications, emails | B3 | A new message shows within 10 seconds |
| **B7** | Reports from the database | B3, A4 | Figures match hand-checked examples |
| **B8** | Move to cost stage 2, separate live setup, load test, security review, restore a backup for real, pilot with one friendly client | B5–B7 | Pilot finishes one real job from request to delivery |

### Why this order
- **A1 comes first** because every other screen depends on roles, and lost history can't be recovered.
- **A2 comes before the database** because it changes job stages. Changing them after real data exists is slower and riskier.
- **A3–A6 and B0–B2 can overlap.** They don't block each other once A2 is finished.
- **Real client files wait for B8.** Until then, everything stays on fictional data.

---

## 9. Decisions needed from you

| # | Question | My suggestion | Blocks |
|---|---|---|---|
| 1 | Who are the owners? | Two people, in case one loses access | B0 |
| 2 | Internal check on every proof? | **Decided 2026-12-27:** yes, and owners and admins can skip it with a logged reason | – |
| 3 | Money: do we store a quote value per job? | **Decided 2026-12-27:** no. Money is handled by contract or credit, over email | – |
| 5 | Do clients see the designer's name? | **Decided 2026-12-27:** no, they see "Viora studio" | – |
| 6 | Which Vercel plan are you on? | Pro, before real business use | B0 |
| 7 | Do you already have a Postgres database? | **Decided 2026-12-27:** Neon, in Ohio. Created and empty | – |
| 8 | Are Render, Google Cloud Run and Resend acceptable? | **Decided 2026-12-27:** yes, all three | – |
| 9 | How long do we keep final files and client files after a job closes? (Proof versions go at closing) | 12 months, then ask before deleting | B4 |
| 10 | Who writes the privacy terms and client data agreement? | A lawyer. UK and EU client data may be handled by a team outside those regions | B8 |

---

## 10. Your further changes

You mentioned a few more changes. Add them here, and each gets a place in the build order before we start.

| # | Change | Affects roles, stages or saved data? | Goes in step |
|---|---|---|---|
| 1 | | | |
| 2 | | | |
| 3 | | | |

**How to place one:** if it changes roles, job stages or what we save, it belongs in **A1 or A2**, before the database. If it's a new screen or a visual change, it can go in A3–A6 or later.

---

## 11. Keeping keys safe

- Never put R2, Redis, database or email keys in chat, in this file or in GitHub.
- They go only in the hosting providers' private settings, with separate keys for test and live.
- Use an R2 key limited to our buckets, not a full account key.
- Give the API a Google key that can only start the PDF worker, nothing else.

---

## Sources

[Upstash pricing](https://upstash.com/pricing/redis) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [R2 uploads](https://developers.cloudflare.com/r2/objects/upload-objects/) · [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines) · [Vercel pricing](https://vercel.com/pricing) · [Vercel function limits](https://vercel.com/docs/functions/limitations) · [Neon plans](https://neon.com/docs/introduction/plans) · [Neon regions](https://neon.com/docs/introduction/regions) · [Render pricing](https://render.com/pricing) · [Render free tier](https://render.com/articles/platforms-with-a-real-free-tier-for-developers-in-2026) · [Render regions](https://render.com/docs/regions) · [Cloud Run pricing](https://cloud.google.com/run/pricing) · [Resend pricing](https://resend.com/pricing) · [Sentry pricing](https://sentry.io/pricing)
