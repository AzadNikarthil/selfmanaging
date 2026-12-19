import { useSyncExternalStore } from "react";
import { File, Paths } from "expo-file-system";

/**
 * "Keep reminders private" for this phone (a device setting, kept after sign-out). On by default: a reminder on the
 * lock screen says only "A gentle reminder", so family members picking up the phone do not see what it is for.
 */
const file = () => new File(Paths.document, "swa-discreet.txt");
let discreet = (() => { try { const f = file(); return !(f.exists && f.textSync() === "off"); } catch { return true; } })();
const listeners = new Set<() => void>();
export const getDiscreet = () => discreet;
export function setDiscreet(on: boolean) {
  discreet = on;
  try { const f = file(); if (!f.exists) f.create(); void f.write(on ? "on" : "off"); } catch { /* applies until restart */ }
  listeners.forEach((f) => f());
}
export const useDiscreet = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, getDiscreet);

/**
 * "Pause reminders" for this phone: the last quiet day (YYYY-MM-DD), or null. Reminders come back on their own the day
 * after (reminders.ts schedules dated alarms from then on), even if the app is not opened.
 */
const pauseFile = () => new File(Paths.document, "swa-pause.txt");
let pausedUntil: string | null = (() => { try { const f = pauseFile(); const t = f.exists ? f.textSync().trim() : ""; return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null; } catch { return null; } })();
const pauseListeners = new Set<() => void>();
export const getPausedUntil = () => pausedUntil;
export function setPausedUntil(day: string | null) {
  pausedUntil = day;
  try { const f = pauseFile(); if (!f.exists) f.create(); void f.write(day ?? ""); } catch { /* applies until restart */ }
  pauseListeners.forEach((f) => f());
}
export const usePausedUntil = () => useSyncExternalStore((f) => { pauseListeners.add(f); return () => { pauseListeners.delete(f); }; }, getPausedUntil);
