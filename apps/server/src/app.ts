import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import pg from "pg";
import ajvFormats from "ajv-formats";
import { config } from "./config.js";
import { sharedSchema, spec } from "./spec.js";
import { authRoutes } from "./auth/routes.js";
import { planRoutes } from "./plan/routes.js";
import { logRoutes } from "./logs/routes.js";
import { accountRoutes } from "./auth/account.js";
import { smtpMailer, type Mailer } from "./mail.js";

export { specPath } from "./spec.js";

// ajv-formats is CommonJS; under NodeNext its plugin sits on .default.
const formats = ((ajvFormats as unknown as { default?: unknown }).default ?? ajvFormats) as never;

export async function buildApp(opts: { databaseUrl?: string; authRateLimit?: number; mailer?: Mailer } = {}) {
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
    // reject unknown fields instead of silently dropping them (spec says additionalProperties: false)
    ajv: { customOptions: { removeAdditional: false }, plugins: [formats] },
  });
  const pool = new pg.Pool({ connectionString: opts.databaseUrl ?? config.databaseUrl, max: 10 });
  app.addHook("onClose", () => pool.end());

  // every API route, for the contract test that compares them with openapi.yaml
  const routes: { method: string; url: string }[] = [];
  app.addHook("onRoute", (r) => {
    for (const m of [r.method].flat()) if (m !== "HEAD" && r.url.startsWith("/api/v1/")) routes.push({ method: m, url: r.url });
  });
  app.decorate("apiRoutes", routes);

  app.addSchema(sharedSchema);
  // Every error leaves as { error, message } (the spec's Error schema); never leak internals.
  app.setErrorHandler((e: { statusCode?: number; validation?: unknown; message: string }, req, reply) => {
    const status = e.statusCode ?? 500;
    if (e.validation) return reply.code(400).send({ error: "bad_request", message: e.message });
    if (status === 429) return reply.code(429).send({ error: "too_many_requests", message: "Too many attempts. Please wait a minute." });
    if (status >= 500) req.log.error(e);
    return reply.code(status).send({ error: status >= 500 ? "server_error" : "bad_request", message: status >= 500 ? "Something went wrong." : e.message });
  });

  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: "not_found", message: "There is nothing here." }));

  await app.register(cors, { origin: config.corsOrigins });
  await app.register(rateLimit, { global: false });
  await app.register(jwt, { secret: config.jwtSecret });
  await app.register(swagger, { mode: "static", specification: { document: spec } });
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
      await api.register(authRoutes, { pool, rateMax: opts.authRateLimit ?? config.authRateLimit });
      await api.register(accountRoutes, {
        pool, rateMax: opts.authRateLimit ?? config.authRateLimit, mailer: opts.mailer ?? smtpMailer(config.smtpUrl, config.mailFrom),
      });
      await api.register(planRoutes, { pool });
      await api.register(logRoutes, { pool });
    },
    { prefix: "/api/v1" },
  );

  return app;
}

declare module "fastify" {
  interface FastifyInstance { apiRoutes: { method: string; url: string }[] }
}
