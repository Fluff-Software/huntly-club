import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useOnReconnect } from '@/hooks/useOnReconnect';
import { getUserData } from '@/services/profileService';
import {
  type CustomerInfo,
  type PurchasesOffering,
  type PurchasesPackage,
  initializePurchases,
  updatePurchasesUserId,
  resetPurchasesUser,
  getOfferings,
  purchasePackage,
  checkSubscriptionStatus,
  restorePurchases,
  UserSubscriptionInfo,
} from '@/services/purchasesService';
import {
  presentPaywall as doPresentPaywall,
  presentPaywallIfNeeded as doPresentPaywallIfNeeded,
  presentCustomerCenter as doPresentCustomerCenter,
} from '@/services/paywallService';

type PurchasesContextType = {
  offerings: PurchasesOffering | null;
  subscriptionInfo: UserSubscriptionInfo;
  isLoading: boolean;
  /** True if this account is grandfathered in (existed before the subscription requirement). */
  isGrandfathered: boolean;
  /** Whether the user should be treated as having access: a real subscription OR grandfathered. */
  hasAccess: boolean;
  /** We couldn't look up their access (usually no signal), so `hasAccess` being false proves nothing. */
  accessCheckFailed: boolean;
  purchasePackage: (pkg: PurchasesPackage) => Promise<CustomerInfo | null>;
  restorePurchases: () => Promise<CustomerInfo | null>;
  refreshSubscriptionStatus: () => Promise<void>;
  /** Present RevenueCat paywall (always show). */
  presentPaywall: () => Promise<void>;
  /** Present paywall only if user does not have "club" entitlement. */
  presentPaywallIfNeeded: () => Promise<void>;
  /** Present Customer Center (manage subscription, restore, cancel). */
  presentCustomerCenter: () => Promise<void>;
};

const NO_SUBSCRIPTION: UserSubscriptionInfo = {
  isSubscribed: false,
  status: 'unknown',
  expirationDate: null,
  productIdentifier: null,
};

const PurchasesContext = createContext<PurchasesContextType | undefined>(undefined);

export const PurchasesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [offerings, setOfferings] = useState<PurchasesOffering | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGrandfathered, setIsGrandfathered] = useState(false);
  const [accessCheckFailed, setAccessCheckFailed] = useState(false);
  const [subscriptionInfo, setSubscriptionInfo] = useState<UserSubscriptionInfo>(NO_SUBSCRIPTION);

  const initRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    initRef.current = initializePurchases().catch((error) => {
      console.error('Error initializing purchases:', error);
    });
    void initRef.current.then(getOfferings).then(setOfferings).catch(() => undefined);
  }, []);

  const refreshSubscriptionStatus = useCallback(async () => {
    try {
      const status = await checkSubscriptionStatus();
      // 'unknown' means the check itself failed, which doesn't end anyone's subscription.
      setSubscriptionInfo((prev) => (status.status === 'unknown' && prev.isSubscribed ? prev : status));
    } catch (error) {
      console.error('Error refreshing subscription status:', error);
    }
  }, []);

  const userId = user?.id ?? null;
  const checkedUserIdRef = useRef<string | null>(null);
  /** The account `hasAccess` describes. Until it matches, we're still loading. */
  const [accessKnownFor, setAccessKnownFor] = useState<string | null | undefined>(undefined);

  /** Points purchases at this account and works out whether it has access. */
  const checkAccess = useCallback(async () => {
    if (checkedUserIdRef.current !== userId) {
      checkedUserIdRef.current = userId;
      setIsGrandfathered(false);
      setSubscriptionInfo(NO_SUBSCRIPTION);
    }
    // Until purchases are set up, every account looks like it has no subscription.
    await initRef.current;
    try {
      if (userId) {
        await updatePurchasesUserId(userId);
        const userData = await getUserData(userId);
        if (checkedUserIdRef.current !== userId) return;
        setIsGrandfathered(userData?.subscription_exempt ?? false);
      } else {
        await resetPurchasesUser();
      }
      setAccessCheckFailed(false);
    } catch (error) {
      console.error('Error checking access:', error);
      if (checkedUserIdRef.current === userId) setAccessCheckFailed(true);
    }
    await refreshSubscriptionStatus();
    if (checkedUserIdRef.current === userId) setAccessKnownFor(userId);
  }, [userId, refreshSubscriptionStatus]);

  // On login/logout
  useEffect(() => {
    void checkAccess();
  }, [checkAccess]);

  // Runs quietly: whatever is on screen stays put unless the answer changes.
  useOnReconnect(() => {
    void checkAccess();
    if (!offerings) void getOfferings().then(setOfferings).catch(() => undefined);
  });

  const handlePurchasePackage = async (pkg: PurchasesPackage) => {
    setIsLoading(true);
    try {
      const customerInfo = await purchasePackage(pkg);
      await refreshSubscriptionStatus();
      return customerInfo;
    } catch (error) {
      console.error('Error purchasing package:', error);
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const handleRestorePurchases = async () => {
    setIsLoading(true);
    try {
      const customerInfo = await restorePurchases();
      await refreshSubscriptionStatus();
      return customerInfo;
    } catch (error) {
      console.error('Error restoring purchases:', error);
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const handlePresentPaywall = useCallback(async () => {
    const result = await doPresentPaywall();
    if (result?.customerInfo) await refreshSubscriptionStatus();
  }, [refreshSubscriptionStatus]);

  const handlePresentPaywallIfNeeded = useCallback(async () => {
    const result = await doPresentPaywallIfNeeded();
    if (result && result !== 'not_presented' && result?.customerInfo) {
      await refreshSubscriptionStatus();
    }
  }, [refreshSubscriptionStatus]);

  const handlePresentCustomerCenter = useCallback(async () => {
    await doPresentCustomerCenter();
    await refreshSubscriptionStatus();
  }, [refreshSubscriptionStatus]);

  return (
    <PurchasesContext.Provider
      value={{
        offerings,
        subscriptionInfo,
        isLoading: isLoading || accessKnownFor !== userId,
        isGrandfathered,
        hasAccess: subscriptionInfo.isSubscribed || isGrandfathered,
        accessCheckFailed,
        purchasePackage: handlePurchasePackage,
        restorePurchases: handleRestorePurchases,
        refreshSubscriptionStatus,
        presentPaywall: handlePresentPaywall,
        presentPaywallIfNeeded: handlePresentPaywallIfNeeded,
        presentCustomerCenter: handlePresentCustomerCenter,
      }}>
      {children}
    </PurchasesContext.Provider>
  );
};

export const usePurchases = () => {
  const context = useContext(PurchasesContext);
  if (context === undefined) {
    throw new Error('usePurchases must be used within a PurchasesProvider');
  }
  return context;
}; 