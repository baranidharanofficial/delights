/**
 * The sales side of a GST return, built from the bills as they were rung up.
 *
 * Pure on purpose: the page and both downloads are handed the same object, so
 * the figure on screen is the figure in the file.
 *
 * Every price includes GST, so each bill splits what the customer paid, after
 * any discount, into a taxable value and the GST inside it. Older bills are
 * split the same way, whether GST was added on top at the time or left off.
 */

import {
  businessMonth,
  businessMonthBounds,
  formatBusinessDate,
  formatBusinessMonth,
  formatIstTime,
  isBusinessMonth,
  shiftBusinessDate,
  shiftBusinessMonth,
} from "./dates";
import { toRupeeInput } from "./money";
import type { Order } from "./types";

// --- Periods ----------------------------------------------------------------

export const GST_SPANS = ["month", "quarter"] as const;
export type GstSpan = (typeof GST_SPANS)[number];

export type GstPeriod = {
  span: GstSpan;
  /** First month of the period, `YYYY-MM`. Identifies it together with `span`. */
  month: string;
  /** Inclusive business dates. */
  from: string;
  to: string;
  label: string;
};

export function gstPeriod(span: GstSpan, month: string): GstPeriod {
  if (span === "month") {
    const { first, last } = businessMonthBounds(month);
    return { span, month, from: first, to: last, label: formatBusinessMonth(month) };
  }

  // GST quarters are Apr–Jun, Jul–Sep, Oct–Dec and Jan–Mar, which are the same
  // blocks of three as calendar quarters.
  const start = shiftBusinessMonth(month, -((Number(month.slice(5)) - 1) % 3));
  const end = shiftBusinessMonth(start, 2);
  return {
    span,
    month: start,
    from: businessMonthBounds(start).first,
    to: businessMonthBounds(end).last,
    label: `${formatBusinessMonth(start)} – ${formatBusinessMonth(end)}`,
  };
}

export function shiftGstPeriod(period: GstPeriod, by: number): GstPeriod {
  return gstPeriod(
    period.span,
    shiftBusinessMonth(period.month, by * (period.span === "month" ? 1 : 3)),
  );
}

/**
 * Reads `?span=&month=`. Anything missing or malformed falls back to the last
 * finished period, because a return is filed for a period that has ended.
 */
export function readGstPeriod(span: unknown, month: unknown): GstPeriod {
  const chosen: GstSpan = span === "quarter" ? "quarter" : "month";
  const thisMonth = businessMonth();
  if (isBusinessMonth(month) && month <= thisMonth) return gstPeriod(chosen, month);
  return shiftGstPeriod(gstPeriod(chosen, thisMonth), -1);
}

export function gstPeriodQuery(period: GstPeriod): string {
  return `span=${period.span}&month=${period.month}`;
}

// --- Report -----------------------------------------------------------------

export type GstRateRow = {
  /** `0.05` for 5%. */
  rate: number;
  billCount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  tax: number;
};

export type GstDayRow = {
  date: string;
  billCount: number;
  taxable: number;
  tax: number;
  discounts: number;
  received: number;
};

export type GstReport = {
  period: GstPeriod;
  /** Live bills only, oldest first. Cancelled bills are in no total. */
  bills: Order[];
  cancelled: Order[];
  rates: GstRateRow[];
  days: GstDayRow[];
  taxable: number;
  cgst: number;
  sgst: number;
  tax: number;
  /** Everything sold, at menu price. */
  menuValue: number;
  /** GST added on top of the menu price, on older bills only. */
  added: number;
  /** Coupons and manual discounts. */
  discounts: number;
  /** menuValue + added − discounts, and also taxable + tax. */
  received: number;
  /**
   * Older bills that printed more GST than is counted here, because a discount
   * came off after GST had been worked out on the full price.
   */
  overprinted: { count: number; amount: number };
  /** Receipts numbered but no longer on file, as `date #0007`. */
  missing: { date: string; reference: string }[];
};

/** What came off the bill. Derived, so it always ties to the total. */
function discountOn(order: Order): number {
  return order.subtotal + order.taxAdded - order.total;
}

/**
 * Gaps in each day's receipt numbers.
 *
 * Cancelling keeps a receipt; only deleting one leaves a hole. Receipts deleted
 * from the end of a day leave no hole, so an empty list is not proof that
 * nothing was deleted.
 */
function findMissing(orders: Order[]): GstReport["missing"] {
  const byDate = new Map<string, Set<number>>();
  for (const order of orders) {
    const sequence = Number(order.reference);
    if (!Number.isInteger(sequence) || sequence < 1) continue;
    const seen = byDate.get(order.businessDate) ?? new Set<number>();
    byDate.set(order.businessDate, seen.add(sequence));
  }

  const missing: GstReport["missing"] = [];
  for (const [date, seen] of [...byDate].sort(([a], [b]) => a.localeCompare(b))) {
    const last = Math.max(...seen);
    for (let sequence = 1; sequence < last; sequence++) {
      if (!seen.has(sequence)) {
        missing.push({ date, reference: String(sequence).padStart(4, "0") });
      }
    }
  }
  return missing;
}

export function buildGstReport(period: GstPeriod, orders: Order[]): GstReport {
  const sorted = [...orders].sort(
    (a, b) =>
      a.businessDate.localeCompare(b.businessDate) ||
      Number(a.reference) - Number(b.reference) ||
      a.placedAtMs - b.placedAtMs,
  );
  const bills = sorted.filter((order) => order.voided === null);

  const rates = new Map<number, GstRateRow>();
  const days = new Map<string, GstDayRow>();
  const overprinted = { count: 0, amount: 0 };
  let menuValue = 0;
  let added = 0;
  let discounts = 0;
  let received = 0;

  for (const order of bills) {
    const taxable = order.total - order.tax;
    const discount = discountOn(order);

    const day = days.get(order.businessDate) ?? {
      date: order.businessDate,
      billCount: 0,
      taxable: 0,
      tax: 0,
      discounts: 0,
      received: 0,
    };
    day.billCount += 1;
    day.taxable += taxable;
    day.tax += order.tax;
    day.discounts += discount;
    day.received += order.total;
    days.set(order.businessDate, day);

    const row = rates.get(order.taxRate) ?? {
      rate: order.taxRate,
      billCount: 0,
      taxable: 0,
      cgst: 0,
      sgst: 0,
      tax: 0,
    };
    row.billCount += 1;
    row.taxable += taxable;
    row.tax += order.tax;
    rates.set(order.taxRate, row);

    // A single paisa either way is rounding, not a different amount of GST.
    if (order.taxAdded > order.tax + 1) {
      overprinted.count += 1;
      overprinted.amount += order.taxAdded - order.tax;
    }

    menuValue += order.subtotal;
    added += order.taxAdded;
    discounts += discount;
    received += order.total;
  }

  // Halved once per rate, not once per bill: halving an odd number of paise on
  // every bill would drift the two sides apart by a rupee or so over a month.
  const rateRows = [...rates.values()]
    .sort((a, b) => a.rate - b.rate)
    .map((row) => {
      const cgst = Math.floor(row.tax / 2);
      return { ...row, cgst, sgst: row.tax - cgst };
    });
  const sum = (key: "taxable" | "cgst" | "sgst" | "tax") =>
    rateRows.reduce((total, row) => total + row[key], 0);

  return {
    period,
    bills,
    cancelled: sorted.filter((order) => order.voided !== null),
    rates: rateRows,
    days: [...days.values()],
    taxable: sum("taxable"),
    cgst: sum("cgst"),
    sgst: sum("sgst"),
    tax: sum("tax"),
    menuValue,
    added,
    discounts,
    received,
    overprinted,
    missing: findMissing(sorted),
  };
}

/** `0.05` → `"5%"`, without showing `7.000000000000001%`. */
export function formatRate(rate: number): string {
  return `${Number((rate * 100).toFixed(2))}%`;
}

// --- Downloads --------------------------------------------------------------

export const GST_FILES = ["summary", "bills"] as const;
export type GstFile = (typeof GST_FILES)[number];

export function isGstFile(value: unknown): value is GstFile {
  return GST_FILES.includes(value as GstFile);
}

export function gstFileName(period: GstPeriod, file: GstFile): string {
  const name = period.span === "month" ? period.month : `${period.month}-to-${period.to.slice(0, 7)}`;
  return `delights-gst-${file}-${name}.csv`;
}

type Cell = string | number;

function toCsv(rows: Cell[][]): string {
  const body = rows
    .map((row) =>
      row
        .map((cell) => {
          if (typeof cell === "number") return String(cell);
          // A spreadsheet runs any text starting with one of these as a
          // formula. Void reasons and item names are typed by hand, so a
          // leading quote makes sure they stay text. Plain amounts are exempt.
          const risky = /^[=+\-@\t\r]/.test(cell) && !/^-?\d+(\.\d+)?$/.test(cell);
          const text = risky ? `'${cell}` : cell;
          return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(","),
    )
    .join("\r\n");
  // Without the byte-order mark Excel misreads anything outside plain English.
  return `\uFEFF${body}\r\n`;
}

const rupees = toRupeeInput;

function summaryCsv(report: GstReport): string {
  const { period } = report;
  return toCsv([
    ["Delights - GST sales summary"],
    ["Period", period.label],
    ["From", period.from],
    ["To", period.to],
    ["Amounts in rupees. Prices include GST. Cancelled bills are not counted."],
    [],
    ["Sales by GST rate (GSTR-1 Table 7; GSTR-3B 3.1(a))"],
    ["GST rate", "Bills", "Taxable value", "CGST", "SGST", "Total GST"],
    ...report.rates.map((row) => [
      formatRate(row.rate),
      row.billCount,
      rupees(row.taxable),
      rupees(row.cgst),
      rupees(row.sgst),
      rupees(row.tax),
    ]),
    [
      "Total",
      report.bills.length,
      rupees(report.taxable),
      rupees(report.cgst),
      rupees(report.sgst),
      rupees(report.tax),
    ],
    [],
    ["Check against money received"],
    ["Items sold at menu price", rupees(report.menuValue)],
    ...(report.added > 0 ? [["GST added on top (older bills)", rupees(report.added)]] : []),
    ["Discounts", rupees(-report.discounts)],
    ["Received from customers", rupees(report.received)],
    ["of which taxable value", rupees(report.taxable)],
    ["of which GST", rupees(report.tax)],
    [],
    ["Bills issued (GSTR-1 Table 13)"],
    ["Total on file", report.bills.length + report.cancelled.length],
    ["Cancelled", report.cancelled.length],
    ["Net issued", report.bills.length],
    ["Deleted (gaps in bill numbers)", report.missing.length],
    [],
    ["Day by day"],
    ["Date", "Bills", "Received", "Taxable value", "GST", "Discounts"],
    ...report.days.map((day) => [
      day.date,
      day.billCount,
      rupees(day.received),
      rupees(day.taxable),
      rupees(day.tax),
      rupees(day.discounts),
    ]),
  ]);
}

/** One row per bill. Customer numbers are left out: a return never needs them. */
function billsCsv(report: GstReport): string {
  const all = [...report.bills, ...report.cancelled].sort(
    (a, b) =>
      a.businessDate.localeCompare(b.businessDate) ||
      Number(a.reference) - Number(b.reference),
  );
  // Only older bills have any, so the column goes once it would be all zeros.
  const showAdded = all.some((order) => order.taxAdded > 0);
  const missing = new Map<string, string[]>();
  for (const { date, reference } of report.missing) {
    missing.set(date, [...(missing.get(date) ?? []), `#${reference}`]);
  }

  return toCsv([
    [
      "Date", "Time", "Bill no", "Status", "Items", "Menu price",
      ...(showAdded ? ["GST added on top"] : []),
      "Discount", "Received", "GST rate", "Taxable value", "GST", "Payment", "Cancel reason",
    ],
    ...all.map((order): Cell[] => [
      order.businessDate,
      formatIstTime(order.placedAtMs),
      // `#` stops a spreadsheet trimming 0007 down to 7.
      `#${order.reference}`,
      order.voided ? "Cancelled" : "Sale",
      order.lines.map((line) => `${line.name} x${line.quantity}`).join("; "),
      rupees(order.subtotal),
      ...(showAdded ? [rupees(order.taxAdded)] : []),
      rupees(discountOn(order)),
      rupees(order.total),
      formatRate(order.taxRate),
      rupees(order.total - order.tax),
      rupees(order.tax),
      order.method,
      order.voided?.reason ?? "",
    ]),
    ...(missing.size === 0
      ? []
      : [
          [],
          ["Deleted bills (gaps in the numbers)"],
          ...[...missing].map(([date, references]) => [date, "", references.join(" ")]),
        ]),
  ]);
}

export function gstCsv(report: GstReport, file: GstFile): string {
  return file === "summary" ? summaryCsv(report) : billsCsv(report);
}

/** The period's last day has passed, so no more sales can land in it. */
export function isGstPeriodOver(period: GstPeriod, today: string): boolean {
  return today >= shiftBusinessDate(period.to, 1);
}

export function formatGstDates(period: GstPeriod): string {
  return `${formatBusinessDate(period.from)} to ${formatBusinessDate(period.to)}`;
}
