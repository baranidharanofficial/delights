/**
 * The sales chart's range presets and data shapes.
 *
 * Kept out of `reports.ts` for the same reason `launch-offer.ts` is kept free of
 * `firebase-admin`: that module is `server-only`, and the chart is a client
 * component that needs these to label its range tabs. One module, two bundles.
 */

export const SALES_RANGES = [
  { id: "7d", label: "7 days" },
  { id: "28d", label: "28 days" },
  { id: "90d", label: "90 days" },
  { id: "6m", label: "6 months" },
  { id: "1y", label: "1 year" },
  { id: "lifetime", label: "Lifetime" },
] as const;

export type SalesPreset = (typeof SALES_RANGES)[number]["id"];

/** A preset, or a span of dates the cashier picked by hand. */
export type SalesRange = SalesPreset | "custom";

export function isSalesPreset(value: unknown): value is SalesPreset {
  return SALES_RANGES.some((range) => range.id === value);
}

/**
 * The longest span a custom range may cover. Every order in it is read to
 * build the chart, so an open-ended span would be an open-ended read.
 */
export const MAX_CUSTOM_DAYS = 3 * 366;

/**
 * A custom span stays a point per day up to about a quarter — the same line
 * the presets draw between "90 days" and "6 months" — and rolls up to months
 * beyond it.
 */
export const DAILY_BUCKET_MAX_DAYS = 92;

/** One bucket on the chart — a day for the short ranges, a month for the long ones. */
export type SalesPoint = {
  /** `YYYY-MM-DD` or `YYYY-MM`, whichever this bucket is keyed by. */
  date: string;
  /** `10 Aug` or `Aug 2026` — however the axis should read it. */
  label: string;
  /** Live sales only, same as `DailyReport` — a voided order contributes nothing. */
  total: number;
  orderCount: number;
};

export type SalesSeries = {
  range: SalesRange;
  /** First and last business dates covered, inclusive. */
  from: string;
  to: string;
  granularity: "day" | "month";
  points: SalesPoint[];
  totalSales: number;
  totalOrders: number;
  /**
   * The same-length span immediately before `from`, for the "vs previous"
   * comparison. `null` for lifetime, which has nothing before it.
   */
  previous: { totalSales: number; totalOrders: number } | null;
};
