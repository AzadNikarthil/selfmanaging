import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { spec } from "../src/spec.js";
import { expectMatchesSpec } from "./contract.js";

let app: FastifyInstance;
let auth: { authorization: string };
beforeAll(async () => {
  app = await buildApp({ authRateLimit: 100_000 });
  await app.ready();
  const r = await app.inject({ method: "POST", url: "/api/v1/auth/register",
    payload: { email: `fuzz-${randomUUID()}@example.test`, password: "calm-water-42", ageConfirmed: true, privacyVersion: "1.0" } });
  auth = { authorization: `Bearer ${r.json().accessToken}` };
});
afterAll(async () => { await app.close(); });

type Op = { path: string; method: string; op: { security?: unknown[]; requestBody?: unknown; parameters?: { in: string; name: string }[]; responses: Record<string, unknown> } };
const ops: Op[] = Object.entries(spec.paths as Record<string, Record<string, Op["op"]>>)
  .flatMap(([path, methods]) => Object.entries(methods).map(([method, op]) => ({ path, method, op })));
const toFastify = (p: string) => `/api/v1${p.replace(/\{(\w+)\}/g, ":$1")}`;
// a valid value for each path parameter, so only the body is wrong
const sample: Record<string, string> = { id: "water" };
const fill = (p: string) => `/api/v1${p.replace(/\{(\w+)\}/g, (_m, k) => (p.startsWith("/me/logs/") ? randomUUID() : sample[k] ?? "x"))}`;

describe("server and openapi.yaml describe the same API", () => {
  it("every operation in the spec is served", () => {
    const served = new Set(app.apiRoutes.map((r) => `${r.method} ${r.url}`));
    const missing = ops.map((o) => `${o.method.toUpperCase()} ${toFastify(o.path)}`).filter((k) => !served.has(k));
    expect(missing).toEqual([]);
  });

  it("every served route is in the spec (no undocumented endpoints)", () => {
    const documented = new Set(ops.map((o) => `${o.method.toUpperCase()} ${toFastify(o.path)}`));
    const extra = app.apiRoutes.map((r) => `${r.method} ${r.url}`).filter((k) => !documented.has(k));
    expect(extra).toEqual([]);
  });

  it("every operation has an operationId, a summary and documents 400/401 where it can happen", () => {
    for (const { path, method, op } of ops) {
      const o = op as Op["op"] & { operationId?: string; summary?: string };
      expect(o.operationId, `${method} ${path}`).toBeTruthy();
      expect(o.summary, `${method} ${path}`).toBeTruthy();
      if (o.security) expect(Object.keys(o.responses), `${method} ${path} 401`).toContain("401");
      if (o.requestBody) expect(Object.keys(o.responses), `${method} ${path} 400`).toContain("400");
    }
  });
});

describe("secured endpoints refuse requests without a valid token", () => {
  const secured = ops.filter((o) => o.op.security);
  it.each(secured.map((o) => [o.method.toUpperCase(), o.path] as const))("%s %s", async (method, path) => {
    for (const authorization of [undefined, "Bearer not-a-jwt", "Basic abc"]) {
      const res = await app.inject({ method: method as "GET", url: fill(path), headers: authorization ? { authorization } : {}, payload: method === "GET" || method === "DELETE" ? undefined : {} });
      expect(res.statusCode, `${authorization}`).toBe(401);
      expectMatchesSpec(path, method.toLowerCase(), 401, res.json());
    }
  });
});

// Schemathesis-style: malformed bodies must give a documented 4xx with the Error shape, never a 500.
const junk: [string, unknown][] = [
  ["empty object", {}], ["array", []], ["string", "hello"], ["number", 42], ["null", null],
  ["wrong types", { email: 1, password: true, reminders: "09:00", entries: {}, id: [], value: "x", refreshToken: 5 }],
  ["deep nesting", JSON.parse("[".repeat(200) + "]".repeat(200))],
  ["huge string", { email: "a".repeat(100_000) + "@x.test", password: "b".repeat(100_000), refreshToken: "c".repeat(100_000) }],
  ["unicode and control chars", { email: "\u0000@‮.test", password: "😀\u0000", displayName: "\u0000" }],
  ["prototype pollution", JSON.parse('{"__proto__": {"admin": true}, "constructor": {"prototype": {"x": 1}}}')],
];
describe("malformed bodies never crash the server", () => {
  const withBody = ops.filter((o) => o.op.requestBody);
  for (const { path, method, op } of withBody) {
    const ref = (op.requestBody as { content: Record<string, { schema: { $ref: string } }> }).content["application/json"].schema.$ref;
    const hasRequired = !!spec.components.schemas[ref.split("/").pop()!].required?.length;
    it.each(junk)(`${method.toUpperCase()} ${path}: %s`, async (name, body) => {
      if (name === "empty object" && !hasRequired) return; // {} is a valid body here (e.g. an empty batch)
      const res = await app.inject({
        method: method.toUpperCase() as "POST", url: fill(path),
        headers: { "content-type": "application/json", ...(op.security ? auth : {}) },
        payload: JSON.stringify(body),
      });
      expect(res.statusCode, res.body).toBeGreaterThanOrEqual(400);
      expect(res.statusCode, res.body).toBeLessThan(500);
      expect(res.json()).toEqual({ error: expect.any(String), message: expect.any(String) });
      expect(({} as Record<string, unknown>).admin).toBeUndefined();
    });
  }

  it("a body that is not JSON at all gets a 400", async () => {
    const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", headers: { "content-type": "application/json" }, payload: "{oops" });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe("bad_request");
  });

  it("an unknown path gets a 404 in the Error shape, not a stack trace", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/nothing-here" });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: "not_found", message: expect.any(String) });
    expect(res.body).not.toMatch(/at .*\.ts:\d+/);
  });
});
