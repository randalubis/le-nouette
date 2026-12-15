import { NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { getState } from "@/lib/db/get-state";
import { datasetKeys, datasetTable, datasets, exportFilename, parseDateParam, safeText } from "@/lib/export";
import { jakartaNow } from "@/lib/domain/schedule";
import { exportAuthError } from "@/lib/export-guard";
import { FOUNDER_SESSION_COOKIE } from "@/lib/founder-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const denied = exportAuthError(request.cookies.get(FOUNDER_SESSION_COOKIE)?.value);
  if (denied) return denied;
  const from = parseDateParam(request.nextUrl.searchParams.get("from")), to = parseDateParam(request.nextUrl.searchParams.get("to"));
  const state = await getState();
  const workbook = new ExcelJS.Workbook();
  for (const key of datasetKeys) {
    const sheet = workbook.addWorksheet(datasets[key].sheet);
    const [header, ...rows] = datasetTable(key, state, from, to);
    sheet.addRow(header).font = { bold: true };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    rows.forEach((row) => sheet.addRow(row.map((cell) => safeText(cell))));
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${exportFilename("all", jakartaNow(new Date()).date, "xlsx", from, to)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
