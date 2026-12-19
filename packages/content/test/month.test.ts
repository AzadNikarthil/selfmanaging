import { describe, expect, it } from "vitest";
import { activities, dayDetail, dayTitle, monthKey, monthView, shiftMonth, strings, weekSummary, type DayEntry } from "../src/index.ts";

const today = new Date(2026, 11, 19); // Saturday 19 December 2026
const e = (day: string, activityId: string, value: Record<string, unknown> = { n: 1 }): DayEntry => ({ day, activityId, value });
const known = (id: string) => activities.some((a) => a.id === id);

describe("month keys", () => {
  it("names the month of a date, and steps across years", () => {
    expect(monthKey(today)).toBe("2026-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-03", -2)).toBe("2026-01");
  });
  it("titles a day in words", () => {
    expect(dayTitle("2026-12-14")).toBe("Monday 14 December");
    expect(dayTitle("2026-02-01")).toBe("Sunday 1 February");
  });
});

describe("the calendar grid", () => {
  it("starts on Sunday, with the 1st under its weekday, and fills the last week", () => {
    const m = monthView([], "2026-12", today);
    expect(m.title).toBe("December 2026");
    expect(m.weeks).toHaveLength(5);
    expect(m.weeks.every((w) => w.length === 7)).toBe(true);
    expect(m.weeks[0].slice(0, 2)).toEqual([null, null]); // 1 December 2026 is a Tuesday
    expect(m.weeks[0][2]?.date).toBe(1);
    expect(m.weeks[4].map((d) => d?.date ?? null)).toEqual([27, 28, 29, 30, 31, null, null]);
    expect(m.days).toHaveLength(31);
  });
  it("a February that fits in four rows, and a leap year", () => {
    expect(monthView([], "2026-02", today).weeks).toHaveLength(4); // 1 Feb 2026 is a Sunday, 28 days
    expect(monthView([], "2028-02", new Date(2028, 1, 10)).days).toHaveLength(29);
  });
  it("a month that needs six rows", () => {
    expect(monthView([], "2026-08", new Date(2026, 7, 31)).weeks).toHaveLength(6); // 1 Aug 2026 is a Saturday, 31 days
  });
  it("marks today and the days still to come", () => {
    const m = monthView([], "2026-12", today);
    expect(m.days.filter((d) => d.isToday).map((d) => d.date)).toEqual([19]);
    expect(m.days.filter((d) => d.future).map((d) => d.date)).toEqual([20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31]);
  });
});

describe("what each day holds", () => {
  it("counts different activities per day, not entries", () => {
    const m = monthView([e("2026-12-03", "water"), e("2026-12-03", "water"), e("2026-12-03", "food"), e("2026-12-10", "dance")], "2026-12", today);
    expect(m.days[2].activities).toBe(2);
    expect(m.days[9].activities).toBe(1);
    expect(m.activeDays).toBe(2);
  });
  it("keeps the last check-in of a day", () => {
    const m = monthView([e("2026-12-05", "mood", { score: 2 }), e("2026-12-05", "mood", { score: 4 })], "2026-12", today);
    expect(m.days[4].mood).toBe(4);
    expect(m.moodDays).toBe(1);
  });
  it("leaves out other months, days not kept on the device, and days after today", () => {
    const m = monthView([e("2026-11-30", "water"), e("2027-01-01", "water"), e("2026-12-02", "water"), e("2026-12-25", "water"), e("2026-12-08", "water")], "2026-12", today, "2026-12-05");
    expect(m.activeDays).toBe(1);
    expect(m.days[7].activities).toBe(1);
    expect(m.days[1].kept).toBe(false);
    expect(m.days[4].kept).toBe(true);
  });
  it("sums sleep, water and what you came back to, like the week", () => {
    const entries = [
      e("2026-12-01", "sleep_log", { bed: "23:00", woke: "06:00" }),
      e("2026-12-02", "sleep_log", { bed: "22:00", woke: "06:00" }),
      e("2026-12-01", "water", { n: 1 }), e("2026-12-01", "water", { n: 1 }), e("2026-12-02", "water", { n: 4 }),
      e("2026-12-02", "dance"), e("2026-12-03", "dance"), e("2026-12-02", "mood", { score: 3 }), e("2026-12-04", "gone_activity"),
    ];
    const m = monthView(entries, "2026-12", today, "0000-00-00", known);
    expect(m.sleepAvgMin).toBe(450);
    expect(m.sleepNights).toBe(2);
    expect(m.waterAvg).toBe(3);
    expect(m.most.map((x) => x.activityId)).toEqual(["dance", "sleep_log", "water"]);
  });
  it("an empty month has nothing to average", () => {
    const m = monthView([], "2026-11", today);
    expect(m).toMatchObject({ activeDays: 0, moodDays: 0, sleepAvgMin: null, waterAvg: null, most: [] });
  });
  it("the week still adds up the same after sharing its sums with the month", () => {
    const w = weekSummary([e("2026-12-18", "water", { n: 2 }), e("2026-12-19", "water", { n: 4 }), e("2026-12-19", "mood", { score: 5 })], today, known);
    expect(w).toMatchObject({ activeDays: 2, waterAvg: 3, moodDays: 1 });
    expect(w.days.at(-1)).toMatchObject({ activities: 2, mood: 5 });
  });
});

describe("moving between months", () => {
  it("goes back while any of the earlier month is kept, and forward up to this month", () => {
    const keptFrom = "2026-09-18"; // 93 days before 19 December
    const dec = monthView([], "2026-12", today, keptFrom);
    expect(dec).toMatchObject({ isCurrent: true, prev: "2026-11", next: null });
    const oct = monthView([], "2026-10", today, keptFrom);
    expect(oct).toMatchObject({ isCurrent: false, prev: "2026-09", next: "2026-11" });
    const sep = monthView([], "2026-09", today, keptFrom);
    expect(sep.prev).toBeNull(); // August is not kept at all
    expect(sep.days.filter((d) => d.kept)[0].date).toBe(18);
  });
  it("across the new year", () => {
    const jan = monthView([], "2027-01", new Date(2027, 0, 5), "2026-10-05");
    expect(jan.prev).toBe("2026-12");
  });
});

describe("one day in detail", () => {
  const acts = activities;
  it("one calm line per activity, check-in first, counters summed with their unit", () => {
    const d = "2026-12-14";
    const lines = dayDetail([
      e(d, "water"), e(d, "water"), e(d, "water"), e(d, "food", { n: 1 }), e(d, "dance", { n: 1 }), e(d, "micro_moves", { n: 2 }),
      e(d, "mood", { score: 1 }), e(d, "mood", { score: 4 }),
      e(d, "reflection", { word: "tired" }), e(d, "hygiene", { done: ["Bath"] }), e(d, "sleep_log", { bed: "23:00", woke: "06:30" }),
      e(d, "exercise", { minutes: 20 }), e("2026-12-15", "water"), e(d, "gone_activity"),
    ], d, acts);
    expect(lines).toEqual([
      { activityId: "mood", text: "Good" },
      { activityId: "water", text: "3 glasses" },
      { activityId: "food", text: "1 meal" },
      { activityId: "hygiene", text: "1 of 3 done" },
      { activityId: "sleep_log", text: "About 7 h 30 min of sleep" },
      { activityId: "micro_moves", text: "2 sets" },
      { activityId: "exercise", text: "20 minutes" },
      { activityId: "dance", text: "1 song" },
      { activityId: "reflection", text: "Written" },
    ]);
  });
  it("never shows what was written, only that it was (the screen may be seen by others)", () => {
    const lines = dayDetail([e("2026-12-14", "gratitude", { text: "my sister" })], "2026-12-14", acts);
    expect(JSON.stringify(lines)).not.toContain("sister");
  });
  it("nothing on a quiet day", () => {
    expect(dayDetail([], "2026-12-14", acts)).toEqual([]);
  });
});

describe("month wording", () => {
  it("has no guilt words", () => {
    const text = Object.entries(strings).filter(([k]) => k.startsWith("month.")).map(([, v]) => v.en).join(" ").toLowerCase();
    for (const w of ["missed", "failed", "streak", "only", "should", "behind"]) expect(text).not.toContain(w);
  });
});
