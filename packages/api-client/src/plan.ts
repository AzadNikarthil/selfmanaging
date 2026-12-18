import type { components } from "./schema";
import type { Auth } from "./auth";

export type PlanItem = components["schemas"]["PlanItem"];

/** Plan calls shared by web and Android. Each returns null when the server could not be reached or refused. */
export function planApi(auth: Auth) {
  const safe = async <T>(p: Promise<{ data?: T; response: Response }>) => {
    try { const r = await p; return r.response.ok ? (r.data ?? (true as T)) : null; } catch { return null; }
  };
  return {
    load: async () => (await safe(auth.api.GET("/me/plan")))?.items ?? null,
    save: (id: string, reminders: string[]) =>
      safe(auth.api.PUT("/me/plan/activities/{id}", { params: { path: { id } }, body: { reminders } })),
    remove: async (id: string) =>
      (await safe(auth.api.DELETE("/me/plan/activities/{id}", { params: { path: { id } } }))) !== null,
  };
}
