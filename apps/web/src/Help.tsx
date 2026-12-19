import { useState } from "react";
import { tr } from "@swa/content";
import { useLang } from "./lang";
import Safety from "./Safety";

/** The helpline, on every screen ("helpline always reachable"). A large tap target: it may be needed in a hard moment. */
export default function Help() {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  return (
    <aside className="help" aria-label="Help">
      <strong>{tr("help.title", lang)}</strong>
      <span>{tr("help.body", lang)}</span>
      <span className="help-actions">
        <a className="call" href="tel:14416">{tr("help.call", lang)}</a>
        <button className="ghost" onClick={() => setOpen(true)}>{tr("help.more", lang)}</button>
      </span>
      {open && <Safety onClose={() => setOpen(false)} />}
    </aside>
  );
}
