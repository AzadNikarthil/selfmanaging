import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { color, radius } from "@swa/design";

/** The helpline, on every screen ("helpline always reachable"). A large tap target: it may be needed in a hard moment. */
export default function Help() {
  return (
    <View style={h.box} testID="helpline">
      <Text style={h.title} accessibilityRole="header">If it gets heavy</Text>
      <Text style={h.p}>Tele-MANAS is free and open all day and night.</Text>
      <Pressable style={h.call} onPress={() => Linking.openURL("tel:14416")} accessibilityRole="link"
        accessibilityLabel="call 14416" testID="call-helpline">
        <Text style={h.callText}>call 14416</Text>
      </Pressable>
    </View>
  );
}

const h = StyleSheet.create({
  box: { marginTop: 36, padding: 20, borderRadius: radius.tile, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  title: { fontFamily: "BalooChettan2_500Medium", fontSize: 19, color: color.kayal, marginBottom: 2 },
  p: { fontFamily: "AtkinsonHyperlegible_400Regular", fontSize: 17, color: color.ink, lineHeight: 26 },
  call: { alignSelf: "flex-start", minHeight: 48, marginTop: 10, paddingHorizontal: 20, borderRadius: radius.pill,
    backgroundColor: color.kayal, justifyContent: "center" },
  callText: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 17, color: "#fff" },
});
