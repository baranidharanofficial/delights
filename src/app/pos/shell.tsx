import Link from "next/link";

import { POS_ROLE_LABELS, sectionsFor, type PosTab } from "@/lib/auth/access";
import type { PosUser } from "@/lib/auth/tokens";

import { signOut } from "./actions";
import { BrandTile } from "./brand-mark";

export type { PosTab };

const SIGN_OUT =
  "flex items-center gap-1.5 rounded-xl border-2 border-white/10 px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-red-400/50 hover:bg-red-500/10 hover:text-red-300";

/** An icon per screen, so the panel can be scanned by shape at a glance. */
const TAB_ICONS: Record<string, string> = {
  "/pos": "🧾",
  "/pos/launch": "🎟️",
  "/pos/kitchen": "👩‍🍳",
  "/pos/menu": "📋",
  "/pos/inventory": "📦",
  "/pos/production": "🥣",
  "/pos/expenses": "💸",
  "/pos/reports": "📈",
  "/pos/tasks": "✅",
  "/pos/qr": "🔳",
};

/**
 * Shared chrome for the signed-in POS screens: a navigation panel down the
 * side, and a slim bar across the top for the page's name and the account.
 *
 * Not in `layout.tsx` — that layout also wraps `/pos/login`, which by
 * definition has no user to render. The active tab arrives as a prop so this
 * stays a Server Component rather than pulling in `usePathname`.
 *
 * The panel is a side panel only where there is width for one. Below `md` it
 * lays itself back down across the top as a scrolling row of pills, which is
 * the same set of links in the only shape that fits a phone. Doing it in CSS
 * keeps the whole shell on the server and avoids the drawer problem — a panel
 * that opens over the page has to be told to close again on every navigation,
 * and forgets to exactly once.
 */
export default function PosShell({
  user,
  current,
  subtitle,
  children,
}: {
  user: PosUser;
  current: PosTab;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside
        aria-label="Sections"
        className="flex shrink-0 flex-col gap-3 border-b-2 border-white/10 bg-white/[0.02] px-4 py-3 md:sticky md:top-0 md:h-dvh md:w-52 md:gap-7 md:overflow-y-auto md:border-r-2 md:border-b-0 md:px-3 md:py-5 lg:w-56"
      >
        <div className="flex items-center justify-between gap-3">
          <Link href="/pos" aria-label="Delights POS — terminal" className="group flex items-center gap-3 md:px-2">
            <BrandTile
              size={40}
              className="-rotate-6 shadow-[3px_3px_0_var(--accent)] transition-transform group-hover:rotate-0"
            />
            <div>
              <p className="font-display text-lg leading-none font-extrabold tracking-tight lowercase">
                delights
              </p>
              <p className="mt-1 text-[0.6rem] font-semibold tracking-[0.25em] text-accent uppercase">
                Cafe POS
              </p>
            </div>
          </Link>
          {/* On a phone the panel is a bar across the top with no bottom to
              pin the account to, so sign-out sits beside the logo instead. */}
          <form action={signOut} className="md:hidden">
            <button type="submit" className={SIGN_OUT}>
              <span aria-hidden>🚪</span>
              Sign out
            </button>
          </form>
        </div>

        {/* One markup for both shapes: a row of groups that flow inline on a
            phone, a column of labelled groups once there is a panel to put
            them in. */}
        <nav className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-col md:gap-5 md:overflow-x-visible md:px-0 md:pb-0">
          {/* Only what this user may actually open. The gate each screen runs
              is what enforces that — this just avoids offering a door that
              would shut in their face. */}
          {sectionsFor(user.role).map((group) => (
            <div key={group.label} className="flex gap-1.5 md:flex-col md:gap-0.5">
              <p className="hidden px-3 pb-1.5 text-[0.6rem] font-bold tracking-[0.2em] text-muted/60 uppercase md:block">
                {group.label}
              </p>
              {group.tabs.map((tab) => (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={current === tab.href ? "page" : undefined}
                  className={`flex items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all md:w-full md:rounded-xl md:px-3 md:py-2 md:text-sm ${
                    current === tab.href
                      ? "border-accent bg-accent text-background shadow-[3px_3px_0_rgba(254,235,191,0.25)]"
                      : "border-white/10 text-muted hover:border-white/25 hover:text-foreground md:border-transparent md:hover:border-white/10 md:hover:bg-white/[0.05]"
                  }`}
                >
                  <span aria-hidden className="text-base leading-none">
                    {TAB_ICONS[tab.href] ?? "•"}
                  </span>
                  {tab.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        {/* Pinned to the foot of the panel: who is signed in, and the way
            out — away from the screen's own controls, where it can't be hit
            by mistake mid-order. */}
        <div className="mt-auto hidden rounded-2xl border-2 border-white/10 bg-white/[0.03] p-3 md:block">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-accent bg-accent font-display text-sm font-extrabold text-background"
            >
              {(user.name ?? user.email).charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.name ?? user.email}</p>
              <p className="truncate text-[0.7rem] text-muted">
                {user.name ? user.email : POS_ROLE_LABELS[user.role]}
              </p>
            </div>
          </div>
          {/* Says why the panel is shorter than someone might expect. */}
          {user.role !== "owner" && user.name && (
            <span className="mt-2 inline-block rounded-full border border-white/10 px-2 py-0.5 text-[0.65rem] text-muted">
              {POS_ROLE_LABELS[user.role]}
            </span>
          )}
          <form action={signOut} className="mt-3">
            <button type="submit" className={`${SIGN_OUT} w-full justify-center`}>
              <span aria-hidden>🚪</span>
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="px-4 py-4 sm:px-6 sm:py-5">
          <p className="font-display text-2xl leading-none font-extrabold tracking-tight lowercase">
            {subtitle}
          </p>
        </header>

        {children}
      </div>
    </div>
  );
}
