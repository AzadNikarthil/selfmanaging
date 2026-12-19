import { createHash, randomInt } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import type pg from "pg";
import type { Mailer } from "../mail.js";
import { bodySchema } from "../spec.js";
import { toItem } from "../plan/routes.js";
import { cols, toEntry } from "../logs/routes.js";
import { dummyHash, hashPassword, verifyPassword } from "./password.js";
import { requireUser } from "./routes.js";

const CODE_MINUTES = 30;
const MAX_ATTEMPTS = 5;
const err = (reply: FastifyReply, code: number, error: string, message: string) => reply.code(code).send({ error, message });
const codeHash = (id: string, code: string) => createHash("sha256").update(`${id}:${code}`).digest("base64url");
const badCode = (reply: FastifyReply) => err(reply, 400, "invalid_code", "That code did not work. Ask for a new one if it is older than 30 minutes.");

/** Forgot password, delete account, export: the user's control over their own account. */
export async function accountRoutes(api: FastifyInstance, { pool, rateMax, mailer }: { pool: pg.Pool; rateMax: number; mailer: Mailer }) {
  const limited = { rateLimit: { max: rateMax, timeWindow: "1 minute" } };

  api.post("/auth/password/forgot", { schema: { body: bodySchema("/auth/password/forgot", "post") }, config: limited }, async (req, reply) => {
    const { email } = req.body as { email: string };
    const { rows } = await pool.query<{ id: string; email: string }>("select id, email from users where email = lower(trim($1))", [email]);
    const user = rows[0];
    if (user) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      // a new code replaces any earlier one
      await pool.query("update password_resets set used_at = now() where user_id = $1 and used_at is null", [user.id]);
      const { rows: r } = await pool.query<{ id: string }>(
        `insert into password_resets (user_id, code_hash, expires_at) values ($1, '', now() + make_interval(mins => $2)) returning id`,
        [user.id, CODE_MINUTES]);
      await pool.query("update password_resets set code_hash = $2 where id = $1", [r[0].id, codeHash(r[0].id, code)]);
      // not awaited: the answer takes the same time whether or not the account exists
      mailer.send({
        to: user.email,
        subject: `Your code: ${code}`,
        text: `Your code to set a new password is ${code}\n\nIt works for ${CODE_MINUTES} minutes. If you did not ask for it, you can ignore this email: nothing changes.\n`,
      }).catch((e) => req.log.error(e));
    }
    return reply.code(202).send({ message: "If that email has an account, a code is on its way. Check your inbox." });
  });

  api.post("/auth/password/reset", { schema: { body: bodySchema("/auth/password/reset", "post") }, config: limited }, async (req, reply) => {
    const b = req.body as { email: string; code: string; password: string };
    const { rows } = await pool.query<{ id: string; user_id: string; code_hash: string; attempts: number }>(
      `select r.id, r.user_id, r.code_hash, r.attempts from password_resets r join users u on u.id = r.user_id
       where u.email = lower(trim($1)) and r.used_at is null and r.expires_at > now()
       order by r.created_at desc limit 1`, [b.email]);
    const r = rows[0];
    if (!r || r.attempts >= MAX_ATTEMPTS) return badCode(reply);
    if (codeHash(r.id, b.code) !== r.code_hash) {
      await pool.query("update password_resets set attempts = attempts + 1 where id = $1", [r.id]);
      return badCode(reply);
    }
    const hash = await hashPassword(b.password);
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("update password_resets set used_at = now() where id = $1", [r.id]);
      await client.query("update users set password_hash = $2 where id = $1", [r.user_id, hash]);
      // someone may have had the old password: sign every device out
      await client.query("update refresh_tokens set revoked_at = now() where user_id = $1 and revoked_at is null", [r.user_id]);
      await client.query("commit");
    } catch (e) {
      await client.query("rollback").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
    return reply.code(204).send();
  });

  api.delete("/me", { onRequest: [requireUser], schema: { body: bodySchema("/me", "delete") }, config: limited }, async (req, reply) => {
    const { rows } = await pool.query<{ password_hash: string }>("select password_hash from users where id = $1", [req.user.sub]);
    const ok = await verifyPassword((req.body as { password: string }).password, rows[0]?.password_hash ?? dummyHash);
    if (!rows[0]) return err(reply, 401, "unauthorized", "Please sign in again.");
    if (!ok) return err(reply, 403, "wrong_password", "That password is not right, so nothing was deleted.");
    await pool.query("delete from users where id = $1", [req.user.sub]); // plan, logs, sessions, codes go with it (on delete cascade)
    return reply.code(204).send();
  });

  api.get("/me/export", { onRequest: [requireUser] }, async (req, reply) => {
    const id = req.user.sub;
    const { rows: u } = await pool.query(
      "select id, email, display_name, created_at, adult_confirmed_at, privacy_version, privacy_accepted_at from users where id = $1", [id]);
    if (!u[0]) return err(reply, 401, "unauthorized", "Please sign in again.");
    const plan = await pool.query("select activity_id, reminders, added_at, every_days, every_hours, repeat_until from plan_items where user_id = $1 order by added_at, activity_id", [id]);
    const logs = await pool.query(`select ${cols} from log_entries where user_id = $1 and deleted_at is null order by day, at, id`, [id]);
    reply.header("content-disposition", `attachment; filename="self-managing-export.json"`);
    return {
      exportedAt: new Date().toISOString(),
      user: {
        id: u[0].id, email: u[0].email, displayName: u[0].display_name, createdAt: u[0].created_at.toISOString(),
        adultConfirmedAt: u[0].adult_confirmed_at.toISOString(), privacyVersion: u[0].privacy_version,
        privacyAcceptedAt: u[0].privacy_accepted_at.toISOString(),
      },
      plan: plan.rows.map(toItem),
      logs: logs.rows.map(toEntry),
    };
  });
}
