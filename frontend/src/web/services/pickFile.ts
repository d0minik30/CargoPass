/**
 * web/services/pickFile.ts
 *
 * What: one chooser for a paper: a photo or a PDF. A PDF is sent as it is; a photo is scaled down
 *       (longest side 2000 px) and saved as JPEG, so it stays well under the backend's body limit.
 * Why:  one "Add photo or PDF" button instead of two. Off the web, the photo picker is used.
 */
import { Platform } from "react-native";
import { ImageTooLargeError, pickImageBase64 } from "../../services/imagePicker";
import type { PaperFile } from "./shipments";

const MAX_SIDE = 2000;
/** Same room below the backend's 6 MB limit as services/imagePicker.ts. */
const MAX_CHARS = 5_500_000;

const readAsDataUrl = (file: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });

async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("This photo cannot be opened. Use a JPEG or PNG."));
      img.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    // JPEG 0.7 keeps small print readable for the model.
    return canvas.toDataURL("image/jpeg", 0.7);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Null when cancelled. */
export async function pickPaperFile(): Promise<PaperFile | null> {
  if (Platform.OS !== "web") {
    const image = (await pickImageBase64())?.base64;
    return image ? { imageBase64: image } : null;
  }
  const file = await new Promise<File | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*,application/pdf";
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
  if (!file) return null;
  const data = file.type === "application/pdf" ? await readAsDataUrl(file) : await shrinkPhoto(file);
  if (data.length > MAX_CHARS) throw new ImageTooLargeError();
  return file.type === "application/pdf" ? { pdfBase64: data } : { imageBase64: data };
}
