import { createAuth, createLogSync, type Session } from "@swa/api-client";

const KEY = "swa.session";
// localStorage for now; move the refresh token to an httpOnly cookie before public launch.
export const auth = createAuth("/api/v1", {
  async load() {
    try { return JSON.parse(localStorage.getItem(KEY) ?? "null") as Session | null; } catch { return null; }
  },
  async save(s) { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); },
});

// Activity logs: local copy + queue in localStorage, synced to the account.
const LOGS = "swa.logs";
export const logs = createLogSync(auth, {
  async load() { return localStorage.getItem(LOGS); },
  async save(d) { if (d) localStorage.setItem(LOGS, d); else localStorage.removeItem(LOGS); },
});

const PLAN = "swa.plan";
export const planCache = {
  async load() { return localStorage.getItem(PLAN); },
  async save(d: string | null) { if (d) localStorage.setItem(PLAN, d); else localStorage.removeItem(PLAN); },
};
