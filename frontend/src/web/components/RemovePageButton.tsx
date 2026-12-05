/**
 * web/components/RemovePageButton.tsx
 *
 * What: "Remove page" button that asks "Remove this page? It cannot be undone." before calling `onRemove`.
 * Why:  removing a stored page cannot be undone; one request only, and a failure keeps the page and says why.
 *       Callers pass `key` (the page id) so the confirm row resets when the page changes.
 */
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { errorMessage } from "../../services/apiClient";
import { useTheme } from "../../theme/ThemeContext";
import { useWebStrings } from "../i18n/useWebStrings";
import { fontFamily, fontSize, lineHeight, spacing } from "../../theme/tokens";
import { AppButton } from "../../components/AppButton";
import { Banner } from "../../components/StateViews";

/** `confirmText` / `confirmLabel` / `errorTitle`: the same two-step confirm for another thing to delete (a draft). */
export function RemovePageButton({ label, onRemove, disabled = false, confirmText, confirmLabel, errorTitle }: { label: string; onRemove: () => Promise<void>; disabled?: boolean; confirmText?: string; confirmLabel?: string; errorTitle?: string }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onRemove();
      setAsking(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.gap}>
      {asking ? (
        <View style={styles.gap}>
          <Text style={[styles.text, { color: colors.text }]}>{confirmText ?? t.pages.confirm}</Text>
          <View style={styles.actions}>
            <AppButton label={confirmLabel ?? t.pages.remove} icon="trash-outline" variant="danger" loading={busy} disabled={busy} onPress={() => void confirm()} />
            <AppButton label={t.common.cancel} variant="ghost" disabled={busy} onPress={() => { setAsking(false); setError(null); }} />
          </View>
        </View>
      ) : (
        <AppButton label={label} icon="trash-outline" variant="secondary" disabled={disabled} onPress={() => setAsking(true)} />
      )}
      {error ? <Banner tone="danger" title={errorTitle ?? t.pages.couldNotRemove} message={error} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sm },
  text: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
