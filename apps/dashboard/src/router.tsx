/** Routes from blueprint 03 §3.3. Each screen is code-split; auth and role guards run before load. */
import { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, createRoute, createRouter, lazyRouteComponent, Link, Outlet, redirect } from "@tanstack/react-router";
import type { JobStatus, Me, Role } from "@viora/contracts";
import { sessionQuery } from "./api.ts";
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
const allow = (...roles: Role[]) => async ({ context }: { context: Ctx }) => {
  const u = await me(context);
  if (u && !roles.includes(u.role)) throw redirect({ to: "/" });
};

const login = createRoute({
  getParentRoute: () => root,
  path: "/login",
  beforeLoad: async ({ context }) => {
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

export type JobsSearch = { status?: JobStatus[]; q?: string };
const jobs = createRoute({
  getParentRoute: () => shell,
  path: "/jobs",
  validateSearch: (s: Record<string, unknown>): JobsSearch => ({
    ...(typeof s.status === "string" && s.status ? { status: s.status.split(",") as JobStatus[] } : Array.isArray(s.status) ? { status: s.status as JobStatus[] } : {}),
    ...(typeof s.q === "string" && s.q ? { q: s.q } : {}),
  }),
  component: lazyRouteComponent(() => import("./pages/Jobs.tsx")),
});
const job = createRoute({
  getParentRoute: () => shell,
  path: "/jobs/$jobId",
  validateSearch: (s: Record<string, unknown>): { tab?: string } => (typeof s.tab === "string" ? { tab: s.tab } : {}),
  component: lazyRouteComponent(() => import("./pages/JobDetail.tsx")),
});
const proof = createRoute({
  getParentRoute: () => authed,
  path: "/jobs/$jobId/proofs/$proofId",
  component: lazyRouteComponent(() => import("./pages/ProofReview.tsx")),
});

const tree = root.addChildren([
  login,
  authed.addChildren([
    proof,
    shell.addChildren([
      page("/", () => import("./pages/Overview.tsx")),
      jobs,
      job,
      page("/requests/new", () => import("./pages/NewRequest.tsx"), allow("client")),
      page("/files", () => import("./pages/Files.tsx")),
      page("/notifications", () => import("./pages/Notifications.tsx")),
      page("/account", () => import("./pages/Account.tsx")),
      page("/organisation", () => import("./pages/Organisation.tsx"), allow("client")),
      page("/queue", () => import("./pages/Queue.tsx"), allow("staff", "admin")),
      page("/board", () => import("./pages/Board.tsx"), allow("staff", "admin")),
      page("/clients", () => import("./pages/Clients.tsx"), allow("admin")),
      page("/clients/$clientId", () => import("./pages/ClientDetail.tsx"), allow("admin")),
      page("/team", () => import("./pages/Team.tsx"), allow("admin")),
    ]),
  ]),
]);

export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: (n, e) => n < 2 && !(e as { status?: number }).status } } });
export const router = createRouter({ routeTree: tree, context: { queryClient }, defaultErrorComponent: AppError, defaultPreload: "intent", scrollRestoration: true });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
