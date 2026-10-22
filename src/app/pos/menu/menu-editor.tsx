"use client";

import { useActionState, useMemo, useState } from "react";

import { categoryEmoji } from "@/lib/shop/category-emoji";
import { toRupeeInput } from "@/lib/shop/money";
import type { Category, MenuItem } from "@/lib/shop/types";

import {
  removeCategory,
  removeMenuItem,
  saveCategory,
  saveMenuItem,
} from "./actions";
import { EMPTY_FORM_STATE } from "../form-state";
import { Alert, ButtonSpacer, FIELD, SubmitButton } from "../form-ui";
import ImageField from "../image-field";

// --- Categories -------------------------------------------------------------

function CategoryRow({ category }: { category: Category }) {
  const [renameState, rename] = useActionState(saveCategory, EMPTY_FORM_STATE);
  const [deleteState, remove] = useActionState(removeCategory, EMPTY_FORM_STATE);

  return (
    <li className="py-2">
      <div className="flex items-center gap-2">
        {/* Two sibling forms rather than one: HTML forms cannot nest, and each
            needs its own action state so the errors do not overwrite each other. */}
        <span aria-hidden className="w-6 shrink-0 text-center text-lg">
          {categoryEmoji(category.name)}
        </span>
        <form action={rename} className="flex min-w-0 flex-1 items-center gap-2">
          <input type="hidden" name="id" value={category.id} />
          <input
            name="name"
            defaultValue={category.name}
            aria-label={`Rename ${category.name}`}
            className={`${FIELD} min-w-0 flex-1`}
          />
          <SubmitButton>Save</SubmitButton>
        </form>
        <form action={remove}>
          <input type="hidden" name="id" value={category.id} />
          <SubmitButton variant="danger" label={`Delete ${category.name}`}>
            ✕
          </SubmitButton>
        </form>
      </div>
      <Alert message={renameState.error ?? deleteState.error} />
    </li>
  );
}

function NewCategoryForm({ nextSortOrder }: { nextSortOrder: number }) {
  const [state, action] = useActionState(saveCategory, EMPTY_FORM_STATE);

  return (
    <>
      <form action={action} className="flex items-center gap-2 pt-3">
        <input type="hidden" name="sortOrder" value={nextSortOrder} />
        <input
          name="name"
          placeholder="New category…"
          aria-label="New category name"
          className={`${FIELD} min-w-0 flex-1`}
        />
        <SubmitButton variant="primary">Add</SubmitButton>
      </form>
      <Alert message={state.error} />
    </>
  );
}

// --- Items ------------------------------------------------------------------

/** The six aligned field columns shared by the header, each row and the add form. */
function FieldGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 flex-1 grid-cols-2 items-center gap-2 sm:grid-cols-[repeat(6,minmax(0,1fr))]">
      {children}
    </div>
  );
}

function ItemFields({
  item,
  categories,
}: {
  item?: MenuItem;
  categories: Category[];
}) {
  return (
    <>
      <input
        name="name"
        defaultValue={item?.name}
        placeholder="Item name"
        aria-label="Item name"
        className={`${FIELD} col-span-2 min-w-0`}
      />
      <span className="relative min-w-0">
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-bold text-accent"
        >
          ₹
        </span>
        <input
          name="price"
          defaultValue={item ? toRupeeInput(item.price) : ""}
          placeholder="price"
          inputMode="decimal"
          aria-label="Price in rupees"
          className={`${FIELD} w-full min-w-0 pl-7 text-right font-semibold tabular-nums`}
        />
      </span>
      <select
        name="categoryId"
        defaultValue={item?.categoryId ?? categories[0]?.id}
        aria-label="Category"
        className={`${FIELD} min-w-0`}
      >
        {categories.map((category) => (
          <option key={category.id} value={category.id} className="bg-background">
            {category.name}
          </option>
        ))}
      </select>
      <input
        name="sortOrder"
        defaultValue={item?.sortOrder ?? 0}
        inputMode="numeric"
        aria-label="Sort order"
        placeholder="sort"
        className={`${FIELD} min-w-0 text-right tabular-nums`}
      />
      {/* An on/off switch, still a plain checkbox underneath — it posts with
          the row exactly as the bare checkbox did. */}
      <label className="flex cursor-pointer items-center justify-center gap-2 text-xs text-muted">
        <input
          type="checkbox"
          name="available"
          defaultChecked={item?.available ?? true}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className="relative h-6 w-11 shrink-0 rounded-full border-2 border-white/15 bg-white/[0.06] transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-muted after:transition-transform peer-checked:border-emerald-400/60 peer-checked:bg-emerald-500/30 peer-checked:after:translate-x-5 peer-checked:after:bg-emerald-300 peer-focus-visible:ring-2 peer-focus-visible:ring-accent/60"
        />
        <span className="sm:sr-only">On menu</span>
      </label>
    </>
  );
}

function ItemRow({
  item,
  categories,
}: {
  item: MenuItem;
  categories: Category[];
}) {
  const [saveState, save] = useActionState(saveMenuItem, EMPTY_FORM_STATE);
  const [deleteState, remove] = useActionState(removeMenuItem, EMPTY_FORM_STATE);

  return (
    <li
      className={`rounded-2xl border-2 p-2 transition-colors ${
        item.available
          ? "border-white/10 bg-white/[0.02] hover:border-white/20"
          : "border-dashed border-white/10 opacity-60 hover:opacity-100"
      }`}
    >
      <div className="flex items-center gap-2">
        {/* Outside the save form on purpose — a file input inside it would be
            posted along with every ordinary field edit. */}
        <ImageField
          target="menuItems"
          id={item.id}
          imageKey={item.imageKey}
          label={item.name}
          size={44}
        />
        <form action={save} className="flex min-w-0 flex-1 items-center gap-2">
          <input type="hidden" name="id" value={item.id} />
          <FieldGrid>
            <ItemFields item={item} categories={categories} />
          </FieldGrid>
          <SubmitButton>Save</SubmitButton>
        </form>
        {/* A sibling form, not a nested one: HTML forms cannot nest, and delete
            needs its own action state so the two errors do not overwrite each
            other. */}
        <form action={remove}>
          <input type="hidden" name="id" value={item.id} />
          <SubmitButton variant="danger" label={`Delete ${item.name}`}>
            ✕
          </SubmitButton>
        </form>
      </div>
      <Alert message={saveState.error ?? deleteState.error} />
    </li>
  );
}

function NewItemForm({ categories }: { categories: Category[] }) {
  const [state, action] = useActionState(saveMenuItem, EMPTY_FORM_STATE);

  return (
    <>
      <form action={action} className="flex items-center gap-2">
        {/* A picture needs a record to hang off, so it is added after saving. */}
        <span
          aria-hidden
          title="Save the item first, then add a picture"
          className="flex size-11 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-accent/40 text-lg text-accent/70"
        >
          ＋
        </span>
        <FieldGrid>
          <ItemFields categories={categories} />
        </FieldGrid>
        <SubmitButton variant="primary">Add</SubmitButton>
        {/* Keeps the add row's fields aligned with the rows above, which carry a
            delete button in this slot. */}
        <ButtonSpacer />
      </form>
      <Alert message={state.error} />
    </>
  );
}

/** A stand-in category per missing id, so orphaned items still group somewhere. */
function uncategorised(items: MenuItem[], known: Set<string>): Category[] {
  const missing = [...new Set(items.map((item) => item.categoryId))].filter(
    (id) => !known.has(id),
  );
  return missing.map((id) => ({ id, name: "Uncategorised", sortOrder: Infinity }));
}

export default function MenuEditor({
  categories,
  items,
}: {
  categories: Category[];
  items: MenuItem[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("all");

  const nextSortOrder =
    categories.reduce((max, category) => Math.max(max, category.sortOrder), 0) + 10;

  const counts = useMemo(() => {
    const byCategory = new Map<string, number>();
    for (const item of items) {
      byCategory.set(item.categoryId, (byCategory.get(item.categoryId) ?? 0) + 1);
    }
    return byCategory;
  }, [items]);

  const offMenu = items.filter((item) => !item.available).length;

  // Grouped under their category, in the category order the storefront uses,
  // after the search and the chip have both had their say.
  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    // Items whose category was deleted from Firestore directly still need a
    // home here, or they would vanish from the one screen that can fix them.
    const known = new Set(categories.map((category) => category.id));
    const withOrphans = items.some((item) => !known.has(item.categoryId))
      ? [...categories, ...uncategorised(items, known)]
      : categories;
    return withOrphans
      .filter((category) => filter === "all" || filter === "off" || filter === category.id)
      .map((category) => ({
        category,
        items: items.filter(
          (item) =>
            item.categoryId === category.id &&
            (filter !== "off" || !item.available) &&
            (needle === "" || item.name.toLowerCase().includes(needle)),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [categories, filter, items, query]);

  const chip = (active: boolean) =>
    `flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
      active
        ? "border-accent bg-accent text-background"
        : "border-white/10 text-muted hover:border-white/25 hover:text-foreground"
    }`;

  return (
    <div className="flex flex-1 flex-col gap-5 px-4 pb-8 sm:px-6">
      {categories.length === 0 ? (
        <section className="rounded-3xl border-2 border-dashed border-white/15 px-5 py-10 text-center">
          <p aria-hidden className="text-4xl">🗂️</p>
          <p className="mt-3 text-sm text-muted">
            Add a category first — every item belongs to one.
          </p>
          <div className="mx-auto mt-4 max-w-sm">
            <NewCategoryForm nextSortOrder={nextSortOrder} />
          </div>
        </section>
      ) : (
        <>
          {/* Adding is the most common job here, so it sits up top rather
              than under eighty rows. */}
          <section
            aria-label="Add an item"
            className="rounded-3xl border-2 border-accent/50 bg-accent/[0.05] p-4"
          >
            <h2 className="mb-3 font-display text-lg font-extrabold tracking-tight lowercase">
              <span aria-hidden className="mr-1.5">✨</span>Add an item
            </h2>
            <NewItemForm categories={categories} />
          </section>

          <section aria-label="Menu items" className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="relative w-full sm:max-w-xs">
                <span className="sr-only">Search items</span>
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm"
                >
                  🔍
                </span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={`Search ${items.length} items…`}
                  className={`${FIELD} w-full py-2.5 pl-10`}
                />
              </label>
              <p className="text-xs text-muted sm:ml-auto">
                {items.length} items · {categories.length} categories
                {offMenu > 0 && ` · ${offMenu} off the menu`}
              </p>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Show category">
              <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")} className={chip(filter === "all")}>
                <span aria-hidden>🍽️</span>All
                <span className="opacity-60">{items.length}</span>
              </button>
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={filter === category.id}
                  onClick={() => setFilter(category.id)}
                  className={chip(filter === category.id)}
                >
                  <span aria-hidden>{categoryEmoji(category.name)}</span>
                  {category.name}
                  <span className="opacity-60">{counts.get(category.id) ?? 0}</span>
                </button>
              ))}
              {offMenu > 0 && (
                <button type="button" aria-pressed={filter === "off"} onClick={() => setFilter("off")} className={chip(filter === "off")}>
                  <span aria-hidden>🙈</span>Off menu
                  <span className="opacity-60">{offMenu}</span>
                </button>
              )}
            </div>

            {/* Mirrors a row's flex layout — picture, grid, then the two
                buttons as invisible spacers — so the labels stay over their
                columns. Only where the row is one line wide. */}
            <div className="hidden items-center gap-2 px-2 text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase sm:flex">
              <span aria-hidden className="w-11 shrink-0" />
              <FieldGrid>
                <span className="col-span-2">Name</span>
                <span className="text-right">Price</span>
                <span>Category</span>
                <span className="text-right">Sort</span>
                <span className="text-center">On menu</span>
              </FieldGrid>
              <ButtonSpacer />
              <ButtonSpacer />
            </div>

            {groups.length === 0 ? (
              <p className="rounded-3xl border-2 border-dashed border-white/10 py-10 text-center text-sm text-muted">
                {query.trim() ? `No items match “${query.trim()}”.` : "Nothing here yet."}
              </p>
            ) : (
              groups.map(({ category, items: groupItems }) => (
                <div key={category.id}>
                  <h3 className="mb-2 flex items-center gap-2 px-1 font-display text-base font-extrabold lowercase">
                    <span aria-hidden className="text-xl">{categoryEmoji(category.name)}</span>
                    {category.name}
                    <span className="rounded-full border-2 border-white/10 px-2 text-[0.65rem] font-bold text-muted">
                      {groupItems.length}
                    </span>
                  </h3>
                  <ul className="flex flex-col gap-2">
                    {groupItems.map((item) => (
                      <ItemRow key={item.id} item={item} categories={categories} />
                    ))}
                  </ul>
                </div>
              ))
            )}
          </section>

          {/* Renaming and deleting categories is rare — tucked away so it
              does not crowd the job done every day. */}
          <details className="group rounded-3xl border-2 border-white/10 bg-white/[0.03]">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-display text-lg font-extrabold tracking-tight lowercase">
              <span aria-hidden>🗂️</span>Manage categories
              <span className="rounded-full border-2 border-white/10 px-2 text-[0.65rem] font-bold text-muted">
                {categories.length}
              </span>
              <span aria-hidden className="ml-auto text-muted transition-transform group-open:rotate-90">
                ›
              </span>
            </summary>
            <div className="border-t-2 border-white/10 px-5 pb-4">
              <ul className="divide-y divide-white/[0.06]">
                {categories.map((category) => (
                  <CategoryRow key={category.id} category={category} />
                ))}
              </ul>
              <NewCategoryForm nextSortOrder={nextSortOrder} />
            </div>
          </details>
        </>
      )}
    </div>
  );
}
