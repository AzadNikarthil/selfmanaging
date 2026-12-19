/** Design tokens shared by web (CSS variables) and Android (StyleSheet). Kerala backwater palette: calm, never alarming. */
export const color = {
  mist: "#EEF2F0", // app background
  paper: "#FFFFFF", // surfaces
  kayal: "#1F4E4A", // primary text + actions (backwater teal)
  ink: "#22302E", // body text
  muted: "#5B6B68", // secondary text (AA on mist)
  leaf: "#5E8C61", // done / progress, never "success!" fireworks (borders, dots, bars: not text)
  leafText: "#3E6B42", // "done" text on the done-tile tint (AA; leaf itself is only 3.6:1 there)
  doneBg: "#F3F8F3", // done-tile tint
  dusk: "#8E7CC3", // evening + reflection activities
  sun: "#E8B04B", // small celebrations only
  line: "#D5DEDA",
} as const;

/** Greeting band tint by part of day. */
export const dayTint = {
  morning: { bg: "#F6E7C8", fg: "#5A4317" },
  day: { bg: "#D7E9E1", fg: "#1F4E4A" },
  evening: { bg: "#E4DDF3", fg: "#3F3466" },
  night: { bg: "#27324A", fg: "#E8ECF6" },
} as const;

export const font = {
  display: "'Baloo Chettan 2', 'Noto Sans Malayalam', sans-serif",
  body: "'Atkinson Hyperlegible', 'Noto Sans Malayalam', sans-serif",
} as const;

export const radius = { tile: 18, pill: 999 } as const;
export const space = (n: number) => n * 4;
/** Minimum touch target (px / dp) — generous for tired hands. */
export const touch = 56;

export type PartOfDay = keyof typeof dayTint;
export function partOfDay(d = new Date()): PartOfDay {
  const h = d.getHours();
  return h < 5 ? "night" : h < 12 ? "morning" : h < 17 ? "day" : h < 21 ? "evening" : "night";
}
