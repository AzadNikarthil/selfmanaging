import { useEffect, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import type { LogSync } from "@swa/api-client";
import { activities, dayDetail, dayTitle, hoursText, monthKey, monthView, moodScale, pick, tr, type MonthDay } from "@swa/content";
import { color, radius, touch } from "@swa/design";
import Help from "./Help";
import { useLang } from "./lang";

const HEAD = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const known = (id: string) => activities.some((x) => x.id === id);

/** "Your month": a calendar from the entries on this phone (the last 93 days are kept), so it works offline. */
export default function Month({ logs, onBack }: { logs: LogSync; onBack: () => void }) {
  const lang = useLang();
  const [key, setKey] = useState(monthKey());
  const m = monthView(logs.between(`${key}-01`, `${key}-31`), key, undefined, logs.keptFrom(), known);
  const [picked, setPicked] = useState<string | null>(m.days.find((d) => d.isToday)?.day ?? null);
  const sel = m.days.find((d) => d.day === picked) ?? null;
  const lines = sel ? dayDetail(logs.entries(sel.day), sel.day, activities) : [];
  const move = (k: string | null) => { if (!k) return; setKey(k); setPicked(null); };
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);

  const label = (d: MonthDay) => {
    const t = dayTitle(d.day);
    if (d.future) return `${t}: ${tr("month.future", lang)}`;
    const mood = moodScale.find((x) => x.value === d.mood);
    const acts = d.activities === 0 ? "nothing noted" : d.activities === 1 ? "1 activity" : `${d.activities} activities`;
    return `${t}${d.isToday ? " (today)" : ""}: ${acts}${mood ? `, felt ${pick(mood.label, lang).toLowerCase()}` : ""}`;
  };

  return (
    <ScrollView style={{ backgroundColor: color.mist }} contentContainerStyle={{ paddingBottom: 48 }} testID="month">
      <StatusBar style="light" />
      <View style={k.band}>
        <Text style={k.h1} accessibilityRole="header">{tr("month.title", lang)}</Text>
        <Text style={k.bandP}>{tr("month.lead", lang)}</Text>
      </View>
      <View style={{ paddingHorizontal: 12 }}>
        <View style={k.nav}>
          <Pressable style={[k.arrow, !m.prev && k.off]} onPress={() => move(m.prev)} disabled={!m.prev} accessibilityRole="button"
            accessibilityLabel={tr("month.prev", lang)} accessibilityState={{ disabled: !m.prev }} testID="month-prev">
            <Text style={k.arrowText}>‹</Text>
          </Pressable>
          <Text style={k.title} accessibilityRole="header" accessibilityLiveRegion="polite" testID="month-title">{m.title}</Text>
          <Pressable style={[k.arrow, !m.next && k.off]} onPress={() => move(m.next)} disabled={!m.next} accessibilityRole="button"
            accessibilityLabel={tr("month.next", lang)} accessibilityState={{ disabled: !m.next }} testID="month-next">
            <Text style={k.arrowText}>›</Text>
          </Pressable>
        </View>
        <Text style={k.message} testID="month-message">
          {m.activeDays === 0 ? tr("month.none", lang, { month: m.name })
            : m.activeDays === 1 ? tr("month.activeOne", lang, { month: m.name })
            : tr("month.active", lang, { n: m.activeDays, month: m.name })}
        </Text>
        <View style={k.row} importantForAccessibility="no-hide-descendants">
          {HEAD.map((h) => <Text key={h} style={k.head}>{h}</Text>)}
        </View>
        {m.weeks.map((w, i) => (
          <View key={i} style={k.row}>
            {w.map((d, j) => d ? (
              <Pressable key={j} style={[k.cell, d.activities > 0 && k.active, d.isToday && k.today, picked === d.day && k.picked, (d.future || !d.kept) && k.none]}
                onPress={() => setPicked(d.day)} disabled={d.future || !d.kept} accessibilityRole="button" accessibilityLabel={label(d)}
                accessibilityState={{ selected: picked === d.day, disabled: d.future || !d.kept }} testID={`cal-${d.day}`}>
                <Text style={[k.date, picked === d.day && k.white, (d.future || !d.kept) && k.muted]}>{d.date}</Text>
                <Text style={[k.mark, picked === d.day && k.white]}>{moodScale.find((x) => x.value === d.mood)?.face ?? (d.activities > 0 ? "●" : " ")}</Text>
              </Pressable>
            ) : <View key={j} style={k.empty} />)}
          </View>
        ))}
        {!m.prev && <Text style={[k.p, k.small]} testID="month-older">{tr("month.older", lang)}</Text>}
        <View accessibilityLiveRegion="polite" testID="day-detail">
          {sel && <>
            <Text style={k.h2} accessibilityRole="header" testID="day-title">{dayTitle(sel.day)}</Text>
            {lines.length === 0 ? <Text style={k.p} testID="day-none">{tr("month.dayNone", lang)}</Text> : lines.map((l) => (
              <View key={l.activityId} style={k.line}>
                <Text style={k.p}>{pick(activities.find((a) => a.id === l.activityId)!.title, lang)}</Text>
                <Text style={k.p} testID={`detail-${l.activityId}`}>{l.text}</Text>
              </View>
            ))}
          </>}
        </View>
        <Text style={k.h2} accessibilityRole="header">{tr("week.mood", lang)}</Text>
        <Text style={k.p} testID="month-mood">{m.moodDays === 0 ? tr("week.moodNone", lang) : m.moodDays === 1 ? tr("week.moodDay", lang) : tr("week.moodDays", lang, { n: m.moodDays })}</Text>
        <Text style={k.h2} accessibilityRole="header">{tr("week.sleep", lang)}</Text>
        <Text style={k.p} testID="month-sleep">{m.sleepAvgMin === null ? tr("week.sleepNone", lang) : tr(m.sleepNights === 1 ? "week.sleepOne" : "week.sleepAvg", lang, { hours: hoursText(m.sleepAvgMin), nights: m.sleepNights })}</Text>
        {m.most.length > 0 && <>
          <Text style={k.h2} accessibilityRole="header">{tr("week.most", lang)}</Text>
          {m.most.map((x) => (
            <View key={x.activityId} style={k.line}>
              <Text style={k.p}>{pick(activities.find((a) => a.id === x.activityId)!.title, lang)}</Text>
              <Text style={k.p}>{x.days === 1 ? tr("week.day", lang) : tr("week.days", lang, { n: x.days })}</Text>
            </View>
          ))}
        </>}
        <Pressable style={k.primary} onPress={onBack} accessibilityRole="button" testID="month-back">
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
  nav: { marginTop: 20, flexDirection: "row", alignItems: "center", gap: 8 },
  arrow: { width: touch, height: touch, borderRadius: 14, borderWidth: 1, borderColor: color.line, backgroundColor: color.paper, alignItems: "center", justifyContent: "center" },
  arrowText: { fontSize: 28, lineHeight: 32, color: color.kayal },
  off: { opacity: 0.45 },
  title: { flex: 1, textAlign: "center", fontFamily: "BalooChettan2_500Medium", fontSize: 22, color: color.kayal },
  message: { marginTop: 16, marginBottom: 12, fontFamily: "BalooChettan2_500Medium", fontSize: 19, lineHeight: 26, color: color.kayal },
  row: { flexDirection: "row", gap: 3, marginBottom: 3 },
  head: { flex: 1, textAlign: "center", fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 13, color: color.muted },
  cell: { flex: 1, minHeight: 52, minWidth: 44, borderRadius: 12, borderWidth: 1, borderColor: color.line, backgroundColor: color.paper, alignItems: "center", justifyContent: "center" },
  empty: { flex: 1, minHeight: 52 },
  active: { backgroundColor: color.doneBg, borderColor: color.leaf },
  today: { borderWidth: 2, borderColor: color.kayal },
  picked: { backgroundColor: color.kayal, borderColor: color.kayal },
  none: { backgroundColor: "transparent", borderColor: "transparent" },
  date: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 16, color: color.ink },
  mark: { fontSize: 13, lineHeight: 17, color: color.leafText },
  white: { color: "#fff" },
  muted: { color: color.muted },
  h2: { marginTop: 28, marginBottom: 8, fontFamily: "BalooChettan2_500Medium", fontSize: 20, color: color.kayal },
  p: { fontFamily: body, fontSize: 17, color: color.ink, lineHeight: 26 },
  small: { marginTop: 10, fontSize: 15, color: color.muted },
  line: { flexDirection: "row", justifyContent: "space-between", padding: 14, marginBottom: 8, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: 14 },
  primary: { marginTop: 28, minHeight: touch, borderRadius: radius.pill, backgroundColor: color.kayal, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 18, color: "#fff" },
});
