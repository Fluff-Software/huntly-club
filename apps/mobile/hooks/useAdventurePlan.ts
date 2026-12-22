import { useCallback, useEffect, useState } from "react";
import { useOnReconnect } from "@/hooks/useOnReconnect";
import { useAuth } from "@/contexts/AuthContext";
import { type AdventurePlan, fetchAdventurePlan } from "@/services/adventurePlanService";
import { guideForTeam, syncAdventureReminders } from "@/services/adventureReminderService";

/**
 * The family's booked adventure slot. Re-syncs local reminders whenever it loads,
 * so a reinstall or a change made on another device is picked up.
 */
export function useAdventurePlan(teamName: string | null | undefined) {
  const { user } = useAuth();
  const [plan, setPlan] = useState<AdventurePlan | null>(null);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!user?.id) {
      setPlan(null);
      setLoading(false);
      return null;
    }
    let next: AdventurePlan | null;
    try {
      next = await fetchAdventurePlan(user.id);
    } catch (e) {
      // Not knowing the plan isn't the same as having none: re-syncing now would
      // cancel the reminders already set on this phone.
      console.warn("Couldn't load the adventure plan", e);
      setLoading(false);
      return null;
    }
    setPlan(next);
    setLoading(false);
    void syncAdventureReminders(next, guideForTeam(teamName));
    return next;
  }, [user?.id, teamName]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  useOnReconnect(() => void refetch());

  return { plan, loading, refetch, setPlan };
}
