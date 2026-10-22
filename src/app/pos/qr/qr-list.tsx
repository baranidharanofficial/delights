"use client";

import { useActionState, useRef, useState } from "react";

import { EMPTY_FORM_STATE } from "../form-state";
import { Alert, FIELD, SubmitButton } from "../form-ui";
import { addQrCode, removeQrCode } from "./actions";

type ScanDevice = "mobile" | "tablet" | "desktop" | "other";

const DEVICE_LABELS: Record<ScanDevice, string> = {
  mobile: "Mobile",
  tablet: "Tablet",
  desktop: "Desktop",
  other: "Other",
};

const DEVICE_ICONS: Record<ScanDevice, string> = {
  mobile: "📱",
  tablet: "📲",
  desktop: "💻",
  other: "❔",
};

/** The Google Maps listing the storefront's "Rate us" link opens. */
const REVIEW_URL = "https://maps.app.goo.gl/1D8cG1VKWBpjorSPA";

/**
 * One code, already formatted for display — see `code-list.tsx` for why the
 * dates and the actor are turned into strings on the server rather than here.
 */
export type QrCodeRow = {
  id: string;
  label: string;
  targetUrl: string;
  /** The link actually printed on the code — a tracked redirect, not `targetUrl`. */
  redirectUrl: string;
  createdLabel: string;
  createdByLabel: string;
  scanCount: number;
  lastScanLabel: string | null;
  scansToday: number;
  scansLast7Days: number;
  deviceCounts: Record<ScanDevice, number>;
  recentScans: {
    atLabel: string;
    device: ScanDevice;
    referrer: string | null;
    country: string | null;
  }[];
};

/**
 * Starting points for the codes a cafe actually prints. Each only fills the
 * two fields — nothing is created until Generate is pressed.
 */
function presets(origin: string) {
  return [
    { icon: "📋", label: "Table menu", url: new URL("/menu", origin).href },
    { icon: "🥤", label: "Launch offer", url: new URL("/launch", origin).href },
    { icon: "⭐", label: "Google review", url: REVIEW_URL },
    { icon: "🏠", label: "Home page", url: new URL("/", origin).href },
  ];
}

function NewCodeForm({ origin }: { origin: string }) {
  const [state, submit] = useActionState(addQrCode, EMPTY_FORM_STATE);
  const labelRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);

  return (
    <section
      aria-label="New QR code"
      className="rounded-3xl border-2 border-accent/50 bg-accent/[0.05] p-4 sm:p-5"
    >
      <h2 className="font-display text-lg font-extrabold tracking-tight lowercase">
        <span aria-hidden className="mr-1.5">✨</span>Make a QR code
      </h2>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {presets(origin).map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              // The form stays uncontrolled so React resets it after a
              // successful Generate; presets just write into it.
              if (labelRef.current) labelRef.current.value = preset.label;
              if (urlRef.current) urlRef.current.value = preset.url;
              labelRef.current?.focus();
            }}
            className="flex items-center gap-1.5 rounded-full border-2 border-dashed border-white/15 px-3 py-1 text-xs font-semibold text-muted transition-colors hover:border-accent/60 hover:text-foreground"
          >
            <span aria-hidden>{preset.icon}</span>
            {preset.label}
          </button>
        ))}
      </div>

      <form action={submit} className="mt-3 flex flex-wrap items-center gap-2">
        <input
          ref={labelRef}
          name="label"
          placeholder="What's it for — e.g. Table 4, Instagram bio"
          aria-label="Label"
          className={`${FIELD} min-w-0 flex-1 basis-48`}
        />
        <input
          ref={urlRef}
          name="targetUrl"
          placeholder="https://…"
          aria-label="Destination URL"
          inputMode="url"
          className={`${FIELD} min-w-0 flex-[1.4] basis-56`}
        />
        <SubmitButton variant="primary" size="auto">
          Generate
        </SubmitButton>
      </form>
      <Alert message={state.error} />
    </section>
  );
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // Clipboard access can be denied by the browser; the link is
          // already on screen to select by hand, so there is nothing more
          // useful to do than say nothing went out.
        }
      }}
      className={ACTION}
    >
      {copied ? "✅ Copied" : "🔗 Copy link"}
    </button>
  );
}

const ACTION =
  "flex flex-1 items-center justify-center gap-1 rounded-xl border-2 border-white/10 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-muted transition-colors hover:border-white/25 hover:text-foreground";

/** Labels are typed by staff, so they are escaped before going into the print page. */
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * A table card: the code large, the label under it, ready for an A6 stand or
 * a sticker. Same pop-up-and-print approach as the receipt.
 */
function printCard(row: QrCodeRow, svg: string) {
  const win = window.open("", "_blank", "width=480,height=640");
  if (!win) return;
  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(row.label || "QR code")}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: system-ui, sans-serif; color: #33210e; display: flex; justify-content: center; padding: 24px; }
    .card { width: 100%; max-width: 360px; text-align: center; border: 3px solid #33210e; border-radius: 24px; padding: 28px 24px; background: #feebbf; }
    .shop { font-size: 14px; font-weight: 800; letter-spacing: 3px; text-transform: uppercase; }
    .label { margin-top: 6px; font-size: 26px; font-weight: 800; }
    .code { margin: 18px auto 0; width: 240px; background: #fff; padding: 10px; border-radius: 16px; border: 3px solid #33210e; }
    .code svg { width: 100%; height: auto; display: block; }
    .hint { margin-top: 14px; font-size: 14px; font-weight: 700; }
    @media print { @page { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="shop">Cafe Delights</div>
    <div class="label">${escapeHtml(row.label || "Scan me")}</div>
    <div class="code">${svg}</div>
    <div class="hint">Point your camera here 📷</div>
  </div>
</body>
</html>`);
  win.document.close();
  win.focus();
  win.print();
  win.onafterprint = () => win.close();
}

function hostOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
}

/** One bar per device type — a single magnitude, so one colour throughout. */
function DeviceBreakdown({ counts }: { counts: Record<ScanDevice, number> }) {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  if (total === 0) {
    return <p className="text-xs text-muted/70">No scans yet.</p>;
  }

  return (
    <ul className="flex flex-col gap-1.5">
      {(Object.keys(DEVICE_LABELS) as ScanDevice[])
        .filter((device) => counts[device] > 0)
        .sort((a, b) => counts[b] - counts[a])
        .map((device) => {
          const share = Math.round((counts[device] / total) * 100);
          return (
            <li key={device} className="flex items-center gap-2 text-xs">
              <span className="w-20 shrink-0 text-muted">
                <span aria-hidden>{DEVICE_ICONS[device]} </span>
                {DEVICE_LABELS[device]}
              </span>
              <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                <span
                  className="block h-full rounded-full bg-accent"
                  style={{ width: `${Math.max(share, 3)}%` }}
                />
              </span>
              <span className="w-16 shrink-0 text-right font-semibold tabular-nums">
                {counts[device]} <span className="font-normal text-muted">· {share}%</span>
              </span>
            </li>
          );
        })}
    </ul>
  );
}

function Details({ row }: { row: QrCodeRow }) {
  const [deleteState, remove] = useActionState(removeQrCode, EMPTY_FORM_STATE);

  return (
    <div className="flex flex-col gap-4 border-t-2 border-white/10 p-4">
      <div>
        <p className="mb-2 text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">
          Devices
        </p>
        <DeviceBreakdown counts={row.deviceCounts} />
      </div>

      {row.recentScans.length > 0 && (
        <div>
          <p className="mb-2 text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">
            Recent scans
          </p>
          <ul className="flex flex-col gap-1 text-[0.7rem] text-muted/80">
            {row.recentScans.map((scan, index) => (
              <li key={index} className="flex flex-wrap gap-x-2">
                <span aria-hidden>{DEVICE_ICONS[scan.device]}</span>
                <span className="tabular-nums">{scan.atLabel}</span>
                {scan.country && <span>· {scan.country}</span>}
                {scan.referrer && (
                  <span className="min-w-0 truncate">· from {scan.referrer}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <p className="mb-1.5 text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">
          Printed link
        </p>
        <code className="block truncate rounded-xl border-2 border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs">
          {row.redirectUrl}
        </code>
        <p className="mt-1.5 text-[0.7rem] text-muted/60">
          Scans go through this link so they can be counted, then on to the
          destination.
        </p>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.7rem] text-muted/60">
          Made by {row.createdByLabel} · {row.createdLabel}
        </p>
        <form action={remove}>
          <input type="hidden" name="id" value={row.id} />
          <SubmitButton variant="danger" size="auto" label={`Delete ${row.label}`}>
            Delete
          </SubmitButton>
        </form>
      </div>
      <Alert message={deleteState.error} />
    </div>
  );
}

function CodeCard({ row, svg }: { row: QrCodeRow; svg: string }) {
  const [open, setOpen] = useState(false);
  const downloadHref = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  return (
    <li className="flex flex-col rounded-3xl border-2 border-white/10 bg-white/[0.03] transition-colors hover:border-white/20">
      <div className="flex gap-4 p-4">
        <div
          // Generated entirely by the `qrcode` library from a URL this app
          // built itself — nothing here comes from unescaped user input.
          // The library omits a `width`/`height` attribute on the `<svg>` it
          // returns, so the child selector is what makes it fill this box
          // instead of falling back to the UA's default replaced-element size.
          dangerouslySetInnerHTML={{ __html: svg }}
          className="size-28 shrink-0 overflow-hidden rounded-2xl border-2 border-accent bg-white p-1.5 [&>svg]:h-auto [&>svg]:w-full"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="truncate font-display text-lg leading-tight font-extrabold">
            {row.label}
          </h3>
          <a
            href={row.targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 truncate text-xs text-muted hover:text-foreground hover:underline"
          >
            → {hostOf(row.targetUrl)}
          </a>

          <p className="mt-auto pt-2 font-display text-3xl leading-none font-extrabold tabular-nums">
            {row.scanCount}
            <span className="ml-1.5 font-sans text-xs font-semibold text-muted">
              scan{row.scanCount === 1 ? "" : "s"}
            </span>
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[0.65rem] font-bold">
            <span
              className={`rounded-full px-2 py-0.5 ${
                row.scansToday > 0 ? "bg-emerald-400/15 text-emerald-300" : "bg-white/[0.06] text-muted"
              }`}
            >
              {row.scansToday} today
            </span>
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-muted">
              {row.scansLast7Days} this week
            </span>
          </div>
        </div>
      </div>

      <p className="px-4 text-[0.7rem] text-muted/60">
        {row.lastScanLabel ? `Last scanned ${row.lastScanLabel}` : "Not scanned yet"}
      </p>

      <div className="mt-3 flex gap-1.5 px-4 pb-4">
        <CopyButton value={row.redirectUrl} />
        <a href={downloadHref} download={`${row.label || "qr-code"}.svg`} className={ACTION}>
          ⬇️ SVG
        </a>
        <button type="button" onClick={() => printCard(row, svg)} className={ACTION}>
          🖨️ Print
        </button>
        <button
          type="button"
          onClick={() => setOpen((wasOpen) => !wasOpen)}
          aria-expanded={open}
          aria-label={open ? "Hide details" : "Show details"}
          className={`${ACTION} flex-none`}
        >
          <span aria-hidden className={`inline-block transition-transform ${open ? "rotate-90" : ""}`}>
            ›
          </span>
        </button>
      </div>

      {open && <Details row={row} />}
    </li>
  );
}

export default function QrList({
  rows,
  origin,
}: {
  rows: { row: QrCodeRow; svg: string }[];
  origin: string;
}) {
  return (
    <>
      <NewCodeForm origin={origin} />

      <section aria-label="QR codes" className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 className="font-display text-lg font-extrabold tracking-tight lowercase">
            <span aria-hidden className="mr-1.5">🔳</span>Your codes
          </h2>
          <p className="text-[0.7rem] text-muted/70">Tap › for devices and recent scans.</p>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-white/10 py-12 text-center">
            <p aria-hidden className="text-4xl">🔳</p>
            <p className="mt-3 text-sm text-muted">
              No QR codes yet — pick a preset above to make your first.
            </p>
          </div>
        ) : (
          <ul className="grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {rows.map(({ row, svg }) => (
              <CodeCard key={row.id} row={row} svg={svg} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
