/**
 * app/i18n/driverErrors.ts
 *
 * What: the driver app's error message for anything a request threw, in the driver's language,
 *       chosen by the server's error code (the server's own message is English).
 * Why:  a Romanian driver should not get English errors; the codes are stable, the texts are ours.
 */
import { ApiError } from "../../services/apiClient";
import { ImageTooLargeError } from "../../services/imagePicker";
import { PdfTooLargeError } from "../services/pickPdf";
import type { Strings } from "./strings";

const BY_CODE: Record<string, keyof Strings["errors"]> = {
  NETWORK_ERROR: "network",
  TIMEOUT: "timeout",
  WRONG_CODE: "wrongCode",
  NOT_FOUND: "notYours",
  WRONG_STATUS: "changed",
  SAME_PLATE: "samePlate",
  TRUCK_CHANGE_PENDING: "truckPending",
  TOO_MANY_PAPERS: "tooManyPapers",
  TRIP_RUNNING: "tripRunning",
  VALIDATION_ERROR: "checkInput",
  RATE_LIMITED: "tooManyTries",
  AI_OUTPUT_INVALID: "readFailed",
};

export function driverError(caught: unknown, s: Strings): string {
  if (caught instanceof ImageTooLargeError) return s.errors.photoTooLarge;
  if (caught instanceof PdfTooLargeError) return s.errors.pdfTooLarge;
  if (caught instanceof ApiError) {
    if (caught.code === "PHOTO_UNREADABLE") return s.papers.unreadable;
    const key = BY_CODE[caught.code];
    if (key) return s.errors[key];
  }
  return s.errors.generic;
}
