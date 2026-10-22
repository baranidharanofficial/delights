import "server-only";

import {
  businessDate,
  businessMonth,
  businessMonthBounds,
  formatBusinessMonth,
  formatDayMonth,
  shiftBusinessDate,
  shiftBusinessMonth,
} from "./dates";
import { getFirstOrderDate, getOrdersBetween, getOrdersForDate } from "./orders";
import {
  DAILY_BUCKET_MAX_DAYS,
  type SalesPoint,
  type SalesRange,
  type SalesSeries,
} from "./sales-range";
import { PAYMENT_METHODS, type DailyReport, type Order } from "./types";

/**
 * Rolls a day's orders up in memory.
 *
 * Firestore aggregation queries could sum the totals server-side, but they
 * cannot produce the per-item breakdown without a second data model to maintain.
 * A single counter's daily orders comfortably fit in one pass.
 */
export function summarise(date: string, orders: Order[]): DailyReport {
  const byMethod = Object.fromEntries(
    PAYMENT_METHODS.map((method) => [method, { count: 0, total: 0 }]),
  ) as DailyReport["byMethod"];

  const items = new Map<string, { name: string; quantity: number; total: number }>();

  let grossSubtotal = 0;
  let grossTax = 0;
  let grossTotal = 0;
  let voidedCount = 0;
  let voidedTotal = 0;

  for (const order of orders) {
    // Voided sales are counted separately, never folded into the takings. They
    // still need reporting — "why is the till short" is answered by this number.
    if (order.voided) {
      voidedCount += 1;
      voidedTotal += order.total;
      continue;
    }

    grossSubtotal += order.subtotal;
    grossTax += order.tax;
    grossTotal += order.total;

    byMethod[order.method].count += 1;
    byMethod[order.method].total += order.total;

    for (const line of order.lines) {
      // Keyed by item id so a later rename does not split one item into two
      // rows; the name shown is whatever the most recent sale recorded.
      const running = items.get(line.itemId) ?? {
        name: line.name,
        quantity: 0,
        total: 0,
      };
      running.name = line.name;
      running.quantity += line.quantity;
      running.total += line.lineTotal;
      items.set(line.itemId, running);
    }
  }

  const topItems = [...items.entries()]
    .map(([itemId, item]) => ({ itemId, ...item }))
    .sort((a, b) => b.quantity - a.quantity || b.total - a.total);

  return {
    businessDate: date,
    orderCount: orders.length - voidedCount,
    grossSubtotal,
    grossTax,
    grossTotal,
    byMethod,
    topItems,
    voidedCount,
    voidedTotal,
  };
}

export async function getDailyReport(
  date: string,
): Promise<{ report: DailyReport; orders: Order[] }> {
  const orders = await getOrdersForDate(date);
  return { report: summarise(date, orders), orders };
}

// --- Sales-over-time chart ---------------------------------------------------

const DAILY_RANGE_DAYS: Record<"7d" | "28d" | "90d", number> = {
  "7d": 7,
  "28d": 28,
  "90d": 90,
};

/** Live sales and order count, voided sales excluded — same rule `summarise` uses. */
function tally(orders: Order[]): { total: number; count: number } {
  let total = 0;
  let count = 0;
  for (const order of orders) {
    if (order.voided) continue;
    total += order.total;
    count += 1;
  }
  return { total, count };
}

/** Inclusive day count between two business dates. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

/** Where a range starts and ends, and how finely it is bucketed. */
async function resolveRange(
  range: SalesRange,
  custom: { from: string; to: string } | undefined,
  today: string,
): Promise<{ from: string; to: string; granularity: "day" | "month" }> {
  if (range === "custom" && custom) {
    const granularity =
      daysBetween(custom.from, custom.to) <= DAILY_BUCKET_MAX_DAYS ? "day" : "month";
    return { ...custom, granularity };
  }
  if (range === "7d" || range === "28d" || range === "90d") {
    const days = DAILY_RANGE_DAYS[range];
    return { from: shiftBusinessDate(today, -(days - 1)), to: today, granularity: "day" };
  }

  const endMonth = businessMonth();
  const startMonth =
    range === "6m"
      ? shiftBusinessMonth(endMonth, -5)
      : range === "1y"
        ? shiftBusinessMonth(endMonth, -11)
        : ((await getFirstOrderDate())?.slice(0, 7) ?? endMonth);
  return { from: businessMonthBounds(startMonth).first, to: today, granularity: "month" };
}

/**
 * The sales chart's data, bucketed by day for short spans and by month for
 * long ones.
 *
 * Daily buckets past a few months would put hundreds of points on one line for
 * no reader benefit — a shop decides on "6 months" the way it decides on a
 * month, not a Tuesday — so long spans roll up to a point per calendar month.
 * "Lifetime" has no fixed start, so it looks up the shop's first order rather
 * than assuming one.
 *
 * The span just before is read in the same query, so the "vs previous" figure
 * costs no second round trip.
 */
export async function getSalesSeries(
  range: SalesRange,
  custom?: { from: string; to: string },
): Promise<SalesSeries> {
  const today = businessDate();
  const { from, to, granularity } = await resolveRange(range, custom, today);

  const span = daysBetween(from, to);
  const comparable = range !== "lifetime";
  const previousFrom = shiftBusinessDate(from, -span);
  const previousTo = shiftBusinessDate(from, -1);

  const orders = await getOrdersBetween(comparable ? previousFrom : from, to);
  const current = orders.filter((order) => order.businessDate >= from);

  const keys: string[] = [];
  if (granularity === "day") {
    for (let i = 0; i < span; i++) keys.push(shiftBusinessDate(from, i));
  } else {
    const endMonth = to.slice(0, 7);
    for (let month = from.slice(0, 7); month <= endMonth; month = shiftBusinessMonth(month, 1)) {
      keys.push(month);
    }
  }

  const buckets = new Map<string, Order[]>(keys.map((key) => [key, []]));
  for (const order of current) {
    const key = granularity === "day" ? order.businessDate : order.businessDate.slice(0, 7);
    buckets.get(key)?.push(order);
  }

  const points: SalesPoint[] = keys.map((key) => {
    const { total, count } = tally(buckets.get(key) ?? []);
    return {
      date: key,
      label: granularity === "day" ? formatDayMonth(key) : formatBusinessMonth(key),
      total,
      orderCount: count,
    };
  });

  const before = comparable
    ? tally(orders.filter((order) => order.businessDate >= previousFrom && order.businessDate <= previousTo))
    : null;

  return {
    range,
    from,
    to,
    granularity,
    points,
    totalSales: points.reduce((sum, point) => sum + point.total, 0),
    totalOrders: points.reduce((sum, point) => sum + point.orderCount, 0),
    previous: before ? { totalSales: before.total, totalOrders: before.count } : null,
  };
}
