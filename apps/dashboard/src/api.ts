/**
 * Service layer + TanStack Query hooks. Screens use these hooks only — never http() or the mocks directly,
 * so swapping the mock API for the real backend changes nothing here.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { ActivityEvent, ClientOverview, ClientPatch, ClientRecord, ContactPatch, DesignerChoice, FileRef, HistoryEvent, Invite, Job, JobPatch, JobStatus, JobSummary, JobView, LogEntry, LogFilter, ManagerOverview, Me, Message, NewClient, NewClientDefaults, NewClientJob, NewJobRequest, Notification, Organisation, Proof, ProofCheckRequest, ProofComment, Report, ReportFilter, ReportSet, StaffOverview, TeamInvite, TeamPatch, TeamRecord, SettingsPatch, StudioSettings } from "@viora/contracts";
import { changeReal, directory, endGoogle, isDemo, realMe, setRealMe } from "./lib/google.ts";
import { ApiError, http, MOCKING, setCsrfToken, uploadFile } from "./lib/http.ts";

type Page<T> = { items: T[]; nextCursor: string | null };
export type FileWithJob = FileRef & { job: JobSummary };

// ---------------------------------------------------------------- session
export const sessionQuery = {
  queryKey: ["session"],
  queryFn: async () => {
    try {
      // Checked on every page load, so someone who lost access is signed out here too
      if (MOCKING && realMe() && !(await syncReal().catch(() => true))) return null;
      const s = await http<{ user: Me; csrfToken: string }>("GET", "/auth/session");
      setCsrfToken(s.csrfToken);
      return s.user;
    } catch {
      return null;
    }
  },
  staleTime: Infinity,
};
export const useMe = () => useQuery(sessionQuery).data!;

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    onMutate: () => setRealMe(null),
    mutationFn: (v: { email: string; password: string }) => http<{ user: Me }>("POST", "/auth/login", v),
    onSuccess: (r) => {
      qc.clear();
      qc.setQueryData(["session"], r.user);
    },
  });
}
/** Loads the real people and clients from the API. False when nobody is signed in there. */
async function syncReal() {
  const d = await directory();
  if (d) await http("POST", "/auth/google", d);
  else if (realMe()) await http("POST", "/auth/logout");
  setRealMe(d?.me ?? null);
  return !!d;
}
/** Back from Google. */
export async function finishGoogle(qc: QueryClient) {
  const ok = await syncReal().catch(() => false);
  qc.clear();
  return ok;
}
export async function logout(qc: QueryClient) {
  if (realMe()) await endGoogle();
  setRealMe(null);
  await http("POST", "/auth/logout");
  qc.clear();
  qc.setQueryData(["session"], null);
}
export async function resetDemo(qc: QueryClient) {
  await http("POST", "/demo/reset");
  if (realMe()) await syncReal(); // the real people and clients come back
  await qc.invalidateQueries();
}

// ---------------------------------------------------------------- reads
export const useOverview = <T extends ClientOverview | StaffOverview | ManagerOverview>() => useQuery({ queryKey: ["overview"], queryFn: () => http<T>("GET", "/overview") });
/** `assignee: "none"` finds jobs without a designer. `view` is for managers. */
export type JobsFilter = { status?: JobStatus[]; q?: string; view?: JobView; assignee?: string; proofreader?: string; org?: string; report?: ReportSet; week?: number } & Partial<Pick<ReportFilter, "weeks" | "service" | "checker">>;
const query = (f: object) => new URLSearchParams(Object.entries(f).flatMap(([k, v]) => (v === undefined || v === "" || (Array.isArray(v) && !v.length) ? [] : [[k, String(v)]])));
export const useJobs = (f: JobsFilter = {}) => {
  return useQuery({ queryKey: ["jobs", f], queryFn: () => http<Page<JobSummary>>("GET", `/jobs?${query(f)}`) });
};
/** Keeps the last report on screen while a changed filter loads. */
export const useReport = (f: Partial<ReportFilter>) => useQuery({ queryKey: ["report", f], queryFn: () => http<Report>("GET", `/reports?${query(f)}`), placeholderData: keepPreviousData });
export const useJob = (id: string) => useQuery({ queryKey: ["job", id], queryFn: () => http<Job>("GET", `/jobs/${id}`) });
/** For a job, or for a client before there is one. */
export const useDesigners = (of: { job: string } | { org: string }) => {
  const path = "job" in of ? `/jobs/${of.job}` : `/organisations/${of.org}`;
  return useQuery({ queryKey: ["designers", path], queryFn: () => http<DesignerChoice>("GET", `${path}/designers`) });
};
export const useProofs = (jobId: string) => useQuery({ queryKey: ["job", jobId, "proofs"], queryFn: () => http<{ items: Proof[] }>("GET", `/jobs/${jobId}/proofs`) });
export const useComments = (proofId: string | undefined) => useQuery({ enabled: !!proofId, queryKey: ["proof", proofId, "comments"], queryFn: () => http<{ items: ProofComment[] }>("GET", `/proofs/${proofId}/comments`) });
export const useJobFiles = (jobId: string) => useQuery({ queryKey: ["job", jobId, "files"], queryFn: () => http<{ items: FileRef[] }>("GET", `/jobs/${jobId}/files`) });
export const useMessages = (jobId: string) => useQuery({ queryKey: ["job", jobId, "messages"], queryFn: () => http<Page<Message>>("GET", `/jobs/${jobId}/messages`) });
export const useActivity = (jobId: string) => useQuery({ queryKey: ["job", jobId, "activity"], queryFn: () => http<Page<ActivityEvent>>("GET", `/jobs/${jobId}/activity`) });
/** Final files, or with `org` every file of that client. */
export const useAllFiles = (org?: string) => useQuery({ queryKey: ["files", org], queryFn: () => http<Page<FileWithJob>>("GET", org ? `/files?org=${org}` : "/files") });
export const useNotifications = () =>
  useQuery({ queryKey: ["notifications"], queryFn: () => http<Page<Notification> & { unreadCount: number }>("GET", "/notifications"), refetchInterval: 60_000 });
/** Archived clients are included. */
export const useClients = () => useQuery({ queryKey: ["clients"], queryFn: () => http<Page<ClientRecord>>("GET", "/organisations") });
export const useClient = (id: string) => useQuery({ queryKey: ["client", id], queryFn: () => http<ClientRecord>("GET", `/organisations/${id}`) });
export const useClientHistory = (id: string) => useQuery({ queryKey: ["client", id, "history"], queryFn: () => http<Page<HistoryEvent>>("GET", `/organisations/${id}/history`) });
/** The signed-in client's own organization. */
export const useOrganisation = () => useQuery({ queryKey: ["org"], queryFn: () => http<Organisation>("GET", "/organisation") });
/** Everyone, including people who were deactivated or haven't accepted yet. */
export const useTeam = (enabled = true) => useQuery({ enabled, queryKey: ["team"], queryFn: () => http<{ items: TeamRecord[] }>("GET", "/team") });

export const useSettings = () => useQuery({ queryKey: ["settings"], queryFn: () => http<StudioSettings>("GET", "/settings") });
export const useNewClientDefaults = () => useQuery({ queryKey: ["settings", "new-client"], queryFn: () => http<NewClientDefaults>("GET", "/settings/new-client") });
const log = (f: Partial<LogFilter>) => http<{ items: LogEntry[]; total: number }>("GET", `/log?${query(f)}`);
/** Keeps the last entries on screen while a changed filter loads. */
export const useLog = (f: Partial<LogFilter>) => useQuery({ queryKey: ["log", f], queryFn: () => log(f), placeholderData: keepPreviousData });
/** Every matching entry, for the CSV. */
export const useWholeLog = () => useMutation({ mutationFn: log });

// ---------------------------------------------------------------- writes (each refreshes everything it could affect)
function useAct<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "session" }) });
}
/**
 * A change to the team or to clients. For someone who really signed in it goes to the API, which checks it, saves it and
 * sends the invitation. Made-up people and clients, and demo sign-ins, never leave the browser.
 */
async function people<T>(method: "POST" | "PATCH", path: string, body: object): Promise<T> {
  const [, area, id] = path.split("/");
  const me = realMe();
  if (!MOCKING || !me) return http<T>(method, path, body);
  if (id && isDemo(id)) {
    if (method === "POST") throw new ApiError(409, "demo_client", "This is a made-up demo client, so nobody real can be invited to it. Add your client first, under Clients.");
    return http<T>(method, path, body);
  }
  // The demo jobs may still object, for example when someone's open jobs need a new designer
  if (method === "PATCH") await http(method, path, body, true).catch((e) => { if (["handover_required", "open_jobs"].includes(e.code)) throw e; });
  const saved = await changeReal(method, path, body);
  await syncReal();
  if (area === "team" && method === "PATCH" && id !== me) await http(method, path, { ...body, resendInvite: undefined }); // hands over their demo jobs
  if (!saved.emailed) throw new ApiError(502, "email_failed", "Saved, but the invitation email couldn't be sent. Close this, then use Resend invite in a few minutes.");
  if (saved.id === me) return undefined as T;
  if (area === "team") return (await http<{ items: TeamRecord[] }>("GET", "/team")).items.find((p) => p.id === saved.id) as T;
  return (await http<ClientRecord>("GET", `/organisations/${id ?? saved.id}`)) as T;
}
export const useCreateJob = () => useAct((v: NewJobRequest) => http<Job>("POST", "/jobs", v));
export const usePatchJob = (id: string) => useAct((v: JobPatch) => http<Job>("PATCH", `/jobs/${id}`, v));
export const useMoveJob = () => useAct((v: { id: string; status: JobStatus }) => http<Job>("PATCH", `/jobs/${v.id}`, { status: v.status }));
export const useCancelJob = (id: string) => useAct((reason: string) => http<Job>("POST", `/jobs/${id}/cancel`, { reason }));
export const useUploadProof = (jobId: string) =>
  useAct(async (v: { file: File; note?: string }) => http<Proof>("POST", `/jobs/${jobId}/proofs`, { uploadId: await uploadFile(v.file, "proof", jobId), note: v.note }));
export const useUploadFiles = (jobId: string, kind: "deliverable" | "brief_asset") =>
  useAct(async (files: File[]) => {
    for (const f of files) await http("POST", `/uploads/${await uploadFile(f, kind, jobId)}/complete`);
  });
export const useAddComment = (proofId: string) => useAct((v: { body: string; page?: number; x?: number; y?: number; parentId?: string }) => http<ProofComment>("POST", `/proofs/${proofId}/comments`, v));
export const useResolveComment = () => useAct((v: { id: string; resolved: boolean }) => http("PATCH", `/proof-comments/${v.id}`, { resolved: v.resolved }));
export const useDecision = (proofId: string) => useAct((v: { decision: "approve" | "request_changes"; note?: string }) => http("POST", `/proofs/${proofId}/decision`, v));
export const useCheckProof = (proofId: string) => useAct((v: ProofCheckRequest) => http<Job>("POST", `/proofs/${proofId}/check`, v));
export const usePostMessage = (jobId: string) => useAct((body: string) => http<Message>("POST", `/jobs/${jobId}/messages`, { body }));
export const useMarkRead = () => useAct((v: { ids: string[] } | { all: true }) => http("POST", "/notifications/read", v));
export const useAddClient = () => useAct((v: NewClient) => people<ClientRecord>("POST", "/organisations", v));
export const usePatchClient = (id: string) => useAct((v: ClientPatch) => people<ClientRecord>("PATCH", `/organisations/${id}`, v));
export const useCreateClientJob = () => useAct(({ org, ...v }: NewClientJob & { org: string }) => http<Job>("POST", `/organisations/${org}/jobs`, v));
export const useInviteContact = (orgId: string) => useAct((v: Invite) => people<unknown>("POST", `/organisations/${orgId}/invites`, v));
export const usePatchContact = (orgId: string) => useAct(({ id, ...v }: ContactPatch & { id: string }) => people<unknown>("PATCH", `/organisations/${orgId}/contacts/${id}`, v));
export const useInviteTeam = () => useAct((v: TeamInvite) => people<TeamRecord>("POST", "/team/invites", v));
export const usePatchTeam = () => useAct(({ id, ...v }: TeamPatch & { id: string }) => people<TeamRecord>("PATCH", `/team/${id}`, v));
/** Refreshes the session too, because it carries the upload limit. */
export function usePatchSettings() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (v: SettingsPatch) => http<StudioSettings>("PATCH", "/settings", v), onSuccess: () => qc.invalidateQueries() });
}
export function usePatchMe() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (v: Partial<Pick<Me, "name" | "timeZone" | "notificationPrefs">>) => http<Me>("PATCH", "/me", v),
    onSuccess: (me) => {
      qc.setQueryData(["session"], me);
      return qc.invalidateQueries({ queryKey: ["log"] });
    },
  });
}
