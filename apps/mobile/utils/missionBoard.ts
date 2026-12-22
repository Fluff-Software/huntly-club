/** Sorting missions by the time a family has spare. Pure logic behind the Missions tab. */

/** Missions this long or shorter are tagged "Quick mission". */
export const QUICK_MISSION_MAX_MINUTES = 20;
const HALF_HOUR_MAX_MINUTES = 35;

/** Minutes the family has spare; null means any length. */
export type TimeBudget = 20 | 30 | 45 | null;
export type MissionStatusFilter = "todo" | "done" | "all";
export type MissionLength = { min: number; max: number };

/** When fewer than this many missions fit, slightly longer ones are offered too. */
const FEW_MATCHES = 3;
const MAX_STRETCH = 4;

const HOURS = /^h/i;

function partToMinutes(part: string, fallbackUnit: string): number | null {
  let total = 0;
  let found = false;
  for (const [, amount, unit] of part.matchAll(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h\b|m(?:in(?:ute)?s?)?\b)?/gi)) {
    found = true;
    total += parseFloat(amount) * (HOURS.test(unit ?? fallbackUnit) ? 60 : 1);
  }
  return found && total > 0 ? Math.round(total) : null;
}

/** Reads the admin's free-text duration: "20 mins", "45-60 mins", "1 hour 30 mins". */
export function parseMissionLength(text: string | null | undefined): MissionLength | null {
  const parts = (text ?? "").split(/\s*(?:-|–|—|\bto\b)\s*/i).filter((p) => /\d/.test(p));
  if (parts.length === 0) return null;
  const last = parts[parts.length - 1];
  const unit = last.match(/\d\s*(h|m)/i)?.[1] ?? "m";
  const max = partToMinutes(last, unit);
  const min = partToMinutes(parts[0], unit);
  if (max == null || min == null) return null;
  return { min: Math.min(min, max), max: Math.max(min, max) };
}

export function missionLengthLabel(length: MissionLength | null): string | null {
  if (!length) return null;
  return length.min === length.max ? `${length.max} min` : `${length.min}–${length.max} min`;
}

export function isQuickMission(length: MissionLength | null): boolean {
  return length != null && length.max <= QUICK_MISSION_MAX_MINUTES;
}

type BoardMission = { id: string; length: MissionLength | null };

export type MissionSection<T> = { key: string; title: string; missions: T[] };
export type MissionBoard<T> = {
  /** How many missions match both filters, including the featured one. */
  matchCount: number;
  featured: T | null;
  sections: MissionSection<T>[];
};

/** Expects missions newest first, and keeps that order inside every section. */
export function buildMissionBoard<T extends BoardMission>(
  missions: T[],
  completedIds: ReadonlySet<string>,
  status: MissionStatusFilter,
  budget: TimeBudget
): MissionBoard<T> {
  const inStatus = missions.filter((m) => status === "all" || completedIds.has(m.id) === (status === "done"));
  const matches = budget == null ? inStatus : inStatus.filter((m) => m.length != null && m.length.max <= budget);

  if (status === "done") {
    return {
      matchCount: matches.length,
      featured: null,
      sections: matches.length ? [{ key: "done", title: "Play again any time", missions: matches }] : [],
    };
  }

  // Suggest something they haven't done; only repeat a mission when there's nothing new.
  const featured = matches.find((m) => !completedIds.has(m.id)) ?? matches[0] ?? null;
  const rest = matches.filter((m) => m !== featured);

  let sections: MissionSection<T>[];
  if (budget == null) {
    const max = (m: T) => m.length?.max ?? Infinity;
    sections = [
      { key: "quick", title: "Quick missions", missions: rest.filter((m) => isQuickMission(m.length)) },
      {
        key: "half-hour",
        title: "About half an hour",
        missions: rest.filter((m) => !isQuickMission(m.length) && max(m) <= HALF_HOUR_MAX_MINUTES),
      },
      { key: "long", title: "Longer adventures", missions: rest.filter((m) => max(m) > HALF_HOUR_MAX_MINUTES) },
    ];
  } else {
    const stretch =
      matches.length >= FEW_MATCHES
        ? []
        : inStatus
            .filter((m) => m.length != null && m.length.max > budget)
            .sort((a, b) => a.length!.max - b.length!.max)
            .slice(0, MAX_STRETCH);
    sections = [
      { key: "fits", title: "These fit too", missions: rest },
      { key: "stretch", title: "Got a bit longer?", missions: stretch },
    ];
  }

  return { matchCount: matches.length, featured, sections: sections.filter((s) => s.missions.length > 0) };
}
