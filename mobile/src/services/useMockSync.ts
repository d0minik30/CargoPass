/**
 * services/useMockSync.ts
 *
 * What: calls `reload` when the shared mock data changes (another tab) and every 3 s.
 * Why:  the operator and driver panes read the same store; polling also works on Android and against the backend.
 */
import { useEffect, useRef } from "react";
import { MOCK_KEY } from "./mockStore";

export function useMockSync(reload: () => void): void {
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    const run = () => latest.current();
    const onStorage = (e: StorageEvent) => { if (e.key === MOCK_KEY) run(); };
    if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("storage", onStorage);
    const timer = setInterval(run, 3000);
    return () => {
      if (typeof window !== "undefined" && window.removeEventListener) window.removeEventListener("storage", onStorage);
      clearInterval(timer);
    };
  }, []);
}
