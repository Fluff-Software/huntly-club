import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { useOnReconnect } from "@/hooks/useOnReconnect";
import {
  getTeamById,
  getProfiles,
  getUserData,
  updateUserDataLastSeenSeasonId,
  updateUserDataFirstMissionActivityId,
  updateUserDataStartMissionStep,
  updateUserDataWeeklyEmail,
  updateUserDataGeneralEmail,
  Team,
} from "@/services/profileService";
import { getTotalXpForProfileIds } from "@/services/teamActivityService";

type UserData = {
  user_id: string;
  team: number | null;
  weekly_email: boolean;
  general_email: boolean;
  last_seen_season_id: number | null;
  start_mission_step: number;
  first_mission_activity_id: number | null;
};

type UserContextType = {
  userData: UserData | null;
  team: Team | null;
  teamId: number | null;
  loading: boolean;
  /** The last load failed (usually no signal), so `team` may be missing rather than unset. */
  loadFailed: boolean;
  /** Days since auth user account was created (matches parents summary). */
  daysPlayed: number;
  /** Total XP across all of the user's profiles (matches parents summary). */
  pointsEarned: number;
  refreshUserData: () => Promise<void>;
  /** Update weekly email preference and refresh user data. */
  updateWeeklyEmail: (enabled: boolean) => Promise<void>;
  /** Update general (admin broadcast) email preference and refresh user data. */
  updateGeneralEmail: (enabled: boolean) => Promise<void>;
  /** Persist latest season announcement seen by the user. */
  updateLastSeenSeasonId: (seasonId: number) => Promise<void>;
  /** Persist mission-first onboarding step. */
  updateStartMissionStep: (step: number) => Promise<void>;
  /** Persist first mission target activity id for the clubhouse CTA card. */
  updateFirstMissionActivityId: (activityId: number | null) => Promise<void>;
};

const UserContext = createContext<UserContextType | undefined>(undefined);

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user } = useAuth();
  const [userData, setUserData] = useState<UserData | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadFailed, setLoadFailed] = useState(false);
  /** Whose data `userData` and `team` hold, so a failed refresh never shows another account's. */
  const loadedForRef = useRef<string | null>(null);
  const [pointsEarned, setPointsEarned] = useState<number>(0);

  const daysPlayed =
    user?.created_at != null
      ? Math.max(
          0,
          Math.floor(
            (Date.now() - new Date(user.created_at).getTime()) /
              (24 * 60 * 60 * 1000)
          )
        )
      : 0;

  const loadUserAndTeam = useCallback(
    async (userId: string | null) => {
      if (!userId) {
        loadedForRef.current = null;
        setUserData(null);
        setTeam(null);
        setLoadFailed(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const data = await getUserData(userId);
        if (loadedForRef.current !== userId || data?.team == null) setTeam(null);
        loadedForRef.current = userId;
        setUserData(data);
        if (data?.team != null) setTeam(await getTeamById(data.team));
        setLoadFailed(false);
      } catch (err) {
        console.error("Error loading user/team data in UserContext:", err);
        if (loadedForRef.current !== userId) {
          setUserData(null);
          setTeam(null);
        }
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadUserAndTeam(user?.id ?? null);
  }, [user?.id, loadUserAndTeam]);

  const loadPointsEarned = useCallback(async (userId: string) => {
    try {
      const profiles = await getProfiles(userId);
      const profileIds = profiles.map((p) => p.id);
      const total = await getTotalXpForProfileIds(profileIds);
      setPointsEarned(total);
    } catch {
      // Keep the last total; it catches up on the next refresh.
    }
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setPointsEarned(0);
      return;
    }
    void loadPointsEarned(user.id);
  }, [user?.id, loadPointsEarned]);

  const refreshUserData = useCallback(async () => {
    await loadUserAndTeam(user?.id ?? null);
    if (user?.id) void loadPointsEarned(user.id);
  }, [loadUserAndTeam, user?.id, loadPointsEarned]);

  useOnReconnect(() => void refreshUserData());

  const updateWeeklyEmail = useCallback(
    async (enabled: boolean) => {
      if (!user?.id) return;
      await updateUserDataWeeklyEmail(user.id, enabled);
      await refreshUserData();
    },
    [user?.id, refreshUserData]
  );

  const updateGeneralEmail = useCallback(
    async (enabled: boolean) => {
      if (!user?.id) return;
      await updateUserDataGeneralEmail(user.id, enabled);
      await refreshUserData();
    },
    [user?.id, refreshUserData]
  );

  const updateLastSeenSeasonId = useCallback(
    async (seasonId: number) => {
      if (!user?.id) return;
      await updateUserDataLastSeenSeasonId(user.id, seasonId);
      await refreshUserData();
    },
    [user?.id, refreshUserData]
  );

  const updateStartMissionStep = useCallback(
    async (step: number) => {
      if (!user?.id) return;
      await updateUserDataStartMissionStep(user.id, step);
      setUserData((prev) => (prev ? { ...prev, start_mission_step: step } : prev));
    },
    [user?.id]
  );

  const updateFirstMissionActivityId = useCallback(
    async (activityId: number | null) => {
      if (!user?.id) return;
      await updateUserDataFirstMissionActivityId(user.id, activityId);
      setUserData((prev) =>
        prev ? { ...prev, first_mission_activity_id: activityId } : prev
      );
    },
    [user?.id]
  );

  const value = useMemo<UserContextType>(
    () => ({
      userData,
      team,
      teamId: userData?.team ?? team?.id ?? null,
      loading,
      loadFailed,
      daysPlayed,
      pointsEarned,
      refreshUserData,
      updateWeeklyEmail,
      updateGeneralEmail,
      updateLastSeenSeasonId,
      updateStartMissionStep,
      updateFirstMissionActivityId,
    }),
    [
      userData,
      team,
      loading,
      loadFailed,
      daysPlayed,
      pointsEarned,
      refreshUserData,
      updateWeeklyEmail,
      updateGeneralEmail,
      updateLastSeenSeasonId,
      updateStartMissionStep,
      updateFirstMissionActivityId,
    ]
  );

  return (
    <UserContext.Provider value={value}>
      {children}
    </UserContext.Provider>
  );
};

export const useUser = (): UserContextType => {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
};

