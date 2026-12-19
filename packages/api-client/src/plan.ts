import type { components } from "./schema";
import type { Auth } from "./auth";
import type { LogStorage } from "./logs";

export type PlanItem = components["schemas"]["PlanItem"];
/** How often: every N days (1 = daily) and an optional repeat every N hours after the first reminder. */
export type PlanOptions = { everyDays?: number; interval?: PlanItem["interval"] };

/**
 * Plan calls shared by web and Android. Each returns null when the server could not be reached or refused.
 * With a cache, the last plan loaded is kept per account so Today still shows it offline.
 */
export function planApi(auth: Auth, cache?: LogStorage) {
  const safe = async <T>(p: Promise<{ data?: T; response: Response }>) => {
    try { const r = await p; return r.response.ok ? (r.data ?? (true as T)) : null; } catch { return null; }
  };
  const remember = (items: PlanItem[]) =>
    cache?.save(JSON.stringify({ userId: auth.user?.id, items })).catch(() => {});
  return {
    async load(): Promise<PlanItem[] | null> {
      const items = (await safe(auth.api.GET("/me/plan")))?.items ?? null;
      if (items) { await remember(items); return items; }
      try {
        const c = JSON.parse((await cache?.load()) ?? "null") as { userId?: string; items: PlanItem[] } | null;
        return c && c.userId === auth.user?.id ? c.items : null;
      } catch { return null; }
    },
    /** Keep the cache in step after a change made through save/remove. */
    remember,
    /** Replaces the whole item: pass the current options again when only the time changes. */
    save: (id: string, reminders: string[], opts: PlanOptions = {}) =>
      safe(auth.api.PUT("/me/plan/activities/{id}", {
        params: { path: { id } }, body: { reminders, everyDays: opts.everyDays ?? 1, interval: opts.interval ?? null } })),
    remove: async (id: string) =>
      (await safe(auth.api.DELETE("/me/plan/activities/{id}", { params: { path: { id } } }))) !== null,
    /** On sign-out. */
    forget: () => cache?.save(null).catch(() => {}),
  };
}
