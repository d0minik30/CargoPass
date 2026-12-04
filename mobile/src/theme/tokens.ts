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
  danger: string;
  /** Text and icons on a `danger` background. */
  onDanger: string;
  dangerSoft: string;
}

export const lightPalette: Palette = {
  background: "#F4F6FB",
  surface: "#FFFFFF",
  text: "#0F172A",
  textMuted: "#5B6B82",
  border: "#DDE3EE",
  primary: PROJECT.colors.primaryLight,
  onPrimary: "#FFFFFF",
  primarySoft: "#E3EBFD",
  success: "#15803D",
  warning: "#B45309",
  warningSoft: "#FEF3C7",
  danger: "#C62828",
  onDanger: "#FFFFFF",
  dangerSoft: "#FDE4E4",
};

export const darkPalette: Palette = {
  background: "#0B1220",
  surface: "#141D2E",
  text: "#F1F5F9",
  textMuted: "#9AA8BD",
  border: "#27344D",
  primary: PROJECT.colors.primaryDark,
  onPrimary: "#0B1220",
  primarySoft: "#1B2B4D",
  success: "#4ADE80",
  warning: "#FBBF24",
  warningSoft: "#3A2C0B",
  danger: "#F87171",
  onDanger: "#0B1220",
  dangerSoft: "#3B1717",
};

/** Distances between things, in density-independent pixels. */
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const fontSize = { small: 13, body: 16, title: 20, heading: 28 } as const;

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
