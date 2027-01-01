import Link from "next/link";

import { requireSection } from "@/lib/auth/session";
import {
  businessDate,
  formatBusinessDate,
  isBusinessDate,
  shiftBusinessDate,
} from "@/lib/shop/dates";
import { formatMoney } from "@/lib/shop/money";
import { getDailyReport, getSalesSeries } from "@/lib/shop/reports";
import { PAYMENT_METHODS, type DailyReport, type Order } from "@/lib/shop/types";

import OrderList from "./order-list";
import SalesChart from "./sales-chart";

import PosShell from "../shell";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await requireSection("/pos/reports");

  const { date: requested } = await searchParams;
  // An unparseable ?date= falls back to today rather than erroring — this screen
  // is read-only, and a bad link should still show something useful.
  const date = isBusinessDate(requested) ? requested : businessDate();
  const today = businessDate();

  const [{ report, orders }, salesSeries] = await Promise.all([
    getDailyReport(date),
    // "7 days" is the chart's opening range — fetched here so it renders with
    // the page rather than popping in after a client round trip. Every other
    // range is a click away, handled by the chart itself.
    getSalesSeries("7d"),
  ]);

  return (
    <PosShell user={user} current="/pos/reports" subtitle="Reports">
      <div className="flex flex-col gap-6 px-4 pb-8 sm:px-6">
        <DateNav date={date} today={today} />
        <Totals report={report} />

        <SalesChart initial={salesSeries} />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <TopItems report={report} />
          <Orders orders={orders} />
        </div>
      </div>
    </PosShell>
  );
}

function DateNav({ date, today }: { date: string; today: string }) {
  const previous = shiftBusinessDate(date, -1);
  const next = shiftBusinessDate(date, 1);

  const link =
    "rounded-full border-2 border-white/10 px-3.5 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-white/25 hover:text-foreground";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="font-display text-2xl font-extrabold tracking-tight lowercase">
        {formatBusinessDate(date)}
        {date === today && (
          <span className="ml-2 text-xs font-normal text-accent">Today</span>
        )}
      </h1>
      <div className="flex gap-2">
        <Link href={`/pos/reports?date=${previous}`} className={link}>
          ← {formatBusinessDate(previous)}
        </Link>
        {/* Tomorrow has no sales yet, so forward navigation stops at today. */}
        {date < today && (
          <Link href={`/pos/reports?date=${next}`} className={link}>
            {formatBusinessDate(next)} →
          </Link>
        )}
        {date !== today && (
          <Link href="/pos/reports" className={link}>
            Today
          </Link>
        )}
      </div>
      <Link
        href="/pos/reports/gst"
        className="rounded-full border-2 border-accent px-3.5 py-1.5 text-xs font-semibold text-accent transition-opacity hover:opacity-80 sm:ml-auto"
      >
        GST report
      </Link>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border-2 border-white/10 bg-white/[0.03] px-4 py-3.5">
      <p className="text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">
        {label}
      </p>
      <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">{value}</p>
    </div>
  );
}

function Totals({ report }: { report: DailyReport }) {
  return (
    <section aria-label="Day totals" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Orders" value={String(report.orderCount)} />
        <Tile label="Sales before GST" value={formatMoney(report.netSales)} />
        <Tile label="GST included" value={formatMoney(report.grossTax)} />
        <Tile label="Gross taken" value={formatMoney(report.grossTotal)} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {PAYMENT_METHODS.map((method) => (
          <Tile
            key={method}
            label={`${method} · ${report.byMethod[method].count}`}
            value={formatMoney(report.byMethod[method].total)}
          />
        ))}
        <Tile
          label={`Voided · ${report.voidedCount}`}
          value={formatMoney(report.voidedTotal)}
        />
      </div>
    </section>
  );
}

function Panel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="min-w-0 rounded-3xl border-2 border-white/10 bg-white/[0.03]"
    >
      <h2 className="border-b-2 border-white/10 px-5 py-3.5 font-display text-lg font-extrabold tracking-tight lowercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

function TopItems({ report }: { report: DailyReport }) {
  return (
    <Panel title="Items sold">
      {report.topItems.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted">
          Nothing sold on this day.
        </p>
      ) : (
        <ul className="divide-y divide-white/[0.06] px-5">
          {report.topItems.map((item) => (
            <li
              key={item.itemId}
              className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
            >
              <span className="min-w-0 truncate">{item.name}</span>
              <span className="shrink-0 text-muted tabular-nums">
                × {item.quantity}
              </span>
              <span className="w-20 shrink-0 text-right tabular-nums">
                {formatMoney(item.total)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Orders({ orders }: { orders: Order[] }) {
  return (
    <Panel title="Orders">
      <OrderList orders={orders} />
    </Panel>
  );
}
