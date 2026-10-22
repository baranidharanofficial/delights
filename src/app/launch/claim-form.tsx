"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";

import { LAUNCH_OFFER_LABEL } from "@/lib/shop/launch-offer";
import { formatMoney } from "@/lib/shop/money";

import { claimOffer } from "./actions";
import { IDLE_CLAIM, type ClaimState } from "./claim-state";

/**
 * `useFormStatus` reads the form this button is rendered inside, which is what
 * lets the label change without the parent having to thread the pending state
 * down to it.
 */
function ClaimButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="shrink-0 rounded-xl border-[3px] border-foreground bg-accent-strong px-5 py-3 font-display text-base font-bold text-background shadow-[4px_4px_0_var(--foreground)] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--foreground)] active:translate-x-1 active:translate-y-1 active:shadow-none disabled:pointer-events-none disabled:opacity-60"
    >
      {pending ? "sending… ⏳" : "get my code ✨"}
    </button>
  );
}

/**
 * The code as a ticket stub — six characters read across a counter, not a
 * word, so they are spaced out and set big. The copy button is a convenience;
 * the code is on screen either way.
 */
function Claimed({ state }: { state: Extract<ClaimState, { status: "claimed" }> }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(state.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard refused (insecure context, permissions) — the code is still
      // right there to read or screenshot.
    }
  }

  return (
    <div
      className="pop-in w-full text-center"
      // Announced rather than silently swapped in: the form it replaces is
      // where the keyboard focus still is.
      role="status"
      aria-live="polite"
    >
      <p className="font-display text-2xl font-extrabold lowercase">
        {state.returning ? "already yours 😌" : "you're in 🎉"}
      </p>

      {/* The perforation: a dashed rule with a notch bitten out of each end. */}
      <div aria-hidden className="relative my-5 border-t-2 border-dashed border-foreground/40">
        <span className="absolute -top-3 -left-9 h-6 w-6 rounded-full border-[3px] border-foreground bg-background sm:-left-10" />
        <span className="absolute -top-3 -right-9 h-6 w-6 rounded-full border-[3px] border-foreground bg-background sm:-right-10" />
      </div>

      <p className="text-[0.7rem] font-bold tracking-[0.25em] text-muted uppercase">your code</p>
      <p className="mt-2 font-display text-5xl font-extrabold tracking-[0.18em] text-accent-strong">
        {state.code}
      </p>

      <button
        type="button"
        onClick={copy}
        className="mt-4 rounded-xl border-2 border-foreground bg-background px-4 py-2 font-display text-sm font-bold shadow-[3px_3px_0_var(--foreground)] transition-all active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
      >
        {copied ? "copied ✅" : "copy code 📋"}
      </button>

      <p className="mt-5 text-sm leading-6 text-muted">
        {state.offer.tier === "milkshake" ? (
          <>
            Show this code at the counter on launch day for{" "}
            <span className="font-semibold text-foreground">{LAUNCH_OFFER_LABEL}</span>.
          </>
        ) : (
          <>
            Show this code at the counter for{" "}
            <span className="font-semibold text-foreground">
              {formatMoney(state.offer.discountAmount)}{" "}off
            </span>{" "}
            any order of {formatMoney(state.offer.minOrder)} or more.
          </>
        )}{" "}
        Saved against {state.phone}.
      </p>
      <p className="mt-2 text-xs font-semibold text-foreground">screenshot this, bestie 📸</p>
    </div>
  );
}

export default function ClaimForm() {
  const [state, action] = useActionState(claimOffer, IDLE_CLAIM);

  if (state.status === "claimed") return <Claimed state={state} />;

  return (
    <div className="w-full">
      <label htmlFor="phone" className="font-display text-sm font-bold lowercase">
        drop your number 👇
      </label>
      <form action={action} className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-stretch">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border-[3px] border-foreground bg-background px-3 transition-shadow focus-within:shadow-[0_0_0_3px_var(--glow)]">
          <span
            aria-hidden
            className="shrink-0 border-r-2 border-foreground/20 py-3 pr-2 font-display text-base font-bold select-none"
          >
            +91
          </span>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            // `numeric` rather than `tel`: the tel keypad on Android hides the
            // digits behind a letter grid on some keyboards, and this field
            // takes nothing but digits.
            inputMode="numeric"
            autoComplete="tel-national"
            // Enough room for a number typed with spaces or a +91 in front,
            // both of which the server folds back to the same ten digits.
            maxLength={16}
            placeholder="98765 43210"
            aria-invalid={state.status === "error"}
            className="min-w-0 flex-1 bg-transparent py-3 text-base font-semibold tracking-wide text-foreground placeholder:text-muted/50 focus:outline-none"
          />
        </div>
        <ClaimButton />

        {/* Bots fill every field they find; nobody else can reach this one. */}
        <div aria-hidden className="hidden">
          <label htmlFor="company">Company</label>
          <input id="company" name="company" type="text" tabIndex={-1} autoComplete="off" />
        </div>
      </form>

      {state.status === "error" && (
        <p
          role="alert"
          className="mt-3 rounded-xl border-2 border-red-800 bg-red-800/10 px-3 py-2 text-center text-xs font-semibold text-red-800"
        >
          😬{" "}
          {state.message}
        </p>
      )}
    </div>
  );
}
