"use client";

import { useEffect, useState } from "react";

type NavSection = { id: string; name: string; emoji: string; count: number };

/**
 * The section navigation, in the two shapes a screen width calls for.
 *
 * On a wide screen it is a sticky sidebar: every category in one column beside
 * the menu, the current one highlighted as the page scrolls. On a phone there
 * is no room beside the menu, so it is a floating button that opens every
 * category as a grid of tiles — the page's own tile grid covers the top, and
 * this covers everywhere after it.
 *
 * Plain anchors do the actual jumping, so it degrades to working links if JS
 * never runs. `IntersectionObserver` over `getBoundingClientRect` on scroll
 * because thirteen sections is cheap to watch passively and expensive to poll.
 */
export function SectionNav({ sections }: { sections: NavSection[] }) {
  const [activeId, setActiveId] = useState(sections[0]?.id ?? null);
  const [showButton, setShowButton] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const visible = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visible.set(entry.target.id, entry.boundingClientRect.top);
          } else {
            visible.delete(entry.target.id);
          }
        }

        if (visible.size === 0) return;
        const topmost = [...visible.entries()].sort((a, b) => a[1] - b[1])[0];
        setActiveId(topmost[0]);
      },
      // Counts a section as "current" for as long as its heading is still in
      // the top 40% of the viewport.
      { rootMargin: "0px 0px -60% 0px", threshold: 0 },
    );

    for (const { id } of sections) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sections]);

  // The floating button only earns its place once the page's own tile grid
  // has scrolled out of reach.
  useEffect(() => {
    const onScroll = () => setShowButton(window.scrollY > 700);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const active = sections.find((s) => s.id === activeId);

  return (
    <>
      <aside className="hidden lg:block">
        <nav aria-label="Menu sections" className="sticky top-6 mt-10">
          <p className="font-display text-sm font-extrabold tracking-wide text-muted lowercase">
            jump to
          </p>
          <ul className="mt-3 flex flex-col gap-1.5">
            {sections.map(({ id, name, emoji, count }) => {
              const isActive = id === activeId;
              return (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    aria-current={isActive}
                    className={`flex items-center gap-2.5 rounded-xl border-2 px-3 py-2 font-display text-sm font-bold lowercase transition-all ${
                      isActive
                        ? "border-foreground bg-accent-strong text-background shadow-[3px_3px_0_var(--foreground)]"
                        : "border-transparent hover:border-foreground hover:bg-white/60"
                    }`}
                  >
                    <span aria-hidden className="text-lg">
                      {emoji}
                    </span>
                    <span className="flex-1">{name}</span>
                    <span className={`text-xs ${isActive ? "opacity-80" : "text-muted"}`}>
                      {count}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={`fixed bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border-[3px] border-foreground bg-accent-strong px-5 py-3 font-display text-sm font-bold text-background shadow-[4px_4px_0_var(--foreground)] transition-all duration-300 lg:hidden ${
          showButton ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-24 opacity-0"
        }`}
      >
        <span aria-hidden>{active?.emoji ?? "🍽️"}</span>
        <span className="lowercase">{active?.name ?? "categories"}</span>
        <span aria-hidden className="opacity-70">
          ▲
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu sections"
          className="fixed inset-0 z-30 flex items-end bg-foreground/40 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        >
          <div
            className="pop-in w-full rounded-t-3xl border-t-[3px] border-foreground bg-background p-5 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="font-display text-xl font-extrabold lowercase">
                what are you craving? 🤤
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="grid h-9 w-9 place-items-center rounded-full border-2 border-foreground font-bold"
              >
                ✕
              </button>
            </div>
            <ul className="mt-4 grid grid-cols-3 gap-2.5">
              {sections.map(({ id, name, emoji }) => {
                const isActive = id === activeId;
                return (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      onClick={() => setOpen(false)}
                      aria-current={isActive}
                      className={`flex h-full flex-col items-center gap-1 rounded-2xl border-2 border-foreground px-2 py-3 text-center ${
                        isActive
                          ? "bg-accent-strong text-background"
                          : "bg-white/60 shadow-[3px_3px_0_var(--foreground)]"
                      }`}
                    >
                      <span aria-hidden className="text-2xl">
                        {emoji}
                      </span>
                      <span className="font-display text-xs leading-tight font-bold lowercase">
                        {name}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
