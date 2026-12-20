import { useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import { ChevronLeft, ChevronRight, RotateCcw, Target } from "lucide-react";
import { evaluateTacticMove, tacticPuzzles } from "./tactics";

const pieces: Record<string, string> = {
  wk: "♔", wq: "♕", wr: "♖", wb: "♗", wn: "♘", wp: "♙",
  bk: "♚", bq: "♛", br: "♜", bb: "♝", bn: "♞", bp: "♟"
};

export default function TacticsTrainer() {
  const [puzzleIndex, setPuzzleIndex] = useState(0);
  const [position, setPosition] = useState(() => new Chess(tacticPuzzles[0].fen));
  const [selected, setSelected] = useState<Square | null>(null);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState("اختر القطعة البيضاء ثم العب أفضل نقلة.");
  const puzzle = tacticPuzzles[puzzleIndex];
  const board = useMemo(() => position.board(), [position]);
  const legalTargets = useMemo(() => new Set<Square>(selected ? position.moves({ square: selected, verbose: true }).map(move => move.to) : []), [position, selected]);

  function reset() {
    setPosition(new Chess(puzzle.fen));
    setSelected(null);
    setSolved(false);
    setFeedback("حاول إيجاد النقلة التكتيكية الصحيحة.");
  }

  function nextPuzzle() {
    const next = (puzzleIndex + 1) % tacticPuzzles.length;
    setPuzzleIndex(next);
    setPosition(new Chess(tacticPuzzles[next].fen));
    setSelected(null);
    setSolved(false);
    setFeedback("لغز جديد: ابحث عن أفضل نقلة.");
  }

  function chooseSquare(square: Square) {
    if (solved) return;
    const piece = position.get(square);
    if (selected && legalTargets.has(square)) {
      const result = evaluateTacticMove(puzzle.fen, selected, square, puzzle.solution);
      if (result === "correct") {
        const nextPosition = new Chess(position.fen());
        nextPosition.move({ from: selected, to: square, promotion: "q" });
        setPosition(nextPosition);
        setSolved(true);
        setFeedback("أحسنت! " + puzzle.explanation);
      } else {
        setFeedback(result === "illegal" ? "هذه النقلة غير قانونية. جرّب مربعاً آخر." : "النقلة قانونية، لكنها لا تحل اللغز. أعد المحاولة.");
        setSelected(null);
      }
      return;
    }
    if (piece?.color === "w") {
      setSelected(square);
      setFeedback("اختر مربع الوصول المناسب.");
    } else {
      setSelected(null);
    }
  }

  return (
    <section className="tactics-trainer" aria-label="مدرب التكتيكات">
      <div className="tactics-heading"><span><Target size={17} /> مدرب التكتيكات</span><small>لغز {puzzleIndex + 1} من {tacticPuzzles.length}</small></div>
      <div className="tactics-meta"><b>{puzzle.title}</b><span>{puzzle.theme}</span></div>
      <div className="tactics-board" role="group" aria-label="رقعة لغز تكتيكي">
        {board.flatMap((rank, row) => rank.map((piece, col) => {
          const square = `${"abcdefgh"[col]}${8 - row}` as Square;
          const selectedSquare = selected === square;
          const target = legalTargets.has(square);
          return <button type="button" key={square} aria-label={square + (piece ? " " + (piece.color === "w" ? "قطعة بيضاء" : "قطعة سوداء") : "")}
            className={`tactics-square ${(row + col) % 2 === 0 ? "tactics-light" : "tactics-dark"} ${selectedSquare ? "tactics-selected" : ""}`}
            onClick={() => chooseSquare(square)}>
            {piece && <span className={piece.color === "w" ? "tactics-white-piece" : "tactics-black-piece"}>{pieces[piece.color + piece.type]}</span>}
            {target && <i className="tactics-target" />}
          </button>;
        }))}
      </div>
      <p className={solved ? "tactics-feedback tactics-success" : "tactics-feedback"} aria-live="polite">{feedback}</p>
      <div className="tactics-actions">
        <button type="button" onClick={reset}><RotateCcw size={14} /> إعادة المحاولة</button>
        <button type="button" onClick={nextPuzzle} disabled={!solved}>اللغز التالي <ChevronLeft size={14} /></button>
      </div>
      <small className="tactics-tip">ملاحظة: هذه ألغاز تكتيكية قصيرة للتدريب، وليست تقييماً كاملاً للموقف.</small>
    </section>
  );
}
