"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { isAuthorized } from "@/lib/auth";
import {
  getTodayDateString,
  getYesterdayDateString,
  isDateAllowedForLogging,
} from "@/lib/dateUtils";
import { createUploadSignature, destroyImages } from "@/lib/cloudinary";
import {
  ENTRY_TYPES,
  type DayEntryView,
  type DebtOffer,
  type EntryTypeValue,
  type EntryUpdateInput,
  type HeatmapData,
  type NewEntryInput,
} from "@/lib/types";
import {
  PLAN_SERIES_NAME,
  PLAN_START,
  addDays,
  computeLedger,
  computeStreak,
  surplusOf,
  weekStartOf,
} from "@/lib/plan";

// ==========================================
// SERIES ACTIONS
// ==========================================

/** Makes sure the "365 Days of Code" series exists (admin only, idempotent). */
export async function ensurePlanSeries() {
  if (!(await isAuthorized())) return null;
  try {
    return await prisma.series.upsert({
      where: { name: PLAN_SERIES_NAME },
      create: {
        name: PLAN_SERIES_NAME,
        description: "365 days of daily learning: DSA every day plus one main topic at a time.",
        createdAt: new Date(`${PLAN_START}T00:00:00+05:30`),
      },
      update: {},
    });
  } catch (error) {
    console.error("Failed to ensure plan series:", error);
    return null;
  }
}

export async function getSeries() {
  try {
    await ensurePlanSeries();
    const rows = await prisma.series.findMany({
      include: {
        entries: { select: { date: true } },
      },
      orderBy: [
        { isEnded: "asc" },
        { createdAt: "desc" },
      ],
    });
    return rows.map(({ entries, ...rest }) => ({
      ...rest,
      daysLogged: new Set(entries.map((e) => e.date.getTime())).size,
    }));
  } catch (error) {
    console.error("Failed to fetch series:", error);
    return [];
  }
}

export async function getSeriesWithEntries(id: string) {
  try {
    return await prisma.series.findUnique({
      where: { id },
      include: {
        entries: {
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
          include: entryInclude,
        },
      },
    });
  } catch (error) {
    console.error("Failed to fetch series details:", error);
    return null;
  }
}

export async function createSeries(name: string, description?: string) {
  if (!await isAuthorized()) {
    throw new Error("Unauthorized");
  }

  if (!name || name.trim() === "") {
    throw new Error("Series name is required");
  }

  try {
    const series = await prisma.series.create({
      data: {
        name: name.trim(),
        description: description?.trim() || null,
      },
    });
    revalidatePath("/series");
    return series;
  } catch (error: any) {
    if (error.code === "P2002") {
      throw new Error("A series with this name already exists");
    }
    throw new Error("Failed to create series");
  }
}

export async function deleteSeries(id: string) {
  if (!await isAuthorized()) {
    throw new Error("Unauthorized");
  }

  try {
    await prisma.series.delete({
      where: { id },
    });
    revalidatePath("/series");
    revalidatePath("/");
  } catch (error) {
    console.error("Failed to delete series:", error);
    throw new Error("Failed to delete series");
  }
}

export async function endSeries(id: string, endingReason: string) {
  if (!await isAuthorized()) {
    throw new Error("Unauthorized");
  }

  if (!endingReason || endingReason.trim() === "") {
    throw new Error("Verdict or reason is required to end the series");
  }

  try {
    const series = await prisma.series.update({
      where: { id },
      data: {
        isEnded: true,
        endedAt: new Date(),
        endingReason: endingReason.trim(),
      },
    });
    revalidatePath("/series");
    revalidatePath(`/series/${id}`);
    revalidatePath("/");
    return series;
  } catch (error: any) {
    console.error("Failed to end series:", error);
    throw new Error(error.message || "Failed to end series");
  }
}

export async function reopenSeries(id: string) {
  if (!await isAuthorized()) {
    throw new Error("Unauthorized");
  }

  try {
    const series = await prisma.series.update({
      where: { id },
      data: {
        isEnded: false,
        endedAt: null,
        endingReason: null,
      },
    });
    revalidatePath("/series");
    revalidatePath(`/series/${id}`);
    revalidatePath("/");
    return series;
  } catch (error) {
    console.error("Failed to reopen series:", error);
    throw new Error("Failed to reopen series");
  }
}

export async function updateSeries(id: string, name: string, description?: string) {
  if (!await isAuthorized()) {
    throw new Error("Unauthorized");
  }

  if (!name || name.trim() === "") {
    throw new Error("Series name is required");
  }

  try {
    const series = await prisma.series.update({
      where: { id },
      data: {
        name: name.trim(),
        description: description?.trim() || null,
      },
    });
    revalidatePath("/series");
    revalidatePath(`/series/${id}`);
    revalidatePath("/");
    return series;
  } catch (error: any) {
    if (error.code === "P2002") {
      throw new Error("A series with this name already exists");
    }
    throw new Error(error.message || "Failed to update series");
  }
}

// ==========================================
// TOPIC ACTIONS
// ==========================================

const DEFAULT_TOPICS = [
  "DSA",
  "OOP",
  "LLD",
  "OS",
  "DBMS",
  "CN",
  "Backend",
  "Distributed Systems",
  "HLD",
  "GenAI",
  "Agentic AI",
  "AI Security",
  "DevOps",
  "Project",
];

export async function getTopics() {
  try {
    const count = await prisma.topic.count();
    if (count === 0 && (await isAuthorized())) {
      await prisma.topic.createMany({
        data: DEFAULT_TOPICS.map((name, i) => ({ name, sortOrder: i })),
        skipDuplicates: true,
      });
    }
    return await prisma.topic.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { entries: true } },
        subtopics: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      },
    });
  } catch (error) {
    console.error("Failed to fetch topics:", error);
    return [];
  }
}

export async function createTopic(name: string) {
  if (!(await isAuthorized())) throw new Error("Unauthorized");
  const clean = name?.trim();
  if (!clean) throw new Error("Topic name is required");
  if (clean.length > 60) throw new Error("Topic name is too long");
  try {
    const max = await prisma.topic.aggregate({ _max: { sortOrder: true } });
    await prisma.topic.create({ data: { name: clean, sortOrder: (max._max.sortOrder ?? -1) + 1 } });
  } catch (error: any) {
    if (error.code === "P2002") throw new Error("That topic already exists");
    throw new Error("Failed to create topic");
  }
  revalidatePath("/topics");
}

export async function renameTopic(id: string, name: string) {
  if (!(await isAuthorized())) throw new Error("Unauthorized");
  const clean = name?.trim();
  if (!clean) throw new Error("Topic name is required");
  try {
    await prisma.topic.update({ where: { id }, data: { name: clean } });
  } catch (error: any) {
    if (error.code === "P2002") throw new Error("That topic already exists");
    throw new Error("Failed to rename topic");
  }
  revalidatePath("/topics");
  revalidatePath("/");
}

export async function deleteTopic(id: string) {
  if (!(await isAuthorized())) throw new Error("Unauthorized");
  await prisma.topic.delete({ where: { id } });
  revalidatePath("/topics");
  revalidatePath("/");
}

// ==========================================
// SUBTOPIC ACTIONS
// ==========================================

export async function createSubtopic(topicId: string, name: string) {
  if (!(await isAuthorized())) throw new Error("Unauthorized");
  const clean = name?.trim();
  if (!clean) throw new Error("Subtopic name is required");
  if (clean.length > 120) throw new Error("Subtopic name is too long");
  try {
    const max = await prisma.subtopic.aggregate({ where: { topicId }, _max: { sortOrder: true } });
    await prisma.subtopic.create({
      data: { topicId, name: clean, sortOrder: (max._max.sortOrder ?? -1) + 1 },
    });
  } catch (error: any) {
    if (error.code === "P2002") throw new Error("That subtopic already exists under this topic");
    if (error.code === "P2003") throw new Error("Topic not found");
    throw new Error("Failed to add subtopic");
  }
  revalidatePath("/topics");
}

export async function renameSubtopic(id: string, name: string) {
  if (!(await isAuthorized())) throw new Error("Unauthorized");
  const clean = name?.trim();
  if (!clean) throw new Error("Subtopic name is required");
  try {
    await prisma.subtopic.update({ where: { id }, data: { name: clean } });
  } catch (error: any) {
    if (error.code === "P2002") throw new Error("That subtopic already exists under this topic");
    throw new Error("Failed to rename subtopic");
  }
  revalidatePath("/topics");
}

export async function setSubtopicDone(id: string, done: boolean) {
  if (!(await isAuthorized())) throw new Error("Unauthorized");
  await prisma.subtopic.update({ where: { id }, data: { done: !!done } });
  revalidatePath("/topics");
}

export async function deleteSubtopic(id: string) {
  if (!(await isAuthorized())) throw new Error("Unauthorized");
  await prisma.subtopic.delete({ where: { id } });
  revalidatePath("/topics");
}

// ==========================================
// DAY ENTRIES ACTIONS
// ==========================================

const MAX_DAY_MINUTES = 24 * 60;
const VALID_TYPES = new Set(ENTRY_TYPES.map((t) => t.value));

function cleanEntryFields(e: EntryUpdateInput) {
  const text = (e.text ?? "").trim();
  const notes = (e.notes ?? "").trim();
  const link = (e.link ?? "").trim();
  const minutes = Math.round(Number(e.minutes));

  if (!text) throw new Error("Every entry needs a title.");
  if (text.length > 300) throw new Error("Entry titles must be under 300 characters.");
  if (notes.length > 50000) throw new Error("Notes are too long.");
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > MAX_DAY_MINUTES) {
    throw new Error("Time spent must be between 0 and 24 hours.");
  }
  if (!VALID_TYPES.has(e.type)) throw new Error("Invalid entry type.");
  if (link && !/^https?:\/\/\S+$/i.test(link)) throw new Error("Links must start with http:// or https://");

  return {
    text,
    notes: notes || null,
    link: link || null,
    minutes,
    type: e.type as EntryTypeValue,
    topicId: e.topicId || null,
    seriesId: e.seriesId || null,
  };
}

async function assertActiveSeries(ids: (string | null)[]) {
  const seriesIds = Array.from(new Set(ids.filter((id): id is string => !!id)));
  if (seriesIds.length === 0) return seriesIds;
  const valid = await prisma.series.findMany({
    where: { id: { in: seriesIds }, isEnded: false },
    select: { id: true },
  });
  if (valid.length !== seriesIds.length) {
    throw new Error("One of the selected series is no longer active.");
  }
  return seriesIds;
}

async function assertTopics(ids: (string | null)[]) {
  const topicIds = Array.from(new Set(ids.filter((id): id is string => !!id)));
  if (topicIds.length === 0) return;
  const count = await prisma.topic.count({ where: { id: { in: topicIds } } });
  if (count !== topicIds.length) throw new Error("One of the selected topics no longer exists.");
}

async function assertDayTotal(date: Date, extraMinutes: number, excludeId?: string) {
  const agg = await prisma.dayEntry.aggregate({
    where: { date, ...(excludeId ? { id: { not: excludeId } } : {}) },
    _sum: { minutes: true },
  });
  if ((agg._sum.minutes ?? 0) + extraMinutes > MAX_DAY_MINUTES) {
    throw new Error("A day can't have more than 24 hours logged.");
  }
}

function revalidateDay(dateKey: string, seriesIds: (string | null)[] = []) {
  revalidatePath("/");
  revalidatePath("/series");
  revalidatePath("/weeks");
  revalidatePath(`/day/${dateKey}`);
  new Set(seriesIds.filter(Boolean)).forEach((id) => revalidatePath(`/series/${id}`));
}

export async function getUploadSignature() {
  if (!await isAuthorized()) {
    throw new Error("Unauthorized");
  }
  return createUploadSignature();
}

/** Saves the day's entries and returns a debt-payment offer if surplus can be applied. */
export async function createDayEntries(
  dateString: string,
  entries: NewEntryInput[]
): Promise<DebtOffer | null> {
  if (!await isAuthorized()) {
    throw new Error("Unauthorized");
  }

  if (!isDateAllowedForLogging(dateString)) {
    throw new Error("You can only log entries for today or yesterday.");
  }

  const nonEmpty = entries.filter((e) => (e.text ?? "").trim() !== "");
  if (nonEmpty.length === 0) {
    throw new Error("Add at least one entry describing what you did.");
  }
  const cleaned = nonEmpty.map((e) => ({ ...cleanEntryFields(e), images: e.images ?? [] }));

  const seriesIds = await assertActiveSeries(cleaned.map((e) => e.seriesId));
  await assertTopics(cleaned.map((e) => e.topicId));

  const date = new Date(dateString);
  await assertDayTotal(date, cleaned.reduce((n, e) => n + e.minutes, 0));
  const base = Date.now();

  try {
    await prisma.$transaction(
      cleaned.map((e, i) =>
        prisma.dayEntry.create({
          data: {
            date,
            text: e.text,
            notes: e.notes,
            minutes: e.minutes,
            type: e.type,
            link: e.link,
            topicId: e.topicId,
            seriesId: e.seriesId,
            // Explicit timestamps keep the entries in the order they were written
            createdAt: new Date(base + i),
            images: {
              create: e.images.map((img) => ({ url: img.url, publicId: img.publicId })),
            },
          },
        })
      )
    );
  } catch (error) {
    console.error("Failed to create day entries:", error);
    throw new Error("Failed to save your entries");
  }

  revalidateDay(dateString, seriesIds);
  return computeDebtOffer(dateString);
}

/** Edit an entry. Time spent can only change while the day is still loggable. */
export async function updateDayEntry(id: string, input: EntryUpdateInput) {
  if (!await isAuthorized()) {
    throw new Error("Unauthorized");
  }

  const existing = await prisma.dayEntry.findUnique({ where: { id } });
  if (!existing) throw new Error("Entry not found");

  const data = cleanEntryFields(input);
  const dateKey = toDateKey(existing.date);

  if (data.minutes !== existing.minutes) {
    if (!isDateAllowedForLogging(dateKey)) {
      throw new Error("Time spent can only be changed for today or yesterday.");
    }
    await assertDayTotal(existing.date, data.minutes, id);
  }
  if (data.seriesId !== existing.seriesId) await assertActiveSeries([data.seriesId]);
  await assertTopics([data.topicId]);

  await prisma.dayEntry.update({ where: { id }, data });
  revalidateDay(dateKey, [existing.seriesId, data.seriesId]);
}

export async function deleteDayEntry(id: string) {
  if (!await isAuthorized()) {
    throw new Error("Unauthorized");
  }

  try {
    const entry = await prisma.dayEntry.findUnique({
      where: { id },
      include: { images: true },
    });
    if (!entry) return;

    await prisma.dayEntry.delete({ where: { id } });
    await destroyImages(entry.images.map((i) => i.publicId));

    revalidateDay(toDateKey(entry.date), [entry.seriesId]);
  } catch (error) {
    console.error("Failed to delete entry:", error);
    throw new Error("Failed to delete entry");
  }
}

/** Deletes every entry (and its photos) logged for a given day. */
export async function deleteDayEntriesForDate(dateString: string) {
  if (!await isAuthorized()) {
    throw new Error("Unauthorized");
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    throw new Error("Invalid date format. Expected YYYY-MM-DD.");
  }

  try {
    const date = new Date(dateString);
    const entries = await prisma.dayEntry.findMany({
      where: { date },
      include: { images: true },
    });
    if (entries.length === 0) return;

    await prisma.dayEntry.deleteMany({ where: { date } });
    await destroyImages(entries.flatMap((e) => e.images.map((i) => i.publicId)));

    revalidateDay(dateString, entries.map((e) => e.seriesId));
  } catch (error) {
    console.error("Failed to delete day entries:", error);
    throw new Error("Failed to delete this day");
  }
}

// ==========================================
// PLAN / DEBT ACTIONS
// ==========================================

const toDateKey = (d: Date) => d.toISOString().slice(0, 10);

/** Loads everything the ledger needs and replays it up to today. */
async function loadPlanState() {
  const [rows, payments] = await Promise.all([
    prisma.dayEntry.findMany({ select: { date: true, minutes: true } }),
    prisma.debtPayment.findMany({ select: { date: true, minutes: true } }),
  ]);

  const minutesByDay: Record<string, number> = {};
  const entriesByDay: Record<string, number> = {};
  for (const r of rows) {
    const k = toDateKey(r.date);
    minutesByDay[k] = (minutesByDay[k] ?? 0) + r.minutes;
    entriesByDay[k] = (entriesByDay[k] ?? 0) + 1;
  }
  const paymentsByDay: Record<string, number> = {};
  for (const p of payments) {
    const k = toDateKey(p.date);
    paymentsByDay[k] = (paymentsByDay[k] ?? 0) + p.minutes;
  }

  const today = getTodayDateString();
  const ledger = computeLedger({ minutesByDay, paymentsByDay, today });
  return { today, minutesByDay, entriesByDay, paymentsByDay, ledger, totalEntries: rows.length };
}

async function computeDebtOffer(dateKey: string): Promise<DebtOffer | null> {
  if (dateKey < PLAN_START || !isDateAllowedForLogging(dateKey)) return null;
  const { minutesByDay, paymentsByDay, ledger } = await loadPlanState();
  const unapplied = surplusOf(dateKey, minutesByDay[dateKey] ?? 0) - (paymentsByDay[dateKey] ?? 0);
  const available = Math.min(unapplied, ledger.owedMinutes);
  if (available <= 0) return null;
  return { date: dateKey, availableMinutes: available, owedMinutes: ledger.owedMinutes };
}

export async function getDebtOffer(dateKey: string) {
  if (!(await isAuthorized())) return null;
  return computeDebtOffer(dateKey);
}

export async function applyDebtPayment(dateKey: string, minutes: number) {
  if (!(await isAuthorized())) throw new Error("Unauthorized");
  const offer = await computeDebtOffer(dateKey);
  const amount = Math.round(Number(minutes));
  if (!offer) throw new Error("Nothing can be applied from this day.");
  if (!Number.isFinite(amount) || amount <= 0 || amount > offer.availableMinutes) {
    throw new Error(`You can apply between 1 and ${offer.availableMinutes} minutes.`);
  }
  await prisma.debtPayment.create({ data: { date: new Date(dateKey), minutes: amount } });
  revalidateDay(dateKey);
}

/** Everything the dashboard needs about the plan. */
export async function getPlanStatus() {
  try {
    const { today, minutesByDay, entriesByDay, ledger, totalEntries } = await loadPlanState();
    const yesterday = getYesterdayDateString();
    const isAdmin = await isAuthorized();
    const offers = isAdmin
      ? (await Promise.all([computeDebtOffer(today), computeDebtOffer(yesterday)])).filter(
          (o): o is DebtOffer => o !== null
        )
      : [];
    return {
      today,
      todayMinutes: minutesByDay[today] ?? 0,
      streak: computeStreak(today, minutesByDay, entriesByDay),
      totalDays: Object.keys(entriesByDay).length,
      totalEntries,
      ledger,
      offers,
    };
  } catch (error) {
    console.error("Failed to compute plan status:", error);
    return null;
  }
}

// ==========================================
// ANALYTICS, DAY & WEEK VIEWS
// ==========================================

const entryInclude = {
  series: { select: { name: true } },
  topic: { select: { name: true } },
  images: { orderBy: { createdAt: "asc" as const } },
};

type EntryRow = Awaited<ReturnType<typeof prisma.dayEntry.findMany<{ include: typeof entryInclude }>>>[number];

function toEntryView(e: EntryRow): DayEntryView {
  return {
    id: e.id,
    date: toDateKey(e.date),
    text: e.text,
    notes: e.notes,
    minutes: e.minutes,
    type: e.type as EntryTypeValue,
    link: e.link,
    topicId: e.topicId,
    topicName: e.topic?.name ?? null,
    seriesId: e.seriesId,
    seriesName: e.series?.name ?? null,
    images: e.images.map((i) => ({ id: i.id, url: i.url })),
  };
}

const heatLevel = (minutes: number, count: number) => {
  if (minutes <= 0) return Math.min(count, 4); // older entries without time
  if (minutes < 60) return 1;
  if (minutes < 180) return 2;
  if (minutes < 360) return 3;
  return 4;
};

export async function getHeatmapData(): Promise<HeatmapData> {
  try {
    const entries = await prisma.dayEntry.findMany({
      include: entryInclude,
      orderBy: { createdAt: "asc" },
    });

    const heatmap: HeatmapData = {};
    for (const e of entries) {
      const key = toDateKey(e.date);
      if (!heatmap[key]) heatmap[key] = { count: 0, minutes: 0, entries: [] };
      heatmap[key].entries.push(toEntryView(e));
      heatmap[key].minutes += e.minutes;
    }
    for (const day of Object.values(heatmap)) {
      day.count = heatLevel(day.minutes, day.entries.length);
    }
    return heatmap;
  } catch (error) {
    console.error("Failed to fetch heatmap data:", error);
    return {};
  }
}

export async function getEntriesBetween(fromKey: string, toKey: string) {
  const entries = await prisma.dayEntry.findMany({
    where: { date: { gte: new Date(fromKey), lte: new Date(toKey) } },
    include: entryInclude,
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });
  return entries.map(toEntryView);
}

export async function getDayDetail(dateKey: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [entries, payments] = await Promise.all([
    getEntriesBetween(dateKey, dateKey),
    prisma.debtPayment.aggregate({ where: { date: new Date(dateKey) }, _sum: { minutes: true } }),
  ]);
  return { entries, appliedToDebt: payments._sum.minutes ?? 0 };
}

export async function getWeekData(weekStartKey: string) {
  const start = weekStartOf(weekStartKey);
  const end = addDays(start, 6);
  const [entries, review, state] = await Promise.all([
    getEntriesBetween(start, end),
    prisma.weeklyReview.findUnique({ where: { weekStart: new Date(start) } }),
    loadPlanState(),
  ]);
  return { start, end, entries, review, ledger: state.ledger, paymentsByDay: state.paymentsByDay };
}

// ==========================================
// WEEKLY REVIEWS
// ==========================================

/** Every plan week up to the current one (newest first) with its stats and review. */
export async function getWeeksOverview() {
  try {
    const today = getTodayDateString();
    const firstWeek = weekStartOf(PLAN_START);
    const currentWeek = weekStartOf(today);
    if (currentWeek < firstWeek) return [];

    const [reviews, rows] = await Promise.all([
      prisma.weeklyReview.findMany(),
      prisma.dayEntry.findMany({
        where: { date: { gte: new Date(PLAN_START) } },
        select: { date: true, minutes: true },
      }),
    ]);
    const minutesByDay: Record<string, number> = {};
    for (const r of rows) {
      const k = toDateKey(r.date);
      minutesByDay[k] = (minutesByDay[k] ?? 0) + r.minutes;
    }
    const reviewByWeek = new Map(reviews.map((r) => [toDateKey(r.weekStart), r]));

    const weeks = [];
    for (let w = firstWeek; w <= currentWeek; w = addDays(w, 7)) {
      let totalMinutes = 0;
      let countedDays = 0;
      let missedDays = 0;
      let planDays = 0;
      for (let i = 0; i < 7; i++) {
        const d = addDays(w, i);
        if (d < PLAN_START || d > today) continue;
        planDays++;
        const m = minutesByDay[d] ?? 0;
        totalMinutes += m;
        if (m >= 60) countedDays++;
        else if (d < today) missedDays++;
      }
      const review = reviewByWeek.get(w);
      weeks.push({
        weekStart: w,
        weekEnd: addDays(w, 6),
        totalMinutes,
        countedDays,
        missedDays,
        planDays,
        review: review ? { id: review.id, rating: review.rating, review: review.review } : null,
      });
    }
    return weeks.reverse();
  } catch (error) {
    console.error("Failed to load weeks:", error);
    return [];
  }
}

export async function saveWeeklyReview(weekStartKey: string, rating: number, review: string) {
  if (!(await isAuthorized())) throw new Error("Unauthorized");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStartKey)) throw new Error("Invalid week");
  const start = weekStartOf(weekStartKey);
  if (start > weekStartOf(getTodayDateString())) throw new Error("That week hasn't started yet.");
  const r = Math.round(Number(rating));
  if (!Number.isFinite(r) || r < 1 || r > 10) throw new Error("Rating must be between 1 and 10.");
  const text = (review ?? "").trim();
  if (!text) throw new Error("The review can't be empty.");
  if (text.length > 50000) throw new Error("The review is too long.");

  await prisma.weeklyReview.upsert({
    where: { weekStart: new Date(start) },
    create: { weekStart: new Date(start), rating: r, review: text },
    update: { rating: r, review: text },
  });
  revalidatePath("/weeks");
}

export async function deleteWeeklyReview(id: string) {
  if (!(await isAuthorized())) throw new Error("Unauthorized");
  await prisma.weeklyReview.delete({ where: { id } });
  revalidatePath("/weeks");
}
