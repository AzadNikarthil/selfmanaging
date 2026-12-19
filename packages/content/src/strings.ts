/**
 * UI text in English and Malayalam. Malayalam stays null until a translator writes it and Azad approves it;
 * until then every screen falls back to English (CLAUDE.md: EN only in UI until Malayalam is approved).
 */
import type { Text } from "./forms.ts";

export type Lang = "en" | "ml";
export const languages: { id: Lang; name: string }[] = [{ id: "en", name: "English" }, { id: "ml", name: "മലയാളം" }];

const s = (en: string): Text => ({ en, ml: null });
export const strings = {
  "greet.morning": s("Good morning"),
  "greet.day": s("Good afternoon"),
  "greet.evening": s("Good evening"),
  "greet.night": s("Still awake?"),
  "today.lead": s("Pick one small thing. That is enough for now."),
  "part.morning": s("This morning"),
  "part.day": s("Through the day"),
  "part.evening": s("This evening"),
  "part.night": s("Before sleep"),
  "today.empty": s("Nothing chosen yet. When you are ready, pick one or two small things."),
  "today.choose": s("Choose activities"),
  "today.change": s("Change my activities"),
  "today.week": s("Your week"),
  "today.loadFailed": s("Your activities could not be loaded just now. They are safe; try again in a moment."),
  "tile.open": s("Open"),
  "tile.counterDone": s("Done for today. Well looked after."),
  "choose.title": s("Your day, your choice"),
  "choose.lead": s("Start small. Two or three things is plenty. You can change this any time."),
  "choose.soon": s("Coming soon"),
  "choose.remind": s("Remind me at (optional)"),
  "common.done": s("Done"),
  "common.notNow": s("Not now"),
  "common.back": s("Back"),
  "common.save": s("Save"),
  "common.saveFailed": s("That did not save. Check your connection and try again."),
  "activity.savedLocal": s("Saved. It will reach your account when you are online."),
  "activity.again": s("You can change today's entry and save again."),
  "week.title": s("Your week"),
  "week.lead": s("A gentle look back. No scores, just what you did."),
  "week.sleep": s("Sleep"),
  "week.sleepAvg": s("On average about {hours} a night, over {nights} nights."),
  "week.sleepOne": s("About {hours} of sleep, on the one night you noted it."),
  "week.sleepNone": s("Log your sleep in the morning to see it here."),
  "week.water": s("Water"),
  "week.waterAvg": s("About {n} glasses a day, on days you noted it."),
  "week.most": s("What you came back to"),
  "week.days": s("{n} days"),
  "week.day": s("1 day"),
  "help.title": s("If it gets heavy"),
  "help.body": s("Tele-MANAS is free and open all day and night."),
  "help.call": s("call 14416"),
  "help.more": s("More help"),
  "account.signedInAs": s("Signed in as {name}"),
  "account.signOut": s("Sign out"),
  "account.language": s("Language"),
  "account.mlSoon": s("Malayalam is being written. Until it is ready, you will see English."),
} satisfies Record<string, Text>;
export type StringKey = keyof typeof strings;

/** Text in the chosen language, falling back to English; {placeholders} filled from vars. */
export function tr(key: StringKey, lang: Lang = "en", vars: Record<string, string | number> = {}): string {
  const x = strings[key];
  const raw = (lang === "ml" && x.ml) || x.en;
  return raw.replace(/\{(\w+)\}/g, (_m, k) => String(vars[k] ?? `{${k}}`));
}

/** Pick a bilingual catalogue text ({en, ml}) in the chosen language. */
export const pick = (x: Text, lang: Lang = "en") => (lang === "ml" && x.ml) || x.en;
