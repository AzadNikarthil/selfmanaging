/** "Your week": a calm look back over the last 7 days, from the entries already on the device (works offline). */
import { sleepMinutes, type Value } from "./forms.ts";

export type DayEntry = { activityId: string; day: string; value: Value };
export type WeekDay = { day: string; label: string; activities: number; mood: number | null /* last check-in that day, 1..5 */ };
export type Week = {
  days: WeekDay[]; // oldest first, today last
  activeDays: number;
  sleepAvgMin: number | null;
  sleepNights: number;
  waterAvg: number | null; // glasses per day, over days with any water logged
  most: { activityId: string; days: number }[]; // activities done on the most days, up to 3
  moodDays: number; // days with a check-in
  message: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Per day: how many different activities, and the last mood check-in (1..5). */
export function fillDays(days: { day: string; activities: number; mood: number | null }[], entries: DayEntry[]) {
  for (const d of days) {
    const on = entries.filter((e) => e.day === d.day);
    d.activities = new Set(on.map((e) => e.activityId)).size;
    const m = on.filter((e) => e.activityId === "mood").at(-1)?.value.score;
    d.mood = typeof m === "number" ? m : null;
  }
}

/** Sleep, water and "what you came back to" over a set of entries (shared by the week and the month). */
export function stats(entries: DayEntry[], isKnown: (id: string) => boolean) {
  const sleeps = entries.filter((e) => e.activityId === "sleep_log").map((e) => sleepMinutes(e.value)).filter((m): m is number => m !== null);
  const waterByDay = new Map<string, number>();
  for (const e of entries.filter((x) => x.activityId === "water")) waterByDay.set(e.day, (waterByDay.get(e.day) ?? 0) + Number(e.value.n ?? 1));
  const daysPer = new Map<string, Set<string>>();
  for (const e of entries) (daysPer.get(e.activityId) ?? daysPer.set(e.activityId, new Set()).get(e.activityId)!).add(e.day);
  // the mood check-in is not an activity "you came back to": it has its own row
  const most = [...daysPer].filter(([id]) => isKnown(id) && id !== "mood").map(([activityId, s]) => ({ activityId, days: s.size }))
    .sort((a, b) => b.days - a.days || a.activityId.localeCompare(b.activityId)).slice(0, 3);
  return {
    sleepAvgMin: sleeps.length ? Math.round(sleeps.reduce((s, m) => s + m, 0) / sleeps.length) : null,
    sleepNights: sleeps.length,
    waterAvg: waterByDay.size ? Math.round(([...waterByDay.values()].reduce((s, n) => s + n, 0) / waterByDay.size) * 10) / 10 : null,
    most,
  };
}

/** isKnown: activities still in the catalogue (passed in, so this file does not import index.ts: no require cycle). */
export function weekSummary(entries: DayEntry[], today = new Date(), isKnown: (id: string) => boolean = () => true): Week {
  const days: WeekDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    days.push({ day: iso(d), label: i === 0 ? "Today" : LABELS[d.getDay()], activities: 0, mood: null });
  }
  const inWeek = entries.filter((e) => e.day >= days[0].day && e.day <= days[6].day);
  fillDays(days, inWeek);
  const st = stats(inWeek, isKnown);
  const activeDays = days.filter((d) => d.activities > 0).length;
  return {
    days,
    activeDays,
    ...st,
    moodDays: days.filter((d) => d.mood !== null).length,
    message: activeDays === 0
      ? "Every day is a fresh start. One small thing is enough."
      : activeDays === 1 ? "You looked after yourself on 1 day this week. That counts."
      : `You looked after yourself on ${activeDays} of the last 7 days.`,
  };
}

/**
 * After a gap, Today greets kindly ("Welcome back") instead of counting missed days: true when the account is at
 * least `gap` days old and nothing was logged on the last `gap` days nor today. Works from the local copy.
 */
export function isReturning(entries: DayEntry[], createdAt: string, today = new Date(), gap = 3): boolean {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - gap);
  if (new Date(createdAt) > start) return false;
  return !entries.some((e) => e.day >= iso(start));
}
