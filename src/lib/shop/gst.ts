/**
 * The sales side of a GST return, built from the bills as they were rung up.
 *
 * Pure on purpose: the page and both downloads are handed the same object, so
 * the figure on screen is the figure in the file.
 *
 * Tax is reported exactly as it was charged on each bill, never worked out
 * again from a total. That matters for discounts, which this till takes off
 * *after* tax: the customer's bill shows GST on the full price, so the full
 * price is the taxable value here and discounts are listed on their own.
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
  untaxed: number;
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
  /** Sales where the cashier turned GST off. */
  untaxed: number;
  untaxedCount: number;
  /** Coupons and manual discounts, taken off after tax. */
  discounts: number;
  discountedCount: number;
  /** taxable + untaxed + tax − discounts. */
  received: number;
  /** Receipts numbered but no longer on file, as `date #0007`. */
  missing: { date: string; reference: string }[];
};

/** Whether GST was charged on this bill. */
function isTaxed(order: Order): boolean {
  return order.tax > 0;
}

/** What came off the bill after tax. Derived, so it always ties to the total. */
function discountOn(order: Order): number {
  return order.subtotal + order.tax - order.total;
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
  let untaxed = 0;
  let untaxedCount = 0;
  let discounts = 0;
  let discountedCount = 0;
  let received = 0;

  for (const order of bills) {
    const taxed = isTaxed(order);
    const discount = discountOn(order);

    const day = days.get(order.businessDate) ?? {
      date: order.businessDate,
      billCount: 0,
      taxable: 0,
      untaxed: 0,
      tax: 0,
      discounts: 0,
      received: 0,
    };
    day.billCount += 1;
    day[taxed ? "taxable" : "untaxed"] += order.subtotal;
    day.tax += order.tax;
    day.discounts += discount;
    day.received += order.total;
    days.set(order.businessDate, day);

    if (taxed) {
      const row = rates.get(order.taxRate) ?? {
        rate: order.taxRate,
        billCount: 0,
        taxable: 0,
        cgst: 0,
        sgst: 0,
        tax: 0,
      };
      row.billCount += 1;
      row.taxable += order.subtotal;
      row.tax += order.tax;
      rates.set(order.taxRate, row);
    } else {
      untaxed += order.subtotal;
      untaxedCount += 1;
    }

    discounts += discount;
    if (discount > 0) discountedCount += 1;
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
    untaxed,
    untaxedCount,
    discounts,
    discountedCount,
    received,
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
    ["Amounts in rupees. Cancelled bills are not counted."],
    [],
    ["Sales with GST charged (GSTR-1 Table 7; GSTR-3B 3.1(a))"],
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
      report.bills.length - report.untaxedCount,
      rupees(report.taxable),
      rupees(report.cgst),
      rupees(report.sgst),
      rupees(report.tax),
    ],
    [],
    ["Check against money received"],
    ["Sales with GST charged", rupees(report.taxable)],
    ["Sales with no GST charged", rupees(report.untaxed)],
    ["GST charged", rupees(report.tax)],
    ["Discounts given after GST", rupees(-report.discounts)],
    ["Received from customers", rupees(report.received)],
    [],
    ["Bills issued (GSTR-1 Table 13)"],
    ["Total on file", report.bills.length + report.cancelled.length],
    ["Cancelled", report.cancelled.length],
    ["Net issued", report.bills.length],
    ["Deleted (gaps in bill numbers)", report.missing.length],
    [],
    ["Day by day"],
    ["Date", "Bills", "Taxable value", "No GST charged", "GST", "Discounts", "Received"],
    ...report.days.map((day) => [
      day.date,
      day.billCount,
      rupees(day.taxable),
      rupees(day.untaxed),
      rupees(day.tax),
      rupees(day.discounts),
      rupees(day.received),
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
  const missing = new Map<string, string[]>();
  for (const { date, reference } of report.missing) {
    missing.set(date, [...(missing.get(date) ?? []), `#${reference}`]);
  }

  return toCsv([
    [
      "Date", "Time", "Bill no", "Status", "Items", "GST rate", "Taxable value",
      "No GST charged", "GST", "Discount after GST", "Received", "Payment", "Cancel reason",
    ],
    ...all.map((order): Cell[] => {
      const taxed = isTaxed(order);
      return [
        order.businessDate,
        formatIstTime(order.placedAtMs),
        // `#` stops a spreadsheet trimming 0007 down to 7.
        `#${order.reference}`,
        order.voided ? "Cancelled" : "Sale",
        order.lines.map((line) => `${line.name} x${line.quantity}`).join("; "),
        taxed ? formatRate(order.taxRate) : "None",
        rupees(taxed ? order.subtotal : 0),
        rupees(taxed ? 0 : order.subtotal),
        rupees(order.tax),
        rupees(discountOn(order)),
        rupees(order.total),
        order.method,
        order.voided?.reason ?? "",
      ];
    }),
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
