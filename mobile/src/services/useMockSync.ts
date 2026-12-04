/**
 * services/useMockSync.ts
 *
 * What: the old name of `usePoll`, kept for the driver screens that still import it.
 * Why:  the operator side renamed it while the driver screens started using it; this keeps both
 *       building. It polls only while the screen is focused, like `usePoll`.
 */
import { usePoll } from "./usePoll";

// shortcut: delete this file once the driver screens import usePoll directly (Aron).
export function useMockSync(reload: () => void): void {
  usePoll(async () => reload());
}
