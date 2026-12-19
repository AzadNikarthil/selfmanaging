import { useEffect } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { localDay, type LogSync } from "@swa/api-client";
import { activities, hoursText, moodScale, pick, tr, weekSummary } from "@swa/content";
import { color, radius, touch } from "@swa/design";
import Help from "./Help";
import { useLang } from "./lang";

function lastWeek(logs: LogSync) {
  const all = [];
  for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); all.push(...logs.entries(localDay(d))); }
  return all;
}
const thisWeek = (logs: LogSync) => weekSummary(lastWeek(logs), new Date(), (id) => activities.some((x) => x.id === id));

/** "Your week": from the entries on this phone (the last 93 days are kept), so it works offline. */
export default function Week({ logs, onBack, onMonth }: { logs: LogSync; onBack: () => void; onMonth: () => void }) {
  const lang = useLang();
  const w = thisWeek(logs);
  const max = Math.max(1, ...w.days.map((d) => d.activities));
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);
  return (
    <ScrollView style={{ backgroundColor: color.mist }} contentContainerStyle={{ paddingBottom: 48 }} testID="week">
      <StatusBar style="light" />
      <View style={k.band}>
        <Text style={k.h1} accessibilityRole="header">{tr("week.title", lang)}</Text>
        <Text style={k.bandP}>{tr("week.lead", lang)}</Text>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Text style={k.message} testID="week-message">{w.message}</Text>
        <View style={k.bars}>
          {w.days.map((d) => (
            <View key={d.day} style={k.col} accessible accessibilityLabel={`${d.label}: ${d.activities} ${d.activities === 1 ? "activity" : "activities"}`}>
              <View style={k.track}><View style={[k.bar, { height: `${(d.activities / max) * 100}%` }, d.activities === 0 && k.barEmpty]} /></View>
              <Text style={k.small}>{d.label}</Text>
            </View>
          ))}
        </View>
        <Text style={k.h2} accessibilityRole="header">{tr("week.mood", lang)}</Text>
        <Text style={k.p} testID="week-mood">{w.moodDays === 0 ? tr("week.moodNone", lang) : w.moodDays === 1 ? tr("week.moodDay", lang) : tr("week.moodDays", lang, { n: w.moodDays })}</Text>
        {w.moodDays > 0 && (
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
            {w.days.map((d) => {
              const m = moodScale.find((x) => x.value === d.mood);
              return (
                <View key={d.day} style={{ alignItems: "center", minWidth: 36 }} accessible accessibilityLabel={`${d.label}: ${m ? pick(m.label, lang) : "no check-in"}`} testID={`week-mood-${d.label}`}>
                  <Text style={{ fontSize: 24 }}>{m?.face ?? "·"}</Text>
                  <Text style={[k.p, { fontSize: 13 }]}>{d.label}</Text>
                </View>
              );
            })}
          </View>
        )}
        <Text style={k.h2} accessibilityRole="header">{tr("week.sleep", lang)}</Text>
        <Text style={k.p} testID="week-sleep">{w.sleepAvgMin === null ? tr("week.sleepNone", lang) : tr(w.sleepNights === 1 ? "week.sleepOne" : "week.sleepAvg", lang, { hours: hoursText(w.sleepAvgMin), nights: w.sleepNights })}</Text>
        {w.waterAvg !== null && <>
          <Text style={k.h2} accessibilityRole="header">{tr("week.water", lang)}</Text>
          <Text style={k.p} testID="week-water">{tr("week.waterAvg", lang, { n: w.waterAvg })}</Text>
        </>}
        {w.most.length > 0 && <>
          <Text style={k.h2} accessibilityRole="header">{tr("week.most", lang)}</Text>
          {w.most.map((m) => (
            <View key={m.activityId} style={k.row}>
              <Text style={k.p}>{pick(activities.find((x) => x.id === m.activityId)!.title, lang)}</Text>
              <Text style={k.p}>{m.days === 1 ? tr("week.day", lang) : tr("week.days", lang, { n: m.days })}</Text>
            </View>
          ))}
        </>}
        <Pressable style={k.ghost} onPress={onMonth} accessibilityRole="button" testID="open-month">
          <Text style={k.ghostText}>{tr("month.open", lang)}</Text>
        </Pressable>
        <Pressable style={k.primary} onPress={onBack} accessibilityRole="button" testID="week-back">
          <Text style={k.primaryText}>{tr("common.back", lang)}</Text>
        </Pressable>
        <Help />
      </View>
    </ScrollView>
  );
}

const body = "AtkinsonHyperlegible_400Regular";
const k = StyleSheet.create({
  band: { paddingTop: 64, paddingBottom: 32, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: color.kayal },
  h1: { fontFamily: "BalooChettan2_700Bold", fontSize: 34, lineHeight: 40, color: "#fff" },
  bandP: { fontFamily: body, fontSize: 17, color: "#fff", opacity: 0.9, marginTop: 4 },
  message: { marginTop: 20, fontFamily: "BalooChettan2_500Medium", fontSize: 20, lineHeight: 27, color: color.kayal },
  bars: { marginTop: 20, height: 180, flexDirection: "row", gap: 8, padding: 16, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.tile },
  col: { flex: 1, alignItems: "center", gap: 6 },
  track: { flex: 1, width: "70%", justifyContent: "flex-end" },
  bar: { minHeight: 4, borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: color.leaf },
  barEmpty: { backgroundColor: color.line },
  small: { fontFamily: body, fontSize: 12, color: color.muted },
  h2: { marginTop: 28, marginBottom: 8, fontFamily: "BalooChettan2_500Medium", fontSize: 20, color: color.kayal },
  p: { fontFamily: body, fontSize: 17, color: color.ink, lineHeight: 26 },
  row: { flexDirection: "row", justifyContent: "space-between", padding: 14, marginBottom: 8, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: 14 },
  primary: { marginTop: 28, minHeight: touch, borderRadius: radius.pill, backgroundColor: color.kayal, alignItems: "center", justifyContent: "center" },
  ghost: { marginTop: 28, minHeight: touch, borderRadius: 14, borderWidth: 1, borderColor: color.line, backgroundColor: color.paper, alignItems: "center", justifyContent: "center" },
  ghostText: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 18, color: color.kayal },
  primaryText: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 18, color: "#fff" },
});
