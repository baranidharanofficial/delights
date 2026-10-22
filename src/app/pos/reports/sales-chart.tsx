"use client";

import { useRef, useState, useTransition } from "react";

import { businessDate, formatBusinessDate, shiftBusinessDate } from "@/lib/shop/dates";
import { formatMoney } from "@/lib/shop/money";
import { SALES_RANGES, type SalesRange, type SalesSeries } from "@/lib/shop/sales-range";

import { loadSalesSeries } from "./actions";

/**
 * Plot geometry, in SVG user units. Fixed rather than measured, because the
 * `viewBox` is what actually scales the chart — these numbers only have to be
 * internally consistent, not match any real pixel size.
 */
const WIDTH = 760;
const HEIGHT = 220;
const PAD_LEFT = 64;
const PAD_RIGHT = 12;
const PAD_TOP = 22;
const PAD_BOTTOM = 28;
const VIEW_WIDTH = WIDTH + PAD_LEFT + PAD_RIGHT;
const VIEW_HEIGHT = HEIGHT + PAD_TOP + PAD_BOTTOM;
/** Surface gap between neighbouring bars, so they read as separate buckets. */
const BAR_GAP = 2;
/** Rounded data-end on each bar; the baseline end stays square. */
const BAR_RADIUS = 4;

/** A "nice" axis step — 1, 2 or 5 × a power of ten — for roughly `targetTicks` gridlines. */
function niceStep(maxValue: number, targetTicks: number): number {
  if (maxValue <= 0) return 1;
  const rough = maxValue / targetTicks;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

/** Whole rupees, comma-grouped, no paise — an axis tick doesn't need a receipt's precision. */
function formatWholeRupees(rupees: number): string {
  return formatMoney(Math.round(rupees) * 100).replace(/\.00$/, "");
}

/** Stat-sized money: paise dropped when there are none, like a price board. */
function money(paise: number): string {
  return formatMoney(paise).replace(/\.00$/, "");
}

/** A bar with only its top corners rounded, so it sits flat on the baseline. */
function barPath(x: number, y: number, width: number, height: number): string {
  const r = Math.min(BAR_RADIUS, width / 2, height);
  const bottom = y + height;
  return [
    `M${x},${bottom}`,
    `L${x},${y + r}`,
    `Q${x},${y} ${x + r},${y}`,
    `L${x + width - r},${y}`,
    `Q${x + width},${y} ${x + width},${y + r}`,
    `L${x + width},${bottom}`,
    "Z",
  ].join(" ");
}

/** Percentage change, or `null` when there is nothing to compare against. */
function change(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

/**
 * "▲ 12% vs previous". The arrow and the sign carry the direction as well as
 * the colour, so it never rests on red and green alone.
 */
function Delta({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="text-[0.7rem] text-muted/60">no earlier sales to compare</span>;
  }
  const rounded = Math.round(value);
  const up = rounded > 0;
  const flat = rounded === 0;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.7rem] font-bold ${
        flat
          ? "bg-white/[0.06] text-muted"
          : up
            ? "bg-emerald-400/15 text-emerald-300"
            : "bg-red-400/15 text-red-300"
      }`}
    >
      <span aria-hidden>{flat ? "■" : up ? "▲" : "▼"}</span>
      {flat ? "same as" : `${up ? "+" : ""}${rounded}% vs`} previous
    </span>
  );
}

function Stat({
  label,
  value,
  hint,
  large = false,
}: {
  label: string;
  value: string;
  hint?: React.ReactNode;
  large?: boolean;
}) {
  return (
    <div className={`min-w-0 ${large ? "col-span-2 lg:col-span-1" : ""}`}>
      <p className="text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">{label}</p>
      <p
        className={`mt-1 truncate font-display font-extrabold tabular-nums ${
          large ? "text-4xl text-accent" : "text-2xl"
        }`}
      >
        {value}
      </p>
      {hint && <div className="mt-1">{hint}</div>}
    </div>
  );
}

function spanLabel(series: SalesSeries): string {
  const span =
    series.from === series.to
      ? formatBusinessDate(series.from)
      : `${formatBusinessDate(series.from)} – ${formatBusinessDate(series.to)}`;
  return `${span} · by ${series.granularity}`;
}

export default function SalesChart({ initial }: { initial: SalesSeries }) {
  const [series, setSeries] = useState(initial);
  const [range, setRange] = useState<SalesRange>(initial.range);
  const [customFrom, setCustomFrom] = useState(initial.from);
  const [customTo, setCustomTo] = useState(initial.to);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [isPending, startTransition] = useTransition();
  const svgRef = useRef<SVGSVGElement>(null);

  const today = businessDate();
  const points = series.points;
  const bucket = series.granularity === "day" ? "day" : "month";

  const maxRupees = Math.max(0, ...points.map((point) => point.total / 100));
  const step = niceStep(maxRupees || 1, 4);
  const axisMax = Math.max(step, Math.ceil((maxRupees || 1) / step) * step);
  const ticks: number[] = [];
  for (let value = 0; value <= axisMax + 1e-6; value += step) ticks.push(value);

  const band = points.length > 0 ? WIDTH / points.length : WIDTH;
  const barWidth = Math.max(1, band - BAR_GAP);

  function xAt(index: number): number {
    return PAD_LEFT + index * band + (band - barWidth) / 2;
  }

  function yAt(totalPaise: number): number {
    const ratio = axisMax === 0 ? 0 : totalPaise / 100 / axisMax;
    return PAD_TOP + HEIGHT - ratio * HEIGHT;
  }

  const bestIndex = points.reduce(
    (best, point, index) => (point.total > (points[best]?.total ?? -1) ? index : best),
    0,
  );
  const best = points[bestIndex];
  const average = points.length > 0 ? series.totalSales / points.length : 0;
  const averageOrder = series.totalOrders > 0 ? series.totalSales / series.totalOrders : 0;

  // First, last, and a few evenly spaced in between — never one label per bar.
  const labelCount = Math.min(points.length, 7);
  const labelIndices = new Set(
    Array.from({ length: labelCount }, (_, k) =>
      Math.round((k / Math.max(1, labelCount - 1)) * (points.length - 1)),
    ),
  );

  function load(next: SalesRange, custom?: { from: string; to: string }) {
    setError(null);
    setActiveIndex(null);
    startTransition(async () => {
      const result = await loadSalesSeries(next, custom);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setSeries(result);
      setCustomFrom(result.from);
      setCustomTo(result.to);
    });
  }

  function selectRange(next: SalesRange) {
    if (isPending) return;
    setRange(next);
    // Picking "Custom" only opens the date fields; nothing loads until the
    // dates are applied.
    if (next !== "custom" && next !== series.range) load(next);
  }

  function applyCustom(event: React.FormEvent) {
    event.preventDefault();
    load("custom", { from: customFrom, to: customTo });
  }

  function handleKeyDown(event: React.KeyboardEvent<SVGSVGElement>) {
    if (points.length === 0) return;

    if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIndex((current) => Math.min(points.length - 1, (current ?? -1) + 1));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((current) => Math.max(0, (current ?? points.length) - 1));
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  }

  const active = activeIndex !== null ? points[activeIndex] : null;
  const chip = (selected: boolean) =>
    `rounded-full border-2 px-3 py-1 text-xs font-bold transition-colors ${
      selected
        ? "border-accent bg-accent text-background"
        : "border-white/10 text-muted hover:border-white/25 hover:text-foreground"
    }`;

  return (
    <section
      aria-label="Sales over time"
      className="min-w-0 rounded-3xl border-2 border-white/10 bg-white/[0.03]"
    >
      <div className="flex flex-col gap-3 border-b-2 border-white/10 px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold tracking-tight lowercase">
            <span aria-hidden className="mr-1.5">📈</span>Sales over time
          </h2>
          <p className="text-xs text-muted">{spanLabel(series)}</p>
        </div>

        {/* Presets first, the hand-picked span last — "last 7 days" is the
            one people reach for, so it should never cost a calendar. */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Date range">
          {SALES_RANGES.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={range === option.id}
              onClick={() => selectRange(option.id)}
              className={chip(range === option.id)}
            >
              {option.label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={range === "custom"}
            onClick={() => selectRange("custom")}
            className={chip(range === "custom")}
          >
            📅 Custom
          </button>
        </div>

        {range === "custom" && (
          <form onSubmit={applyCustom} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">
              From
              <input
                type="date"
                value={customFrom}
                max={customTo || today}
                onChange={(event) => setCustomFrom(event.target.value)}
                required
                className="rounded-xl border-2 border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm font-semibold tracking-normal text-foreground normal-case focus:border-accent/60 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">
              To
              <input
                type="date"
                value={customTo}
                min={customFrom}
                max={today}
                onChange={(event) => setCustomTo(event.target.value)}
                required
                className="rounded-xl border-2 border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm font-semibold tracking-normal text-foreground normal-case focus:border-accent/60 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-xl border-2 border-accent bg-accent px-4 py-1.5 text-sm font-bold text-background transition-all hover:brightness-110 active:scale-95 disabled:opacity-50"
            >
              {isPending ? "Loading…" : "Apply"}
            </button>
            <div className="flex gap-1.5">
              {[
                { label: "This month", from: `${today.slice(0, 8)}01`, to: today },
                { label: "Yesterday", from: shiftBusinessDate(today, -1), to: shiftBusinessDate(today, -1) },
              ].map((quick) => (
                <button
                  key={quick.label}
                  type="button"
                  onClick={() => {
                    setCustomFrom(quick.from);
                    setCustomTo(quick.to);
                    load("custom", { from: quick.from, to: quick.to });
                  }}
                  className="rounded-xl border-2 border-dashed border-white/15 px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-accent/60 hover:text-foreground"
                >
                  {quick.label}
                </button>
              ))}
            </div>
          </form>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl border-2 border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300"
          >
            {error}
          </p>
        )}
      </div>

      <div
        className="transition-opacity duration-150"
        style={{ opacity: isPending ? 0.5 : 1 }}
      >
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 px-5 pt-5 lg:grid-cols-4">
          <Stat
            large
            label="Total sales"
            value={money(series.totalSales)}
            hint={
              series.previous && (
                <Delta value={change(series.totalSales, series.previous.totalSales)} />
              )
            }
          />
          <Stat
            label="Orders"
            value={String(series.totalOrders)}
            hint={
              series.previous && (
                <Delta value={change(series.totalOrders, series.previous.totalOrders)} />
              )
            }
          />
          <Stat
            label="Avg order"
            value={series.totalOrders > 0 ? money(Math.round(averageOrder)) : "—"}
            hint={<span className="text-[0.7rem] text-muted/70">per sale</span>}
          />
          <Stat
            label={`Best ${bucket}`}
            value={best && best.total > 0 ? money(best.total) : "—"}
            hint={
              best && best.total > 0 ? (
                <span className="text-[0.7rem] text-muted/70">
                  🏆 {best.label} · {best.orderCount} order{best.orderCount === 1 ? "" : "s"}
                </span>
              ) : undefined
            }
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          <p className="flex items-center gap-2 text-[0.7rem] text-muted">
            <span aria-hidden className="inline-block h-0 w-5 border-t-2 border-dashed border-foreground/40" />
            {bucket === "day" ? "Daily" : "Monthly"} average {money(Math.round(average))}
          </p>
          {points.length > 0 && (
            <div
              className="flex rounded-full border-2 border-white/10 p-0.5"
              role="group"
              aria-label="View"
            >
              {[
                { id: false, label: "Chart" },
                { id: true, label: "Table" },
              ].map((view) => (
                <button
                  key={view.label}
                  type="button"
                  aria-pressed={showTable === view.id}
                  onClick={() => setShowTable(view.id)}
                  className={`rounded-full px-3 py-0.5 text-xs font-bold transition-colors ${
                    showTable === view.id ? "bg-white/10 text-foreground" : "text-muted hover:text-foreground"
                  }`}
                >
                  {view.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 pt-3 pb-5">
          {series.totalOrders === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-white/10 py-12 text-center">
              <p aria-hidden className="text-3xl">🦗</p>
              <p className="mt-2 text-sm text-muted">No sales in this span.</p>
            </div>
          ) : showTable ? (
            <SalesTable points={points} />
          ) : (
            // Below this width the viewBox would shrink the labels past
            // reading, so a phone scrolls the chart sideways instead.
            <div className="-mx-5 overflow-x-auto px-5">
            <div className="relative min-w-[34rem]">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
                className="w-full touch-none select-none focus:outline-none"
                role="img"
                aria-label={`Sales by ${bucket}, ${spanLabel(series)}. Use the arrow keys to read each ${bucket}.`}
                tabIndex={0}
                onPointerLeave={() => setActiveIndex(null)}
                onKeyDown={handleKeyDown}
                onBlur={() => setActiveIndex(null)}
              >
                {ticks.map((value) => (
                  <g key={value}>
                    <line
                      x1={PAD_LEFT}
                      x2={PAD_LEFT + WIDTH}
                      y1={yAt(value * 100)}
                      y2={yAt(value * 100)}
                      className="stroke-white/[0.07]"
                      strokeWidth={1}
                    />
                    <text
                      x={PAD_LEFT - 8}
                      y={yAt(value * 100)}
                      dy="0.32em"
                      textAnchor="end"
                      className="fill-muted text-[10px]"
                    >
                      {formatWholeRupees(value)}
                    </text>
                  </g>
                ))}

                {points.map((point, index) =>
                  labelIndices.has(index) ? (
                    <text
                      key={point.date}
                      x={xAt(index) + barWidth / 2}
                      y={PAD_TOP + HEIGHT + 20}
                      textAnchor={
                        index === 0 && points.length > 1
                          ? "start"
                          : index === points.length - 1 && points.length > 1
                            ? "end"
                            : "middle"
                      }
                      className="fill-muted text-[10px]"
                    >
                      {point.label}
                    </text>
                  ) : null,
                )}

                {points.map((point, index) => {
                  if (point.total <= 0) return null;
                  const y = yAt(point.total);
                  const isActive = index === activeIndex;
                  return (
                    <path
                      key={point.date}
                      d={barPath(xAt(index), y, barWidth, PAD_TOP + HEIGHT - y)}
                      className="fill-accent transition-opacity duration-100"
                      opacity={activeIndex === null ? 0.85 : isActive ? 1 : 0.35}
                    />
                  );
                })}

                {/* The reference line: is this bar a good one or a quiet one? */}
                {average > 0 && (
                  <line
                    x1={PAD_LEFT}
                    x2={PAD_LEFT + WIDTH}
                    y1={yAt(average)}
                    y2={yAt(average)}
                    className="stroke-foreground/40"
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                  />
                )}

                {/* Only the best bucket gets its number on the mark itself. */}
                {best && best.total > 0 && activeIndex === null && (
                  <text
                    x={Math.min(
                      PAD_LEFT + WIDTH,
                      Math.max(PAD_LEFT, xAt(bestIndex) + barWidth / 2),
                    )}
                    y={yAt(best.total) - 7}
                    textAnchor={
                      bestIndex === 0 ? "start" : bestIndex === points.length - 1 ? "end" : "middle"
                    }
                    className="fill-foreground text-[10px] font-bold"
                  >
                    {money(best.total)}
                  </text>
                )}

                {/* Full-height hit targets, one per bucket — a reader aims at a
                    day, not at a 3px sliver of bar. */}
                {points.map((point, index) => (
                  <rect
                    key={point.date}
                    x={PAD_LEFT + index * band}
                    y={PAD_TOP}
                    width={band}
                    height={HEIGHT}
                    fill="transparent"
                    onPointerEnter={() => setActiveIndex(index)}
                    onPointerDown={() => setActiveIndex(index)}
                  />
                ))}
              </svg>

              {active && activeIndex !== null && (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute top-0 z-10 rounded-xl border-2 border-accent/50 bg-background px-3 py-2 text-xs whitespace-nowrap shadow-lg"
                  style={{
                    left: `${((xAt(activeIndex) + barWidth / 2) / VIEW_WIDTH) * 100}%`,
                    // Keeps the tooltip inside the card at either edge.
                    transform: `translateX(${
                      activeIndex < points.length * 0.2
                        ? "0%"
                        : activeIndex > points.length * 0.8
                          ? "-100%"
                          : "-50%"
                    })`,
                  }}
                >
                  <p className="font-display text-base font-extrabold text-foreground">
                    {formatMoney(active.total)}
                  </p>
                  <p className="mt-0.5 text-muted">
                    {active.label} · {active.orderCount} order
                    {active.orderCount === 1 ? "" : "s"}
                  </p>
                </div>
              )}
            </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function SalesTable({ points }: { points: SalesSeries["points"] }) {
  return (
    <div className="max-h-72 overflow-y-auto rounded-2xl border-2 border-white/10">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-background">
          <tr className="text-left text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">
            <th className="px-3 py-2 font-medium">Period</th>
            <th className="px-3 py-2 text-right font-medium">Orders</th>
            <th className="px-3 py-2 text-right font-medium">Sales</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {[...points].reverse().map((point) => (
            <tr key={point.date}>
              <td className="px-3 py-2">{point.label}</td>
              <td className="px-3 py-2 text-right text-muted tabular-nums">
                {point.orderCount}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {formatMoney(point.total)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
