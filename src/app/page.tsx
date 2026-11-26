import Link from "next/link";
import { getHeatmapData, getPlanStatus, getSeries, getTopics } from "./actions";
import { getTodayDateString, getYesterdayDateString } from "@/lib/dateUtils";
import Heatmap from "@/components/Heatmap";
import LogDayModal from "@/components/LogDayModal";
import PendingOffers from "@/components/PendingOffers";
import MissedHistory from "@/components/MissedHistory";
import { isAuthorized } from "@/lib/auth";
import {
  MIN_DAY_MINUTES,
  PLAN_DAYS,
  PLAN_SERIES_NAME,
  PLAN_START,
  diffDays,
  formatDayLabel,
  formatMinutes,
  targetFor,
} from "@/lib/plan";

export const revalidate = 0; // Disable static caching so data updates instantly

const card =
  "border border-gray-200 dark:border-gray-800 border-t-2 border-t-emerald-700 dark:border-t-emerald-500 bg-white dark:bg-slate-900 p-5 rounded-sm shadow-sm";
const cardLabel =
  "text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 block mb-1";
const bigNumber = "text-4xl font-bold tracking-tight font-serif text-gray-900 dark:text-gray-100";
const unit = "text-sm text-gray-500 dark:text-gray-400 font-medium";

export default async function DashboardPage() {
  const isAdmin = await isAuthorized();

  const [plan, heatmapData, series, topics] = await Promise.all([
    getPlanStatus(),
    getHeatmapData(),
    isAdmin ? getSeries() : Promise.resolve([]),
    isAdmin ? getTopics() : Promise.resolve([]),
  ]);

  // Active series, with the 365-day plan series first (it's the default everywhere).
  const activeSeries = series.filter((s) => !s.isEnded);
  const planSeries = activeSeries.find((s) => s.name === PLAN_SERIES_NAME);
  const seriesList = [
    ...(planSeries ? [planSeries] : []),
    ...activeSeries.filter((s) => s !== planSeries),
  ].map((s) => ({ id: s.id, name: s.name }));
  const topicList = topics.map((t) => ({ id: t.id, name: t.name }));

  const today = plan?.today ?? getTodayDateString();
  const ledger = plan?.ledger;
  const todayMinutes = plan?.todayMinutes ?? 0;
  const target = targetFor(today);
  const progress = Math.min(100, Math.round((todayMinutes / target) * 100));
  const minMet = todayMinutes >= MIN_DAY_MINUTES;

  return (
    <div className="space-y-6">
      <section className="border-b border-gray-200 dark:border-gray-800 pb-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h1 className="font-serif text-4xl font-bold tracking-tight text-gray-900 dark:text-gray-100 mb-2">
              Welcome to Pulkit&apos;s GrindLog
            </h1>
            <p className="text-gray-500 dark:text-gray-400 font-serif italic text-sm">
              365 days of daily learning, one day at a time.
            </p>
            {ledger && !ledger.started && (
              <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">{PLAN_SERIES_NAME}</span> starts{" "}
                {formatDayLabel(PLAN_START)} ·{" "}
                <strong>
                  {ledger.daysUntilStart} day{ledger.daysUntilStart === 1 ? "" : "s"} to go
                </strong>
              </p>
            )}
          </div>

          {isAdmin && (
            <div className="shrink-0">
              <LogDayModal
                seriesList={seriesList}
                topics={topicList}
                todayStr={getTodayDateString()}
                yesterdayStr={getYesterdayDateString()}
                defaultSeriesId={planSeries?.id ?? ""}
                dimmed={minMet}
              />
            </div>
          )}
        </div>

        {/* 365-day plan */}
        {ledger && ledger.started && (
          <div className="space-y-4 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className={card}>
                <span className={cardLabel}>Day</span>
                <div className="flex items-baseline gap-2">
                  <span className={`${bigNumber} text-emerald-800 dark:text-emerald-400`}>
                    {ledger.dayNumber ?? PLAN_DAYS}
                  </span>
                  <span className={unit}>/ {PLAN_DAYS}</span>
                </div>
                <span className="text-xs text-gray-400">{Math.max(0, PLAN_DAYS - (ledger.dayNumber ?? PLAN_DAYS))} days left</span>
              </div>

              <div className={card}>
                <span className={cardLabel}>Today</span>
                <div className="flex items-baseline gap-2">
                  <span className={bigNumber}>{formatMinutes(todayMinutes)}</span>
                  <span className={unit}>/ {formatMinutes(target)}</span>
                </div>
                <div className="mt-2 h-1.5 w-full bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${minMet ? "bg-emerald-600" : "bg-amber-500"}`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <span className={`text-xs ${minMet ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
                  {minMet ? "Day counted" : `${formatMinutes(MIN_DAY_MINUTES - todayMinutes)} until the day counts`}
                </span>
              </div>

              <MissedHistory
                history={ledger.history}
                owedMinutes={ledger.owedMinutes}
                debtMinutes={ledger.debtMinutes}
                className={`${card} hover:shadow-md transition-shadow ${ledger.missedDays.length > 0 ? "border-t-amber-600 dark:border-t-amber-500" : ""}`}
              >
                <span className={cardLabel}>Days missed</span>
                <div className="flex items-baseline gap-2">
                  <span className={bigNumber}>{ledger.missedDays.length}</span>
                  <span className={unit}>of {Math.max(0, (ledger.dayNumber ?? PLAN_DAYS) - 1)}</span>
                </div>
                <span className="text-xs text-gray-400">
                  {ledger.countedDays} days counted · click for history
                </span>
              </MissedHistory>

              <MissedHistory
                history={ledger.history}
                owedMinutes={ledger.owedMinutes}
                debtMinutes={ledger.debtMinutes}
                className={`${card} hover:shadow-md transition-shadow ${ledger.owedMinutes > 0 ? "border-t-red-600 dark:border-t-red-500" : ""}`}
              >
                <span className={cardLabel}>Owed</span>
                <div className="flex items-baseline gap-2">
                  <span className={bigNumber}>{formatMinutes(ledger.owedMinutes)}</span>
                </div>
                <span className="text-xs text-gray-400">
                  Debt {formatMinutes(ledger.debtMinutes)} · {ledger.openMakeups.length} open makeup
                  {ledger.openMakeups.length === 1 ? "" : "s"}
                </span>
              </MissedHistory>
            </div>

            {ledger.openMakeups.length > 0 && (
              <div className="border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/10 rounded-sm p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-400 mb-2">
                  Open makeups: clear before the due date or each becomes 7h of debt
                </h3>
                <ul className="space-y-1 text-sm text-gray-700 dark:text-gray-300">
                  {ledger.openMakeups.map((m) => {
                    const left = diffDays(m.dueDate, today);
                    return (
                      <li key={m.missedDate} className="flex flex-wrap justify-between gap-2">
                        <span>
                          Missed <Link href={`/day/${m.missedDate}`} className="underline">{m.missedDate}</Link>:{" "}
                          <strong>{formatMinutes(m.remaining)}</strong> left
                        </span>
                        <span className={left <= 1 ? "text-red-700 dark:text-red-400 font-semibold" : "text-gray-500"}>
                          due {m.dueDate} ({left === 0 ? "today" : `${left} day${left === 1 ? "" : "s"} left`})
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {isAdmin && plan && <PendingOffers offers={plan.offers} />}
          </div>
        )}

        {/* Overall stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className={card}>
            <span className={cardLabel}>Current Streak</span>
            <div className="flex items-baseline gap-2">
              <span className={`${bigNumber} text-emerald-800 dark:text-emerald-400`}>{plan?.streak ?? 0}</span>
              <span className={unit}>days in a row</span>
            </div>
          </div>
          <div className={card}>
            <span className={cardLabel}>{ledger?.started ? "Hours since Day 1" : "Total Days Logged"}</span>
            <div className="flex items-baseline gap-2">
              <span className={bigNumber}>
                {ledger?.started ? (ledger.totalMinutes / 60).toFixed(1) : plan?.totalDays ?? 0}
              </span>
              <span className={unit}>{ledger?.started ? "hours" : "days tracked"}</span>
            </div>
          </div>
          <div className={card}>
            <span className={cardLabel}>Total Entries</span>
            <div className="flex items-baseline gap-2">
              <span className={bigNumber}>{plan?.totalEntries ?? 0}</span>
              <span className={unit}>things done</span>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-xl font-bold text-gray-900 dark:text-gray-100">
          Consistency Heatmap
        </h2>
        <Heatmap
          data={heatmapData}
          isAdmin={isAdmin}
          editOptions={
            isAdmin
              ? {
                  topics: topicList,
                  seriesList,
                  loggableDates: [getTodayDateString(), getYesterdayDateString()],
                }
              : undefined
          }
        />
      </section>
    </div>
  );
}
