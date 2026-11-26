import { getWeekData } from "@/app/actions";
import {
  MIN_DAY_MINUTES,
  PLAN_START,
  addDays,
  formatMinutes,
  planDayNumber,
  planWeekNumber,
  targetFor,
} from "@/lib/plan";
import { entryTypeLabel } from "@/lib/types";
import { getTodayDateString } from "@/lib/dateUtils";

const shortDay = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** Markdown export of one Monday-Sunday week, meant to be pasted into the weekly review chat. */
export async function buildWeekMarkdown(weekStartKey: string): Promise<{ filename: string; body: string }> {
  const { start, end, entries, review, ledger, paymentsByDay } = await getWeekData(weekStartKey);
  const today = getTodayDateString();
  const week = planWeekNumber(start);

  const byDay = new Map<string, typeof entries>();
  for (const e of entries) {
    if (!byDay.has(e.date)) byDay.set(e.date, []);
    byDay.get(e.date)!.push(e);
  }

  const lines: string[] = [];
  lines.push(`# GrindLog: Week ${week} (${shortDay(start)} to ${shortDay(end)} ${end.slice(0, 4)})`);
  lines.push("");

  let total = 0;
  let counted = 0;
  let hitTarget = 0;
  const missed: string[] = [];
  const rows: string[] = [];
  const topicMinutes: Record<string, number> = {};

  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i);
    const dayEntries = byDay.get(d) ?? [];
    const mins = dayEntries.reduce((n, e) => n + e.minutes, 0);
    const inPlan = d >= PLAN_START;
    let status = "";
    if (!inPlan) status = "before plan";
    else if (d > today) status = "upcoming";
    else if (mins >= MIN_DAY_MINUTES) status = mins >= targetFor(d) ? "counted, target hit" : "counted";
    else status = d === today ? "in progress" : "MISSED";

    if (inPlan && d <= today) {
      total += mins;
      if (mins >= MIN_DAY_MINUTES) counted++;
      if (mins >= targetFor(d)) hitTarget++;
      if (mins < MIN_DAY_MINUTES && d < today) missed.push(d);
    }
    for (const e of dayEntries) {
      const t = e.topicName ?? "No topic";
      topicMinutes[t] = (topicMinutes[t] ?? 0) + e.minutes;
    }
    const topics = Array.from(new Set(dayEntries.map((e) => e.topicName).filter(Boolean))).join(", ");
    const paid = paymentsByDay[d] ? formatMinutes(paymentsByDay[d]) : "";
    rows.push(
      `| ${d} | ${shortDay(d).split(",")[0]} | ${planDayNumber(d) ?? "-"} | ${formatMinutes(mins)} | ${formatMinutes(targetFor(d))} | ${status} | ${paid} | ${topics} |`
    );
  }

  lines.push("## Summary");
  lines.push(`- Total time: ${formatMinutes(total)}`);
  lines.push(`- Days counted (>= 1h): ${counted}`);
  lines.push(`- Days that hit the target (3h weekday / 6h weekend): ${hitTarget}`);
  lines.push(`- Days missed: ${missed.length}${missed.length ? ` (${missed.join(", ")})` : ""}`);
  const topicSummary = Object.entries(topicMinutes)
    .sort((a, b) => b[1] - a[1])
    .map(([t, m]) => `${t} ${formatMinutes(m)}`)
    .join(", ");
  if (topicSummary) lines.push(`- Time by topic: ${topicSummary}`);
  lines.push(`- Plan status as of ${today}: ${ledger.missedDays.length} days missed overall, owed ${formatMinutes(ledger.owedMinutes)} (debt ${formatMinutes(ledger.debtMinutes)}, ${ledger.openMakeups.length} open makeups${
    ledger.openMakeups.length
      ? `: ${ledger.openMakeups.map((m) => `${formatMinutes(m.remaining)} due ${m.dueDate}`).join("; ")}`
      : ""
  })`);
  lines.push("");
  lines.push("## Days");
  lines.push("| Date | Day | Plan day | Time | Target | Status | Applied to debt | Topics |");
  lines.push("|---|---|---|---|---|---|---|---|");
  lines.push(...rows);
  lines.push("");

  lines.push("## Entries and notes");
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i);
    const dayEntries = byDay.get(d);
    if (!dayEntries?.length) continue;
    const n = planDayNumber(d);
    const mins = dayEntries.reduce((acc, e) => acc + e.minutes, 0);
    lines.push("");
    lines.push(`### ${shortDay(d)}${n ? ` (Day ${n})` : ""}: ${formatMinutes(mins)}`);
    for (const e of dayEntries) {
      const meta = [e.topicName, entryTypeLabel(e.type), formatMinutes(e.minutes), e.seriesName]
        .filter(Boolean)
        .join(" · ");
      lines.push("");
      lines.push(`**${e.text}** (${meta})${e.link ? ` ${e.link}` : ""}${e.images.length ? ` [${e.images.length} photo(s)]` : ""}`);
      if (e.notes) {
        lines.push("");
        lines.push(e.notes.split("\n").map((l) => `> ${l}`).join("\n"));
      }
    }
  }

  if (review) {
    lines.push("");
    lines.push("## Saved weekly review");
    lines.push(`Rating: ${review.rating}/10`);
    lines.push("");
    lines.push(review.review);
  }

  return { filename: `grindlog-week-${week}-${start}.md`, body: lines.join("\n") + "\n" };
}
