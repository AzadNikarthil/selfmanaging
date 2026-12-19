/**
 * What each activity asks for, how its answer is checked, and how it is summed up on its tile.
 * One definition for the server (validation) and both apps (screens), so they can never disagree.
 */
import type { Activity } from "./index.ts";

export type Text = { en: string; ml: string | null };
const t = (en: string): Text => ({ en, ml: null });

export type Field =
  | { key: string; kind: "checks"; label: Text; options: string[] } // tick any of a fixed list
  | { key: string; kind: "list"; label: Text; max: number; itemMax: number } // the user's own short items
  | { key: string; kind: "text"; label: Text; max: number; optional?: boolean; multiline?: boolean }
  | { key: string; kind: "time"; label: Text; optional?: boolean } // HH:MM
  | { key: string; kind: "number"; label: Text; min: number; max: number; unit: Text }
  | { key: string; kind: "choice"; label: Text; options: Choice[]; optional?: boolean }; // one tap from a few options

export type Choice = { value: string | number; label: Text; face?: string };

/**
 * The mood check-in scale (EM-1): five faces, one tap. Placeholder wording until the psychologist approves it.
 * No red anywhere, and no face is "bad": the lowest is simply "Very low".
 */
export const moodScale: Choice[] = [
  { value: 1, face: "😞", label: t("Very low") },
  { value: 2, face: "🙁", label: t("Low") },
  { value: 3, face: "😐", label: t("Okay") },
  { value: 4, face: "🙂", label: t("Good") },
  { value: 5, face: "😄", label: t("Very good") },
];

export type Form = { fields: Field[]; intro?: Text; needOne?: boolean /* at least one field filled */ };
export type Value = Record<string, unknown>;

const longText = (key: string, label: string, optional = false): Field => ({ key, kind: "text", label: t(label), max: 1000, multiline: true, optional });

/** The form for an activity that is opened on its own screen; null for counters (logged by tapping +). */
export function formFor(a: Activity): Form | null {
  switch (a.id) {
    case "no_harm":
      return { intro: t("Finish the sentence in your own words. Only you can see it."), fields: [longText("reason", "I will not harm myself, as …")] };
    case "reflection":
      return {
        needOne: true,
        intro: t("Write as little or as much as you like."),
        fields: [
          { key: "word", kind: "text", label: t("Today in one word"), max: 40, optional: true },
          { key: "sentence", kind: "text", label: t("Today in one sentence"), max: 200, optional: true },
          longText("lines", "A few lines about today", true),
        ],
      };
    case "affirmation": return { fields: [longText("text", "A line to carry you through tomorrow")] };
    case "gratitude": return { fields: [longText("text", "Something you appreciate about yourself, or someone who helped today")] };
    case "boundaries": return { fields: [longText("text", "A sentence that protects your space")] };
    case "joy_list":
      return { intro: t("Things that make you happy or help you relax. Five is a nice number; any number is fine."),
        fields: [{ key: "items", kind: "list", label: t("My list"), max: 12, itemMax: 100 }] };
    case "sleep_log":
      return {
        fields: [
          { key: "bed", kind: "time", label: t("Went to bed") },
          { key: "asleep", kind: "time", label: t("Fell asleep (roughly)"), optional: true },
          { key: "woke", kind: "time", label: t("Woke up") },
          { key: "wakeups", kind: "choice", label: t("Woke up in the night"), optional: true,
            options: ["0", "1", "2", "3+"].map((v) => ({ value: v, label: t(v === "0" ? "Not at all" : v === "1" ? "Once" : v === "2" ? "Twice" : "3 or more") })) },
          { key: "dreamt", kind: "choice", label: t("Any dreams?"), optional: true,
            options: [{ value: "yes", label: t("Yes") }, { value: "no", label: t("No") }, { value: "unsure", label: t("Not sure") }] },
          longText("disturbances", "Anything that disturbed your sleep?", true),
        ],
      };
    case "mood":
      return { fields: [{ key: "score", kind: "choice", label: t("How are you today?"), options: moodScale }] };
    case "exercise":
      return { fields: [{ key: "minutes", kind: "number", label: t("How long"), min: 1, max: 300, unit: t("minutes") }] };
  }
  if (a.type === "checklist" && Array.isArray(a.config?.items))
    return { fields: [{ key: "done", kind: "checks", label: t("What did you do?"), options: a.config.items as string[] }], needOne: true };
  return null;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim() !== "" : v !== undefined && v !== null);

/** Why a value cannot be saved for this activity, in calm words; null when it is fine. */
export function validateValue(a: Activity, value: Value): string | null {
  if (a.type === "counter") {
    const n = value.n;
    return Object.keys(value).length === 1 && Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 50 ? null : "A counter entry is { n: 1..50 }.";
  }
  const form = formFor(a);
  if (!form) return "This activity cannot be logged yet.";
  const keys = new Set(form.fields.map((f) => f.key));
  for (const k of Object.keys(value)) if (!keys.has(k)) return `Unexpected field "${k}".`;
  for (const f of form.fields) {
    const v = value[f.key];
    if (!filled(v)) {
      if (f.kind === "checks" || f.kind === "list" || ("optional" in f && f.optional) || form.needOne) continue;
      return `Please fill in "${f.label.en}".`;
    }
    switch (f.kind) {
      case "checks":
        if (!Array.isArray(v) || v.some((x) => !f.options.includes(x as string)) || new Set(v).size !== v.length) return "Please choose from the list.";
        break;
      case "list":
        if (!Array.isArray(v) || v.length > f.max || v.some((x) => typeof x !== "string" || x.trim() === "" || x.length > f.itemMax))
          return `Up to ${f.max} items, each up to ${f.itemMax} characters.`;
        break;
      case "text":
        if (typeof v !== "string" || v.length > f.max) return `"${f.label.en}" can be up to ${f.max} characters.`;
        break;
      case "time":
        if (typeof v !== "string" || !TIME.test(v)) return `Please give "${f.label.en}" as a time, like 22:30.`;
        break;
      case "choice":
        if (!f.options.some((o) => o.value === v)) return `Please choose one for "${f.label.en}".`;
        break;
      case "number":
        if (!Number.isInteger(v) || (v as number) < f.min || (v as number) > f.max) return `"${f.label.en}" is a number from ${f.min} to ${f.max}.`;
        break;
    }
  }
  if (form.needOne && !form.fields.some((f) => filled(value[f.key]))) return "Write or choose at least one thing.";
  return null;
}

/** Minutes from bed to waking, across midnight; null if the times are missing. */
export function sleepMinutes(v: Value): number | null {
  const toMin = (s: unknown) => (typeof s === "string" && TIME.test(s) ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : null);
  const bed = toMin(v.asleep) ?? toMin(v.bed);
  const woke = toMin(v.woke);
  if (bed === null || woke === null) return null;
  return (woke - bed + 1440) % 1440;
}

export const hoursText = (min: number) => `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;

/** A short, calm line for the tile once something is logged today. */
export function summarize(a: Activity, v: Value): string {
  const form = formFor(a);
  if (a.id === "sleep_log") { const m = sleepMinutes(v); return m === null ? "Noted" : `About ${hoursText(m)} of sleep`; }
  if (a.id === "exercise") return `${v.minutes} minutes`;
  if (a.id === "mood") return moodScale.find((m) => m.value === v.score)?.label.en ?? "Noted";
  const f = form?.fields[0];
  if (f?.kind === "checks") return `${(v.done as string[] | undefined)?.length ?? 0} of ${f.options.length} done`;
  if (f?.kind === "list") return `${(v.items as string[] | undefined)?.length ?? 0} on your list`;
  return "Written today";
}
