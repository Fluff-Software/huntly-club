import { useEffect, useRef } from "react";
import { useNetwork } from "@/contexts/NetworkContext";

/** Runs `onReconnect` each time the device comes back online, but not on mount. */
export function useOnReconnect(onReconnect: () => void): void {
  const { reconnectCount } = useNetwork();
  const callbackRef = useRef(onReconnect);
  callbackRef.current = onReconnect;
  const handledRef = useRef(reconnectCount);

  useEffect(() => {
    if (handledRef.current === reconnectCount) return;
    handledRef.current = reconnectCount;
    callbackRef.current();
  }, [reconnectCount]);
}
