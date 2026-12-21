import { Chess, type Square } from "chess.js";

export type TacticPuzzle = {
  id: string;
  title: string;
  theme: string;
  fen: string;
  solution: string;
  explanation: string;
};

export const tacticPuzzles: TacticPuzzle[] = [
  {
    id: "loose-queen-rook",
    title: "اقتنص الوزير",
    theme: "قطعة غير محمية",
    fen: "7k/8/8/8/8/8/6q1/K5R1 w - - 0 1",
    solution: "g1g2",
    explanation: "الوزير الأسود على g2 غير محمي؛ خذه بالرخ واربح قطعة كبيرة."
  },
  {
    id: "rook-wins-queen",
    title: "هجوم على الوزير",
    theme: "خط مفتوح",
    fen: "7k/8/8/4q3/8/8/8/4R2K w - - 0 1",
    solution: "e1e5",
    explanation: "العمود e مفتوح بالكامل، لذلك يستطيع الرخ الوصول إلى الوزير وأخذه."
  },
  {
    id: "bishop-captures-queen",
    title: "قطر الفيل",
    theme: "استغلال القطر",
    fen: "7k/8/8/6q1/8/8/8/2B4K w - - 0 1",
    solution: "c1g5",
    explanation: "الفيل يسيطر على القطر c1–g5؛ خذ الوزير الموجود في نهايته."
  },
  {
    id: "rook-captures-queen-file",
    title: "اقتناص على العمود",
    theme: "قطعة غير محمية",
    fen: "7k/8/8/8/8/8/5q2/K4R2 w - - 0 1",
    solution: "f1f2",
    explanation: "الوزير الأسود على f2 يقع مباشرة أمام الرخ؛ التقطه بعد التأكد من سلامة الملك."
  },
  {
    id: "bishop-long-diagonal",
    title: "القطر الطويل",
    theme: "هجوم الفيل",
    fen: "7k/8/8/1q6/8/8/8/5B1K w - - 0 1",
    solution: "f1b5",
    explanation: "القطر بين f1 وb5 خالٍ؛ يستطيع الفيل الوصول إلى الوزير وأخذه."
  },
  {
    id: "rook-blocks-check",
    title: "إزالة التهديد",
    theme: "التقاط أثناء الكش",
    fen: "7k/8/8/3q4/8/8/8/3R3K w - - 0 1",
    solution: "d1d5",
    explanation: "الوزير يهدد الملك على القطر؛ التقاطه بالرخ يزيل الكش وينقذ الملك."
  }
];

export type TacticMoveResult = "correct" | "incorrect" | "illegal";

export function evaluateTacticMove(fen: string, from: Square, to: Square, solution: string): TacticMoveResult {
  try {
    const game = new Chess(fen);
    const move = game.move({ from, to, promotion: "q" });
    if (!move) return "illegal";
    return from + to + (move.promotion || "") === solution ? "correct" : "incorrect";
  } catch {
    return "illegal";
  }
}
