import { describe, expect, it } from "vitest";
import {
  activities, addDays, celebration, dueOn, nextDue, pauseChoices, pauseUntil, pickable, reminderSchedule, reminderTimes,
  templateAdds, templates, weekdayName, strings, type PlanLike,
} from "../src/index.ts";

const at = (day: string, time = "08:00") => new Date(`${day}T${time}:00`);
const item = (over: Partial<PlanLike> = {}): PlanLike => ({ activityId: "water", reminders: [], addedAt: at("2026-12-01").toISOString(), ...over });

describe("ready plans", () => {
  it("every template is a goal with 3 or more activities a user can pick, no repeats", () => {
    expect(templates.length).toBeGreaterThanOrEqual(4);
    for (const tpl of templates) {
      expect(tpl.goal.en).toBeTruthy(); expect(tpl.lead.en).toBeTruthy();
      expect(tpl.items.length).toBeGreaterThanOrEqual(3);
      const ids = tpl.items.map((i) => i.activityId);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(pickable(activities.find((a) => a.id === id)!), id).toBe(true);
    }
  });
  it("template reminders are valid times, intervals start from a reminder and end later the same day", () => {
    for (const i of templates.flatMap((x) => x.items)) {
      for (const r of i.reminders ?? []) expect(r).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
      if (i.interval) { expect(i.reminders?.length).toBeTruthy(); expect(i.interval.until > i.reminders![0]).toBe(true); }
      if (i.everyDays) expect(i.everyDays).toBeGreaterThanOrEqual(2);
    }
  });
  it("adds only what is missing: your own choices are kept", () => {
    const sleep = templates.find((x) => x.id === "sleep")!;
    expect(templateAdds(sleep, []).length).toBe(sleep.items.length);
    expect(templateAdds(sleep, ["sleep_log", "water"]).map((i) => i.activityId)).toEqual(["sleep_hygiene", "gratitude"]);
    expect(templateAdds(sleep, sleep.items.map((i) => i.activityId))).toEqual([]);
  });
});

describe("how often", () => {
  it("every day is always due; every 2 days counts from the day it was added", () => {
    expect(dueOn(item(), "2026-12-19")).toBe(true);
    const two = item({ everyDays: 2 });
    expect(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].map((d) => dueOn(two, d))).toEqual([true, false, true, false]);
    expect(dueOn(two, "2026-11-29")).toBe(true); // before it was added: still a sane answer, no negative modulo
  });
  it("once a week falls on the same weekday", () => {
    const wk = item({ everyDays: 7 });
    expect(weekdayName("2026-12-01")).toBe("Tuesday");
    expect(nextDue(wk, "2026-12-02")).toBe("2026-12-08");
    expect(nextDue(wk, "2026-12-08")).toBe("2026-12-08");
  });
  it("crosses month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    const three = item({ everyDays: 3, addedAt: at("2026-12-30").toISOString() });
    expect(nextDue(three, "2026-12-31")).toBe("2027-01-02");
  });
});

describe("reminder times", () => {
  it("expands every N hours after the first time, up to and including 'until'", () => {
    expect(reminderTimes(item({ reminders: ["09:00"], interval: { everyHours: 2, until: "15:00" } }))).toEqual(["09:00", "11:00", "13:00", "15:00"]);
    expect(reminderTimes(item({ reminders: ["09:30"], interval: { everyHours: 3, until: "17:00" } }))).toEqual(["09:30", "12:30", "15:30"]);
  });
  it("no interval or no first time → just the chosen times, sorted, no doubles", () => {
    expect(reminderTimes(item({ reminders: ["20:00", "08:00"] }))).toEqual(["08:00", "20:00"]);
    expect(reminderTimes(item({ interval: { everyHours: 1, until: "12:00" } }))).toEqual([]);
    expect(reminderTimes(item({ reminders: ["09:00", "11:00"], interval: { everyHours: 2, until: "11:00" } }))).toEqual(["09:00", "11:00"]);
  });
});

describe("reminder schedule", () => {
  const now = at("2026-12-19", "10:00");
  it("every-day activities ring daily (one repeating alarm per time)", () => {
    const s = reminderSchedule([item({ reminders: ["09:00"], interval: { everyHours: 4, until: "17:00" } })], now);
    expect(s.map((a) => a.id)).toEqual(["water@09:00", "water@13:00", "water@17:00"]);
    expect(s.every((a) => !a.day)).toBe(true);
  });
  it("every 2 days → dated alarms on due days only, none already past today", () => {
    const s = reminderSchedule([item({ activityId: "exercise", reminders: ["07:00", "18:00"], everyDays: 2 })], now, null, 6);
    // added 1 Dec → due on odd dates: 19 (only 18:00 left), 21, 23
    expect(s.map((a) => `${a.day} ${a.hour}`)).toEqual(["2026-12-19 18", "2026-12-21 7", "2026-12-21 18", "2026-12-23 7", "2026-12-23 18"]);
  });
  it("paused: nothing until the pause ends, then reminders come back on their own", () => {
    const s = reminderSchedule([item({ reminders: ["09:00"] })], now, "2026-12-21", 5);
    expect(s.map((a) => a.day)).toEqual(["2026-12-22", "2026-12-23"]);
    expect(s[0]).toMatchObject({ id: "water@2026-12-22T09:00", hour: 9, minute: 0 });
  });
  it("a pause that ended yesterday no longer counts", () => {
    expect(reminderSchedule([item({ reminders: ["09:00"] })], now, "2026-12-18").every((a) => !a.day)).toBe(true);
  });
  it("never more than the cap, and an empty plan schedules nothing", () => {
    const busy = Array.from({ length: 10 }, (_, i) => item({ activityId: `a${i}`, reminders: ["06:00"], interval: { everyHours: 1, until: "22:00" } }));
    expect(reminderSchedule(busy, now, "2026-12-19", 14, 300)).toHaveLength(300);
    expect(reminderSchedule([], now)).toEqual([]);
  });
  it("pause choices: on, 1 day (today only), 3 days, a week", () => {
    expect(pauseChoices).toEqual([0, 1, 3, 7]);
    expect(pauseUntil(0, now)).toBeNull();
    expect(pauseUntil(1, now)).toBe("2026-12-19");
    expect(pauseUntil(7, now)).toBe("2026-12-25");
  });
});

describe("small celebrations", () => {
  const T = "2026-12-19";
  const e = (activityId: string, day = T) => ({ activityId, day, value: {} });
  it("the very first entry is a bigger moment", () => {
    expect(celebration([e("water")], { activityId: "water", day: T }, ["water"], T)).toMatchObject({ key: "first", big: true });
  });
  it("everything planned done today → the big one; one of several is a quiet line", () => {
    const plan = ["water", "sleep_log"];
    expect(celebration([e("water", "2026-12-18"), e("water")], { activityId: "water", day: T }, plan, T)).toMatchObject({ key: "done", big: false });
    expect(celebration([e("water"), e("sleep_log")], { activityId: "sleep_log", day: T }, plan, T)).toMatchObject({ key: "allDone", big: true });
  });
  it("lines vary through the day and never count streaks or misses", () => {
    const texts = new Set([1, 2, 3].map((n) => celebration([e("x0", "2026-12-01"), ...Array.from({ length: n }, (_, i) => e(`a${i}`))],
      { activityId: `a${n - 1}`, day: T }, [], T).text));
    expect(texts.size).toBe(3);
    for (const tx of texts) expect(tx).not.toMatch(/streak|missed|again|fail|only/i);
  });
  it("filling in yesterday says so", () => {
    expect(celebration([e("water"), e("food", "2026-12-18")], { activityId: "food", day: "2026-12-18" }, [], T).key).toBe("yesterday");
  });
  it("an activity outside today's plan never claims 'everything done'", () => {
    expect(celebration([e("water"), e("dance")], { activityId: "dance", day: T }, ["water"], T).key).toBe("done");
  });
});

describe("group 3 wording", () => {
  it("is kind, with Malayalam still to come", () => {
    const keys = Object.keys(strings).filter((k) => /^(choose\.(goal|often|every|weekly|repeat|noRepeat|hour|until|more)|today\.restDay|activity\.(when|today|yesterday)|account\.pause)/.test(k));
    expect(keys.length).toBeGreaterThanOrEqual(20);
    for (const k of keys) expect(strings[k as keyof typeof strings].en).not.toMatch(/missed|failed|lazy|should have/i);
  });
});
