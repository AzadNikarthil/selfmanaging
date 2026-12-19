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
