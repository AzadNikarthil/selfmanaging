import { useEffect, useMemo, useReducer, useState } from "react";
import { describeSync, localDay, planApi, type PlanItem, type PlanOptions, type User } from "@swa/api-client";
import { addDays, catalogue, celebration, dueOn, isReturning, languages, moodScale, nextDue, pick, summarize, tr, weekdayName, type Activity, type Celebration, type Lang, type Value } from "@swa/content";
import { dayTint, partOfDay, type PartOfDay } from "@swa/design";
import Account from "./Account";
import ActivityScreen from "./ActivityScreen";
import Help from "./Help";
import { auth, logs, planCache } from "./auth";
import Choose from "./Choose";
import { setLang, useLang } from "./lang";
import Week from "./Week";
import Month from "./Month";
import Welcome from "./Welcome";

const plans = planApi(auth, planCache);
const order: PartOfDay[] = ["morning", "day", "evening", "night"];
type Screen = { name: "today" } | { name: "choose" } | { name: "week" } | { name: "month" } | { name: "account" } | { name: "activity"; act: Activity };

/** Re-render when the local log copy or its sync status changes. */
function useLogs() {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => logs.subscribe(bump), []);
  return logs;
}

function Counter({ act, rest }: { act: Activity; rest: string | null }) {
  const l = useLogs();
  const lang = useLang();
  const goal = Number(act.config?.goal ?? 1);
  const today = l.entries(localDay(), act.id);
  const n = today.reduce((sum, e) => sum + Number(e.value.n ?? 1), 0);
  return (
    <div className="tile" data-done={n >= goal} data-rest={!!rest} data-testid={`tile-${act.id}`}>
      <div>
        <div className="name">{pick(act.title, lang)}</div>
        <div className="hint">{n >= goal ? tr("tile.counterDone", lang) : rest && !n ? tr("today.restDay", lang, { day: rest }) : pick(act.hint, lang)}</div>
      </div>
      <div className="count">
        <div className="dots" role="img" aria-label={`${n} of ${goal}`}>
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

/** The daily check-in (EM-1): five faces, one tap; a second tap changes today's answer. On Today for everyone. */
function MoodCard() {
  const l = useLogs();
  const lang = useLang();
  const mood = catalogue.find((a) => a.id === "mood");
  const [thanked, setThanked] = useState(false);
  if (!mood) return null;
  const today = l.entries(localDay(), "mood");
  const score = today.at(-1)?.value.score;
  function choose(v: number) {
    for (const old of today) l.remove(old.id);
    l.add("mood", { score: v });
    setThanked(true);
  }
  return (
    <section className="mood-card" aria-labelledby="mood-title">
      <h2 id="mood-title">{tr("mood.title", lang)}</h2>
      <p className="hint">{tr("mood.hint", lang)}</p>
      <div className="faces" role="group" aria-labelledby="mood-title">
        {moodScale.map((m) => (
          <button key={m.value} className="face-btn" aria-pressed={score === m.value} aria-label={pick(m.label, lang)} onClick={() => choose(m.value as number)}>
            <span aria-hidden="true">{m.face}</span>
            <small aria-hidden="true">{pick(m.label, lang)}</small>
          </button>
        ))}
      </div>
      {thanked && <p className="opt" role="status">{tr("mood.saved", lang)}</p>}
    </section>
  );
}

function lastSevenDays(l: ReturnType<typeof useLogs>) {
  const all = [];
  for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); all.push(...l.entries(localDay(d))); }
  return all;
}

function Tile({ act, part, rest, onOpen }: { act: Activity; part: PartOfDay; rest: string | null; onOpen: () => void }) {
  const l = useLogs();
  const lang = useLang();
  if (act.type === "counter") return <Counter act={act} rest={rest} />;
  const today = l.entries(localDay(), act.id).at(-1);
  // an every-N-days activity on a day off: still there (it can be done anyway), with a calm "next" day
  const hint = today ? summarize(act, today.value) : rest ? tr("today.restDay", lang, { day: rest }) : pick(act.hint, lang);
  return (
    <div className={`tile ${part === "evening" ? "evening" : ""}`} data-done={!!today} data-rest={!!rest} data-testid={`tile-${act.id}`}>
      <div>
        <div className="name">{pick(act.title, lang)}</div>
        <div className="hint">{hint}</div>
      </div>
      <button className="open" aria-label={`Open ${pick(act.title, lang)}`} onClick={onOpen}>{tr("tile.open", lang)}</button>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = still loading
  useEffect(() => {
    const off = auth.onChange(setUser);
    auth.init().then(async (u) => {
      setUser(u);
      if (u) await auth.api.GET("/me").catch(() => {}); // refreshes or signs out if the saved session is stale (offline: later)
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
  const [screen, setScreenRaw] = useState<Screen>({ name: "today" });
  const [cheer, setCheer] = useState<Celebration | null>(null);
  const go = (x: Screen, c: Celebration | null = null) => { setScreenRaw(x); setCheer(c); window.scrollTo(0, 0); };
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

  async function save(id: string, reminders: string[], opts?: PlanOptions) {
    const r = await plans.save(id, reminders, opts);
    if (r) setItems((cur) => {
      const next = [...(cur ?? []).filter((i) => i.activityId !== id), r].sort((a, b) => a.addedAt.localeCompare(b.addedAt));
      void plans.remember(next);
      return next;
    });
    return !!r;
  }
  async function remove(id: string) {
    const ok = await plans.remove(id);
    if (ok) setItems((cur) => {
      const next = (cur ?? []).filter((i) => i.activityId !== id);
      void plans.remember(next);
      return next;
    });
    return ok;
  }
  // that day's entry for an activity is replaced, not added to (one reflection a day, one sleep log a night)
  function saveEntry(act: Activity, value: Value, day: string) {
    for (const old of logs.entries(day, act.id)) logs.remove(old.id);
    logs.add(act.id, value, day);
    const t = localDay();
    const due = (items ?? []).filter((i) => dueOn(i, t)).map((i) => i.activityId);
    go({ name: "today" }, celebration(lastSevenDays(logs), { activityId: act.id, day }, due, t));
  }
  const today = () => go({ name: "today" });
  if (screen.name === "choose") return <Choose items={items ?? []} onSave={save} onRemove={remove} onDone={today} />;
  if (screen.name === "account")
    return <Account onBack={today} onDeleted={async () => { await logs.signOut(); await plans.forget(); }} />;
  if (screen.name === "week") return <Week logs={logs} onBack={today} onMonth={() => go({ name: "month" })} />;
  if (screen.name === "month") return <Month logs={logs} onBack={() => go({ name: "week" })} />;
  if (screen.name === "activity")
    return <ActivityScreen act={screen.act} entryFor={(d) => logs.entries(d, screen.act.id).at(-1)?.value}
      today={localDay()} yesterday={addDays(localDay(), -1)} name={user.displayName ?? "me"}
      onSave={(v, d) => saveEntry(screen.act, v, d)} onBack={today} />;
  return <Today user={user} items={items} cheer={cheer} onChoose={() => go({ name: "choose" })} onWeek={() => go({ name: "week" })}
    onAccount={() => go({ name: "account" })} onOpen={(act) => go({ name: "activity", act })} />;
}

function Today({ user, items, cheer, onChoose, onWeek, onAccount, onOpen }: {
  user: User; items: PlanItem[] | null; cheer: Celebration | null; onChoose: () => void; onWeek: () => void; onAccount: () => void; onOpen: (a: Activity) => void;
}) {
  const now = partOfDay();
  const lang = useLang();
  const l = useLogs();
  const sync = describeSync(l.status);
  const returning = isReturning(lastSevenDays(l), user.createdAt);

  // The user's plan grouped by the activity's first part of day, starting from now.
  const plan = useMemo(() => {
    const picked = (items ?? []).map((i) => catalogue.find((a) => a.id === i.activityId)).filter((a): a is Activity => !!a);
    const start = order.indexOf(now);
    return [...order.slice(start), ...order.slice(0, start)]
      .map((p) => ({ part: p, items: picked.filter((x) => x.when[0] === p) }))
      .filter((g) => g.items.length);
  }, [now, items]);

  const day = localDay();
  const restDay = (id: string) => {
    const it = items?.find((i) => i.activityId === id);
    return it && !dueOn(it, day) ? weekdayName(nextDue(it, day)) : null;
  };
  const tint = dayTint[now];
  return (
    <main className="app">
      <header className="band" style={{ ["--band-bg" as string]: tint.bg, ["--band-fg" as string]: tint.fg }}>
        <h1>{tr(`greet.${now}`, lang)}</h1>
        <p data-testid="today-lead">{returning ? tr("today.welcomeBack", lang) : tr("today.lead", lang)}</p>
      </header>
      {cheer && (
        <p className="cheer" data-big={cheer.big} role="status" data-testid="celebration">
          <span aria-hidden="true">{cheer.big ? "🌟" : "✨"}</span> {cheer.text}
        </p>
      )}
      <MoodCard />
      {plan.map((g) => (
        <section className="part" key={g.part} aria-labelledby={`h-${g.part}`}>
          <h2 id={`h-${g.part}`}>{tr(`part.${g.part}`, lang)}</h2>
          <div className="tiles">{g.items.map((x) => <Tile key={x.id} act={x} part={g.part} rest={restDay(x.id)} onOpen={() => onOpen(x)} />)}</div>
        </section>
      ))}
      {items === null && <p className="note" role="alert" style={{ marginTop: 24 }}>{tr("today.loadFailed", lang)}</p>}
      {items?.length === 0 && (
        <div className="empty">
          <p>{tr("today.empty", lang)}</p>
        </div>
      )}
      <button className={`wide ${items?.length ? "ghost" : "primary"}`} onClick={onChoose}>{items?.length ? tr("today.change", lang) : tr("today.choose", lang)}</button>
      {!!items?.length && <button className="ghost wide" onClick={onWeek}>{tr("today.week", lang)}</button>}
      <Help />
      <p className="status" data-state={sync.state} data-testid="server-status" aria-live="polite">
        <i />{sync.text}
      </p>
      <div className="account">
        <span>{tr("account.signedInAs", lang, { name: user.displayName ?? user.email })}</span>
        <button className="ghost" onClick={onAccount}>{tr("account.open", lang)}</button>
        <button className="ghost" onClick={async () => { await logs.signOut(); await plans.forget(); await auth.logout(); }}>{tr("account.signOut", lang)}</button>
      </div>
      <fieldset className="lang">
        <legend>{tr("account.language", lang)}</legend>
        {languages.map((l) => (
          <label className="check" key={l.id} lang={l.id}>
            <input type="radio" name="lang" checked={lang === l.id} onChange={() => setLang(l.id as Lang)} /> {l.name}
          </label>
        ))}
        {lang === "ml" && <p className="opt" role="status">{tr("account.mlSoon", lang)}</p>}
      </fieldset>
    </main>
  );
}
