/**
 * config/api.ts
 *
 * What: the backend address the app talks to.
 * Why:  it is read from app.config.ts (which reads EXPO_PUBLIC_API_URL), so
 *       pointing the phone at another server needs no code change.
 */
import Constants from "expo-constants";

const fromConfig: unknown = Constants.expoConfig?.extra?.apiBaseUrl;

/** Never ends with a slash, so paths like "/items" can be appended. */
export const API_BASE_URL = (typeof fromConfig === "string" ? fromConfig : "http://10.0.2.2:3000").replace(/\/+$/, "");

/**
 * False for http:// addresses. Plain HTTP is acceptable only on your own
 * Wi-Fi during development: anyone on the network could read the traffic.
 * The Login and Settings screens show a warning when this is false.
 */
export const API_USES_HTTPS = API_BASE_URL.toLowerCase().startsWith("https://");
