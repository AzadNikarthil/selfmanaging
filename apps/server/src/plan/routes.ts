import type { FastifyInstance, FastifyReply } from "fastify";
import type pg from "pg";
import { catalogue, choosable, isDaily, type Activity } from "@swa/content";
import { bodySchema, paramSchemas } from "../spec.js";
import { requireUser } from "../auth/routes.js";

const err = (reply: FastifyReply, code: number, error: string, message: string) => reply.code(code).send({ error, message });
const byId = new Map(catalogue.map((a) => [a.id, a]));
const toApi = ({ status, ...a }: Activity) => ({ ...a, status: status ?? "ready" });

type ItemRow = { activity_id: string; reminders: string[]; added_at: Date; every_days: number; every_hours: number | null; repeat_until: string | null };
export const toItem = (r: ItemRow) => ({
  activityId: r.activity_id, reminders: r.reminders, everyDays: r.every_days,
  interval: r.every_hours && r.repeat_until ? { everyHours: r.every_hours, until: r.repeat_until } : null,
  addedAt: r.added_at.toISOString(),
});
const ITEM_COLS = "activity_id, reminders, added_at, every_days, every_hours, repeat_until";
type Body = { reminders: string[]; everyDays?: number; interval?: { everyHours: number; until: string } | null };

export async function planRoutes(api: FastifyInstance, { pool }: { pool: pg.Pool }) {
  api.get("/activities", { schema: paramSchemas("/activities", "get") }, async (req) => {
    const { section } = req.query as { section?: string };
    return catalogue.filter((a) => !section || a.section === section).map(toApi);
  });

  api.get("/activities/:id", { schema: paramSchemas("/activities/{id}", "get") }, async (req, reply) => {
    const a = byId.get((req.params as { id: string }).id);
    return a ? toApi(a) : err(reply, 404, "not_found", "There is no such activity.");
  });

  api.get("/me/plan", { onRequest: [requireUser] }, async (req) => {
    const { rows } = await pool.query<ItemRow>(
      `select ${ITEM_COLS} from plan_items where user_id = $1 order by added_at, activity_id`, [req.user.sub]);
    // an activity hidden after it was chosen simply drops out of the plan
    return { items: rows.filter((r) => byId.has(r.activity_id)).map(toItem) };
  });

  const one = "/me/plan/activities/{id}";
  api.put("/me/plan/activities/:id", {
    onRequest: [requireUser],
    schema: { ...paramSchemas(one, "put"), body: bodySchema(one, "put") },
  }, async (req, reply) => {
    const a = byId.get((req.params as { id: string }).id);
    if (!a) return err(reply, 404, "not_found", "There is no such activity.");
    if (!choosable(a)) return err(reply, 409, "not_available", "This one is still being written. It will be here soon.");
    if (isDaily(a)) return err(reply, 409, "always_on_today", "This one is already on Today for everyone.");
    const body = req.body as Body;
    const reminders = [...body.reminders].sort();
    const iv = body.interval ?? null;
    if (iv && !reminders.length) return err(reply, 400, "bad_request", "Pick a first reminder time to repeat from.");
    if (iv && iv.until <= reminders[0]) return err(reply, 400, "bad_request", "The repeat should end after the first reminder.");
    // PUT replaces the whole item: leaving everyDays or interval out sets them back to every day, no repeat
    const { rows } = await pool.query<ItemRow>(
      `insert into plan_items (user_id, activity_id, reminders, every_days, every_hours, repeat_until) values ($1, $2, $3, $4, $5, $6)
       on conflict (user_id, activity_id) do update set reminders = excluded.reminders, every_days = excluded.every_days,
         every_hours = excluded.every_hours, repeat_until = excluded.repeat_until, updated_at = now()
       returning ${ITEM_COLS}`,
      [req.user.sub, a.id, reminders, body.everyDays ?? 1, iv?.everyHours ?? null, iv?.until ?? null]);
    return toItem(rows[0]);
  });

  api.delete("/me/plan/activities/:id", { onRequest: [requireUser], schema: paramSchemas(one, "delete") }, async (req, reply) => {
    await pool.query("delete from plan_items where user_id = $1 and activity_id = $2", [req.user.sub, (req.params as { id: string }).id]);
    return reply.code(204).send();
  });
}
