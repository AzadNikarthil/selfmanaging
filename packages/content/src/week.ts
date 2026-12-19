/** "Your week": a calm look back over the last 7 days, from the entries already on the device (works offline). */
import { sleepMinutes, type Value } from "./forms.ts";

export type DayEntry = { activityId: string; day: string; value: Value };
export type WeekDay = { day: string; label: string; activities: number };
export type Week = {
  days: WeekDay[]; // oldest first, today last
  activeDays: number;
  sleepAvgMin: number | null;
  sleepNights: number;
  waterAvg: number | null; // glasses per day, over days with any water logged
  most: { activityId: string; days: number }[]; // activities done on the most days, up to 3
  message: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** isKnown: activities still in the catalogue (passed in, so this file does not import index.ts: no require cycle). */
export function weekSummary(entries: DayEntry[], today = new Date(), isKnown: (id: string) => boolean = () => true): Week {
  const days: WeekDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    days.push({ day: iso(d), label: i === 0 ? "Today" : LABELS[d.getDay()], activities: 0 });
  }
  const inWeek = entries.filter((e) => e.day >= days[0].day && e.day <= days[6].day);
  for (const d of days) d.activities = new Set(inWeek.filter((e) => e.day === d.day).map((e) => e.activityId)).size;

  const sleeps = inWeek.filter((e) => e.activityId === "sleep_log").map((e) => sleepMinutes(e.value)).filter((m): m is number => m !== null);
  const waterByDay = new Map<string, number>();
  for (const e of inWeek.filter((x) => x.activityId === "water")) waterByDay.set(e.day, (waterByDay.get(e.day) ?? 0) + Number(e.value.n ?? 1));

  const daysPer = new Map<string, Set<string>>();
  for (const e of inWeek) (daysPer.get(e.activityId) ?? daysPer.set(e.activityId, new Set()).get(e.activityId)!).add(e.day);
  const most = [...daysPer].filter(([id]) => isKnown(id)).map(([activityId, s]) => ({ activityId, days: s.size }))
    .sort((a, b) => b.days - a.days || a.activityId.localeCompare(b.activityId)).slice(0, 3);

  const activeDays = days.filter((d) => d.activities > 0).length;
  return {
    days,
    activeDays,
    sleepAvgMin: sleeps.length ? Math.round(sleeps.reduce((s, m) => s + m, 0) / sleeps.length) : null,
    sleepNights: sleeps.length,
    waterAvg: waterByDay.size ? Math.round(([...waterByDay.values()].reduce((s, n) => s + n, 0) / waterByDay.size) * 10) / 10 : null,
    most,
    message: activeDays === 0
      ? "Every day is a fresh start. One small thing is enough."
      : activeDays === 1 ? "You looked after yourself on 1 day this week. That counts."
      : `You looked after yourself on ${activeDays} of the last 7 days.`,
  };
}
