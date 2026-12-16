import * as SecureStore from "expo-secure-store";
import { createAuth, type Session } from "@swa/api-client";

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
