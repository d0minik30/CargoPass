/**
 * theme/tokens.ts
 *
 * What: ALL design tokens of the app: colours (light + dark), spacing,
 *       corner radius and font sizes.
 * Why:  the UI is redesigned on theme day. Screens and components never use
 *       raw values, only these tokens, so a full restyle = editing this file
 *       (plus the brand colours in config/project.ts).
 */
import { PROJECT } from "../config/project";

export interface Palette {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  onPrimary: string;
  primarySoft: string;
  success: string;
  warning: string;
  warningSoft: string;
  successSoft: string;
  danger: string;
  /** Text and icons on a `danger` background. */
  onDanger: string;
  dangerSoft: string;
  /** Road-sign yellow: the UIT block and highlights. Never as text on white. */
  accent: string;
  onAccent: string;
}

// Look "C · Road sign": EU road-sign blue, sign yellow, ink on light grey.
export const lightPalette: Palette = {
  background: "#ECEEF1",
  surface: "#FFFFFF",
  text: "#0A0A0A",
  textMuted: "#4A5058",
  border: "#D3D7DD",
  primary: PROJECT.colors.primaryLight,
  onPrimary: "#FFFFFF",
  primarySoft: "#DCE6F4",
  success: "#1C7C3C",
  successSoft: "#DDF0E3",
  warning: "#8A5A00",
  warningSoft: "#FFF1BF",
  danger: "#D7261E",
  onDanger: "#FFFFFF",
  dangerSoft: "#FBE1DF",
  accent: "#FFCE00",
  onAccent: "#0A0A0A",
};

export const darkPalette: Palette = {
  background: "#0A0A0A",
  surface: "#17191C",
  text: "#F2F3F5",
  textMuted: "#A3A9B2",
  border: "#2C3036",
  primary: PROJECT.colors.primaryDark,
  onPrimary: "#0A0A0A",
  primarySoft: "#14294A",
  success: "#5CC27D",
  successSoft: "#12301C",
  warning: "#FFCE00",
  warningSoft: "#332900",
  danger: "#FF6B63",
  onDanger: "#0A0A0A",
  dangerSoft: "#3A1412",
  accent: "#FFCE00",
  onAccent: "#0A0A0A",
};

/** A QR code stays black on white in both themes: scanners need the contrast. */
export const qrColors = { background: "#FFFFFF", foreground: "#0A0A0A" } as const;

/** Distances between things, in density-independent pixels. */
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const fontSize = { small: 13, body: 16, title: 20, heading: 28 } as const;

/**
 * Barlow for text, Barlow Condensed for headings, labels, buttons and codes
 * (loaded in App.tsx). Each weight is its own family: set `fontFamily`, not `fontWeight`,
 * or Android falls back to the system font.
 */
export const fontFamily = {
  regular: "Barlow_400Regular",
  medium: "Barlow_500Medium",
  semibold: "Barlow_600SemiBold",
  bold: "Barlow_700Bold",
  condensed: "BarlowCondensed_600SemiBold",
  condensedBold: "BarlowCondensed_700Bold",
} as const;

export const fontWeight = { regular: "400", medium: "500", semibold: "600", bold: "700", heavy: "800" } as const;

/** Line heights that pair with `fontSize`. */
export const lineHeight = { small: 18, body: 22, title: 26, heading: 34 } as const;

export const iconSize = { sm: 18, md: 22, lg: 28, xl: 56 } as const;

/** Feedback for anything tappable: a small press-in, not a fade. */
export const pressed = { scale: 0.97, opacity: 0.9 } as const;

/** Opacity of disabled controls. */
export const disabledOpacity = 0.45;

/** Accessibility: tappable things are at least 48 dp high (Android guideline). */
export const MIN_TOUCH_SIZE = 48;
