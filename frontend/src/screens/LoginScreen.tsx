/**
 * screens/LoginScreen.tsx
 *
 * What: email + password form that can log in or create an account.
 * Why:  the only way into the app. The password is sent once to the
 *       backend, is never stored on the phone and is cleared from the
 *       input right after success.
 */
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppButton } from "../components/AppButton";
import { AppTextField } from "../components/AppTextField";
import { Screen } from "../components/Screen";
import { Banner } from "../components/StateViews";
import { API_BASE_URL, API_USES_HTTPS } from "../config/api";
import { PROJECT } from "../config/project";
import { useAuth } from "../services/AuthContext";
import { ApiError, errorMessage } from "../services/apiClient";
import { useWebStrings } from "../web/i18n/useWebStrings";
import { useTheme } from "../theme/ThemeContext";
import { fontSize, fontWeight, iconSize, lineHeight, radius, spacing } from "../theme/tokens";

/** Same rule as the backend (POST /auth/register). */
const MIN_PASSWORD_LENGTH = 12;

export function LoginScreen() {
  const { colors } = useTheme();
  const t = useWebStrings();
  const { signIn, signUp } = useAuth();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const registering = mode === "register";
  const passwordOk = registering ? password.length >= MIN_PASSWORD_LENGTH : password.length > 0;
  const canSubmit = email.trim().length > 0 && passwordOk;

  const submit = async (): Promise<void> => {
    if (!canSubmit || loading) return;
    setLoading(true);
    setError(null);
    try {
      await (registering ? signUp : signIn)(email, password);
      setPassword("");
    } catch (caught) {
      const tooMany = caught instanceof ApiError && caught.status === 429;
      setError(tooMany ? t.login.tooMany : errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = (): void => {
    setMode(registering ? "login" : "register");
    setError(null);
  };

  return (
    <Screen scroll edges={["top", "left", "right", "bottom"]}>
      <View style={styles.header}>
        {/* Stand-in mark until the team has a logo. */}
        <View style={[styles.mark, { backgroundColor: colors.primary }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[styles.markText, { color: colors.onPrimary }]}>{PROJECT.displayName.charAt(0)}</Text>
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {PROJECT.displayName}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>{PROJECT.tagline}</Text>
      </View>

      <Text style={[styles.formTitle, { color: colors.text }]}>{registering ? t.login.createTitle : t.login.loginTitle}</Text>

      <View style={styles.form}>
        <AppTextField
          label={t.login.email}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="username"
          placeholder="you@example.com"
        />
        <AppTextField
          label={registering ? t.login.passwordMin(MIN_PASSWORD_LENGTH) : t.login.password}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={registering ? "new-password" : "current-password"}
          textContentType={registering ? "newPassword" : "password"}
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        {error ? <Banner tone="danger" message={error} /> : null}
        <AppButton
          label={registering ? t.login.createAccount : t.login.logIn}
          icon={registering ? "person-add-outline" : "log-in-outline"}
          loading={loading}
          disabled={!canSubmit}
          onPress={() => void submit()}
        />
        <AppButton
          variant="ghost"
          label={registering ? t.login.haveAccount : t.login.newAccount}
          onPress={toggleMode}
        />
      </View>

      <View style={styles.footer}>
        {!API_USES_HTTPS ? (
          <Banner tone="warning" message={t.login.plainHttp} />
        ) : null}
        <Text style={[styles.server, { color: colors.textMuted }]}>Server: {API_BASE_URL}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs, marginTop: spacing.xxl },
  mark: { width: iconSize.xl, height: iconSize.xl, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  markText: { fontSize: fontSize.heading, fontWeight: fontWeight.heavy },
  title: { fontSize: fontSize.heading, lineHeight: lineHeight.heading, fontWeight: fontWeight.heavy },
  subtitle: { fontSize: fontSize.body, lineHeight: lineHeight.body },
  formTitle: { fontSize: fontSize.title, lineHeight: lineHeight.title, fontWeight: fontWeight.bold, marginTop: spacing.xl },
  form: { gap: spacing.lg },
  footer: { gap: spacing.sm, marginTop: "auto" },
  server: { fontSize: fontSize.small, textAlign: "center" },
});
