import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { logout, resetDemo, useMe, useNotifications } from "../api.ts";
import { MOCKING } from "../lib/http.ts";
import { Avatar } from "./ui/Panel.tsx";

type NavItem = { to: string; label: string; icon: string; badge?: number };

/** Blueprint 04 Shell: sidebar on desktop, drawer on mobile, top bar with search, notifications and the user menu. */
export function Shell() {
  const me = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const unread = useNotifications().data?.unreadCount ?? 0;
  const [open, setOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });

  const client: NavItem[] = [
    { to: "/", label: "Overview", icon: "⌂" },
    { to: "/jobs", label: "Jobs", icon: "▤" },
    { to: "/requests/new", label: "New request", icon: "+" },
    { to: "/files", label: "Files", icon: "⇩" },
    { to: "/notifications", label: "Notifications", icon: "◔", badge: unread },
  ];
  const staff: NavItem[] = [
    { to: "/", label: "Overview", icon: "⌂" },
    { to: "/queue", label: "Queue", icon: "⇥" },
    { to: "/board", label: "Board", icon: "▥" },
    { to: "/jobs", label: "All jobs", icon: "▤" },
    { to: "/notifications", label: "Notifications", icon: "◔", badge: unread },
  ];
  const admin: NavItem[] = [
    { to: "/clients", label: "Clients", icon: "◎" },
    { to: "/team", label: "Team", icon: "☺" },
  ];
  const account: NavItem[] = me.role === "client" ? [{ to: "/organisation", label: "Organisation", icon: "▣" }, { to: "/account", label: "Account", icon: "☼" }] : [{ to: "/account", label: "Account", icon: "☼" }];

  const active = (to: string) => (to === "/" ? path === "/" : path === to || path.startsWith(to + "/"));
  const item = (n: NavItem) => (
    <Link
      key={n.to}
      to={n.to}
      onClick={() => setOpen(false)}
      aria-current={active(n.to) ? "page" : undefined}
      className="flex items-center gap-3 rounded-sm px-3 py-2 text-small font-semibold text-muted-on-navy hover:bg-navy-800 hover:text-white aria-[current=page]:bg-navy-700 aria-[current=page]:text-white"
    >
      <span className="w-4 text-center" aria-hidden="true">
        {n.icon}
      </span>
      {n.label}
      {!!n.badge && <span className="ml-auto rounded-pill bg-blue px-2 text-xs text-white">{n.badge}</span>}
    </Link>
  );
  const group = (label: string) => <p className="mt-6 mb-2 px-3 text-xs font-semibold tracking-wider text-muted-on-navy/80 uppercase">{label}</p>;

  async function signOut() {
    await logout(qc);
    navigate({ to: "/login" });
  }
  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    navigate({ to: "/jobs", search: q ? { q } : {} });
  }

  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[15rem_1fr]">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-blue focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      {open && <div className="fixed inset-0 z-30 bg-navy/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-navy px-3 py-5 transition-transform duration-(--duration-ui) lg:sticky lg:top-0 lg:h-svh lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
        aria-label="Sidebar"
      >
        <Link to="/" className="mb-6 flex items-center gap-2.5 px-3 text-white">
          <span className="block size-7 -rotate-[20deg] rounded-[50%_0_50%_0] bg-[linear-gradient(135deg,#5e2a84,#e0856a_60%,#e4a85c)]" aria-hidden="true" />
          <span className="leading-none">
            <span className="block text-[0.625rem] font-semibold tracking-[0.14em] uppercase opacity-75">Viora</span>
            <span className="block font-bold">Memories in Prints</span>
          </span>
        </Link>
        <nav aria-label="Main" className="flex flex-1 flex-col overflow-y-auto">
          <div className="grid gap-0.5">{(me.role === "client" ? client : staff).map(item)}</div>
          {me.role === "admin" && (
            <>
              {group("Admin")}
              <div className="grid gap-0.5">{admin.map(item)}</div>
            </>
          )}
          {group("Account")}
          <div className="grid gap-0.5">{account.map(item)}</div>
        </nav>
        {MOCKING && (
          <div className="mt-4 rounded-sm border border-dashed border-navy-700 p-3 text-xs text-muted-on-navy">
            <p className="font-semibold tracking-wider text-white uppercase">Demo data</p>
            <p className="mt-1">Fictional clients and jobs. Nothing here is real.</p>
            <button type="button" onClick={() => resetDemo(qc)} className="mt-2 font-semibold text-white underline underline-offset-4">
              Reset demo data
            </button>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-rule bg-white px-4 lg:px-8">
          <button type="button" onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-sm text-navy lg:hidden" aria-label="Open menu">
            ☰
          </button>
          <form role="search" onSubmit={search} className="max-w-md flex-1">
            <label htmlFor="q" className="sr-only">
              Search jobs
            </label>
            <input id="q" name="q" type="search" placeholder="Search jobs, clients…" className="h-10 w-full rounded-pill border border-rule bg-offwhite px-4 text-small focus-visible:outline-2 focus-visible:outline-blue" />
          </form>
          <div className="ml-auto flex items-center gap-3">
            <Link to="/notifications" className="relative grid size-10 place-items-center rounded-full text-navy hover:bg-offwhite" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
              <span aria-hidden="true">🔔</span>
              {!!unread && <span className="absolute top-1 right-1 grid size-4 place-items-center rounded-full bg-danger text-[0.625rem] font-bold text-white">{unread}</span>}
            </Link>
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-pill py-1 pr-2 pl-1 hover:bg-offwhite [&::-webkit-details-marker]:hidden">
                <Avatar name={me.name} />
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block text-small font-semibold text-navy">{me.name}</span>
                  <span className="block text-xs text-muted capitalize">{me.organisation ? `Client · ${me.organisation.name}` : `Viora · ${me.role}`}</span>
                </span>
              </summary>
              <div className="absolute right-0 mt-2 w-60 rounded-md border border-rule bg-white p-2 text-small shadow-2">
                <Link to="/account" className="block rounded-sm px-3 py-2 hover:bg-offwhite">
                  Account settings
                </Link>
                {MOCKING && (
                  <button type="button" onClick={signOut} className="block w-full rounded-sm px-3 py-2 text-left hover:bg-offwhite">
                    Switch demo user…
                  </button>
                )}
                <button type="button" onClick={signOut} className="block w-full rounded-sm px-3 py-2 text-left font-semibold text-danger hover:bg-danger-50">
                  Sign out
                </button>
              </div>
            </details>
          </div>
        </header>
        <main id="content" className="mx-auto w-full max-w-[80rem] flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
