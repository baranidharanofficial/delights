"use client";

import { useFormStatus } from "react-dom";

/** Shared input styling for the admin forms. */
export const FIELD =
  "rounded-xl border-2 border-white/10 bg-white/[0.04] px-3 py-2 text-sm placeholder:text-muted/60 transition-colors focus:border-accent/60 focus:bg-white/[0.06] focus:outline-none";

const VARIANTS = {
  quiet: "border-white/10 text-muted hover:border-white/25 hover:text-foreground",
  primary: "border-accent bg-accent text-background hover:brightness-110",
  danger:
    "border-red-500/30 text-red-300/80 hover:border-red-500/60 hover:bg-red-500/10 hover:text-red-300",
} as const;

/**
 * Submit button that reports its own form's pending state.
 *
 * `useFormStatus` only reads the form it is rendered inside, which is what makes
 * one row's Save spin without freezing every other row on the screen.
 */
export function SubmitButton({
  children,
  variant = "quiet",
  size = "fixed",
  label,
}: {
  children: React.ReactNode;
  variant?: keyof typeof VARIANTS;
  /** `fixed` keeps table rows aligned under their column headers. */
  size?: "fixed" | "auto";
  label?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={label}
      className={`shrink-0 rounded-xl border-2 py-1.5 text-center text-xs font-bold transition-all active:scale-95 disabled:pointer-events-none disabled:opacity-40 ${
        size === "fixed" ? "w-14" : "px-3"
      } ${VARIANTS[variant]}`}
    >
      {pending ? "…" : children}
    </button>
  );
}

export function Alert({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <p
      role="alert"
      className="mt-2 rounded-xl border-2 border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300"
    >
      {message}
    </p>
  );
}

/** Invisible stand-in that keeps a header row aligned over button columns. */
export function ButtonSpacer() {
  return (
    <span aria-hidden className="invisible w-14 shrink-0 py-1.5 text-xs">
      ✕
    </span>
  );
}
