import { useState, type FormEvent } from "react";
import { privacyNotice, privacyVersion, tr } from "@swa/content";
import Help from "./Help";
import { auth } from "./auth";

type Mode = "register" | "login" | "reset";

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
  const [done, setDone] = useState<string | null>(null); // calm confirmation, e.g. after a password reset

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setDone(null);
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

  if (mode === "reset")
    return <Reset email={email} onDone={(e, m) => { setEmail(e); setPassword(""); setMode("login"); setDone(m); }} onBack={() => setMode("login")} />;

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
            <label className="check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)}
              aria-describedby="under18" /> I am 18 or older</label>
            <p className="opt" id="under18">{tr("auth.under18")}</p>
            <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I have read the privacy note</label>
          </>
        )}

        {done && <p className="note done" role="status">{done}</p>}
        {msg && <p className="note" role="alert">{msg}</p>}
        <button className="primary" disabled={busy}>{busy ? "One moment…" : mode === "register" ? "Create my account" : "Sign in"}</button>
        {mode === "login" && <button type="button" className="ghost" onClick={() => { setMsg(null); setMode("reset"); }}>{tr("auth.forgot")}</button>}
      </form>
      <Help />
    </main>
  );
}

/** Forgot password: email → 6-digit code → new password → back to sign in. */
function Reset({ email: start, onDone, onBack }: { email: string; onDone: (email: string, msg: string) => void; onBack: () => void }) {
  const [email, setEmail] = useState(start);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    const r = await auth.forgotPassword(email.trim());
    setBusy(false);
    if (r.ok) setSent(true);
    else setMsg(r.error === "bad_request" ? "Please check the email address." : r.message);
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!/^\d{6}$/.test(code.trim())) return setMsg("The code is the 6 numbers in the email.");
    if (password.length < 8) return setMsg("Please use a password of at least 8 characters.");
    setBusy(true);
    const r = await auth.resetPassword(email.trim(), code.trim(), password);
    setBusy(false);
    if (r.ok) onDone(email.trim(), tr("reset.done"));
    else setMsg(r.message);
  }

  return (
    <main className="app">
      <header className="band welcome">
        <h1>{tr("reset.title")}</h1>
        <p>{sent ? tr("reset.sent") : tr("reset.lead")}</p>
      </header>
      <form className="form" onSubmit={sent ? save : send} noValidate>
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" readOnly={sent} required />
        </label>
        {sent && (
          <>
            <label>{tr("reset.code")}
              <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required />
            </label>
            <label>{tr("reset.password")}
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
            </label>
          </>
        )}
        {msg && <p className="note" role="alert">{msg}</p>}
        <button className="primary" disabled={busy}>{busy ? "One moment…" : sent ? tr("reset.save") : tr("reset.send")}</button>
        <button type="button" className="ghost" onClick={onBack}>{tr("reset.back")}</button>
      </form>
      <Help />
    </main>
  );
}
