/**
 * components/Plate.tsx
 *
 * What: a truck plate drawn as the real EU number plate: the blue band with the ring of yellow
 *       stars and the country letters, then the registration in black on white.
 * Why:  the plate is the one thing a driver and a road check compare by eye; drawn like the
 *       metal one, it reads as a plate at a glance (both apps, both themes: real colours).
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { fontFamily, plateColors } from "../theme/tokens";

/** A Romanian plate: B + 2-3 digits, or a county's 2 letters + 2 digits, then 3 letters. */
const ROMANIAN = /^(B\d{2,3}|[A-Z]{2}\d{2})[A-Z]{3}$/;
const STARS = 12;

/** "BH00TST" → "BH 00 TST" (Romanian layout); other plates as written. */
export function plateText(plate: string): string {
  const m = /^(B|[A-Z]{2})(\d{2,3})([A-Z]{3})$/.exec(plate);
  return m && ROMANIAN.test(plate) ? `${m[1]} ${m[2]} ${m[3]}` : plate;
}

export function Plate({ plate, size = "md", accessibilityLabel }: { plate: string; size?: "sm" | "md" | "lg"; accessibilityLabel?: string }) {
  const s = SIZES[size];
  // Only a plate we recognise gets its country; a foreign one gets the stars alone (never a wrong flag).
  const country = ROMANIAN.test(plate) ? "RO" : null;
  return (
    <View style={[styles.plate, { height: s.height, borderRadius: s.radius }]} accessible accessibilityLabel={accessibilityLabel ?? plate}>
      <View style={[styles.band, { width: s.band }]}>
        <View style={{ width: s.ring, height: s.ring }}>
          {Array.from({ length: STARS }, (_, i) => {
            const a = (i / STARS) * 2 * Math.PI;
            const r = s.ring / 2 - s.star / 2;
            return (
              <View
                key={i}
                style={[styles.star, { width: s.star, height: s.star, borderRadius: s.star / 2, left: s.ring / 2 - s.star / 2 + r * Math.sin(a), top: s.ring / 2 - s.star / 2 - r * Math.cos(a) }]}
              />
            );
          })}
        </View>
        {country ? <Text style={[styles.country, { fontSize: s.country, lineHeight: s.country + 2 }]}>{country}</Text> : null}
      </View>
      <Text style={[styles.text, { fontSize: s.font, paddingHorizontal: s.pad }]} numberOfLines={1}>
        {plateText(plate)}
      </Text>
    </View>
  );
}

const SIZES = {
  sm: { height: 26, band: 16, ring: 10, star: 2, country: 7, font: 14, pad: 6, radius: 3 },
  md: { height: 34, band: 20, ring: 13, star: 2.5, country: 8, font: 18, pad: 8, radius: 4 },
  lg: { height: 44, band: 26, ring: 17, star: 3, country: 10, font: 24, pad: 10, radius: 5 },
} as const;

const styles = StyleSheet.create({
  plate: { alignSelf: "flex-start", flexDirection: "row", alignItems: "stretch", borderWidth: 2, borderColor: plateColors.edge, backgroundColor: plateColors.body, overflow: "hidden" },
  band: { backgroundColor: plateColors.band, alignItems: "center", justifyContent: "center", gap: 1 },
  star: { position: "absolute", backgroundColor: plateColors.stars },
  country: { color: plateColors.bandText, fontFamily: fontFamily.semibold },
  text: { alignSelf: "center", color: plateColors.text, fontFamily: fontFamily.mono, letterSpacing: 0.5 },
});
