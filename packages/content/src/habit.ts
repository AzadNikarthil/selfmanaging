/**
 * Group 3 "feel and habit": ready plans picked by goal (AP-2), every-N-days and every-N-hours reminders (AP-3, SO-1),
 * pausing reminders, and small celebrations after a save (EN-2). Pure functions, shared by web, Android and tests.
 * Plan and celebration wording are placeholders until the psychologist approves them.
 */
import type { Text } from "./forms.ts";
import type { DayEntry } from "./week.ts";

export type Interval = { everyHours: number; until: string }; // after the first reminder, again every N hours until HH:MM
export type PlanLike = { activityId: string; reminders: string[]; addedAt: string; everyDays?: number; interval?: Interval | null };

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayStart = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const daysBetween = (a: string, b: string) => Math.round((dayStart(b).getTime() - dayStart(a).getTime()) / 86_400_000);
export const addDays = (day: string, n: number) => { const d = dayStart(day); d.setDate(d.getDate() + n); return isoDay(d); };
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toTime = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

// ---- ready plans -------------------------------------------------------------------------------------------------
export type TemplateItem = { activityId: string; reminders?: string[]; everyDays?: number; interval?: Interval };
export type Template = { id: string; goal: Text; lead: Text; items: TemplateItem[] };
const t = (en: string) => ({ en, ml: null });

export const templates: Template[] = [
  { id: "sleep", goal: t("Sleep better"), lead: t("A calm evening, a note about the night."), items: [
    { activityId: "sleep_hygiene", reminders: ["21:30"] }, { activityId: "sleep_log", reminders: ["07:30"] }, { activityId: "gratitude" }] },
  { id: "care", goal: t("Look after myself"), lead: t("Water, meals and a little care for you and your space."), items: [
    { activityId: "water", reminders: ["09:00"], interval: { everyHours: 2, until: "19:00" } }, { activityId: "food" }, { activityId: "hygiene" }] },
  { id: "move", goal: t("Move more"), lead: t("Short movement breaks through the day, exercise every other day."), items: [
    { activityId: "micro_moves", reminders: ["10:00"], interval: { everyHours: 2, until: "18:00" } },
    { activityId: "exercise", reminders: ["07:00"], everyDays: 2 }, { activityId: "dance" }] },
  { id: "calm", goal: t("Feel calmer"), lead: t("Notice what brings you joy and close the day gently."), items: [
    { activityId: "joy_list" }, { activityId: "reflection", reminders: ["20:30"] }, { activityId: "affirmation" }] },
];

/** The template items not yet in the plan: applying a template adds, never removes or overwrites your own choices. */
export const templateAdds = (tpl: Template, planIds: string[]) => tpl.items.filter((i) => !planIds.includes(i.activityId));

// ---- how often -----------------------------------------------------------------------------------------------------
/** Every-N-days activities count from the day they were added. Everything else is due every day. */
export function dueOn(item: PlanLike, day: string): boolean {
  const n = item.everyDays ?? 1;
  if (n <= 1) return true;
  const since = daysBetween(isoDay(new Date(item.addedAt)), day);
  return ((since % n) + n) % n === 0;
}
/** The next day (from `day`, inclusive) the activity is due. */
export function nextDue(item: PlanLike, day: string): string {
  for (let i = 0; i < 7; i++) if (dueOn(item, addDays(day, i))) return addDays(day, i);
  return day;
}
const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekdayName = (day: string) => WEEKDAY[dayStart(day).getDay()];

/** All reminder times of a day for one activity: its own times plus the interval repeats after the first one. */
export function reminderTimes(item: PlanLike): string[] {
  const out = new Set(item.reminders);
  const iv = item.interval;
  if (iv && item.reminders.length) {
    const end = toMin(iv.until);
    for (let m = toMin(item.reminders[0]) + iv.everyHours * 60; m <= end; m += iv.everyHours * 60) out.add(toTime(m));
  }
  return [...out].sort();
}

// ---- what the phone schedules --------------------------------------------------------------------------------------
export type Alarm = { id: string; activityId: string; hour: number; minute: number; day?: string /* absent = every day */ };

/**
 * Turn the plan into alarms. Every-day activities with no pause use repeating daily alarms. Every-N-days activities,
 * and everything while reminders are paused, get one alarm per day for the next `windowDays`, so reminders come back
 * on their own after a pause even if the app is not opened (each app start schedules again). `pausedUntil` is the last
 * quiet day, inclusive. At most `cap` alarms (Android allows about 500 per app).
 */
export function reminderSchedule(items: PlanLike[], now = new Date(), pausedUntil: string | null = null, windowDays = 14, cap = 300): Alarm[] {
  const today = isoDay(now);
  const paused = !!pausedUntil && pausedUntil >= today;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const out: Alarm[] = [];
  for (const item of items) {
    const times = reminderTimes(item);
    if (!paused && (item.everyDays ?? 1) <= 1) {
      for (const tm of times) { const [hour, minute] = tm.split(":").map(Number); out.push({ id: `${item.activityId}@${tm}`, activityId: item.activityId, hour, minute }); }
      continue;
    }
    for (let i = 0; i < windowDays; i++) {
      const day = addDays(today, i);
      if ((paused && day <= pausedUntil!) || !dueOn(item, day)) continue;
      for (const tm of times) {
        if (i === 0 && toMin(tm) <= nowMin) continue;
        const [hour, minute] = tm.split(":").map(Number);
        out.push({ id: `${item.activityId}@${day}T${tm}`, activityId: item.activityId, hour, minute, day });
      }
    }
  }
  return out.slice(0, cap);
}

// ---- small celebrations --------------------------------------------------------------------------------------------
export type Celebration = { key: "first" | "allDone" | "yesterday" | "done"; text: string; big: boolean };
const LINES = ["Done. Well done for showing up.", "Noted. That was a kind thing to do for yourself.", "Saved. One small thing, done."];

/**
 * The line shown after a save. Never counts streaks or misses. `entries` already include the one just saved.
 * planIds: activities planned and due today; all of them done today → the bigger "allDone".
 */
export function celebration(entries: DayEntry[], saved: { activityId: string; day: string }, planIds: string[], today: string): Celebration {
  if (saved.day !== today) return { key: "yesterday", text: "Noted for yesterday. Thank you for filling it in.", big: false };
  if (entries.length === 1) return { key: "first", text: "Your first one. A small step that counts.", big: true };
  const doneToday = new Set(entries.filter((e) => e.day === today).map((e) => e.activityId));
  if (planIds.length > 1 && planIds.includes(saved.activityId) && planIds.every((id) => doneToday.has(id)))
    return { key: "allDone", text: "Everything you planned for today is done. Well looked after.", big: true };
  return { key: "done", text: LINES[(doneToday.size - 1) % LINES.length], big: false };
}

/** Pause choices offered on the phone: days of quiet (0 = reminders on). */
export const pauseChoices = [0, 1, 3, 7];
/** The last quiet day for a pause of n days starting today. */
export const pauseUntil = (n: number, now = new Date()) => (n > 0 ? addDays(isoDay(now), n - 1) : null);
