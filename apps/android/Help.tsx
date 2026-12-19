import { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { tr } from "@swa/content";
import { useLang } from "./lang";
import Safety from "./Safety";
import { color, radius } from "@swa/design";

/** The helpline, on every screen ("helpline always reachable"). A large tap target: it may be needed in a hard moment. */
export default function Help() {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  return (
    <View style={h.box} testID="helpline">
      <Text style={h.title} accessibilityRole="header">{tr("help.title", lang)}</Text>
      <Text style={h.p}>{tr("help.body", lang)}</Text>
      <View style={h.row}>
      <Pressable style={h.call} onPress={() => Linking.openURL("tel:14416")} accessibilityRole="link"
        accessibilityLabel="call 14416" testID="call-helpline">
        <Text style={h.callText}>{tr("help.call", lang)}</Text>
      </Pressable>
      <Pressable style={h.more} onPress={() => setOpen(true)} accessibilityRole="button" testID="more-help">
        <Text style={h.moreText}>{tr("help.more", lang)}</Text>
      </Pressable>
      </View>
      {open && <Safety onClose={() => setOpen(false)} />}
    </View>
  );
}

const h = StyleSheet.create({
  box: { marginTop: 36, padding: 20, borderRadius: radius.tile, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  title: { fontFamily: "BalooChettan2_500Medium", fontSize: 19, color: color.kayal, marginBottom: 2 },
  p: { fontFamily: "AtkinsonHyperlegible_400Regular", fontSize: 17, color: color.ink, lineHeight: 26 },
  call: { alignSelf: "flex-start", minHeight: 48, marginTop: 10, paddingHorizontal: 20, borderRadius: radius.pill,
    backgroundColor: color.kayal, justifyContent: "center" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" },
  more: { minHeight: 48, marginTop: 10, paddingHorizontal: 18, borderRadius: radius.pill, borderWidth: 1, borderColor: color.kayal, justifyContent: "center" },
  moreText: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 17, color: color.kayal },
  callText: { fontFamily: "AtkinsonHyperlegible_700Bold", fontSize: 17, color: "#fff" },
});
