export function getTodayDateString(): string {
  // Format current date to YYYY-MM-DD in Asia/Kolkata timezone
  const options = { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" } as const;
  const formatter = new Intl.DateTimeFormat("en-CA", options); // en-CA gives YYYY-MM-DD
  return formatter.format(new Date());
}

export function getYesterdayDateString(): string {
  const options = { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" } as const;
  const formatter = new Intl.DateTimeFormat("en-CA", options);
  const yesterdayObj = new Date(new Date().getTime() - 24 * 60 * 60 * 1000);
  return formatter.format(yesterdayObj);
}

export function isDateAllowedForLogging(dateString: string): boolean {
  if (!dateString || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    return false;
  }
  const todayStr = getTodayDateString();
  const yesterdayStr = getYesterdayDateString();
  return dateString === todayStr || dateString === yesterdayStr;
}

const istKey = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
const keyToUTC = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

export function getSeriesTimingInfo(createdAt: Date | string, endedAt?: Date | string | null) {
  // Day counts use IST calendar days so they don't depend on the server's timezone.
  const startKey = istKey(new Date(createdAt));
  const startDateStr = new Date(keyToUTC(startKey)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

  const rawDays = Math.round((keyToUTC(istKey(new Date())) - keyToUTC(startKey)) / 86400000);
  const daysSinceStart = Math.max(0, rawDays);

  let daysAgoText = "Started today";
  if (rawDays < 0) {
    daysAgoText = `Starts in ${-rawDays} day${rawDays === -1 ? "" : "s"}`;
  } else if (daysSinceStart === 1) {
    daysAgoText = "Started 1 day ago";
  } else if (daysSinceStart > 1) {
    daysAgoText = `Started ${daysSinceStart} days ago`;
  }

  let lastedDays: number | null = null;
  let lastedDaysText: string | null = null;

  if (endedAt) {
    const diffDays = Math.round(
      (keyToUTC(istKey(new Date(endedAt))) - keyToUTC(startKey)) / 86400000
    );
    const calculatedLasted = Math.max(1, diffDays);
    lastedDays = calculatedLasted;
    lastedDaysText = `This series lasted ${calculatedLasted} day${calculatedLasted !== 1 ? "s" : ""}`;
  }

  return {
    startDateStr,
    daysSinceStart,
    daysAgoText,
    lastedDays,
    lastedDaysText,
  };
}
