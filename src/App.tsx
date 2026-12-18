import { useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import { RotateCcw, Users, Cpu, Flag, Globe2 } from "lucide-react";

const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
const unicodePieces: Record<string, string> = {
  wk: "♔", wq: "♕", wr: "♖", wb: "♗", wn: "♘", wp: "♙",
  bk: "♚", bq: "♛", br: "♜", bb: "♝", bn: "♞", bp: "♟"
};

type Mode = "computer" | "local";

export default function App() {
  const [game, setGame] = useState(() => new Chess());
  const [selected, setSelected] = useState<Square | null>(null);
  const [mode, setMode] = useState<Mode>("computer");
  const [notice, setNotice] = useState("ابدأ مباراة جديدة واستمتع بالشطرنج");

  const board = useMemo(() => game.board(), [game]);
  const turnLabel = game.turn() === "w" ? "الأبيض" : "الأسود";
  const status = game.isCheckmate()
    ? `كش مات — فاز ${game.turn() === "w" ? "الأسود" : "الأبيض"}`
    : game.isDraw()
      ? "تعادل"
      : game.isCheck()
        ? `كش على ${turnLabel}`
        : `الدور على ${turnLabel}`;

  function playSquare(square: Square) {
    if (game.isGameOver()) return;
    if (selected) {
      try {
        const next = new Chess(game.fen());
        const move = next.move({ from: selected, to: square, promotion: "q" });
        if (move) {
          setGame(next);
          setSelected(null);
          setNotice(move.san);
          return;
        }
      } catch {
        // Invalid move: allow selecting another own piece below.
      }
    }
    const piece = game.get(square);
    if (piece && piece.color === game.turn()) {
      setSelected(square);
    } else {
      setSelected(null);
    }
  }

  function resetGame() {
    setGame(new Chess());
    setSelected(null);
    setNotice("تم بدء مباراة جديدة");
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Pi Chess">
          <span className="brand-mark">♞</span>
          <span>Pi <b>Chess</b></span>
        </a>
        <div className="language"><Globe2 size={16} /> العربية</div>
      </header>

      <section className="hero">
        <div className="eyebrow">PI NETWORK · CHESS</div>
        <h1>فكّر بذكاء، <span>والعب بشغف.</span></h1>
        <p>تجربة شطرنج بسيطة وسريعة — العب الآن، وتحدَّ أصدقاءك قريباً.</p>
      </section>

      <section className="game-layout">
        <div className="board-card">
          <div className="board-heading">
            <div><span className="live-dot" /> مباراة جديدة</div>
            <span className="turn-label">{status}</span>
          </div>
          <div className="chessboard" role="grid" aria-label="رقعة الشطرنج">
            {board.map((rank, rowIndex) =>
              rank.map((piece, colIndex) => {
                const square = `${files[colIndex]}${8 - rowIndex}` as Square;
                const isDark = (rowIndex + colIndex) % 2 === 1;
                const isSelected = selected === square;
                return (
                  <button
                    key={square}
                    type="button"
                    role="gridcell"
                    aria-label={`${square} ${piece ? piece.color === "w" ? "قطعة بيضاء" : "قطعة سوداء" : "فارغ"}`}
                    className={`square ${isDark ? "dark" : "light"} ${isSelected ? "selected" : ""}`}
                    onClick={() => playSquare(square)}
                  >
                    {piece && <span className={`piece ${piece.color === "w" ? "white-piece" : "black-piece"}`}>{unicodePieces[piece.color + piece.type]}</span>}
                    {colIndex === 0 && <span className="coordinate rank">{8 - rowIndex}</span>}
                    {rowIndex === 7 && <span className="coordinate file">{files[colIndex]}</span>}
                  </button>
                );
              })
            )}
          </div>
          <div className="board-footer">
            <span>♙ الأبيض</span><span>♟ الأسود</span>
          </div>
        </div>

        <aside className="side-panel">
          <div className="panel-card">
            <div className="panel-title">اختر طريقة اللعب</div>
            <button className={`mode-option ${mode === "computer" ? "active" : ""}`} onClick={() => { setMode("computer"); setNotice("اللعب ضد الكمبيوتر — قريباً"); }}>
              <span className="mode-icon"><Cpu size={20} /></span>
              <span><b>ضد الكمبيوتر</b><small>تحدَّ الذكاء الاصطناعي</small></span>
              <span className="soon">قريباً</span>
            </button>
            <button className={`mode-option ${mode === "local" ? "active" : ""}`} onClick={() => { setMode("local"); setNotice("وضع لاعبين على نفس الجهاز"); }}>
              <span className="mode-icon"><Users size={20} /></span>
              <span><b>لاعبان محلياً</b><small>تناوب على نفس الجهاز</small></span>
            </button>
            <div className="panel-divider" />
            <div className="panel-title">إدارة المباراة</div>
            <button className="action-button primary" onClick={resetGame}><RotateCcw size={17} /> مباراة جديدة</button>
            <button className="action-button" onClick={() => { setNotice("تم تسجيل الاستسلام — الميزة قيد التطوير"); }}><Flag size={17} /> استسلام</button>
            <div className="notice">{notice}</div>
          </div>
          <div className="online-card">
            <div className="online-icon"><Users size={19} /></div>
            <div><b>العب مع أصدقائك</b><p>المباريات عبر الإنترنت ونظام الدعوات قيد التطوير.</p></div>
          </div>
        </aside>
      </section>
      <footer>Pi Chess <span>·</span> مشروع مستقل مفتوح المصدر</footer>
    </main>
  );
}
