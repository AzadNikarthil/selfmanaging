import { useSyncExternalStore } from "react";
import type { Lang } from "@swa/content";

/** Language preference for this device (not personal data, so it stays after sign-out). */
const KEY = "swa.lang";
const listeners = new Set<() => void>();
export const getLang = (): Lang => (localStorage.getItem(KEY) === "ml" ? "ml" : "en");
export function setLang(l: Lang) {
  localStorage.setItem(KEY, l);
  document.documentElement.lang = l;
  listeners.forEach((f) => f());
}
export const useLang = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, getLang);
