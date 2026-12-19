import { useState } from "react";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { grounding, helplines, safetyNet } from "@swa/content";
import { color, radius } from "@swa/design";

/** Safety net (#17) over any screen; Back closes it. Bundled text: shows with no connection. */
export default function Safety({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<number | null>(null); // grounding: null = not started, 0..4 steps, 5 = done
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: color.mist }} contentContainerStyle={{ paddingBottom: 48 }} testID="safety">
        <View style={x.band}>
          <Text style={x.h1} accessibilityRole="header">{safetyNet.title}</Text>
          <Text style={x.bandP}>{safetyNet.intro}</Text>
        </View>
        <View style={{ paddingHorizontal: 16 }}>
          {helplines.map((h) => (
            <View key={h.number} style={x.tile}>
              <Text style={x.name}>{h.name}</Text>
              <Text style={x.p}>{h.about}</Text>
              <Pressable style={x.call} onPress={() => Linking.openURL(h.tel)} accessibilityRole="link" accessibilityLabel={`call ${h.number}`}>
                <Text style={x.callText}>call {h.number}</Text>
              </Pressable>
            </View>
          ))}
          {step === null ? (
            <Pressable style={x.ghost} onPress={() => setStep(0)} accessibilityRole="button" testID="grounding-open">
              <Text style={x.ghostText}>{grounding.open}</Text>
            </Pressable>
          ) : (
            <View style={x.tile} testID="grounding">
              <Text style={x.name} accessibilityRole="header">{grounding.title}</Text>
              {step === 0 && <Text style={[x.p, { color: color.muted }]}>{grounding.intro}</Text>}
              {step < grounding.steps.length ? (
                <>
                  <Text style={x.big} importantForAccessibility="no">{grounding.steps[step].n}</Text>
                  <Text style={x.p} testID="grounding-step" accessibilityLiveRegion="polite">{grounding.steps[step].text}</Text>
                  <Pressable style={x.call} onPress={() => setStep(step + 1)} accessibilityRole="button" testID="grounding-next">
                    <Text style={x.callText}>{grounding.next}</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[x.p, { marginTop: 8 }]} testID="grounding-step" accessibilityLiveRegion="polite">{grounding.done}</Text>
                  <Pressable style={x.ghost} onPress={() => setStep(0)} accessibilityRole="button" testID="grounding-again">
                    <Text style={x.ghostText}>{grounding.again}</Text>
                  </Pressable>
                </>
              )}
            </View>
          )}
          <Pressable onPress={() => Linking.openURL("tel:112")} accessibilityRole="link" accessibilityLabel="call 112" style={{ marginTop: 20, minHeight: 48, justifyContent: "center" }}>
            <Text style={[x.p, { fontFamily: "AtkinsonHyperlegible_700Bold" }]}>{safetyNet.emergency}</Text>
          </Pressable>
          <Text style={[x.p, x.soon]}>{safetyNet.comingSoon}</Text>
          <Pressable style={x.back} onPress={onClose} accessibilityRole="button" testID="safety-back">
            <Text style={x.callText}>Back</Text>
          </Pressable>
        </View>
      </ScrollView>
    </Modal>
  );
}

const x = StyleSheet.create({
  band: { paddingTop: 64, paddingBottom: 32, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: color.kayal },
  h1: { fontFamily: "BalooChettan2_700Bold", fontSize: 34, lineHeight: 40, color: "#fff" },
  bandP: { fontFamily: "AtkinsonHyperlegible_400Regular", fontSize: 17, color: "#fff", opacity: 0.9, marginTop: 4 },
  tile: { marginTop: 24, padding: 16, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.tile },
  name: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 18, color: color.ink },
  p: { fontFamily: "AtkinsonHyperlegible_400Regular", fontSize: 17, color: color.ink, lineHeight: 26 },
  soon: { marginTop: 16, padding: 16, borderWidth: 1, borderStyle: "dashed", borderColor: color.line, borderRadius: radius.tile, color: color.muted },
  call: { alignSelf: "flex-start", minHeight: 48, marginTop: 10, paddingHorizontal: 20, borderRadius: radius.pill, backgroundColor: color.kayal, justifyContent: "center" },
  callText: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 17, color: "#fff" },
  big: { fontFamily: "BalooChettan2_700Bold", fontSize: 56, lineHeight: 64, color: color.kayal, marginTop: 8 },
  ghost: { marginTop: 20, minHeight: 56, borderWidth: 1, borderColor: color.line, borderRadius: radius.pill, backgroundColor: color.paper, alignItems: "center", justifyContent: "center" },
  ghostText: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 17, color: color.kayal },
  back: { marginTop: 24, minHeight: 56, borderRadius: radius.pill, backgroundColor: color.kayal, alignItems: "center", justifyContent: "center" },
});
