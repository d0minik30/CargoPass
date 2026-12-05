/**
 * web/services/pickPdf.ts
 *
 * What: lets the operator choose a PDF (an invoice that came by e-mail) and returns it as a data URL.
 * Why:  most invoices reach the office as PDFs; the image picker cannot choose one.
 */
import { Platform } from "react-native";

/** True where the PDF chooser works (the operator web app). */
export const canPickPdf = Platform.OS === "web";

// shortcut: web only (the operator app runs in the browser); on Android the office adds photos.
export function pickPdfBase64(): Promise<string | null> {
  if (!canPickPdf) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Could not read the file."));
      reader.readAsDataURL(file);
    };
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
