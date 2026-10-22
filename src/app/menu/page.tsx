import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";

import { categoryEmoji } from "@/lib/shop/category-emoji";
import { getMenu } from "@/lib/shop/menu";
import { TAX_LABEL, formatMoney } from "@/lib/shop/money";
import type { Category, MenuItem } from "@/lib/shop/types";

import { SectionNav } from "./section-nav";

export const metadata: Metadata = {
  title: "Menu",
  description:
    "Milkshakes, fresh juices, mojitos, pizza, pasta, burgers and sandwiches — and what they cost.",
};

/**
 * Prerendered, and regenerated at most once a minute.
 *
 * Editing the menu pushes a fresh copy straight away — the POS actions call
 * `revalidatePath("/menu")`. The timer is only a backstop for edits made
 * outside the POS, such as in the Firebase console.
 */
export const revalidate = 60;

type Section = { category: Category; items: MenuItem[] };

/**
 * The menu grouped into the sections a customer reads, empty ones dropped.
 *
 * Two kinds of item never appear. One taken off the menu by hand is withheld
 * deliberately, and an item whose category no longer exists is unreachable on
 * the terminal too — the POS refuses to delete a category still in use, so this
 * only happens after someone edits Firestore directly, and showing a customer
 * something the till cannot ring up would be the worse failure.
 */
function toSections(categories: Category[], items: MenuItem[]): Section[] {
  const grouped = new Map(categories.map((category) => [category.id, [] as MenuItem[]]));

  for (const item of items) {
    if (!item.available) continue;
    grouped.get(item.categoryId)?.push(item);
  }

  return categories
    .map((category) => ({ category, items: grouped.get(category.id) ?? [] }))
    .filter((section) => section.items.length > 0);
}

/**
 * `formatMoney` with the paise dropped when there are none.
 *
 * A board price is written "₹59", not "₹59.00", and eighty-five rows of "​.00"
 * is just noise. Anything actually priced in paise still prints in full, so this
 * only ever removes a decimal that was carrying no information.
 */
function priceLabel(minor: number): string {
  return formatMoney(minor).replace(/\.00$/, "");
}

/**
 * The item's photograph, or its section's emoji until one is uploaded.
 *
 * Both hold exactly the same square, so a row with a photo and a row without
 * line up and the gap reads as deliberate. The emoji gives way to the real
 * photograph on its own, the moment `imageKey` is set from the menu screen.
 */
function Thumbnail({ item, emoji }: { item: MenuItem; emoji: string }) {
  const frame =
    "h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 border-foreground";

  if (item.imageKey === null) {
    return (
      <div
        aria-hidden
        className={`${frame} flex items-center justify-center bg-background`}
      >
        <span className="text-3xl transition-transform duration-300 select-none group-hover:scale-110 group-hover:-rotate-12">
          {emoji}
        </span>
      </div>
    );
  }

  return (
    <div className={frame}>
      {/* Plain <img>, matching the terminal: these are served by /api/images
          out of a private bucket rather than from /public, so there is nothing
          for the optimizer to pre-size at build time. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/images/${item.imageKey}`}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
      />
    </div>
  );
}

/** Food scattered round the header, the same sticker treatment as the home page. */
const HEADER_STICKERS = [
  { emoji: "🍕", className: "top-6 left-[6%] text-4xl sm:text-5xl", tilt: -12, delay: 0 },
  { emoji: "🥤", className: "top-10 right-[7%] text-4xl sm:text-5xl", tilt: 10, delay: 0.8 },
  { emoji: "🍔", className: "bottom-6 left-[14%] hidden text-4xl sm:block", tilt: 8, delay: 1.6 },
  { emoji: "🍹", className: "bottom-8 right-[15%] hidden text-4xl sm:block", tilt: -8, delay: 2.4 },
];

export default async function MenuPage() {
  const { categories, items } = await getMenu();
  const sections = toSections(categories, items);
  const navSections = sections.map(({ category, items: sectionItems }) => ({
    id: `category-${category.id}`,
    name: category.name,
    emoji: categoryEmoji(category.name),
    count: sectionItems.length,
  }));

  return (
    // No `overflow-hidden` here, deliberately. An ancestor that clips becomes
    // the scroll container for anything `sticky` inside it, and the sidebar
    // would simply slide away with the page. The header clips itself instead.
    <main className="relative flex flex-1 flex-col">
      <header className="relative overflow-hidden border-b-[3px] border-foreground px-6 pt-14 pb-12 text-center">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--line)_1px,transparent_1px)] [background-size:22px_22px]"
        />
        <div
          aria-hidden
          className="glow-pulse pointer-events-none absolute top-1/2 left-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/15 blur-[100px]"
        />
        {HEADER_STICKERS.map((s) => (
          <span
            key={s.emoji}
            aria-hidden
            className={`bob pointer-events-none absolute select-none drop-shadow-[3px_3px_0_rgba(51,33,14,0.25)] ${s.className}`}
            style={{ "--tilt": `${s.tilt}deg`, animationDelay: `${s.delay}s` } as CSSProperties}
          >
            {s.emoji}
          </span>
        ))}

        <div className="relative flex flex-col items-center">
          <Link
            href="/"
            aria-label="Delights Cafe home"
            className="transition-transform hover:scale-105"
          >
            <Image
              src="/Logo.png"
              alt=""
              width={64}
              height={64}
              priority
              className="-rotate-6 rounded-2xl border-[3px] border-foreground shadow-[4px_4px_0_var(--foreground)]"
            />
          </Link>
          <p className="mt-6 -rotate-2 rounded-lg border-2 border-foreground bg-accent-strong px-3 py-0.5 font-display text-sm font-bold text-background shadow-[3px_3px_0_var(--foreground)]">
            cafe delights
          </p>
          <h1 className="mt-4 font-display text-5xl leading-none font-extrabold tracking-tighter lowercase sm:text-7xl">
            the menu
          </h1>
          <p className="mt-3 max-w-md text-base font-medium text-muted">
            shakes, juices &amp; mojitos · pizza, pasta, burgers &amp; sandwiches
          </p>
        </div>
      </header>

      {sections.length === 0 ? (
        <p className="mx-auto mt-20 w-full max-w-5xl px-6 pb-24 text-center text-base text-muted">
          the menu&apos;s getting a glow-up 💅 check back in a bit.
        </p>
      ) : (
        <div className="mx-auto w-full max-w-6xl px-5 pb-28 sm:px-6 lg:grid lg:grid-cols-[13rem_1fr] lg:gap-10 lg:pb-24">
          {/* The sidebar on a wide screen, the tile grid and the floating
              picker on a phone — one component, so both share which section
              is current. */}
          <SectionNav sections={navSections} />

          <div className="min-w-0">
            {/* On a phone the categories open the page as a grid of tiles:
                every one visible at once, no sideways scrolling to find
                the one you came for. */}
            <nav aria-label="Menu sections" className="mt-8 lg:hidden">
              <p className="font-display text-xl font-extrabold lowercase">
                what are you craving? 🤤
              </p>
              <ul className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {navSections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="flex h-full flex-col items-center gap-1 rounded-2xl border-2 border-foreground bg-white/60 px-2 py-3 text-center shadow-[3px_3px_0_var(--foreground)] transition-all active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
                    >
                      <span aria-hidden className="text-2xl">
                        {section.emoji}
                      </span>
                      <span className="font-display text-xs leading-tight font-bold lowercase">
                        {section.name}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            {sections.map(({ category, items: sectionItems }) => (
              <section
                key={category.id}
                id={`category-${category.id}`}
                className="mt-12 scroll-mt-6 first-of-type:lg:mt-10"
              >
                <div className="flex items-end gap-3 border-b-[3px] border-foreground pb-3">
                  <span aria-hidden className="text-4xl leading-none">
                    {categoryEmoji(category.name)}
                  </span>
                  <h2 className="font-display text-3xl leading-none font-extrabold tracking-tight lowercase sm:text-4xl">
                    {category.name}
                  </h2>
                  <span className="ml-auto rounded-full border-2 border-foreground px-2.5 py-0.5 text-xs font-bold">
                    {sectionItems.length}
                  </span>
                </div>

                {/* Rows, not cards: a menu is scanned for a name and a price,
                    and a row puts both on one line. */}
                <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                  {sectionItems.map((item) => (
                    <li
                      key={item.id}
                      className="group flex items-center gap-3.5 rounded-2xl border-2 border-foreground bg-white/60 p-2.5 pr-4 shadow-[3px_3px_0_var(--foreground)] transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-white hover:shadow-[5px_5px_0_var(--foreground)]"
                    >
                      <Thumbnail item={item} emoji={categoryEmoji(category.name)} />
                      <h3 className="min-w-0 flex-1 font-display text-base leading-snug font-bold">
                        {item.name}
                      </h3>
                      <span className="shrink-0 rounded-lg bg-accent-strong px-2.5 py-1 font-display text-sm font-bold whitespace-nowrap text-background">
                        {priceLabel(item.price)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}

            {/* The offer, once more, for whoever scrolled all the way down. */}
            <Link
              href="/launch"
              className="mt-16 flex flex-col items-center gap-2 rounded-3xl border-[3px] border-foreground bg-accent-strong px-6 py-8 text-center text-background shadow-[6px_6px_0_var(--foreground)] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[9px_9px_0_var(--foreground)] sm:flex-row sm:justify-between sm:text-left"
            >
              <span>
                <span className="block font-display text-2xl font-extrabold lowercase">
                  first time here? 👀
                </span>
                <span className="mt-1 block text-sm opacity-80">
                  your first milkshake is on us — while codes last.
                </span>
              </span>
              <span className="mt-2 rounded-xl border-2 border-background px-4 py-2 font-display font-bold whitespace-nowrap sm:mt-0">
                claim free shake →
              </span>
            </Link>

            <p className="mt-12 text-center text-xs text-muted/70">
              Prices are exclusive of {TAX_LABEL}. Availability changes through
              the day.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
