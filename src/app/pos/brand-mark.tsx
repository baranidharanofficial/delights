/**
 * The Delights cup, as a vector traced from `Logo.png`.
 *
 * The PNGs carry the mark inside a wide margin of background, so at sidebar
 * size the cup itself shrank to a smudge. This is only the shape, cropped to
 * its own bounds and drawn in `currentColor`, so it can fill whatever tile it
 * sits on and take either brand colour.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="376 264 621 757" aria-hidden className={className}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M385,440 C380,385 430,345 485,358 L744,437 L803,539 Q808,547 816,543 L851,524 Q858,519 855,511 L826,456 L852,280 Q854,269 866,270 L982,287 Q993,289 991,300 L895,944 Q884,1015 818,1016 L520,1016 Q450,1015 442,945 Z M537,522 L799,602 L762,874 L577,874 Z"
      />
    </svg>
  );
}

/**
 * The mark on its red tile — the app-icon form of the logo. `size` is the
 * tile in pixels; the cup is scaled to sit inside it with an even margin.
 */
export function BrandTile({
  size,
  className = "",
}: {
  size: number;
  className?: string;
}) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center bg-[#ef3000] text-[#feebbf] ${className}`}
      style={{ width: size, height: size, borderRadius: size * 0.28 }}
    >
      <BrandMark className="h-[64%] w-auto translate-x-[4%]" />
    </span>
  );
}
