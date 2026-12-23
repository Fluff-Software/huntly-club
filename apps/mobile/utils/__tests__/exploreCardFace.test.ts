import { exploreCardFaceText } from "@/utils/exploreCardFace";

const card = { name: "Red Fox", rarity: "very_rare", description: " Quick. ", collected: true };

describe("exploreCardFaceText", () => {
  it("prints a found card", () => {
    const text = exploreCardFaceText({
      ...card,
      count: 3,
      firstCollectedAt: "2026-12-01T12:00:00Z",
      collectedBy: ["Mia", "Eli", "Mia"],
    });
    expect(text).toMatchObject({
      name: "RED FOX",
      rarity: "VERY RARE",
      body: "Quick.",
      copies: "3 COPIES",
      collectedBy: "Collected by Mia & Eli",
    });
    expect(text.found).toMatch(/^FOUND /);
  });

  it("gives nothing away about a card not found yet", () => {
    const text = exploreCardFaceText({ ...card, count: 0, collected: false });
    expect(JSON.stringify(text)).not.toMatch(/fox|quick|rare/i);
  });

  it("leaves out dates it can't read", () => {
    expect(exploreCardFaceText({ ...card, firstCollectedAt: "nope" }).found).toBeNull();
  });
});
