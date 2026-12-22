import type { Profile } from "@/services/profileService";

export type MembershipMember = {
  profileId: number;
  name: string;
  nickname: string;
  /** The colour the player picked; used for the wallet's thread. */
  colour: string;
  memberSince: string;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "December 2026", or "" when the date can't be read. */
export function formatMemberSince(createdAt: string | null | undefined): string {
  const date = createdAt ? new Date(createdAt) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function toMembershipMember(
  profile: Pick<Profile, "id" | "name" | "nickname" | "colour" | "created_at">
): MembershipMember {
  return {
    profileId: profile.id,
    name: profile.name.trim() || "Explorer",
    nickname: profile.nickname,
    colour: profile.colour,
    memberSince: formatMemberSince(profile.created_at),
  };
}
