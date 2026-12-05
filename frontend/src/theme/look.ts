/**
 * theme/look.ts
 *
 * What: which look this app run wears, decided once at start.
 * Why:  the office web app has its own clean look (white, Inter, small corners); the driver app
 *       (phone, or the web page ?pane=driver) keeps the road-sign look. Tokens and the theme read this.
 */
import { Platform } from "react-native";
import { isDriverMode } from "../services/pane";

export const OPERATOR_WEB = Platform.OS === "web" && !isDriverMode(Platform.OS, location.search);
