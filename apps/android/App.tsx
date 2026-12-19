import { useEffect, useMemo, useReducer, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { BalooChettan2_500Medium, BalooChettan2_700Bold } from "@expo-google-fonts/baloo-chettan-2";
import { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold } from "@expo-google-fonts/atkinson-hyperlegible";
import { describeSync, localDay, planApi, type PlanItem, type PlanOptions, type User } from "@swa/api-client";
import { addDays, catalogue, celebration, dueOn, languages, nextDue, pick, summarize, tr, weekdayName, type Activity, type Celebration, type Lang, type Value, isReturning, moodScale } from "@swa/content";
import { color, dayTint, partOfDay, radius, touch, type PartOfDay } from "@swa/design";

import Account from "./Account";
import ActivityScreen from "./ActivityScreen";
import Help from "./Help";
import { setLang, useLang } from "./lang";
import Week from "./Week";
import Month from "./Month";
import { auth, logs, planCache } from "./auth";
import Choose from "./Choose";
import { useDiscreet, usePausedUntil } from "./settings";
import { askPermission, clearReminders, permission, syncReminders, type Permission } from "./reminders";
import Welcome from "./Welcome";

const plans = planApi(auth, planCache);

type Screen = { name: "today" } | { name: "choose" } | { name: "week" } | { name: "month" } | { name: "account" } | { name: "activity"; act: Activity };
const order: PartOfDay[] = ["morning", "day", "evening", "night"];

/** Re-render when the local log copy or its sync status changes. */
function useLogs() {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => logs.subscribe(bump), []);
  return logs;
}

function Counter({ act, rest }: { act: Activity; rest: string | null }) {
  const l = useLogs();
  const lang = useLang();
  const goal = Number(act.config?.goal ?? 1);
  const today = l.entries(localDay(), act.id);
  const n = today.reduce((sum, e) => sum + Number(e.value.n ?? 1), 0);
  const done = n >= goal;
  const unit = act.config?.unit ?? "";
  return (
    <View style={[s.tile, done && s.tileDone]} testID={`tile-${act.id}`}>
      <View style={s.tileText}>
        <Text style={s.name}>{pick(act.title, lang)}</Text>
        <Text style={s.hint} testID={`summary-${act.id}`}>{done ? tr("tile.counterDone", lang) : rest && !n ? tr("today.restDay", lang, { day: rest }) : pick(act.hint, lang)}</Text>
        <View style={[s.dots, { marginTop: 8 }]} accessibilityLabel={`${n} of ${goal}`} testID={`count-${act.id}`}>
          {Array.from({ length: Math.max(goal, n) }, (_, i) => <View key={i} style={[s.dot, i < n && s.dotOn]} />)}
        </View>
      </View>
      {n > 0 && (
        <Pressable style={s.less} accessibilityRole="button" accessibilityLabel={`Take one ${unit} away`}
          testID={`less-${act.id}`} onPress={() => l.remove(today[today.length - 1].id)}>
          <Text style={s.lessText}>−</Text>
        </Pressable>
      )}
      <Pressable style={s.add} accessibilityRole="button" accessibilityLabel={`Add one ${unit}`}
        testID={`add-${act.id}`} onPress={() => l.add(act.id, { n: 1 })}>
        <Text style={s.addText}>+</Text>
      </Pressable>
    </View>
  );
}

/** The daily check-in (EM-1): five faces, one tap; a second tap changes today's answer. On Today for everyone. */
function MoodCard() {
  const l = useLogs();
  const lang = useLang();
  const [thanked, setThanked] = useState(false);
  if (!catalogue.some((a) => a.id === "mood")) return null;
  const today = l.entries(localDay(), "mood");
  const score = today.at(-1)?.value.score;
  function choose(v: number) {
    for (const old of today) l.remove(old.id);
    l.add("mood", { score: v });
    setThanked(true);
  }
  return (
    <View style={[s.tile, { flexDirection: "column", alignItems: "stretch", marginTop: 20 }]} testID="mood-card">
      <Text style={s.name} accessibilityRole="header">{tr("mood.title", lang)}</Text>
      <Text style={s.hint}>{tr("mood.hint", lang)}</Text>
      <View style={{ flexDirection: "row", gap: 6, marginTop: 10 }} accessibilityRole="radiogroup" accessibilityLabel={tr("mood.title", lang)}>
        {moodScale.map((m) => {
          const on = score === m.value;
          return (
            <Pressable key={m.value} onPress={() => choose(m.value as number)} accessibilityRole="radio" accessibilityState={{ checked: on }}
              accessibilityLabel={pick(m.label, lang)} testID={`mood-${m.value}`}
              style={{ flex: 1, minHeight: 64, alignItems: "center", justifyContent: "center", borderRadius: 16, borderWidth: on ? 2 : 1,
                borderColor: on ? color.kayal : color.line, backgroundColor: on ? "#E3EFEC" : color.paper }}>
              <Text style={{ fontSize: 26 }}>{m.face}</Text>
              <Text style={{ fontSize: 12, color: color.ink, textAlign: "center" }} numberOfLines={1}>{pick(m.label, lang)}</Text>
            </Pressable>
          );
        })}
      </View>
      {thanked && <Text style={[s.hint, { marginTop: 8 }]} accessibilityLiveRegion="polite" testID="mood-thanks">{tr("mood.saved", lang)}</Text>}
    </View>
  );
}

function lastSevenDays(l: ReturnType<typeof useLogs>) {
  const all = [];
  for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); all.push(...l.entries(localDay(d))); }
  return all;
}

function Tile({ act, part, rest, onOpen }: { act: Activity; part: PartOfDay; rest: string | null; onOpen: () => void }) {
  const l = useLogs();
  const lang = useLang();
  if (act.type === "counter") return <Counter act={act} rest={rest} />;
  const today = l.entries(localDay(), act.id).at(-1);
  return (
    <View style={[s.tile, part === "evening" && s.tileEvening, !!today && s.tileDone]} testID={`tile-${act.id}`}>
      <View style={s.tileText}>
        <Text style={s.name}>{pick(act.title, lang)}</Text>
        <Text style={[s.hint, !!today && s.hintDone]} testID={`summary-${act.id}`}>{today ? summarize(act, today.value) : rest ? tr("today.restDay", lang, { day: rest }) : pick(act.hint, lang)}</Text>
      </View>
      <Pressable style={s.open} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Open ${pick(act.title, lang)}`} testID={`open-${act.id}`}>
        <Text style={s.openText}>{tr("tile.open", lang)}</Text>
      </Pressable>
    </View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({ BalooChettan2_500Medium, BalooChettan2_700Bold, AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold });
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = still loading
  useEffect(() => {
    // signed out (by the user or a dead session): nothing from this account should ring on the phone
    const off = auth.onChange((u) => { setUser(u); if (!u) clearReminders().catch(() => {}); });
    auth.init().then(async (u) => {
      setUser(u);
      if (u) await auth.api.GET("/me").catch(() => {}); // refreshes, or signs out if the saved session is dead
    });
    return () => { off(); };
  }, []);
  if (!fontsLoaded || user === undefined) return <View style={{ flex: 1, backgroundColor: color.mist }} />;
  if (!user) return <><StatusBar style="light" /><Welcome /></>;
  return <Signed user={user} />;
}

/** Signed-in shell: loads the plan once and switches between Today and Choose. */
function Signed({ user }: { user: User }) {
  const [items, setItems] = useState<PlanItem[] | null | undefined>(undefined); // null = could not load
  const [screen, setScreen] = useState<Screen>({ name: "today" });
  const [cheer, setCheer] = useState<Celebration | null>(null);
  const go = (x: Screen, c: Celebration | null = null) => { setScreen(x); setCheer(c); };
  const [perm, setPerm] = useState<Permission | null>(null);
  const [scheduled, setScheduled] = useState<number | null>(null);
  const discreet = useDiscreet();
  const pausedUntil = usePausedUntil();
  useEffect(() => { plans.load().then(setItems); permission().then(setPerm).catch(() => setPerm("denied")); }, []);
  // logs: load the local copy, then send waiting entries when the app comes back and every 20 s while any wait
  useEffect(() => {
    void logs.init(user.id);
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") void logs.sync(); });
    const timer = setInterval(() => { if (logs.status.pending) void logs.sync(); }, 20_000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [user.id]);
  // keep the phone's alarms in step with the plan (also after a change made on the web)
  useEffect(() => {
    if (items) syncReminders(items).then(setScheduled).catch(() => setScheduled(0));
  }, [items, perm, discreet, pausedUntil]);
  if (items === undefined) return <View style={{ flex: 1, backgroundColor: color.mist }} />;

  async function save(id: string, reminders: string[], opts?: PlanOptions) {
    if (reminders.length && perm !== "granted") setPerm(await askPermission().catch(() => "denied" as const));
    const r = await plans.save(id, reminders, opts);
    if (r) setItems((cur) => {
      const next = [...(cur ?? []).filter((i) => i.activityId !== id), r].sort((a, b) => a.addedAt.localeCompare(b.addedAt));
      void plans.remember(next);
      return next;
    });
    return !!r;
  }
  async function remove(id: string) {
    const ok = await plans.remove(id);
    if (ok) setItems((cur) => {
      const next = (cur ?? []).filter((i) => i.activityId !== id);
      void plans.remember(next);
      return next;
    });
    return ok;
  }
  const remindersOff = perm === "denied" && !!items?.some((i) => i.reminders.length);
  // that day's entry for an activity is replaced, not added to (one reflection a day, one sleep log a night)
  function saveEntry(act: Activity, value: Value, day: string) {
    for (const old of logs.entries(day, act.id)) logs.remove(old.id);
    logs.add(act.id, value, day);
    const t = localDay();
    const due = (items ?? []).filter((i) => dueOn(i, t)).map((i) => i.activityId);
    go({ name: "today" }, celebration(lastSevenDays(logs), { activityId: act.id, day }, due, t));
  }
  const today = () => go({ name: "today" });
  if (screen.name === "choose") return <Choose items={items ?? []} remindersOff={remindersOff} onSave={save} onRemove={remove} onDone={today} />;
  if (screen.name === "account")
    return <Account onBack={today} onDeleted={async () => { await logs.signOut(); await plans.forget(); }} />;
  if (screen.name === "week") return <Week logs={logs} onBack={today} onMonth={() => go({ name: "month" })} />;
  if (screen.name === "month") return <Month logs={logs} onBack={() => go({ name: "week" })} />;
  if (screen.name === "activity")
    return <ActivityScreen act={screen.act} entryFor={(d) => logs.entries(d, screen.act.id).at(-1)?.value}
      today={localDay()} yesterday={addDays(localDay(), -1)} name={user.displayName ?? "me"}
      onSave={(v, d) => saveEntry(screen.act, v, d)} onBack={today} />;
  return <Today user={user} items={items} cheer={cheer} pausedUntil={pausedUntil} scheduled={scheduled} remindersOff={remindersOff} onChoose={() => go({ name: "choose" })}
    onWeek={() => go({ name: "week" })} onAccount={() => go({ name: "account" })} onOpen={(act) => go({ name: "activity", act })} />;
}

function Today({ user, items, cheer, pausedUntil, scheduled, remindersOff, onChoose, onWeek, onAccount, onOpen }: {
  user: User; items: PlanItem[] | null; cheer: Celebration | null; pausedUntil: string | null; scheduled: number | null; remindersOff: boolean;
  onChoose: () => void; onWeek: () => void; onAccount: () => void; onOpen: (a: Activity) => void;
}) {
  const now = partOfDay();
  const lang = useLang();
  const l = useLogs();
  const sync = describeSync(l.status);
  const returning = isReturning(lastSevenDays(l), user.createdAt);

  // The user's plan grouped by the activity's first part of day, starting from now.
  const plan = useMemo(() => {
    const picked = (items ?? []).map((i) => catalogue.find((a) => a.id === i.activityId)).filter((a): a is Activity => !!a);
    const start = order.indexOf(now);
    return [...order.slice(start), ...order.slice(0, start)]
      .map((p) => ({ part: p, items: picked.filter((x) => x.when[0] === p) }))
      .filter((g) => g.items.length);
  }, [now, items]);

  const day = localDay();
  const restDay = (id: string) => {
    const it = items?.find((i) => i.activityId === id);
    return it && !dueOn(it, day) ? weekdayName(nextDue(it, day)) : null;
  };
  const paused = !!pausedUntil && pausedUntil >= day;
  const tint = dayTint[now];
  return (
    <ScrollView style={{ backgroundColor: color.mist }} contentContainerStyle={{ paddingBottom: 48 }}>
      <StatusBar style={now === "night" ? "light" : "dark"} />
      <View style={[s.band, { backgroundColor: tint.bg }]}>
        <Text style={[s.h1, { color: tint.fg }]}>{tr(`greet.${now}`, lang)}</Text>
        <Text style={[s.bandP, { color: tint.fg }]} testID="today-lead">{returning ? tr("today.welcomeBack", lang) : tr("today.lead", lang)}</Text>
      </View>
      <View style={s.body}>
        {cheer && (
          <View style={[s.cheer, cheer.big && s.cheerBig]} accessibilityLiveRegion="polite">
            <Text style={[s.cheerText, cheer.big && { fontSize: 19 }]} testID="celebration">{cheer.big ? "🌟 " : "✨ "}{cheer.text}</Text>
          </View>
        )}
        <MoodCard />
        {plan.map((g) => (
          <View key={g.part} style={s.part}>
            <Text style={s.h2} accessibilityRole="header">{tr(`part.${g.part}`, lang)}</Text>
            <View style={{ gap: 10 }}>{g.items.map((x) => <Tile key={x.id} act={x} part={g.part} rest={restDay(x.id)} onOpen={() => onOpen(x)} />)}</View>
          </View>
        ))}
        {items === null && (
          <Text style={[s.note, { marginTop: 24 }]} accessibilityRole="alert">{tr("today.loadFailed", lang)}</Text>
        )}
        {items?.length === 0 && (
          <View style={s.empty}><Text style={s.hint}>{tr("today.empty", lang)}</Text></View>
        )}
        <Pressable style={items?.length ? [s.open, s.wide] : [s.primary, s.wide]} onPress={onChoose} accessibilityRole="button" testID="open-choose">
          <Text style={items?.length ? s.openText : s.primaryText}>{items?.length ? tr("today.change", lang) : tr("today.choose", lang)}</Text>
        </Pressable>
        {!!items?.length && (
          <Pressable style={[s.open, s.wide, { marginTop: 12 }]} onPress={onWeek} accessibilityRole="button" testID="open-week">
            <Text style={s.openText}>{tr("today.week", lang)}</Text>
          </Pressable>
        )}
        {remindersOff ? (
          <Text style={[s.statusText, { marginTop: 16 }]} testID="reminder-status">
            Reminders are turned off in your phone settings. Your times are saved for when you turn them on.
          </Text>
        ) : paused ? (
          <Text style={[s.statusText, { marginTop: 16 }]} testID="reminder-status">
            {tr("account.pausedUntil", lang, { day: weekdayName(pausedUntil!) })}
          </Text>
        ) : !!scheduled && (
          <Text style={[s.statusText, { marginTop: 16 }]} testID="reminder-status">
            {scheduled === 1 ? "1 gentle reminder" : `${scheduled} gentle reminders`} set on this phone
          </Text>
        )}
        <Help />
        <View style={s.status} testID="server-status" accessibilityLabel={`server ${sync.state}`}>
          <View style={[s.statusDot, sync.state === "up" && { backgroundColor: color.leaf }, sync.state === "down" && { backgroundColor: color.sun }]} />
          <Text style={s.statusText}>
            {sync.text}
          </Text>
        </View>
        <Pressable style={[s.open, s.wide, { marginTop: 16 }]} onPress={onAccount} accessibilityRole="button" testID="open-account">
          <Text style={s.openText}>{tr("account.open", lang)}</Text>
        </Pressable>
        <View style={s.account}>
          <Text style={[s.statusText, { flex: 1 }]}>{tr("account.signedInAs", lang, { name: user.displayName ?? user.email })}</Text>
          <Pressable style={s.open} onPress={async () => { await logs.signOut(); await plans.forget(); await auth.logout(); }} accessibilityRole="button" testID="sign-out">
            <Text style={s.openText}>{tr("account.signOut", lang)}</Text>
          </Pressable>
        </View>
        <Text style={[s.statusText, { marginTop: 24 }]} accessibilityRole="header">{tr("account.language", lang)}</Text>
        <View style={s.langRow} accessibilityRole="radiogroup">
          {languages.map((l) => (
            <Pressable key={l.id} style={[s.langBtn, lang === l.id && s.langOn]} onPress={() => setLang(l.id as Lang)}
              accessibilityRole="radio" accessibilityState={{ checked: lang === l.id }} testID={`lang-${l.id}`}>
              <Text style={[s.openText, lang === l.id && { color: "#fff" }]}>{l.name}</Text>
            </Pressable>
          ))}
        </View>
        {lang === "ml" && <Text style={[s.statusText, { marginTop: 8 }]} testID="lang-note">{tr("account.mlSoon", lang)}</Text>}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  band: { paddingTop: 64, paddingBottom: 32, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  h1: { fontFamily: "BalooChettan2_700Bold", fontSize: 38, lineHeight: 44 },
  bandP: { fontFamily: "AtkinsonHyperlegible_400Regular", fontSize: 17, opacity: 0.85, marginTop: 4 },
  body: { paddingHorizontal: 16 },
  part: { marginTop: 32 },
  h2: { fontFamily: "BalooChettan2_500Medium", fontSize: 20, color: color.kayal, marginBottom: 12 },
  tile: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: touch, paddingVertical: 14, paddingHorizontal: 16,
    backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.tile },
  cheer: { marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: "#FBF3E2", borderWidth: 1, borderColor: color.sun },
  cheerBig: { padding: 18 },
  cheerText: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 16, color: color.ink },
  tileDone: { borderColor: color.leaf, backgroundColor: "#F3F8F3" },
  tileEvening: { borderLeftWidth: 4, borderLeftColor: color.dusk },
  tileText: { flex: 1 },
  name: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 17, color: color.ink },
  hint: { fontFamily: "AtkinsonHyperlegible_400Regular", fontSize: 15, color: color.muted, marginTop: 2 },
  p: { fontFamily: "AtkinsonHyperlegible_400Regular", fontSize: 17, color: color.ink, lineHeight: 26 },
  dots: { flexDirection: "row", gap: 3 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.line },
  dotOn: { backgroundColor: color.leaf },
  add: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.kayal, alignItems: "center", justifyContent: "center" },
  less: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: color.line, backgroundColor: color.paper, alignItems: "center", justifyContent: "center" },
  lessText: { color: color.kayal, fontSize: 24, lineHeight: 28 },
  addText: { color: "#fff", fontSize: 24, lineHeight: 28 },
  open: { borderWidth: 1, borderColor: color.kayal, borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 18 },
  openText: { fontFamily: "AtkinsonHyperlegible_700Bold", color: color.kayal, fontSize: 16 },
  help: { marginTop: 36, padding: 20, borderRadius: radius.tile, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  helpTitle: { fontFamily: "BalooChettan2_500Medium", fontSize: 19, color: color.kayal, marginBottom: 2 },
  link: { fontFamily: "AtkinsonHyperlegible_700Bold", color: color.kayal, textDecorationLine: "underline" },
  status: { marginTop: 24, flexDirection: "row", alignItems: "center", gap: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.muted },
  account: { marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  note: { padding: 12, borderRadius: 14, backgroundColor: "#FBF3E2", borderWidth: 1, borderColor: color.sun, fontFamily: "AtkinsonHyperlegible_400Regular", fontSize: 16, color: color.ink },
  empty: { marginTop: 32, padding: 18, borderRadius: radius.tile, borderWidth: 1, borderStyle: "dashed", borderColor: color.line },
  wide: { marginTop: 24, minHeight: touch, alignItems: "center", justifyContent: "center" },
  primary: { borderRadius: radius.pill, backgroundColor: color.kayal },
  primaryText: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 18, color: "#fff" },
  hintDone: { color: color.leafText, fontFamily: "AtkinsonHyperlegible_700Bold" },
  langRow: { flexDirection: "row", gap: 10, marginTop: 8 },
  langBtn: { minHeight: 48, paddingHorizontal: 18, borderRadius: radius.pill, borderWidth: 1, borderColor: color.kayal, justifyContent: "center" },
  langOn: { backgroundColor: color.kayal },
  statusText: { fontFamily: "AtkinsonHyperlegible_400Regular", fontSize: 14, color: color.muted },
});
