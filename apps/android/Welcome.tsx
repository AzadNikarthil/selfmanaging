import { useState } from "react";
import { KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { privacyNotice, privacyVersion } from "@swa/content";
import { color, radius, touch } from "@swa/design";
import { auth } from "./auth";

type Mode = "register" | "login";

function Check({ label, checked, onChange, id }: { label: string; checked: boolean; onChange: (v: boolean) => void; id: string }) {
  return (
    <Pressable style={w.check} onPress={() => onChange(!checked)} accessibilityRole="checkbox"
      accessibilityState={{ checked }} accessibilityLabel={label} testID={id}>
      <View style={[w.box, checked && w.boxOn]}>{checked && <Text style={w.tick}>✓</Text>}</View>
      <Text style={w.p}>{label}</Text>
    </Pressable>
  );
}

export default function Welcome() {
  const [mode, setMode] = useState<Mode>("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const [show, setShow] = useState(false);
  const [openNotice, setOpenNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit() {
    setMsg(null);
    if (mode === "register" && (!adult || !agree)) {
      setMsg("Please confirm you are 18 or older and that you have read the privacy note.");
      return;
    }
    setBusy(true);
    const r = mode === "register"
      ? await auth.register({ email: email.trim(), password, ageConfirmed: true, privacyVersion, ...(name.trim() ? { displayName: name.trim() } : {}) })
      : await auth.login({ email: email.trim(), password });
    setBusy(false);
    if (!r.ok) setMsg(r.error === "bad_request" ? "Please check your email, and use a password of at least 8 characters." : r.message);
  }

  return (
    <KeyboardAvoidingView behavior="height" style={{ flex: 1, backgroundColor: color.mist }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <View style={w.band}>
          <Text style={w.h1} accessibilityRole="header">A small space for you</Text>
          <Text style={w.bandP}>Little daily things that help you feel steadier. At your own pace.</Text>
        </View>
        <View style={w.body}>
          <View style={w.switch} accessibilityRole="tablist">
            {(["register", "login"] as Mode[]).map((m) => (
              <Pressable key={m} style={[w.tab, mode === m && w.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
                testID={`tab-${m}`} onPress={() => { setMode(m); setMsg(null); }}>
                <Text style={[w.tabText, mode === m && { color: "#fff" }]}>{m === "register" ? "Create account" : "Sign in"}</Text>
              </Pressable>
            ))}
          </View>

          {mode === "register" && (
            <View style={w.field}>
              <Text style={w.label}>What should we call you? <Text style={w.opt}>(optional)</Text></Text>
              <TextInput style={w.input} value={name} onChangeText={setName} maxLength={60} autoComplete="nickname"
                accessibilityLabel="What should we call you? (optional)" testID="input-name" />
            </View>
          )}
          <View style={w.field}>
            <Text style={w.label}>Email</Text>
            <TextInput style={w.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
              autoComplete="email" autoCorrect={false} accessibilityLabel="Email" testID="input-email" />
          </View>
          <View style={w.field}>
            <Text style={w.label}>Password</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput style={[w.input, { flex: 1 }]} value={password} onChangeText={setPassword} secureTextEntry={!show}
                autoCapitalize="none" autoComplete={mode === "register" ? "new-password" : "current-password"}
                accessibilityLabel="Password" testID="input-password" />
              <Pressable style={w.ghost} onPress={() => setShow((v) => !v)} accessibilityRole="button"
                accessibilityLabel={show ? "Hide password" : "Show password"}>
                <Text style={w.ghostText}>{show ? "Hide" : "Show"}</Text>
              </Pressable>
            </View>
            {mode === "register" && <Text style={w.opt}>At least 8 characters</Text>}
          </View>

          {mode === "register" && (
            <>
              <View style={w.notice}>
                <Pressable onPress={() => setOpenNotice((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: openNotice }}
                  style={{ minHeight: 32, justifyContent: "center" }}>
                  <Text style={w.noticeTitle}>{openNotice ? "▾" : "▸"} {privacyNotice.title}</Text>
                </Pressable>
                {openNotice && privacyNotice.points.map((p) => <Text key={p} style={[w.p, { color: color.muted, marginTop: 8 }]}>• {p}</Text>)}
              </View>
              <Check label="I am 18 or older" checked={adult} onChange={setAdult} id="check-adult" />
              <Check label="I have read the privacy note" checked={agree} onChange={setAgree} id="check-privacy" />
            </>
          )}

          {msg && <Text style={w.note} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="auth-message">{msg}</Text>}
          <Pressable style={[w.primary, busy && { opacity: 0.6 }]} disabled={busy} onPress={submit} accessibilityRole="button" testID="auth-submit">
            <Text style={w.primaryText}>{busy ? "One moment…" : mode === "register" ? "Create my account" : "Sign in"}</Text>
          </Pressable>

          <View style={w.help}>
            <Text style={w.helpTitle}>If it gets heavy</Text>
            <Text style={w.p}>
              Tele-MANAS is free and open all day and night:{" "}
              <Text style={w.link} onPress={() => Linking.openURL("tel:14416")}>call 14416</Text>.
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const body = "AtkinsonHyperlegible_400Regular", bold = "AtkinsonHyperlegible_700Bold";
const w = StyleSheet.create({
  band: { paddingTop: 64, paddingBottom: 32, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: color.kayal },
  h1: { fontFamily: "BalooChettan2_700Bold", fontSize: 36, lineHeight: 42, color: "#fff" },
  bandP: { fontFamily: body, fontSize: 17, color: "#fff", opacity: 0.9, marginTop: 4 },
  body: { paddingHorizontal: 16 },
  switch: { flexDirection: "row", gap: 6, marginTop: 24, marginBottom: 8, padding: 4, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.pill },
  tab: { flex: 1, minHeight: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  tabOn: { backgroundColor: color.kayal },
  tabText: { fontFamily: bold, fontSize: 16, color: color.muted },
  field: { marginTop: 16, gap: 6 },
  label: { fontFamily: bold, fontSize: 17, color: color.ink },
  opt: { fontFamily: body, fontSize: 15, color: color.muted },
  input: { minHeight: touch, paddingHorizontal: 14, borderWidth: 1, borderColor: color.line, borderRadius: 14, backgroundColor: color.paper, fontFamily: body, fontSize: 17, color: color.ink },
  ghost: { minHeight: touch, paddingHorizontal: 16, borderWidth: 1, borderColor: color.line, borderRadius: 14, backgroundColor: color.paper, justifyContent: "center" },
  ghostText: { fontFamily: bold, color: color.kayal, fontSize: 16 },
  notice: { marginTop: 20, padding: 14, borderWidth: 1, borderColor: color.line, borderRadius: 14, backgroundColor: color.paper },
  noticeTitle: { fontFamily: bold, fontSize: 17, color: color.kayal },
  check: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: touch, marginTop: 8 },
  box: { width: 26, height: 26, borderRadius: 6, borderWidth: 2, borderColor: color.muted, alignItems: "center", justifyContent: "center", backgroundColor: color.paper },
  boxOn: { backgroundColor: color.kayal, borderColor: color.kayal },
  tick: { color: "#fff", fontSize: 16, lineHeight: 18 },
  p: { fontFamily: body, fontSize: 17, color: color.ink, lineHeight: 26, flexShrink: 1 },
  note: { marginTop: 16, padding: 12, borderRadius: 14, backgroundColor: "#FBF3E2", borderWidth: 1, borderColor: color.sun, fontFamily: body, fontSize: 16, color: color.ink },
  primary: { marginTop: 20, minHeight: touch, borderRadius: radius.pill, backgroundColor: color.kayal, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: bold, fontSize: 18, color: "#fff" },
  help: { marginTop: 36, padding: 20, borderRadius: radius.tile, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  helpTitle: { fontFamily: "BalooChettan2_500Medium", fontSize: 19, color: color.kayal, marginBottom: 2 },
  link: { fontFamily: bold, color: color.kayal, textDecorationLine: "underline" },
});
