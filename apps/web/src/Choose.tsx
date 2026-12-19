import { useEffect, useRef, useState } from "react";
import type { PlanItem, PlanOptions } from "@swa/api-client";
import Help from "./Help";
import { catalogue, choosable, isDaily, pick, sections, templateAdds, templates, tr, type Activity, type Lang, type Section, type Template, type TemplateItem } from "@swa/content";
import { useLang } from "./lang";

type Props = {
  items: PlanItem[];
  onSave: (id: string, reminders: string[], opts?: PlanOptions) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onDone: () => void;
};

const FAILED = "That did not save. Check your connection and try again.";
const title = (id: string, lang: Lang) => { const a = catalogue.find((x) => x.id === id); return a ? pick(a.title, lang) : id; };

/** "every 2 days", "every 2 hours" text for one ready-plan item. */
function often(i: TemplateItem | PlanItem, lang: Lang) {
  const bits: string[] = [];
  if (i.reminders?.length) bits.push(`at ${i.reminders[0]}`);
  if (i.interval) bits.push(`then every ${i.interval.everyHours === 1 ? tr("choose.hour", lang) : tr("choose.hours", lang, { n: i.interval.everyHours })} ${tr("choose.until", lang)} ${i.interval.until}`);
  if ((i.everyDays ?? 1) > 1) bits.push(i.everyDays === 7 ? tr("choose.weekly", lang).toLowerCase() : tr("choose.everyN", lang, { n: i.everyDays! }).toLowerCase());
  return bits.join(", ");
}

/** Pick activities for the day, or start from a goal; reminders with how often. Every change is saved at once. */
export default function Choose({ items, onSave, onRemove, onDone }: Props) {
  const lang = useLang();
  const [msg, setMsg] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const chosen = new Map(items.map((i) => [i.activityId, i]));
  const order = Object.keys(sections) as Section[];

  async function run(p: Promise<boolean>) {
    setMsg((await p) ? null : FAILED);
  }
  async function apply(tpl: Template) {
    setAdded(null);
    for (const i of templateAdds(tpl, items.map((x) => x.activityId))) {
      if (!(await onSave(i.activityId, i.reminders ?? [], { everyDays: i.everyDays, interval: i.interval ?? null }))) { setMsg(FAILED); return; }
    }
    setMsg(null);
    setAdded(tpl.id);
  }

  return (
    <main className="app">
      <header className="band welcome">
        <h1>{tr("choose.title", lang)}</h1>
        <p>{tr("choose.lead", lang)}</p>
      </header>
      {msg && <p className="note" role="alert" style={{ marginTop: 16 }}>{msg}</p>}
      <section className="part" aria-labelledby="sec-goal">
        <h2 id="sec-goal">{tr("choose.goal", lang)}</h2>
        <p className="opt">{tr("choose.goalLead", lang)}</p>
        <div className="goals">
          {templates.map((tpl) => {
            const left = templateAdds(tpl, items.map((x) => x.activityId));
            return (
              <article className="goal" key={tpl.id} data-testid={`goal-${tpl.id}`} aria-labelledby={`goal-${tpl.id}-h`}>
                <h3 id={`goal-${tpl.id}-h`}>{pick(tpl.goal, lang)}</h3>
                <p className="hint">{pick(tpl.lead, lang)}</p>
                <ul>{tpl.items.map((i) => <li key={i.activityId}>{title(i.activityId, lang)}{often(i, lang) && <span className="opt"> · {often(i, lang)}</span>}</li>)}</ul>
                {left.length
                  ? <button className="open" aria-label={`${tr("choose.goalAdd", lang)}: ${pick(tpl.goal, lang)}`} onClick={() => apply(tpl)}>{tr("choose.goalAdd", lang)}</button>
                  : <p className="opt">{tr("choose.goalHave", lang)}</p>}
                {added === tpl.id && <p className="opt" role="status">{tr("choose.goalAdded", lang)}</p>}
              </article>
            );
          })}
        </div>
      </section>
      {order.map((sec) => {
        const list = catalogue.filter((a) => a.section === sec && !isDaily(a)); // the mood check-in is on Today for everyone
        if (!list.length) return null;
        return (
          <section className="part" key={sec} aria-labelledby={`sec-${sec}`}>
            <h2 id={`sec-${sec}`}>{pick(sections[sec], lang)}</h2>
            <div className="tiles">
              {list.map((a) => (
                <Option key={a.id} act={a} item={chosen.get(a.id)} lang={lang} onError={setMsg}
                  onAdd={() => run(onSave(a.id, []))} onRemove={() => run(onRemove(a.id))}
                  onChange={(reminders, opts) => run(onSave(a.id, reminders, opts))} />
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

function Option({ act, item, lang, onAdd, onRemove, onChange, onError }: {
  act: Activity; item?: PlanItem; lang: Lang; onAdd: () => void; onRemove: () => void;
  onChange: (reminders: string[], opts: PlanOptions) => void; onError: (m: string) => void;
}) {
  const ready = choosable(act);
  const on = !!item;
  const id = act.id;
  // a PUT replaces the whole item, so every change sends the other settings along unchanged
  // the latest settings sent, so two quick changes (how often, then the time) never undo each other
  const latest = useRef(item);
  useEffect(() => { latest.current = item; }, [item]);
  const update = (p: { reminders?: string[]; everyDays?: number; interval?: PlanItem["interval"] }) => {
    const cur = latest.current;
    if (!cur) return;
    const reminders = p.reminders ?? cur.reminders;
    const interval = "interval" in p ? p.interval ?? null : reminders.length ? cur.interval : null;
    if (interval && interval.until <= reminders[0]) { onError("The repeat should end after the first reminder."); return; }
    const everyDays = p.everyDays ?? cur.everyDays;
    latest.current = { ...cur, reminders, everyDays, interval };
    onChange(reminders, { everyDays, interval });
  };
  const first = item?.reminders[0] ?? "";
  return (
    <div className="tile option" data-on={on} data-testid={`option-${id}`}>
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
          <label htmlFor={`time-${id}`}>Remind me at <span className="opt">(optional)</span></label>
          <input id={`time-${id}`} type="time" defaultValue={first} key={`t${first}`}
            onBlur={(e) => { if (e.target.value !== first) update({ reminders: e.target.value ? [e.target.value] : [] }); }} />
          <label htmlFor={`often-${id}`}>{tr("choose.often", lang)}</label>
          <select id={`often-${id}`} value={item.everyDays} onChange={(e) => update({ everyDays: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>{n === 1 ? tr("choose.everyDay", lang) : n === 7 ? tr("choose.weekly", lang) : tr("choose.everyN", lang, { n })}</option>
            ))}
          </select>
          {first && (
            <details open={!!item.interval}>
              <summary>{tr("choose.more", lang)}</summary>
              <div className="row">
                <label htmlFor={`repeat-${id}`}>{tr("choose.repeat", lang)}</label>
                <select id={`repeat-${id}`} value={item.interval?.everyHours ?? 0}
                  onChange={(e) => { const h = Number(e.target.value); update({ interval: h ? { everyHours: h, until: item.interval?.until ?? (first < "20:00" ? "20:00" : "23:30") } : null }); }}>
                  <option value={0}>{tr("choose.noRepeat", lang)}</option>
                  {[1, 2, 3, 4].map((h) => <option key={h} value={h}>{h === 1 ? tr("choose.hour", lang) : tr("choose.hours", lang, { n: h })}</option>)}
                </select>
                {item.interval && (
                  <>
                    <label htmlFor={`until-${id}`}>{tr("choose.until", lang)}</label>
                    <input id={`until-${id}`} type="time" defaultValue={item.interval.until} key={`u${item.interval.until}`}
                      onBlur={(e) => { if (e.target.value && e.target.value !== item.interval!.until) update({ interval: { everyHours: item.interval!.everyHours, until: e.target.value } }); }} />
                  </>
                )}
              </div>
            </details>
          )}
          <span className="opt">Reminders ring on the Android app.</span>
        </div>
      )}
    </div>
  );
}
