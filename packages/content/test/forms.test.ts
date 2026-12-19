import { describe, expect, it } from "vitest";
import { activities, catalogue, grounding, choosable, formFor, helplines, hoursText, languages, pick, sleepMinutes, strings, summarize, tr, validateValue, weekSummary } from "../src/index.ts";

const act = (id: string) => activities.find((a) => a.id === id)!;

describe("every choosable activity can be logged", () => {
  it.each(catalogue.filter(choosable).map((a) => [a.id, a.type] as const))("%s (%s) has a counter or a form", (id, type) => {
    const a = act(id);
    expect(type === "counter" || formFor(a) !== null).toBe(true);
  });
  it("placeholders have no form yet", () => {
    for (const a of catalogue.filter((x) => x.status === "placeholder")) expect(formFor(a), a.id).toBeNull();
  });
});

describe("validateValue", () => {
  it.each([
    ["water", { n: 1 }],
    ["hygiene", { done: ["Bath"] }],
    ["space", { done: ["Made the bed", "Packed my bag"] }],
    ["sleep_hygiene", { done: ["Neat bed"] }],
    ["joy_list", { items: ["Music", "A walk by the backwater"] }],
    ["no_harm", { reason: "my family needs me" }],
    ["reflection", { word: "calm" }],
    ["reflection", { lines: "Long day, but okay." }],
    ["affirmation", { text: "I can take tomorrow one step at a time." }],
    ["gratitude", { text: "Thank you to Amma." }],
    ["boundaries", { text: "I can say no to extra work on Sundays." }],
    ["sleep_log", { bed: "23:00", woke: "06:30" }],
    ["sleep_log", { bed: "23:00", asleep: "23:40", woke: "06:30", disturbances: "", dreams: "a boat" }],
    ["exercise", { minutes: 30 }],
  ])("accepts %s %j", (id, v) => {
    expect(validateValue(act(id), v)).toBeNull();
  });

  it.each([
    ["water", { n: 0 }],
    ["water", { n: 1, x: 1 }],
    ["hygiene", { done: ["Swimming"] }],
    ["hygiene", { done: ["Bath", "Bath"] }],
    ["hygiene", { done: [] }],
    ["hygiene", {}],
    ["joy_list", { items: Array.from({ length: 13 }, (_, i) => `x${i}`) }],
    ["joy_list", { items: [""] }],
    ["joy_list", { items: ["x".repeat(101)] }],
    ["no_harm", {}],
    ["no_harm", { reason: "   " }],
    ["no_harm", { reason: "x".repeat(1001) }],
    ["reflection", {}],
    ["reflection", { word: "x".repeat(41) }],
    ["affirmation", { text: 5 }],
    ["sleep_log", { bed: "23:00" }],
    ["sleep_log", { bed: "11pm", woke: "06:30" }],
    ["sleep_log", { bed: "24:00", woke: "06:30" }],
    ["exercise", { minutes: 0 }],
    ["exercise", { minutes: 301 }],
    ["exercise", { minutes: 2.5 }],
    ["exercise", { minutes: 30, mood: "ok" }],
    ["move_music", {}],
  ])("refuses %s %j with a calm message", (id, v) => {
    const msg = validateValue(act(id), v as Record<string, unknown>);
    expect(msg).toBeTypeOf("string");
    expect(msg).not.toMatch(/\b(invalid|error|failed|wrong)\b/i);
  });
});

describe("sleep and summaries", () => {
  it.each([
    [{ bed: "23:00", woke: "06:30" }, 450],
    [{ bed: "23:00", asleep: "23:30", woke: "06:30" }, 420],
    [{ bed: "01:00", woke: "08:00" }, 420],
    [{ bed: "22:00", woke: "22:00" }, 0],
    [{ bed: "23:00" }, null],
  ])("sleepMinutes(%j) = %s", (v, m) => expect(sleepMinutes(v)).toBe(m));

  it("formats hours calmly", () => {
    expect(hoursText(450)).toBe("7 h 30 min");
    expect(hoursText(420)).toBe("7 h");
  });

  it.each([
    ["sleep_log", { bed: "23:00", woke: "06:30" }, "About 7 h 30 min of sleep"],
    ["sleep_log", { bed: "23:00" }, "Noted"],
    ["exercise", { minutes: 20 }, "20 minutes"],
    ["space", { done: ["Made the bed", "Packed my bag"] }, "2 of 5 done"],
    ["joy_list", { items: ["a", "b", "c"] }, "3 on your list"],
    ["gratitude", { text: "x" }, "Written today"],
  ])("summarize %s", (id, v, text) => expect(summarize(act(id), v)).toBe(text));
});

describe("weekSummary", () => {
  const today = new Date(2026, 11, 19, 10); // Sat 19 Dec 2026
  const e = (day: string, activityId: string, value: Record<string, unknown> = { n: 1 }) => ({ day, activityId, value });

  it("is gentle on an empty week", () => {
    const w = weekSummary([], today);
    expect(w.days.map((d) => d.label)).toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Today"]);
    expect(w.days[0].day).toBe("2026-12-13");
    expect(w.activeDays).toBe(0);
    expect(w.sleepAvgMin).toBeNull();
    expect(w.waterAvg).toBeNull();
    expect(w.message).toBe("Every day is a fresh start. One small thing is enough.");
  });

  it("counts distinct activities per day, sleep average, water average and what came back most", () => {
    const w = weekSummary([
      e("2026-12-19", "water"), e("2026-12-19", "water"), e("2026-12-19", "water"),
      e("2026-12-18", "water"),
      e("2026-12-19", "sleep_log", { bed: "23:00", woke: "06:30" }),
      e("2026-12-18", "sleep_log", { bed: "23:00", woke: "07:30" }),
      e("2026-12-18", "gratitude", { text: "x" }),
      e("2026-12-01", "water"), // outside the week
      e("2026-12-19", "retired_thing"),
    ], today, (id) => activities.some((a) => a.id === id));
    expect(w.days.at(-1)!.activities).toBe(3);
    expect(w.days.at(-2)!.activities).toBe(3);
    expect(w.activeDays).toBe(2);
    expect(w.sleepAvgMin).toBe(480);
    expect(w.sleepNights).toBe(2);
    expect(w.waterAvg).toBe(2);
    expect(w.most).toEqual([{ activityId: "sleep_log", days: 2 }, { activityId: "water", days: 2 }, { activityId: "gratitude", days: 1 }]);
    expect(w.message).toBe("You looked after yourself on 2 of the last 7 days.");
  });

  it("says one day counts", () => {
    expect(weekSummary([e("2026-12-15", "water")], today).message).toBe("You looked after yourself on 1 day this week. That counts.");
  });

  it("never uses streak or guilt words", () => {
    for (const n of [0, 1, 4, 7]) {
      const es = Array.from({ length: n }, (_, i) => e(`2026-12-${19 - i}`, "water"));
      expect(weekSummary(es, today).message).not.toMatch(/\b(streak|missed|only|failed|should)\b/i);
    }
  });
});

describe("grounding (5-4-3-2-1)", () => {
  it("counts down 5, 4, 3, 2, 1 through the five senses", () => {
    expect(grounding.steps.map((x) => x.n)).toEqual([5, 4, 3, 2, 1]);
    expect(grounding.steps.map((x) => x.sense)).toEqual(["see", "hear", "touch", "smell", "taste"]);
    for (const x of grounding.steps) expect(x.text).toContain(String(x.n));
  });
  it("is short, calm and never pushes", () => {
    for (const t of [grounding.intro, grounding.done, ...grounding.steps.map((x) => x.text)]) {
      expect(t.length).toBeLessThan(120);
      expect(t).not.toMatch(/\b(must|should|failed|wrong you)\b/i);
    }
  });
});

describe("account and reset text", () => {
  it("the under-18 note still points to a helpline", () => {
    expect(tr("auth.under18")).toContain(helplines[0].number);
  });
  it("discreet reminders never name the activity", () => {
    expect(tr("reminder.discreetTitle")).toBe("A gentle reminder");
    for (const a of activities) expect(tr("reminder.discreetTitle") + tr("reminder.body")).not.toContain(a.title.en);
  });
  it("deleting is described honestly: everything, every device, cannot be undone", () => {
    expect(tr("account.deleteNote")).toMatch(/every entry/);
    expect(tr("account.deleteNote")).toMatch(/cannot be undone/);
  });
});

describe("strings and language", () => {
  it("never says '1 nights' or '1 days'", () => {
    expect(tr("week.sleepOne", "en", { hours: "8 h" })).toBe("About 8 h of sleep, on the one night you noted it.");
    expect(tr("week.sleepAvg", "en", { hours: "7 h", nights: 3 })).toBe("On average about 7 h a night, over 3 nights.");
    expect(tr("week.day", "en")).toBe("1 day");
  });

  it("falls back to English while Malayalam is not approved", () => {
    expect(tr("today.choose", "ml")).toBe("Choose activities");
    expect(pick({ en: "Water", ml: null }, "ml")).toBe("Water");
    expect(pick({ en: "Water", ml: "വെള്ളം" }, "ml")).toBe("വെള്ളം");
  });
  it("fills placeholders", () => {
    expect(tr("account.signedInAs", "en", { name: "Anu" })).toBe("Signed in as Anu");
    expect(tr("week.days", "en", { n: 3 })).toBe("3 days");
  });
  it("every string has English and no Malayalam yet; offers both languages", () => {
    for (const [k, v] of Object.entries(strings)) { expect(v.en.trim(), k).not.toBe(""); expect(v.ml, k).toBeNull(); }
    expect(languages.map((l) => l.id)).toEqual(["en", "ml"]);
  });
  it("uses calm words everywhere", () => {
    for (const [k, v] of Object.entries(strings)) expect(v.en, k).not.toMatch(/\b(must|should|failed|missed|error|warning|streak)\b/i);
  });
});

describe("safety net", () => {
  it("lists Tele-MANAS 14416 with a tel: link", () => {
    expect(helplines[0]).toMatchObject({ number: "14416", tel: "tel:14416" });
    for (const h of helplines) expect(h.tel).toBe(`tel:${h.number}`);
  });
});
