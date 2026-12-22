import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { AppState, AppStateStatus } from "react-native";
import { useRouter } from "expo-router";
import {
  getCurrentUser,
  getStoredSession,
  signIn,
  signUp,
  signOut,
  onAuthStateChange,
} from "@/services/authService";
import { useOnReconnect } from "@/hooks/useOnReconnect";
import { supabase } from "@/services/supabase";
import {
  updatePurchasesUserId,
  resetPurchasesUser,
} from "@/services/purchasesService";
import { User, Session } from "@supabase/supabase-js";

type AuthContextType = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function navigateToAuthScreen(router: ReturnType<typeof useRouter>) {
  if (router.canDismiss()) {
    router.dismissAll();
  }
  router.replace("/auth");
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const updateUser = useCallback(async (userData: User | null) => {
    setUser(userData);
    if (userData?.id) {
      try {
        await updatePurchasesUserId(userData.id);
      } catch (err) {
        console.error("Error updating purchases user ID:", err);
      }
    } else {
      try {
        await resetPurchasesUser();
      } catch (err) {
        console.error("Error resetting purchases user:", err);
      }
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const fetchUser = async () => {
      try {
        const user = await getCurrentUser();
        // No user can mean signed out or just offline. The auth listener below always
        // reports the saved session, so leave that decision (and `loading`) to it.
        if (isMounted && user) {
          await updateUser(user);
          if (isMounted) setLoading(false);
        }
      } catch (error) {
        console.error("Error fetching user:", error);
      }
    };

    fetchUser();

    // Reading the stored session is async, so make sure an older event never lands
    // on top of a newer one.
    let latestEvent = 0;
    const { data: authListener } = onAuthStateChange((reported) => {
      const event = ++latestEvent;
      const apply = (session: Session | null) => {
        if (!isMounted || event !== latestEvent) return;
        setSession(session);
        setLoading(false);
        void updateUser(
          session?.user
            ? {
                id: session.user.id,
                email: session.user.email,
                created_at: session.user.created_at,
              }
            : null
        );
      };
      if (reported) apply(reported);
      else void getStoredSession().then(apply);
    });

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [updateUser]);

  // Refreshes an expired session straight away instead of waiting for the next tick.
  useOnReconnect(() => {
    void supabase.auth.getSession();
  });

  const handleSignIn = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      try {
        const { session } = await signIn(email, password);
        setSession(session);
        if (session?.user) {
          const userData = {
            id: session.user.id,
            email: session.user.email,
            created_at: session.user.created_at,
          };
          await updateUser(userData);
        }
      } finally {
        setLoading(false);
      }
    },
    [updateUser]
  );

  const handleSignUp = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      try {
        const { session } = await signUp(email, password);
        setSession(session);
        if (session?.user) {
          const userData = {
            id: session.user.id,
            email: session.user.email,
            created_at: session.user.created_at,
          };
          await updateUser(userData);
        }
      } finally {
        setLoading(false);
      }
    },
    [updateUser]
  );

  const handleSignOut = useCallback(async () => {
    setLoading(true);
    try {
      await resetPurchasesUser();
      await signOut();
      setSession(null);
      await updateUser(null);
      navigateToAuthScreen(router);
    } finally {
      setLoading(false);
    }
  }, [updateUser, router]);

  // When app comes to foreground, check if account was removed (server-side); if so, sign out.
  useEffect(() => {
    if (!session?.user) return;

    const checkRemovedAccount = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) return;
      const email = data.user?.email ?? "";
      if (email.includes("-removed@")) {
        await handleSignOut();
      }
    };

    const subscription = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => {
        if (nextState === "active") {
          checkRemovedAccount();
        }
      }
    );

    // Also run once when we already have a session (e.g. app was in background when account was removed).
    checkRemovedAccount();

    return () => subscription.remove();
  }, [session?.user, handleSignOut]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        signIn: handleSignIn,
        signUp: handleSignUp,
        signOut: handleSignOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
