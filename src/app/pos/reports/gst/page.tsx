import Link from "next/link";

import { requireSection } from "@/lib/auth/session";
import { businessDate, formatDayMonth } from "@/lib/shop/dates";
import {
  buildGstReport,
  formatGstDates,
  formatRate,
  gstPeriod,
  gstPeriodQuery,
  isGstPeriodOver,
  readGstPeriod,
  shiftGstPeriod,
  type GstFile,
  type GstPeriod,
  type GstReport,
} from "@/lib/shop/gst";
import { formatMoney } from "@/lib/shop/money";
import { getOrdersBetween } from "@/lib/shop/orders";

import PosShell from "../../shell";

const PILL =
  "rounded-full border-2 border-white/10 px-3.5 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-white/25 hover:text-foreground";

export default async function GstPage({
  searchParams,
}: {
  searchParams: Promise<{ span?: string; month?: string }>;
}) {
  const user = await requireSection("/pos/reports");

  const { span, month } = await searchParams;
  const period = readGstPeriod(span, month);
  const today = businessDate();
  const report = buildGstReport(period, await getOrdersBetween(period.from, period.to));

  return (
    <PosShell user={user} current="/pos/reports" subtitle="GST report">
      <div className="flex flex-col gap-6 px-4 pb-8 sm:px-6">
        <PeriodNav period={period} today={today} />
        <Notes report={report} today={today} />
        <Totals report={report} />
        <Downloads report={report} />

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Rates report={report} />
          <Check report={report} />
          <Documents report={report} />
          <Days report={report} />
        </div>
      </div>
    </PosShell>
  );
}

function PeriodNav({ period, today }: { period: GstPeriod; today: string }) {
  const previous = shiftGstPeriod(period, -1);
  const next = shiftGstPeriod(period, 1);
  const href = (target: GstPeriod) => `/pos/reports/gst?${gstPeriodQuery(target)}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/pos/reports" className={PILL}>
          ← Reports
        </Link>
        {(["month", "quarter"] as const).map((span) => (
          <Link
            key={span}
            href={href(gstPeriod(span, period.month))}
            aria-current={span === period.span ? "true" : undefined}
            className={
              span === period.span
                ? "rounded-full border-2 border-accent px-3.5 py-1.5 text-xs font-semibold text-accent"
                : PILL
            }
          >
            {span === "month" ? "Monthly" : "Quarterly"}
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-2xl font-extrabold tracking-tight lowercase">
          GST · {period.label}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Link href={href(previous)} className={PILL}>
            ← {previous.label}
          </Link>
          {next.from <= today && (
            <Link href={href(next)} className={PILL}>
              {next.label} →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

/** Only what needs a decision before filing. Nothing to say, nothing drawn. */
function Notes({ report, today }: { report: GstReport; today: string }) {
  const notes: string[] = [];

  if (!isGstPeriodOver(report.period, today)) {
    notes.push("This period isn't over yet, so these figures will still change.");
  }
  if (report.untaxedCount > 0) {
    notes.push(
      `GST was turned off on ${count(report.untaxedCount, "bill")} worth ${formatMoney(report.untaxed)}. Ask your accountant whether GST is still due.`,
    );
  }
  if (report.discountedCount > 0) {
    notes.push(
      `${count(report.discountedCount, "bill")} had a discount taken off after GST, ${formatMoney(report.discounts)} in all. GST is shown as charged, on the price before the discount.`,
    );
  }
  if (report.missing.length > 0) {
    const shown = report.missing
      .slice(0, 5)
      .map(({ date, reference }) => `#${reference} on ${formatDayMonth(date)}`)
      .join(", ");
    const more = report.missing.length - 5;
    notes.push(
      `${count(report.missing.length, "deleted bill")} left a gap in the numbers: ${shown}${more > 0 ? ` and ${more} more` : ""}.`,
    );
  }
  if (notes.length === 0) return null;

  return (
    <section
      aria-label="Check before filing"
      className="rounded-2xl border-2 border-amber-400/30 bg-amber-400/[0.06] px-5 py-4"
    >
      <h2 className="text-sm font-bold">Check before filing</h2>
      <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-4 text-sm text-muted">
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </section>
  );
}

function count(amount: number, noun: string): string {
  return `${amount} ${noun}${amount === 1 ? "" : "s"}`;
}

function Totals({ report }: { report: GstReport }) {
  return (
    <section aria-label="GST totals" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[
        ["Taxable value", report.taxable],
        ["CGST", report.cgst],
        ["SGST", report.sgst],
        ["Total GST", report.tax],
      ].map(([label, value]) => (
        <div
          key={label}
          className="min-w-0 rounded-2xl border-2 border-white/10 bg-white/[0.03] px-4 py-3.5"
        >
          <p className="text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">
            {label}
          </p>
          <p className="mt-1 font-display text-xl font-extrabold tabular-nums sm:text-3xl">
            {formatMoney(Number(value))}
          </p>
        </div>
      ))}
    </section>
  );
}

function Downloads({ report }: { report: GstReport }) {
  if (report.bills.length + report.cancelled.length === 0) return null;

  const files: { file: GstFile; label: string; className: string }[] = [
    {
      file: "summary",
      label: "Download summary",
      className: "bg-accent text-background hover:opacity-90",
    },
    {
      file: "bills",
      label: "Download all bills",
      className: "border-2 border-white/15 hover:border-white/30",
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-3">
      {/* Plain anchors: these are files, and <Link> would prefetch them. */}
      {files.map(({ file, label, className }) => (
        <a
          key={file}
          href={`/pos/reports/gst/download?file=${file}&${gstPeriodQuery(report.period)}`}
          download
          className={`rounded-full px-5 py-2.5 text-sm font-bold transition ${className}`}
        >
          {label}
        </a>
      ))}
      <p className="text-xs text-muted">CSV files, open in Excel or Google Sheets</p>
    </div>
  );
}

function Panel({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="min-w-0 rounded-3xl border-2 border-white/10 bg-white/[0.03]"
    >
      <div className="border-b-2 border-white/10 px-5 py-3.5">
        <h2 className="font-display text-lg font-extrabold tracking-tight lowercase">{title}</h2>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-10 text-center text-sm text-muted">{children}</p>;
}

const TH = "py-2.5 pl-3 text-right font-semibold first:pl-0 first:text-left";
const TD = "py-2.5 pl-3 text-right tabular-nums first:pl-0 first:text-left";

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto px-5">
      <table className="w-full text-sm whitespace-nowrap">
        <thead className="text-xs text-muted">
          <tr>
            {head.map((label) => (
              <th key={label} scope="col" className={TH}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, index) => (
                <td key={head[index]} className={TD}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Rates({ report }: { report: GstReport }) {
  return (
    <Panel title="Sales by GST rate" hint="GSTR-1 Table 7 · GSTR-3B 3.1(a)">
      {report.rates.length === 0 ? (
        <Empty>No sales with GST in this period.</Empty>
      ) : (
        <Table
          head={["Rate", "Bills", "Taxable", "CGST", "SGST"]}
          rows={report.rates.map((row) => [
            formatRate(row.rate),
            row.billCount,
            formatMoney(row.taxable),
            formatMoney(row.cgst),
            formatMoney(row.sgst),
          ])}
        />
      )}
    </Panel>
  );
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-white/[0.06] px-5">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
          <dt>{label}</dt>
          <dd className="shrink-0 tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Check({ report }: { report: GstReport }) {
  return (
    <Panel title="Money received" hint="How the GST figures tie to your takings">
      <Rows
        rows={[
          ["Sales with GST", formatMoney(report.taxable)],
          ["Sales with no GST charged", formatMoney(report.untaxed)],
          ["GST charged", formatMoney(report.tax)],
          ["Discounts", formatMoney(-report.discounts)],
          ["Received", formatMoney(report.received)],
        ]}
      />
    </Panel>
  );
}

function Documents({ report }: { report: GstReport }) {
  return (
    <Panel title="Bills issued" hint="GSTR-1 Table 13">
      <Rows
        rows={[
          ["Total on file", String(report.bills.length + report.cancelled.length)],
          ["Cancelled", String(report.cancelled.length)],
          ["Net issued", String(report.bills.length)],
        ]}
      />
    </Panel>
  );
}

function Days({ report }: { report: GstReport }) {
  return (
    <Panel title="Day by day" hint={formatGstDates(report.period)}>
      {report.days.length === 0 ? (
        <Empty>Nothing sold in this period.</Empty>
      ) : (
        <Table
          head={["Date", "Bills", "Taxable", "GST", "Received"]}
          rows={report.days.map((day) => [
            formatDayMonth(day.date),
            day.billCount,
            formatMoney(day.taxable),
            formatMoney(day.tax),
            formatMoney(day.received),
          ])}
        />
      )}
    </Panel>
  );
}
