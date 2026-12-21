export type TacticsProgress = { score: number; solved: number; streak: number; bestStreak: number };

export const emptyTacticsProgress: TacticsProgress = { score: 0, solved: 0, streak: 0, bestStreak: 0 };

export function readTacticsProgress(raw: string | null): TacticsProgress {
  if (!raw) return { ...emptyTacticsProgress };
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return { ...emptyTacticsProgress };
    const data = value as Record<string, unknown>;
    const number = (key: keyof TacticsProgress) => {
      const candidate = data[key];
      return typeof candidate === "number" && Number.isFinite(candidate) && candidate >= 0
        ? Math.floor(candidate)
        : 0;
    };
    const streak = number("streak");
    return {
      score: number("score"),
      solved: number("solved"),
      streak,
      bestStreak: Math.max(streak, number("bestStreak"))
    };
  } catch {
    return { ...emptyTacticsProgress };
  }
}

export function recordTacticsSolve(progress: TacticsProgress): TacticsProgress {
  const streak = progress.streak + 1;
  return {
    score: progress.score + 100,
    solved: progress.solved + 1,
    streak,
    bestStreak: Math.max(progress.bestStreak, streak)
  };
}

export function recordTacticsMistake(progress: TacticsProgress): TacticsProgress {
  return { ...progress, streak: 0 };
}
