/**
 * app/screens/DriverLoginScreen.tsx
 *
 * What: the driver side's first page: one field for the code the office gave this driver
 *       ("K7QM-4TXP", shown once in the office's Settings) and Log in. No list of names: a phone
 *       never learns who else drives for the company.
 * Why:  the code ties this phone to one driver; their trips and UIT codes need that driver's token.
 */
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppButton } from "../../components/AppButton";
import { AppTextField } from "../../components/AppTextField";
import { Banner } from "../../components/StateViews";
import { errorMessage } from "../../services/apiClient";
import { useDriver } from "../services/DriverContext";
import { useStrings } from "../../i18n/LanguageContext";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, lineHeight, spacing } from "../../theme/tokens";
import { DRIVER_MAX_WIDTH } from "./MyTripsScreen";

const CODE_LENGTH = 8;

/** "k7qm4t" → "K7QM-4T": capitals, no spaces, the dash after 4 (the server accepts any of these). */
export function formatCode(typed: string): string {
  const clean = typed.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, CODE_LENGTH);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export function DriverLoginScreen() {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { logIn } = useDriver();
  const s = useStrings();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const complete = code.replace("-", "").length === CODE_LENGTH;

  const submit = async (): Promise<void> => {
    if (!complete || busy) return;
    setBusy(true);
    setError(null);
    try {
      await logIn(code);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.page, { paddingBottom: spacing.lg + bottom }]} keyboardShouldPersistTaps="handled">
      <Text style={[styles.hint, { color: colors.textMuted }]}>{s.login.hint}</Text>
      <AppTextField
        label={s.login.code}
        value={code}
        onChangeText={(typed) => {
          setCode(formatCode(typed));
          setError(null);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={CODE_LENGTH + 1}
        placeholder="K7QM-4TXP"
        editable={!busy}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        style={styles.code}
      />
      {error ? <Banner tone="danger" title={s.login.notLoggedIn} message={error} /> : null}
      <AppButton label={s.login.logIn} icon="log-in-outline" loading={busy} disabled={!complete} onPress={() => void submit()} size="large" />
      <Text style={[styles.hint, { color: colors.textMuted }]}>{s.login.noCode}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.lg, width: "100%", maxWidth: DRIVER_MAX_WIDTH, alignSelf: "center" },
  hint: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
  code: { fontFamily: fontFamily.mono, fontSize: fontSize.title + 6, letterSpacing: 3, textAlign: "center" },
});
