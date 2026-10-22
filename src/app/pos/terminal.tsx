"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";

import {
  formatBusinessDate,
  formatDayMonth,
  shiftBusinessDate,
} from "@/lib/shop/dates";
import { categoryEmoji } from "@/lib/shop/category-emoji";
import { FLAT_DISCOUNT_AMOUNT, FLAT_DISCOUNT_MIN_ORDER } from "@/lib/shop/launch-offer";
import {
  formatMoney,
  MANUAL_DISCOUNT_MAX_PERCENT,
  MANUAL_DISCOUNT_MIN_PERCENT,
  TAX_LABEL,
  taxOn,
} from "@/lib/shop/money";
import { formatPhone } from "@/lib/shop/phone";
import { printReceipt } from "@/lib/shop/receipt";
import {
  emptyKitchen,
  PAYMENT_METHODS,
  type Category,
  type MenuItem,
  type Order,
  type PaymentMethod,
} from "@/lib/shop/types";

import { checkout } from "./actions";
import PastOrders from "./past-orders";

/** Sample receipt used to test paper alignment and printer setup. */
function testOrder(): Order {
  const now = Date.now();
  const subtotal = 258;
  const tax = taxOn(subtotal);
  return {
    id: "test-print",
    reference: "TEST",
    businessDate: new Date(now).toISOString().slice(0, 10),
    placedAtMs: now,
    lines: [
      { itemId: "test-1", name: "Sample Item A", unitPrice: 120, quantity: 1, lineTotal: 120 },
      { itemId: "test-2", name: "Sample Item B", unitPrice: 69, quantity: 2, lineTotal: 138 },
    ],
    subtotal,
    tax,
    taxRate: tax / subtotal,
    taxLabel: TAX_LABEL,
    taxExempt: false,
    customerPhone: "919876543210",
    discount: null,
    manualDiscount: null,
    total: subtotal + tax,
    method: "Cash",
    cashier: { email: "", name: "Test Print" },
    voided: null,
    kitchen: emptyKitchen(),
  };
}

type CartLine = { item: MenuItem; quantity: number };

/** Insertion-ordered map of item id → quantity. */
type Quantities = Record<string, number>;

/**
 * Every order starts with tax waived. The cashier unticks "No tax on this
 * order" to charge it, and each new order resets back to this.
 */
const TAX_WAIVED_BY_DEFAULT = true;

/** How many recent customers' numbers the terminal offers to reuse. */
const RECENT_PHONES = 3;

/**
 * Distinct customer numbers from these orders, newest first. Voided orders
 * still count — the customer was real even if the sale was not.
 */
function recentPhones(orders: Order[]): string[] {
  const seen = new Set<string>();
  for (const order of [...orders].sort((a, b) => b.placedAtMs - a.placedAtMs)) {
    if (order.customerPhone) seen.add(order.customerPhone);
    if (seen.size === RECENT_PHONES) break;
  }
  return [...seen];
}

function sellableLimit(item: MenuItem): number {
  return item.available ? Number.POSITIVE_INFINITY : 0;
}

const DATE_NAV_LINK =
  "rounded-full border-2 border-white/10 px-2.5 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-white/25 hover:text-foreground";

/** Icons on the payment buttons, so the right one is found without reading. */
const METHOD_ICONS: Record<PaymentMethod, string> = { Cash: "💵", Card: "💳", UPI: "📱" };

/**
 * Switches which business date the terminal rings sales up against — a link,
 * not a client filter, so the "past orders" panel reloads for the day
 * actually being sold against.
 */
function DateSwitcher({ date, today }: { date: string; today: string }) {
  const backdating = date !== today;

  return (
    <div
      className="flex items-center gap-1.5"
      role="group"
      aria-label="Business date"
    >
      <Link
        href={`/pos?date=${shiftBusinessDate(date, -1)}`}
        aria-label="Previous day"
        className={DATE_NAV_LINK}
      >
        ‹
      </Link>
      <span
        className={`min-w-[5.5rem] text-center text-xs font-bold ${
          backdating ? "text-amber-400" : "text-muted"
        }`}
      >
        {backdating ? formatBusinessDate(date) : "Today"}
      </span>
      {backdating && (
        <Link
          href={`/pos?date=${shiftBusinessDate(date, 1)}`}
          aria-label="Next day"
          className={DATE_NAV_LINK}
        >
          ›
        </Link>
      )}
      {backdating && (
        <Link href="/pos" className={DATE_NAV_LINK}>
          Today
        </Link>
      )}
    </div>
  );
}

export default function PosTerminal({
  categories,
  items,
  recentOrders,
  date,
  today,
}: {
  categories: Category[];
  items: MenuItem[];
  recentOrders: Order[];
  /** Business date this screen is ringing sales up against. */
  date: string;
  today: string;
}) {
  const backdating = date !== today;
  const [quantities, setQuantities] = useState<Quantities>({});
  const [categoryId, setCategoryId] = useState<string | "all">("all");
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("Cash");
  const [customerPhone, setCustomerPhone] = useState("");
  const [redeemCoupon, setRedeemCoupon] = useState(false);
  // Seeded from the day's orders so a reload keeps them, then kept current
  // as each sale goes through.
  const [previousPhones, setPreviousPhones] = useState(() => recentPhones(recentOrders));
  const [taxExempt, setTaxExempt] = useState(TAX_WAIVED_BY_DEFAULT);
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountPercent, setDiscountPercent] = useState(MANUAL_DISCOUNT_MIN_PERCENT);
  const [completed, setCompleted] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPastOrders, setShowPastOrders] = useState(false);
  const [isCharging, startCharging] = useTransition();

  const emojiByCategory = useMemo(
    () => new Map(categories.map((c) => [c.id, categoryEmoji(c.name)])),
    [categories],
  );

  const itemsById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  const visibleItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        (categoryId === "all" || item.categoryId === categoryId) &&
        (needle === "" || item.name.toLowerCase().includes(needle)),
    );
  }, [categoryId, items, query]);

  const lines = useMemo<CartLine[]>(
    () =>
      Object.entries(quantities).flatMap(([id, quantity]) => {
        const item = itemsById.get(id);
        return item && quantity > 0 ? [{ item, quantity }] : [];
      }),
    [itemsById, quantities],
  );

  const subtotal = lines.reduce(
    (sum, line) => sum + line.item.price * line.quantity,
    0,
  );
  const tax = taxExempt ? 0 : taxOn(subtotal);
  // A courtesy preview, not enforcement — the server is the one that actually
  // knows whether this number has an unspent coupon, same as it rechecks
  // which items are on the menu. If the number turns out invalid or already used, checkout fails and
  // nothing here was ever charged.
  const couponDiscount =
    redeemCoupon && customerPhone.trim() !== "" && subtotal >= FLAT_DISCOUNT_MIN_ORDER
      ? FLAT_DISCOUNT_AMOUNT
      : 0;
  const afterCoupon = Math.max(0, subtotal + tax - couponDiscount);
  const manualDiscountAmount = discountEnabled
    ? Math.round((afterCoupon * discountPercent) / 100)
    : 0;
  const total = Math.max(0, afterCoupon - manualDiscountAmount);
  const itemCount = lines.reduce((count, line) => count + line.quantity, 0);

  function adjust(id: string, delta: number) {
    const item = itemsById.get(id);
    if (!item) return;

    setCompleted(null);
    setError(null);
    setQuantities((current) => {
      const next = { ...current };
      // Clamped here as a courtesy, not as enforcement — the server rechecks
      // availability inside the transaction that writes the order.
      const quantity = Math.min(
        (next[id] ?? 0) + delta,
        sellableLimit(item),
      );
      // Dropping the key rather than storing 0 keeps re-added items at the
      // bottom of the ticket, where the cashier just tapped.
      if (quantity <= 0) delete next[id];
      else next[id] = quantity;
      return next;
    });
  }

  function clearOrder() {
    setQuantities({});
    setCustomerPhone("");
    setRedeemCoupon(false);
    setTaxExempt(TAX_WAIVED_BY_DEFAULT);
    setDiscountEnabled(false);
    setDiscountPercent(MANUAL_DISCOUNT_MIN_PERCENT);
    setCompleted(null);
    setError(null);
  }

  function charge() {
    if (lines.length === 0 || isCharging) return;

    const request = lines.map(({ item, quantity }) => ({
      itemId: item.id,
      quantity,
    }));

    startCharging(async () => {
      const result = await checkout(request, method, date, {
        customerPhone: customerPhone.trim() || undefined,
        // The coupon is looked up by the same number, but only when asked —
        // most bills just record who the customer was.
        couponPhone: redeemCoupon ? customerPhone.trim() || undefined : undefined,
        taxExempt: taxExempt || undefined,
        discountPercent: discountEnabled ? discountPercent : undefined,
      });
      if (result.ok) {
        setCompleted(result.order);
        const phone = result.order.customerPhone;
        if (phone) {
          setPreviousPhones((current) =>
            [phone, ...current.filter((p) => p !== phone)].slice(0, RECENT_PHONES),
          );
        }
        setQuantities({});
        setCustomerPhone("");
        setRedeemCoupon(false);
        setTaxExempt(TAX_WAIVED_BY_DEFAULT);
        setDiscountEnabled(false);
        setDiscountPercent(MANUAL_DISCOUNT_MIN_PERCENT);
        setError(null);
        printReceipt(result.order);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="grid flex-1 items-start gap-6 px-4 pb-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
      <section aria-label="Menu" className="min-w-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative w-full sm:max-w-xs">
            <span className="sr-only">Search the menu</span>
            <span aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm">
              🔍
            </span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search items…"
              className="w-full rounded-xl border-2 border-white/10 bg-white/[0.04] py-2.5 pr-4 pl-10 text-sm placeholder:text-muted/60 transition-colors focus:border-accent/60 focus:outline-none"
            />
          </label>

          <DateSwitcher date={date} today={today} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
            {[{ id: "all", name: "All" }, ...categories].map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={categoryId === option.id}
                onClick={() => setCategoryId(option.id)}
                className={`flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  categoryId === option.id
                    ? "border-accent bg-accent text-background"
                    : "border-white/10 text-muted hover:border-white/25 hover:text-foreground"
                }`}
              >
                <span aria-hidden>
                  {option.id === "all" ? "🍽️" : emojiByCategory.get(option.id)}
                </span>
                {option.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowPastOrders(true)}
            className="ml-auto flex items-center gap-1.5 rounded-full border-2 border-dashed border-white/20 px-3.5 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-accent/60 hover:text-foreground"
          >
            <span aria-hidden>📜</span>
            {backdating ? `Orders · ${formatDayMonth(date)}` : "Today’s orders"}
          </button>
        </div>

        {items.length === 0 ? (
          <p className="mt-10 text-center text-sm text-muted">
            The menu is empty. Add items on the{" "}
            <a className="text-accent underline" href="/pos/menu">
              menu screen
            </a>
            .
          </p>
        ) : visibleItems.length === 0 ? (
          <p className="mt-10 text-center text-sm text-muted">
            No items match “{query.trim()}”.
          </p>
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-3 pt-2 md:grid-cols-3 xl:grid-cols-4">
            {visibleItems.map((item) => {
              const quantity = quantities[item.id] ?? 0;
              const limit = sellableLimit(item);
              const soldOut = limit <= 0;
              const atLimit = quantity >= limit;

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => adjust(item.id, 1)}
                    disabled={soldOut || atLimit}
                    className={`group relative flex h-full w-full flex-col justify-between gap-3 rounded-2xl border-2 p-4 text-left transition-all hover:-translate-y-0.5 hover:bg-white/[0.06] focus:border-accent/60 focus:outline-none active:translate-y-0 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${
                      quantity > 0
                        ? "border-accent bg-accent/[0.08] shadow-[3px_3px_0_var(--accent)]"
                        : "border-white/10 bg-white/[0.03] hover:border-white/25"
                    }`}
                  >
                    {item.imageKey && (
                      // Plain <img>: /api/images needs the session cookie, which
                      // the next/image optimizer would not send.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/images/${item.imageKey}`}
                        alt=""
                        loading="lazy"
                        className="-mx-4 -mt-4 h-24 w-[calc(100%+2rem)] rounded-t-[0.9rem] object-cover"
                      />
                    )}
                    <span className="flex items-start gap-2">
                      {!item.imageKey && (
                        <span aria-hidden className="text-xl leading-5">
                          {emojiByCategory.get(item.categoryId) ?? "✨"}
                        </span>
                      )}
                      <span className="text-sm leading-5 font-semibold">
                        {item.name}
                      </span>
                    </span>
                    <span className="flex items-center justify-between">
                      <span className="font-display text-base font-extrabold text-accent">
                        {formatMoney(item.price)}
                      </span>
                      {soldOut && (
                        <span className="rounded-md border border-white/15 px-1.5 py-0.5 text-[0.6rem] font-bold tracking-wider text-muted/80 uppercase">
                          Off menu
                        </span>
                      )}
                    </span>
                    {quantity > 0 && (
                      <span className="absolute -top-2.5 -right-2.5 flex size-7 items-center justify-center rounded-full border-2 border-background bg-accent font-display text-sm font-extrabold text-background">
                        {quantity}
                        <span className="sr-only"> in current order</span>
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <aside
        aria-label="Current order"
        className="sticky top-4 flex max-h-[calc(100vh-2rem)] flex-col rounded-3xl border-2 border-white/15 bg-white/[0.03] backdrop-blur-sm"
      >
        {completed ? (
          <Receipt
            order={completed}
            today={today}
            onDismiss={() => setCompleted(null)}
          />
        ) : (
          <>
            <header className="flex items-center justify-between border-b-2 border-white/10 px-5 py-4">
              <h2 className="font-display text-xl font-extrabold lowercase">🧾 order</h2>
              <span className="rounded-full border-2 border-white/10 px-2.5 py-0.5 text-xs font-bold text-muted">
                {itemCount === 0
                  ? "Empty"
                  : `${itemCount} item${itemCount === 1 ? "" : "s"}`}
              </span>
            </header>
            {backdating && (
              <p className="border-b border-amber-500/20 bg-amber-500/10 px-5 py-2 text-[0.7rem] text-amber-300">
                This order will be recorded against {formatBusinessDate(date)}
                , not today.
              </p>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto px-5">
              {lines.length === 0 ? (
                <div className="py-12 text-center">
                  <p aria-hidden className="text-4xl">👆</p>
                  <p className="mt-3 text-sm font-medium text-muted">
                    Tap an item to start an order.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.06]">
                  {lines.map(({ item, quantity }) => (
                    <li key={item.id} className="flex items-start gap-3 py-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {quantity} × {formatMoney(item.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <StepperButton
                          label={`Remove one ${item.name}`}
                          onClick={() => adjust(item.id, -1)}
                        >
                          −
                        </StepperButton>
                        <span className="w-6 text-center font-display text-base font-extrabold tabular-nums">
                          {quantity}
                        </span>
                        <StepperButton
                          label={`Add one ${item.name}`}
                          onClick={() => adjust(item.id, 1)}
                          disabled={quantity >= sellableLimit(item)}
                        >
                          +
                        </StepperButton>
                      </div>
                      <span className="w-16 shrink-0 pt-1 text-right text-sm font-semibold tabular-nums">
                        {formatMoney(item.price * quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <footer className="space-y-4 border-t-2 border-white/10 px-5 py-4">
              <div>
                <label className="block text-xs font-semibold text-muted">
                  📱 Customer phone
                  <span className="mt-1.5 flex items-center rounded-xl border-2 border-white/10 bg-white/[0.04] transition-colors focus-within:border-accent/60">
                    <span aria-hidden className="border-r-2 border-white/10 py-2 pr-2 pl-3 text-sm font-semibold text-muted">
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={16}
                      value={customerPhone}
                      onChange={(event) => setCustomerPhone(event.target.value)}
                      placeholder="98765 43210"
                      className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm font-semibold tracking-wide text-foreground placeholder:text-muted/60 focus:outline-none"
                    />
                  </span>
                </label>
                {/* One tap for a customer who was just here — a second round,
                    or a friend paying separately on the same number. */}
                {previousPhones.length > 0 && customerPhone.trim() === "" && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[0.65rem] font-bold tracking-wider text-muted/60 uppercase">
                      Previous
                    </span>
                    {previousPhones.map((phone, index) => (
                      <button
                        key={phone}
                        type="button"
                        onClick={() => setCustomerPhone(formatPhone(phone).slice(4))}
                        className="rounded-full border-2 border-dashed border-white/15 px-2.5 py-1 text-xs font-semibold tabular-nums text-muted transition-colors hover:border-accent/60 hover:text-foreground"
                        aria-label={`Use ${formatPhone(phone)}`}
                      >
                        {index === 0 && <span aria-hidden>↩ </span>}
                        {formatPhone(phone).slice(4)}
                      </button>
                    ))}
                  </div>
                )}
                <label className="mt-2 flex items-center gap-2 text-xs font-medium text-muted">
                  <input
                    type="checkbox"
                    checked={redeemCoupon}
                    onChange={(event) => setRedeemCoupon(event.target.checked)}
                    disabled={customerPhone.trim() === ""}
                    className="size-3.5 rounded-sm border-white/20 bg-white/[0.04] accent-accent disabled:opacity-40"
                  />
                  🎟️ Redeem launch coupon for this number
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-muted">
                <input
                  type="checkbox"
                  checked={taxExempt}
                  onChange={(event) => setTaxExempt(event.target.checked)}
                  className="size-3.5 rounded-sm border-white/20 bg-white/[0.04] accent-accent"
                />
                No tax on this order
              </label>

              <div>
                <label className="flex items-center gap-2 text-xs font-medium text-muted">
                  <input
                    type="checkbox"
                    checked={discountEnabled}
                    onChange={(event) => setDiscountEnabled(event.target.checked)}
                    className="size-3.5 rounded-sm border-white/20 bg-white/[0.04] accent-accent"
                  />
                  Apply a discount
                </label>

                {discountEnabled && (
                  <div className="mt-2 flex items-center gap-3">
                    <input
                      type="range"
                      min={MANUAL_DISCOUNT_MIN_PERCENT}
                      max={MANUAL_DISCOUNT_MAX_PERCENT}
                      value={discountPercent}
                      onChange={(event) => setDiscountPercent(Number(event.target.value))}
                      aria-label="Discount percentage"
                      className="h-1.5 flex-1 accent-accent"
                    />
                    <span className="w-10 shrink-0 text-right text-sm font-medium tabular-nums text-accent">
                      {discountPercent}%
                    </span>
                  </div>
                )}
              </div>

              <dl className="space-y-1.5 text-sm">
                <Row label="Subtotal" value={formatMoney(subtotal)} />
                <Row
                  label={TAX_LABEL}
                  value={taxExempt ? "Waived" : formatMoney(tax)}
                />
                {couponDiscount > 0 && (
                  <Row
                    label="Launch coupon"
                    value={`− ${formatMoney(couponDiscount)}`}
                  />
                )}
                {manualDiscountAmount > 0 && (
                  <Row
                    label={`Discount (${discountPercent}%)`}
                    value={`− ${formatMoney(manualDiscountAmount)}`}
                  />
                )}
                <div className="mt-2 flex items-baseline justify-between border-t-2 border-dashed border-white/10 pt-3">
                  <dt className="font-display text-lg font-extrabold lowercase">total</dt>
                  <dd className="font-display text-3xl font-extrabold tabular-nums text-accent">
                    {formatMoney(total)}
                  </dd>
                </div>
              </dl>

              <div
                className="grid grid-cols-3 gap-2"
                role="group"
                aria-label="Payment method"
              >
                {PAYMENT_METHODS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={method === name}
                    onClick={() => setMethod(name)}
                    className={`flex flex-col items-center gap-0.5 rounded-xl border-2 py-2 text-xs font-bold transition-all ${
                      method === name
                        ? "border-accent bg-accent text-background"
                        : "border-white/10 text-muted hover:border-white/25 hover:text-foreground"
                    }`}
                  >
                    <span aria-hidden className="text-lg leading-none">
                      {METHOD_ICONS[name]}
                    </span>
                    {name}
                  </button>
                ))}
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border-2 border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300"
                >
                  {error}
                </p>
              )}

              <div className="text-right">
                <button
                  type="button"
                  onClick={() => printReceipt(testOrder())}
                  className="text-xs text-muted underline-offset-2 transition-colors hover:text-foreground hover:underline"
                >
                  Test print
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={clearOrder}
                  disabled={lines.length === 0 || isCharging}
                  className="rounded-2xl border-2 border-white/10 px-4 py-3 text-sm font-semibold text-muted transition-colors hover:border-red-400/50 hover:text-red-300 disabled:pointer-events-none disabled:opacity-40"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={charge}
                  disabled={lines.length === 0 || isCharging}
                  className="flex-1 rounded-2xl border-2 border-accent bg-accent px-4 py-3 font-display text-lg font-extrabold text-background shadow-[4px_4px_0_rgba(254,235,191,0.3)] transition-all hover:brightness-110 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none"
                >
                  {isCharging ? "Saving…" : `Charge ${formatMoney(total)}`}
                </button>
              </div>
            </footer>
          </>
        )}
      </aside>

      {showPastOrders && (
        <PastOrders
          orders={recentOrders}
          title={backdating ? `Orders · ${formatBusinessDate(date)}` : "Today’s orders"}
          onClose={() => setShowPastOrders(false)}
        />
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between text-muted">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function StepperButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex size-8 items-center justify-center rounded-lg border-2 border-white/15 text-base leading-none font-bold text-muted transition-all hover:border-accent hover:text-accent active:scale-90 disabled:pointer-events-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function Receipt({
  order,
  today,
  onDismiss,
}: {
  order: Order;
  today: string;
  onDismiss: () => void;
}) {
  useEffect(() => {
    // Remove the focus from any button so the keyboard shortcut doesn't retrigger
    (document.activeElement as HTMLElement | null)?.blur();
  }, []);

  return (
    <div className="flex flex-col">
      <header className="border-b-2 border-white/10 px-5 py-4">
        <p className="pop-in inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
          ✅ Payment taken
        </p>
        <h2 className="mt-2.5 font-display text-xl font-extrabold">
          Order #{order.reference} · {order.method}
        </h2>
        {order.customerPhone && (
          <p className="mt-0.5 text-xs font-medium text-muted">
            📱 {formatPhone(order.customerPhone)}
          </p>
        )}
        {order.businessDate !== today && (
          <p className="mt-0.5 text-xs font-medium text-amber-400">
            Recorded against {formatBusinessDate(order.businessDate)}
          </p>
        )}
      </header>

      <div className="max-h-64 overflow-y-auto px-5 py-3">
        <ul className="space-y-2 text-sm">
          {order.lines.map((line) => (
            <li key={line.itemId} className="flex justify-between gap-3">
              <span className="min-w-0 truncate text-muted">
                {line.quantity} × {line.name}
              </span>
              <span className="tabular-nums">{formatMoney(line.lineTotal)}</span>
            </li>
          ))}
        </ul>
      </div>

      <footer className="space-y-4 border-t-2 border-white/10 px-5 py-4">
        <dl className="space-y-1.5 text-sm">
          <Row label="Subtotal" value={formatMoney(order.subtotal)} />
          <Row
            label={order.taxLabel}
            value={order.taxExempt ? "Waived" : formatMoney(order.tax)}
          />
          {order.discount && (
            <Row
              label="Launch coupon"
              value={`− ${formatMoney(order.discount.amount)}`}
            />
          )}
          {order.manualDiscount && (
            <Row
              label={`Discount (${order.manualDiscount.percent}%)`}
              value={`− ${formatMoney(order.manualDiscount.amount)}`}
            />
          )}
          <div className="mt-2 flex items-baseline justify-between border-t-2 border-dashed border-white/10 pt-3">
            <dt className="font-display text-lg font-extrabold lowercase">paid</dt>
            <dd className="font-display text-3xl font-extrabold tabular-nums text-accent">
              {formatMoney(order.total)}
            </dd>
          </div>
        </dl>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => printReceipt(order)}
            className="rounded-2xl border-2 border-white/10 px-4 py-3 text-sm font-semibold text-muted transition-colors hover:border-white/25 hover:text-foreground"
          >
            🖨️ Print
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="flex-1 rounded-2xl border-2 border-accent bg-accent px-4 py-3 font-display text-lg font-extrabold text-background shadow-[4px_4px_0_rgba(254,235,191,0.3)] transition-all hover:brightness-110 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
          >
            New order
          </button>
        </div>
      </footer>
    </div>
  );
}
