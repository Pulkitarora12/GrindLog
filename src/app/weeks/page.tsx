import type { Metadata } from "next";
import Link from "next/link";
import { getWeeksOverview } from "@/app/actions";
import { isAuthorized } from "@/lib/auth";
import Markdown from "@/components/Markdown";
import { PLAN_START, formatDayLabel, formatMinutes, planWeekNumber } from "@/lib/plan";
import WeeklyReviewForm from "./WeeklyReviewForm";

export const revalidate = 0;
export const metadata: Metadata = { title: "Weekly reviews | GrindLog" };

const range = (start: string, end: string) =>
  `${formatDayLabel(start, { weekday: undefined, year: undefined, month: "short" })} – ${formatDayLabel(end, {
    weekday: undefined,
    month: "short",
  })}`;

export default async function WeeksPage() {
  const [weeks, isAdmin] = await Promise.all([getWeeksOverview(), isAuthorized()]);
  const reviewed = weeks.filter((w) => w.review);
  const avg = reviewed.length
    ? (reviewed.reduce((n, w) => n + w.review!.rating, 0) / reviewed.length).toFixed(1)
    : null;

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <header className="border-b border-gray-200 dark:border-gray-800 pb-5">
        <h1 className="font-serif text-3xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
          Weekly reviews
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 font-serif italic mt-1">
          Every Sunday: export the week, get questioned, get a verdict, record it here.
          {avg && <> Average rating so far: <strong>{avg}/10</strong>.</>}
        </p>
      </header>

      {weeks.length === 0 && (
        <p className="text-center py-16 border border-dashed border-gray-200 dark:border-gray-800 rounded-sm text-gray-400 font-serif italic">
          Week 1 starts {formatDayLabel(PLAN_START)}.
        </p>
      )}

      {weeks.map((w) => (
        <section
          key={w.weekStart}
          className="border border-gray-200 dark:border-gray-800 bg-white dark:bg-slate-900 rounded-sm p-5 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-bold text-gray-900 dark:text-gray-100">
                Week {planWeekNumber(w.weekStart)}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">{range(w.weekStart, w.weekEnd)}</p>
            </div>
            {w.review ? (
              <span className="font-serif text-3xl font-bold text-emerald-800 dark:text-emerald-400">
                {w.review.rating}
                <span className="text-sm text-gray-400">/10</span>
              </span>
            ) : (
              <span className="text-xs italic text-gray-400">No review yet</span>
            )}
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-600 dark:text-gray-300">
            <span>
              <strong>{formatMinutes(w.totalMinutes)}</strong> total
            </span>
            <span>
              <strong>{w.countedDays}</strong>/{w.planDays} days counted
            </span>
            {w.missedDays > 0 && (
              <span className="text-red-700 dark:text-red-400">
                <strong>{w.missedDays}</strong> missed
              </span>
            )}
            <a
              href={`/api/export/week?start=${w.weekStart}`}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline self-center"
            >
              Download week (.md)
            </a>
            <Link
              href={`/day/${w.weekStart < PLAN_START ? PLAN_START : w.weekStart}`}
              className="text-xs font-semibold text-gray-500 hover:underline self-center"
            >
              Open days →
            </Link>
          </div>

          {w.review && (
            <div className="border-t border-gray-100 dark:border-gray-800 pt-4">
              <Markdown>{w.review.review}</Markdown>
            </div>
          )}

          {isAdmin && <WeeklyReviewForm weekStart={w.weekStart} existing={w.review} />}
        </section>
      ))}
    </div>
  );
}
