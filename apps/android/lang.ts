import { useSyncExternalStore } from "react";
import { File, Paths } from "expo-file-system";
import type { Lang } from "@swa/content";

/** Language preference for this phone (a device setting, kept after sign-out). */
const file = () => new File(Paths.document, "swa-lang.txt");
let current: Lang = (() => { try { const f = file(); return f.exists && f.textSync() === "ml" ? "ml" : "en"; } catch { return "en"; } })();
const listeners = new Set<() => void>();
export const getLang = () => current;
export function setLang(l: Lang) {
  current = l;
  try { const f = file(); if (!f.exists) f.create(); void f.write(l); } catch { /* the choice still applies until restart */ }
  listeners.forEach((f) => f());
}
export const useLang = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, getLang);
