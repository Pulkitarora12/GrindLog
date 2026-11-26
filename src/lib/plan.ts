// Rules of the 365-day plan and the pure logic behind them.
// Everything works on "YYYY-MM-DD" day keys (IST calendar days) so it can be
// unit-tested and used on both server and client.

export const PLAN_START = "2026-12-01";
export const PLAN_DAYS = 365;
/** The series every plan entry belongs to by default. */
export const PLAN_SERIES_NAME = "365 Days of Code";

/** A day counts once this many minutes are logged. */
export const MIN_DAY_MINUTES = 60;
/** Daily targets (goal only, never creates debt). */
export const TARGET_WEEKDAY_MINUTES = 180;
export const TARGET_WEEKEND_MINUTES = 360;
/** Only minutes above this threshold can be applied to makeups / debt. */
export const SURPLUS_THRESHOLD_WEEKDAY = 60;
export const SURPLUS_THRESHOLD_WEEKEND = 180;
/** A missed day creates a makeup of this size, due within MAKEUP_WINDOW_DAYS. */
export const MAKEUP_MINUTES = 180;
export const MAKEUP_WINDOW_DAYS = 7;
/** An unpaid makeup turns into this much debt. Debt never grows further. */
export const DEBT_MINUTES = 420;

// ---------- date helpers ----------

const toUTC = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUTC = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (key: string, n: number) => fromUTC(toUTC(key) + n * 86400000);
export const diffDays = (a: string, b: string) => Math.round((toUTC(a) - toUTC(b)) / 86400000);
/** 0 = Monday ... 6 = Sunday */
export const weekdayIndex = (key: string) => (new Date(toUTC(key)).getUTCDay() + 6) % 7;
export const isWeekend = (key: string) => weekdayIndex(key) >= 5;
export const weekStartOf = (key: string) => addDays(key, -weekdayIndex(key));
export const PLAN_END = addDays(PLAN_START, PLAN_DAYS - 1);

export const targetFor = (key: string) =>
  isWeekend(key) ? TARGET_WEEKEND_MINUTES : TARGET_WEEKDAY_MINUTES;
export const surplusThresholdFor = (key: string) =>
  isWeekend(key) ? SURPLUS_THRESHOLD_WEEKEND : SURPLUS_THRESHOLD_WEEKDAY;
/** Minutes of a day that may be applied to makeups / debt. */
export const surplusOf = (key: string, minutes: number) =>
  Math.max(0, minutes - surplusThresholdFor(key));

/** 1-based plan day number, or null outside the plan. */
export const planDayNumber = (key: string, start: string = PLAN_START) => {
  const n = diffDays(key, start) + 1;
  return n >= 1 && n <= PLAN_DAYS ? n : null;
};
/** 1-based plan week number (weeks run Monday-Sunday; week 1 contains PLAN_START). */
export const planWeekNumber = (key: string) =>
  Math.floor(diffDays(weekStartOf(key), weekStartOf(PLAN_START)) / 7) + 1;

export const formatMinutes = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
};

export const formatDayLabel = (key: string, opts: Intl.DateTimeFormatOptions = {}) =>
  new Date(toUTC(key)).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
    ...opts,
  });

// ---------- ledger ----------

export interface OpenMakeup {
  missedDate: string;
  dueDate: string;
  remaining: number;
}

export interface LedgerInput {
  minutesByDay: Record<string, number>;
  /** Minutes applied to makeups/debt, keyed by the day whose surplus paid them. */
  paymentsByDay: Record<string, number>;
  today: string;
  /** Override the plan start (used only by the demo preview). */
  planStart?: string;
}

export interface PaymentRecord {
  /** Day whose surplus paid this. */
  on: string;
  minutes: number;
}

/** Full story of one missed day: its makeup, payments, and debt if it expired. */
export interface MissedDayRecord {
  date: string;
  minutesLogged: number;
  dueDate: string;
  makeupPayments: PaymentRecord[];
  /** Set when the makeup wasn't cleared in time (the due date it expired on). */
  convertedToDebtOn: string | null;
  debtPayments: PaymentRecord[];
  status: "makeup-open" | "makeup-cleared" | "debt-open" | "debt-cleared";
  /** Minutes still owed for this day. */
  remaining: number;
  /** Day the last minute was paid (cleared states only). */
  clearedOn: string | null;
}

export interface Ledger {
  started: boolean;
  dayNumber: number | null;
  daysUntilStart: number;
  missedDays: string[];
  openMakeups: OpenMakeup[];
  debtMinutes: number;
  /** Total still owed: open makeups + debt. */
  owedMinutes: number;
  /** Missed days not yet paid back (open makeups + unpaid debts). */
  unresolvedMissed: number;
  makeupsCleared: number;
  makeupsConvertedToDebt: number;
  /** Every missed day with how it was (or wasn't) paid back, oldest first. */
  history: MissedDayRecord[];
  /** Payment minutes that actually counted, per day (capped by that day's surplus). */
  effectivePayments: Record<string, number>;
  totalMinutes: number;
  countedDays: number;
}

/**
 * Replays the plan day by day:
 * - payments made from day d's surplus clear the oldest open makeup first, then the
 *   oldest debt;
 * - a finished day (< today) under MIN_DAY_MINUTES becomes a missed day with a makeup
 *   due within MAKEUP_WINDOW_DAYS;
 * - a makeup still open after its due date becomes DEBT_MINUTES of debt.
 */
export function computeLedger({
  minutesByDay,
  paymentsByDay,
  today,
  planStart = PLAN_START,
}: LedgerInput): Ledger {
  const planEnd = addDays(planStart, PLAN_DAYS - 1);
  const started = today >= planStart;
  const lastDay = today > planEnd ? planEnd : today;

  const history: MissedDayRecord[] = [];
  let totalMinutes = 0;
  let countedDays = 0;
  const effectivePayments: Record<string, number> = {};

  const openMakeupRecords = () => history.filter((h) => h.status === "makeup-open");
  const openDebtRecords = () => history.filter((h) => h.status === "debt-open");

  if (started) {
    for (let d = planStart; d <= lastDay; d = addDays(d, 1)) {
      const minutes = minutesByDay[d] ?? 0;
      totalMinutes += minutes;
      if (minutes >= MIN_DAY_MINUTES) countedDays++;

      // 1. Apply this day's payments: oldest makeup first, then oldest debt.
      let pay = Math.min(paymentsByDay[d] ?? 0, surplusOf(d, minutes));
      let used = 0;
      for (const rec of [...openMakeupRecords(), ...openDebtRecords()]) {
        if (pay <= 0) break;
        const take = Math.min(pay, rec.remaining);
        rec.remaining -= take;
        pay -= take;
        used += take;
        (rec.status === "makeup-open" ? rec.makeupPayments : rec.debtPayments).push({ on: d, minutes: take });
        if (rec.remaining === 0) {
          rec.status = rec.status === "makeup-open" ? "makeup-cleared" : "debt-cleared";
          rec.clearedOn = d;
        }
      }
      if (used > 0) effectivePayments[d] = used;

      // 2. Close the day (only finished days).
      if (d < today) {
        if (minutes < MIN_DAY_MINUTES) {
          history.push({
            date: d,
            minutesLogged: minutes,
            dueDate: addDays(d, MAKEUP_WINDOW_DAYS),
            makeupPayments: [],
            convertedToDebtOn: null,
            debtPayments: [],
            status: "makeup-open",
            remaining: MAKEUP_MINUTES,
            clearedOn: null,
          });
        }
        for (const rec of openMakeupRecords()) {
          if (rec.dueDate <= d) {
            rec.status = "debt-open";
            rec.convertedToDebtOn = d;
            rec.remaining = DEBT_MINUTES;
          }
        }
      }
    }
  }

  const openMakeups: OpenMakeup[] = openMakeupRecords().map((h) => ({
    missedDate: h.date,
    dueDate: h.dueDate,
    remaining: h.remaining,
  }));
  const debt = openDebtRecords().reduce((n, h) => n + h.remaining, 0);
  const owed = openMakeups.reduce((n, m) => n + m.remaining, 0) + debt;

  return {
    started,
    dayNumber: planDayNumber(today, planStart),
    daysUntilStart: started ? 0 : diffDays(planStart, today),
    missedDays: history.map((h) => h.date),
    openMakeups,
    debtMinutes: debt,
    owedMinutes: owed,
    unresolvedMissed: history.filter((h) => h.status === "makeup-open" || h.status === "debt-open").length,
    makeupsCleared: history.filter((h) => h.status === "makeup-cleared").length,
    makeupsConvertedToDebt: history.filter((h) => h.convertedToDebtOn).length,
    history,
    effectivePayments,
    totalMinutes,
    countedDays,
  };
}

/** Does this day count toward the streak? Before the plan, any entry counts. */
export const dayCounts = (key: string, minutes: number, entryCount: number, start: string = PLAN_START) =>
  key < start ? entryCount > 0 : minutes >= MIN_DAY_MINUTES;

/** Consecutive counted days ending today (or yesterday if today isn't counted yet). */
export function computeStreak(
  today: string,
  minutesByDay: Record<string, number>,
  entriesByDay: Record<string, number>,
  start: string = PLAN_START
): number {
  const counts = (k: string) => dayCounts(k, minutesByDay[k] ?? 0, entriesByDay[k] ?? 0, start);
  let cursor = counts(today) ? today : addDays(today, -1);
  let streak = 0;
  while (counts(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
