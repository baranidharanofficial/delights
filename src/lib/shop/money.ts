/**
 * Money helpers. Pure and dependency-free so both the terminal (client) and the
 * order writer (server) can share one definition of what a total is.
 *
 * Every amount in this app is an integer count of paise. Rupees never appear as
 * floats — `19.90 * 3` is not 59.70 in binary floating point, and a POS that
 * disagrees with its own receipt by a paisa is a POS nobody trusts.
 */

/** Flat GST on prepared food. Always part of the menu price, never added to it. */
export const TAX_RATE = 0.05;
export const TAX_LABEL = "GST (5%)";

/**
 * The GST inside an amount the customer paid: ₹105 at 5% is ₹100 plus ₹5.
 *
 * Worked out from what was paid after any discount, because that is the price
 * the sale was actually made at.
 */
export function taxIn(paid: number, rate: number = TAX_RATE): number {
  return Math.round((paid * rate) / (1 + rate));
}

/**
 * The manual discount's range — a cashier's judgment call (a regular, a
 * complaint, a manager override), not a promotion with its own terms. Bounded
 * so it stays a discretionary discount rather than a way to ring up close to
 * free: 10% is worth a slider over just typing a number, and 50% is as far as
 * a cashier goes without it needing a second sign-off the till doesn't have.
 */
export const MANUAL_DISCOUNT_MIN_PERCENT = 10;
export const MANUAL_DISCOUNT_MAX_PERCENT = 50;

export function isManualDiscountPercent(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= MANUAL_DISCOUNT_MIN_PERCENT &&
    value <= MANUAL_DISCOUNT_MAX_PERCENT
  );
}

/** Indian digit grouping: 12,34,567 — three digits, then pairs. */
function groupRupees(digits: string): string {
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${head},${digits.slice(-3)}`;
}

/**
 * Formats minor units as rupees. Deliberately not `Intl.NumberFormat` — a
 * hand-rolled formatter renders identically on the server and the client
 * regardless of the ICU data each one ships with.
 */
export function formatMoney(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const absolute = Math.abs(Math.round(minor));
  const rupees = groupRupees(String(Math.trunc(absolute / 100)));
  const paise = String(absolute % 100).padStart(2, "0");
  return `${sign}₹${rupees}.${paise}`;
}

/**
 * Parses a rupee string from an admin form into paise.
 *
 * Returns `null` rather than throwing or coercing to `NaN`, so the caller
 * decides what a bad price means. Rejects more than two decimal places instead
 * of rounding: silently turning ₹10.999 into ₹11.00 is the kind of thing you
 * only notice at the end of the month.
 */
export function parseRupees(input: string): number | null {
  const trimmed = input.trim().replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;

  const [rupees, paise = ""] = trimmed.split(".");
  return Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
}

/** Renders paise as a bare decimal for a form input — `19000` → `"190.00"`. */
export function toRupeeInput(minor: number): string {
  return (minor / 100).toFixed(2);
}
