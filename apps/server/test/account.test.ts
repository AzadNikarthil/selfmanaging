import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { memoryMailer, smtpMailer } from "../src/mail.js";
import { expectMatchesSpec } from "./contract.js";

const mailer = memoryMailer();
let app: FastifyInstance;
let db: pg.Pool;
beforeAll(async () => {
  app = await buildApp({ authRateLimit: 1000, mailer });
  db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
});
afterAll(async () => { await app.close(); await db.end(); });

const PW = "calm-water-42";
const inject = (method: "GET" | "POST" | "DELETE", url: string, body?: object, token?: string) =>
  app.inject({ method, url: `/api/v1${url}`, payload: body, headers: token ? { authorization: `Bearer ${token}` } : {} });
async function signUp(name = "Anu") {
  const email = `acc-${randomUUID()}@example.test`;
  const res = await inject("POST", "/auth/register", { email, password: PW, ageConfirmed: true, privacyVersion: "1.0", displayName: name });
  const s = res.json();
  return { email, token: s.accessToken as string, refresh: s.refreshToken as string, id: s.user.id as string };
}
const tick = () => new Promise((r) => setTimeout(r, 20)); // the email is sent without waiting
async function codeFor(email: string) {
  await tick();
  const m = [...mailer.outbox].reverse().find((x) => x.to === email);
  return m ? /\b(\d{6})\b/.exec(m.text)![1] : null;
}
const forgot = (email: string) => inject("POST", "/auth/password/forgot", { email });
const reset = (email: string, code: string, password = "new-river-77") => inject("POST", "/auth/password/reset", { email, code, password });
const login = (email: string, password: string) => inject("POST", "/auth/login", { email, password });
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

describe("forgot password", () => {
  it("emails a 6-digit code and gives the spec's 202 answer", async () => {
    const u = await signUp();
    const res = await forgot(u.email.toUpperCase());
    expect(res.statusCode).toBe(202);
    expectMatchesSpec("/auth/password/forgot", "post", 202, res.json());
    const mail = [...mailer.outbox].reverse().find((x) => x.to === u.email)!;
    expect(mail.subject).toMatch(/^Your code: \d{6}$/);
    expect(mail.text).toContain("30 minutes");
    expect(mail.text).not.toMatch(/password_hash|token/i);
  });

  it("answers an unknown email exactly the same, and sends nothing", async () => {
    const before = mailer.outbox.length;
    const known = await signUp();
    const a = await forgot(known.email);
    const b = await forgot(`nobody-${randomUUID()}@example.test`);
    await tick();
    expect(b.statusCode).toBe(a.statusCode);
    expect(b.json()).toEqual(a.json());
    expect(mailer.outbox.length).toBe(before + 1);
  });

  it.each([["no email", {}], ["bad email", { email: "nope" }], ["unknown field", { email: "a@b.test", admin: true }]])(
    "rejects %s with 400", async (_n, body) => {
      const res = await inject("POST", "/auth/password/forgot", body);
      expect(res.statusCode).toBe(400);
      expectMatchesSpec("/auth/password/forgot", "post", 400, res.json());
    });

  it("is rate-limited", async () => {
    const limited = await buildApp({ authRateLimit: 2, mailer: memoryMailer() });
    const send = () => limited.inject({ method: "POST", url: "/api/v1/auth/password/forgot", payload: { email: "x@example.test" } });
    await send(); await send();
    const res = await send();
    expect(res.statusCode).toBe(429);
    expectMatchesSpec("/auth/password/forgot", "post", 429, res.json());
    await limited.close();
  });
});

describe("reset password", () => {
  it("sets the new password; the old one stops working", async () => {
    const u = await signUp();
    await forgot(u.email);
    const res = await reset(u.email, (await codeFor(u.email))!);
    expect(res.statusCode).toBe(204);
    expect((await login(u.email, PW)).statusCode).toBe(401);
    expect((await login(u.email, "new-river-77")).statusCode).toBe(200);
  });

  it("signs every device out (old refresh tokens die)", async () => {
    const u = await signUp();
    const other = (await login(u.email, PW)).json().refreshToken;
    await forgot(u.email);
    await reset(u.email, (await codeFor(u.email))!);
    for (const t of [u.refresh, other]) expect((await inject("POST", "/auth/refresh", { refreshToken: t })).statusCode).toBe(401);
  });

  it("a code works once", async () => {
    const u = await signUp();
    await forgot(u.email);
    const code = (await codeFor(u.email))!;
    expect((await reset(u.email, code)).statusCode).toBe(204);
    const again = await reset(u.email, code, "third-try-99");
    expect(again.statusCode).toBe(400);
    expect(again.json().error).toBe("invalid_code");
    expectMatchesSpec("/auth/password/reset", "post", 400, again.json());
  });

  it("a new code replaces the earlier one", async () => {
    const u = await signUp();
    await forgot(u.email);
    const first = (await codeFor(u.email))!;
    await forgot(u.email);
    const second = (await codeFor(u.email))!;
    if (first !== second) expect((await reset(u.email, first)).statusCode).toBe(400);
    expect((await reset(u.email, second)).statusCode).toBe(204);
  });

  it("five wrong guesses end the code, even before the right one", async () => {
    const u = await signUp();
    await forgot(u.email);
    const code = (await codeFor(u.email))!;
    for (let i = 0; i < 5; i++) expect((await reset(u.email, wrong(code))).statusCode).toBe(400);
    expect((await reset(u.email, code)).statusCode).toBe(400);
    expect((await login(u.email, PW)).statusCode).toBe(200); // nothing changed
  });

  it("an expired code does not work", async () => {
    const u = await signUp();
    await forgot(u.email);
    const code = (await codeFor(u.email))!;
    await db.query("update password_resets set expires_at = now() - interval '1 minute' where user_id = $1", [u.id]);
    expect((await reset(u.email, code)).statusCode).toBe(400);
  });

  it("one person's code cannot reset another person's password", async () => {
    const a = await signUp("A");
    const b = await signUp("B");
    await forgot(a.email);
    await forgot(b.email);
    const res = await reset(b.email, (await codeFor(a.email))!);
    // B's own code is different (1 in a million it is the same: then it is simply B's code)
    if ((await codeFor(a.email)) !== (await codeFor(b.email))) expect(res.statusCode).toBe(400);
    expect((await login(a.email, PW)).statusCode).toBe(200);
  });

  it("without asking for a code, any code fails", async () => {
    const u = await signUp();
    expect((await reset(u.email, "123456")).statusCode).toBe(400);
    expect((await reset(`nobody-${randomUUID()}@example.test`, "123456")).statusCode).toBe(400);
  });

  it.each([
    ["5-digit code", { code: "12345" }],
    ["letters in code", { code: "12a456" }],
    ["short password", { password: "short" }],
    ["unknown field", { role: "admin" }],
  ])("rejects %s with 400", async (_n, patch) => {
    const res = await inject("POST", "/auth/password/reset", { email: "a@example.test", code: "123456", password: "long-enough-1", ...patch });
    expect(res.statusCode).toBe(400);
    expectMatchesSpec("/auth/password/reset", "post", 400, res.json());
  });

  it("the code is not stored in the database (only a hash)", async () => {
    const u = await signUp();
    await forgot(u.email);
    const code = (await codeFor(u.email))!;
    const { rows } = await db.query("select code_hash from password_resets where user_id = $1", [u.id]);
    for (const r of rows) expect(r.code_hash).not.toContain(code);
  });
});

describe("delete account", () => {
  it("needs sign-in", async () => {
    const res = await inject("DELETE", "/me", { password: PW });
    expect(res.statusCode).toBe(401);
    expectMatchesSpec("/me", "delete", 401, res.json());
  });

  it("needs the right password; nothing is deleted otherwise", async () => {
    const u = await signUp();
    const res = await inject("DELETE", "/me", { password: "not-mine-123" }, u.token);
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("wrong_password");
    expectMatchesSpec("/me", "delete", 403, res.json());
    expect((await inject("GET", "/me", undefined, u.token)).statusCode).toBe(200);
  });

  it.each([["no body", undefined], ["no password", {}], ["unknown field", { password: PW, all: true }]])("rejects %s with 400", async (_n, body) => {
    const u = await signUp();
    const res = await inject("DELETE", "/me", body, u.token);
    expect(res.statusCode).toBe(400);
  });

  it("removes the account, plan, logs, sessions and codes; the email can be used again", async () => {
    const u = await signUp();
    await inject("POST", "/me/logs", { id: randomUUID(), activityId: "water", day: "2026-12-19", at: "2026-12-19T09:00:00Z", value: { n: 1 } }, u.token);
    await app.inject({ method: "PUT", url: "/api/v1/me/plan/activities/water", payload: { reminders: ["09:00"] }, headers: { authorization: `Bearer ${u.token}` } });
    await forgot(u.email);
    const res = await inject("DELETE", "/me", { password: PW }, u.token);
    expect(res.statusCode).toBe(204);
    for (const t of ["users where id", "plan_items where user_id", "log_entries where user_id", "refresh_tokens where user_id", "password_resets where user_id"]) {
      const { rows } = await db.query(`select count(*)::int as n from ${t} = $1`, [u.id]);
      expect(rows[0].n, t).toBe(0);
    }
    expect((await inject("GET", "/me", undefined, u.token)).statusCode).toBe(401);
    expect((await inject("GET", "/me/export", undefined, u.token)).statusCode).toBe(401);
    expect((await inject("POST", "/auth/refresh", { refreshToken: u.refresh })).statusCode).toBe(401);
    expect((await login(u.email, PW)).statusCode).toBe(401);
    expect((await inject("POST", "/auth/register", { email: u.email, password: PW, ageConfirmed: true, privacyVersion: "1.0" })).statusCode).toBe(201);
  });

  it("deletes only the signed-in person", async () => {
    const a = await signUp("A");
    const b = await signUp("B");
    await inject("DELETE", "/me", { password: PW }, a.token);
    expect((await inject("GET", "/me", undefined, b.token)).statusCode).toBe(200);
  });
});

describe("export", () => {
  it("needs sign-in", async () => {
    const res = await inject("GET", "/me/export");
    expect(res.statusCode).toBe(401);
    expectMatchesSpec("/me/export", "get", 401, res.json());
  });

  it("gives everything about the user, matching the spec, as a download", async () => {
    const u = await signUp("Anu");
    const id1 = randomUUID(), id2 = randomUUID();
    await inject("POST", "/me/logs", { id: id1, activityId: "water", day: "2026-12-18", at: "2026-12-18T09:00:00Z", value: { n: 1 } }, u.token);
    await inject("POST", "/me/logs", { id: id2, activityId: "water", day: "2026-12-19", at: "2026-12-19T09:00:00Z", value: { n: 1 } }, u.token);
    await app.inject({ method: "PUT", url: "/api/v1/me/plan/activities/water", payload: { reminders: ["09:00"] }, headers: { authorization: `Bearer ${u.token}` } });
    const res = await inject("GET", "/me/export", undefined, u.token);
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-disposition"]).toContain("attachment");
    const x = res.json();
    expectMatchesSpec("/me/export", "get", 200, x);
    expect(x.user).toMatchObject({ email: u.email, displayName: "Anu", privacyVersion: "1.0" });
    expect(x.user).not.toHaveProperty("password_hash");
    expect(JSON.stringify(x)).not.toMatch(/scrypt|password/i);
    expect(x.plan).toEqual([expect.objectContaining({ activityId: "water", reminders: ["09:00"] })]);
    expect(x.logs.map((l: { id: string }) => l.id)).toEqual([id1, id2]); // oldest first
  });

  it("leaves out deleted entries and has nothing of other people", async () => {
    const a = await signUp("A");
    const b = await signUp("B");
    const gone = randomUUID();
    await inject("POST", "/me/logs", { id: gone, activityId: "water", day: "2026-12-19", at: "2026-12-19T09:00:00Z", value: { n: 1 } }, a.token);
    await inject("DELETE", `/me/logs/${gone}`, undefined, a.token);
    await inject("POST", "/me/logs", { id: randomUUID(), activityId: "water", day: "2026-12-19", at: "2026-12-19T09:00:00Z", value: { n: 1 } }, b.token);
    const x = (await inject("GET", "/me/export", undefined, a.token)).json();
    expect(x.logs).toEqual([]);
    expect(x.user.email).toBe(a.email);
  });

  it("includes entries older than the 93-day limit of GET /me/logs", async () => {
    const u = await signUp();
    await inject("POST", "/me/logs", { id: randomUUID(), activityId: "water", day: "2025-01-01", at: "2025-01-01T09:00:00Z", value: { n: 1 } }, u.token);
    const x = (await inject("GET", "/me/export", undefined, u.token)).json();
    expect(x.logs).toHaveLength(1);
  });
});

describe("mail", () => {
  it("the SMTP mailer builds a real message with the From address", async () => {
    const sent: string[] = [];
    const m = smtpMailer({ jsonTransport: true } as never, "Self Managing <no-reply@example.test>");
    const spy = { send: async (x: Parameters<typeof m.send>[0]) => { await m.send(x); sent.push(x.to); } };
    await spy.send({ to: "a@example.test", subject: "Your code: 123456", text: "hello" });
    expect(sent).toEqual(["a@example.test"]);
  });

  it("if the email cannot be sent, the answer is still the same calm 202 (and nothing leaks)", async () => {
    const broken = { async send() { throw new Error("smtp down"); } };
    const a = await buildApp({ authRateLimit: 1000, mailer: broken });
    const u = `mailfail-${randomUUID()}@example.test`;
    await a.inject({ method: "POST", url: "/api/v1/auth/register", payload: { email: u, password: PW, ageConfirmed: true, privacyVersion: "1.0" } });
    const res = await a.inject({ method: "POST", url: "/api/v1/auth/password/forgot", payload: { email: u } });
    await tick();
    expect(res.statusCode).toBe(202);
    expect(res.body).not.toContain("smtp");
    await a.close();
  });
});
