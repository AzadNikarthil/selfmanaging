import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLogSync, describeSync, KEEP_DAYS, localDay, type LogStorage, type SyncStatus } from "../src/logs";
import type { Auth } from "../src/auth";

/** A fake server behind auth.api: records batches, answers GET /me/logs from its own store. */
function fakeServer() {
  const stored = new Map<string, { id: string; activityId: string; day: string; at: string; value: object; createdAt: string; deleted?: boolean }>();
  const s = {
    stored,
    online: true,
    status: 200,
    batches: [] as { entries: { id: string; activityId: string }[]; deleted: string[] }[],
    reject: new Set<string>(), // activity ids the server refuses
    hold: null as Promise<void> | null, // delay the next batch answer
    async POST(_path: string, { body }: { body: { entries: { id: string; activityId: string; day: string; at: string; value: object }[]; deleted: string[] } }) {
      if (s.hold) await s.hold;
      if (!s.online) throw new TypeError("Failed to fetch");
      if (s.status !== 200) return { data: undefined, response: { status: s.status } };
      s.batches.push(structuredClone(body));
      const accepted = [], rejected = [];
      for (const e of body.entries) {
        if (s.reject.has(e.activityId)) { rejected.push({ id: e.id, error: "not_found", message: "no" }); continue; }
        if (!stored.has(e.id)) stored.set(e.id, { ...e, createdAt: new Date().toISOString() });
        accepted.push(stored.get(e.id)!);
      }
      for (const id of body.deleted) { const x = stored.get(id); if (x) x.deleted = true; }
      return { data: { accepted, deleted: body.deleted, rejected }, response: { status: 200 } };
    },
    async GET(_path: string, { params }: { params: { query: { from: string; to: string } } }) {
      if (!s.online) throw new TypeError("Failed to fetch");
      const { from, to } = params.query;
      const entries = [...stored.values()].filter((e) => !e.deleted && e.day >= from && e.day <= to);
      return { data: { entries }, response: { status: 200 } };
    },
  };
  return s;
}

function memoryStorage(initial: string | null = null): LogStorage & { data: string | null } {
  const m = { data: initial, async load() { return m.data; }, async save(d: string | null) { m.data = d; } };
  return m;
}

const day = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return localDay(d); };

let server: ReturnType<typeof fakeServer>;
let storage: ReturnType<typeof memoryStorage>;
let logs: ReturnType<typeof createLogSync>;
beforeEach(async () => {
  server = fakeServer();
  storage = memoryStorage();
  logs = createLogSync({ api: server } as unknown as Auth, storage);
  await logs.init("user-a");
  await logs.sync();
});

describe("adding and removing", () => {
  it("an entry for yesterday counts for yesterday, not today, and syncs like any other", async () => {
    const d = new Date(); d.setDate(d.getDate() - 1);
    const yesterday = localDay(d);
    logs.add("sleep_log", { bed: "23:00", woke: "06:30" }, yesterday);
    expect(logs.entries(day(), "sleep_log")).toHaveLength(0);
    expect(logs.entries(yesterday, "sleep_log")).toHaveLength(1);
    await logs.sync();
    expect([...server.stored.values()][0].day).toBe(yesterday);
  });

  it("shows an entry at once, keeps it locally, then saves it to the server", async () => {
    logs.add("water", { n: 1 });
    expect(logs.entries(day(), "water")).toHaveLength(1);
    expect(logs.status.pending).toBe(1);
    expect(JSON.parse(storage.data!).adds).toHaveLength(1); // on disk before the network answers
    await logs.sync();
    expect(logs.status).toMatchObject({ pending: 0, online: true, syncing: false });
    expect(server.stored.size).toBe(1);
    expect(JSON.parse(storage.data!).adds).toHaveLength(0);
  });

  it("removes a saved entry on the server", async () => {
    logs.add("water", { n: 1 });
    await logs.sync();
    const [e] = logs.entries(day(), "water");
    logs.remove(e.id);
    expect(logs.entries(day(), "water")).toHaveLength(0);
    await logs.sync();
    expect(server.stored.get(e.id)?.deleted).toBe(true);
    expect(logs.status.pending).toBe(0);
  });

  it("an entry added and removed before it was sent ends up deleted on the server", async () => {
    server.online = false;
    logs.add("water", { n: 1 });
    const [e] = logs.entries(day(), "water");
    logs.remove(e.id);
    await logs.sync();
    server.online = true;
    await logs.sync();
    expect(server.stored.get(e.id)?.deleted).toBe(true);
    expect(logs.entries(day(), "water")).toHaveLength(0);
  });

  it("lists the entries between two days, oldest day first", async () => {
    logs.add("water", { n: 1 }, day(-2));
    logs.add("food", { n: 1 });
    logs.add("water", { n: 1 }, day(-40));
    logs.add("water", { n: 1 }, day(-3));
    expect(logs.between(day(-3), day()).map((e) => [e.day, e.activityId])).toEqual([[day(-3), "water"], [day(-2), "water"], [day(), "food"]]);
    expect(logs.between(day(-50), day(-30)).map((e) => e.day)).toEqual([day(-40)]);
    await logs.signOut();
    expect(logs.between(day(-50), day())).toEqual([]);
  });

  it("filters by day and activity, oldest first", async () => {
    logs.add("water", { n: 1 });
    logs.add("food", { n: 1 });
    logs.add("water", { n: 1 });
    await logs.sync();
    const w = logs.entries(day(), "water");
    expect(w).toHaveLength(2);
    expect(w[0].at <= w[1].at).toBe(true);
    expect(logs.entries(day())).toHaveLength(3);
    expect(logs.entries(day(-1))).toHaveLength(0);
  });
});

describe("offline", () => {
  it("keeps entries while offline and says so calmly", async () => {
    server.online = false;
    logs.add("water", { n: 1 });
    await logs.sync();
    expect(logs.status).toMatchObject({ pending: 1, online: false });
    expect(logs.entries(day(), "water")).toHaveLength(1);
    expect(describeSync(logs.status).text).toContain("1 entry is kept here");
  });

  it("sends the same ids again after reconnecting, so nothing is counted twice", async () => {
    server.online = false;
    logs.add("water", { n: 1 });
    await logs.sync();
    await logs.sync();
    server.online = true;
    await logs.sync();
    await logs.sync();
    expect(server.stored.size).toBe(1);
    expect(logs.status.pending).toBe(0);
  });

  it("keeps the queue on a server error (5xx) and retries later", async () => {
    server.status = 503;
    logs.add("water", { n: 1 });
    await logs.sync();
    expect(logs.status).toMatchObject({ pending: 1, online: false });
    server.status = 200;
    await logs.sync();
    expect(logs.status.pending).toBe(0);
  });

  it("survives an app restart while offline (queue restored from storage)", async () => {
    server.online = false;
    logs.add("water", { n: 1 });
    await logs.sync();
    const again = createLogSync({ api: server } as unknown as Auth, storage);
    await again.init("user-a");
    expect(again.entries(day(), "water")).toHaveLength(1);
    expect(again.status.pending).toBe(1);
    server.online = true;
    await again.sync();
    expect(server.stored.size).toBe(1);
  });

  it("drops entries the server can never accept, so the queue does not get stuck", async () => {
    server.reject.add("gone_activity");
    logs.add("gone_activity", { n: 1 });
    logs.add("water", { n: 1 });
    await logs.sync();
    expect(logs.status.pending).toBe(0);
    expect(logs.entries(day())).toHaveLength(1);
    expect(logs.entries(day())[0].activityId).toBe("water");
  });

  it("sends a long queue in batches of at most 200", async () => {
    server.online = false;
    for (let i = 0; i < 250; i++) logs.add("water", { n: 1 });
    await logs.sync();
    server.online = true;
    await logs.sync(); // one call drains the whole queue, 200 at a time
    expect(logs.status.pending).toBe(0);
    expect(server.batches.map((b) => b.entries.length)).toEqual([200, 50]);
  });
});

describe("merging with the server", () => {
  it("shows entries made on another device after a sync", async () => {
    server.stored.set("other-1", { id: "other-1", activityId: "water", day: day(), at: new Date().toISOString(), value: { n: 1 }, createdAt: "" });
    await logs.sync();
    expect(logs.entries(day(), "water").map((e) => e.id)).toEqual(["other-1"]);
  });

  it("an entry deleted on another device disappears here", async () => {
    logs.add("water", { n: 1 });
    await logs.sync();
    const [e] = logs.entries(day(), "water");
    server.stored.get(e.id)!.deleted = true;
    await logs.sync();
    expect(logs.entries(day(), "water")).toHaveLength(0);
  });

  it("does not lose an entry added while a sync is in flight", async () => {
    let release!: () => void;
    server.hold = new Promise((r) => { release = r; });
    logs.add("water", { n: 1 });
    const running = logs.sync();
    logs.add("food", { n: 1 }); // arrives mid-sync
    server.hold = null;
    release();
    await running;
    expect(logs.entries(day())).toHaveLength(2);
    await logs.sync();
    expect(server.stored.size).toBe(2);
    expect(logs.status.pending).toBe(0);
  });

  it("runs one sync at a time; a call during a sync asks for one more round", async () => {
    logs.add("water", { n: 1 });
    const a = logs.sync();
    const b = logs.sync();
    expect(a).toBe(b);
    await a;
    expect(server.batches.length).toBe(1); // the extra round had nothing left to send
  });

  it("a reconnect during a failing attempt is not lost", async () => {
    server.online = false;
    logs.add("water", { n: 1 });
    let release!: () => void;
    server.hold = new Promise((r) => { release = r; });
    const running = logs.sync();
    server.online = true;
    void logs.sync(); // the "online" event fires while the offline attempt is still running
    server.hold = null;
    release();
    await running;
    expect(server.stored.size).toBe(1);
    expect(logs.status).toMatchObject({ pending: 0, online: true });
  });

  it("forgets local entries older than the kept window (93 days)", async () => {
    const old = JSON.parse(storage.data!);
    old.entries["very-old"] = { id: "very-old", activityId: "water", day: day(-KEEP_DAYS), at: "2020-01-01T00:00:00Z", value: { n: 1 } };
    old.entries["kept"] = { id: "kept", activityId: "water", day: day(-(KEEP_DAYS - 1)), at: "2020-01-01T00:00:00Z", value: { n: 1 } };
    storage.data = JSON.stringify(old);
    server.online = false; // offline: only the local prune decides
    const again = createLogSync({ api: server } as unknown as Auth, storage);
    await again.init("user-a");
    server.online = true;
    await again.sync();
    expect(again.entries(day(-KEEP_DAYS))).toHaveLength(0);
    expect(again.keptFrom()).toBe(day(-(KEEP_DAYS - 1)));
  });

  it("keeps a month-old entry (the old one-week window would have dropped it)", async () => {
    logs.add("water", { n: 1 }, day(-30));
    await logs.sync();
    await logs.sync();
    expect(logs.entries(day(-30), "water")).toHaveLength(1);
    const again = createLogSync({ api: server } as unknown as Auth, storage);
    server.online = false;
    await again.init("user-a");
    expect(again.entries(day(-30), "water")).toHaveLength(1); // offline after a restart, still there
  });

  it("fetches every kept day on the first sync after sign-in, so older entries from another device show up", async () => {
    server.stored.set("other-old", { id: "other-old", activityId: "water", day: day(-60), at: new Date().toISOString(), value: { n: 2 }, createdAt: "" });
    const b = createLogSync({ api: server } as unknown as Auth, memoryStorage());
    await b.init("user-a");
    await b.sync();
    expect(b.entries(day(-60)).map((e) => e.id)).toEqual(["other-old"]);
  });

  it("after the first full refresh, later syncs that day ask for one week only", async () => {
    const asked: string[] = [];
    const get = server.GET;
    server.GET = async (p, o) => { asked.push(o.params.query.from); return get(p, o); };
    logs.add("water", { n: 1 });
    await logs.sync();
    expect(asked.at(-1)).toBe(day(-6));
    // a new account on this device starts with a full refresh again
    const n = asked.length;
    await logs.init("user-b");
    await logs.sync();
    expect(asked[n]).toBe(day(-(KEEP_DAYS - 1)));
    expect(asked.slice(n + 1).every((f) => f === day(-6))).toBe(true);
  });

  it("does the full refresh again on a new day", async () => {
    const asked: string[] = [];
    const get = server.GET;
    server.GET = async (p, o) => { asked.push(o.params.query.from); return get(p, o); };
    const st = JSON.parse(storage.data!);
    st.fullDay = day(-1); // the last full refresh was yesterday
    storage.data = JSON.stringify(st);
    const again = createLogSync({ api: server } as unknown as Auth, storage);
    await again.init("user-a");
    await again.sync();
    await again.sync();
    expect(asked[0]).toBe(day(-(KEEP_DAYS - 1)));
    expect(asked.length).toBeGreaterThan(1);
    expect(asked.slice(1).every((f) => f === day(-6))).toBe(true); // once a day only
  });

  it("a quick refresh does not drop older entries it did not ask for", async () => {
    server.stored.set("old-1", { id: "old-1", activityId: "water", day: day(-20), at: new Date().toISOString(), value: { n: 1 }, createdAt: "" });
    const b = createLogSync({ api: server } as unknown as Auth, memoryStorage());
    await b.init("user-a");
    await b.sync(); // full
    await b.sync(); // quick
    expect(b.entries(day(-20))).toHaveLength(1);
  });

  it("the full refresh asks for a range the server accepts (at most 93 days)", async () => {
    let span = 0;
    const get = server.GET;
    server.GET = async (p, o) => { span = Math.max(span, (Date.parse(o.params.query.to) - Date.parse(o.params.query.from)) / 86_400_000); return get(p, o); };
    await logs.init("user-c");
    await logs.sync();
    expect(span).toBeLessThan(93);
    expect(span).toBeGreaterThanOrEqual(91); // allow for a clock change in the range
  });
});

describe("accounts", () => {
  it("never shows another account's local entries", async () => {
    server.online = false;
    logs.add("water", { n: 1 });
    await logs.sync();
    const b = createLogSync({ api: fakeServer() } as unknown as Auth, storage);
    await b.init("user-b");
    expect(b.entries(day())).toHaveLength(0);
    expect(b.status.pending).toBe(0);
  });

  it("sign-out sends what waits, then clears the local copy", async () => {
    logs.add("water", { n: 1 });
    await logs.signOut();
    expect(server.stored.size).toBe(1);
    expect(storage.data).toBeNull();
    expect(logs.entries(day())).toHaveLength(0);
    expect(logs.status).toEqual({ pending: 0, online: null, syncing: false });
  });

  it("a second init for the same account (React dev double effect) keeps the loaded copy", async () => {
    logs.add("water", { n: 1 });
    await logs.init("user-a");
    expect(logs.entries(day(), "water")).toHaveLength(1);
  });

  it("ignores corrupt storage and starts clean", async () => {
    const bad = memoryStorage("{not json");
    const l = createLogSync({ api: server } as unknown as Auth, bad);
    await l.init("user-a");
    expect(l.entries(day())).toEqual([]);
  });

  it("does nothing before init", () => {
    const l = createLogSync({ api: server } as unknown as Auth, memoryStorage());
    l.add("water", { n: 1 });
    l.remove("x");
    expect(l.entries()).toEqual([]);
  });

  it("notifies subscribers and stops after unsubscribe", async () => {
    const f = vi.fn();
    const off = logs.subscribe(f);
    logs.add("water", { n: 1 });
    expect(f).toHaveBeenCalled();
    off();
    f.mockClear();
    logs.add("water", { n: 1 });
    expect(f).not.toHaveBeenCalled();
  });
});

describe("describeSync", () => {
  const st = (p: Partial<SyncStatus>): SyncStatus => ({ pending: 0, online: true, syncing: false, ...p });
  it.each([
    [st({ online: null }), "checking", "Connecting…"],
    [st({ pending: 2 }), "checking", "Saving…"],
    [st({}), "up", "Saved to your account"],
    [st({ online: false }), "down", "Offline. Your entries will wait here."],
    [st({ online: false, pending: 1 }), "down", "Offline. 1 entry is kept here and will be saved when you are back online."],
    [st({ online: false, pending: 3 }), "down", "Offline. 3 entries are kept here and will be saved when you are back online."],
  ])("%j → %s", (s, state, text) => {
    expect(describeSync(s)).toEqual({ state, text });
  });
});

describe("localDay", () => {
  it("is the local calendar day, zero padded", () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localDay(new Date(2026, 11, 31, 0, 0))).toBe("2026-12-31");
  });
});
