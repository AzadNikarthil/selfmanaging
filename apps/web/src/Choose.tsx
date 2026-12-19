import { useState } from "react";
import type { PlanItem } from "@swa/api-client";
import Help from "./Help";
import { catalogue, choosable, isDaily, pick, sections, tr, type Activity, type Section } from "@swa/content";
import { useLang } from "./lang";

type Props = {
  items: PlanItem[];
  onSave: (id: string, reminders: string[]) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onDone: () => void;
};

/** Pick activities for the day, with an optional reminder time each. Every change is saved at once. */
export default function Choose({ items, onSave, onRemove, onDone }: Props) {
  const lang = useLang();
  const [msg, setMsg] = useState<string | null>(null);
  const chosen = new Map(items.map((i) => [i.activityId, i]));
  const order = Object.keys(sections) as Section[];

  async function run(p: Promise<boolean>) {
    setMsg((await p) ? null : "That did not save. Check your connection and try again.");
  }

  return (
    <main className="app">
      <header className="band welcome">
        <h1>{tr("choose.title", lang)}</h1>
        <p>{tr("choose.lead", lang)}</p>
      </header>
      {msg && <p className="note" role="alert" style={{ marginTop: 16 }}>{msg}</p>}
      {order.map((sec) => {
        const list = catalogue.filter((a) => a.section === sec && !isDaily(a)); // the mood check-in is on Today for everyone
        if (!list.length) return null;
        return (
          <section className="part" key={sec} aria-labelledby={`sec-${sec}`}>
            <h2 id={`sec-${sec}`}>{pick(sections[sec], lang)}</h2>
            <div className="tiles">
              {list.map((a) => (
                <Option key={a.id} act={a} item={chosen.get(a.id)}
                  onAdd={() => run(onSave(a.id, []))} onRemove={() => run(onRemove(a.id))}
                  onTime={(t) => run(onSave(a.id, t ? [t] : []))} />
              ))}
            </div>
          </section>
        );
      })}
      <Help />
      <div className="done-bar">
        <button className="primary" onClick={onDone}>{items.length ? tr("common.done", lang) : tr("common.notNow", lang)}</button>
      </div>
    </main>
  );
}

function Option({ act, item, onAdd, onRemove, onTime }: {
  act: Activity; item?: PlanItem; onAdd: () => void; onRemove: () => void; onTime: (t: string) => void;
}) {
  const ready = choosable(act);
  const on = !!item;
  const timeId = `time-${act.id}`;
  return (
    <div className="tile option" data-on={on} data-testid={`option-${act.id}`}>
      <div>
        <div className="name">{act.title.en}</div>
        <div className="hint">{ready ? act.hint.en : "Coming soon"}</div>
      </div>
      {ready && (
        <button className={on ? "chosen" : "open"} aria-pressed={on} aria-label={`${on ? "Added" : "Add"} ${act.title.en}`}
          onClick={on ? onRemove : onAdd}>{on ? "Added" : "Add"}</button>
      )}
      {on && (
        <div className="remind">
          <label htmlFor={timeId}>Remind me at <span className="opt">(optional)</span></label>
          <input id={timeId} type="time" defaultValue={item.reminders[0] ?? ""}
            onBlur={(e) => { if (e.target.value !== (item.reminders[0] ?? "")) onTime(e.target.value); }} />
          <span className="opt">Reminders ring on the Android app.</span>
        </div>
      )}
    </div>
  );
}
