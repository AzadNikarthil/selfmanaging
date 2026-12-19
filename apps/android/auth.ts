import * as SecureStore from "expo-secure-store";
import { File, Paths } from "expo-file-system";
import { createAuth, createLogSync, type Session } from "@swa/api-client";

// Emulator reaches the laptop at 10.0.2.2; a phone uses the laptop's Wi-Fi IP via EXPO_PUBLIC_API_URL.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:3000/api/v1";
const KEY = "swa.session";

// Session (tokens) lives in SecureStore: Keystore-encrypted, excluded from Android backups by the config plugin.
export const auth = createAuth(API_URL, {
  async load() {
    try { return JSON.parse((await SecureStore.getItemAsync(KEY)) ?? "null") as Session | null; } catch { return null; }
  },
  async save(s) {
    if (s) await SecureStore.setItemAsync(KEY, JSON.stringify(s));
    else await SecureStore.deleteItemAsync(KEY);
  },
});

// Activity logs: local copy + queue in a file in the app's private documents folder, synced to the account.
const logFile = () => new File(Paths.document, "swa-logs.json");
export const logs = createLogSync(auth, {
  async load() { const f = logFile(); return f.exists ? f.text() : null; },
  async save(d) {
    const f = logFile();
    if (d === null) { if (f.exists) f.delete(); return; }
    if (!f.exists) f.create();
    await f.write(d);
  },
});

// Last loaded plan, so Today still shows the user's activities offline.
const planFile = () => new File(Paths.document, "swa-plan.json");
export const planCache = {
  async load() { const f = planFile(); return f.exists ? f.text() : null; },
  async save(d: string | null) {
    const f = planFile();
    if (d === null) { if (f.exists) f.delete(); return; }
    if (!f.exists) f.create();
    await f.write(d);
  },
};
