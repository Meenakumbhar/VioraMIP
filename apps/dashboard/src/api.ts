/**
 * Service layer + TanStack Query hooks. Screens use these hooks only — never http() or the mocks directly,
 * so swapping the mock API for the real backend changes nothing here.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { ActivityEvent, Agreement, FileRef, Job, JobPatch, JobStatus, JobSummary, Me, Message, NewJobRequest, Notification, Organisation, Proof, ProofComment, ServiceCategory, TeamMember } from "@viora/contracts";
import { http, setCsrfToken, uploadFile } from "./lib/http.ts";

type Page<T> = { items: T[]; nextCursor: string | null };
export type ClientOverview = { counts: { awaitingReview: number; inProgress: number; deliveredThisMonth: number }; actionNeeded: { job: JobSummary; label: string }[]; recentJobs: JobSummary[]; activity: ActivityEvent[] };
export type StaffOverview = { counts: { newRequests: number; dueIn48h: number; awaitingClient: number; overdue: number }; myQueue: JobSummary[]; changesRequested: JobSummary[]; activity: ActivityEvent[] };
export type Catalog = { categories: { category: ServiceCategory; name: string; services: { id: string; name: string }[] }[] };
export type FileWithJob = FileRef & { job: JobSummary };

// ---------------------------------------------------------------- session
export const sessionQuery = {
  queryKey: ["session"],
  queryFn: async () => {
    try {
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
    mutationFn: (v: { email: string; password: string }) => http<{ user: Me }>("POST", "/auth/login", v),
    onSuccess: (r) => {
      qc.clear();
      qc.setQueryData(["session"], r.user);
    },
  });
}
export async function logout(qc: QueryClient) {
  await http("POST", "/auth/logout");
  qc.clear();
  qc.setQueryData(["session"], null);
}
export async function resetDemo(qc: QueryClient) {
  await http("POST", "/demo/reset");
  await qc.invalidateQueries();
}

// ---------------------------------------------------------------- reads
export const useOverview = <T extends ClientOverview | StaffOverview>() => useQuery({ queryKey: ["overview"], queryFn: () => http<T>("GET", "/overview") });
export const useCatalog = () => useQuery({ queryKey: ["catalog"], queryFn: () => http<Catalog>("GET", "/catalog/services"), staleTime: Infinity });
export const useJobs = (f: { status?: JobStatus[]; q?: string; assignee?: "me" } = {}) => {
  const qs = new URLSearchParams({ ...(f.status?.length ? { status: f.status.join(",") } : {}), ...(f.q ? { q: f.q } : {}), ...(f.assignee ? { assignee: f.assignee } : {}) });
  return useQuery({ queryKey: ["jobs", f], queryFn: () => http<Page<JobSummary>>("GET", `/jobs?${qs}`) });
};
export const useJob = (id: string) => useQuery({ queryKey: ["job", id], queryFn: () => http<Job>("GET", `/jobs/${id}`) });
export const useProofs = (jobId: string) => useQuery({ queryKey: ["job", jobId, "proofs"], queryFn: () => http<{ items: Proof[] }>("GET", `/jobs/${jobId}/proofs`) });
export const useProof = (id: string) => useQuery({ queryKey: ["proof", id], queryFn: () => http<Proof>("GET", `/proofs/${id}`) });
export const useComments = (proofId: string) => useQuery({ queryKey: ["proof", proofId, "comments"], queryFn: () => http<{ items: ProofComment[] }>("GET", `/proofs/${proofId}/comments`) });
export const useJobFiles = (jobId: string) => useQuery({ queryKey: ["job", jobId, "files"], queryFn: () => http<{ items: FileRef[] }>("GET", `/jobs/${jobId}/files`) });
export const useMessages = (jobId: string) => useQuery({ queryKey: ["job", jobId, "messages"], queryFn: () => http<Page<Message>>("GET", `/jobs/${jobId}/messages`) });
export const useActivity = (jobId: string) => useQuery({ queryKey: ["job", jobId, "activity"], queryFn: () => http<Page<ActivityEvent>>("GET", `/jobs/${jobId}/activity`) });
export const useAllFiles = () => useQuery({ queryKey: ["files"], queryFn: () => http<Page<FileWithJob>>("GET", "/files") });
export const useNotifications = () =>
  useQuery({ queryKey: ["notifications"], queryFn: () => http<Page<Notification> & { unreadCount: number }>("GET", "/notifications"), refetchInterval: 60_000 });
export const useOrganisations = () => useQuery({ queryKey: ["orgs"], queryFn: () => http<Page<Organisation>>("GET", "/organisations") });
export const useOrganisation = (id?: string) => useQuery({ queryKey: ["org", id ?? "mine"], queryFn: () => http<Organisation>("GET", id ? `/organisations/${id}` : "/organisation") });
export const useTeam = () => useQuery({ queryKey: ["team"], queryFn: () => http<{ items: TeamMember[] }>("GET", "/team") });

// ---------------------------------------------------------------- writes (each refreshes everything it could affect)
function useAct<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "session" && q.queryKey[0] !== "catalog" }) });
}
export const useCreateJob = () => useAct((v: NewJobRequest) => http<Job>("POST", "/jobs", v));
export const usePatchJob = (id: string) => useAct((v: JobPatch) => http<Job>("PATCH", `/jobs/${id}`, v));
export const useMoveJob = () => useAct((v: { id: string; status: JobStatus }) => http<Job>("PATCH", `/jobs/${v.id}`, { status: v.status }));
export const useAcceptScope = (id: string) => useAct(() => http<Job>("POST", `/jobs/${id}/accept-scope`));
export const useCancelJob = (id: string) => useAct((reason: string) => http<Job>("POST", `/jobs/${id}/cancel`, { reason }));
export const useUploadProof = (jobId: string) =>
  useAct(async (v: { file: File; note?: string }) => http<Proof>("POST", `/jobs/${jobId}/proofs`, { uploadId: await uploadFile(v.file, "proof", jobId), note: v.note }));
export const useUploadFiles = (jobId: string, kind: "deliverable" | "brief_asset") =>
  useAct(async (files: File[]) => {
    for (const f of files) await http("POST", `/uploads/${await uploadFile(f, kind, jobId)}/complete`);
  });
export const useAddComment = (proofId: string) => useAct((v: { body: string; page?: number; x?: number; y?: number }) => http<ProofComment>("POST", `/proofs/${proofId}/comments`, v));
export const useResolveComment = () => useAct((v: { id: string; resolved: boolean }) => http("PATCH", `/proof-comments/${v.id}`, { resolved: v.resolved }));
export const useDecision = (proofId: string) => useAct((v: { decision: "approve" | "request_changes"; note?: string }) => http("POST", `/proofs/${proofId}/decision`, v));
export const usePostMessage = (jobId: string) => useAct((body: string) => http<Message>("POST", `/jobs/${jobId}/messages`, { body }));
export const useMarkRead = () => useAct((v: { ids: string[] } | { all: true }) => http("POST", "/notifications/read", v));
export const usePatchOrg = (id: string) => useAct((agreement: Partial<Agreement>) => http<Organisation>("PATCH", `/organisations/${id}`, { agreement }));
export const useInviteContact = (orgId: string) => useAct((v: { name: string; email: string }) => http("POST", `/organisations/${orgId}/invites`, v));
export const useInviteTeam = () => useAct((v: { name: string; email: string; role: "staff" | "admin" }) => http("POST", "/team/invites", v));
export function usePatchMe() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (v: Partial<Pick<Me, "name" | "timeZone" | "notificationPrefs">>) => http<Me>("PATCH", "/me", v), onSuccess: (me) => qc.setQueryData(["session"], me) });
}
