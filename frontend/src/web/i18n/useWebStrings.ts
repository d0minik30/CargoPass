/**
 * web/i18n/useWebStrings.ts
 *
 * What: the operator app's texts in the chosen language (the RO | EN switch, shared with the driver app).
 */
import { useLang } from "../../i18n/LanguageContext";
import { WEB_STRINGS, type WebStrings } from "./strings";

export function useWebStrings(): WebStrings {
  return WEB_STRINGS[useLang()];
}
