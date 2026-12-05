/**
 * services/imagePicker.ts
 *
 * What: lets the user pick a photo and returns it as base64 for runAi.
 * Why:  vision tasks (e.g. "extract") take `imageBase64`. The photo is
 *       compressed first so it stays well under the backend's 6 MB limit
 *       for POST /ai/run (AI_MAX_BODY_BYTES).
 */
import * as ImagePicker from "expo-image-picker";

/** Keep some room below the backend's default 6 MB body limit. */
const MAX_BASE64_CHARS = 5_500_000;

export interface PickedImage {
  base64: string;
  /** Local URI, only for showing a preview. */
  uri: string;
}

export class ImageTooLargeError extends Error {
  constructor() {
    super("This photo is too large. Pick a smaller one or crop it.");
    this.name = "ImageTooLargeError";
  }
}

/** Returns null when the user cancels or refuses the permission. */
export async function pickImageBase64(): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    base64: true,
    // JPEG quality 0-1: 0.5 keeps text readable and the upload small.
    quality: 0.5,
    exif: false, // never send location or camera details
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset?.base64) return null;
  if (asset.base64.length > MAX_BASE64_CHARS) throw new ImageTooLargeError();
  return { base64: asset.base64, uri: asset.uri };
}
