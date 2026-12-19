import { useState } from "react";
import { activities, dayDetail, dayTitle, hoursText, monthKey, monthView, moodScale, pick, tr } from "@swa/content";
import type { LogSync } from "@swa/api-client";
import Help from "./Help";
import { useLang } from "./lang";

const HEAD = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const known = (id: string) => activities.some((x) => x.id === id);

/** "Your month": a calendar from the entries on this device (the last 93 days are kept), so it works offline. */
export default function Month({ logs, onBack }: { logs: LogSync; onBack: () => void }) {
  const lang = useLang();
  const [key, setKey] = useState(monthKey());
  const m = monthView(logs.between(`${key}-01`, `${key}-31`), key, undefined, logs.keptFrom(), known);
  const [picked, setPicked] = useState<string | null>(m.days.find((d) => d.isToday)?.day ?? null);
  const sel = m.days.find((d) => d.day === picked) ?? null;
  const lines = sel ? dayDetail(logs.entries(sel.day), sel.day, activities) : [];
  const move = (k: string | null) => { if (!k) return; setKey(k); setPicked(null); };

  const label = (d: (typeof m.days)[number]) => {
    const t = dayTitle(d.day);
    if (d.future) return `${t}: ${tr("month.future", lang)}`;
    const mood = moodScale.find((x) => x.value === d.mood);
    const acts = d.activities === 0 ? "nothing noted" : d.activities === 1 ? "1 activity" : `${d.activities} activities`;
    return `${t}${d.isToday ? " (today)" : ""}: ${acts}${mood ? `, felt ${pick(mood.label, lang).toLowerCase()}` : ""}`;
  };

  return (
    <main className="app">
      <header className="band welcome">
        <h1>{tr("month.title", lang)}</h1>
        <p>{tr("month.lead", lang)}</p>
      </header>
      <nav className="month-nav" aria-label="Months">
        <button className="ghost" onClick={() => move(m.prev)} disabled={!m.prev} aria-label={tr("month.prev", lang)}>‹</button>
        <h2 data-testid="month-title" aria-live="polite">{m.title}</h2>
        <button className="ghost" onClick={() => move(m.next)} disabled={!m.next} aria-label={tr("month.next", lang)}>›</button>
      </nav>
      <p className="lead week-message" data-testid="month-message">
        {m.activeDays === 0 ? tr("month.none", lang, { month: m.name })
          : m.activeDays === 1 ? tr("month.activeOne", lang, { month: m.name })
          : tr("month.active", lang, { n: m.activeDays, month: m.name })}
      </p>
      <table className="cal" aria-label={m.title}>
        <thead><tr>{HEAD.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {m.weeks.map((w, i) => (
            <tr key={i}>
              {w.map((d, j) => (
                <td key={j}>
                  {d && (
                    <button className="cal-day" data-testid={`cal-${d.day}`} data-active={d.activities > 0} data-today={d.isToday}
                      aria-pressed={picked === d.day} aria-label={label(d)} disabled={d.future || !d.kept} onClick={() => setPicked(d.day)}>
                      <span className="cal-date">{d.date}</span>
                      <span className="cal-mark" aria-hidden="true">{moodScale.find((x) => x.value === d.mood)?.face ?? (d.activities > 0 ? "●" : "")}</span>
                    </button>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!m.prev && <p className="hint-small" data-testid="month-older">{tr("month.older", lang)}</p>}
      <section className="part day-detail" aria-live="polite" data-testid="day-detail">
        {sel && <>
          <h2>{dayTitle(sel.day)}</h2>
          {lines.length === 0 ? <p>{tr("month.dayNone", lang)}</p> : (
            <ul className="most">
              {lines.map((l) => <li key={l.activityId}><span>{pick(activities.find((a) => a.id === l.activityId)!.title, lang)}</span><span>{l.text}</span></li>)}
            </ul>
          )}
        </>}
      </section>
      <section className="part">
        <h2>{tr("week.mood", lang)}</h2>
        <p data-testid="month-mood">{m.moodDays === 0 ? tr("week.moodNone", lang) : m.moodDays === 1 ? tr("week.moodDay", lang) : tr("week.moodDays", lang, { n: m.moodDays })}</p>
      </section>
      <section className="part">
        <h2>{tr("week.sleep", lang)}</h2>
        <p data-testid="month-sleep">{m.sleepAvgMin === null ? tr("week.sleepNone", lang) : tr(m.sleepNights === 1 ? "week.sleepOne" : "week.sleepAvg", lang, { hours: hoursText(m.sleepAvgMin), nights: m.sleepNights })}</p>
      </section>
      {m.most.length > 0 && (
        <section className="part">
          <h2>{tr("week.most", lang)}</h2>
          <ul className="most" data-testid="month-most">
            {m.most.map((x) => (
              <li key={x.activityId}><span>{pick(activities.find((a) => a.id === x.activityId)!.title, lang)}</span><span>{x.days === 1 ? tr("week.day", lang) : tr("week.days", lang, { n: x.days })}</span></li>
            ))}
          </ul>
        </section>
      )}
      <button className="primary wide" onClick={onBack}>{tr("common.back", lang)}</button>
      <Help />
    </main>
  );
}
