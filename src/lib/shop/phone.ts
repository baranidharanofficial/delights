/**
 * Phone number handling shared by the launch offer and the till.
 *
 * Kept free of `firebase-admin` so the receipt, which prints in the browser,
 * can format the number the server stored.
 */

/**
 * Ten digits, stored with the country code and without punctuation.
 *
 * Everything a customer might type — `+91 98765 43210`, `098765-43210`,
 * `9876543210` — has to land on the same document id, or the same person
 * collects a second code by typing their number a second way. Indian mobile
 * numbers are ten digits opening with 6–9, which is strict enough to catch a
 * landline or a number typed one digit short.
 */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");

  const local =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
        ? digits.slice(1)
        : digits;

  if (!/^[6-9]\d{9}$/.test(local)) return null;

  return `91${local}`;
}

/** `+91 98765 43210` — the number read back to whoever typed it. */
export function formatPhone(normalized: string): string {
  const local = normalized.slice(2);
  return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
}
