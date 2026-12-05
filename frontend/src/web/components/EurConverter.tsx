/**
 * web/components/EurConverter.tsx
 *
 * What: "Convert from EUR" under a goods line's lei value: an EUR amount → lei at the BNR rate of the invoice date.
 * Why:  values read from an EUR invoice are converted by the backend; a value typed by hand from one was not.
 */
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppButton } from "../../components/AppButton";
import { AppTextField } from "../../components/AppTextField";
import { Banner } from "../../components/StateViews";
import { ApiError, errorMessage } from "../../services/apiClient";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, lineHeight, spacing } from "../../theme/tokens";
import { useWebStrings } from "../i18n/useWebStrings";
import { eurToLei } from "../logic/eurToLei";
import { parseNumber } from "../logic/parseNumber";
import { getRate } from "../services/shipments";

/** `date`: the invoice date (YYYY-MM-DD) when read; otherwise the server takes today's rate. `onLei` gets the lei text to save. */
export function EurConverter({ date, onLei }: { date?: string | null; onLei: (text: string) => void }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const [open, setOpen] = useState(false);
  const [eur, setEur] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const amount = parseNumber(eur);

  const convert = async () => {
    if (busy || typeof amount !== "number") return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
      const { rate, date: rateDay } = await getRate("EUR", day);
      const lei = eurToLei(amount, rate);
      onLei(String(lei));
      setDone(t.fields.converted(String(amount), rate, rateDay, lei));
    } catch (caught) {
      setError(caught instanceof ApiError && caught.status === 404 ? t.fields.noRate : errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <AppButton label={t.fields.convertEur} icon="swap-horizontal" variant="ghost" onPress={() => setOpen(true)} style={styles.start} />;
  return (
    <View style={styles.box}>
      <AppTextField label={t.fields.eurAmount} value={eur} onChangeText={(v) => { setEur(v); setDone(null); }} keyboardType="decimal-pad" />
      {amount === undefined ? <Text style={[styles.note, { color: colors.danger }]}>{t.review.noThousands}</Text> : null}
      <View style={styles.row}>
        <AppButton label={t.fields.convert} icon="swap-horizontal" variant="secondary" loading={busy} disabled={typeof amount !== "number"} onPress={() => void convert()} />
        <AppButton label={t.common.cancel} variant="ghost" disabled={busy} onPress={() => { setOpen(false); setError(null); setDone(null); }} />
      </View>
      {done ? <Text style={[styles.note, { color: colors.textMuted }]} accessibilityLiveRegion="polite">{done}</Text> : null}
      {error ? <Banner tone="danger" title={t.fields.couldNotConvert} message={error} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: "flex-start" },
  box: { gap: spacing.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  note: { fontFamily: fontFamily.regular, fontSize: fontSize.small, lineHeight: lineHeight.small },
});
