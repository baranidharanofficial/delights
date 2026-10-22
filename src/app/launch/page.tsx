import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";

import {
  FLAT_DISCOUNT_OFFER_LABEL,
  FLAT_DISCOUNT_SHORT_LABEL,
  FLAT_DISCOUNT_SIGNUPS,
  LAUNCH_CAP_LABEL,
  LAUNCH_OFFER_LABEL,
  MAX_SIGNUPS,
  TOTAL_SIGNUPS,
} from "@/lib/shop/launch-offer";
import { getLaunchAvailability } from "@/lib/shop/launch-signups";

import ClaimForm from "./claim-form";

export const metadata: Metadata = {
  title: `Launch day — ${LAUNCH_OFFER_LABEL}`,
  description: `Leave your number and get a code for ${LAUNCH_OFFER_LABEL} on our launch day. Open to ${TOTAL_SIGNUPS} numbers total.`,
};

/**
 * Live, on a short cache, rather than fully static.
 *
 * The coupon tier is never named until the milkshake tier is actually full,
 * and "48 free left" has to count down as people claim — neither is possible
 * from fixed copy. `revalidate` keeps the one Firestore read this needs off
 * the hot path of every request during a launch-day burst: Next serves the
 * cached page for this long before re-fetching, so the number on screen can
 * be a few seconds stale. That is the same trade `claimLaunchOffer` already
 * makes with its own capacity check, just visible here instead of silent.
 */
export const revalidate = 20;

/** Shake flavours drifting round the page — decorative, so screen readers skip them entirely. */
const FLOATING_SHAKES = [
  { emoji: "🥤", className: "top-[6%] left-[7%] text-5xl", tilt: -12, delay: "0s" },
  { emoji: "🍓", className: "top-[14%] right-[8%] text-4xl", tilt: 10, delay: "0.8s" },
  { emoji: "🍫", className: "top-[48%] left-[5%] hidden text-4xl sm:block", tilt: 8, delay: "1.6s" },
  { emoji: "🎉", className: "top-[42%] right-[6%] hidden text-4xl sm:block", tilt: -8, delay: "2.4s" },
  { emoji: "🍌", className: "bottom-[10%] left-[10%] hidden text-4xl lg:block", tilt: 14, delay: "1.2s" },
  { emoji: "🍪", className: "right-[10%] bottom-[14%] hidden text-4xl lg:block", tilt: -14, delay: "2s" },
];

export default async function LaunchPage() {
  const { milkshakesRemaining, milkshakeTierFull, couponsRemaining, soldOut } =
    await getLaunchAvailability();

  const badgeText = soldOut
    ? "All launch spots are claimed"
    : milkshakeTierFull
      ? `${couponsRemaining} left at ${FLAT_DISCOUNT_SHORT_LABEL}`
      : `${milkshakesRemaining} free milkshake${milkshakesRemaining === 1 ? "" : "s"} left`;

  // The bar fills as the current tier is claimed — whichever tier that is.
  const tierTotal = milkshakeTierFull ? FLAT_DISCOUNT_SIGNUPS : MAX_SIGNUPS;
  const tierRemaining = soldOut ? 0 : milkshakeTierFull ? couponsRemaining : milkshakesRemaining;
  const claimedPercent = Math.min(100, Math.round(((tierTotal - tierRemaining) / tierTotal) * 100));

  const steps = [
    { icon: "📱", title: "Leave your number", body: "One field. No app, no signup, no spam." },
    { icon: "🎟️", title: "Get your code", body: "Six characters, shown straight away on this page." },
    {
      icon: "🥤",
      title: "Show it at the counter",
      body: milkshakeTierFull
        ? `${FLAT_DISCOUNT_SHORT_LABEL}, on launch day.`
        : "Any milkshake on the menu, free, on launch day.",
    },
  ];

  return (
    <main className="relative flex flex-1 flex-col items-center overflow-hidden px-5 py-14 sm:px-6">
      {/* Same sticker treatment as the home page — this is the page the
          announcement links to, and it should read as the same shop. */}
      <div
        aria-hidden
        className="glow-pulse pointer-events-none absolute top-0 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 -translate-y-1/3 rounded-full bg-accent/15 blur-[120px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--line)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_top,black_45%,transparent_85%)]"
      />

      {FLOATING_SHAKES.map((shake) => (
        <span
          key={shake.emoji}
          aria-hidden
          className={`bob pointer-events-none absolute select-none drop-shadow-[3px_3px_0_rgba(51,33,14,0.25)] ${shake.className}`}
          style={{ "--tilt": `${shake.tilt}deg`, animationDelay: shake.delay } as CSSProperties}
        >
          {shake.emoji}
        </span>
      ))}

      <div className="relative flex w-full max-w-xl flex-1 flex-col items-center justify-center text-center">
        <div className="rise" style={{ animationDelay: "0.1s" }}>
          <Link href="/" aria-label="Delights Cafe home" className="block transition-transform hover:scale-105">
            <div className="bob" style={{ "--tilt": "-6deg" } as CSSProperties}>
              <Image
                src="/Logo.png"
                alt="Logo"
                width={80}
                height={80}
                priority
                className="rounded-[1.4rem] border-[3px] border-foreground shadow-[5px_5px_0_var(--foreground)]"
              />
            </div>
          </Link>
        </div>

        <p
          className="rise mt-8 -rotate-2 rounded-lg border-2 border-foreground bg-accent-strong px-3 py-0.5 font-display text-sm font-bold text-background shadow-[3px_3px_0_var(--foreground)]"
          style={{ animationDelay: "0.2s" }}
        >
          launch day drop 🚀
        </p>

        <h1
          className="rise mt-5 font-display text-5xl leading-[0.95] font-extrabold tracking-tighter text-balance lowercase sm:text-6xl"
          style={{ animationDelay: "0.3s" }}
        >
          {milkshakeTierFull ? "₹50 off your order, on us" : "Your first milkshake is on us"} 🎉
        </h1>

        <p
          className="rise mt-5 max-w-md text-base leading-7 font-medium text-muted"
          style={{ animationDelay: "0.4s" }}
        >
          {soldOut ? (
            <>
              All {TOTAL_SIGNUPS} launch spots are claimed. Come by on launch
              day anyway — we&apos;ll be making plenty.
            </>
          ) : milkshakeTierFull ? (
            <>
              We open soon, and the free milkshakes are already spoken for —
              but {FLAT_DISCOUNT_SIGNUPS} numbers can still get{" "}
              {FLAT_DISCOUNT_OFFER_LABEL} on launch day. Leave yours and
              we&apos;ll hand you a coupon code.
            </>
          ) : (
            <>
              We open soon, and {LAUNCH_CAP_LABEL} get {LAUNCH_OFFER_LABEL}{" "}on
              launch day. Leave yours and we&apos;ll hand you a code for one
              free milkshake, any one on the menu.
            </>
          )}
        </p>

        {/* The claim card: how many are left, then the form, in one ticket. */}
        <div
          className="rise mt-9 w-full rounded-3xl border-[3px] border-foreground bg-white/70 p-5 text-left shadow-[7px_7px_0_var(--foreground)] sm:p-6"
          style={{ animationDelay: "0.5s" }}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-display text-sm font-bold">
              <span className="badge-pulse h-2.5 w-2.5 rounded-full bg-accent-strong" aria-hidden />
              {badgeText}
            </span>
            {!soldOut && (
              <span className="shrink-0 rounded-full border-2 border-foreground px-2 py-0.5 text-[0.7rem] font-bold">
                {claimedPercent}% gone 🔥
              </span>
            )}
          </div>
          <div
            className="mt-3 h-4 overflow-hidden rounded-full border-2 border-foreground bg-background"
            role="progressbar"
            aria-label="Launch spots claimed"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={claimedPercent}
          >
            <div
              className="h-full rounded-full bg-[repeating-linear-gradient(-45deg,var(--accent-strong)_0_8px,var(--accent)_8px_16px)] transition-[width] duration-700"
              style={{ width: `${Math.max(claimedPercent, 4)}%` }}
            />
          </div>

          <div className="mt-6">
            <ClaimForm />
          </div>
        </div>

        <ol
          className="rise mt-14 grid w-full gap-4 text-left sm:grid-cols-3"
          style={{ animationDelay: "0.65s" }}
        >
          {steps.map((step, i) => (
            <li
              key={step.title}
              className={`relative rounded-2xl border-2 border-foreground bg-white/60 p-4 pt-5 shadow-[3px_3px_0_var(--foreground)] transition-transform hover:rotate-0 ${
                i === 1 ? "sm:rotate-1" : "sm:-rotate-1"
              }`}
            >
              <span className="absolute -top-3 left-4 rounded-full border-2 border-foreground bg-accent-strong px-2 font-display text-xs font-bold text-background">
                step {i + 1}
              </span>
              <span aria-hidden className="text-2xl">
                {step.icon}
              </span>
              <h2 className="mt-2 font-display text-base font-bold lowercase">{step.title}</h2>
              <p className="mt-1 text-xs leading-5 text-muted">{step.body}</p>
            </li>
          ))}
        </ol>

        <p
          className="rise mt-12 max-w-md text-xs leading-5 text-muted/70"
          style={{ animationDelay: "0.8s" }}
        >
          {milkshakeTierFull ? (
            <>
              One code per number, redeemed once, on launch day, in store —{" "}
              {couponsRemaining} coupons left.
            </>
          ) : (
            <>
              One code per number, redeemed once, on launch day, in store —
              open to {MAX_SIGNUPS} numbers only.
            </>
          )}{" "}
          The rest of the menu is at its usual price, and we&apos;ll only use
          your number to tell you when we open.
        </p>

        <Link
          href="/menu"
          className="rise mt-6 font-display text-sm font-bold underline decoration-accent decoration-2 underline-offset-4 hover:text-accent-strong"
          style={{ animationDelay: "0.9s" }}
        >
          peep the menu while you wait →
        </Link>
      </div>
    </main>
  );
}
