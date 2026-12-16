import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { expectMatchesSpec } from "./contract.js";

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); });
afterAll(async () => { await app.close(); });

const email = () => `user-${randomUUID()}@example.test`;
const reg = (body: object) => app.inject({ method: "POST", url: "/api/v1/auth/register", payload: body });
const post = (url: string, body: object) => app.inject({ method: "POST", url: `/api/v1${url}`, payload: body });
const valid = (e = email()) => ({ email: e, password: "calm-water-42", ageConfirmed: true, privacyVersion: "2026-12" });

describe("register", () => {
  it("creates the account and signs in", async () => {
    const e = email();
    const res = await reg({ ...valid(e), displayName: " Anu " });
    expect(res.statusCode).toBe(201);
    expectMatchesSpec("/auth/register", "post", 201, res.json());
    expect(res.json().user).toMatchObject({ email: e, displayName: "Anu" });
    expect(res.json().expiresIn).toBe(900);
  });

  it("refuses a second account with the same email, any case", async () => {
    const e = email();
    await reg(valid(e));
    const res = await reg(valid(e.toUpperCase()));
    expect(res.statusCode).toBe(409);
    expectMatchesSpec("/auth/register", "post", 409, res.json());
    expect(res.json().error).toBe("email_taken");
  });

  it.each([
    ["under-18 / not confirmed", { ageConfirmed: false }],
    ["short password", { password: "short" }],
    ["bad email", { email: "not-an-email" }],
    ["unknown field", { role: "admin" }],
  ])("rejects %s with 400", async (_n, patch) => {
    const res = await reg({ ...valid(), ...patch });
    expect(res.statusCode).toBe(400);
    expectMatchesSpec("/auth/register", "post", 400, res.json());
  });

  it("never stores the password in plain text", async () => {
    const pg = (await import("pg")).default;
    const e = email();
    await reg(valid(e));
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    const { rows } = await c.query("select password_hash from users where email = $1", [e]);
    await c.end();
    expect(rows[0].password_hash).toMatch(/^scrypt\$/);
    expect(rows[0].password_hash).not.toContain("calm-water-42");
  });
});

describe("login and /me", () => {
  it("signs in with the right password and reads /me", async () => {
    const e = email();
    await reg(valid(e));
    const res = await post("/auth/login", { email: ` ${e.toUpperCase()}`.trim(), password: "calm-water-42" });
    expect(res.statusCode).toBe(200);
    expectMatchesSpec("/auth/login", "post", 200, res.json());
    const me = await app.inject({ method: "GET", url: "/api/v1/me", headers: { authorization: `Bearer ${res.json().accessToken}` } });
    expect(me.statusCode).toBe(200);
    expectMatchesSpec("/me", "get", 200, me.json());
    expect(me.json().email).toBe(e);
  });

  it("gives the same 401 for a wrong password and an unknown email", async () => {
    const e = email();
    await reg(valid(e));
    const wrong = await post("/auth/login", { email: e, password: "nope-nope" });
    const unknown = await post("/auth/login", { email: email(), password: "nope-nope" });
    for (const r of [wrong, unknown]) {
      expect(r.statusCode).toBe(401);
      expectMatchesSpec("/auth/login", "post", 401, r.json());
    }
    expect(wrong.json()).toEqual(unknown.json());
  });

  it("/me needs a valid token", async () => {
    for (const headers of [{}, { authorization: "Bearer junk" }]) {
      const r = await app.inject({ method: "GET", url: "/api/v1/me", headers });
      expect(r.statusCode).toBe(401);
      expectMatchesSpec("/me", "get", 401, r.json());
    }
  });
});

describe("refresh and logout", () => {
  it("rotates the refresh token", async () => {
    const s1 = (await reg(valid())).json();
    const r = await post("/auth/refresh", { refreshToken: s1.refreshToken });
    expect(r.statusCode).toBe(200);
    expectMatchesSpec("/auth/refresh", "post", 200, r.json());
    expect(r.json().refreshToken).not.toBe(s1.refreshToken);
  });

  it("reusing an old refresh token signs the whole session out", async () => {
    const s1 = (await reg(valid())).json();
    const s2 = (await post("/auth/refresh", { refreshToken: s1.refreshToken })).json();
    const replay = await post("/auth/refresh", { refreshToken: s1.refreshToken });
    expect(replay.statusCode).toBe(401);
    expectMatchesSpec("/auth/refresh", "post", 401, replay.json());
    // the newer token in the same family is now dead too
    expect((await post("/auth/refresh", { refreshToken: s2.refreshToken })).statusCode).toBe(401);
  });

  it("logout ends the session but not other devices", async () => {
    const e = email();
    const phone = (await reg(valid(e))).json();
    const laptop = (await post("/auth/login", { email: e, password: "calm-water-42" })).json();
    expect((await post("/auth/logout", { refreshToken: phone.refreshToken })).statusCode).toBe(204);
    expect((await post("/auth/refresh", { refreshToken: phone.refreshToken })).statusCode).toBe(401);
    expect((await post("/auth/refresh", { refreshToken: laptop.refreshToken })).statusCode).toBe(200);
  });

  it("logout with an unknown token is still 204", async () => {
    expect((await post("/auth/logout", { refreshToken: "x".repeat(43) })).statusCode).toBe(204);
  });
});

describe("rate limit", () => {
  it("slows down repeated login attempts", async () => {
    const limited = await buildApp({ authRateLimit: 3 });
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await limited.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email: email(), password: "whatever" } });
      codes.push(r.statusCode);
      if (r.statusCode === 429) expectMatchesSpec("/auth/login", "post", 429, r.json());
    }
    await limited.close();
    expect(codes).toEqual([401, 401, 401, 429]);
  });
});
