import { useEffect, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { privacyNotice, privacyVersion, tr } from "@swa/content";
import { color, radius, touch } from "@swa/design";
import Help from "./Help";
import { auth } from "./auth";

type Mode = "register" | "login" | "reset";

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
  const [done, setDone] = useState<string | null>(null);

  async function submit() {
    setMsg(null);
    setDone(null);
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

  if (mode === "reset")
    return <Reset email={email} onBack={() => setMode("login")}
      onDone={(e, m) => { setEmail(e); setPassword(""); setMode("login"); setDone(m); }} />;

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
              <Text style={w.opt} testID="under18">{tr("auth.under18")}</Text>
              <Check label="I have read the privacy note" checked={agree} onChange={setAgree} id="check-privacy" />
            </>
          )}

          {done && <Text style={[w.note, w.done]} accessibilityLiveRegion="polite" testID="auth-done">{done}</Text>}
          {msg && <Text style={w.note} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="auth-message">{msg}</Text>}
          <Pressable style={[w.primary, busy && { opacity: 0.6 }]} disabled={busy} onPress={submit} accessibilityRole="button" testID="auth-submit">
            <Text style={w.primaryText}>{busy ? "One moment…" : mode === "register" ? "Create my account" : "Sign in"}</Text>
          </Pressable>
          {mode === "login" && (
            <Pressable style={[w.ghost, { marginTop: 12, alignItems: "center" }]} onPress={() => { setMsg(null); setMode("reset"); }}
              accessibilityRole="button" testID="forgot">
              <Text style={w.ghostText}>{tr("auth.forgot")}</Text>
            </Pressable>
          )}

          <Help />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Forgot password: email → 6-digit code → new password → back to sign in. Android Back returns to sign in. */
function Reset({ email: start, onDone, onBack }: { email: string; onDone: (email: string, msg: string) => void; onBack: () => void }) {
  const [email, setEmail] = useState(start);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);

  async function go() {
    setMsg(null);
    if (!sent) {
      setBusy(true);
      const r = await auth.forgotPassword(email.trim());
      setBusy(false);
      if (r.ok) setSent(true);
      else setMsg(r.error === "bad_request" ? "Please check the email address." : r.message);
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) return setMsg("The code is the 6 numbers in the email.");
    if (password.length < 8) return setMsg("Please use a password of at least 8 characters.");
    setBusy(true);
    const r = await auth.resetPassword(email.trim(), code.trim(), password);
    setBusy(false);
    if (r.ok) onDone(email.trim(), tr("reset.done"));
    else setMsg(r.message);
  }

  return (
    <KeyboardAvoidingView behavior="height" style={{ flex: 1, backgroundColor: color.mist }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled" testID="reset">
        <View style={w.band}>
          <Text style={w.h1} accessibilityRole="header">{tr("reset.title")}</Text>
          <Text style={w.bandP} testID="reset-lead">{sent ? tr("reset.sent") : tr("reset.lead")}</Text>
        </View>
        <View style={w.body}>
          <View style={w.field}>
            <Text style={w.label}>Email</Text>
            <TextInput style={w.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
              autoComplete="email" autoCorrect={false} editable={!sent} accessibilityLabel="Email" testID="reset-email" />
          </View>
          {sent && (
            <>
              <View style={w.field}>
                <Text style={w.label}>{tr("reset.code")}</Text>
                <TextInput style={w.input} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6}
                  autoComplete="one-time-code" accessibilityLabel={tr("reset.code")} testID="reset-code" />
              </View>
              <View style={w.field}>
                <Text style={w.label}>{tr("reset.password")}</Text>
                <TextInput style={w.input} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
                  autoComplete="new-password" accessibilityLabel={tr("reset.password")} testID="reset-password" />
              </View>
            </>
          )}
          {msg && <Text style={w.note} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="reset-message">{msg}</Text>}
          <Pressable style={[w.primary, busy && { opacity: 0.6 }]} disabled={busy} onPress={go} accessibilityRole="button" testID="reset-submit">
            <Text style={w.primaryText}>{busy ? "One moment…" : sent ? tr("reset.save") : tr("reset.send")}</Text>
          </Pressable>
          <Pressable style={[w.ghost, { marginTop: 12, alignItems: "center" }]} onPress={onBack} accessibilityRole="button" testID="reset-back">
            <Text style={w.ghostText}>{tr("reset.back")}</Text>
          </Pressable>
          <Help />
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
  done: { backgroundColor: "#E8F3EC", borderColor: color.leaf },
  primary: { marginTop: 20, minHeight: touch, borderRadius: radius.pill, backgroundColor: color.kayal, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: bold, fontSize: 18, color: "#fff" },
  help: { marginTop: 36, padding: 20, borderRadius: radius.tile, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  helpTitle: { fontFamily: "BalooChettan2_500Medium", fontSize: 19, color: color.kayal, marginBottom: 2 },
  link: { fontFamily: bold, color: color.kayal, textDecorationLine: "underline" },
});
