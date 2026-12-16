import { useState, type FormEvent } from "react";
import { privacyNotice, privacyVersion } from "@swa/content";
import { auth } from "./auth";

type Mode = "register" | "login";

export default function Welcome() {
  const [mode, setMode] = useState<Mode>("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (mode === "register" && (!adult || !agree)) {
      setMsg("Please confirm you are 18 or older and that you have read the privacy note.");
      return;
    }
    setBusy(true);
    const r = mode === "register"
      ? await auth.register({ email, password, ageConfirmed: true, privacyVersion, ...(name.trim() ? { displayName: name.trim() } : {}) })
      : await auth.login({ email, password });
    setBusy(false);
    if (!r.ok) setMsg(r.error === "bad_request" ? "Please check your email, and use a password of at least 8 characters." : r.message);
  }

  return (
    <main className="app">
      <header className="band welcome">
        <h1>A small space for you</h1>
        <p>Little daily things that help you feel steadier. At your own pace.</p>
      </header>

      <div className="switch" role="tablist" aria-label="Account">
        {(["register", "login"] as Mode[]).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setMsg(null); }}>
            {m === "register" ? "Create account" : "Sign in"}
          </button>
        ))}
      </div>

      <form className="form" onSubmit={submit} noValidate>
        {mode === "register" && (
          <label><span>What should we call you? <span className="opt">(optional)</span></span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={60} />
          </label>
        )}
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <div className="field">
          <label htmlFor="pw">Password</label>
          <span className="pw">
            <input id="pw" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={mode === "register" ? 8 : 1} required
              aria-describedby={mode === "register" ? "pw-hint" : undefined} />
            <button type="button" className="ghost" onClick={() => setShow((v) => !v)} aria-pressed={show}
              aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
          </span>
          {mode === "register" && <span className="opt" id="pw-hint">At least 8 characters</span>}
        </div>

        {mode === "register" && (
          <>
            <details className="privacy">
              <summary>{privacyNotice.title}</summary>
              <ul>{privacyNotice.points.map((p) => <li key={p}>{p}</li>)}</ul>
            </details>
            <label className="check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /> I am 18 or older</label>
            <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I have read the privacy note</label>
          </>
        )}

        {msg && <p className="note" role="alert">{msg}</p>}
        <button className="primary" disabled={busy}>{busy ? "One moment…" : mode === "register" ? "Create my account" : "Sign in"}</button>
      </form>

      <aside className="help">
        <strong>If it gets heavy</strong>
        Tele-MANAS is free and open all day and night: <a href="tel:14416">call 14416</a>.
      </aside>
    </main>
  );
}
