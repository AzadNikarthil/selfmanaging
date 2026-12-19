import { useState, type FormEvent } from "react";
import { formFor, pick, tr, validateValue, type Activity, type Field, type Value } from "@swa/content";
import Help from "./Help";
import { useLang } from "./lang";

type Props = {
  act: Activity; entryFor: (day: string) => Value | undefined; today: string; yesterday: string; name: string;
  onSave: (v: Value, day: string) => void; onBack: () => void;
};

/** One activity's own screen: its form, prefilled with that day's entry if there is one. Can be filled in for yesterday. */
export default function ActivityScreen({ act, entryFor, today, yesterday, name, onSave, onBack }: Props) {
  const lang = useLang();
  const form = formFor(act)!;
  const [day, setDay] = useState(today);
  const current = entryFor(day);
  const [v, setV] = useState<Value>(() => structuredClone(current ?? {}));
  function pickDay(d: string) { setDay(d); setV(structuredClone(entryFor(d) ?? {})); setMsg(null); }
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: string, x: unknown) => setV((cur) => ({ ...cur, [k]: x }));

  function submit(e: FormEvent) {
    e.preventDefault();
    // leave out what was left empty
    const clean: Value = {};
    for (const f of form.fields) {
      let x = v[f.key];
      if (typeof x === "string") x = x.trim();
      if (Array.isArray(x)) x = x.map((i) => (typeof i === "string" ? i.trim() : i)).filter((i) => i !== "");
      if (x === "" || x === undefined || x === null || (Array.isArray(x) && x.length === 0 && f.kind !== "checks")) continue;
      clean[f.key] = x;
    }
    if (form.fields[0].kind === "checks" && !clean.done) clean.done = [];
    const why = validateValue(act, clean);
    if (why) { setMsg(why); return; }
    onSave(clean, day);
  }

  return (
    <main className="app">
      <header className="band welcome">
        <h1>{pick(act.title, lang)}</h1>
        <p>{pick(act.hint, lang)}</p>
      </header>
      {act.id === "no_harm" && <p className="promise">I, {name}, give myself assurance that I will not harm myself, as …</p>}
      {form.intro && <p className="lead">{pick(form.intro, lang)}</p>}
      <form className="form" onSubmit={submit} noValidate>
        <fieldset className="choices">
          <legend>{tr("activity.when", lang)}</legend>
          <div className="chips">
            {[[today, "activity.today"], [yesterday, "activity.yesterday"]].map(([d, k]) => (
              <button type="button" key={d} className="chip" aria-pressed={day === d} onClick={() => pickDay(d)}>{tr(k as "activity.today", lang)}</button>
            ))}
          </div>
        </fieldset>
        {current && <p className="lead">{tr("activity.again", lang)}</p>}
        {form.fields.map((f) => <FieldInput key={`${day}-${f.key}`} f={f} value={v[f.key]} onChange={(x) => set(f.key, x)} />)}
        {msg && <p className="note" role="alert">{msg}</p>}
        <button className="primary">{tr("common.save", lang)}</button>
        <button type="button" className="ghost" onClick={onBack}>{tr("common.back", lang)}</button>
      </form>
      <Help />
    </main>
  );
}

function FieldInput({ f, value, onChange }: { f: Field; value: unknown; onChange: (x: unknown) => void }) {
  const id = `f-${f.key}`;
  const label = f.label.en;
  switch (f.kind) {
    case "checks": {
      const done = (value as string[] | undefined) ?? [];
      return (
        <fieldset className="checks">
          <legend>{label}</legend>
          {f.options.map((o) => (
            <label className="check" key={o}>
              <input type="checkbox" checked={done.includes(o)} onChange={(e) => onChange(e.target.checked ? [...done, o] : done.filter((x) => x !== o))} /> {o}
            </label>
          ))}
        </fieldset>
      );
    }
    case "list": {
      const items = (value as string[] | undefined) ?? [""];
      return (
        <fieldset className="checks">
          <legend>{label}</legend>
          {items.map((it, i) => (
            <span className="list-row" key={i}>
              <input aria-label={`Item ${i + 1}`} value={it} maxLength={f.itemMax} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
              {items.length > 1 && <button type="button" className="ghost" aria-label={`Take item ${i + 1} off`} onClick={() => onChange(items.filter((_, j) => j !== i))}>−</button>}
            </span>
          ))}
          {items.length < f.max && <button type="button" className="ghost" onClick={() => onChange([...items, ""])}>Add another</button>}
        </fieldset>
      );
    }
    case "text":
      return (
        <label htmlFor={id}>
          <span>{label} {f.optional && <span className="opt">(optional)</span>}</span>
          {f.multiline
            ? <textarea id={id} rows={4} maxLength={f.max} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />
            : <input id={id} maxLength={f.max} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />}
        </label>
      );
    case "time":
      return (
        <label htmlFor={id}>
          <span>{label} {f.optional && <span className="opt">(optional)</span>}</span>
          <input id={id} type="time" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />
        </label>
      );
    case "choice":
      return (
        <fieldset className="choices">
          <legend>{label} {f.optional && <span className="opt">(optional)</span>}</legend>
          <div className="chips">
            {f.options.map((o) => (
              <button type="button" key={String(o.value)} className="chip" aria-pressed={value === o.value}
                onClick={() => onChange(value === o.value ? undefined : o.value)}>{o.face ? `${o.face} ` : ""}{o.label.en}</button>
            ))}
          </div>
        </fieldset>
      );
    case "number":
      return (
        <label htmlFor={id}>
          <span>{label} <span className="opt">({f.unit.en})</span></span>
          <input id={id} type="number" inputMode="numeric" min={f.min} max={f.max} value={(value as number | undefined) ?? ""}
            onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} />
        </label>
      );
  }
}
