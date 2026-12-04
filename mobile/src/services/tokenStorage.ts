/**
 * services/tokenStorage.ts
 *
 * What: saves, loads and deletes the login tokens.
 * Why:  tokens are the keys to the account, so they are stored ONLY in
 *       expo-secure-store, which encrypts them with the Android Keystore
 *       (iOS: Keychain). They are NEVER written to AsyncStorage, which is a
 *       plain unencrypted file.
 */
import * as SecureStore from "expo-secure-store";
import { PROJECT } from "../config/project";
import type { SessionTokens, User } from "../types";

const ACCESS_KEY = `${PROJECT.slug}.accessToken`;
const REFRESH_KEY = `${PROJECT.slug}.refreshToken`;
const USER_KEY = `${PROJECT.slug}.user`;

/**
 * - readable only while the phone is unlocked
 * - "THIS_DEVICE_ONLY": never copied to another device through a backup
 */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/** Kept in memory so we do not hit secure storage on every request. */
let cachedAccessToken: string | null = null;

export async function saveSession(tokens: SessionTokens): Promise<void> {
  cachedAccessToken = tokens.accessToken;
  await SecureStore.setItemAsync(ACCESS_KEY, tokens.accessToken, OPTIONS);
  await SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken, OPTIONS);
  // The user object (id, email, role) is small and lets the app start offline.
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(tokens.user), OPTIONS);
}

export async function getAccessToken(): Promise<string | null> {
  cachedAccessToken ??= await SecureStore.getItemAsync(ACCESS_KEY, OPTIONS);
  return cachedAccessToken;
}

export function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_KEY, OPTIONS);
}

export async function getStoredUser(): Promise<User | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY, OPTIONS);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  cachedAccessToken = null;
  await SecureStore.deleteItemAsync(ACCESS_KEY, OPTIONS);
  await SecureStore.deleteItemAsync(REFRESH_KEY, OPTIONS);
  await SecureStore.deleteItemAsync(USER_KEY, OPTIONS);
}
