"use server";

import { revalidatePath } from "next/cache";

import { requireSection } from "@/lib/auth/session";
import { deleteOrder, voidOrder } from "@/lib/shop/orders";
import { getSalesSeries } from "@/lib/shop/reports";
import { businessDate, isBusinessDate } from "@/lib/shop/dates";
import { MAX_CUSTOM_DAYS, isSalesPreset, type SalesSeries } from "@/lib/shop/sales-range";

import { EMPTY_FORM_STATE, type FormState } from "../form-state";

/**
 * Fetches one range's worth of the sales chart.
 *
 * A Server Action rather than a route handler because the chart is a client
 * component (it needs the range tabs and the hover layer) sitting inside a
 * screen that otherwise reads Firestore straight from the Server Component —
 * this is the one piece the client has to ask for after the fact, when the
 * cashier flips between "7 days" and "1 year".
 */
export async function loadSalesSeries(
  range: string,
  custom?: { from: string; to: string },
): Promise<SalesSeries | { error: string }> {
  await requireSection("/pos/reports");

  if (range !== "custom") {
    return getSalesSeries(isSalesPreset(range) ? range : "7d");
  }

  // Checked here as well as in the date inputs: the inputs are a courtesy,
  // and an unbounded span would read every order the shop has ever taken.
  const from = custom?.from;
  const to = custom?.to;
  if (!isBusinessDate(from) || !isBusinessDate(to)) {
    return { error: "Pick both a start and an end date." };
  }
  if (from > to) return { error: "The start date is after the end date." };
  if (to > businessDate()) return { error: "The end date can't be in the future." };
  const span = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
  if (span > MAX_CUSTOM_DAYS) return { error: "Pick a span of three years or less." };

  return getSalesSeries("custom", { from, to });
}

export async function voidSale(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireSection("/pos/reports");

  const orderId = formData.get("orderId");
  if (typeof orderId !== "string" || orderId === "") {
    return { error: "Nothing to void." };
  }

  const reason = formData.get("reason");

  const result = await voidOrder(
    orderId,
    typeof reason === "string" ? reason : "",
    { email: user.email, name: user.name },
  );
  if (!result.ok) return { error: result.error };

  revalidatePath("/pos/reports");

  return EMPTY_FORM_STATE;
}

export async function deleteSale(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  // "/pos", not "/pos/reports" — this form also renders on the terminal's
  // "Today's orders" panel, which staff (not just owners) can reach. The
  // explicit role check below is what actually restricts deletion.
  const user = await requireSection("/pos");
  if (user.role !== "owner") {
    return { error: "Only owners can delete orders." };
  }

  const orderId = formData.get("orderId");
  if (typeof orderId !== "string" || orderId === "") {
    return { error: "Nothing to delete." };
  }

  try {
    await deleteOrder(orderId);
  } catch {
    return { error: "Could not delete the order. Try again." };
  }

  revalidatePath("/pos/reports");
  revalidatePath("/pos");
  revalidatePath("/pos/menu");
  revalidatePath("/pos/kitchen");

  return EMPTY_FORM_STATE;
}
