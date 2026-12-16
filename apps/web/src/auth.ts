import { createAuth, type Session } from "@swa/api-client";

const KEY = "swa.session";
// localStorage for now; move the refresh token to an httpOnly cookie before public launch.
export const auth = createAuth("/api/v1", {
  async load() {
    try { return JSON.parse(localStorage.getItem(KEY) ?? "null") as Session | null; } catch { return null; }
  },
  async save(s) { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); },
});
