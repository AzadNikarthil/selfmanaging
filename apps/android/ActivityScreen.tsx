import { useEffect, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { formFor, pick, tr, validateValue, type Activity, type Field, type Value } from "@swa/content";
import { color, radius, touch } from "@swa/design";
import Help from "./Help";
import { useLang } from "./lang";

type Props = {
  act: Activity; entryFor: (day: string) => Value | undefined; today: string; yesterday: string; name: string;
  onSave: (v: Value, day: string) => void; onBack: () => void;
};
const copy = (v?: Value): Value => JSON.parse(JSON.stringify(v ?? {}));

/** One activity's own screen: its form, prefilled with that day's entry. Can be filled in for yesterday. Back returns to Today. */
export default function ActivityScreen({ act, entryFor, today, yesterday, name, onSave, onBack }: Props) {
  const lang = useLang();
  const form = formFor(act)!;
  const [day, setDay] = useState(today);
  const current = entryFor(day);
  const [v, setV] = useState<Value>(() => copy(current));
  const [msg, setMsg] = useState<string | null>(null);
  const pickDay = (d: string) => { setDay(d); setV(copy(entryFor(d))); setMsg(null); };
  const set = (k: string, x: unknown) => setV((cur) => ({ ...cur, [k]: x }));
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);

  function save() {
    const clean: Value = {};
    for (const f of form.fields) {
      let x = v[f.key];
      if (typeof x === "string") x = x.trim();
      if (Array.isArray(x)) x = x.map((i) => (typeof i === "string" ? i.trim() : i)).filter((i) => i !== "");
      if (f.kind === "number" && typeof x === "string" && x !== "") x = Number(x);
      // "2230" or "930" typed without a colon → "22:30" / "09:30"
      if (f.kind === "time" && typeof x === "string" && /^\d{3,4}$/.test(x)) x = `${x.slice(0, -2).padStart(2, "0")}:${x.slice(-2)}`;
      if (x === "" || x === undefined || x === null || (Array.isArray(x) && x.length === 0 && f.kind !== "checks")) continue;
      clean[f.key] = x;
    }
    if (form.fields[0].kind === "checks" && !clean.done) clean.done = [];
    const why = validateValue(act, clean);
    if (why) { setMsg(why); return; }
    onSave(clean, day);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.mist }} behavior="height">
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled" testID="activity-screen">
        <View style={a.band}>
          <Text style={a.h1} accessibilityRole="header">{pick(act.title, lang)}</Text>
          <Text style={a.bandP}>{pick(act.hint, lang)}</Text>
        </View>
        <View style={{ paddingHorizontal: 16, gap: 16, marginTop: 20 }}>
          {act.id === "no_harm" && <Text style={a.promise}>I, {name}, give myself assurance that I will not harm myself, as …</Text>}
          {form.intro && <Text style={a.lead}>{pick(form.intro, lang)}</Text>}
          <View>
            <Text style={a.label}>{tr("activity.when", lang)}</Text>
            <View style={a.chips} accessibilityRole="radiogroup" accessibilityLabel={tr("activity.when", lang)}>
              {([[today, "activity.today", "day-today"], [yesterday, "activity.yesterday", "day-yesterday"]] as const).map(([d, k, id]) => (
                <Pressable key={id} style={[a.chip, day === d && a.chipOn]} onPress={() => pickDay(d)} accessibilityRole="radio"
                  accessibilityState={{ checked: day === d }} accessibilityLabel={tr(k, lang)} testID={id}>
                  <Text style={[a.chipText, day === d && { color: "#fff" }]}>{tr(k, lang)}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          {current && <Text style={a.lead}>{tr("activity.again", lang)}</Text>}
          {form.fields.map((f) => <FieldInput key={`${day}-${f.key}`} f={f} value={v[f.key]} onChange={(x) => set(f.key, x)} />)}
          {msg && <Text style={a.note} accessibilityRole="alert" testID="activity-message">{msg}</Text>}
          <Pressable style={a.primary} onPress={save} accessibilityRole="button" testID="save-activity">
            <Text style={a.primaryText}>{tr("common.save", lang)}</Text>
          </Pressable>
          <Pressable style={a.ghost} onPress={onBack} accessibilityRole="button" testID="activity-back">
            <Text style={a.ghostText}>{tr("common.back", lang)}</Text>
          </Pressable>
          <Help />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function FieldInput({ f, value, onChange }: { f: Field; value: unknown; onChange: (x: unknown) => void }) {
  const label = f.label.en;
  const opt = "optional" in f && f.optional ? " (optional)" : "";
  switch (f.kind) {
    case "checks": {
      const done = (value as string[] | undefined) ?? [];
      return (
        <View style={a.box}>
          <Text style={a.label}>{label}</Text>
          {f.options.map((o, i) => {
            const on = done.includes(o);
            return (
              <Pressable key={o} style={a.check} onPress={() => onChange(on ? done.filter((x) => x !== o) : [...done, o])}
                accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={o} testID={`check-${i}`}>
                <View style={[a.tick, on && a.tickOn]}>{on && <Text style={a.tickMark}>✓</Text>}</View>
                <Text style={a.p}>{o}</Text>
              </Pressable>
            );
          })}
        </View>
      );
    }
    case "list": {
      const items = (value as string[] | undefined) ?? [""];
      return (
        <View style={a.box}>
          <Text style={a.label}>{label}</Text>
          {items.map((it, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <TextInput style={[a.input, { flex: 1 }]} value={it} maxLength={f.itemMax} accessibilityLabel={`Item ${i + 1}`} testID={`item-${i}`}
                onChangeText={(t) => onChange(items.map((x, j) => (j === i ? t : x)))} />
              {items.length > 1 && (
                <Pressable style={a.small} onPress={() => onChange(items.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Take item ${i + 1} off`}>
                  <Text style={a.ghostText}>−</Text>
                </Pressable>
              )}
            </View>
          ))}
          {items.length < f.max && (
            <Pressable style={[a.ghost, { marginTop: 8 }]} onPress={() => onChange([...items, ""])} accessibilityRole="button" testID="add-item">
              <Text style={a.ghostText}>Add another</Text>
            </Pressable>
          )}
        </View>
      );
    }
    case "text":
      return (
        <View>
          <Text style={a.label}>{label}{opt}</Text>
          <TextInput style={[a.input, f.multiline && { minHeight: 112, textAlignVertical: "top", paddingTop: 12 }]} multiline={f.multiline}
            maxLength={f.max} value={(value as string) ?? ""} onChangeText={onChange} accessibilityLabel={label} testID={`field-${f.key}`} />
        </View>
      );
    case "time":
      return (
        <View>
          <Text style={a.label}>{label}{opt}</Text>
          <TextInput style={a.input} value={(value as string) ?? ""} placeholder="22:30" keyboardType="numbers-and-punctuation" maxLength={5}
            onChangeText={onChange}
            accessibilityLabel={label} testID={`field-${f.key}`} />
        </View>
      );
    case "choice":
      return (
        <View>
          <Text style={a.label}>{label}{f.optional ? " (optional)" : ""}</Text>
          <View style={a.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
            {f.options.map((o) => {
              const on = value === o.value;
              return (
                <Pressable key={String(o.value)} style={[a.chip, on && a.chipOn]} onPress={() => onChange(on ? undefined : o.value)}
                  accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={o.label.en} testID={`choice-${f.key}-${o.value}`}>
                  <Text style={[a.chipText, on && { color: "#fff" }]}>{o.face ? `${o.face} ` : ""}{o.label.en}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      );
    case "number":
      return (
        <View>
          <Text style={a.label}>{label} ({f.unit.en})</Text>
          <TextInput style={a.input} value={value === undefined ? "" : String(value)} keyboardType="number-pad" maxLength={3}
            onChangeText={(t) => onChange(t === "" ? undefined : t)} accessibilityLabel={label} testID={`field-${f.key}`} />
        </View>
      );
  }
}

const body = "AtkinsonHyperlegible_400Regular";
const bold = "AtkinsonHyperlegible_700Bold";
const a = StyleSheet.create({
  band: { paddingTop: 64, paddingBottom: 32, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: color.kayal },
  h1: { fontFamily: "BalooChettan2_700Bold", fontSize: 34, lineHeight: 40, color: "#fff" },
  bandP: { fontFamily: body, fontSize: 17, color: "#fff", opacity: 0.9, marginTop: 4 },
  promise: { fontFamily: "BalooChettan2_500Medium", fontSize: 19, lineHeight: 26, color: color.kayal },
  lead: { fontFamily: body, fontSize: 16, color: color.muted },
  label: { fontFamily: bold, fontSize: 16, color: color.ink, marginBottom: 6 },
  p: { fontFamily: body, fontSize: 17, color: color.ink, flex: 1 },
  box: { padding: 16, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.tile },
  check: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: touch },
  tick: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: color.kayal, alignItems: "center", justifyContent: "center" },
  tickOn: { backgroundColor: color.kayal },
  tickMark: { color: "#fff", fontSize: 18, lineHeight: 20 },
  input: { minHeight: touch, paddingHorizontal: 14, borderWidth: 1, borderColor: color.line, borderRadius: 14, backgroundColor: color.paper, fontFamily: body, fontSize: 17, color: color.ink },
  note: { padding: 12, borderRadius: 14, backgroundColor: "#FBF3E2", borderWidth: 1, borderColor: color.sun, fontFamily: body, fontSize: 16, color: color.ink },
  primary: { minHeight: touch, borderRadius: radius.pill, backgroundColor: color.kayal, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: bold, fontSize: 18, color: "#fff" },
  ghost: { minHeight: 48, borderRadius: radius.pill, borderWidth: 1, borderColor: color.kayal, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  ghostText: { fontFamily: bold, fontSize: 17, color: color.kayal },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 48, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1, borderColor: color.line, backgroundColor: color.paper, justifyContent: "center" },
  chipOn: { backgroundColor: color.kayal, borderColor: color.kayal },
  chipText: { fontFamily: body, fontSize: 16, color: color.ink },
  small: { width: touch, minHeight: touch, borderRadius: 14, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
});
