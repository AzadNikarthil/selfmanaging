import type { components } from "./schema";
import type { Auth } from "./auth";

export type LogEntry = components["schemas"]["LogEntry"];
type Input = components["schemas"]["LogEntryInput"];

/** Where the local copy lives: localStorage on web, a file on Android. One string per account. */
export interface LogStorage {
  load(): Promise<string | null>;
  save(data: string | null): Promise<void>;
}

/** online: null = not tried yet; false = last attempt could not reach the server. */
export type SyncStatus = { pending: number; online: boolean | null; syncing: boolean };

type State = {
  userId: string;
  entries: Record<string, Input>; // recent days, server copy + local changes
  adds: Input[]; // waiting to be sent, in order
  dels: string[];
  fullDay?: string; // the local day of the last full refresh (all kept days); later syncs that day refresh one week
};

/** Days kept on the device (today and the 92 before it): this month and the two before, for "Your month". 93 is the server's range limit. */
export const KEEP_DAYS = 93;
const QUICK_DAYS = 7;
const pad = (n: number) => String(n).padStart(2, "0");
/** The user's local calendar day, YYYY-MM-DD. */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return localDay(d); };

function uuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Offline-first activity logs. Every change is saved locally at once and queued; sync() sends the queue
 * (POST /me/logs/batch, idempotent by client-made id) and then refreshes from the server (all kept days once a day, else the last week),
 * so entries made on another device show up too. Nothing is dropped until the server has answered for it.
 */
export function createLogSync(auth: Auth, storage: LogStorage) {
  let state: State | null = null;
  let status: SyncStatus = { pending: 0, online: null, syncing: false };
  let running: Promise<void> | null = null;
  let again = false;
  let needFull = true; // first sync after init fetches every kept day (entries made on another device)
  const listeners = new Set<() => void>();

  const emit = () => {
    status = { ...status, pending: state ? state.adds.length + state.dels.length : 0 };
    listeners.forEach((f) => f());
  };
  const persist = () => storage.save(state ? JSON.stringify(state) : null).catch(() => {});

  function prune(s: State) {
    const oldest = daysAgo(KEEP_DAYS - 1);
    const pending = new Set(s.adds.map((a) => a.id));
    for (const [id, e] of Object.entries(s.entries)) if (e.day < oldest && !pending.has(id)) delete s.entries[id];
  }

  async function syncOnce() {
    const s = state;
    if (!s) return;
    status = { ...status, syncing: true };
    emit();
    try {
      const adds = s.adds.slice(0, 200);
      const dels = s.dels.slice(0, 200);
      if (adds.length || dels.length) {
        const { data, response } = await auth.api.POST("/me/logs/batch", { body: { entries: adds, deleted: dels } });
        if (!data) throw new Error(`sync ${response.status}`);
        const done = new Set([...data.accepted.map((e) => e.id), ...data.rejected.map((r) => r.id)]);
        for (const r of data.rejected) delete s.entries[r.id]; // can never be saved: drop it
        const gone = new Set(data.deleted);
        s.adds = s.adds.filter((a) => !done.has(a.id));
        s.dels = s.dels.filter((d) => !gone.has(d));
      }
      // Once a day (and after init) the whole kept window; otherwise only the last week, to keep each sync small.
      const full = needFull || s.fullDay !== localDay();
      const oldest = daysAgo((full ? KEEP_DAYS : QUICK_DAYS) - 1);
      const { data } = await auth.api.GET("/me/logs", { params: { query: { from: oldest, to: localDay() } } });
      if (!data) throw new Error("refresh failed");
      if (full) { needFull = false; s.fullDay = localDay(); }
      // server copy for the window, then local changes not yet sent on top
      for (const [id, e] of Object.entries(s.entries)) if (e.day >= oldest) delete s.entries[id];
      for (const e of data.entries) s.entries[e.id] = { id: e.id, activityId: e.activityId, day: e.day, at: e.at, value: e.value };
      for (const a of s.adds) s.entries[a.id] = a;
      for (const d of s.dels) delete s.entries[d];
      prune(s);
      status = { ...status, online: true };
    } catch {
      status = { ...status, online: false };
    } finally {
      status = { ...status, syncing: false };
      if (state === s) await persist();
      emit();
    }
  }

  const api = {
    /** Load this account's local copy (call after sign-in), then sync. */
    async init(userId: string) {
      let s: State | null = null;
      try { s = JSON.parse((await storage.load()) ?? "null"); } catch { s = null; }
      // already loaded for this account (React runs effects twice in dev): keep it, a running sync fills it
      if (state?.userId !== userId) { state = s && s.userId === userId ? s : { userId, entries: {}, adds: [], dels: [] }; needFull = true; }
      emit();
      void api.sync();
    },
    /** Send what is waiting and refresh. Safe to call often; runs one at a time. */
    sync(): Promise<void> {
      // A call while a sync runs asks for one more round (e.g. "back online" during a failing attempt).
      // Keep going while it makes progress: a queue longer than one batch.
      if (running) { again = true; return running; }
      running = (async () => {
        for (let round = 0; round < 20; round++) {
          again = false;
          const before = status.pending;
          await syncOnce();
          const progress = status.online === true && status.pending > 0 && status.pending < before;
          if (!again && !progress) break;
        }
      })().finally(() => { running = null; });
      return running;
    },
    /** Entries for one local day (default today), oldest first. */
    entries(day = localDay(), activityId?: string): Input[] {
      if (!state) return [];
      return Object.values(state.entries)
        .filter((e) => e.day === day && (!activityId || e.activityId === activityId))
        .sort((a, b) => a.at.localeCompare(b.at));
    },
    /** Entries from one local day to another (inclusive), oldest first: for the month view. */
    between(from: string, to: string): Input[] {
      if (!state) return [];
      return Object.values(state.entries).filter((e) => e.day >= from && e.day <= to)
        .sort((a, b) => a.day.localeCompare(b.day) || a.at.localeCompare(b.at));
    },
    /** The oldest local day kept on this device. */
    keptFrom: () => daysAgo(KEEP_DAYS - 1),
    /** day: the user's local day it counts for (today by default; yesterday when filling in a missed one). */
    add(activityId: string, value: Record<string, unknown>, day = localDay()) {
      if (!state) return;
      const e: Input = { id: uuid(), activityId, day, at: new Date().toISOString(), value };
      state.entries[e.id] = e;
      state.adds.push(e);
      void persist();
      emit();
      void api.sync();
    },
    remove(id: string) {
      if (!state) return;
      delete state.entries[id];
      state.dels.push(id);
      void persist();
      emit();
      void api.sync();
    },
    get status() { return status; },
    subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; },
    /** On sign-out: try to send what is waiting, then forget this account's local copy. */
    async signOut() {
      if (state && (state.adds.length || state.dels.length)) await api.sync().catch(() => {});
      state = null;
      status = { pending: 0, online: null, syncing: false };
      await storage.save(null).catch(() => {});
      emit();
    },
  };
  return api;
}
export type LogSync = ReturnType<typeof createLogSync>;

/** One calm status line for both apps. state: up = all saved, checking = working on it, down = offline. */
export function describeSync(s: SyncStatus): { state: "up" | "checking" | "down"; text: string } {
  if (s.online === false) return {
    state: "down",
    text: s.pending
      ? `Offline. ${s.pending === 1 ? "1 entry is" : `${s.pending} entries are`} kept here and will be saved when you are back online.`
      : "Offline. Your entries will wait here.",
  };
  if (s.online === null || s.pending) return { state: "checking", text: s.pending ? "Saving…" : "Connecting…" };
  return { state: "up", text: "Saved to your account" };
}
