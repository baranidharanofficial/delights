import { headers } from "next/headers";
import QRCode from "qrcode";

import { resolveOrigin } from "@/lib/auth/config";
import { requireSection } from "@/lib/auth/session";
import { businessDate, formatDayMonth, formatIstTime } from "@/lib/shop/dates";
import { listQrCodes, type QrCode } from "@/lib/shop/qr-codes";

import QrList, { type QrCodeRow } from "./qr-list";

import PosShell from "../shell";

function stamp(epochMs: number): string {
  return `${formatDayMonth(businessDate(new Date(epochMs)))} · ${formatIstTime(epochMs)}`;
}

function toRow(code: QrCode, redirectUrl: string): QrCodeRow {
  return {
    id: code.id,
    label: code.label,
    targetUrl: code.targetUrl,
    redirectUrl,
    createdLabel: stamp(code.createdAtMs),
    createdByLabel: code.createdBy?.name ?? code.createdBy?.email ?? "someone",
    scanCount: code.scanCount,
    lastScanLabel: code.lastScanAtMs === null ? null : stamp(code.lastScanAtMs),
    scansToday: code.scansToday,
    scansLast7Days: code.scansLast7Days,
    deviceCounts: code.deviceCounts,
    recentScans: code.recentScans.map((scan) => ({
      atLabel: stamp(scan.atMs),
      device: scan.device,
      referrer: scan.referrer,
      country: scan.country,
    })),
  };
}

export default async function QrCodesPage() {
  const user = await requireSection("/pos/qr");

  const [codes, headerList] = await Promise.all([listQrCodes(), headers()]);

  const origin = resolveOrigin(
    `${headerList.get("x-forwarded-proto") ?? "https"}://${headerList.get("host") ?? "localhost:3000"}`,
  );

  const rows = await Promise.all(
    codes.map(async (code) => {
      const redirectUrl = new URL(`/r/${code.id}`, origin).href;
      const svg = await QRCode.toString(redirectUrl, {
        type: "svg",
        margin: 1,
        color: { dark: "#33210e", light: "#ffffff" },
      });
      return { row: toRow(code, redirectUrl), svg };
    }),
  );

  const totalScans = codes.reduce((sum, code) => sum + code.scanCount, 0);
  const scansToday = codes.reduce((sum, code) => sum + code.scansToday, 0);

  return (
    <PosShell user={user} current="/pos/qr" subtitle="QR codes">
      <div className="flex flex-col gap-6 px-4 pb-8 sm:px-6">
        <section
          aria-label="Totals"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <Tile icon="🔳" label="Codes" value={String(codes.length)} />
          <Tile icon="📊" label="Total scans" value={String(totalScans)} />
          <Tile icon="☀️" label="Scanned today" value={String(scansToday)} />
          <Tile
            icon="📅"
            label="This week"
            value={String(codes.reduce((sum, code) => sum + code.scansLast7Days, 0))}
          />
        </section>

        <QrList rows={rows} origin={origin} />
      </div>
    </PosShell>
  );
}

function Tile({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="rounded-2xl border-2 border-white/10 bg-white/[0.03] px-4 py-3.5">
      <p className="flex items-center gap-1.5 text-[0.65rem] font-bold tracking-wider text-muted/70 uppercase">
        <span aria-hidden className="text-sm">{icon}</span>
        {label}
      </p>
      <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">{value}</p>
    </div>
  );
}
