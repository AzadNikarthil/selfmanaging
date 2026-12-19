/** The helpline, on every screen ("helpline always reachable"). A large tap target: it may be needed in a hard moment. */
export default function Help() {
  return (
    <aside className="help" aria-label="Help">
      <strong>If it gets heavy</strong>
      <span>Tele-MANAS is free and open all day and night.</span>
      <a className="call" href="tel:14416">call 14416</a>
    </aside>
  );
}
