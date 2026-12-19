/**
 * Activity catalogue, from the psychologist's doc "Self Managing App." (#1–19 for MVP).
 * English text follows the doc; Malayalam (ml) is still to be written and approved — null until then.
 */
import type { PartOfDay } from "@swa/design";

export type ActivityType = "counter" | "checklist" | "timed_log" | "text_template" | "scale_note" | "media";
export type Section = "self_care" | "sleep" | "somatic" | "journaling" | "emotional";

export interface Activity {
  id: string;
  no: number; // number in the doc
  section: Section;
  type: ActivityType;
  when: PartOfDay[];
  title: { en: string; ml: string | null };
  hint: { en: string; ml: string | null };
  config?: Record<string, unknown>;
  /** placeholder = shown but not yet usable (text pending); hidden = not offered at all. Absent = ready. */
  status?: "placeholder" | "hidden";
}

const a = (no: number, id: string, section: Section, type: ActivityType, when: PartOfDay[], en: string, hint: string, config?: Record<string, unknown>): Activity =>
  ({ no, id, section, type, when, title: { en, ml: null }, hint: { en: hint, ml: null }, config });

export const sections: Record<Section, { en: string; ml: string | null }> = {
  self_care: { en: "Self care", ml: null },
  sleep: { en: "Sleep", ml: null },
  somatic: { en: "Body", ml: null },
  journaling: { en: "Journaling", ml: null },
  emotional: { en: "Feelings", ml: null },
};

export const activities: Activity[] = [
  // Not from the psychologist's doc: the daily one-tap check-in from requirements EM-1 (MUST). On Today for everyone,
  // never chosen. Wording is a placeholder until the psychologist approves it (#18–19 text still awaited).
  a(0, "mood", "emotional", "scale_note", ["morning", "day", "evening", "night"], "How are you today?", "One tap. You can change it any time today.", { daily: true }),
  a(1, "water", "self_care", "counter", ["morning", "day", "evening"], "Water", "A glass each hour", { unit: "glass", goal: 8 }),
  a(1, "food", "self_care", "counter", ["morning", "day", "evening"], "Meals", "Two or three meals, or as many as suits you", { unit: "meal", goal: 3 }),
  a(2, "hygiene", "self_care", "checklist", ["morning", "evening"], "Personal care", "Bathing, oiling, massaging", { items: ["Bath", "Oiling", "Massage"] }),
  a(3, "space", "self_care", "checklist", ["morning", "evening"], "My space", "Bed, clothes, room, bag", { items: ["Made the bed", "Clothes for washing", "Washed clothes", "Cleaned the room", "Packed my bag"] }),
  a(4, "no_harm", "self_care", "text_template", ["morning"], "My promise", "I give myself assurance that I will not harm myself, as …", { template: "I, {name}, give myself assurance that I will not harm myself, as {reason}." }),
  a(5, "sleep_hygiene", "sleep", "checklist", ["night"], "Getting ready for sleep", "Less water 2 hours before bed, toilet before sleep, a neat bed", { items: ["Less water 2 hours before bed", "Toilet before bed", "Neat bed"] }),
  a(6, "sleep_log", "sleep", "timed_log", ["morning"], "Last night's sleep", "Went to bed, fell asleep, woke up, anything that disturbed you", { fields: ["bed", "asleep", "woke", "disturbances", "dreams"] }),
  a(7, "micro_moves", "somatic", "counter", ["day"], "Little movements", "A small exercise every hour, like 10 squats", { unit: "set", goal: 6 }),
  a(8, "exercise", "somatic", "timed_log", ["morning", "evening"], "Exercise", "15 to 45 minutes", { minutes: [15, 45] }),
  { ...a(9, "move_music", "somatic", "media", ["day", "evening"], "Move to music", "A short song and simple movements"), status: "placeholder" }, // needs the recordings
  { ...a(10, "body_relax", "somatic", "media", ["evening", "night"], "Body relaxation", "Follow a recorded guide"), status: "placeholder" }, // needs the recordings
  a(11, "dance", "somatic", "counter", ["day", "evening"], "Dance", "To a song you know", { unit: "song", goal: 1 }),
  a(12, "joy_list", "journaling", "checklist", ["day"], "Things that bring joy", "Your own lists: 5 that make you happy, 5 that relax you", { userItems: true, min: 5 }),
  a(13, "reflection", "journaling", "text_template", ["evening"], "How was today?", "One word, one sentence, a few lines", { fields: ["word", "sentence", "lines"] }),
  a(14, "affirmation", "journaling", "text_template", ["evening"], "Words for tomorrow", "Write a line to carry you through tomorrow"),
  a(15, "gratitude", "journaling", "text_template", ["evening"], "Thanks", "Appreciate yourself, thank someone who helped today"),
  a(16, "boundaries", "journaling", "text_template", ["day"], "My boundaries", "A statement that protects your space"),
  { ...a(17, "safety_net", "journaling", "media", ["morning", "day", "evening", "night"], "Safety net", "People and numbers to reach when it gets hard"), status: "placeholder" },
  { ...a(18, "thermometer", "emotional", "scale_note", ["morning", "day", "evening"], "How warm or heavy do I feel?", "Feelings thermometer", { min: 0, max: 10 }), status: "hidden" },
  { ...a(19, "mood_diary", "emotional", "scale_note", ["evening"], "Mood diary", "What happened, how it felt, how I showed it", { fields: ["reason", "experience", "expression"] }), status: "hidden" },
];

/** Activities offered to users (hidden ones left out). */
export const catalogue = activities.filter((x) => x.status !== "hidden");
/** Activities that can be logged (placeholders and hidden ones cannot). */
export const choosable = (x: Activity) => !x.status;
/** On Today for everyone without being chosen (the mood check-in). */
export const isDaily = (x: Activity) => x.config?.daily === true;
/** Activities a user can add to their plan in "Your day, your choice". */
export const pickable = (x: Activity) => choosable(x) && !isDaily(x);

export * from "./privacy.ts";
export * from "./forms.ts";
export * from "./week.ts";
export * from "./month.ts";
export * from "./safety.ts";
export * from "./habit.ts";
export * from "./strings.ts";
