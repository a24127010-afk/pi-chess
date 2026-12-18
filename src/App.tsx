import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { RotateCcw, Users, Cpu, Flag, Globe2, Undo2, LoaderCircle } from "lucide-react";

const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
const unicodePieces: Record<string, string> = {
  wk: "♔", wq: "♕", wr: "♖", wb: "♗", wn: "♘", wp: "♙",
  bk: "♚", bq: "♛", br: "♜", bb: "♝", bn: "♞", bp: "♟"
};
type Mode = "computer" | "local";
type Difficulty = "easy" | "medium" | "hard";
const depth: Record<Difficulty, number> = { easy: 5, medium: 9, hard: 13 };
const engineBase = "https://cdn.jsdelivr.net/npm/stockfish@19.0.2/bin/";

function createEngineWorker() {
  const source = `
    self.Module = {
      locateFile: function (path) {
        return ${JSON.stringify(engineBase)} + path;
      }
    };
    importScripts(${JSON.stringify(engineBase + "stockfish-19-lite-single.js")});
  `;
  const blob = new Blob([source], { type: "text/javascript" });
  const blobUrl = URL.createObjectURL(blob);
  const worker = new Worker(blobUrl);
  URL.revokeObjectURL(blobUrl);
  return worker;
}

export default function App() {
  const [game, setGame] = useState(() => new Chess());
  const gameRef = useRef(game);
  gameRef.current = game;
  const [selected, setSelected] = useState<Square | null>(null);
  const [mode, setMode] = useState<Mode>("computer");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [engineReady, setEngineReady] = useState(false);
  const [engineThinking, setEngineThinking] = useState(false);
  const [engineError, setEngineError] = useState("");
  const [resigned, setResigned] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const busyRef = useRef(false);
  const requestedFenRef = useRef("");
  const [notice, setNotice] = useState("اختر طريقة اللعب وابدأ المباراة");

  const board = useMemo(() => game.board(), [game]);
  const turnLabel = game.turn() === "w" ? "الأبيض" : "الأسود";
  const status = resigned
    ? "انتهت المباراة بالاستسلام"
    : game.isCheckmate()
      ? `كش مات — فاز ${game.turn() === "w" ? "الأسود" : "الأبيض"}`
      : game.isDraw()
        ? "تعادل"
        : game.isCheck()
          ? `كش على ${turnLabel}`
          : `الدور على ${turnLabel}`;

  useEffect(() => {
    if (mode !== "computer") {
      workerRef.current?.terminate();
      workerRef.current = null;
      setEngineReady(false);
      setEngineThinking(false);
      busyRef.current = false;
      requestedFenRef.current = "";
      return;
    }

    let active = true;
    setEngineError("");
    try {
      const worker = createEngineWorker();
      workerRef.current = worker;
      worker.onmessage = (event: MessageEvent<string>) => {
        const line = String(event.data);
        if (line === "uciok") worker.postMessage("isready");
        if (line === "readyok" && active) setEngineReady(true);
        if (line.startsWith("bestmove ")) {
          busyRef.current = false;
          if (active) setEngineThinking(false);
          const uci = line.split(/\s+/)[1];
          const current = gameRef.current;
          if (active && uci && uci !== "(none)" && current.turn() === "b" && !current.isGameOver() && !resigned) {
            const next = new Chess(current.fen());
            try {
              next.move({
                from: uci.slice(0, 2) as Square,
                to: uci.slice(2, 4) as Square,
                promotion: (uci[4] || "q") as "q" | "r" | "b" | "n"
              });
              setGame(next);
              setNotice("نقلة الكمبيوتر: " + uci);
            } catch {
              setEngineError("تعذر تطبيق نقلة الكمبيوتر. أعد تشغيل المباراة.");
            }
          }
        }
      };
      worker.onerror = () => {
        if (active) setEngineError("تعذر تحميل Stockfish. تحقق من الاتصال ثم أعد تحميل الصفحة.");
      };
      worker.postMessage("uci");
    } catch {
      setEngineError("متصفحك لا يدعم تشغيل محرك الشطرنج في Worker.");
    }

    return () => {
      active = false;
      workerRef.current?.terminate();
      workerRef.current = null;
      busyRef.current = false;
    };
  }, [mode, resigned]);

  useEffect(() => {
    if (mode !== "computer" || !engineReady || !workerRef.current || busyRef.current) return;
    if (game.turn() !== "b" || game.isGameOver() || resigned) return;
    const fen = game.fen();
    if (requestedFenRef.current === fen) return;
    requestedFenRef.current = fen;
    busyRef.current = true;
    setEngineThinking(true);
    workerRef.current.postMessage("position fen " + fen);
    workerRef.current.postMessage("go depth " + depth[difficulty]);
  }, [game, mode, engineReady, difficulty, resigned]);

  function playSquare(square: Square) {
    if (game.isGameOver() || resigned || engineThinking || (mode === "computer" && game.turn() === "b")) return;
    if (selected) {
      const next = new Chess(game.fen());
      try {
        const move = next.move({ from: selected, to: square, promotion: "q" });
        if (move) {
          setGame(next);
          setSelected(null);
          setNotice(move.san);
          return;
        }
      } catch {
        // A failed move may be a new piece selection.
      }
    }
    const piece = game.get(square);
    setSelected(piece && piece.color === game.turn() ? square : null);
  }

  function resetGame() {
    setGame(new Chess());
    setSelected(null);
    setResigned(false);
    setNotice("تم بدء مباراة جديدة");
    setEngineError("");
    requestedFenRef.current = "";
    busyRef.current = false;
    setEngineThinking(false);
  }

  function undoMove() {
    if (game.history().length === 0 || engineThinking) return;
    const next = new Chess(game.fen());
    next.undo();
    if (mode === "computer" && next.turn() === "b" && next.history().length > 0) next.undo();
    setGame(next);
    setSelected(null);
    setResigned(false);
    requestedFenRef.current = "";
    busyRef.current = false;
    setNotice("تم التراجع عن النقلة");
  }

  function resign() {
    if (game.isGameOver() || resigned) return;
    setResigned(true);
    setSelected(null);
    setNotice("انتهت المباراة بالاستسلام");
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Pi Chess">
          <span className="brand-mark">♞</span><span>Pi <b>Chess</b></span>
        </a>
        <div className="language"><Globe2 size={16} /> العربية</div>
      </header>

      <section className="hero">
        <div className="eyebrow">PI NETWORK · CHESS</div>
        <h1>فكّر بذكاء، <span>والعب بشغف.</span></h1>
        <p>العب ضد الكمبيوتر بمحرك Stockfish أو تحدَّ صديقاً على الجهاز نفسه.</p>
      </section>

      <section className="game-layout">
        <div className="board-card">
          <div className="board-heading">
            <div><span className="live-dot" /> مباراة مباشرة</div>
            <span className="turn-label">{engineThinking ? "الكمبيوتر يفكر…" : status}</span>
          </div>
          <div className="chessboard" role="grid" aria-label="رقعة الشطرنج">
            {board.map((rank, rowIndex) =>
              rank.map((piece, colIndex) => {
                const square = `${files[colIndex]}${8 - rowIndex}` as Square;
                const isDark = (rowIndex + colIndex) % 2 === 1;
                const isSelected = selected === square;
                const legalTargets = selected ? game.moves({ square: selected, verbose: true }).map((move) => move.to) : [];
                return (
                  <button key={square} type="button" role="gridcell"
                    aria-label={`${square} ${piece ? piece.color === "w" ? "قطعة بيضاء" : "قطعة سوداء" : "فارغ"}`}
                    className={`square ${isDark ? "dark" : "light"} ${isSelected ? "selected" : ""}`}
                    onClick={() => playSquare(square)}>
                    {piece && <span className={`piece ${piece.color === "w" ? "white-piece" : "black-piece"}`}>{unicodePieces[piece.color + piece.type]}</span>}
                    {legalTargets.includes(square) && <span className={piece ? "legal-capture" : "legal-dot"} />}
                    {colIndex === 0 && <span className="coordinate rank">{8 - rowIndex}</span>}
                    {rowIndex === 7 && <span className="coordinate file">{files[colIndex]}</span>}
                  </button>
                );
              })
            )}
          </div>
          <div className="board-footer"><span>♙ الأبيض</span><span>♟ الأسود</span></div>
        </div>

        <aside className="side-panel">
          <div className="panel-card">
            <div className="panel-title">طريقة اللعب</div>
            <button className={`mode-option ${mode === "computer" ? "active" : ""}`}
              onClick={() => { setMode("computer"); resetGame(); }}>
              <span className="mode-icon"><Cpu size={20} /></span>
              <span><b>ضد الكمبيوتر</b><small>محرك Stockfish 19 Lite</small></span>
            </button>
            <button className={`mode-option ${mode === "local" ? "active" : ""}`}
              onClick={() => { setMode("local"); resetGame(); }}>
              <span className="mode-icon"><Users size={20} /></span>
              <span><b>لاعبان محلياً</b><small>تناوب على نفس الجهاز</small></span>
            </button>
            {mode === "computer" && <div className="difficulty">
              <label htmlFor="difficulty">مستوى الكمبيوتر</label>
              <select id="difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty)}>
                <option value="easy">سهل</option><option value="medium">متوسط</option><option value="hard">صعب</option>
              </select>
              <small>{engineReady ? "المحرك جاهز" : "جارٍ تحميل المحرك…"}</small>
            </div>}
            <div className="panel-divider" />
            <div className="panel-title">إدارة المباراة</div>
            <button className="action-button primary" onClick={resetGame}><RotateCcw size={17} /> مباراة جديدة</button>
            <button className="action-button" onClick={undoMove} disabled={game.history().length === 0 || engineThinking}><Undo2 size={17} /> تراجع</button>
            <button className="action-button" onClick={resign} disabled={game.isGameOver() || resigned}><Flag size={17} /> استسلام</button>
            <div className="notice">{engineThinking && <LoaderCircle className="spin" size={14} />} {engineError || notice}</div>
          </div>
          <div className="online-card">
            <div className="online-icon"><Users size={19} /></div>
            <div><b>اللعب عبر الإنترنت</b><p>البنية متعددة اللاعبين ستكون المرحلة التالية؛ لا توجد مباريات شبكية مفعّلة بعد.</p></div>
          </div>
        </aside>
      </section>
      <footer>Pi Chess <span>·</span> مشروع مستقل مفتوح المصدر</footer>
    </main>
  );
}
