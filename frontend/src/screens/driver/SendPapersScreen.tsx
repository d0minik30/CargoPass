/**
 * screens/driver/SendPapersScreen.tsx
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
import { errorMessage } from "../../services/apiClient";
import { useCurrentDriver } from "../../services/DriverContext";
import { sendTripPhoto, startPapers } from "../../services/driver";
import { ImageTooLargeError, pickImageBase64, type PickedImage } from "../../services/imagePicker";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { DocumentKind } from "../../types";
import { DRIVER_MAX_WIDTH } from "./MyTripsScreen";
import { isPlate, normalisePlate } from "./tripState";

const SLOTS: { kind: DocumentKind; label: string }[] = [
  { kind: "cmr", label: "CMR" },
  { kind: "invoice", label: "Invoice · Factură" },
  { kind: "aviz", label: "Aviz" },
];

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

  const cleanPlate = normalisePlate(plate);
  const plateOk = existingTrip !== null || isPlate(plate);
  const photoCount = Object.keys(photos).length;

  useLayoutEffect(() => {
    if (existingTrip) navigation.setOptions({ title: "Add photos" });
  }, [navigation, existingTrip]);

  const addPhoto = async (kind: DocumentKind, source: () => Promise<PickedImage | null>): Promise<void> => {
    setError(null);
    try {
      const picked = await source();
      if (picked) setPhotos((current) => ({ ...current, [kind]: picked }));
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
        await sendTripPhoto(driver.id, id, kind, photo.base64);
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
          ? "Photograph the CMR or aviz for this trip. The office sees them with the shipment."
          : "Photograph the papers you got at loading. The office reads them and sends the declaration; the UIT code then appears in My trips."}
      </Text>

      {existingTrip ? null : (
        <AppTextField
          label="Truck plate"
          value={plate}
          onChangeText={setPlate}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={30}
          editable={!tripId && !sending}
          placeholder="CJ12ABC"
        />
      )}
      {!existingTrip && plate !== "" && !plateOk ? <Text style={[styles.fieldError, { color: colors.danger }]}>Use capitals and digits, for example CJ12ABC.</Text> : null}

      {slots.map(({ kind, label }) => {
        const photo = photos[kind];
        const isSent = sent.includes(kind);
        return (
          <View key={kind} style={[styles.slot, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.slotLabel, { color: colors.text }]}>{label}</Text>
            {photo ? (
              <View style={styles.slotRow}>
                <Image source={{ uri: photo.uri }} style={[styles.thumb, { borderColor: colors.border }]} accessibilityLabel={`${label} photo`} />
                <Text style={[styles.slotState, { color: isSent ? colors.success : colors.textMuted }]}>{isSent ? "Sent" : "Ready to send"}</Text>
                {!isSent ? <AppButton label="Remove" icon="trash-outline" variant="ghost" disabled={sending} onPress={() => removePhoto(kind)} /> : null}
              </View>
            ) : (
              <View style={styles.slotRow}>
                <AppButton label="Take photo" icon="camera" variant="secondary" disabled={sending} onPress={() => void addPhoto(kind, takePhoto)} style={styles.flex} />
                <AppButton label="Choose" icon="images-outline" variant="ghost" disabled={sending} onPress={() => void addPhoto(kind, pickImageBase64)} />
              </View>
            )}
          </View>
        );
      })}

      {error ? <Banner tone="danger" title="Not sent" message={error} /> : null}

      <AppButton
        label={error ? "Try again" : photoCount > 1 ? `Send ${photoCount} photos` : existingTrip ? "Send photo" : "Send papers"}
        icon="paper-plane"
        loading={sending}
        disabled={!plateOk || photoCount === 0}
        accessibilityHint="Sends the papers to the office"
        onPress={() => void send()}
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
});
