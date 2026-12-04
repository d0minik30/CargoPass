/**
 * services/usePoll.ts
 *
 * What: calls `reload` when the screen gains focus and every 3 s while it stays focused.
 * Why:  the driver's updates reach the operator without a refresh; hidden screens stay quiet, and a
 *       slow reload is never stacked (the backend allows 120 requests a minute).
 */
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useRef } from "react";

export function usePoll(reload: () => Promise<unknown>): void {
  const latest = useRef(reload);
  latest.current = reload;
  useFocusEffect(
    useCallback(() => {
      let pending = false;
      const run = async () => {
        if (pending) return; // the previous reload is still on its way
        pending = true;
        try {
          await latest.current();
        } catch {
          // the screen shows its own load error
        } finally {
          pending = false;
        }
      };
      void run();
      const timer = setInterval(() => void run(), 3000);
      return () => clearInterval(timer);
    }, []),
  );
}
