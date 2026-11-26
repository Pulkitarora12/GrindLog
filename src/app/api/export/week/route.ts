import { NextRequest } from "next/server";
import { buildWeekMarkdown } from "@/lib/weekExport";
import { getTodayDateString } from "@/lib/dateUtils";
import { weekStartOf } from "@/lib/plan";

export const dynamic = "force-dynamic";

// GET /api/export/week?start=YYYY-MM-DD  (any day of the week; defaults to this week)
export async function GET(req: NextRequest) {
  const start = req.nextUrl.searchParams.get("start") || getTodayDateString();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || isNaN(Date.parse(start))) {
    return new Response("Invalid start date", { status: 400 });
  }
  const { filename, body } = await buildWeekMarkdown(weekStartOf(start));
  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
