import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useRef,
} from "react";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";

type NetworkContextType = {
  /** True when the device has an active network connection. */
  isConnected: boolean;
  /** True only after we have received at least one state (avoids flashing offline on init). */
  isReady: boolean;
  /** Goes up by one each time the device comes back online. */
  reconnectCount: number;
};

const NetworkContext = createContext<NetworkContextType | undefined>(undefined);

/**
 * Tracks the connection. Coming back online never remounts the app: families are
 * often mid-mission with patchy signal, and a remount would throw away photos and
 * answers they haven't sent yet. Anything that needs fresh data uses `useOnReconnect`.
 */
export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<NetInfoState | null>(null);
  const [reconnectCount, setReconnectCount] = useState(0);
  const prevConnectedRef = useRef<boolean | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((nextState) => {
      setState(nextState);
    });

    NetInfo.fetch().then(setState);

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (state === null) return;
    const connected = state.isConnected ?? false;
    if (prevConnectedRef.current === false && connected) {
      setReconnectCount((count) => count + 1);
    }
    prevConnectedRef.current = connected;
  }, [state]);

  const isConnected = state?.isConnected ?? false;
  const isReady = state !== null;

  const value = useMemo<NetworkContextType>(
    () => ({ isConnected, isReady, reconnectCount }),
    [isConnected, isReady, reconnectCount]
  );

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

export function useNetwork(): NetworkContextType {
  const context = useContext(NetworkContext);
  if (context === undefined) {
    throw new Error("useNetwork must be used within a NetworkProvider");
  }
  return context;
}
