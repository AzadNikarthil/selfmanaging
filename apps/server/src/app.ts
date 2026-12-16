import { readFileSync } from "node:fs";
import Fastify from "fastify";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import pg from "pg";
import { parse } from "yaml";
import { config } from "./config.js";

export const specPath = new URL("../../../openapi.yaml", import.meta.url);

export async function buildApp(opts: { databaseUrl?: string } = {}) {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });
  const pool = new pg.Pool({ connectionString: opts.databaseUrl ?? config.databaseUrl, max: 10 });
  app.addHook("onClose", () => pool.end());

  await app.register(cors, { origin: config.corsOrigins });
  await app.register(swagger, { mode: "static", specification: { document: parse(readFileSync(specPath, "utf8")) } });
  await app.register(swaggerUi, { routePrefix: "/docs" });

  await app.register(
    async (api) => {
      api.get("/healthz", async (_req, reply) => {
        let db: "up" | "down" = "up";
        try {
          await pool.query("select 1");
        } catch {
          db = "down";
        }
        return reply
          .code(db === "up" ? 200 : 503)
          .send({ status: db === "up" ? "ok" : "degraded", db, version: config.version });
      });
    },
    { prefix: "/api/v1" },
  );

  return app;
}
