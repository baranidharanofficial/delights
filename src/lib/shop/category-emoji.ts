/**
 * An emoji for a category, matched on its name.
 *
 * Categories are named on the terminal, so this matches on keywords rather than
 * ids — a section renamed "Thick Shakes" still finds its glass. Anything that
 * matches nothing gets the sparkle, which reads as decoration rather than as a
 * wrong guess.
 */
const CATEGORY_EMOJI: [RegExp, string][] = [
  [/shake|milk/i, "🥤"],
  [/mojito|mocktail|cooler/i, "🍹"],
  [/juice|fresh/i, "🧃"],
  [/pizza/i, "🍕"],
  [/pasta|spaghetti|penne|mac/i, "🍝"],
  [/burger/i, "🍔"],
  [/sandwich|sub|wrap/i, "🥪"],
  [/fries|snack|side|bite/i, "🍟"],
  [/coffee|tea|hot/i, "☕"],
  [/dessert|ice|sweet|cake|brownie/i, "🍨"],
  [/lassi|yogh?urt/i, "🥛"],
  [/nacho/i, "🧀"],
  [/healthy|salad|bowl/i, "🥗"],
  [/combo|meal/i, "🍱"],
];

export function categoryEmoji(name: string): string {
  return CATEGORY_EMOJI.find(([pattern]) => pattern.test(name))?.[1] ?? "✨";
}
