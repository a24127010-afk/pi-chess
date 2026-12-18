import { describe, expect, it } from "vitest";
import { trainingDepth, trainingGoal, trainingLevels, trainingSkill } from "./training";

describe("AI training profiles", () => {
  it("provides six ordered levels from beginner to professional", () => {
    expect(trainingLevels.map(level => level.value)).toEqual([
      "beginner", "novice", "intermediate", "advanced", "expert", "professional"
    ]);
  });

  it("increases engine strength as the training level rises", () => {
    const levels = trainingLevels.map(level => level.value);
    for (let index = 1; index < levels.length; index += 1) {
      expect(trainingDepth[levels[index]]).toBeGreaterThan(trainingDepth[levels[index - 1]]);
      expect(trainingSkill[levels[index]]).toBeGreaterThanOrEqual(trainingSkill[levels[index - 1]]);
    }
  });

  it("provides a coaching objective for every level", () => {
    for (const level of trainingLevels) {
      expect(trainingGoal[level.value].length).toBeGreaterThan(10);
    }
  });
});
