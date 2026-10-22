import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";

import { MAX_SIGNUPS } from "@/lib/shop/launch-offer";

/**
 * Emoji scattered round the hero like stickers on a laptop lid. Each carries
 * its own resting tilt and a staggered start, so they never bob in unison.
 * The ones nearest the copy only appear once the screen is wide enough for
 * them to sit in the margins rather than on top of the headline.
 */
const STICKERS = [
  { emoji: "🥤", className: "top-[12%] left-[8%] text-5xl sm:text-6xl", tilt: -12, delay: 0 },
  { emoji: "🍕", className: "top-[18%] right-[9%] text-4xl sm:text-5xl", tilt: 14, delay: 0.8 },
  { emoji: "🍔", className: "bottom-[30%] left-[6%] hidden text-5xl sm:block", tilt: 8, delay: 1.6 },
  { emoji: "🍹", className: "bottom-[34%] right-[7%] hidden text-4xl sm:block", tilt: -10, delay: 2.4 },
  { emoji: "🍝", className: "top-[42%] left-[18%] hidden text-4xl lg:block", tilt: -6, delay: 1.2 },
  { emoji: "🥪", className: "top-[46%] right-[18%] hidden text-4xl lg:block", tilt: 18, delay: 2 },
  { emoji: "🧃", className: "bottom-[24%] left-[22%] hidden text-4xl lg:block", tilt: 10, delay: 2.8 },
];

const TICKER = [
  "thick milkshakes",
  "fresh juices",
  "minty mojitos",
  "cheesy pizza",
  "saucy pasta",
  "loaded burgers",
  "stacked sandwiches",
  `free shake for the first ${MAX_SIGNUPS}`,
  "no cap",
];

/** The text that runs round the spinning badge, stretched to close the circle. */
const BADGE_TEXT = `free shake ✦ first ${MAX_SIGNUPS} only ✦ `;

export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col overflow-hidden">
      <div
        aria-hidden
        className="glow-pulse pointer-events-none absolute top-1/3 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/15 blur-[120px]"
      />
      {/* a faint dot grid, the notebook-paper texture the stickers sit on */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--line)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_80%)]"
      />

      {STICKERS.map((s) => (
        <span
          key={s.emoji}
          aria-hidden
          className={`bob pointer-events-none absolute select-none drop-shadow-[3px_3px_0_rgba(51,33,14,0.25)] ${s.className}`}
          style={{ "--tilt": `${s.tilt}deg`, animationDelay: `${s.delay}s` } as CSSProperties}
        >
          {s.emoji}
        </span>
      ))}

      <section className="relative flex flex-1 flex-col items-center justify-center px-6 pt-16 pb-12 text-center">
        <p
          className="rise inline-flex items-center gap-2 rounded-full border-2 border-foreground bg-surface px-4 py-1.5 text-xs font-semibold tracking-wide shadow-[3px_3px_0_var(--foreground)]"
          style={{ animationDelay: "0.05s" }}
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
          </span>
          opening soon — be early
        </p>

        <div className="rise relative mt-10" style={{ animationDelay: "0.15s" }}>
          {/* The logo as a sticker slapped on slightly crooked: ink outline,
              hard offset shadow, and a slow bob around its tilt. */}
          <div className="bob" style={{ "--tilt": "-6deg" } as CSSProperties}>
            <Image
              src="/Logo.png"
              alt="Delights Cafe logo"
              width={112}
              height={112}
              priority
              className="rounded-[1.75rem] border-[3px] border-foreground shadow-[6px_6px_0_var(--foreground)]"
            />
          </div>

          {/* The spinning badge doubles as a shortcut to the offer. */}
          <Link
            href="/launch"
            aria-label={`Free milkshake for the first ${MAX_SIGNUPS} — claim it`}
            className="absolute -top-10 -right-20 grid h-24 w-24 place-items-center transition-transform hover:scale-110 sm:-right-24"
          >
            <svg viewBox="0 0 100 100" className="spin-slow absolute inset-0 h-full w-full" aria-hidden>
              <defs>
                <path id="badge-circle" d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" />
              </defs>
              <circle cx="50" cy="50" r="49" fill="var(--accent-strong)" />
              <text className="fill-background text-[9.5px] font-bold tracking-[0.12em] uppercase">
                {/* textLength is the path's circumference (2π × 38), so the
                    two passes meet exactly with no seam or overlap */}
                <textPath href="#badge-circle" textLength="238" lengthAdjust="spacingAndGlyphs">{BADGE_TEXT + BADGE_TEXT}</textPath>
              </text>
            </svg>
            <span aria-hidden className="relative text-3xl">
              🥤
            </span>
          </Link>
        </div>

        <h1
          className="rise relative mt-16 font-display text-[clamp(4rem,18vw,9rem)] leading-[0.85] font-extrabold tracking-tighter lowercase"
          style={{ animationDelay: "0.3s" }}
        >
          {/* "cafe" sits over the name like a tag stuck on top of it */}
          <span className="absolute -top-11 left-1/2 -translate-x-1/2 -rotate-3 rounded-lg border-[3px] border-foreground bg-accent-strong px-3 py-0.5 text-[clamp(1rem,4vw,1.5rem)] leading-tight font-bold tracking-wide text-background shadow-[3px_3px_0_var(--foreground)] sm:-top-14">
            cafe
          </span>
          delights
          {/* hand-drawn squiggle under the word, in the brand red */}
          <svg
            aria-hidden
            viewBox="0 0 300 20"
            preserveAspectRatio="none"
            className="absolute -bottom-3 left-[6%] h-4 w-[88%] text-accent"
          >
            <path
              d="M2 12 Q 25 2, 50 11 T 100 11 T 150 11 T 200 11 T 250 11 T 298 10"
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
        </h1>

        <p
          className="rise mt-9 max-w-sm text-lg leading-7 font-medium text-muted"
          style={{ animationDelay: "0.45s" }}
        >
          milkshakes, fresh juices &amp; mojitos — plus pizza, pasta, burgers
          &amp; sandwiches.{" "}
          <span className="text-foreground">your new comfort spot, fr.</span>
        </p>

        {/* Stacked on a phone, side by side once both stay comfortably
            tappable. The offer is the filled one: it has a deadline on it. */}
        <div
          className="rise mt-10 flex w-full max-w-sm flex-col gap-4 sm:w-auto sm:max-w-none sm:flex-row"
          style={{ animationDelay: "0.6s" }}
        >
          <Link
            href="/launch"
            className="rounded-2xl border-[3px] border-foreground bg-accent-strong px-7 py-3.5 font-display text-base font-bold text-background shadow-[5px_5px_0_var(--foreground)] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0_var(--foreground)] active:translate-x-1 active:translate-y-1 active:shadow-[1px_1px_0_var(--foreground)]"
          >
            claim my free shake 🥤
          </Link>
          <Link
            href="/menu"
            className="rounded-2xl border-[3px] border-foreground bg-white/70 px-7 py-3.5 font-display text-base font-bold text-foreground shadow-[5px_5px_0_var(--foreground)] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0_var(--foreground)] active:translate-x-1 active:translate-y-1 active:shadow-[1px_1px_0_var(--foreground)]"
          >
            peep the menu →
          </Link>
        </div>

        {/* Secondary to the two CTAs above, not competing with them — a plain
            text link rather than another pill, with just enough weight (the
            star) to read as a rating action and not a third navigation choice. */}
        <a
          href="https://maps.app.goo.gl/1D8cG1VKWBpjorSPA"
          target="_blank"
          rel="noopener noreferrer"
          className="rise mt-8 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
          style={{ animationDelay: "0.7s" }}
        >
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-4 w-4 text-accent-strong"
          >
            <path d="M10 1.5l2.59 5.25 5.79.84-4.19 4.09.99 5.77L10 14.77l-5.18 2.68.99-5.77L1.62 7.59l5.79-.84L10 1.5z" />
          </svg>
          Rate us on Google
        </a>
      </section>

      {/* The ticker: a tilted ink strip with the copy running twice over, so
          the loop has no seam. */}
      <div aria-hidden className="relative -mx-4 -rotate-2 border-y-[3px] border-foreground bg-foreground py-3 text-background">
        <div className="marquee flex w-max">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex shrink-0">
              {TICKER.map((item, i) => (
                <span key={i} className="flex items-center font-display text-lg font-bold whitespace-nowrap lowercase">
                  <span className="px-5">{item}</span>
                  <span className="text-accent">✦</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <footer className="relative py-8 text-center text-xs tracking-wide text-muted/70">
        &copy; {new Date().getFullYear()}{" "}delights cafe — made with 🍕 &amp; good vibes
      </footer>
    </main>
  );
}
