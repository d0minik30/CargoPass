/**
 * app/services/pickPdf.ts
 *
 * What: lets the driver pick a PDF (an invoice or CMR they got by e-mail or WhatsApp) and returns
 *       it as base64, like the office's "Add photo or PDF".
 * Why:  not every paper is on paper: an e-mailed PDF is sharper than a photo of a printout.
 */
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";

/** Same room as photos: below the backend's 6 MB body limit once base64 grows it by a third. */
const MAX_PDF_BYTES = 4_000_000;

export interface PickedPdf {
  base64: string;
  name: string;
}

export class PdfTooLargeError extends Error {
  constructor() {
    super("This PDF is too large (over 4 MB). Send a photo of the paper instead.");
    this.name = "PdfTooLargeError";
  }
}

/** Returns null when the driver cancels. */
export async function pickPdf(): Promise<PickedPdf | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true, multiple: false });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  if ((asset.size ?? asset.file?.size ?? 0) > MAX_PDF_BYTES) throw new PdfTooLargeError();
  const base64 = Platform.OS === "web" && asset.file ? await webBase64(asset.file) : await new File(asset.uri).base64();
  return { base64, name: asset.name };
}

async function webBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
