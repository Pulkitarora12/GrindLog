import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDayDetail, getSeries, getTopics } from "@/app/actions";
import { isAuthorized } from "@/lib/auth";
import { getTodayDateString, getYesterdayDateString } from "@/lib/dateUtils";
import {
  MIN_DAY_MINUTES,
  PLAN_START,
  addDays,
  formatDayLabel,
  formatMinutes,
  planDayNumber,
  targetFor,
} from "@/lib/plan";
import DayEntriesClient from "./DayEntriesClient";

export const revalidate = 0;

interface DayPageProps {
  params: Promise<{ date: string }>;
}

const isDateKey = (k: string) => /^\d{4}-\d{2}-\d{2}$/.test(k) && !isNaN(Date.parse(k));

export async function generateMetadata({ params }: DayPageProps): Promise<Metadata> {
  const { date } = await params;
  if (!isDateKey(date)) return {};
  const n = planDayNumber(date);
  return {
    title: `${n ? `Day ${n} · ` : ""}${formatDayLabel(date)} | GrindLog`,
    description: "What Pulkit learned this day.",
  };
}

export default async function DayPage({ params }: DayPageProps) {
  const { date } = await params;
  if (!isDateKey(date)) notFound();

  const today = getTodayDateString();
  const isAdmin = await isAuthorized();
  const [detail, topics, series] = await Promise.all([
    getDayDetail(date),
    isAdmin ? getTopics() : Promise.resolve([]),
    isAdmin ? getSeries() : Promise.resolve([]),
  ]);
  if (!detail) notFound();

  const total = detail.entries.reduce((n, e) => n + e.minutes, 0);
  const dayNumber = planDayNumber(date);
  const target = targetFor(date);

  let status: { label: string; tone: string };
  if (date > today) status = { label: "Future", tone: "text-gray-400" };
  else if (date < PLAN_START) status = { label: "Before the plan", tone: "text-gray-500" };
  else if (total >= MIN_DAY_MINUTES) status = { label: "Counted", tone: "text-emerald-700 dark:text-emerald-400" };
  else if (date === today) status = { label: "In progress", tone: "text-amber-700 dark:text-amber-400" };
  else status = { label: "Missed", tone: "text-red-700 dark:text-red-400" };

  const editOptions = isAdmin
    ? {
        topics: topics.map((t) => ({ id: t.id, name: t.name })),
        seriesList: series.filter((s) => !s.isEnded).map((s) => ({ id: s.id, name: s.name })),
        loggableDates: [today, getYesterdayDateString()],
      }
    : undefined;

  const prev = addDays(date, -1);
  const next = addDays(date, 1);

  return (
    <article className="max-w-3xl mx-auto space-y-6">
      <div className="flex justify-between text-xs font-semibold text-gray-500 dark:text-gray-400">
        <Link href={`/day/${prev}`} className="hover:text-gray-900 dark:hover:text-gray-100">
          ← {prev}
        </Link>
        {next <= today && (
          <Link href={`/day/${next}`} className="hover:text-gray-900 dark:hover:text-gray-100">
            {next} →
          </Link>
        )}
      </div>

      <header className="border-b border-gray-200 dark:border-gray-800 pb-5">
        {dayNumber && (
          <p className="font-serif italic font-bold text-emerald-800 dark:text-emerald-400 text-sm mb-1">
            Day {dayNumber} of 365
          </p>
        )}
        <h1 className="font-serif text-3xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
          {formatDayLabel(date)}
        </h1>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-600 dark:text-gray-300">
          <span>
            <strong>{formatMinutes(total)}</strong> logged
            {date >= PLAN_START && <> · target {formatMinutes(target)}</>}
          </span>
          <span className={`font-semibold ${status.tone}`}>{status.label}</span>
          {detail.appliedToDebt > 0 && (
            <span className="text-amber-700 dark:text-amber-400">
              {formatMinutes(detail.appliedToDebt)} applied to makeups/debt
            </span>
          )}
        </div>
      </header>

      {detail.entries.length === 0 ? (
        <p className="text-center py-16 border border-dashed border-gray-200 dark:border-gray-800 rounded-sm text-gray-400 dark:text-gray-500 font-serif italic">
          Nothing logged this day.
        </p>
      ) : (
        <div className="border border-gray-200 dark:border-gray-800 bg-white dark:bg-slate-900 p-5 rounded-sm">
          <DayEntriesClient entries={detail.entries} editOptions={editOptions} />
        </div>
      )}
    </article>
  );
}
