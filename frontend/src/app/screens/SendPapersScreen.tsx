/**
 * app/screens/SendPapersScreen.tsx
 *
 * What: "Send papers" at loading: the truck plate (prefilled from the last trip) and photos of
 *       the CMR, invoice and aviz. Sending starts a draft for the office (POST /drivers/:id/shipments)
 *       and uploads each photo; the trip then waits in My trips until the UIT arrives.
 *       With a `tripId` it only adds photos to that trip (a CMR / aviz from the road).
 * Why:  the papers only exist in the truck; this replaces photographing them into a chat.
 */
import * as ImagePicker from "expo-image-picker";
import React, { useLayoutEffect, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppButton } from "../../components/AppButton";
import { AppTextField } from "../../components/AppTextField";
import { Banner } from "../../components/StateViews";
import type { SendPapersProps } from "../../navigation/types";
import { ApiError, errorMessage } from "../../services/apiClient";
import { useCurrentDriver } from "../services/DriverContext";
import { sendTripPhoto, startPapers } from "../services/driver";
import { ImageTooLargeError, pickImageBase64, type PickedImage } from "../../services/imagePicker";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { DocumentKind } from "../../types";
import { DRIVER_MAX_WIDTH } from "./MyTripsScreen";
import { isPlate, normalisePlate } from "./tripState";
import { useStrings } from "../../i18n/LanguageContext";

const SLOTS: { kind: DocumentKind }[] = [{ kind: "cmr" }, { kind: "invoice" }, { kind: "aviz" }];

/** Same limit as services/imagePicker.ts, below the backend's 6 MB photo body limit. */
const MAX_BASE64_CHARS = 5_500_000;

/** The camera, for the papers in the cab. Returns null when cancelled or the permission is refused. */
async function takePhoto(): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return null;
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], base64: true, quality: 0.5, exif: false });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset?.base64) return null;
  if (asset.base64.length > MAX_BASE64_CHARS) throw new ImageTooLargeError();
  return { base64: asset.base64, uri: asset.uri };
}

export function SendPapersScreen({ route, navigation }: SendPapersProps) {
  const { colors } = useTheme();
  const t = useStrings();
  // Android draws under the button bar: keep the last item (e.g. "Add CMR / aviz photo") above it.
  const { bottom } = useSafeAreaInsets();
  const driver = useCurrentDriver();
  const [plate, setPlate] = useState(route.params.plate ?? "");
  const [photos, setPhotos] = useState<Partial<Record<DocumentKind, PickedImage>>>({});
  // Kept across a failed send, so "Try again" resumes: the draft once, each photo once.
  const existingTrip = route.params.tripId ?? null;
  const slots = existingTrip && !route.params.withInvoice ? SLOTS.filter((s) => s.kind !== "invoice") : SLOTS;
  const [tripId, setTripId] = useState<string | null>(existingTrip);
  const [sent, setSent] = useState<DocumentKind[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Slots whose photo the server refused as blurry or empty (422 PHOTO_UNREADABLE): the driver takes it again.
  const [unreadable, setUnreadable] = useState<DocumentKind[]>([]);

  const cleanPlate = normalisePlate(plate);
  const plateOk = existingTrip !== null || isPlate(plate);
  const photoCount = Object.keys(photos).length;

  useLayoutEffect(() => {
    if (existingTrip) navigation.setOptions({ title: t.papers.addTitle });
  }, [navigation, existingTrip, t]);

  const addPhoto = async (kind: DocumentKind, source: () => Promise<PickedImage | null>): Promise<void> => {
    setError(null);
    try {
      const picked = await source();
      if (picked) {
        setPhotos((current) => ({ ...current, [kind]: picked }));
        setUnreadable((all) => all.filter((k) => k !== kind));
      }
    } catch (caught) {
      setError(caught instanceof ImageTooLargeError ? caught.message : errorMessage(caught));
    }
  };

  const removePhoto = (kind: DocumentKind) =>
    setPhotos((current) => {
      const next = { ...current };
      delete next[kind];
      return next;
    });

  const send = async (): Promise<void> => {
    setSending(true);
    setError(null);
    try {
      const id = tripId ?? (await startPapers(driver.id, cleanPlate)).id;
      setTripId(id);
      const done = [...sent];
      for (const { kind } of slots) {
        const photo = photos[kind];
        if (!photo || done.includes(kind)) continue;
        try {
          await sendTripPhoto(driver.id, id, kind, photo.base64);
        } catch (caught) {
          if (!(caught instanceof ApiError && caught.code === "PHOTO_UNREADABLE")) throw caught;
          // The server decides what a bad photo is; the driver only sees which one to take again.
          removePhoto(kind);
          setUnreadable((all) => [...all.filter((k) => k !== kind), kind]);
          return;
        }
        done.push(kind);
        setSent([...done]);
      }
      navigation.goBack(); // back to the trip or My trips, which show the new photo count
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSending(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.page, { paddingBottom: spacing.lg + bottom }]} keyboardShouldPersistTaps="handled">
      <Text style={[styles.hint, { color: colors.textMuted }]}>
        {existingTrip
          ? t.papers.hintExisting
          : t.papers.hintNew}
      </Text>

      {existingTrip ? null : (
        <AppTextField
          label={t.papers.plate}
          value={plate}
          onChangeText={setPlate}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={30}
          editable={!tripId && !sending}
          placeholder="CJ12ABC"
        />
      )}
      {!existingTrip && plate !== "" && !plateOk ? <Text style={[styles.fieldError, { color: colors.danger }]}>{t.papers.plateError}</Text> : null}

      {slots.map(({ kind }) => {
        const label = t.papers.slot[kind];
        const photo = photos[kind];
        const isSent = sent.includes(kind);
        return (
          <View key={kind} style={[styles.slot, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.slotLabel, { color: colors.text }]}>{label}</Text>
            {unreadable.includes(kind) ? <Text style={[styles.fieldError, styles.noLift, { color: colors.danger }]} accessibilityLiveRegion="polite">{t.papers.unreadable}</Text> : null}
            {photo ? (
              <View style={styles.slotRow}>
                <Image source={{ uri: photo.uri }} style={[styles.thumb, { borderColor: colors.border }]} accessibilityLabel={t.papers.photoOf(label)} />
                <Text style={[styles.slotState, { color: isSent ? colors.success : colors.textMuted }]}>{isSent ? t.papers.sent : t.papers.ready}</Text>
                {!isSent ? <AppButton label={t.papers.remove} icon="trash-outline" variant="ghost" disabled={sending} onPress={() => removePhoto(kind)} /> : null}
              </View>
            ) : (
              <View style={styles.slotRow}>
                <AppButton label={t.papers.takePhoto} icon="camera" variant="secondary" disabled={sending} onPress={() => void addPhoto(kind, takePhoto)} style={styles.flex} size="large" />
                <AppButton label={t.papers.choose} icon="images-outline" variant="ghost" disabled={sending} onPress={() => void addPhoto(kind, pickImageBase64)} size="large" />
              </View>
            )}
          </View>
        );
      })}

      {error ? <Banner tone="danger" title={t.papers.notSent} message={error} /> : null}

      <AppButton
        label={error ? t.common.tryAgain : photoCount > 1 ? t.papers.sendN(photoCount) : existingTrip ? t.papers.sendPhoto : t.papers.title}
        icon="paper-plane"
        loading={sending}
        disabled={!plateOk || photoCount === 0}
        accessibilityHint={t.papers.sendHint}
        onPress={() => void send()}
        size="large"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.md, width: "100%", maxWidth: DRIVER_MAX_WIDTH, alignSelf: "center", flexGrow: 1 },
  hint: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
  fieldError: { fontFamily: fontFamily.medium, fontSize: fontSize.small, lineHeight: lineHeight.small, marginTop: -spacing.sm },
  slot: { borderWidth: 1, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  slotLabel: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.title, lineHeight: lineHeight.title, textTransform: "uppercase" },
  slotRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  slotState: { flex: 1, fontFamily: fontFamily.medium, fontSize: fontSize.body },
  thumb: { width: 64, height: 64, borderRadius: radius.sm, borderWidth: 1 },
  flex: { flex: 1 },
  noLift: { marginTop: 0 },
});
