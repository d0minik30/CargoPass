/**
 * services/tokenStorage.ts
 *
 * What: saves, loads and deletes the login tokens.
 * Why:  tokens are the keys to the account. On the phone they are stored in
 *       expo-secure-store, which encrypts them with the Android Keystore
 *       (iOS: Keychain), and NEVER in AsyncStorage, which is a plain unencrypted
 *       file. On web they live in sessionStorage, one session per pane (see the
 *       shortcut below).
 */
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { PROJECT } from "../config/project";
import { paneFromSearch, storageKey } from "./pane";
import type { Driver, SessionTokens, User } from "../types";

const ACCESS_KEY = "accessToken";
const REFRESH_KEY = "refreshToken";
const USER_KEY = "user";
const DRIVER_KEY = "driver";
const DRIVER_TOKEN_KEY = "driverToken";

/**
 * Web: one session per browser pane, so ?pane=operator and ?pane=driver can be
 * logged in side by side. Only touched when Platform.OS === "web".
 * shortcut: sessionStorage is not encrypted; fine on the demo laptop, revisit before any real deployment
 */
const web = Platform.OS === "web";
const webKey = (name: string) => storageKey(paneFromSearch(location.search), name);
const nativeKey = (name: string) => `${PROJECT.slug}.${name}`;

const setItem = async (name: string, value: string) =>
  web ? sessionStorage.setItem(webKey(name), value) : SecureStore.setItemAsync(nativeKey(name), value, OPTIONS);
const getItem = async (name: string) =>
  web ? sessionStorage.getItem(webKey(name)) : SecureStore.getItemAsync(nativeKey(name), OPTIONS);
const deleteItem = async (name: string) =>
  web ? sessionStorage.removeItem(webKey(name)) : SecureStore.deleteItemAsync(nativeKey(name), OPTIONS);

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
  await setItem(ACCESS_KEY, tokens.accessToken);
  await setItem(REFRESH_KEY, tokens.refreshToken);
  // The user object (id, email, role) is small and lets the app start offline.
  await setItem(USER_KEY, JSON.stringify(tokens.user));
}

export async function getAccessToken(): Promise<string | null> {
  cachedAccessToken ??= await getItem(ACCESS_KEY);
  return cachedAccessToken;
}

export function getRefreshToken(): Promise<string | null> {
  return getItem(REFRESH_KEY);
}

export async function getStoredUser(): Promise<User | null> {
  const raw = await getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  cachedAccessToken = null;
  await deleteItem(ACCESS_KEY);
  await deleteItem(REFRESH_KEY);
  await deleteItem(USER_KEY);
}

/** The driver token, kept in memory: the trip list polls every 3 s. undefined = not read yet. */
let cachedDriverToken: string | null | undefined;

/** The driver logged in on this device and their session token (POST /drivers/login). */
export async function saveDriver(driver: Driver, token: string): Promise<void> {
  cachedDriverToken = token;
  await setItem(DRIVER_TOKEN_KEY, token);
  await setItem(DRIVER_KEY, JSON.stringify({ id: driver.id, name: driver.name }));
}

/** The logged-in driver; null when nobody is, or a phone kept a driver from before codes (no token). */
export async function getStoredDriver(): Promise<Driver | null> {
  const raw = await getItem(DRIVER_KEY);
  if (!raw || !(await getItem(DRIVER_TOKEN_KEY))) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Driver>;
    return typeof parsed.id === "string" && typeof parsed.name === "string" ? { id: parsed.id, name: parsed.name } : null;
  } catch {
    return null;
  }
}

export async function getDriverToken(): Promise<string | null> {
  if (cachedDriverToken === undefined) cachedDriverToken = await getItem(DRIVER_TOKEN_KEY);
  return cachedDriverToken;
}

export async function clearDriver(): Promise<void> {
  cachedDriverToken = null;
  await deleteItem(DRIVER_TOKEN_KEY);
  await deleteItem(DRIVER_KEY);
}
