# 07 · API Contracts (draft)

> Stage 1 blueprint · Status: **awaiting approval** · **Draft only: nothing in this file is built in this phase.**
>
> Superseded in part by [09](09-roles-admin-backend-plan.md) §3 (2026-12-27): there is no scoping stage and no client acceptance before design starts.

These contracts are what the frontend builds against (through the mock API) and what the backend must implement later. At Stage 2 they become Zod schemas in `packages/contracts`, the single source of truth for both sides.

---

## 1. Conventions

| Topic | Rule |
|---|---|
| Base URLs | Public: `https://vioramemoriesinprints.com/api/public/v1` · Dashboard: `https://dashboard.vioramemoriesinprints.com/api/v1` (same-origin, no CORS) |
| Format | JSON, `camelCase` fields |
| IDs | Opaque strings with prefixes: `usr_…`, `org_…`, `job_…`, `prf_…`, `fil_…`, `msg_…`, `cmt_…`, `ntf_…`, `upl_…`. Jobs also have a human number (`JOB-0142`) |
| Dates | ISO 8601 in UTC (`2027-01-12T18:00:00Z`). Deadlines also carry the client's `timeZone` (IANA, e.g. `Europe/London`) for display |
| Pagination | Cursor-based: `?cursor=…&limit=25` returns `{ items, nextCursor \| null }` |
| Filtering and sorting | Query params, e.g. `?status=proof_ready,changes_requested&sort=-dueAt` |
| Auth | `__Host-viora_session` cookie (HttpOnly); mutating requests also send `X-CSRF-Token` |
| Errors | `{ error: { code, message, fields?: { [field]: message } } }` with HTTP 400, 401, 403, 404, 409, 413, 422 or 429 |
| Concurrency | Mutations on jobs send `If-Match: <version>`; a 409 means someone else changed the job |
| Access | Clients only ever see their own organisation's data (enforced on the server; the UI hides the rest too) |

## 2. Shared types

```ts
type Role = 'client' | 'staff' | 'admin';

type JobStatus =
  | 'submitted' | 'scoping' | 'in_design' | 'proof_ready' | 'changes_requested'
  | 'approved' | 'delivered' | 'closed' | 'on_hold' | 'cancelled';

type ServiceCategory =
  | 'publication_design' | 'creative_design' | 'print_marketing' | 'digital_design'
  | 'branding_corporate' | 'specialist_stationery' | 'white_label';

type EngagementModel = 'project' | 'monthly' | 'overflow_urgent' | 'dedicated_white_label';

type OrganisationType =
  | 'newspaper_publisher' | 'magazine_publisher' | 'commercial_printer' | 'book_specialist_publisher'
  | 'agency' | 'corporate_in_house' | 'funeral_memorial' | 'brand_organisation' | 'other';

interface UserSummary { id: string; name: string; avatarUrl?: string; role: Role }

interface FileRef {
  id: string; name: string; sizeBytes: number; mimeType: string;
  kind: 'brief_asset' | 'proof' | 'deliverable' | 'attachment';
  uploadedBy: UserSummary; uploadedAt: string;
}

interface Job {
  id: string; number: string;              // "JOB-0142"
  title: string; status: JobStatus; version: number;
  organisation: { id: string; name: string };
  service: { category: ServiceCategory; name: string };
  brief: { description: string; format?: string; quantity?: string;
           brandGuidelines?: string; cloudFolderUrl?: string };
  priority: 'standard' | 'urgent';
  dueAt: string; timeZone: string;
  revisions: { used: number };
  assignee?: UserSummary;
  scope?: { summary: string; quoteRef?: string; acceptedAt?: string };
  createdAt: string; updatedAt: string;
  nextAction: { actor: 'client' | 'staff'; label: string } | null;  // drives the "Next step" card
}
```

---

## 3. Public site

### `POST /api/public/v1/enquiries` (Contact / Request a quote)

```ts
// request
{
  name: string; email: string; company: string; country: string;     // ISO 3166 alpha-2
  organisationType: OrganisationType;
  services: ServiceCategory[];             // at least 1
  engagement: EngagementModel | 'not_sure';
  volume?: 'one_off' | 'weekly' | 'monthly' | 'ongoing_high_volume';
  deadline?: string;                       // date
  brief: string;                           // 20–5000 chars
  filesUrl?: string;                       // link to a cloud folder (no uploads on the public site)
  consent: true;
  website?: string;                        // honeypot — must be empty
}
// 202 Accepted
{ id: string; receivedAt: string }
```
Rate-limited per IP; validation errors return 422 with `fields`. This is the **only** endpoint the public site calls.

---

## 4. Dashboard

### 4.1 Auth and session

| Method & path | Request | Response | Used by |
|---|---|---|---|
| `POST /auth/login` | `{ email, password }` | `200 { user: Me }` + sets the cookie | D1 Login |
| `POST /auth/logout` | — | `204` | User menu |
| `GET /auth/session` | — | `200 { user: Me, csrfToken }` or `401` | App start, route guard |
| `POST /auth/password-reset` | `{ email }` | `202` | D1 (phase B) |

```ts
interface Me { id; name; email; role: Role; organisation?: { id; name };  // undefined for staff/admin
               timeZone: string; notificationPrefs: { email: boolean } }
```

### 4.2 Overview

`GET /overview` returns a role-aware summary (D2):
```ts
// client
{ counts: { awaitingReview: number; inProgress: number; deliveredThisMonth: number },
  actionNeeded: Array<{ job: JobSummary; proofId: string }>,
  recentJobs: JobSummary[]; activity: ActivityEvent[] }
// staff/admin
{ counts: { newRequests; dueIn48h; awaitingClient; overdue },
  myQueue: JobSummary[]; changesRequested: JobSummary[]; activity: ActivityEvent[] }
```
`JobSummary` is `Pick<Job, 'id'|'number'|'title'|'status'|'dueAt'|'timeZone'|'updatedAt'|'organisation'|'service'|'assignee'>`.

### 4.3 Jobs and requests

| Method & path | Request | Response | Who | Screen |
|---|---|---|---|---|
| `POST /jobs` | `{ title, brief, priority, dueAt, timeZone, uploadIds?: string[] }` | `201 Job` (status `submitted`; service = the organisation's `mainService`) | client | D3 submit |
| `GET /jobs` | `?status&category&organisationId&assigneeId&dueFrom&dueTo&q&cursor&limit&sort` | `{ items: JobSummary[], nextCursor }` | all (scoped) | D4, D7 |
| `GET /jobs/:id` | — | `Job` | all (scoped) | D5 |
| `PATCH /jobs/:id` | `{ status?, assigneeId?, dueAt?, scope?, serviceCategory? }` + `If-Match` | `Job` | staff/admin | D5, D7 |
| `POST /jobs/:id/accept-scope` | — | `Job` (status `in_design`) | client | D5 |
| `POST /jobs/:id/cancel` | `{ reason }` | `Job` | client (before `in_design`), admin | D5 |
| `GET /jobs/:id/activity` | `?cursor` | `{ items: ActivityEvent[], nextCursor }` | all | D5 tab |

The server enforces **status transitions**, following 03 §3.2. An invalid transition returns 409 `invalid_transition`.

```ts
interface ActivityEvent { id; at: string; actor: UserSummary;
  type: 'status_changed' | 'proof_uploaded' | 'proof_decision' | 'comment_added'
      | 'message_posted' | 'file_delivered' | 'assigned' | 'scope_set';
  jobId: string; data: Record<string, unknown> }
```

### 4.4 Uploads and files

Uploads use two steps, so large print files go straight to storage:

| Method & path | Request | Response |
|---|---|---|
| `POST /uploads` | `{ fileName, mimeType, sizeBytes, purpose: 'brief_asset' \| 'proof' \| 'deliverable' \| 'attachment', jobId? }` | `201 { uploadId, uploadUrl, method: 'PUT', headers, expiresAt }` |
| `PUT <uploadUrl>` | file bytes (to storage) | storage response |
| `POST /uploads/:uploadId/complete` | — | `FileRef` |
| `GET /jobs/:id/files` | `?kind` | `{ items: FileRef[] }` |
| `GET /files` | `?cursor` (client: files on jobs that are printing, delivered or closed) | `{ items: (FileRef & { job: JobSummary })[], nextCursor }` |
| `GET /files/:id/download` | — | `302` redirect to a short-lived signed URL. For clients, `403 download_locked` until the job is `printing`, `delivered` or `closed` |

Limits (proposed; configurable later):
- **Size:** 2 GB per file. Over the limit returns 413.
- **Accepted types:** PDF, INDD/IDML package as ZIP, AI, PSD, TIFF, JPG, PNG, SVG, DOCX, XLSX, TXT.

### 4.5 Proofs and review

| Method & path | Request | Response | Who | Screen |
|---|---|---|---|---|
| `GET /jobs/:id/proofs` | — | `{ items: ProofSummary[] }` | all | D5 tab |
| `POST /jobs/:id/proofs` | `{ uploadId, note? }` | `201 Proof` (job → `proof_ready`) | staff | D5 |
| `GET /proofs/:id` | — | `Proof` | all | D6 |
| `GET /proofs/:id/comments` | — | `{ items: ProofComment[] }` | all | D6 |
| `POST /proofs/:id/comments` | `{ body, page?, x?, y? }` (x and y are 0–1 fractions of the page) | `201 ProofComment` | all | D6 |
| `PATCH /proof-comments/:id` | `{ resolved: boolean }` | `ProofComment` | staff | D6 |
| `POST /proofs/:id/decision` | `{ decision: 'approve' \| 'request_changes', note? }` | `{ proof: Proof, job: Job }` | client | D6 decision bar |

```ts
interface Proof { id; jobId; version: number;           // v1, v2…
  file: FileRef; pageCount: number;
  pages: Array<{ number: number; previewUrl: string; width: number; height: number }>;
  decision?: { value: 'approved' | 'changes_requested'; by: UserSummary; at: string; note?: string };
  createdAt: string }
interface ProofComment { id; proofId; author: UserSummary; body: string;
  page?: number; x?: number; y?: number; resolved: boolean; createdAt: string }
```
Rules:
- `request_changes` requires at least one comment on the proof or a `note`.
- There is no limit on how many times a client can ask for changes (decided 2026-12-27)

### 4.6 Messages

| Method & path | Request | Response |
|---|---|---|
| `GET /jobs/:id/messages` | `?cursor` | `{ items: Message[], nextCursor }` |
| `POST /jobs/:id/messages` | `{ body, uploadIds?: string[] }` | `201 Message` |

`Message = { id, jobId, author: UserSummary, body, attachments: FileRef[], createdAt }`

### 4.7 Notifications

| Method & path | Response |
|---|---|
| `GET /notifications?unread=true&cursor` | `{ items: Notification[], nextCursor, unreadCount }` |
| `POST /notifications/read` with `{ ids: string[] } \| { all: true }` | `204` |

`Notification = { id, type: ActivityEvent['type'], jobId, title, at, readAt? }`

### 4.8 Clients, team and account (admin and staff)

| Method & path | Request | Response | Screen |
|---|---|---|---|
| `GET /organisations` | `?q&cursor` | `{ items: OrganisationSummary[], nextCursor }` | D8 list |
| `POST /organisations` | `{ name, type, country, agreement }` | `201 Organisation` | D8 |
| `GET /organisations/:id` | — | `Organisation` | D8 detail |
| `PATCH /organisations/:id` | partial `Organisation` | `Organisation` | D8 |
| `POST /organisations/:id/invites` | `{ email, name }` | `201 { inviteId }` | D8 contacts |
| `GET /log` | `?days&q&by&org&kind&limit` | `{ items: LogEntry[]; total }`, read-only: no route edits or deletes an entry | Activity log (owner, admin) |
| `GET/PATCH /settings` | partial `StudioSettings` | `StudioSettings` | Settings (owner) |
| `GET /settings/new-client` | — | `NewClientDefaults` | Add client (owner, admin) |
| `GET /team` | — | `{ items: (UserSummary & { email; active: boolean })[] }` | Team |
| `POST /team/invites` | `{ email, name, role: 'staff' \| 'admin' }` | `201 { inviteId }` | Team |
| `GET /me` / `PATCH /me` | `{ name?, timeZone?, notificationPrefs? }` | `Me` | D9 Account |
| `GET /organisation` | — | `Organisation` (client's own, read-only) | Client org page |

```ts
interface Organisation { id; name; type: OrganisationType; country: string; mainService: ServiceCategory;
  contacts: Array<UserSummary & { email: string }>;
  agreement: { engagementModel: EngagementModel;
               standardTurnaround?: string;          // e.g. "48h", "next business day"
               whiteLabelNotes?: string; fileSpecs?: string };
  activeJobs: number; createdAt: string }
```

---

## 5. Screen → data map

| Screen | Calls |
|---|---|
| Public: Contact | `POST /enquiries` |
| Public: all other pages | none (static content collections) |
| D1 Login | `POST /auth/login`, `GET /auth/session` |
| D2 Overview | `GET /overview` |
| D3 New request | `GET /organisation` (main service), `POST /uploads` (+ PUT, complete), `POST /jobs` |
| D4 Jobs list | `GET /jobs` |
| D5 Job detail | `GET /jobs/:id`, `GET /jobs/:id/proofs`, `/files`, `/messages`, `/activity`, `PATCH /jobs/:id`, `POST /jobs/:id/accept-scope` |
| D6 Proof review | `GET /proofs/:id`, `GET/POST /proofs/:id/comments`, `POST /proofs/:id/decision` |
| D7 Board | `GET /jobs?status=…`, `PATCH /jobs/:id` |
| D8 Clients | `GET/POST/PATCH /organisations…`, `POST /organisations/:id/invites` |
| D9 Files / Notifications / Account | `GET /files`, `GET /files/:id/download`, `GET/POST /notifications…`, `GET/PATCH /me` |
| Shell (every screen) | `GET /auth/session`, `GET /notifications?unread=true` (unread count, polled every 60 s; push notifications are phase B) |

## 6. Open items for the backend phase
- Email notifications (proof ready, changes requested, delivered): templates and triggers.
- File storage provider and virus scanning for uploads.
- Proof page rendering (PDF to page images) and retention policy.
- Audit log of approvals (who approved which version, and when). Important for white-label accountability.
- Data retention and GDPR export and delete for client data (UK and EU clients).
- **Enforce on the server, not just the UI:** org scoping, status transitions, deleting proof versions when a job closes, and the client download lock. The mock API's rules (`apps/dashboard/src/mocks/handlers.ts`) are the reference, and `handlers.test.ts` lists the expected behaviour.
- **Contract test:** `apps/dashboard/test/contracts.test.ts` checks every read endpoint against `@viora/contracts` for each role. Point it at the real API to accept the backend.
- Validate every request body with the shared zod schemas (`NewJobRequest`, `JobPatch`, `Agreement.partial()`, …).
- Cursor paging: the demo returns `nextCursor: null` everywhere. The real API needs it for `/jobs`, `/files`, `/activity` and `/notifications`.
- Sessions: HttpOnly secure cookie plus CSRF token (the demo uses sessionStorage); real sign-in, invites and password reset.
- Optimistic concurrency: `If-Match` on job version (the demo doesn't check it).
