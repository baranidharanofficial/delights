"use client";

import { useActionState, useState } from "react";

import { formatIstTime } from "@/lib/shop/dates";
import { formatMoney } from "@/lib/shop/money";
import {
  ENTRY_UNITS,
  UNITS,
  UNIT_LABELS,
  costUnitLabel,
  formatQuantity,
  unitCost,
  type Unit,
} from "@/lib/shop/units";
import {
  MOVEMENT_LABELS,
  isLowStock,
  type Material,
  type MaterialMovement,
} from "@/lib/shop/types";

import { EMPTY_FORM_STATE } from "../form-state";
import { Alert, FIELD, SubmitButton } from "../form-ui";
import ImageField, { imageSrc } from "../image-field";
import {
  count,
  receive,
  removeMaterial,
  saveMaterial,
  waste,
} from "./actions";

/**
 * Amount plus the unit it was typed in.
 *
 * The server rescales into base units using the material's stored unit, so this
 * select only decides the multiplier — it can never change what the material is
 * measured in.
 */
function QuantityField({
  unit,
  label,
  defaultValue = "",
  placeholder,
}: {
  unit: Unit;
  label: string;
  defaultValue?: string | number;
  placeholder?: string;
}) {
  const options = ENTRY_UNITS[unit];
  // Default to the largest unit — stock arrives in kilos and litres far more
  // often than in grams and millilitres.
  const preferred = options[options.length - 1].label;

  return (
    <span className="flex min-w-0 flex-1 gap-1">
      <input
        name="quantity"
        defaultValue={defaultValue}
        placeholder={placeholder}
        inputMode="decimal"
        aria-label={label}
        className={`${FIELD} w-full min-w-0 text-right tabular-nums`}
      />
      <select
        name="entryUnit"
        defaultValue={preferred}
        aria-label={`${label} unit`}
        className={`${FIELD} shrink-0`}
      >
        {options.map((option) => (
          <option key={option.label} value={option.label} className="bg-background">
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}

function OperationForm({
  material,
  action,
  submitLabel,
  variant = "quiet",
  quantityLabel,
  quantityDefault,
  notePlaceholder,
  extra,
}: {
  material: Material;
  action: typeof receive;
  submitLabel: string;
  variant?: "quiet" | "primary" | "danger";
  quantityLabel: string;
  quantityDefault?: string | number;
  notePlaceholder: string;
  extra?: React.ReactNode;
}) {
  const [state, submit] = useActionState(action, EMPTY_FORM_STATE);

  return (
    <div>
      <form action={submit} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={material.id} />
        <QuantityField
          unit={material.unit}
          label={`${quantityLabel} ${material.name}`}
          defaultValue={quantityDefault}
        />
        {extra}
        <input
          name="note"
          placeholder={notePlaceholder}
          aria-label={`${quantityLabel} note`}
          className={`${FIELD} min-w-0 flex-[2]`}
        />
        <SubmitButton variant={variant} size="auto">
          {submitLabel}
        </SubmitButton>
      </form>
      <Alert message={state.error} />
    </div>
  );
}

function SettingsForm({ material }: { material: Material }) {
  const [saveState, save] = useActionState(saveMaterial, EMPTY_FORM_STATE);
  const [deleteState, remove] = useActionState(removeMaterial, EMPTY_FORM_STATE);

  const options = ENTRY_UNITS[material.unit];
  const largest = options[options.length - 1];
  const reorderInLargest =
    material.reorderLevel === null ? "" : material.reorderLevel / largest.factor;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <form action={save} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={material.id} />
          <input type="hidden" name="unit" value={material.unit} />
          <ImageField
            target="materials"
            id={material.id}
            imageKey={material.imageKey}
            label={material.name}
            size={34}
          />
          <input
            name="name"
            defaultValue={material.name}
            aria-label={`Rename ${material.name}`}
            className={`${FIELD} min-w-0 flex-[2]`}
          />
          <span className="flex min-w-0 flex-1 gap-1">
            <input
              name="reorderLevel"
              defaultValue={reorderInLargest}
              placeholder="Reorder at"
              inputMode="decimal"
              aria-label={`Reorder level for ${material.name}`}
              className={`${FIELD} w-full min-w-0 text-right tabular-nums`}
            />
            <select
              name="reorderEntryUnit"
              defaultValue={largest.label}
              aria-label="Reorder level unit"
              className={`${FIELD} shrink-0`}
            >
              {options.map((option) => (
                <option key={option.label} value={option.label} className="bg-background">
                  {option.label}
                </option>
              ))}
            </select>
          </span>
          <input
            name="sortOrder"
            defaultValue={material.sortOrder}
            inputMode="numeric"
            aria-label="Sort order"
            className={`${FIELD} w-16 shrink-0 text-right tabular-nums`}
          />
          <SubmitButton size="auto">Save</SubmitButton>
        </form>
        <form action={remove}>
          <input type="hidden" name="id" value={material.id} />
          <SubmitButton variant="danger" size="auto" label={`Delete ${material.name}`}>
            Delete
          </SubmitButton>
        </form>
      </div>
      <Alert message={saveState.error ?? deleteState.error} />
      <p className="mt-2 text-[0.7rem] text-muted/70">
        The unit of measure is fixed at creation — changing it would reinterpret
        the balance and every ledger row behind it.
      </p>
    </div>
  );
}

type MaterialTab = "receive" | "waste" | "count" | "settings";

const MATERIAL_TABS: { id: MaterialTab; label: string; icon: string }[] = [
  { id: "receive", label: "Receive", icon: "📥" },
  { id: "waste", label: "Waste", icon: "🗑️" },
  { id: "count", label: "Count", icon: "🔢" },
  { id: "settings", label: "Settings", icon: "⚙️" },
];

/**
 * One material: a summary line that opens into its four jobs. The jobs sit
 * behind tabs rather than stacked, so an open row is one form tall and the
 * cashier is never filling in the wrong one.
 */
function MaterialRow({ material }: { material: Material }) {
  const [tab, setTab] = useState<MaterialTab>("receive");
  const low = isLowStock(material);
  const rate = unitCost(material.stockValue, material.stock, material.unit);

  return (
    <li>
      <details
        className={`group rounded-2xl border-2 transition-colors open:bg-white/[0.03] ${
          low ? "border-amber-500/50" : "border-white/10 hover:border-white/20"
        }`}
      >
        <summary className="flex cursor-pointer list-none items-center gap-3 p-3 text-sm">
          {material.imageKey ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageSrc(material.imageKey)}
              alt=""
              width={40}
              height={40}
              className="size-10 shrink-0 rounded-xl object-cover"
            />
          ) : (
            <span
              aria-hidden
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-lg"
            >
              🧂
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{material.name}</span>
            <span className="block text-xs text-muted tabular-nums">
              {rate === null
                ? "no cost yet"
                : `${formatMoney(rate)}/${costUnitLabel(material.unit)}`}
              {" · "}
              {formatMoney(material.stockValue)} on hand
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-display text-lg leading-tight font-extrabold tabular-nums">
              {formatQuantity(material.stock, material.unit)}
            </span>
            {low ? (
              <span className="text-[0.65rem] font-bold text-amber-300 uppercase">⚠️ Low</span>
            ) : (
              <span className="text-[0.65rem] font-bold text-emerald-300/70 uppercase">OK</span>
            )}
          </span>
          <span
            aria-hidden
            className="w-4 shrink-0 text-muted transition-transform group-open:rotate-90"
          >
            ›
          </span>
        </summary>

        <div className="border-t-2 border-white/10 p-3">
          <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label={`${material.name} actions`}>
            {MATERIAL_TABS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={tab === option.id}
                onClick={() => setTab(option.id)}
                className={`flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-bold transition-colors ${
                  tab === option.id
                    ? "border-accent bg-accent text-background"
                    : "border-white/10 text-muted hover:border-white/25 hover:text-foreground"
                }`}
              >
                <span aria-hidden>{option.icon}</span>
                {option.label}
              </button>
            ))}
          </div>

          {tab === "receive" && (
            <OperationForm
              material={material}
              action={receive}
              submitLabel="Receive"
              variant="primary"
              quantityLabel="Receive"
              notePlaceholder="Supplier, invoice no…"
              extra={
                <input
                  name="cost"
                  placeholder="₹ total paid"
                  inputMode="decimal"
                  aria-label={`Total cost of the ${material.name} received`}
                  className={`${FIELD} min-w-0 flex-1 text-right tabular-nums`}
                />
              }
            />
          )}
          {tab === "waste" && (
            <OperationForm
              material={material}
              action={waste}
              submitLabel="Write off"
              variant="danger"
              quantityLabel="Waste"
              notePlaceholder="Reason (required) — spoiled, spilled…"
            />
          )}
          {tab === "count" && (
            <OperationForm
              material={material}
              action={count}
              submitLabel="Adjust"
              quantityLabel="Counted"
              quantityDefault=""
              notePlaceholder="Who counted, when…"
            />
          )}
          {tab === "settings" && <SettingsForm material={material} />}
        </div>
      </details>
    </li>
  );
}

function NewMaterialForm({ nextSortOrder }: { nextSortOrder: number }) {
  const [state, action] = useActionState(saveMaterial, EMPTY_FORM_STATE);

  return (
    <>
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="sortOrder" value={nextSortOrder} />
        <input
          name="name"
          placeholder="New material…"
          aria-label="New material name"
          className={`${FIELD} min-w-0 flex-[2]`}
        />
        <select
          name="unit"
          defaultValue="g"
          aria-label="Unit of measure"
          className={`${FIELD} min-w-0 flex-1`}
        >
          {UNITS.map((unit) => (
            <option key={unit} value={unit} className="bg-background">
              {UNIT_LABELS[unit]}
            </option>
          ))}
        </select>
        <SubmitButton variant="primary" size="auto">
          Add
        </SubmitButton>
      </form>
      <Alert message={state.error} />
      <p className="mt-2 text-[0.7rem] text-muted/70">
        New materials start empty. Stock only ever arrives through a receipt, so
        there is always a ledger row behind the balance.
      </p>
    </>
  );
}

function Tile({
  label,
  value,
  icon,
  warn = false,
}: {
  label: string;
  value: string;
  icon: string;
  warn?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border-2 px-4 py-3.5 ${
        warn ? "border-amber-500/50 bg-amber-500/[0.06]" : "border-white/10 bg-white/[0.03]"
      }`}
    >
      <p className="flex items-center gap-1.5 text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">
        <span aria-hidden className="text-sm">{icon}</span>
        {label}
      </p>
      <p
        className={`mt-1 font-display text-3xl font-extrabold tabular-nums ${
          warn ? "text-amber-300" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function Ledger({ movements }: { movements: MaterialMovement[] }) {
  return (
    <section
      aria-label="Recent stock movements"
      className="min-w-0 rounded-3xl border-2 border-white/10 bg-white/[0.03]"
    >
      <h2 className="border-b-2 border-white/10 px-5 py-3.5 font-display text-lg font-extrabold tracking-tight lowercase">
        <span aria-hidden className="mr-1.5">🔄</span>Recent movements
      </h2>
      {movements.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted">
          Nothing recorded yet.
        </p>
      ) : (
        <ul className="divide-y divide-white/[0.06] px-5">
          {movements.map((movement) => (
            <li key={movement.id} className="py-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">{movement.materialName}</span>
                <span
                  className={`shrink-0 tabular-nums ${
                    movement.quantity < 0 ? "text-red-300/80" : "text-accent"
                  }`}
                >
                  {movement.quantity > 0 ? "+" : "−"}
                  {formatQuantity(Math.abs(movement.quantity), movement.unit)}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-muted">
                {MOVEMENT_LABELS[movement.kind]} · {movement.businessDate}{" "}
                {formatIstTime(movement.atMs)}
                {movement.note ? ` · ${movement.note}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type InventoryTab = "materials" | "history";

export default function InventoryScreen({
  materials,
  movements,
}: {
  materials: Material[];
  movements: MaterialMovement[];
}) {
  const [tab, setTab] = useState<InventoryTab>("materials");
  const [materialQuery, setMaterialQuery] = useState("");
  const [lowOnly, setLowOnly] = useState(false);

  const totalValue = materials.reduce(
    (sum, material) => sum + material.stockValue,
    0,
  );
  const lowCount = materials.filter(isLowStock).length;
  const nextSortOrder =
    materials.reduce((max, material) => Math.max(max, material.sortOrder), 0) + 10;

  const needle = materialQuery.trim().toLowerCase();
  const visibleMaterials = materials.filter(
    (material) =>
      (!lowOnly || isLowStock(material)) &&
      (needle === "" || material.name.toLowerCase().includes(needle)),
  );

  const tabs: { id: InventoryTab; label: string; icon: string; count: number }[] = [
    { id: "materials", label: "Raw materials", icon: "🧂", count: materials.length },
    { id: "history", label: "History", icon: "🔄", count: movements.length },
  ];

  return (
    <div className="flex flex-col gap-5 px-4 pb-8 sm:px-6">
      <section
        aria-label="Inventory totals"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3"
      >
        <Tile icon="🧂" label="Materials" value={String(materials.length)} />
        <Tile icon="💰" label="Stock value" value={formatMoney(totalValue)} />
        <Tile icon="⚠️" label="Low stock" value={String(lowCount)} warn={lowCount > 0} />
      </section>

      <div
        className="flex gap-1.5 overflow-x-auto rounded-2xl border-2 border-white/10 bg-white/[0.03] p-1.5"
        role="tablist"
        aria-label="Inventory"
      >
        {tabs.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={tab === option.id}
            onClick={() => setTab(option.id)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold whitespace-nowrap transition-colors ${
              tab === option.id
                ? "bg-accent text-background"
                : "text-muted hover:bg-white/[0.05] hover:text-foreground"
            }`}
          >
            <span aria-hidden>{option.icon}</span>
            {option.label}
            <span className="text-xs opacity-60">{option.count}</span>
          </button>
        ))}
      </div>

      {tab === "materials" && (
        <section aria-label="Materials" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative w-full sm:max-w-xs">
              <span className="sr-only">Search materials</span>
              <span aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm">
                🔍
              </span>
              <input
                type="search"
                value={materialQuery}
                onChange={(event) => setMaterialQuery(event.target.value)}
                placeholder="Search materials…"
                className={`${FIELD} w-full py-2.5 pl-10`}
              />
            </label>
            {lowCount > 0 && (
              <button
                type="button"
                aria-pressed={lowOnly}
                onClick={() => setLowOnly((value) => !value)}
                className={`rounded-full border-2 px-3 py-1.5 text-xs font-semibold transition-colors sm:ml-auto ${
                  lowOnly
                    ? "border-amber-400 bg-amber-400 text-background"
                    : "border-amber-500/40 text-amber-300 hover:border-amber-400"
                }`}
              >
                ⚠️ Low stock only <span className="opacity-70">{lowCount}</span>
              </button>
            )}
          </div>

          {materials.length === 0 ? (
            <p className="rounded-3xl border-2 border-dashed border-white/10 py-10 text-center text-sm text-muted">
              No materials yet. Add milk, flour, cheese, cups — whatever you buy in.
            </p>
          ) : visibleMaterials.length === 0 ? (
            <p className="rounded-3xl border-2 border-dashed border-white/10 py-10 text-center text-sm text-muted">
              Nothing matches.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {visibleMaterials.map((material) => (
                <MaterialRow key={material.id} material={material} />
              ))}
            </ul>
          )}

          <div className="rounded-3xl border-2 border-accent/50 bg-accent/[0.05] p-4">
            <h2 className="mb-3 font-display text-lg font-extrabold tracking-tight lowercase">
              <span aria-hidden className="mr-1.5">✨</span>Add a material
            </h2>
            <NewMaterialForm nextSortOrder={nextSortOrder} />
          </div>
        </section>
      )}

      {tab === "history" && <Ledger movements={movements} />}
    </div>
  );
}
