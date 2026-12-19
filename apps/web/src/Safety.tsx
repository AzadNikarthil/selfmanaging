import { useEffect, useRef, useState } from "react";
import { grounding, helplines, safetyNet } from "@swa/content";

/** Safety net (#17), over whatever screen is open. Bundled text: shows with no connection. */
export default function Safety({ onClose }: { onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<number | null>(null); // grounding: null = not started, 0..4 steps, 5 = done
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
        <section className="part grounding" aria-labelledby="grounding-title">
          {step === null ? (
            <button className="ghost wide" onClick={() => setStep(0)}>{grounding.open}</button>
          ) : (
            <div className="tile" aria-live="polite">
              <div>
                <h2 id="grounding-title" className="name">{grounding.title}</h2>
                {step === 0 && <p className="hint">{grounding.intro}</p>}
                {step < grounding.steps.length ? (
                  <>
                    <p className="steps-count" aria-hidden="true">{grounding.steps[step].n}</p>
                    <p data-testid="grounding-step">{grounding.steps[step].text}</p>
                    <button className="primary" onClick={() => setStep(step + 1)}>{grounding.next}</button>
                  </>
                ) : (
                  <>
                    <p data-testid="grounding-step">{grounding.done}</p>
                    <button className="ghost" onClick={() => setStep(0)}>{grounding.again}</button>
                  </>
                )}
              </div>
            </div>
          )}
        </section>
        <p className="emergency">{safetyNet.emergency.replace("112", "")}<a href="tel:112">112</a>.</p>
        <p className="empty"><span>{safetyNet.comingSoon}</span></p>
        <button className="primary wide" onClick={onClose}>Back</button>
      </main>
    </div>
  );
}
