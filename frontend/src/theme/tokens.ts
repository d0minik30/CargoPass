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
import { OPERATOR_WEB } from "./look";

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
// Look "Clean" (operator web only): white page, one blue for actions and soft blue highlights,
// thin grey lines, small corners, soft-tinted status colours. The driver app keeps the road-sign look.
export const calmLightPalette: Palette = {
  background: "#FFFFFF",
  surface: "#FFFFFF",
  text: "#111111",
  textMuted: "#62625E",
  border: "#E4E4E1",
  primary: "#2563EB",
  onPrimary: "#FFFFFF",
  primarySoft: "#EAF1FE",
  success: "#15803D",
  successSoft: "#ECFDF3",
  warning: "#B45309",
  warningSoft: "#FFF7E6",
  danger: "#B91C1C",
  onDanger: "#FFFFFF",
  dangerSoft: "#FEF2F2",
  accent: "#EAF1FE",
  onAccent: "#1D4ED8",
};

export const calmDarkPalette: Palette = {
  background: "#0F141A",
  surface: "#171D25",
  text: "#E6EAF0",
  textMuted: "#9AA4B2",
  border: "#2A323D",
  primary: "#5B8DEF",
  onPrimary: "#0F141A",
  primarySoft: "#1B2A44",
  success: "#4ADE80",
  successSoft: "#132A1E",
  warning: "#FBBF24",
  warningSoft: "#2E2410",
  danger: "#F87171",
  onDanger: "#0F141A",
  dangerSoft: "#2E1517",
  accent: "#1B2A44",
  onAccent: "#A9C4FA",
};

export const qrColors = { background: "#FFFFFF", foreground: "#0A0A0A" } as const;

/**
 * Real-world objects drawn in the app keep their real colours in both themes (like the QR code):
 * the EU number plate (blue band, yellow stars, black on white) and the red-white border barrier.
 */
export const plateColors = { band: "#003399", stars: "#FFCC00", bandText: "#FFFFFF", body: "#FFFFFF", text: "#0A0A0A", edge: "#0A0A0A" } as const;
export const roadColors = { barrierRed: "#D7261E", barrierWhite: "#FFFFFF", sign: "#FFCE00", onSign: "#0A0A0A" } as const;

/** Distances between things, in density-independent pixels. */
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Office web: small, sharp corners; driver app: rounder, for thumbs. */
export const radius = OPERATOR_WEB ? ({ sm: 4, md: 6, lg: 8, pill: 999 } as const) : ({ sm: 8, md: 12, lg: 16, pill: 999 } as const);

export const fontSize = { small: 13, body: 16, title: 20, heading: 28 } as const;

/**
 * Driver app: Overpass (the open take on the US highway-sign alphabet) for text, headings, labels and buttons;
 * Overpass Mono for codes read out loud (UIT, plates): a clear 0 / O and 1 / l / I.
 * Four files, loaded in App.tsx. Each weight is its own family: set `fontFamily`, not `fontWeight`,
 * or Android falls back to the system font.
 */
const OVERPASS = {
  regular: "Overpass_400Regular",
  medium: "Overpass_500Medium",
  semibold: "Overpass_600SemiBold",
  // shortcut: old names kept so no screen had to change; `bold`, `condensed` and `condensedBold` are
  // Overpass 600 now (not bold, not condensed). Rename when the screens are next touched.
  bold: "Overpass_600SemiBold",
  condensed: "Overpass_600SemiBold",
  condensedBold: "Overpass_600SemiBold",
  mono: "OverpassMono_600SemiBold",
} as const;

/**
 * Office web: Inter for reading (body, labels), Overpass (the highway-sign alphabet, as on the
 * driver's phone) for headings, buttons and badges, so both sides wear the same road-sign voice;
 * codes keep Overpass Mono. Same keys as above.
 */
const INTER: Record<keyof typeof OVERPASS, string> = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: OVERPASS.semibold,
  bold: OVERPASS.semibold,
  condensed: OVERPASS.semibold,
  condensedBold: OVERPASS.semibold,
  mono: OVERPASS.mono,
};

export const fontFamily = OPERATOR_WEB ? INTER : OVERPASS;

/** Button labels: plain case on the office web, road-sign capitals on the driver app. */
export const buttonText = OPERATOR_WEB
  ? ({ textTransform: "none", letterSpacing: 0 } as const)
  : ({ textTransform: "uppercase", letterSpacing: 0.8 } as const);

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
/** The driver's main action on a screen: 76 dp, for gloved hands in a cab (taste audit). */
export const LARGE_TOUCH_SIZE = 76;
