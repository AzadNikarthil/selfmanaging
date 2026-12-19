import { useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import type { PlanItem, PlanOptions } from "@swa/api-client";
import { catalogue, choosable, isDaily, pick, sections, templateAdds, templates, tr, type Activity, type Section, type Template, type TemplateItem } from "@swa/content";
import { color, radius, touch } from "@swa/design";
import Help from "./Help";

type Props = {
  items: PlanItem[];
  remindersOff?: boolean;
  onSave: (id: string, reminders: string[], opts?: PlanOptions) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onDone: () => void;
};

// Preset reminder times (pure JS, no native picker). A custom time set on the web is shown as its own chip.
const presets = ["07:00", "09:00", "13:00", "18:00", "21:00"];
const untilPresets = ["12:00", "15:00", "18:00", "20:00", "22:00"];
const FAILED = "That did not save. Check your connection and try again.";
const title = (id: string) => catalogue.find((x) => x.id === id)?.title.en ?? id;
const hours = (h: number) => (h === 1 ? tr("choose.hour") : tr("choose.hours", "en", { n: h }));
const oftenText = (n: number) => (n === 1 ? tr("choose.everyDay") : n === 7 ? tr("choose.weekly") : tr("choose.everyN", "en", { n }));
function often(i: TemplateItem) {
  const bits: string[] = [];
  if (i.reminders?.length) bits.push(`at ${i.reminders[0]}`);
  if (i.interval) bits.push(`then every ${hours(i.interval.everyHours)} ${tr("choose.until")} ${i.interval.until}`);
  if ((i.everyDays ?? 1) > 1) bits.push(oftenText(i.everyDays!).toLowerCase());
  return bits.join(", ");
}

/** Pick activities for the day, with an optional reminder time each. Every change is saved at once. */
export default function Choose({ items, remindersOff, onSave, onRemove, onDone }: Props) {
  const [msg, setMsg] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const chosen = new Map(items.map((i) => [i.activityId, i]));
  // Android Back returns to Today (there is no navigation stack; without this Back would close the app)
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onDone(); return true; });
    return () => sub.remove();
  }, [onDone]);
  const run = async (p: Promise<boolean>) => setMsg((await p) ? null : FAILED);
  async function apply(tpl: Template) {
    setAdded(null);
    for (const i of templateAdds(tpl, items.map((x) => x.activityId))) {
      if (!(await onSave(i.activityId, i.reminders ?? [], { everyDays: i.everyDays, interval: i.interval ?? null }))) { setMsg(FAILED); return; }
    }
    setMsg(null);
    setAdded(tpl.id);
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.mist }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} testID="choose-list">
        <View style={c.band}>
          <Text style={c.h1} accessibilityRole="header">Your day, your choice</Text>
          <Text style={c.bandP}>Start small. Two or three things is plenty. You can change this any time.</Text>
        </View>
        <View style={{ paddingHorizontal: 16 }}>
          {msg && <Text style={c.note} accessibilityRole="alert" accessibilityLiveRegion="polite">{msg}</Text>}
          {remindersOff && (
            <Text style={c.note} testID="reminders-off">
              Reminders are turned off in your phone settings, so they will stay quiet. Your times are still saved.
            </Text>
          )}
          <View style={{ marginTop: 28 }}>
            <Text style={c.h2} accessibilityRole="header">{tr("choose.goal")}</Text>
            <Text style={c.hint}>{tr("choose.goalLead")}</Text>
            <View style={{ gap: 10, marginTop: 12 }}>
              {templates.map((tpl) => {
                const left = templateAdds(tpl, items.map((x) => x.activityId));
                return (
                  <View key={tpl.id} style={c.tile} testID={`goal-${tpl.id}`}>
                    <Text style={c.name} accessibilityRole="header">{pick(tpl.goal)}</Text>
                    <Text style={c.hint}>{pick(tpl.lead)}</Text>
                    {tpl.items.map((i) => (
                      <Text key={i.activityId} style={[c.hint, { color: color.ink }]}>• {title(i.activityId)}{often(i) ? <Text style={c.hint}> · {often(i)}</Text> : null}</Text>
                    ))}
                    {left.length ? (
                      <Pressable style={[c.open, { alignSelf: "flex-start", marginTop: 10 }]} onPress={() => apply(tpl)} accessibilityRole="button"
                        accessibilityLabel={`${tr("choose.goalAdd")}: ${pick(tpl.goal)}`} testID={`goal-add-${tpl.id}`}>
                        <Text style={c.openText}>{tr("choose.goalAdd")}</Text>
                      </Pressable>
                    ) : <Text style={[c.hint, { marginTop: 8 }]} testID={`goal-have-${tpl.id}`}>{tr("choose.goalHave")}</Text>}
                    {added === tpl.id && <Text style={[c.hint, { marginTop: 6 }]} accessibilityLiveRegion="polite" testID={`goal-added-${tpl.id}`}>{tr("choose.goalAdded")}</Text>}
                  </View>
                );
              })}
            </View>
          </View>
          {(Object.keys(sections) as Section[]).map((sec) => {
            const list = catalogue.filter((a) => a.section === sec && !isDaily(a)); // the mood check-in is on Today for everyone
            if (!list.length) return null;
            return (
              <View key={sec} style={{ marginTop: 28 }}>
                <Text style={c.h2} accessibilityRole="header">{sections[sec].en}</Text>
                <View style={{ gap: 10 }}>
                  {list.map((a) => (
                    <Option key={a.id} act={a} item={chosen.get(a.id)}
                      onAdd={() => run(onSave(a.id, []))} onRemove={() => run(onRemove(a.id))}
                      onChange={(reminders, opts) => run(onSave(a.id, reminders, opts))} />
                  ))}
                </View>
              </View>
            );
          })}
          <Help />
        </View>
      </ScrollView>
      <View style={c.footer}>
        <Pressable style={c.primary} onPress={onDone} accessibilityRole="button" testID="choose-done">
          <Text style={c.primaryText}>{items.length ? "Done" : "Not now"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Option({ act, item, onAdd, onRemove, onChange }: {
  act: Activity; item?: PlanItem; onAdd: () => void; onRemove: () => void; onChange: (reminders: string[], opts: PlanOptions) => void;
}) {
  const ready = choosable(act);
  const on = !!item;
  const current = item?.reminders[0] ?? null;
  // the latest settings sent, so two quick taps (how often, then the time) never undo each other; a PUT replaces the item
  const latest = useRef(item);
  useEffect(() => { latest.current = item; }, [item]);
  const update = (p: { reminders?: string[]; everyDays?: number; interval?: PlanItem["interval"] }) => {
    const cur = latest.current;
    if (!cur) return;
    const reminders = p.reminders ?? cur.reminders;
    let interval = "interval" in p ? p.interval ?? null : reminders.length ? cur.interval : null;
    if (interval && interval.until <= reminders[0]) interval = null; // a new later start time drops a repeat that would end before it
    const everyDays = p.everyDays ?? cur.everyDays;
    latest.current = { ...cur, reminders, everyDays, interval };
    onChange(reminders, { everyDays, interval });
  };
  const onTime = (t: string | null) => update({ reminders: t ? [t] : [] });
  const days = item && ![1, 2, 3, 7].includes(item.everyDays) ? [1, 2, 3, item.everyDays, 7] : [1, 2, 3, 7];
  const untils = untilPresets.filter((u) => current && u > current);
  const iv = item?.interval ?? null;
  if (iv && !untils.includes(iv.until)) untils.push(iv.until);
  const times = current && !presets.includes(current) ? [...presets, current].sort() : presets;
  return (
    <View style={[c.tile, on && c.tileOn]} testID={`option-${act.id}`}>
      <View style={c.row}>
        <View style={{ flex: 1 }}>
          <Text style={c.name}>{act.title.en}</Text>
          <Text style={c.hint}>{ready ? act.hint.en : "Coming soon"}</Text>
        </View>
        {ready && (
          <Pressable style={on ? c.chosen : c.open} onPress={on ? onRemove : onAdd} accessibilityRole="button"
            accessibilityState={{ selected: on }} accessibilityLabel={`${on ? "Added" : "Add"} ${act.title.en}`}
            testID={`${on ? "remove" : "choose"}-${act.id}`}>
            <Text style={on ? c.chosenText : c.openText}>{on ? "Added" : "Add"}</Text>
          </Pressable>
        )}
      </View>
      {on && (
        <View style={{ marginTop: 12 }}>
          <Text style={c.hint}>Remind me at (optional)</Text>
          <View style={c.chips}>
            {[null, ...times].map((t) => {
              const sel = t === current;
              return (
                <Pressable key={t ?? "none"} style={[c.chip, sel && c.chipOn]} onPress={() => !sel && onTime(t)}
                  accessibilityRole="button" accessibilityState={{ selected: sel }}
                  accessibilityLabel={t ? `Remind at ${t}` : "No reminder"} testID={`time-${act.id}-${t ?? "none"}`}>
                  <Text style={[c.chipText, sel && { color: "#fff" }]}>{t ?? "None"}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[c.hint, { marginTop: 12 }]}>{tr("choose.often")}</Text>
          <View style={c.chips} accessibilityRole="radiogroup" accessibilityLabel={tr("choose.often")}>
            {days.map((n) => {
              const sel = item!.everyDays === n;
              return (
                <Pressable key={n} style={[c.chip, sel && c.chipOn]} onPress={() => !sel && update({ everyDays: n })} accessibilityRole="radio"
                  accessibilityState={{ checked: sel }} accessibilityLabel={oftenText(n)} testID={`often-${act.id}-${n}`}>
                  <Text style={[c.chipText, sel && { color: "#fff" }]}>{oftenText(n)}</Text>
                </Pressable>
              );
            })}
          </View>
          {current && (
            <>
              <Text style={[c.hint, { marginTop: 12 }]}>{tr("choose.repeat")}</Text>
              <View style={c.chips} accessibilityRole="radiogroup" accessibilityLabel={tr("choose.repeat")}>
                {[0, 1, 2, 3, 4].map((h) => {
                  const sel = (iv?.everyHours ?? 0) === h;
                  const label = h ? hours(h) : tr("choose.noRepeat");
                  return (
                    <Pressable key={h} style={[c.chip, sel && c.chipOn]} accessibilityRole="radio" accessibilityState={{ checked: sel }}
                      accessibilityLabel={label} testID={`repeat-${act.id}-${h}`}
                      onPress={() => !sel && update({ interval: h ? { everyHours: h, until: iv?.until ?? untils.at(-1) ?? "23:30" } : null })}>
                      <Text style={[c.chipText, sel && { color: "#fff" }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {iv && (
                <>
                  <Text style={[c.hint, { marginTop: 12 }]}>{tr("choose.until")}</Text>
                  <View style={c.chips} accessibilityRole="radiogroup" accessibilityLabel={tr("choose.until")}>
                    {untils.sort().map((u) => {
                      const sel = iv.until === u;
                      return (
                        <Pressable key={u} style={[c.chip, sel && c.chipOn]} onPress={() => !sel && update({ interval: { everyHours: iv.everyHours, until: u } })}
                          accessibilityRole="radio" accessibilityState={{ checked: sel }} accessibilityLabel={`until ${u}`} testID={`until-${act.id}-${u}`}>
                          <Text style={[c.chipText, sel && { color: "#fff" }]}>{u}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}

const body = "AtkinsonHyperlegible_400Regular";
const bold = "AtkinsonHyperlegible_700Bold";
const c = StyleSheet.create({
  band: { paddingTop: 64, paddingBottom: 32, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: color.kayal },
  h1: { fontFamily: "BalooChettan2_700Bold", fontSize: 34, lineHeight: 40, color: "#fff" },
  bandP: { fontFamily: body, fontSize: 17, color: "#fff", opacity: 0.85, marginTop: 4 },
  h2: { fontFamily: "BalooChettan2_500Medium", fontSize: 20, color: color.kayal, marginBottom: 12 },
  note: { marginTop: 16, padding: 12, borderRadius: 14, backgroundColor: "#FBF3E2", borderWidth: 1, borderColor: color.sun, fontFamily: body, fontSize: 16, color: color.ink },
  tile: { minHeight: touch, paddingVertical: 14, paddingHorizontal: 16, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.tile },
  tileOn: { borderColor: color.kayal },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontFamily: bold, fontSize: 17, color: color.ink },
  hint: { fontFamily: body, fontSize: 15, color: color.muted, marginTop: 2 },
  open: { borderWidth: 1, borderColor: color.kayal, borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 18 },
  openText: { fontFamily: bold, color: color.kayal, fontSize: 16 },
  chosen: { borderWidth: 1, borderColor: color.kayal, backgroundColor: color.kayal, borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 18 },
  chosenText: { fontFamily: bold, color: "#fff", fontSize: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  chip: { minHeight: 44, minWidth: 64, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: color.kayal, borderColor: color.kayal },
  chipText: { fontFamily: bold, fontSize: 15, color: color.kayal },
  footer: { padding: 16, backgroundColor: color.mist, borderTopWidth: 1, borderTopColor: color.line },
  primary: { minHeight: touch, borderRadius: radius.pill, backgroundColor: color.kayal, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: bold, fontSize: 18, color: "#fff" },
});
