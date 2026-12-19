import { useEffect, useMemo, useReducer, useState } from "react";
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { BalooChettan2_500Medium, BalooChettan2_700Bold } from "@expo-google-fonts/baloo-chettan-2";
import { AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold } from "@expo-google-fonts/atkinson-hyperlegible";
import { describeSync, localDay, planApi, type PlanItem, type User } from "@swa/api-client";
import { catalogue, type Activity } from "@swa/content";
import { color, dayTint, partOfDay, radius, touch, type PartOfDay } from "@swa/design";

import { auth, logs, planCache } from "./auth";
import Choose from "./Choose";
import { askPermission, clearReminders, permission, syncReminders, type Permission } from "./reminders";
import Welcome from "./Welcome";

const plans = planApi(auth, planCache);

const greeting: Record<PartOfDay, string> = { morning: "Good morning", day: "Good afternoon", evening: "Good evening", night: "Still awake?" };
const partName: Record<PartOfDay, string> = { morning: "This morning", day: "Through the day", evening: "This evening", night: "Before sleep" };
const order: PartOfDay[] = ["morning", "day", "evening", "night"];

/** Re-render when the local log copy or its sync status changes. */
function useLogs() {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => logs.subscribe(bump), []);
  return logs;
}

function Counter({ act }: { act: Activity }) {
  const l = useLogs();
  const goal = Number(act.config?.goal ?? 1);
  const today = l.entries(localDay(), act.id);
  const n = today.reduce((sum, e) => sum + Number(e.value.n ?? 1), 0);
  const done = n >= goal;
  const unit = act.config?.unit ?? "";
  return (
    <View style={[s.tile, done && s.tileDone]} testID={`tile-${act.id}`}>
      <View style={s.tileText}>
        <Text style={s.name}>{act.title.en}</Text>
        <Text style={s.hint}>{done ? "Done for today. Well looked after." : act.hint.en}</Text>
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

function Tile({ act, part }: { act: Activity; part: PartOfDay }) {
  if (act.type === "counter") return <Counter act={act} />;
  return (
    <View style={[s.tile, part === "evening" && s.tileEvening]}>
      <View style={s.tileText}>
        <Text style={s.name}>{act.title.en}</Text>
        <Text style={s.hint}>{act.hint.en}</Text>
      </View>
      <Pressable style={s.open} accessibilityRole="button"><Text style={s.openText}>Open</Text></Pressable>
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
  const [choosing, setChoosing] = useState(false);
  const [perm, setPerm] = useState<Permission | null>(null);
  const [scheduled, setScheduled] = useState<number | null>(null);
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
  }, [items, perm]);
  if (items === undefined) return <View style={{ flex: 1, backgroundColor: color.mist }} />;

  async function save(id: string, reminders: string[]) {
    if (reminders.length && perm !== "granted") setPerm(await askPermission().catch(() => "denied" as const));
    const r = await plans.save(id, reminders);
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
  if (choosing) return <Choose items={items ?? []} remindersOff={remindersOff} onSave={save} onRemove={remove} onDone={() => setChoosing(false)} />;
  return <Today user={user} items={items} scheduled={scheduled} remindersOff={remindersOff} onChoose={() => setChoosing(true)} />;
}

function Today({ user, items, scheduled, remindersOff, onChoose }: {
  user: User; items: PlanItem[] | null; scheduled: number | null; remindersOff: boolean; onChoose: () => void;
}) {
  const now = partOfDay();
  const sync = describeSync(useLogs().status);

  // The user's plan grouped by the activity's first part of day, starting from now.
  const plan = useMemo(() => {
    const picked = (items ?? []).map((i) => catalogue.find((a) => a.id === i.activityId)).filter((a): a is Activity => !!a);
    const start = order.indexOf(now);
    return [...order.slice(start), ...order.slice(0, start)]
      .map((p) => ({ part: p, items: picked.filter((x) => x.when[0] === p) }))
      .filter((g) => g.items.length);
  }, [now, items]);

  const tint = dayTint[now];
  return (
    <ScrollView style={{ backgroundColor: color.mist }} contentContainerStyle={{ paddingBottom: 48 }}>
      <StatusBar style={now === "night" ? "light" : "dark"} />
      <View style={[s.band, { backgroundColor: tint.bg }]}>
        <Text style={[s.h1, { color: tint.fg }]}>{greeting[now]}</Text>
        <Text style={[s.bandP, { color: tint.fg }]}>Pick one small thing. That is enough for now.</Text>
      </View>
      <View style={s.body}>
        {plan.map((g) => (
          <View key={g.part} style={s.part}>
            <Text style={s.h2} accessibilityRole="header">{partName[g.part]}</Text>
            <View style={{ gap: 10 }}>{g.items.map((x) => <Tile key={x.id} act={x} part={g.part} />)}</View>
          </View>
        ))}
        {items === null && (
          <Text style={[s.note, { marginTop: 24 }]} accessibilityRole="alert">Your activities could not be loaded just now. They are safe; try again in a moment.</Text>
        )}
        {items?.length === 0 && (
          <View style={s.empty}><Text style={s.hint}>Nothing chosen yet. When you are ready, pick one or two small things.</Text></View>
        )}
        <Pressable style={items?.length ? [s.open, s.wide] : [s.primary, s.wide]} onPress={onChoose} accessibilityRole="button" testID="open-choose">
          <Text style={items?.length ? s.openText : s.primaryText}>{items?.length ? "Change my activities" : "Choose activities"}</Text>
        </Pressable>
        {remindersOff ? (
          <Text style={[s.statusText, { marginTop: 16 }]} testID="reminder-status">
            Reminders are turned off in your phone settings. Your times are saved for when you turn them on.
          </Text>
        ) : !!scheduled && (
          <Text style={[s.statusText, { marginTop: 16 }]} testID="reminder-status">
            {scheduled === 1 ? "1 gentle reminder" : `${scheduled} gentle reminders`} set on this phone
          </Text>
        )}
        <View style={s.help}>
          <Text style={s.helpTitle}>If it gets heavy</Text>
          <Text style={s.p}>
            Tele-MANAS is free and open all day and night:{" "}
            <Text style={s.link} onPress={() => Linking.openURL("tel:14416")}>call 14416</Text>.
          </Text>
        </View>
        <View style={s.status} testID="server-status" accessibilityLabel={`server ${sync.state}`}>
          <View style={[s.statusDot, sync.state === "up" && { backgroundColor: color.leaf }, sync.state === "down" && { backgroundColor: color.sun }]} />
          <Text style={s.statusText}>
            {sync.text}
          </Text>
        </View>
        <View style={s.account}>
          <Text style={[s.statusText, { flex: 1 }]}>Signed in as {user.displayName ?? user.email}</Text>
          <Pressable style={s.open} onPress={async () => { await logs.signOut(); await plans.forget(); await auth.logout(); }} accessibilityRole="button" testID="sign-out">
            <Text style={s.openText}>Sign out</Text>
          </Pressable>
        </View>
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
  statusText: { fontFamily: "AtkinsonHyperlegible_400Regular", fontSize: 14, color: color.muted },
});
