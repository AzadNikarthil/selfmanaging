import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { expectMatchesSpec } from "./contract.js";

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp({ authRateLimit: 1000 }); });
afterAll(async () => { await app.close(); });

async function signUp() {
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/register",
    payload: { email: `logs-${randomUUID()}@example.test`, password: "calm-water-42", ageConfirmed: true, privacyVersion: "1.0" } });
  return { authorization: `Bearer ${res.json().accessToken}` };
}
const call = (method: "GET" | "POST" | "DELETE", url: string, headers = {}, payload?: object) =>
  app.inject({ method, url: `/api/v1${url}`, headers, ...(payload ? { payload } : {}) });
const water = (day = "2026-12-19", extra: object = {}) =>
  ({ id: randomUUID(), activityId: "water", day, at: `${day}T04:30:00.000Z`, value: { n: 1 }, ...extra });
const list = async (h: object, q = "from=2026-12-01&to=2026-12-31") => (await call("GET", `/me/logs?${q}`, h)).json().entries;

describe("logs", () => {
  it("needs sign-in", async () => {
    expect((await call("GET", "/me/logs?from=2026-12-01&to=2026-12-02")).statusCode).toBe(401);
    expect((await call("POST", "/me/logs", {}, water())).statusCode).toBe(401);
    expect((await call("POST", "/me/logs/batch", {}, { entries: [] })).statusCode).toBe(401);
    expect((await call("DELETE", `/me/logs/${randomUUID()}`)).statusCode).toBe(401);
  });

  it("saves an entry once, however often it is sent", async () => {
    const h = await signUp();
    const e = water();
    const first = await call("POST", "/me/logs", h, e);
    expect(first.statusCode).toBe(201);
    expectMatchesSpec("/me/logs", "post", 201, first.json());
    expect(first.json()).toMatchObject({ id: e.id, activityId: "water", day: "2026-12-19", value: { n: 1 } });
    const again = await call("POST", "/me/logs", h, e);
    expect(again.statusCode).toBe(200);
    expectMatchesSpec("/me/logs", "post", 200, again.json());
    expect(await list(h)).toHaveLength(1);
  });

  it("lists by day range and activity, oldest first", async () => {
    const h = await signUp();
    await call("POST", "/me/logs", h, water("2026-12-18"));
    await call("POST", "/me/logs", h, water("2026-12-19"));
    await call("POST", "/me/logs", h, { ...water("2026-12-19"), activityId: "food" });
    await call("POST", "/me/logs", h, water("2026-11-30"));
    const res = await call("GET", "/me/logs?from=2026-12-18&to=2026-12-19", h);
    expectMatchesSpec("/me/logs", "get", 200, res.json());
    expect(res.json().entries.map((e: { day: string }) => e.day)).toEqual(["2026-12-18", "2026-12-19", "2026-12-19"]);
    expect(await list(h, "from=2026-12-01&to=2026-12-31&activity=food")).toHaveLength(1);
  });

  it("accepts the 93-day range the apps ask for once a day (today and the 92 before it)", async () => {
    const h = await signUp();
    const res = await call("GET", "/me/logs?from=2026-09-18&to=2026-12-19", h);
    expect(res.statusCode).toBe(200);
    expectMatchesSpec("/me/logs", "get", 200, res.json());
    expect((await call("GET", "/me/logs?from=2026-09-17&to=2026-12-19", h)).statusCode).toBe(400); // 94 days
  });

  it("refuses ranges over 93 days or backwards, and bad dates", async () => {
    const h = await signUp();
    expect((await call("GET", "/me/logs?from=2026-01-01&to=2026-12-31", h)).statusCode).toBe(400);
    expect((await call("GET", "/me/logs?from=2026-12-02&to=2026-12-01", h)).statusCode).toBe(400);
    expect((await call("GET", "/me/logs?from=2026-13-01&to=2026-12-01", h)).statusCode).toBe(400);
    expect((await call("GET", "/me/logs?from=2026-12-01", h)).statusCode).toBe(400);
  });

  it("deletes, and a late retry of the create does not bring it back", async () => {
    const h = await signUp();
    const e = water();
    await call("POST", "/me/logs", h, e);
    expect((await call("DELETE", `/me/logs/${e.id}`, h)).statusCode).toBe(204);
    expect((await call("DELETE", `/me/logs/${e.id}`, h)).statusCode).toBe(204);
    expect(await list(h)).toHaveLength(0);
    const retry = await call("POST", "/me/logs", h, e);
    expect(retry.statusCode).toBe(200);
    expect(retry.json().deleted).toBe(true);
    expect(await list(h)).toHaveLength(0);
  });

  it("keeps each user's logs private, even with a copied id", async () => {
    const a = await signUp();
    const b = await signUp();
    const e = water();
    await call("POST", "/me/logs", a, e);
    expect(await list(b)).toEqual([]);
    expect((await call("POST", "/me/logs", b, { ...e, value: { n: 2 } })).statusCode).toBe(201); // b's own entry
    await call("DELETE", `/me/logs/${e.id}`, b);
    expect(await list(a)).toHaveLength(1); // b cannot delete a's entry
  });

  it.each([
    ["unknown activity", { activityId: "nothing_here" }, 404],
    ["hidden activity", { activityId: "thermometer" }, 404],
    ["placeholder activity", { activityId: "safety_net", value: {} }, 400],
    ["counter n too big", { value: { n: 500 } }, 400],
    ["counter extra key", { value: { n: 1, note: "x" } }, 400],
    ["bad day", { day: "19-12-2026" }, 400],
    ["not a uuid", { id: "abc" }, 400],
    ["unknown field", { mood: "ok" }, 400],
    ["value too long", { activityId: "reflection", value: { lines: "x".repeat(5000) } }, 400],
  ])("rejects %s", async (_n, patch, status) => {
    const h = await signUp();
    const res = await call("POST", "/me/logs", h, { ...water(), ...patch });
    expect(res.statusCode).toBe(status);
    expectMatchesSpec("/me/logs", "post", status, res.json());
  });
});

describe("batch sync", () => {
  it("saves new entries, skips repeats, applies deletes, rejects only the bad ones", async () => {
    const h = await signUp();
    const kept = water();
    const madeAndRemoved = water();
    const bad = { ...water(), activityId: "nothing_here" };
    const res = await call("POST", "/me/logs/batch", h, { entries: [kept, madeAndRemoved, bad], deleted: [madeAndRemoved.id] });
    expect(res.statusCode).toBe(200);
    expectMatchesSpec("/me/logs/batch", "post", 200, res.json());
    const r = res.json();
    expect(r.accepted.map((e: { id: string }) => e.id)).toEqual([kept.id, madeAndRemoved.id]);
    expect(r.accepted[1].deleted).toBe(true);
    expect(r.rejected).toEqual([expect.objectContaining({ id: bad.id, error: "not_found" })]);
    expect(r.deleted).toEqual([madeAndRemoved.id]);

    // the same batch again (lost response, retried) changes nothing
    await call("POST", "/me/logs/batch", h, { entries: [kept, madeAndRemoved], deleted: [madeAndRemoved.id] });
    expect((await list(h)).map((e: { id: string }) => e.id)).toEqual([kept.id]);
  });

  it("refuses an oversized batch", async () => {
    const h = await signUp();
    const entries = Array.from({ length: 201 }, () => water());
    expect((await call("POST", "/me/logs/batch", h, { entries })).statusCode).toBe(400);
  });
});

describe("activity values (shared rules from packages/content)", () => {
  const today = "2026-12-19";
  const entry = (activityId: string, value: object) => ({ id: randomUUID(), activityId, day: today, at: `${today}T04:30:00.000Z`, value });
  it.each([
    ["sleep_log", { bed: "23:00", woke: "06:30" }],
    ["space", { done: ["Made the bed"] }],
    ["joy_list", { items: ["Music"] }],
    ["no_harm", { reason: "my family needs me" }],
    ["reflection", { word: "calm" }],
    ["exercise", { minutes: 20 }],
    ["mood", { score: 3 }],
    ["sleep_log", { bed: "23:00", woke: "06:30", wakeups: "1", dreamt: "no" }],
  ])("saves a %s entry", async (id, value) => {
    const h = await signUp();
    const res = await call("POST", "/me/logs", h, entry(id, value));
    expect(res.statusCode).toBe(201);
    expect(res.json().value).toEqual(value);
  });
  it.each([
    ["sleep_log", { bed: "late", woke: "06:30" }],
    ["space", { done: ["Flew a kite"] }],
    ["no_harm", {}],
    ["exercise", { minutes: 1000 }],
    ["move_music", {}],
    ["mood", { score: 6 }],
    ["mood", { score: "3" }],
    ["sleep_log", { bed: "23:00", woke: "06:30", dreamt: "maybe" }],
  ])("refuses a bad %s entry with a calm message", async (id, value) => {
    const h = await signUp();
    const res = await call("POST", "/me/logs", h, entry(id, value));
    expect(res.statusCode).toBe(400);
    expect(res.json().message).not.toMatch(/invalid|error/i);
  });
});
