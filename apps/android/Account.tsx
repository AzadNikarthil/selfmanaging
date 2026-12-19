import { useEffect, useState } from "react";
import { BackHandler, Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { isoDay, pauseChoices, pauseUntil, tr, weekdayName } from "@swa/content";
import { color, radius, touch } from "@swa/design";
import Help from "./Help";
import { auth } from "./auth";
import { useLang } from "./lang";
import { setDiscreet, setPausedUntil, useDiscreet, usePausedUntil } from "./settings";

/** Your account: private reminders, a copy of everything (shared as a file's text), or delete it all. */
export default function Account({ onBack, onDeleted }: { onBack: () => void; onDeleted: () => Promise<void> }) {
  const lang = useLang();
  const discreet = useDiscreet();
  const pausedUntil = usePausedUntil();
  const paused = !!pausedUntil && pausedUntil >= isoDay(new Date());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);

  async function exportData() {
    setMsg(null);
    const r = await auth.exportData();
    if (!r.ok) return setMsg({ ok: false, text: r.message });
    setMsg({ ok: true, text: tr("account.exported", lang) });
    // the phone's share sheet: save to Files/Drive, or send to yourself
    await Share.share({ title: `self-managing-${r.data.exportedAt.slice(0, 10)}.json`, message: JSON.stringify(r.data, null, 2) }).catch(() => {});
  }

  async function remove() {
    setMsg(null);
    if (!password) return setMsg({ ok: false, text: tr("account.deletePassword", lang) });
    setBusy(true);
    const r = await auth.deleteAccount(password);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.message });
    await onDeleted();
  }

  return (
    <ScrollView style={{ backgroundColor: color.mist }} contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled" testID="account">
      <View style={a.band}>
        <Text style={a.h1} accessibilityRole="header">{tr("account.title", lang)}</Text>
        <Text style={a.bandP}>{tr("account.lead", lang)}</Text>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <View style={a.row}>
          <View style={{ flex: 1 }}>
            <Text style={a.label}>{tr("account.discreet", lang)}</Text>
            <Text style={a.opt}>{tr("account.discreetNote", lang)}</Text>
          </View>
          <Switch value={discreet} onValueChange={setDiscreet} accessibilityLabel={tr("account.discreet", lang)} testID="discreet"
            trackColor={{ true: color.kayal, false: color.line }} thumbColor="#fff" />
        </View>

        <View style={[a.row, { flexDirection: "column", alignItems: "stretch" }]} testID="pause">
          <Text style={a.label} accessibilityRole="header">{tr("account.pause", lang)}</Text>
          <Text style={a.opt}>{tr("account.pauseHint", lang)}</Text>
          <View style={a.chips} accessibilityRole="radiogroup" accessibilityLabel={tr("account.pause", lang)}>
            {pauseChoices.map((n) => {
              const on = n === 0 ? !paused : paused && pauseUntil(n) === pausedUntil;
              const label = n === 0 ? tr("account.pauseOff", lang) : n === 1 ? tr("account.pauseDay", lang) : n === 7 ? tr("account.pauseWeek", lang) : tr("account.pauseDays", lang, { n });
              return (
                <Pressable key={n} style={[a.chip, on && a.chipOn]} onPress={() => setPausedUntil(pauseUntil(n))}
                  accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} testID={`pause-${n}`}>
                  <Text style={[a.chipText, on && { color: "#fff" }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          {paused && <Text style={[a.opt, { marginTop: 8 }]} accessibilityLiveRegion="polite" testID="pause-status">{tr("account.pausedUntil", lang, { day: weekdayName(pausedUntil!) })}</Text>}
        </View>

        <Text style={[a.opt, { marginTop: 24 }]}>{tr("account.exportNote", lang)}</Text>
        <Pressable style={a.ghost} onPress={exportData} accessibilityRole="button" testID="export">
          <Text style={a.ghostText}>{tr("account.export", lang)}</Text>
        </Pressable>

        <View style={a.danger}>
          <Text style={a.opt} testID="delete-note">{tr("account.deleteNote", lang)}</Text>
          {!asking ? (
            <Pressable style={a.ghost} onPress={() => setAsking(true)} accessibilityRole="button" testID="delete-start">
              <Text style={a.ghostText}>{tr("account.delete", lang)}</Text>
            </Pressable>
          ) : (
            <>
              <Text style={[a.label, { marginTop: 12 }]}>{tr("account.deletePassword", lang)}</Text>
              <TextInput style={a.input} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoFocus
                accessibilityLabel={tr("account.deletePassword", lang)} testID="delete-password" />
              <Pressable style={[a.primary, busy && { opacity: 0.6 }]} disabled={busy} onPress={remove} accessibilityRole="button" testID="delete-confirm">
                <Text style={a.primaryText}>{busy ? "One moment…" : tr("account.deleteConfirm", lang)}</Text>
              </Pressable>
            </>
          )}
        </View>

        {msg && <Text style={[a.note, msg.ok && a.done]} accessibilityLiveRegion="polite" testID="account-message">{msg.text}</Text>}
        <Pressable style={a.primary} onPress={onBack} accessibilityRole="button" testID="account-back">
          <Text style={a.primaryText}>{tr("account.back", lang)}</Text>
        </Pressable>
        <Help />
      </View>
    </ScrollView>
  );
}

const body = "AtkinsonHyperlegible_400Regular", bold = "AtkinsonHyperlegible_700Bold";
const a = StyleSheet.create({
  band: { paddingTop: 64, paddingBottom: 32, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: color.kayal },
  h1: { fontFamily: "BalooChettan2_700Bold", fontSize: 34, lineHeight: 40, color: "#fff" },
  bandP: { fontFamily: body, fontSize: 17, color: "#fff", opacity: 0.9, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 24, padding: 16, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.tile, minHeight: touch },
  label: { fontFamily: bold, fontSize: 17, color: color.ink },
  opt: { fontFamily: body, fontSize: 15, color: color.muted, lineHeight: 22 },
  input: { minHeight: touch, marginTop: 6, paddingHorizontal: 14, borderWidth: 1, borderColor: color.line, borderRadius: 14, backgroundColor: color.paper, fontFamily: body, fontSize: 17, color: color.ink },
  ghost: { marginTop: 10, minHeight: touch, borderWidth: 1, borderColor: color.line, borderRadius: radius.pill, backgroundColor: color.paper, alignItems: "center", justifyContent: "center" },
  ghostText: { fontFamily: bold, color: color.kayal, fontSize: 17 },
  danger: { marginTop: 32, paddingTop: 16, borderTopWidth: 1, borderTopColor: color.line },
  note: { marginTop: 16, padding: 12, borderRadius: 14, backgroundColor: "#FBF3E2", borderWidth: 1, borderColor: color.sun, fontFamily: body, fontSize: 16, color: color.ink },
  done: { backgroundColor: "#E8F3EC", borderColor: color.leaf },
  primary: { marginTop: 20, minHeight: touch, borderRadius: radius.pill, backgroundColor: color.kayal, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: bold, fontSize: 18, color: "#fff" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: { minHeight: 48, minWidth: 64, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: color.line, backgroundColor: color.paper, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: color.kayal, borderColor: color.kayal },
  chipText: { fontFamily: bold, fontSize: 15, color: color.kayal },
});
