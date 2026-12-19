import { localDay } from "@swa/api-client";
import { activities, hoursText, moodScale, pick, tr, weekSummary } from "@swa/content";
import Help from "./Help";
import { useLang } from "./lang";
import type { LogSync } from "@swa/api-client";

function lastWeek(logs: LogSync) {
  const all = [];
  for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); all.push(...logs.entries(localDay(d))); }
  return all;
}
const thisWeek = (logs: LogSync) => weekSummary(lastWeek(logs), new Date(), (id) => activities.some((x) => x.id === id));

/** "Your week": from the entries on this device (the last 93 days are kept), so it works offline. */
export default function Week({ logs, onBack, onMonth }: { logs: LogSync; onBack: () => void; onMonth: () => void }) {
  const lang = useLang();
  const w = thisWeek(logs);
  const max = Math.max(1, ...w.days.map((d) => d.activities));
  return (
    <main className="app">
      <header className="band welcome">
        <h1>{tr("week.title", lang)}</h1>
        <p>{tr("week.lead", lang)}</p>
      </header>
      <p className="lead week-message">{w.message}</p>
      <ol className="bars" aria-label="Activities each day">
        {w.days.map((d) => (
          <li key={d.day} aria-label={`${d.label}: ${d.activities} ${d.activities === 1 ? "activity" : "activities"}`}>
            <span className="bar" style={{ height: `${(d.activities / max) * 100}%` }} data-empty={d.activities === 0} />
            <span className="bar-label" aria-hidden="true">{d.label}</span>
          </li>
        ))}
      </ol>
      <section className="part">
        <h2>{tr("week.mood", lang)}</h2>
        <p data-testid="week-mood">{w.moodDays === 0 ? tr("week.moodNone", lang) : w.moodDays === 1 ? tr("week.moodDay", lang) : tr("week.moodDays", lang, { n: w.moodDays })}</p>
        {w.moodDays > 0 && (
          <ol className="moods" aria-label={tr("week.mood", lang)}>
            {w.days.map((d) => {
              const m = moodScale.find((x) => x.value === d.mood);
              return (
                <li key={d.day} aria-label={`${d.label}: ${m ? pick(m.label, lang) : "no check-in"}`}>
                  <span className="face" aria-hidden="true">{m?.face ?? "·"}</span>
                  <span className="bar-label" aria-hidden="true">{d.label}</span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
      <section className="part">
        <h2>{tr("week.sleep", lang)}</h2>
        <p data-testid="week-sleep">{w.sleepAvgMin === null ? tr("week.sleepNone", lang) : tr(w.sleepNights === 1 ? "week.sleepOne" : "week.sleepAvg", lang, { hours: hoursText(w.sleepAvgMin), nights: w.sleepNights })}</p>
      </section>
      {w.waterAvg !== null && (
        <section className="part">
          <h2>{tr("week.water", lang)}</h2>
          <p data-testid="week-water">{tr("week.waterAvg", lang, { n: w.waterAvg })}</p>
        </section>
      )}
      {w.most.length > 0 && (
        <section className="part">
          <h2>{tr("week.most", lang)}</h2>
          <ul className="most">
            {w.most.map((m) => {
              const a = activities.find((x) => x.id === m.activityId)!;
              return <li key={m.activityId}><span>{pick(a.title, lang)}</span><span>{m.days === 1 ? tr("week.day", lang) : tr("week.days", lang, { n: m.days })}</span></li>;
            })}
          </ul>
        </section>
      )}
      <button className="ghost wide" onClick={onMonth}>{tr("month.open", lang)}</button>
      <button className="primary wide" onClick={onBack}>{tr("common.back", lang)}</button>
      <Help />
    </main>
  );
}
