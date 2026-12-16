import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { config } from "../config.js";
import { bodySchema } from "../spec.js";
import { dummyHash, hashPassword, verifyPassword } from "./password.js";
import { issueRefresh, revokeFamily, rotateRefresh } from "./tokens.js";

type UserRow = { id: string; email: string; display_name: string | null; created_at: Date };
const toUser = (u: UserRow) => ({ id: u.id, email: u.email, displayName: u.display_name, createdAt: u.created_at.toISOString() });
const err = (reply: FastifyReply, code: number, error: string, message: string) => reply.code(code).send({ error, message });

export async function authRoutes(api: FastifyInstance, { pool, rateMax }: { pool: pg.Pool; rateMax: number }) {
  const limited = { rateLimit: { max: rateMax, timeWindow: "1 minute" } };

  async function session(user: UserRow, refreshToken?: string) {
    return {
      user: toUser(user),
      accessToken: api.jwt.sign({ sub: user.id }, { expiresIn: config.accessTtlSeconds }),
      refreshToken: refreshToken ?? (await issueRefresh(pool, user.id)),
      expiresIn: config.accessTtlSeconds,
    };
  }

  api.post("/auth/register", { schema: { body: bodySchema("/auth/register", "post") }, config: limited }, async (req, reply) => {
    const b = req.body as { email: string; password: string; displayName?: string; privacyVersion: string };
    const hash = await hashPassword(b.password);
    const { rows } = await pool.query<UserRow>(
      `insert into users (email, password_hash, display_name, adult_confirmed_at, privacy_version, privacy_accepted_at)
       values (lower(trim($1)), $2, nullif(trim($3), ''), now(), $4, now())
       on conflict (email) do nothing
       returning id, email, display_name, created_at`,
      [b.email, hash, b.displayName ?? null, b.privacyVersion],
    );
    if (!rows[0]) return err(reply, 409, "email_taken", "An account with this email already exists. Try signing in.");
    return reply.code(201).send(await session(rows[0]));
  });

  api.post("/auth/login", { schema: { body: bodySchema("/auth/login", "post") }, config: limited }, async (req, reply) => {
    const b = req.body as { email: string; password: string };
    const { rows } = await pool.query<UserRow & { password_hash: string }>(
      "select id, email, display_name, created_at, password_hash from users where email = lower(trim($1))", [b.email]);
    const ok = await verifyPassword(b.password, rows[0]?.password_hash ?? dummyHash);
    if (!rows[0] || !ok) return err(reply, 401, "invalid_credentials", "That email and password do not match.");
    return session(rows[0]);
  });

  api.post("/auth/refresh", { schema: { body: bodySchema("/auth/refresh", "post") }, config: limited }, async (req, reply) => {
    const r = await rotateRefresh(pool, (req.body as { refreshToken: string }).refreshToken);
    if (!r) return err(reply, 401, "invalid_refresh", "Please sign in again.");
    const { rows } = await pool.query<UserRow>("select id, email, display_name, created_at from users where id = $1", [r.userId]);
    return session(rows[0], r.refreshToken);
  });

  api.post("/auth/logout", { schema: { body: bodySchema("/auth/logout", "post") } }, async (req, reply) => {
    await revokeFamily(pool, (req.body as { refreshToken: string }).refreshToken);
    return reply.code(204).send();
  });

  api.get("/me", { onRequest: [requireUser] }, async (req, reply) => {
    const { rows } = await pool.query<UserRow>("select id, email, display_name, created_at from users where id = $1", [req.user.sub]);
    if (!rows[0]) return err(reply, 401, "unauthorized", "Please sign in again.");
    return toUser(rows[0]);
  });
}

/** onRequest hook: 401 unless a valid Bearer access token is present. */
export async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  try {
    await req.jwtVerify();
  } catch {
    return err(reply, 401, "unauthorized", "Please sign in.");
  }
}

declare module "@fastify/jwt" {
  interface FastifyJWT { payload: { sub: string }; user: { sub: string } }
}
