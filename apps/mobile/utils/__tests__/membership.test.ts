import { getMembershipTheme } from "@/constants/membership";
import { hexToRgb } from "@/utils/rgb";
import { formatMemberSince, toMembershipMember } from "@/utils/membership";

describe("membership card details", () => {
  it("formats the joining month and tolerates bad dates", () => {
    expect(formatMemberSince("2026-12-22T12:00:00Z")).toBe("December 2026");
    expect(formatMemberSince("nope")).toBe("");
    expect(formatMemberSince(null)).toBe("");
  });

  it("never prints a blank name", () => {
    const member = toMembershipMember({
      id: 7,
      name: "  ",
      nickname: "Brave Badger",
      colour: "#FF6B35",
      created_at: "2026-12-22T12:00:00Z",
    });
    expect(member.name).toBe("Explorer");
  });

  it("picks the team look by name and falls back to Bears", () => {
    expect(getMembershipTheme("foxes").teamTitle).toBe("Foxes");
    expect(getMembershipTheme("Otters").teamTitle).toBe("Otters");
    expect(getMembershipTheme(null).teamTitle).toBe("Bears");
  });

  it("falls back to white for unreadable colours", () => {
    expect(hexToRgb("#000000")).toEqual([0, 0, 0]);
    expect(hexToRgb("teal")).toEqual([1, 1, 1]);
  });
});
