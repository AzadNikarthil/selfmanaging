import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { expectMatchesSpec } from "./contract.js";

describe("GET /api/v1/healthz", () => {
  it("is ok when the database is up", async () => {
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/api/v1/healthz" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: "ok", db: "up" });
    expectMatchesSpec("/healthz", "get", 200, res.json());
    await app.close();
  });

  it("reports degraded when the database is unreachable", async () => {
    const app = await buildApp({ databaseUrl: "postgres://x:y@127.0.0.1:1/none" });
    const res = await app.inject({ method: "GET", url: "/api/v1/healthz" });
    expect(res.statusCode).toBe(503);
    expectMatchesSpec("/healthz", "get", 503, res.json());
    await app.close();
  });
});
