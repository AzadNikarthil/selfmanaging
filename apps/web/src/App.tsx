import { useEffect, useMemo, useState } from "react";
import { createApi } from "@swa/api-client";
import { activities, type Activity } from "@swa/content";
import { dayTint, partOfDay, type PartOfDay } from "@swa/design";
import type { User } from "@swa/api-client";
import { auth } from "./auth";
import Welcome from "./Welcome";

const api = createApi("/api/v1");
const greeting: Record<PartOfDay, string> = {
  morning: "Good morning", day: "Good afternoon", evening: "Good evening", night: "Still awake?",
};
const partName: Record<PartOfDay, string> = { morning: "This morning", day: "Through the day", evening: "This evening", night: "Before sleep" };
const order: PartOfDay[] = ["morning", "day", "evening", "night"];

function Counter({ act }: { act: Activity }) {
  const goal = Number(act.config?.goal ?? 1);
  const [n, setN] = useState(0);
  return (
    <div className="tile" data-done={n >= goal}>
      <div>
        <div className="name">{act.title.en}</div>
        <div className="hint">{n >= goal ? "Done for today. Well looked after." : act.hint.en}</div>
      </div>
      <div className="count">
        <div className="dots" aria-label={`${n} of ${goal}`}>
          {Array.from({ length: goal }, (_, i) => <span key={i} className={`dot${i < n ? " on" : ""}`} />)}
        </div>
        <button className="add" aria-label={`Add one ${act.config?.unit ?? ""}`} onClick={() => setN((v) => v + 1)}>+</button>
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
  return <Today user={user} />;
}

function Today({ user }: { user: User }) {
  const now = partOfDay();
  const [db, setDb] = useState<"checking" | "up" | "down">("checking");
  useEffect(() => {
    api.GET("/healthz").then(({ data }) => setDb(data?.db === "up" ? "up" : "down")).catch(() => setDb("down"));
  }, []);

  // Phase 0 demo plan: a few activities from the catalogue, grouped by part of day, starting from now.
  const plan = useMemo(() => {
    const picked = ["water", "sleep_log", "no_harm", "micro_moves", "thermometer", "reflection", "gratitude", "sleep_hygiene"];
    const start = order.indexOf(now);
    return [...order.slice(start), ...order.slice(0, start)].map((p) => ({
      part: p,
      items: activities.filter((x) => picked.includes(x.id) && x.when[0] === p),
    })).filter((g) => g.items.length);
  }, [now]);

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
      <aside className="help">
        <strong>If it gets heavy</strong>
        Tele-MANAS is free and open all day and night: <a href="tel:14416">call 14416</a>.
      </aside>
      <p className="status" data-state={db} data-testid="server-status">
        <i />{db === "checking" ? "Connecting…" : db === "up" ? "Saved to your account" : "Offline. Your entries will wait here."}
      </p>
      <div className="account">
        <span>Signed in as {user.displayName ?? user.email}</span>
        <button className="ghost" onClick={() => auth.logout()}>Sign out</button>
      </div>
    </main>
  );
}
