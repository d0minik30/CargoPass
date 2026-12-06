/**
 * web/components/OfficeHeader.tsx
 *
 * What: the right side of the office header, like any desktop web app: the main menu (Shipments,
 *       Drivers, Settings), our company as declared to ANAF, RO | EN, and an "Office" label (screen readers also hear the e-mail signed in).
 *       On a narrow window the company and the menu labels make room.
 * Why:  the office runs on a laptop; a phone-style tab bar at the bottom looked out of place.
 */
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, type NavigationProp, type ParamListBase } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { focusRing } from "../../components/focusRing";
import { LanguageSwitch } from "../../i18n/LanguageContext";
import { useAuth } from "../../services/AuthContext";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, radius, spacing } from "../../theme/tokens";
import type { MainTabParamList } from "../../navigation/types";
import { useWebStrings } from "../i18n/useWebStrings";
import { getCompany } from "../services/shipments";
import { ParcelIcon, TruckIcon } from "./NavIcons";

/** Below this window width the header drops the wordmark text and the "Office" label so nothing overlaps. */
export const NARROW_HEADER = 600;

type IconDraw = (p: { size: number; color: string }) => React.ReactElement;
const SECTIONS: Array<{ tab: keyof MainTabParamList; Icon: IconDraw }> = [
  { tab: "Shipments", Icon: ParcelIcon },
  { tab: "Drivers", Icon: TruckIcon },
  { tab: "Settings", Icon: (p) => <Ionicons name="settings-outline" {...p} /> },
];

export function OfficeHeaderRight({ active }: { active: keyof MainTabParamList }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const { state } = useAuth();
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const { width } = useWindowDimensions();
  const [company, setCompany] = useState<{ name: string; cui: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getCompany().then(
      (found) => !cancelled && setCompany(found),
      () => undefined, // the header works without it
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const email = state.status === "signedIn" ? state.user.email : null;
  const roomy = width >= 1100;

  return (
    <View style={styles.row}>
      <View style={styles.menu} accessibilityRole="menubar" accessibilityLabel={t.header.menu}>
        {SECTIONS.map(({ tab, Icon }) => {
          const on = tab === active;
          const label = { Shipments: t.tabs.shipments, Drivers: t.tabs.drivers, Settings: t.tabs.settings }[tab];
          return (
            <Pressable
              key={tab}
              onPress={() => navigation.getParent()?.navigate(tab)}
              accessibilityRole="menuitem"
              accessibilityLabel={label}
              accessibilityState={{ selected: on }}
              style={(s) => [styles.item, { backgroundColor: on ? colors.primarySoft : s.pressed ? colors.background : "transparent" }, focusRing(s, colors.text)]}
            >
              <Icon size={iconSize.sm} color={on ? colors.primary : colors.textMuted} />
              {width >= 760 ? <Text style={[styles.itemText, { color: on ? colors.primary : colors.text }]}>{label}</Text> : null}
            </Pressable>
          );
        })}
      </View>

      {company && roomy ? (
        <View style={[styles.company, { borderColor: colors.border }]} accessible accessibilityLabel={t.header.company(company.name, company.cui)}>
          <Ionicons name="business-outline" size={iconSize.sm} color={colors.textMuted} />
          <View>
            <Text style={[styles.companyName, { color: colors.text }]} numberOfLines={1}>{company.name}</Text>
            <Text style={[styles.companyCui, { color: colors.textMuted }]}>CUI {company.cui}</Text>
          </View>
        </View>
      ) : null}

      <LanguageSwitch />

      {email && width >= NARROW_HEADER ? (
        // With OFFICE_LOGIN=off everyone is the built-in office account: "Office" says more than an initial.
        <View style={[styles.user, { borderColor: colors.border }]} accessible accessibilityLabel={t.header.signedInAs(email)}>
          <Ionicons name="person-circle-outline" size={iconSize.md} color={colors.textMuted} />
          <Text style={[styles.userText, { color: colors.text }]}>{t.header.office}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginRight: spacing.md },
  menu: { flexDirection: "row", gap: spacing.xs },
  item: { minHeight: MIN_TOUCH_SIZE, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.md },
  itemText: { fontFamily: fontFamily.semibold, fontSize: fontSize.body },
  company: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderLeftWidth: 1, maxWidth: 260 },
  companyName: { fontFamily: fontFamily.semibold, fontSize: fontSize.small },
  companyCui: { fontFamily: fontFamily.mono, fontSize: fontSize.small - 1 },
  user: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingLeft: spacing.sm, paddingRight: spacing.md, borderWidth: 1, borderRadius: radius.pill },
  userText: { fontFamily: fontFamily.semibold, fontSize: fontSize.body },
});
