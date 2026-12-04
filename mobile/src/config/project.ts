/**
 * config/project.ts
 *
 * What: the app's name, ids and brand colours, in ONE place.
 * Why:  this is a hackathon template. On theme day change these values
 *       (and backend/src/config/project.ts) and the whole app is renamed.
 *       app.config.ts reads this file, so the installed app's name, slug
 *       and Android package follow automatically.
 *
 * Keep this file free of React Native imports: app.config.ts runs in Node.
 */
export const PROJECT = {
  /** Shown under the icon and on the login screen. */
  displayName: "HackApp",
  /** Expo slug: lowercase letters, digits and dashes. */
  slug: "hackapp",
  /** Android package / iOS bundle id. Must be unique on the Play Store. */
  appId: "com.hackapp.app",
  /** One line under the name on the login screen. */
  tagline: "Hackathon template",
  /** Brand colours, also used for the Android adaptive icon background. */
  colors: {
    primaryLight: "#2457D6",
    primaryDark: "#7AA7FF",
    iconBackground: "#0B1220",
  },
} as const;
