/**
 * app.config.ts
 *
 * What: the Expo app configuration (name, icons, native plugins) plus the
 *       address of the backend. Names and ids come from src/config/project.ts.
 * Why:  the API address comes from the environment (frontend/.env ->
 *       EXPO_PUBLIC_API_URL), so nothing is hardcoded in the screens.
 *
 * SECURITY NOTES
 *   - There is NO AI key here and there must never be one. The phone talks
 *     only to our backend; the backend talks to the AI.
 *   - EXPO_PUBLIC_* values are bundled into the app and readable by anyone
 *     who has the app. A server URL is fine; a secret is not.
 *   - Development uses http:// on your Wi-Fi. Production MUST use https://.
 */
import type { ExpoConfig } from "expo/config";
// The ".ts" extension lets Node load this file directly when Expo reads the config.
import { PROJECT } from "./src/config/project.ts";

// 10.0.2.2 is how the Android emulator reaches "localhost" of your computer.
// On a real phone set EXPO_PUBLIC_API_URL to your computer's LAN address,
// for example http://192.168.1.50:3000 (see frontend/README.md).
const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:3000";

const config: ExpoConfig = {
  name: PROJECT.displayName,
  slug: PROJECT.slug,
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  // "automatic" = follow the phone's light/dark setting.
  userInterfaceStyle: "automatic",
  ios: {
    supportsTablet: true,
    bundleIdentifier: PROJECT.appId,
  },
  android: {
    package: PROJECT.appId,
    adaptiveIcon: {
      backgroundColor: PROJECT.colors.iconBackground,
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
  },
  // The CargoPass pass mark (as in the office header) as the browser tab icon.
  web: { favicon: "./assets/favicon.png" },
  plugins: [
    // shortcut: plain http to the laptop's IP on the demo hotspot; a real build talks HTTPS only (see GAPS).
    ["expo-build-properties", { android: { usesCleartextTraffic: true } }],
    "expo-secure-store",
    "expo-font",
    [
      "expo-image-picker",
      {
        photosPermission: `${PROJECT.displayName} uses your photos only when you pick one to analyse.`,
        cameraPermission: `${PROJECT.displayName} uses the camera only when you take a photo to analyse.`,
        // No video recording, so no microphone permission.
        microphonePermission: false,
      },
    ],
  ],
  extra: { apiBaseUrl },
};

export default config;
