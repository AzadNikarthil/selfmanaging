import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth, type Session, type TokenStore } from "../src/auth";
import { planApi } from "../src/plan";

/**
 * A scripted fetch: each handler gets the Request and returns a Response.
 * openapi-fetch reads globalThis.fetch when called, so stubbing it covers both the client and the retry.
 */
type Handler = (req: Request) => Response | Promise<Response>;
let routes: Record<string, Handler>;
let calls: string[];
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  routes = {};
  calls = [];
  vi.stubGlobal("fetch", async (input: Request | string, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const key = `${req.method} ${new URL(req.url).pathname}`;
    calls.push(`${key} ${req.headers.get("Authorization") ?? "-"}`);
    const h = routes[key];
    if (!h) throw new TypeError("Failed to fetch");
    return h(req);
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

const user = { id: "u1", email: "a@example.test", displayName: "Anu", createdAt: "2026-12-19T00:00:00Z" };
const session = (n: number): Session => ({ user, accessToken: `access-${n}`, refreshToken: `refresh-token-number-${n}`, expiresIn: 900 });
function memStore(initial: Session | null = null): TokenStore & { s: Session | null } {
  const m = { s: initial, async load() { return m.s; }, async save(x: Session | null) { m.s = x; } };
  return m;
}
const BASE = "http://api.test/api/v1";

describe("auth", () => {
  it("register saves the session and tells listeners", async () => {
    routes["POST /api/v1/auth/register"] = () => json(201, session(1));
    const store = memStore();
    const auth = createAuth(BASE, store);
    const seen: unknown[] = [];
    auth.onChange((u) => seen.push(u));
    const r = await auth.register({ email: "a@example.test", password: "calm-water-42", ageConfirmed: true, privacyVersion: "1.0" });
    expect(r).toEqual({ ok: true, user });
    expect(store.s?.accessToken).toBe("access-1");
    expect(seen).toEqual([user]);
  });

  it("returns the server's calm message on a refusal, and an offline message without network", async () => {
    routes["POST /api/v1/auth/login"] = () => json(401, { error: "invalid_credentials", message: "That email and password do not match." });
    const auth = createAuth(BASE, memStore());
    expect(await auth.login({ email: "a@example.test", password: "x" }))
      .toEqual({ ok: false, error: "invalid_credentials", message: "That email and password do not match." });
    delete routes["POST /api/v1/auth/login"];
    expect((await auth.login({ email: "a@example.test", password: "x" })) as { error: string }).toMatchObject({ ok: false, error: "offline" });
  });

  it("signs requests with the access token", async () => {
    routes["GET /api/v1/me"] = () => json(200, user);
    const auth = createAuth(BASE, memStore(session(1)));
    await auth.init();
    await auth.api.GET("/me");
    expect(calls).toEqual(["GET /api/v1/me Bearer access-1"]);
  });

  it("on a 401, refreshes once and retries the request with the new token (body kept)", async () => {
    routes["PUT /api/v1/me/plan/activities/water"] = async (req) =>
      req.headers.get("Authorization") === "Bearer access-2"
        ? json(200, { activityId: "water", ...(await req.json()), addedAt: "2026-12-19T00:00:00Z" })
        : json(401, { error: "unauthorized", message: "Please sign in." });
    routes["POST /api/v1/auth/refresh"] = () => json(200, session(2));
    const store = memStore(session(1));
    const auth = createAuth(BASE, store);
    await auth.init();
    const { data } = await auth.api.PUT("/me/plan/activities/{id}", { params: { path: { id: "water" } }, body: { reminders: ["09:00"] } });
    expect(data).toMatchObject({ activityId: "water", reminders: ["09:00"] });
    expect(store.s?.accessToken).toBe("access-2");
    expect(calls.filter((c) => c.startsWith("POST /api/v1/auth/refresh"))).toHaveLength(1);
  });

  it("parallel 401s share one refresh (a second refresh would trip reuse detection)", async () => {
    routes["GET /api/v1/me"] = (req) => req.headers.get("Authorization") === "Bearer access-2" ? json(200, user) : json(401, { error: "unauthorized", message: "" });
    routes["GET /api/v1/me/plan"] = (req) => req.headers.get("Authorization") === "Bearer access-2" ? json(200, { items: [] }) : json(401, { error: "unauthorized", message: "" });
    routes["POST /api/v1/auth/refresh"] = async () => { await new Promise((r) => setTimeout(r, 10)); return json(200, session(2)); };
    const auth = createAuth(BASE, memStore(session(1)));
    await auth.init();
    const [a, b] = await Promise.all([auth.api.GET("/me"), auth.api.GET("/me/plan")]);
    expect(a.data).toEqual(user);
    expect(b.data).toEqual({ items: [] });
    expect(calls.filter((c) => c.startsWith("POST /api/v1/auth/refresh"))).toHaveLength(1);
  });

  it("a refused refresh signs the user out", async () => {
    routes["GET /api/v1/me"] = () => json(401, { error: "unauthorized", message: "" });
    routes["POST /api/v1/auth/refresh"] = () => json(401, { error: "invalid_refresh", message: "" });
    const store = memStore(session(1));
    const auth = createAuth(BASE, store);
    const seen: unknown[] = [];
    auth.onChange((u) => seen.push(u));
    await auth.init();
    await auth.api.GET("/me");
    expect(store.s).toBeNull();
    expect(auth.user).toBeNull();
    expect(seen).toEqual([null]);
  });

  it("a refresh that fails for lack of network keeps the session for later", async () => {
    routes["GET /api/v1/me"] = () => json(401, { error: "unauthorized", message: "" });
    const store = memStore(session(1));
    const auth = createAuth(BASE, store);
    await auth.init();
    await auth.api.GET("/me");
    expect(store.s?.accessToken).toBe("access-1");
  });

  it("logout forgets the session even when the server cannot be reached", async () => {
    const store = memStore(session(1));
    const auth = createAuth(BASE, store);
    await auth.init();
    await auth.logout();
    expect(store.s).toBeNull();
    expect(calls).toEqual(["POST /api/v1/auth/logout -"]);
  });

  it("never sends the access token to the auth endpoints", async () => {
    routes["POST /api/v1/auth/logout"] = () => new Response(null, { status: 204 });
    const auth = createAuth(BASE, memStore(session(1)));
    await auth.init();
    await auth.logout();
    expect(calls[0]).toBe("POST /api/v1/auth/logout -");
  });
});

describe("plan cache", () => {
  function cache(initial: string | null = null) {
    const m = { data: initial, async load() { return m.data; }, async save(d: string | null) { m.data = d; } };
    return m;
  }
  const items = [{ activityId: "water", reminders: ["09:00"], addedAt: "2026-12-19T00:00:00Z" }];

  it("remembers the last plan and serves it when offline", async () => {
    routes["GET /api/v1/me/plan"] = () => json(200, { items });
    const auth = createAuth(BASE, memStore(session(1)));
    await auth.init();
    const c = cache();
    const plans = planApi(auth, c);
    expect(await plans.load()).toEqual(items);
    delete routes["GET /api/v1/me/plan"];
    expect(await plans.load()).toEqual(items);
  });

  it("never serves another account's cached plan", async () => {
    const auth = createAuth(BASE, memStore(session(1)));
    await auth.init();
    const plans = planApi(auth, cache(JSON.stringify({ userId: "someone-else", items })));
    expect(await plans.load()).toBeNull();
  });

  it("returns null offline with no cache, and forget() clears it", async () => {
    const auth = createAuth(BASE, memStore(session(1)));
    await auth.init();
    const c = cache(JSON.stringify({ userId: "u1", items }));
    const plans = planApi(auth, c);
    await plans.forget();
    expect(c.data).toBeNull();
    expect(await plans.load()).toBeNull();
    expect(await planApi(auth).load()).toBeNull();
  });

  it("save/remove report failure as null/false instead of throwing", async () => {
    const auth = createAuth(BASE, memStore(session(1)));
    await auth.init();
    const plans = planApi(auth);
    expect(await plans.save("water", [])).toBeNull();
    expect(await plans.remove("water")).toBe(false);
    routes["DELETE /api/v1/me/plan/activities/water"] = () => new Response(null, { status: 204 });
    expect(await plans.remove("water")).toBe(true);
    routes["PUT /api/v1/me/plan/activities/water"] = () => json(409, { error: "not_available", message: "" });
    expect(await plans.save("water", [])).toBeNull();
  });
});
