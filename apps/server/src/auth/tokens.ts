import { createHash, randomBytes, randomUUID } from "node:crypto";
import type pg from "pg";
import { config } from "../config.js";

const sha256 = (t: string) => createHash("sha256").update(t).digest("base64url");

/** Issue a new opaque refresh token in `familyId` (a new family for a fresh sign-in). */
export async function issueRefresh(db: pg.Pool | pg.PoolClient, userId: string, familyId = randomUUID()) {
  const token = randomBytes(32).toString("base64url");
  await db.query(
    `insert into refresh_tokens (user_id, family_id, token_hash, expires_at)
     values ($1, $2, $3, now() + make_interval(days => $4))`,
    [userId, familyId, sha256(token), config.refreshTtlDays],
  );
  return token;
}

/**
 * Rotate: the token must be live (not used, not revoked, not expired). Presenting an already-used token
 * means it leaked, so the whole family is revoked. Returns the user id and new token, or null.
 */
export async function rotateRefresh(pool: pg.Pool, token: string) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query(
      "select id, user_id, family_id, used_at, revoked_at, expires_at < now() as expired from refresh_tokens where token_hash = $1 for update",
      [sha256(token)],
    );
    const row = rows[0];
    if (!row) { await client.query("rollback"); return null; }
    if (row.used_at || row.revoked_at || row.expired) {
      if (row.used_at && !row.revoked_at) {
        await client.query("update refresh_tokens set revoked_at = now() where family_id = $1 and revoked_at is null", [row.family_id]);
      }
      await client.query("commit");
      return null;
    }
    await client.query("update refresh_tokens set used_at = now() where id = $1", [row.id]);
    const next = await issueRefresh(client, row.user_id, row.family_id);
    await client.query("commit");
    return { userId: row.user_id as string, refreshToken: next };
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Sign out: revoke the token's whole family. Unknown tokens are ignored. */
export async function revokeFamily(pool: pg.Pool, token: string) {
  await pool.query(
    `update refresh_tokens set revoked_at = now()
     where family_id = (select family_id from refresh_tokens where token_hash = $1) and revoked_at is null`,
    [sha256(token)],
  );
}
