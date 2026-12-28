import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { can } from "@viora/contracts";
import logo from "@viora/tokens/logo.webp";
import { useEffect, useState, type FormEvent } from "react";
import { logout, resetDemo, useClient, useJob, useJobs, useMe, useNotifications } from "../api.ts";
import { inDemo, useSending } from "../lib/http.ts";
import { OPEN_STATUSES } from "../lib/stages.ts";
import { Icon, type IconName } from "./ui/Icon.tsx";
import { Avatar } from "./ui/Panel.tsx";

type NavItem = { to: string; label: string; icon: IconName; badge?: number };

const menuItem = "block w-full rounded-md px-3 py-2 text-left hover:bg-offwhite";

/** Sidebar on desktop, drawer on mobile; slim top bar with the current place, notifications and the main action. */
export function Shell() {
  const me = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const unread = useNotifications().data?.unreadCount ?? 0;
  const open = useJobs({ status: OPEN_STATUSES }).data?.items;
  const openJobs = open?.length;
  const queued = open?.filter((j) => j.status === "submitted").length;
  const [drawer, setOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const isClient = me.role === "client";
  const jobId = /^\/jobs\/(?!new$)([^/]+)/.exec(path)?.[1];

  const clientId = /^\/clients\/([^/]+)/.exec(path)?.[1];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      setOpen(true); // no-op on desktop, where the sidebar is always there
      // The drawer is display:none until it opens, so focus after the next paint.
      requestAnimationFrame(() => document.getElementById("q")?.focus());
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const notifications: NavItem = { to: "/notifications", label: "Notifications", icon: "bell", badge: unread };
  const nav: NavItem[] = isClient
    ? [
        { to: "/", label: "Overview", icon: "home" },
        { to: "/jobs", label: "Jobs", icon: "jobs", badge: openJobs },
        { to: "/files", label: "Files", icon: "file" },
        notifications,
        { to: "/organisation", label: "Organization", icon: "org" },
        { to: "/account", label: "Account", icon: "user" },
      ]
    : [
        { to: "/", label: "Overview", icon: "home" },
        ...(can(me.role, "jobs.manage") ? [{ to: "/queue", label: "Queue", icon: "queue", badge: queued } as NavItem] : []),
        ...(can(me.role, "jobs.work") ? [{ to: "/board", label: "Board", icon: "board" } as NavItem] : []),
        { to: "/jobs", label: can(me.role, "jobs.viewAll") ? "All jobs" : "My jobs", icon: "jobs", badge: openJobs },
        { to: "/files", label: "Files", icon: "file" },
        notifications,
        { to: "/account", label: "Account", icon: "user" },
      ];
  const manage: NavItem[] = [
    ...(can(me.role, "clients.manage") ? [{ to: "/clients", label: "Clients", icon: "org" } as NavItem] : []),
    ...(can(me.role, "team.manage") ? [{ to: "/team", label: "Team", icon: "users" } as NavItem] : []),
    ...(can(me.role, "reports.view") ? [{ to: "/reports", label: "Reports", icon: "chart" } as NavItem] : []),
    ...(can(me.role, "log.view") ? [{ to: "/log", label: "Activity log", icon: "clock" } as NavItem] : []),
    ...(can(me.role, "settings.manage") ? [{ to: "/settings", label: "Settings", icon: "sliders" } as NavItem] : []),
  ];

  const active = (to: string) => (to === "/" ? path === "/" : path === to || path.startsWith(to + "/"));
  const here = path === "/requests/new" ? "New request" : path === "/jobs/new" ? "New job" : [...nav, ...manage].find((n) => active(n.to))?.label;
  const item = (n: NavItem) => (
    <Link
      key={n.to}
      to={n.to}
      onClick={() => setOpen(false)}
      aria-current={active(n.to) ? "page" : undefined}
      className="flex h-9 items-center gap-3 rounded-md px-2.5 text-small text-charcoal hover:bg-offwhite aria-[current=page]:bg-[#e8ecf1] aria-[current=page]:font-semibold aria-[current=page]:text-navy"
    >
      <Icon name={n.icon} />
      {n.label}
      {!!n.badge && <span className="ml-auto text-xs text-muted tabular-nums">{n.badge}</span>}
    </Link>
  );

  async function signOut() {
    await logout(qc);
    navigate({ to: "/login" });
  }
  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    setOpen(false);
    navigate({ to: "/jobs", search: q ? { q } : {} });
  }

  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-blue focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      {drawer && <div className="fixed inset-0 z-30 bg-navy/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 flex-col border-r border-rule bg-[#fafbfc] px-3 py-4 lg:sticky lg:top-0 lg:flex lg:h-svh lg:w-auto ${drawer ? "flex" : "hidden"}`}
        aria-label="Sidebar"
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      >
        <Link to="/" className="mb-5 self-start px-2">
          <img src={logo} width={501} height={256} alt="Viora Memories in Prints, overview" className="h-20 w-auto" />
        </Link>
        <p className="mb-3 flex items-center gap-2.5 rounded-md border border-rule bg-white px-2.5 py-2 text-small font-semibold text-navy">
          <span className="grid size-6 place-items-center rounded-sm bg-navy text-[0.625rem] font-bold text-white" aria-hidden="true">
            {(me.organisation?.name ?? "Viora Studio").split(" ").map((w) => w[0]).slice(0, 2).join("")}
          </span>
          <span className="truncate">{me.organisation?.name ?? "Viora studio"}</span>
        </p>
        <form role="search" onSubmit={search} className="relative mb-3">
          <label htmlFor="q" className="sr-only">
            Search jobs
          </label>
          <Icon name="search" className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" />
          <input id="q" name="q" type="search" placeholder="Search jobs" aria-keyshortcuts="Control+K" className="h-9 w-full rounded-md border border-transparent bg-transparent pr-2 pl-9 text-small placeholder:text-muted hover:bg-offwhite focus:border-input-border focus:bg-white" />
          <kbd className="pointer-events-none absolute top-2 right-2 rounded-sm border border-rule bg-white px-1.5 font-sans text-[0.6875rem] leading-[1.125rem] text-muted max-lg:hidden [input:focus~&]:hidden" aria-hidden="true">
            Ctrl K
          </kbd>
        </form>
        <nav aria-label="Main" className="grid flex-1 content-start gap-0.5 overflow-y-auto">
          {nav.map(item)}
          {!!manage.length && <p className="mt-5 mb-1 px-2.5 text-xs text-muted">Manage</p>}
          {manage.map(item)}
        </nav>
        <details className="relative mt-3">
          <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-md p-2 hover:bg-offwhite [&::-webkit-details-marker]:hidden">
            <Avatar name={me.name} size="sm" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-small font-semibold text-navy">{me.name}</span>
              <span className="block text-xs text-muted first-letter:uppercase">{me.role}
                {inDemo() && " · demo data"}</span>
            </span>
          </summary>
          <div className="absolute inset-x-0 bottom-full mb-2 rounded-[10px] border border-rule bg-white p-1.5 text-small shadow-2">
            {inDemo() && <p className="px-3 py-2 text-xs text-muted">Fictional clients and jobs. Nothing here is real.</p>}
            <Link to="/account" onClick={() => setOpen(false)} className={menuItem}>
              Account settings
            </Link>
            {inDemo() && (
              <>
                <button type="button" onClick={() => resetDemo(qc)} className={menuItem}>
                  Reset demo data
                </button>
                <button type="button" onClick={signOut} className={menuItem}>
                  Switch demo user
                </button>
              </>
            )}
            <button type="button" onClick={signOut} className={`${menuItem} font-semibold text-danger`}>
              Sign out
            </button>
          </div>
        </details>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-rule bg-white px-4 lg:px-7">
          <button type="button" onClick={() => setOpen(true)} className="-ml-2 grid size-10 place-items-center rounded-md text-navy hover:bg-offwhite lg:hidden" aria-label="Open menu">
            <Icon name="menu" />
          </button>
          {jobId ? <JobCrumb id={jobId} /> : clientId ? <ClientCrumb id={clientId} /> : <p className="text-small font-semibold text-navy">{here}</p>}
          <div className="ml-auto flex items-center gap-2">
            <Link to="/notifications" className="relative grid size-10 place-items-center rounded-md text-navy hover:bg-offwhite" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
              <Icon name="bell" />
              {!!unread && <span className="absolute top-2.5 right-2.5 size-2 rounded-full bg-danger ring-2 ring-white" />}
            </Link>
            {isClient && !jobId && path !== "/requests/new" && (
              <Link to="/requests/new" className="inline-flex h-9 items-center gap-2 rounded-md bg-blue px-4 text-small font-semibold text-white hover:bg-blue-hover">
                <Icon name="plus" className="size-4" />
                New request
              </Link>
            )}
            {can(me.role, "jobs.manage") && !jobId && path !== "/jobs/new" && (
              <Link to="/jobs/new" search={clientId ? { client: clientId } : {}} className="inline-flex h-9 items-center gap-2 rounded-md bg-blue px-4 text-small font-semibold whitespace-nowrap text-white hover:bg-blue-hover">
                <Icon name="plus" className="size-4" />
                New job
              </Link>
            )}
          </div>
        </header>
        {/* The job page runs edge to edge; everything else sits in a padded column. */}
        <main id="content" className={jobId ? "flex min-w-0 flex-1 flex-col" : "mx-auto w-full max-w-[90rem] flex-1 p-4 lg:p-7"}>
          <Outlet />
        </main>
        <Sending />
      </div>
    </div>
  );
}

/** Large files take a while, so say how far along they are. */
function Sending() {
  const s = useSending();
  if (!s) return null;
  const doing = s.preparing ? "Preparing pages of" : "Uploading";
  return (
    <div className="fixed right-4 bottom-4 z-30 grid w-80 max-w-[calc(100vw-2rem)] gap-2 rounded-md border border-rule bg-white p-4 text-small shadow-1">
      <p className="flex justify-between gap-3">
        <span className="truncate font-semibold text-navy">{doing} {s.name}</span>
        <span className="tabular-nums">{s.percent}%</span>
      </p>
      <progress className="h-2 w-full accent-blue" max={100} value={s.percent} aria-label={`${doing} ${s.name}`} />
      <p className="text-xs text-muted">Keep this page open until it finishes.</p>
    </div>
  );
}

function JobCrumb({ id }: { id: string }) {
  return <Crumb to="/jobs" parent="Jobs" here={useJob(id).data?.number} />;
}
function ClientCrumb({ id }: { id: string }) {
  return <Crumb to="/clients" parent="Clients" here={useClient(id).data?.name} />;
}
function Crumb({ to, parent, here }: { to: string; parent: string; here: string | undefined }) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-small">
      <Link to={to} className="text-muted hover:text-navy hover:underline">
        {parent}
      </Link>
      <Icon name="chevron" className="size-3.5 text-muted" />
      <span className="truncate font-semibold text-navy" aria-current="page">
        {here ?? "…"}
      </span>
    </nav>
  );
}
