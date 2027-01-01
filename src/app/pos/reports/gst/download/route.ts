import type { NextRequest } from "next/server";

import { requireSection } from "@/lib/auth/session";
import {
  buildGstReport,
  gstCsv,
  gstFileName,
  isGstFile,
  readGstPeriod,
} from "@/lib/shop/gst";
import { getOrdersBetween } from "@/lib/shop/orders";

/** `GET /pos/reports/gst/download?file=summary|bills&span=…&month=…` */
export async function GET(request: NextRequest) {
  await requireSection("/pos/reports");

  const params = request.nextUrl.searchParams;
  const file = params.get("file");
  if (!isGstFile(file)) return new Response("Not found", { status: 404 });

  const period = readGstPeriod(params.get("span"), params.get("month"));
  const report = buildGstReport(period, await getOrdersBetween(period.from, period.to));

  return new Response(gstCsv(report, file), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${gstFileName(period, file)}"`,
      // The shop's takings. A later void changes them too, so never reuse one.
      "Cache-Control": "private, no-store",
    },
  });
}
