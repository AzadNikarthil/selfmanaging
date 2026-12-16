import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

export type Session = components["schemas"]["Session"];
export type User = components["schemas"]["User"];
export type RegisterBody = components["schemas"]["RegisterRequest"];
export type LoginBody = components["schemas"]["LoginRequest"];

/** Where the session lives: localStorage on web, SecureStore on Android. */
export interface TokenStore {
  load(): Promise<Session | null>;
  save(session: Session | null): Promise<void>;
}

type AuthResult = { ok: true; user: User } | { ok: false; error: string; message: string };

/**
 * Typed API client that signs requests with the access token and, on a 401, swaps the refresh token
 * once (shared between parallel requests) and retries. A failed refresh signs the user out.
 */
export function createAuth(baseUrl: string, store: TokenStore) {
  let session: Session | null = null;
  let refreshing: Promise<Session | null> | null = null;
  const listeners = new Set<(u: User | null) => void>();
  const raw = createClient<paths>({ baseUrl });
  const api = createClient<paths>({ baseUrl });
  const bodies = new WeakMap<Request, Request>();
  const isAuthPath = (url: string) => url.includes("/auth/");

  async function set(s: Session | null) {
    session = s;
    await store.save(s);
    listeners.forEach((f) => f(s?.user ?? null));
  }

  function refresh() {
    if (!session) return Promise.resolve(null);
    refreshing ??= raw
      .POST("/auth/refresh", { body: { refreshToken: session.refreshToken } })
      .then(async ({ data, response }) => {
        if (data) await set(data);
        else if (response.status === 401) await set(null); // offline/5xx keeps the session for later
        return data ?? null;
      })
      .catch(() => null)
      .finally(() => { refreshing = null; });
    return refreshing;
  }

  api.use({
    onRequest({ request }) {
      if (!session || isAuthPath(request.url)) return request;
      request.headers.set("Authorization", `Bearer ${session.accessToken}`);
      bodies.set(request, request.clone());
      return request;
    },
    // Return undefined to keep the response: returning the same object fails openapi-fetch's
    // instanceof Response check on React Native.
    async onResponse({ request, response }) {
      if (response.status !== 401 || !session || isAuthPath(request.url)) return undefined;
      const s = await refresh();
      const again = bodies.get(request);
      if (!s || !again) return undefined;
      again.headers.set("Authorization", `Bearer ${s.accessToken}`);
      return fetch(again);
    },
  });

  async function signIn(p: Promise<{ data?: Session; error?: { error: string; message: string } }>): Promise<AuthResult> {
    try {
      const { data, error } = await p;
      if (data) { await set(data); return { ok: true, user: data.user }; }
      return { ok: false, error: error?.error ?? "unknown", message: error?.message ?? "Something went wrong." };
    } catch {
      return { ok: false, error: "offline", message: "Cannot reach the server. Check your connection and try again." };
    }
  }

  return {
    api,
    /** Load a saved session (call once at start). */
    async init() { session = await store.load(); return session?.user ?? null; },
    get user() { return session?.user ?? null; },
    onChange(f: (u: User | null) => void) { listeners.add(f); return () => listeners.delete(f); },
    register: (body: RegisterBody) => signIn(raw.POST("/auth/register", { body })),
    login: (body: LoginBody) => signIn(raw.POST("/auth/login", { body })),
    async logout() {
      const t = session?.refreshToken;
      await set(null);
      if (t) await raw.POST("/auth/logout", { body: { refreshToken: t } }).catch(() => {});
    },
  };
}
export type Auth = ReturnType<typeof createAuth>;
