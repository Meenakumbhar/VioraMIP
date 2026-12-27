/** Routes from blueprint 03 §3.3. Each screen is code-split; auth and role guards run before load. */
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, createRoute, createRouter, lazyRouteComponent, Link, Outlet, redirect } from "@tanstack/react-router";
import { can, JobView, LogFilter, ReportFilter, ReportSet, type JobStatus, type Me, type Permission } from "@viora/contracts";
import { finishGoogle, sessionQuery, type JobsFilter } from "./api.ts";
import { Shell } from "./components/Shell.tsx";
import { AppError } from "./components/ui/States.tsx";

type Ctx = { queryClient: QueryClient };
const root = createRootRouteWithContext<Ctx>()({
  component: Outlet,
  notFoundComponent: () => (
    <div className="p-10 text-center">
      <h1 className="text-2xl font-bold text-navy">Page not found</h1>
      <Link to="/" className="mt-3 inline-block font-semibold text-blue underline">
        Back to overview
      </Link>
    </div>
  ),
});

const me = (c: Ctx) => c.queryClient.ensureQueryData(sessionQuery) as Promise<Me | null>;
const allow = (action: Permission) => async ({ context }: { context: Ctx }) => {
  const u = await me(context);
  if (u && !can(u.role, action)) throw redirect({ to: "/" });
};

const login = createRoute({
  getParentRoute: () => root,
  path: "/login",
  validateSearch: (s: Record<string, unknown>): { google?: true; error?: string } => ({ ...(s.google ? { google: true } : {}), ...text(s, "error") }),
  beforeLoad: async ({ context, search }) => {
    if (search.google) throw (await finishGoogle(context.queryClient)) ? redirect({ to: "/" }) : redirect({ to: "/login", search: { error: "unfinished" } });
    if (await me(context)) throw redirect({ to: "/" });
  },
  component: lazyRouteComponent(() => import("./pages/Login.tsx")),
});

const authed = createRoute({
  getParentRoute: () => root,
  id: "authed",
  beforeLoad: async ({ context }) => {
    if (!(await me(context))) throw redirect({ to: "/login" });
  },
  component: Outlet,
});
const shell = createRoute({ getParentRoute: () => authed, id: "shell", component: Shell });

const page = <P extends string>(path: P, file: () => Promise<{ default: () => React.ReactNode }>, guard?: ReturnType<typeof allow>) =>
  createRoute({ getParentRoute: () => shell, path, component: lazyRouteComponent(file), ...(guard ? { beforeLoad: guard } : {}) });

const text = (s: Record<string, unknown>, k: string) => (typeof s[k] === "string" && s[k] ? { [k]: s[k] } : {});
/** Report filters, kept in the address so a report can be bookmarked. Anything unknown is dropped. */
const reportSearch = (s: Record<string, unknown>): Partial<ReportFilter> => {
  const { weeks, service } = ReportFilter.shape;
  return {
    ...(s.weeks !== undefined && weeks.safeParse(s.weeks).success ? { weeks: Number(s.weeks) } : {}),
    ...(service.safeParse(s.service).success && s.service ? { service: s.service as NonNullable<ReportFilter["service"]> } : {}),
    ...text(s, "org"),
    ...text(s, "assignee"),
    ...text(s, "checker"),
  };
};
const reports = createRoute({
  getParentRoute: () => shell,
  path: "/reports",
  validateSearch: reportSearch,
  beforeLoad: allow("reports.view"),
  component: lazyRouteComponent(() => import("./pages/Reports.tsx")),
});
const log = createRoute({
  getParentRoute: () => shell,
  path: "/log",
  validateSearch: (s: Record<string, unknown>): Partial<LogFilter> => {
    const { days, kind } = LogFilter.shape;
    return {
      ...(s.days !== undefined && days.safeParse(s.days).success ? { days: Number(s.days) } : {}),
      ...(s.kind && kind.safeParse(s.kind).success ? { kind: s.kind as NonNullable<LogFilter["kind"]> } : {}),
      ...text(s, "q"),
      ...text(s, "by"),
      ...text(s, "org"),
    };
  },
  beforeLoad: allow("log.view"),
  component: lazyRouteComponent(() => import("./pages/ActivityLog.tsx")),
});
const jobs = createRoute({
  getParentRoute: () => shell,
  path: "/jobs",
  validateSearch: (s: Record<string, unknown>): JobsFilter => ({
    ...(typeof s.status === "string" && s.status ? { status: s.status.split(",") as JobStatus[] } : Array.isArray(s.status) ? { status: s.status as JobStatus[] } : {}),
    ...text(s, "q"),
    ...text(s, "proofreader"),
    ...reportSearch(s),
    ...(ReportSet.safeParse(s.report).success ? { report: s.report as ReportSet } : {}),
    ...(Number.isInteger(s.week) ? { week: s.week as number } : {}),
    ...(JobView.safeParse(s.view).success ? { view: s.view as JobView } : {}),
  }),
  component: lazyRouteComponent(() => import("./pages/Jobs.tsx")),
});
const job = createRoute({
  getParentRoute: () => shell,
  path: "/jobs/$jobId",
  validateSearch: (s: Record<string, unknown>): { tab?: string; proof?: string } => ({
    ...(typeof s.tab === "string" ? { tab: s.tab } : {}),
    ...(typeof s.proof === "string" ? { proof: s.proof } : {}),
  }),
  component: lazyRouteComponent(() => import("./pages/JobDetail.tsx")),
});
const newJob = createRoute({
  getParentRoute: () => shell,
  path: "/jobs/new",
  validateSearch: (s: Record<string, unknown>): { client?: string } => text(s, "client"),
  beforeLoad: allow("jobs.manage"),
  component: lazyRouteComponent(() => import("./pages/NewClientJob.tsx")),
});
const client = createRoute({
  getParentRoute: () => shell,
  path: "/clients/$clientId",
  validateSearch: (s: Record<string, unknown>): { tab?: string } => text(s, "tab"),
  beforeLoad: allow("clients.manage"),
  component: lazyRouteComponent(() => import("./pages/ClientDetail.tsx")),
});

const tree = root.addChildren([
  login,
  authed.addChildren([
    shell.addChildren([
      page("/", () => import("./pages/Overview.tsx")),
      jobs,
      reports,
      log,
      newJob,
      job,
      client,
      page("/requests/new", () => import("./pages/NewRequest.tsx"), allow("jobs.request")),
      page("/files", () => import("./pages/Files.tsx")),
      page("/notifications", () => import("./pages/Notifications.tsx")),
      page("/account", () => import("./pages/Account.tsx")),
      page("/organisation", () => import("./pages/Organisation.tsx"), allow("jobs.request")),
      page("/queue", () => import("./pages/Queue.tsx"), allow("jobs.manage")),
      page("/board", () => import("./pages/Board.tsx"), allow("jobs.work")),
      page("/clients", () => import("./pages/Clients.tsx"), allow("clients.manage")),
      page("/settings", () => import("./pages/Settings.tsx"), allow("settings.manage")),
      page("/team", () => import("./pages/Team.tsx"), allow("team.manage")),
    ]),
  ]),
]);

/** Signed out by the server, for example because the account was deactivated. A full reload also clears everything already loaded. */
const signedOut = (e: unknown) => {
  if ((e as { code?: string }).code === "unauthenticated") location.assign("/login");
};
export const queryClient = new QueryClient({ queryCache: new QueryCache({ onError: signedOut }), mutationCache: new MutationCache({ onError: signedOut }), defaultOptions: { queries: { staleTime: 15_000, retry: (n, e) => n < 2 && !(e as { status?: number }).status } } });
export const router = createRouter({ routeTree: tree, context: { queryClient }, defaultErrorComponent: AppError, defaultPreload: "intent", scrollRestoration: true });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
