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
    payload: { email: `plan-${randomUUID()}@example.test`, password: "calm-water-42", ageConfirmed: true, privacyVersion: "1.0" } });
  return { authorization: `Bearer ${res.json().accessToken}` };
}
const call = (method: "GET" | "PUT" | "DELETE", url: string, headers = {}, payload?: object) =>
  app.inject({ method, url: `/api/v1${url}`, headers, ...(payload ? { payload } : {}) });

describe("catalogue", () => {
  it("lists ready and placeholder activities, never hidden ones", async () => {
    const res = await call("GET", "/activities");
    expect(res.statusCode).toBe(200);
    expectMatchesSpec("/activities", "get", 200, res.json());
    const ids = res.json().map((a: { id: string }) => a.id);
    expect(ids).toContain("water");
    expect(ids).not.toContain("thermometer");
    expect(res.json().find((a: { id: string }) => a.id === "safety_net").status).toBe("placeholder");
  });

  it("filters by section and rejects an unknown section", async () => {
    const res = await call("GET", "/activities?section=sleep");
    expect(res.json().every((a: { section: string }) => a.section === "sleep")).toBe(true);
    expect(res.json().length).toBeGreaterThan(0);
    expect((await call("GET", "/activities?section=nope")).statusCode).toBe(400);
  });

  it("returns one activity, 404 for unknown or hidden", async () => {
    const res = await call("GET", "/activities/water");
    expectMatchesSpec("/activities/{id}", "get", 200, res.json());
    expect(res.json().title.en).toBe("Water");
    for (const id of ["nothing_here", "mood_diary"]) {
      const r = await call("GET", `/activities/${id}`);
      expect(r.statusCode).toBe(404);
      expectMatchesSpec("/activities/{id}", "get", 404, r.json());
    }
  });
});

describe("plan", () => {
  it("needs sign-in", async () => {
    expect((await call("GET", "/me/plan")).statusCode).toBe(401);
    expect((await call("PUT", "/me/plan/activities/water", {}, { reminders: [] })).statusCode).toBe(401);
    expect((await call("DELETE", "/me/plan/activities/water")).statusCode).toBe(401);
  });

  it("starts empty, adds, updates reminders, removes", async () => {
    const h = await signUp();
    const empty = await call("GET", "/me/plan", h);
    expectMatchesSpec("/me/plan", "get", 200, empty.json());
    expect(empty.json().items).toEqual([]);

    const put = await call("PUT", "/me/plan/activities/water", h, { reminders: ["14:00", "09:30"] });
    expect(put.statusCode).toBe(200);
    expectMatchesSpec("/me/plan/activities/{id}", "put", 200, put.json());
    expect(put.json()).toMatchObject({ activityId: "water", reminders: ["09:30", "14:00"] });

    await call("PUT", "/me/plan/activities/sleep_log", h, { reminders: [] });
    const again = await call("PUT", "/me/plan/activities/water", h, { reminders: ["08:00"] });
    expect(again.json().addedAt).toBe(put.json().addedAt); // update keeps its place in the plan

    const plan = (await call("GET", "/me/plan", h)).json();
    expect(plan.items.map((i: { activityId: string }) => i.activityId)).toEqual(["water", "sleep_log"]);
    expect(plan.items[0].reminders).toEqual(["08:00"]);

    expect((await call("DELETE", "/me/plan/activities/water", h)).statusCode).toBe(204);
    expect((await call("DELETE", "/me/plan/activities/water", h)).statusCode).toBe(204); // idempotent
    expect((await call("GET", "/me/plan", h)).json().items.map((i: { activityId: string }) => i.activityId)).toEqual(["sleep_log"]);
  });

  it("keeps each user's plan private", async () => {
    const a = await signUp();
    const b = await signUp();
    await call("PUT", "/me/plan/activities/water", a, { reminders: [] });
    expect((await call("GET", "/me/plan", b)).json().items).toEqual([]);
  });

  it("refuses unknown, hidden and placeholder activities", async () => {
    const h = await signUp();
    const unknown = await call("PUT", "/me/plan/activities/nothing_here", h, { reminders: [] });
    expect(unknown.statusCode).toBe(404);
    expect((await call("PUT", "/me/plan/activities/thermometer", h, { reminders: [] })).statusCode).toBe(404);
    const ph = await call("PUT", "/me/plan/activities/safety_net", h, { reminders: [] });
    expect(ph.statusCode).toBe(409);
    expectMatchesSpec("/me/plan/activities/{id}", "put", 409, ph.json());
    expect(ph.json().error).toBe("not_available");
  });

  it.each([
    ["bad time", { reminders: ["25:00"] }],
    ["not HH:MM", { reminders: ["9:00"] }],
    ["duplicate times", { reminders: ["09:00", "09:00"] }],
    ["missing reminders", {}],
    ["unknown field", { reminders: [], goal: 3 }],
  ])("rejects %s with 400", async (_n, body) => {
    const h = await signUp();
    const res = await call("PUT", "/me/plan/activities/water", h, body);
    expect(res.statusCode).toBe(400);
    expectMatchesSpec("/me/plan/activities/{id}", "put", 400, res.json());
  });

  it("rejects a malformed activity id", async () => {
    const h = await signUp();
    expect((await call("PUT", "/me/plan/activities/DROP%20TABLE", h, { reminders: [] })).statusCode).toBe(400);
  });
});

describe("the daily mood check-in", () => {
  it("is listed in the catalogue but cannot be added to a plan (it is on Today for everyone)", async () => {
    const list = (await app.inject({ method: "GET", url: "/api/v1/activities" })).json();
    expect(list.find((a: { id: string }) => a.id === "mood")).toMatchObject({ config: { daily: true }, status: "ready" });
    const res = await call("PUT", "/me/plan/activities/mood", await signUp(), { reminders: [] });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe("always_on_today");
    expectMatchesSpec("/me/plan/activities/{id}", "put", 409, res.json());
  });
});

describe("how often (every N days, every N hours)", () => {
  const P = "/me/plan/activities";
  it("defaults to every day with no repeat, and says so", async () => {
    const h = await signUp();
    const res = await call("PUT", `${P}/water`, h, { reminders: ["09:00"] });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ everyDays: 1, interval: null });
    expectMatchesSpec("/me/plan/activities/{id}", "put", 200, res.json());
  });

  it("saves every 2 days and a repeat every 2 hours, returns them in the plan and the export", async () => {
    const h = await signUp();
    await call("PUT", `${P}/exercise`, h, { reminders: ["07:00"], everyDays: 2 });
    const res = await call("PUT", `${P}/micro_moves`, h, { reminders: ["10:00"], interval: { everyHours: 2, until: "18:00" } });
    expect(res.json()).toMatchObject({ everyDays: 1, interval: { everyHours: 2, until: "18:00" } });
    const plan = await call("GET", "/me/plan", h);
    expectMatchesSpec("/me/plan", "get", 200, plan.json());
    expect(plan.json().items).toEqual([
      expect.objectContaining({ activityId: "exercise", everyDays: 2, interval: null }),
      expect.objectContaining({ activityId: "micro_moves", everyDays: 1, interval: { everyHours: 2, until: "18:00" } }),
    ]);
    const exp = await call("GET", "/me/export", h);
    expect(exp.json().plan).toEqual(plan.json().items);
  });

  it("a PUT replaces the whole item: leaving the options out sets them back (and keeps addedAt)", async () => {
    const h = await signUp();
    const first = await call("PUT", `${P}/water`, h, { reminders: ["09:00"], everyDays: 3, interval: { everyHours: 1, until: "12:00" } });
    const again = await call("PUT", `${P}/water`, h, { reminders: ["09:00"] });
    expect(again.json()).toMatchObject({ everyDays: 1, interval: null, addedAt: first.json().addedAt });
    const off = await call("PUT", `${P}/water`, h, { reminders: ["09:00"], everyDays: 7, interval: null });
    expect(off.json()).toMatchObject({ everyDays: 7, interval: null });
  });

  it("a repeat needs a first reminder time and must end after it", async () => {
    const h = await signUp();
    const none = await call("PUT", `${P}/water`, h, { reminders: [], interval: { everyHours: 2, until: "18:00" } });
    expect(none.statusCode).toBe(400);
    expect(none.json().error).toBe("bad_request");
    const early = await call("PUT", `${P}/water`, h, { reminders: ["18:00"], interval: { everyHours: 2, until: "09:00" } });
    expect(early.statusCode).toBe(400);
    expect(early.json().message).toMatch(/end after/);
    // later reminder times do not matter, only the first one (sorted)
    const ok = await call("PUT", `${P}/water`, h, { reminders: ["20:00", "08:00"], interval: { everyHours: 2, until: "12:00" } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().reminders).toEqual(["08:00", "20:00"]);
  });

  it("rejects out-of-range values (contract)", async () => {
    const h = await signUp();
    for (const body of [
      { reminders: [], everyDays: 0 }, { reminders: [], everyDays: 8 }, { reminders: [], everyDays: 1.5 },
      { reminders: ["09:00"], interval: { everyHours: 0, until: "12:00" } }, { reminders: ["09:00"], interval: { everyHours: 7, until: "23:00" } },
      { reminders: ["09:00"], interval: { everyHours: 2 } }, { reminders: ["09:00"], interval: { everyHours: 2, until: "25:00" } },
      { reminders: ["09:00"], interval: { everyHours: 2, until: "12:00", extra: 1 } },
    ]) {
      const res = await call("PUT", `${P}/water`, h, body);
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
    }
  });

  it("another user's options never leak", async () => {
    const a = await signUp(); const b = await signUp();
    await call("PUT", `${P}/exercise`, a, { reminders: ["07:00"], everyDays: 2 });
    expect((await call("GET", "/me/plan", b)).json().items).toEqual([]);
  });
});
