import { useEffect, useMemo, useReducer, useState } from "react";
import { localDay, planApi, type PlanItem, type SyncStatus, type User } from "@swa/api-client";
import { catalogue, type Activity } from "@swa/content";
import { dayTint, partOfDay, type PartOfDay } from "@swa/design";
import { auth, logs } from "./auth";
import Choose from "./Choose";
import Welcome from "./Welcome";

const plans = planApi(auth);
const greeting: Record<PartOfDay, string> = {
  morning: "Good morning", day: "Good afternoon", evening: "Good evening", night: "Still awake?",
};
const partName: Record<PartOfDay, string> = { morning: "This morning", day: "Through the day", evening: "This evening", night: "Before sleep" };
const order: PartOfDay[] = ["morning", "day", "evening", "night"];

/** Re-render when the local log copy or its sync status changes. */
function useLogs() {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => logs.subscribe(bump), []);
  return logs;
}

function Counter({ act }: { act: Activity }) {
  const l = useLogs();
  const goal = Number(act.config?.goal ?? 1);
  const today = l.entries(localDay(), act.id);
  const n = today.reduce((sum, e) => sum + Number(e.value.n ?? 1), 0);
  return (
    <div className="tile" data-done={n >= goal}>
      <div>
        <div className="name">{act.title.en}</div>
        <div className="hint">{n >= goal ? "Done for today. Well looked after." : act.hint.en}</div>
      </div>
      <div className="count">
        <div className="dots" aria-label={`${n} of ${goal}`}>
          {Array.from({ length: Math.max(goal, n) }, (_, i) => <span key={i} className={`dot${i < n ? " on" : ""}`} />)}
        </div>
        {n > 0 && (
          <button className="less" aria-label={`Take one ${act.config?.unit ?? ""} away`} onClick={() => l.remove(today[today.length - 1].id)}>−</button>
        )}
        <button className="add" aria-label={`Add one ${act.config?.unit ?? ""}`} onClick={() => l.add(act.id, { n: 1 })}>+</button>
      </div>
    </div>
  );
}

function Tile({ act, part }: { act: Activity; part: PartOfDay }) {
  if (act.type === "counter") return <Counter act={act} />;
  return (
    <div className={`tile ${part === "evening" ? "evening" : ""}`}>
      <div>
        <div className="name">{act.title.en}</div>
        <div className="hint">{act.hint.en}</div>
      </div>
      <button className="open">Open</button>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = still loading
  useEffect(() => {
    const off = auth.onChange(setUser);
    auth.init().then(async (u) => {
      setUser(u);
      if (u) await auth.api.GET("/me"); // refreshes or signs out if the saved session is stale
    });
    return () => { off(); };
  }, []);
  if (user === undefined) return null;
  if (!user) return <Welcome />;
  return <Signed user={user} />;
}

/** Signed-in shell: loads the plan once and switches between Today and Choose. */
function Signed({ user }: { user: User }) {
  const [items, setItems] = useState<PlanItem[] | null | undefined>(undefined); // null = could not load
  const [choosing, setChoosing] = useState(false);
  useEffect(() => {
    plans.load().then(setItems);
    void logs.init(user.id);
    // send waiting entries when the connection returns, when the tab comes back, and every 20 s while any wait
    const sync = () => { if (navigator.onLine) void logs.sync(); };
    const visible = () => { if (document.visibilityState === "visible") sync(); };
    const timer = setInterval(() => { if (logs.status.pending) sync(); }, 20_000);
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", visible);
    return () => { clearInterval(timer); window.removeEventListener("online", sync); document.removeEventListener("visibilitychange", visible); };
  }, [user.id]);
  if (items === undefined) return null;

  async function save(id: string, reminders: string[]) {
    const r = await plans.save(id, reminders);
    if (r) setItems((cur) => [...(cur ?? []).filter((i) => i.activityId !== id), r]
      .sort((a, b) => a.addedAt.localeCompare(b.addedAt)));
    return !!r;
  }
  async function remove(id: string) {
    const ok = await plans.remove(id);
    if (ok) setItems((cur) => (cur ?? []).filter((i) => i.activityId !== id));
    return ok;
  }
  if (choosing) return <Choose items={items ?? []} onSave={save} onRemove={remove} onDone={() => { setChoosing(false); window.scrollTo(0, 0); }} />;
  return <Today user={user} items={items} onChoose={() => { setChoosing(true); window.scrollTo(0, 0); }} />;
}

function Today({ user, items, onChoose }: { user: User; items: PlanItem[] | null; onChoose: () => void }) {
  const now = partOfDay();
  const { status } = useLogs();

  // The user's plan grouped by the activity's first part of day, starting from now.
  const plan = useMemo(() => {
    const picked = (items ?? []).map((i) => catalogue.find((a) => a.id === i.activityId)).filter((a): a is Activity => !!a);
    const start = order.indexOf(now);
    return [...order.slice(start), ...order.slice(0, start)]
      .map((p) => ({ part: p, items: picked.filter((x) => x.when[0] === p) }))
      .filter((g) => g.items.length);
  }, [now, items]);

  const tint = dayTint[now];
  return (
    <main className="app">
      <header className="band" style={{ ["--band-bg" as string]: tint.bg, ["--band-fg" as string]: tint.fg }}>
        <h1>{greeting[now]}</h1>
        <p>Pick one small thing. That is enough for now.</p>
      </header>
      {plan.map((g) => (
        <section className="part" key={g.part} aria-labelledby={`h-${g.part}`}>
          <h2 id={`h-${g.part}`}>{partName[g.part]}</h2>
          <div className="tiles">{g.items.map((x) => <Tile key={x.id} act={x} part={g.part} />)}</div>
        </section>
      ))}
      {items === null && <p className="note" role="alert" style={{ marginTop: 24 }}>Your activities could not be loaded just now. They are safe; try again in a moment.</p>}
      {items?.length === 0 && (
        <div className="empty">
          <p>Nothing chosen yet. When you are ready, pick one or two small things.</p>
        </div>
      )}
      <button className={`wide ${items?.length ? "ghost" : "primary"}`} onClick={onChoose}>{items?.length ? "Change my activities" : "Choose activities"}</button>
      <aside className="help">
        <strong>If it gets heavy</strong>
        Tele-MANAS is free and open all day and night: <a href="tel:14416">call 14416</a>.
      </aside>
      <p className="status" data-state={syncState(status)} data-testid="server-status" aria-live="polite">
        <i />{syncText(status)}
      </p>
      <div className="account">
        <span>Signed in as {user.displayName ?? user.email}</span>
        <button className="ghost" onClick={async () => { await logs.signOut(); await auth.logout(); }}>Sign out</button>
      </div>
    </main>
  );
}

const syncState = (s: SyncStatus) => (s.online === false ? "down" : s.online === null || s.pending ? "checking" : "up");
function syncText(s: SyncStatus) {
  if (s.online === false) return s.pending
    ? `Offline. ${s.pending === 1 ? "1 entry is" : `${s.pending} entries are`} kept here and will be saved when you are back online.`
    : "Offline. Your entries will wait here.";
  if (s.online === null || s.pending) return s.pending ? "Saving…" : "Connecting…";
  return "Saved to your account";
}
