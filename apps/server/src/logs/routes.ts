import type { FastifyInstance, FastifyReply } from "fastify";
import type pg from "pg";
import { catalogue, choosable } from "@swa/content";
import { bodySchema, paramSchemas } from "../spec.js";
import { requireUser } from "../auth/routes.js";

const err = (reply: FastifyReply, code: number, error: string, message: string) => reply.code(code).send({ error, message });
const byId = new Map(catalogue.map((a) => [a.id, a]));
const MAX_DAYS = 93;
const MAX_VALUE_BYTES = 4096;

type Input = { id: string; activityId: string; day: string; at: string; value: Record<string, unknown> };
type Row = { id: string; activity_id: string; day: string; at: Date; value: object; created_at: Date; deleted_at: Date | null };
const cols = "id, activity_id, to_char(day, 'YYYY-MM-DD') as day, at, value, created_at, deleted_at";
const toEntry = (r: Row) => ({
  id: r.id, activityId: r.activity_id, day: r.day, at: r.at.toISOString(), value: r.value, createdAt: r.created_at.toISOString(),
  ...(r.deleted_at && { deleted: true }),
});

/** Why an entry can never be saved, or null if it is fine. */
function problem(e: Input): { status: number; error: string; message: string } | null {
  const a = byId.get(e.activityId);
  if (!a) return { status: 404, error: "not_found", message: "There is no such activity." };
  if (!choosable(a)) return { status: 400, error: "not_available", message: "This activity cannot be logged yet." };
  if (JSON.stringify(e.value).length > MAX_VALUE_BYTES) return { status: 400, error: "bad_request", message: "That entry is too long." };
  if (a.type === "counter") {
    const keys = Object.keys(e.value);
    const n = e.value.n;
    if (keys.length !== 1 || !Number.isInteger(n) || (n as number) < 1 || (n as number) > 50)
      return { status: 400, error: "bad_request", message: "A counter entry is { n: 1..50 }." };
  }
  return null;
}

export async function logRoutes(api: FastifyInstance, { pool }: { pool: pg.Pool }) {
  /** Insert unless it exists (idempotent). Returns the stored row and whether it is new. */
  async function save(userId: string, e: Input) {
    const ins = await pool.query<Row>(
      `insert into log_entries (user_id, id, activity_id, day, at, value) values ($1, $2, $3, $4, $5, $6)
       on conflict (user_id, id) do nothing returning ${cols}`,
      [userId, e.id, e.activityId, e.day, e.at, e.value]);
    if (ins.rows[0]) return { row: ins.rows[0], created: true };
    const old = await pool.query<Row>(`select ${cols} from log_entries where user_id = $1 and id = $2`, [userId, e.id]);
    return { row: old.rows[0], created: false };
  }
  const remove = (userId: string, id: string) =>
    pool.query("update log_entries set deleted_at = now() where user_id = $1 and id = $2 and deleted_at is null", [userId, id]);

  api.get("/me/logs", { onRequest: [requireUser], schema: paramSchemas("/me/logs", "get") }, async (req, reply) => {
    const q = req.query as { from: string; to: string; activity?: string };
    const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
    if (days < 0 || days >= MAX_DAYS) return err(reply, 400, "bad_request", `Ask for 1 to ${MAX_DAYS} days at a time.`);
    const { rows } = await pool.query<Row>(
      `select ${cols} from log_entries where user_id = $1 and day between $2 and $3 and deleted_at is null
       and ($4::text is null or activity_id = $4) order by day, at, id`,
      [req.user.sub, q.from, q.to, q.activity ?? null]);
    return { entries: rows.map(toEntry) };
  });

  api.post("/me/logs", { onRequest: [requireUser], schema: { body: bodySchema("/me/logs", "post") } }, async (req, reply) => {
    const e = req.body as Input;
    const p = problem(e);
    if (p) return err(reply, p.status, p.error, p.message);
    const { row, created } = await save(req.user.sub, e);
    return reply.code(created ? 201 : 200).send(toEntry(row));
  });

  api.post("/me/logs/batch", { onRequest: [requireUser], schema: { body: bodySchema("/me/logs/batch", "post") } }, async (req) => {
    const b = req.body as { entries?: Input[]; deleted?: string[] };
    const accepted = [], rejected = [];
    for (const e of b.entries ?? []) {
      const p = problem(e);
      if (p) rejected.push({ id: e.id, error: p.error, message: p.message });
      else accepted.push(toEntry((await save(req.user.sub, e)).row));
    }
    // deletes after creates: an entry made and removed while offline ends up as a tombstone
    for (const id of b.deleted ?? []) await remove(req.user.sub, id);
    const gone = new Set(b.deleted ?? []);
    return {
      accepted: accepted.map((x) => (gone.has(x.id) ? { ...x, deleted: true } : x)),
      deleted: [...gone],
      rejected,
    };
  });

  api.delete("/me/logs/:id", { onRequest: [requireUser], schema: paramSchemas("/me/logs/{id}", "delete") }, async (req, reply) => {
    await remove(req.user.sub, (req.params as { id: string }).id);
    return reply.code(204).send();
  });
}
