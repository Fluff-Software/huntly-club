import { buildMissionBoard, isQuickMission, missionLengthLabel, parseMissionLength } from "@/utils/missionBoard";

const mission = (id: string, duration: string | null) => ({ id, length: parseMissionLength(duration) });
const ids = (list: { id: string }[]) => list.map((m) => m.id);

describe("parseMissionLength", () => {
  it.each([
    ["20 mins", 20, 20],
    ["45-60 mins", 45, 60],
    ["60–90 minutes", 60, 90],
    ["20-min", 20, 20],
    ["1 hour 30 mins", 90, 90],
    ["1-2 hours", 60, 120],
    ["30 mins to 1 hour", 30, 60],
    ["1.5 hrs", 90, 90],
    ["25", 25, 25],
  ])("reads %s", (text, min, max) => {
    expect(parseMissionLength(text)).toEqual({ min, max });
  });

  it.each([null, undefined, "", "All day"])("gives up on %s", (text) => {
    expect(parseMissionLength(text)).toBeNull();
  });
});

describe("labels", () => {
  it("formats single lengths and ranges", () => {
    expect(missionLengthLabel({ min: 20, max: 20 })).toBe("20 min");
    expect(missionLengthLabel({ min: 45, max: 60 })).toBe("45–60 min");
    expect(missionLengthLabel(null)).toBeNull();
  });

  it("only calls a mission quick when its longest estimate is 20 minutes or less", () => {
    expect(isQuickMission(parseMissionLength("20 mins"))).toBe(true);
    expect(isQuickMission(parseMissionLength("15-25 mins"))).toBe(false);
    expect(isQuickMission(null)).toBe(false);
  });
});

describe("buildMissionBoard", () => {
  const missions = [
    mission("new30", "30 mins"),
    mission("quick", "20 mins"),
    mission("m25", "25 mins"),
    mission("long", "45-60 mins"),
    mission("unknown", null),
  ];

  it("features the newest unfinished mission and groups the rest by length", () => {
    const board = buildMissionBoard(missions, new Set(), "todo", null);
    expect(board.featured?.id).toBe("new30");
    expect(board.sections.map((s) => [s.key, ids(s.missions)])).toEqual([
      ["quick", ["quick"]],
      ["half-hour", ["m25"]],
      ["long", ["long", "unknown"]],
    ]);
  });

  it("offers the next shortest missions when few fit", () => {
    const board = buildMissionBoard(missions, new Set(), "todo", 20);
    expect(board.matchCount).toBe(1);
    expect(board.featured?.id).toBe("quick");
    expect(board.sections.map((s) => [s.key, ids(s.missions)])).toEqual([["stretch", ["m25", "new30", "long"]]]);
  });

  it("doesn't pad when enough fit, and never fits an unknown length into a time", () => {
    const board = buildMissionBoard(missions, new Set(), "todo", 30);
    expect(board.matchCount).toBe(3);
    expect(board.sections.map((s) => s.key)).toEqual(["fits"]);
  });

  it("hides finished missions from To do, even when that leaves nothing that fits", () => {
    const board = buildMissionBoard(missions, new Set(["quick"]), "todo", 20);
    expect(board.featured).toBeNull();
    expect(board.sections.map((s) => s.key)).toEqual(["stretch"]);
  });

  it("features something unfinished under All", () => {
    expect(buildMissionBoard(missions, new Set(["new30"]), "all", null).featured?.id).toBe("quick");
  });

  it("lists only finished missions under Done, with no suggestion", () => {
    const board = buildMissionBoard(missions, new Set(["long", "quick"]), "done", null);
    expect(board.featured).toBeNull();
    expect(ids(board.sections[0].missions)).toEqual(["quick", "long"]);
    expect(buildMissionBoard(missions, new Set(), "done", null).sections).toEqual([]);
  });
});
