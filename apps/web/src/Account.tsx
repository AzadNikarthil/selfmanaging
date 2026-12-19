import { useState, type FormEvent } from "react";
import { tr } from "@swa/content";
import Help from "./Help";
import { auth } from "./auth";
import { useLang } from "./lang";

/** Your account: take a copy of everything, or delete it all (DPDP: the data belongs to the user). */
export default function Account({ onBack, onDeleted }: { onBack: () => void; onDeleted: () => Promise<void> }) {
  const lang = useLang();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function download() {
    setMsg(null);
    const r = await auth.exportData();
    if (!r.ok) return setMsg({ ok: false, text: r.message });
    const url = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `self-managing-${r.data.exportedAt.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg({ ok: true, text: tr("account.exported", lang) });
  }

  async function remove(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!password) return setMsg({ ok: false, text: tr("account.deletePassword", lang) });
    setBusy(true);
    const r = await auth.deleteAccount(password);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.message });
    await onDeleted();
  }

  return (
    <main className="app">
      <header className="band welcome">
        <h1>{tr("account.title", lang)}</h1>
        <p>{tr("account.lead", lang)}</p>
      </header>
      <section className="part">
        <p className="opt">{tr("account.exportNote", lang)}</p>
        <button className="ghost wide" onClick={download}>{tr("account.export", lang)}</button>
      </section>
      <section className="part danger-zone">
        <p className="opt" id="delete-note">{tr("account.deleteNote", lang)}</p>
        {!asking ? (
          <button className="ghost wide" onClick={() => setAsking(true)} aria-describedby="delete-note">{tr("account.delete", lang)}</button>
        ) : (
          <form className="form" onSubmit={remove} noValidate>
            <label>{tr("account.deletePassword", lang)}
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus />
            </label>
            <button className="primary" disabled={busy}>{busy ? "One moment…" : tr("account.deleteConfirm", lang)}</button>
          </form>
        )}
      </section>
      {msg && <p className={`note${msg.ok ? " done" : ""}`} role={msg.ok ? "status" : "alert"} style={{ marginTop: 16 }}>{msg.text}</p>}
      <button className="primary wide" onClick={onBack}>{tr("account.back", lang)}</button>
      <Help />
    </main>
  );
}
