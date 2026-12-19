import { useEffect, useRef } from "react";
import { helplines, safetyNet } from "@swa/content";

/** Safety net (#17), over whatever screen is open. Bundled text: shows with no connection. */
export default function Safety({ onClose }: { onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="safety-title">
      <main className="app">
        <header className="band welcome">
          <h1 id="safety-title" tabIndex={-1} ref={heading}>{safetyNet.title}</h1>
          <p>{safetyNet.intro}</p>
        </header>
        <section className="part" aria-label="Helplines">
          {helplines.map((h) => (
            <div className="tile helpline" key={h.number}>
              <div>
                <div className="name">{h.name}</div>
                <div className="hint">{h.about}</div>
              </div>
              <a className="call" href={h.tel}>call {h.number}</a>
            </div>
          ))}
        </section>
        <p className="emergency">{safetyNet.emergency.replace("112", "")}<a href="tel:112">112</a>.</p>
        <p className="empty"><span>{safetyNet.comingSoon}</span></p>
        <button className="primary wide" onClick={onClose}>Back</button>
      </main>
    </div>
  );
}
