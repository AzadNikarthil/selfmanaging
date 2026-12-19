/**
 * "Your month": a calendar of the days you looked after yourself, from the entries kept on the device
 * (the last 93 days, so this month and the two before it), and what you noted on one day. Works offline.
 * Empty days are plain: nothing is marked as missed.
 */
import { summarize, type Value } from "./forms.ts";
import { fillDays, stats, type DayEntry } from "./week.ts";
import type { Activity } from "./index.ts"; // type only: the apps pass the catalogue in (no require cycle)

export type MonthDay = {
  day: string; // YYYY-MM-DD
  date: number; // 1..31
  activities: number;
  mood: number | null;
  isToday: boolean;
  future: boolean; // after today: nothing to show
  kept: boolean; // on or after the oldest day kept on this device
};
export type Month = {
  key: string; // YYYY-MM
  title: string; // "December 2026"
  name: string; // "December"
  weeks: (MonthDay | null)[][]; // Sunday first; null = outside this month
  days: MonthDay[];
  activeDays: number;
  moodDays: number;
  sleepAvgMin: number | null;
  sleepNights: number;
  waterAvg: number | null;
  most: { activityId: string; days: number }[];
  isCurrent: boolean;
  prev: string | null; // the earlier month's key, if any of it is kept
  next: string | null; // the later month's key, up to the current month
};

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
/** The month n months after (or before, n < 0) the given key. */
export function shiftMonth(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + n, 1));
}
/** "Monday 14 December" for a YYYY-MM-DD day. */
export function dayTitle(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return `${WEEKDAYS[date.getDay()]} ${d} ${MONTHS[m - 1]}`;
}

/** keptFrom: the oldest day kept on the device (older days are not shown, and earlier months are not offered). */
export function monthView(entries: DayEntry[], key: string, today = new Date(), keptFrom = "0000-00-00", isKnown: (id: string) => boolean = () => true): Month {
  const [y, m] = key.split("-").map(Number);
  const todayIso = iso(today);
  const count = new Date(y, m, 0).getDate();
  const days: MonthDay[] = [];
  for (let d = 1; d <= count; d++) {
    const day = `${key}-${pad(d)}`;
    days.push({ day, date: d, activities: 0, mood: null, isToday: day === todayIso, future: day > todayIso, kept: day >= keptFrom });
  }
  const first = days[0].day, last = days[count - 1].day;
  const inMonth = entries.filter((e) => e.day >= first && e.day <= last && e.day >= keptFrom && e.day <= todayIso);
  fillDays(days, inMonth);

  const weeks: (MonthDay | null)[][] = [];
  let row: (MonthDay | null)[] = Array(new Date(y, m - 1, 1).getDay()).fill(null);
  for (const d of days) {
    row.push(d);
    if (row.length === 7) { weeks.push(row); row = []; }
  }
  if (row.length) weeks.push([...row, ...Array(7 - row.length).fill(null)]);

  const current = monthKey(today);
  const prev = shiftMonth(key, -1);
  return {
    key,
    title: `${MONTHS[m - 1]} ${y}`,
    name: MONTHS[m - 1],
    weeks,
    days,
    activeDays: days.filter((d) => d.activities > 0).length,
    moodDays: days.filter((d) => d.mood !== null).length,
    ...stats(inMonth, isKnown),
    isCurrent: key === current,
    prev: `${prev}-31` >= keptFrom && `${prev}-01` <= todayIso ? prev : null,
    next: key < current ? shiftMonth(key, 1) : null,
  };
}

const plural = (n: number, unit: string) => `${n} ${n === 1 ? unit : /(s|sh|ch|x)$/.test(unit) ? `${unit}es` : `${unit}s`}`;

/** What was noted on one day: one calm line per activity, in catalogue order (the check-in first). */
export function dayDetail(entries: DayEntry[], day: string, acts: Activity[]): { activityId: string; text: string }[] {
  const on = entries.filter((e) => e.day === day);
  const out: { activityId: string; text: string }[] = [];
  for (const a of acts) {
    const mine = on.filter((e) => e.activityId === a.id);
    if (!mine.length) continue;
    const lastV: Value = mine.at(-1)!.value;
    let text: string;
    if (a.type === "counter") text = plural(mine.reduce((s, e) => s + Number(e.value.n ?? 1), 0), String(a.config?.unit ?? "time"));
    else if (a.type === "text_template") text = "Written";
    else text = summarize(a, lastV);
    out.push({ activityId: a.id, text });
  }
  return out;
}
