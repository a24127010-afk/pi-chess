import { useCallback, useEffect, useMemo, useRef, useState, useId, type ReactNode } from "react";
import { Chess, type Square } from "chess.js";
import { buildReplayPosition } from "./replay";
import { RotateCcw, Users, Cpu, Flag, Undo2, LoaderCircle, Wifi, ShieldCheck, Trophy, History, Target, Download, Bell, House, ChartNoAxesColumnIncreasing, Crown, UserRound } from "lucide-react";
import { beginPiSignIn, consumePiSignInCallback } from "./pi-sdk";
import { applyDocumentLanguage, translateText, type AppLanguage } from "./i18n";
import { trainingDepth, trainingGoal, trainingLevels, trainingSkill, type TrainingLevel } from "./training";
import { describeEngineHint, parseEngineHint } from "./engine-hints";
import { chooseFallbackMove } from "./fallback-engine";
import { playChessMoveSound, unlockChessAudio } from "./move-sounds";
import OpeningAcademy from "./OpeningAcademy";
import PiPaymentsPanel from "./PiPaymentsPanel";
import ChallengesPanel from "./ChallengesPanel";
import TacticsTrainer from "./TacticsTrainer";
import GoldChessScene from "./GoldChessScene";
import PremiumHomeShowcase from "./PremiumHomeShowcase";

const files = ["a", "b", "c", "d", "e", "f", "g", "h"];

type ChessPieceType = "k" | "q" | "r" | "b" | "n" | "p";
function ChessPieceArt({ type, color, className = "" }: { type: ChessPieceType; color: "w" | "b"; className?: string }) {
  const light = color === "w";
  const uid = useId().replace(/:/g, "");
  const gold = "gold-metal-" + uid;
  const edge = "gold-edge-" + uid;
  const shadow = "gold-shadow-" + uid;
  const pieceStroke = light ? "#ffffff" : "#9aa7b8";
  const shapes: Record<ChessPieceType, ReactNode> = {
    k: <g className="sculpted-piece">
      <path d="M43 61 38 34 45 29 50 35 55 29 62 34 57 61 67 83 73 103H27L33 83Z" />
      <path d="M44 31V13h12v18M36 20h28" className="piece-cross" />
      <path d="M39 62q11-9 22 0l8 17H31Z" className="piece-collar" />
      <path d="M38 83h24M35 92h30" className="piece-engrave" />
    </g>,
    q: <g className="sculpted-piece">
      <path d="m28 77-9-37 17 17 14-39 14 39 17-17-9 37 8 10H20Z" />
      <path d="M24 88h52l-5 13H29Z" />
      <g className="piece-jewels"><circle cx="19" cy="35" r="7"/><circle cx="50" cy="13" r="7"/><circle cx="81" cy="35" r="7"/><circle cx="35" cy="52" r="5"/><circle cx="65" cy="52" r="5"/></g>
      <path d="M32 79h36" className="piece-engrave" />
    </g>,
    r: <g className="sculpted-piece">
      <path d="M27 36h66v13H27z" />
      <path d="M31 36V17h12v9h10v-9h12v9h10v-9h12v19Z" />
      <path d="M34 49h52l-4 39H38Z" />
      <path d="M30 88h60v12H30z" />
      <path d="M43 53v29M50 53v29M57 53v29M64 53v29M71 53v29" className="piece-engrave" />
    </g>,
    b: <g className="sculpted-piece">
      <path d="M50 15c-4 17-18 23-19 42-1 12 8 20 19 23 11-3 20-11 19-23-1-19-15-25-19-42Z" />
      <path d="M43 35 57 51 45 69" className="piece-cut" />
      <path d="M32 79h36l9 12H23Z" />
      <circle cx="50" cy="14" r="5" className="piece-jewel" />
    </g>,
    n: <g className="sculpted-piece">
      <path d="M29 91c3-13 12-20 22-26-9-8-13-17-11-29 2-15 16-26 33-29-5 11-1 18 8 25 12 10 15 23 9 36-4 9-12 15-22 18l10 10H28Z" />
      <path d="M42 46c9-8 20-10 31-6-8 2-12 7-15 13-6-1-11-3-16-7Z" className="piece-cut" />
      <path d="M61 38c4-2 8-2 12 0" className="piece-engrave" />
      <circle cx="70" cy="34" r="3" className="piece-eye" />
      <path d="m81 54 12 5-13 4" className="piece-muzzle" />
      <path d="M37 83h38" className="piece-engrave" />
    </g>,
    p: <g className="sculpted-piece">
      <circle cx="50" cy="31" r="16" />
      <path d="M37 49c-8 8-9 20-2 29l-8 12h46l-8-12c7-9 6-21-2-29-7 6-19 6-26 0Z" />
      <path d="M28 91h44l7 10H21Z" />
      <path d="M39 70h22" className="piece-engrave" />
    </g>
  };
  return <svg className={"chess-piece-art " + (light ? "piece-light" : "piece-dark") + " " + className} viewBox="0 0 100 125" role="img" aria-label={(light ? "White " : "Black ") + ({k:"king",q:"queen",r:"rook",b:"bishop",n:"knight",p:"pawn"})[type]} focusable="false">
    <defs>
      <linearGradient id={gold} x1="0" y1="0" x2="1" y2="0.2">
        <stop offset="0" stopColor={light ? "#8b95a4" : "#03060b"}/>
        <stop offset=".12" stopColor={light ? "#d5dce5" : "#111722"}/>
        <stop offset=".28" stopColor={light ? "#ffffff" : "#566273"}/>
        <stop offset=".43" stopColor={light ? "#aab5c3" : "#080d14"}/>
        <stop offset=".58" stopColor={light ? "#f3f5f8" : "#303b4b"}/>
        <stop offset=".76" stopColor={light ? "#9aa7b8" : "#05090f"}/>
        <stop offset=".9" stopColor={light ? "#e8edf3" : "#202a38"}/>
        <stop offset="1" stopColor={light ? "#667386" : "#020407"}/>
      </linearGradient>
      <linearGradient id={edge} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={light ? "#ffffff" : "#748196"}/>
        <stop offset=".35" stopColor={light ? "#c4ccd7" : "#263142"}/>
        <stop offset="1" stopColor={light ? "#667386" : "#03060b"}/>
      </linearGradient>
      <filter id={shadow} x="-45%" y="-35%" width="190%" height="195%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="2.8" result="blur"/>
        <feOffset dy="4" dx="1" result="offset"/>
        <feComponentTransfer><feFuncA type="linear" slope=".58"/></feComponentTransfer>
        <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <ellipse cx="50" cy="117" rx="30" ry="5.5" fill="#000" opacity=".48"/>
    <g filter={"url(#" + shadow + ")"}>
      <path d="M19 105q31-8 62 0l-4 9q-27 8-54 0Z" fill={"url(#" + edge + ")"} stroke={pieceStroke} strokeWidth="1.2"/>
      <path d="M23 101q27-7 54 0l-4 7q-23 6-46 0Z" fill={"url(#" + gold + ")"} stroke={pieceStroke} strokeWidth="1"/>
      <path d="M29 96q21-6 42 0l-3 6q-18 5-36 0Z" fill={"url(#" + edge + ")"} opacity=".95"/>
      <g fill={"url(#" + gold + ")"} stroke={pieceStroke} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">{shapes[type]}</g>
      <path d="M25 107q25 7 50 0" fill="none" stroke={light ? "#ffffff" : "#77869a"} strokeWidth="1.5" opacity=".8"/>
      <path d="M31 99q19-5 38 0" fill="none" stroke={light ? "#ffffff" : "#66758a"} strokeWidth="1.2" opacity=".75"/>
      <g fill="none" stroke={light ? "#ffffff" : "#66758a"} strokeWidth="1.2" opacity=".62" strokeLinecap="round"><path d="M35 41q-4 20 2 31"/><path d="M42 25q-3 8-2 15"/></g>
    </g>
  </svg>;
}

type HeroBoardPiece = { type: ChessPieceType; color: "w" | "b" };
const heroBoardPieces: Record<string, HeroBoardPiece> = {
  a8:{type:"r",color:"b"}, b8:{type:"n",color:"b"}, c8:{type:"b",color:"b"}, d8:{type:"q",color:"b"}, e8:{type:"k",color:"b"}, f8:{type:"b",color:"b"}, g8:{type:"n",color:"b"}, h8:{type:"r",color:"b"},
  a7:{type:"p",color:"b"}, b7:{type:"p",color:"b"}, c7:{type:"p",color:"b"}, d7:{type:"p",color:"b"}, e7:{type:"p",color:"b"}, f7:{type:"p",color:"b"}, g7:{type:"p",color:"b"}, h7:{type:"p",color:"b"},
  a2:{type:"p",color:"w"}, b2:{type:"p",color:"w"}, c2:{type:"p",color:"w"}, d2:{type:"p",color:"w"}, e2:{type:"p",color:"w"}, f2:{type:"p",color:"w"}, g2:{type:"p",color:"w"}, h2:{type:"p",color:"w"},
  a1:{type:"r",color:"w"}, b1:{type:"n",color:"w"}, c1:{type:"b",color:"w"}, d1:{type:"q",color:"w"}, e1:{type:"k",color:"w"}, f1:{type:"b",color:"w"}, g1:{type:"n",color:"w"}, h1:{type:"r",color:"w"}
};

type Mode = "computer" | "local" | "online";
type AppPage = "home" | "multiplayer" | "create-room" | "ai-chess" | "tournaments" | "leaderboards" | "analysis" | "profile";
const PAGE_PATHS: Record<AppPage, string> = { home: "/", multiplayer: "/multiplayer", "create-room": "/multiplayer/create-room", "ai-chess": "/ai-chess", tournaments: "/tournaments", leaderboards: "/leaderboards", analysis: "/analysis", profile: "/profile" };
function pageFromPath(path: string): AppPage { const normalized = path.replace(/\/+$/, "") || "/"; const match = (Object.entries(PAGE_PATHS) as [AppPage, string][]).find(([, route]) => route === normalized); return match?.[0] ?? "home"; }
const PAGE_META: Record<Exclude<AppPage, "home">, { eyebrow: string; title: string; description: string; icon: string }> = {
  "create-room": { eyebrow: "PRIVATE CHESS ROOM", title: "إنشاء غرفة خاصة", description: "أنشئ غرفة خاصة وشارك رمز الدعوة مع صديقك للعب مباراة مباشرة.", icon: "♜" },
  multiplayer: { eyebrow: "GLOBAL MULTIPLAYER ARENA", title: "اللعب الجماعي", description: "ابحث عن خصم مناسب، أنشئ غرفة خاصة، أو انضم إلى أصدقائك في مباراة مباشرة.", icon: "♟" },
  "ai-chess": { eyebrow: "STOCKFISH TRAINING LAB", title: "الذكاء الاصطناعي", description: "تدرّب ضد محرك الشطرنج واختر المستوى الذي يناسب خبرتك.", icon: "♞" },
  tournaments: { eyebrow: "COMPETE · IMPROVE · WIN", title: "البطولات", description: "اكتشف البطولات المفتوحة، انضم إلى المنافسات، أو أنشئ بطولة مجانية.", icon: "🏆" },
  leaderboards: { eyebrow: "GLOBAL PLAYER RANKINGS", title: "التصنيف العالمي", description: "تابع تقييمات اللاعبين وترتيب المتنافسين في Pi Chess.", icon: "♛" },
  analysis: { eyebrow: "CHESS POSITION REVIEW", title: "تحليل المباراة", description: "راجع وضع الرقعة وسجل النقلات وأدوات إدارة المباراة.", icon: "▥" },
  profile: { eyebrow: "YOUR CHESS IDENTITY", title: "الملف الشخصي", description: "إحصائياتك، إنجازاتك، سجل مبارياتك وتطور تقييمك.", icon: "♙" }
};
type Difficulty = TrainingLevel;
type LeaderboardEntry = { username: string; rating: number; games_played: number; wins: number };
type TournamentEntry = { id: string; name: string; status: string; starts_at: string | null; max_players: number; organizer: string; entrants: number };
type PlayerProfile = { rating: number; games_played: number; wins: number; draws: number; losses: number; created_at?: string };
type PlayerGame = { id: string; opponent: string; outcome: "win" | "loss" | "draw"; color: "white" | "black"; created_at: string; rating_delta: number };
type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }> };
function cloneGame(source: Chess): Chess {
  const copy = new Chess();
  for (const move of source.history({ verbose: true })) {
    copy.move({ from: move.from, to: move.to, promotion: move.promotion });
  }
  return copy;
}
const apiBase = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env.VITE_CHESS_API_URL?.replace(/\/$/, "");
const SAVED_ROOM_KEY = "pi-chess-room-code-v1";
const PI_SESSION_KEY = "pi-chess-verified-session-v1";

function createEngineWorker() {
  return new Worker("/engine/stockfish-19-lite-single.js");
}

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>(() => pageFromPath(window.location.pathname));
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadChallengeCount, setUnreadChallengeCount] = useState(0);
  const handleIncomingChallengeCount = useCallback((count: number) => setUnreadChallengeCount(count), []);
  const [language, setLanguage] = useState<AppLanguage>(() => {
    try { return window.localStorage.getItem("pichess-language") === "en" ? "en" : "ar"; } catch { return "ar"; }
  });
  const [game, setGame] = useState(() => new Chess());
  const gameRef = useRef(game);
  gameRef.current = game;
  const [selected, setSelected] = useState<Square | null>(null);
  const [mode, setMode] = useState<Mode>("computer");
  const [difficulty, setDifficulty] = useState<Difficulty>("intermediate");
  const [aiGameStarted, setAiGameStarted] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [engineThinking, setEngineThinking] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  soundEnabledRef.current = soundEnabled;
  const [hintMove, setHintMove] = useState<{ from: Square; to: Square } | null>(null);
  const [promotionPending, setPromotionPending] = useState<Square | null>(null);
  const pendingHintRef = useRef(false);
  const pendingHintInfoRef = useRef<string[]>([]);
  const [engineError, setEngineError] = useState("");
  const [offlineEngine, setOfflineEngine] = useState(false);
  const [savedGameReady, setSavedGameReady] = useState(false);
  const [resigned, setResigned] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const busyRef = useRef(false);
  const requestedFenRef = useRef("");
  const socketRef = useRef<WebSocket | null>(null);
  const onlinePlyRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTargetRef = useRef<{ room: string; token: string } | null>(null);
  const [roomCode, setRoomCode] = useState("");
  const [activeRoom, setActiveRoom] = useState("");
  const [onlineColor, setOnlineColor] = useState<"w" | "b" | null>(null);
  const [onlineStatus, setOnlineStatus] = useState("غير متصل");
  const [onlinePlayers, setOnlinePlayers] = useState(0);
  const [onlineResult, setOnlineResult] = useState("");
  const [piUser, setPiUser] = useState<{ uid: string; username: string } | null>(null);
  const [sessionToken, setSessionToken] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardQuery, setLeaderboardQuery] = useState("");
  const [showAllLeaders, setShowAllLeaders] = useState(false);
  const [tournaments, setTournaments] = useState<TournamentEntry[]>([]);
  const [globalReady, setGlobalReady] = useState(false);
  const [globalError, setGlobalError] = useState("");
  const [tournamentName, setTournamentName] = useState("");
  const [tournamentCapacity, setTournamentCapacity] = useState("32");
  const [tournamentBusy, setTournamentBusy] = useState(false);
  const [joiningTournamentId, setJoiningTournamentId] = useState("");
  const [matchmakingState, setMatchmakingState] = useState<"idle" | "waiting" | "matched">("idle");
  const matchmakingAbortRef = useRef<AbortController | null>(null);
  const [roomCreating, setRoomCreating] = useState(false);
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(null);
  const [playerGames, setPlayerGames] = useState<PlayerGame[]>([]);
  const profileAnalytics = useMemo(() => {
    const played = playerProfile?.games_played ?? 0;
    const wins = playerProfile?.wins ?? 0;
    const draws = playerProfile?.draws ?? 0;
    const losses = playerProfile?.losses ?? Math.max(0, played - wins - draws);
    const winRate = played ? Math.round(wins / played * 100) : 0;
    const recent = playerGames.slice(0, 10);
    let streak = 0;
    if (recent.length) {
      const first = recent[0].outcome;
      if (first !== "draw") for (const match of recent) { if (match.outcome !== first) break; streak++; }
    }
    const recentDelta = recent.reduce((sum, match) => sum + (Number(match.rating_delta) || 0), 0);
    return { played, wins, draws, losses, winRate, streak, streakType: recent[0]?.outcome ?? "none", recentDelta };
  }, [playerProfile, playerGames]);
  const [expandedReplayId, setExpandedReplayId] = useState("");
  const [replayMoves, setReplayMoves] = useState<string[]>([]);
  const [replayPly, setReplayPly] = useState(0);
  const [replayLoading, setReplayLoading] = useState(false);
  const [replayError, setReplayError] = useState("");
  const [profileLoading, setProfileLoading] = useState(false);
  const [notice, setNotice] = useState("اختر طريقة اللعب وابدأ المباراة");
  const [networkOnline, setNetworkOnline] = useState(() => navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [appInstalled, setAppInstalled] = useState(() => window.matchMedia?.("(display-mode: standalone)").matches ?? false);
  const [focusedSquare, setFocusedSquare] = useState<Square>("e2");
  const [chatMessages, setChatMessages] = useState<{ username: string; text: string; sentAt: number }[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [voiceStatus, setVoiceStatus] = useState("الصوت متوقف");
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const piCallbackStartedRef = useRef(false);
  const voiceRequestedRef = useRef(false);
  const voiceOfferStartedRef = useRef(false);
  const pendingRtcSignalsRef = useRef<{ type: "offer" | "answer" | "candidate"; sdp?: string; candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null }[]>([]);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setAppInstalled(true);
      setInstallPrompt(null);
      setNotice("تم تثبيت Pi Chess على جهازك بنجاح.");
    };
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const updateInstalledState = () => {
      const iosStandalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
      setAppInstalled(displayMode.matches || iosStandalone);
    };
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    displayMode.addEventListener?.("change", updateInstalledState);
    updateInstalledState();
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
      displayMode.removeEventListener?.("change", updateInstalledState);
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActivePage(pageFromPath(window.location.pathname));
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const pageTitle = activePage === "home" ? "PiChess — العب الشطرنج مع العالم" : `${PAGE_META[activePage].title} | PiChess`;
    document.title = translateText(pageTitle, language);
  }, [activePage, language]);

  useEffect(() => {
    try { window.localStorage.setItem("pichess-language", language); } catch { /* language remains active for this session */ }
    applyDocumentLanguage(language);

    // Keep one observer for the active language. Translate only DOM nodes React
    // inserts or updates instead of rescanning the entire application after every
    // route transition; this avoids expensive full-page walks on mobile devices.
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "characterData") {
          const node = record.target;
          if (node.nodeValue) {
            const translated = translateText(node.nodeValue, language);
            if (translated !== node.nodeValue) node.nodeValue = translated;
          }
          continue;
        }
        for (const addedNode of record.addedNodes) {
          if (addedNode.nodeType === Node.TEXT_NODE) {
            if (addedNode.nodeValue) {
              const translated = translateText(addedNode.nodeValue, language);
              if (translated !== addedNode.nodeValue) addedNode.nodeValue = translated;
            }
          } else {
            applyDocumentLanguage(language, addedNode);
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [language]);

  function navigateToPage(page: AppPage, replace = false) {
    const path = PAGE_PATHS[page];
    if (window.location.pathname !== path) {
      if (replace) window.history.replaceState({ page }, "", path);
      else window.history.pushState({ page }, "", path);
    }
    setActivePage(page);
    if (page === "ai-chess") setAiGameStarted(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  const board = useMemo(() => game.board(), [game]);
  const boardRows = useMemo(() => onlineColor === "b" ? board.slice().reverse().map(rank => rank.slice().reverse()) : board, [board, onlineColor]);
  const replayBoard = useMemo(() => {
    const replay = buildReplayPosition(replayMoves, replayPly);
    const rows = replay.board;
    const playerColor = playerGames.find(match => match.id === expandedReplayId)?.color;
    const rotated = playerColor === "black";
    return {
      rows: rotated ? rows.slice().reverse().map(rank => rank.slice().reverse()) : rows,
      files: rotated ? [...files].reverse() : files,
      moveNumber: replay.moveNumber,
      appliedPly: replay.appliedPly,
      lastMove: replay.lastMove,
      turn: replay.turn === "w" ? "الأبيض" : "الأسود",
      fen: replay.fen
    };
  }, [replayMoves, replayPly, playerGames, expandedReplayId]);
  const boardFiles = onlineColor === "b" ? [...files].reverse() : files;
  const legalTargets = useMemo(() => new Set<Square>(selected ? game.moves({ square: selected, verbose: true }).map(move => move.to) : []), [game, selected]);
  const lastMove = useMemo(() => {
    const history = game.history({ verbose: true });
    return history.length ? history[history.length - 1] : null;
  }, [game]);
  const movePairs = useMemo(() => {
    const history = game.history();
    return Array.from({ length: Math.ceil(history.length / 2) }, (_, index) => ({
      number: index + 1,
      white: history[index * 2],
      black: history[index * 2 + 1] || ""
    }));
  }, [game]);
  const turnLabel = game.turn() === "w" ? "الأبيض" : "الأسود";
  const status = onlineResult || (resigned
    ? "انتهت المباراة بالاستسلام"
    : game.isCheckmate()
      ? `كش مات — فاز ${game.turn() === "w" ? "الأسود" : "الأبيض"}`
      : game.isDraw()
        ? "تعادل"
        : game.isCheck()
          ? `كش على ${turnLabel}`
          : `الدور على ${turnLabel}`);

  async function installApp() {
    if (!installPrompt) {
      setNotice("للتثبيت: افتح قائمة المتصفح ثم اختر «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».");
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setAppInstalled(true);
        setNotice("جارٍ تثبيت Pi Chess على جهازك.");
      } else {
        setNotice("يمكنك تثبيت Pi Chess لاحقاً من قائمة المتصفح.");
      }
    } catch {
      setNotice("افتح قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».");
    } finally {
      setInstallPrompt(null);
    }
  }

  async function loadGlobalData() {
    if (!apiBase) return;
    try {
      const [leadersResponse, tournamentsResponse] = await Promise.all([
        fetch(apiBase + "/api/leaderboard?limit=50"),
        fetch(apiBase + "/api/tournaments")
      ]);
      if (leadersResponse.status === 503 || tournamentsResponse.status === 503) {
        setGlobalReady(false);
        setGlobalError("تعذر تحميل بيانات الساحة العالمية من خادم Railway.");
        return;
      }
      if (!leadersResponse.ok || !tournamentsResponse.ok) throw new Error("تعذر تحميل بيانات الساحة العالمية");
      const leaders = await leadersResponse.json() as { players: LeaderboardEntry[] };
      const events = await tournamentsResponse.json() as { tournaments: TournamentEntry[] };
      setLeaderboard(leaders.players || []);
      setTournaments(events.tournaments || []);
      setGlobalReady(true);
      setGlobalError("");
    } catch (error) {
      setGlobalError(error instanceof Error ? error.message : "تعذر الاتصال بالساحة العالمية");
    }
  }

  async function startQuickMatch() {
    if (matchmakingState === "waiting") return;
    if (!sessionToken) { setEngineError("سجّل الدخول بحساب Pi أولاً للمطابقة العالمية."); return; }
    if (!apiBase) { setEngineError("خادم المطابقة غير مضبوط."); return; }
    setEngineError("");
    const controller = new AbortController();
    matchmakingAbortRef.current?.abort();
    matchmakingAbortRef.current = controller;
    setMatchmakingState("waiting");
    try {
      const headers = { Authorization: "Bearer " + sessionToken };
      const response = await fetch(apiBase + "/api/matchmaking/join", {
        method: "POST", headers, signal: controller.signal, cache: "no-store"
      });
      const joined = await response.json() as { status?: string; roomId?: string; error?: string };
      if (!response.ok) throw new Error(joined.error || "تعذرت المطابقة");

      // The queue is asynchronous: poll its authenticated status endpoint until
      // the Durable Object assigns a room, or the player cancels.
      let result = joined;
      for (let attempt = 0; !controller.signal.aborted && attempt < 150; attempt++) {
        if (result.status === "matched" && result.roomId) {
          setMatchmakingState("matched");
          setRoomCode(result.roomId);
          try { localStorage.setItem(SAVED_ROOM_KEY, result.roomId); } catch { /* storage may be unavailable */ }
          setMode("online");
          connectOnline(result.roomId, sessionToken);
          matchmakingAbortRef.current = null;
          return;
        }
        if (result.status !== "waiting") throw new Error("انتهى طلب المطابقة. حاول بدء البحث من جديد.");
        await new Promise(resolve => window.setTimeout(resolve, 2000));
        if (controller.signal.aborted) return;
        const statusResponse = await fetch(apiBase + "/api/matchmaking/status", {
          method: "GET", headers, cache: "no-store", signal: controller.signal
        });
        const status = await statusResponse.json() as { status?: string; roomId?: string; error?: string };
        if (!statusResponse.ok) throw new Error(status.error || "تعذر تحديث حالة البحث عن خصم");
        result = status;
      }
      if (!controller.signal.aborted) {
        await fetch(apiBase + "/api/matchmaking/leave", { method: "POST", headers }).catch(() => undefined);
        setMatchmakingState("idle");
        setEngineError("لم نعثر على خصم خلال خمس دقائق. يمكنك المحاولة مرة أخرى.");
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setMatchmakingState("idle");
        setEngineError(error instanceof Error ? error.message : "تعذرت المطابقة");
      }
    } finally {
      if (matchmakingAbortRef.current === controller) matchmakingAbortRef.current = null;
    }
  }

  async function cancelQuickMatch() {
    matchmakingAbortRef.current?.abort();
    matchmakingAbortRef.current = null;
    if (sessionToken && apiBase) {
      await fetch(apiBase + "/api/matchmaking/leave", { method: "POST", headers: { Authorization: "Bearer " + sessionToken } }).catch(() => undefined);
    }
    setMatchmakingState("idle");
    setEngineError("تم إلغاء البحث عن خصم.");
  }

  async function createTournament() {
    if (tournamentBusy) return;
    if (!apiBase) { setEngineError("خادم البطولات غير مضبوط."); return; }
    if (!sessionToken) { setEngineError("سجّل الدخول بحساب Pi لإنشاء بطولة."); return; }
    const name = tournamentName.trim();
    if (name.length < 3) { setEngineError("اسم البطولة يجب أن يتكون من 3 أحرف على الأقل."); return; }
    setTournamentBusy(true);
    try {
      const response = await fetch(apiBase + "/api/tournaments", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: "Bearer " + sessionToken },
        body: JSON.stringify({ name, maxPlayers: Number(tournamentCapacity) })
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "تعذر إنشاء البطولة");
      setTournamentName("");
      await loadGlobalData();
      setEngineError("");
    } catch (error) {
      setEngineError(error instanceof Error ? error.message : "تعذر إنشاء البطولة");
    } finally { setTournamentBusy(false); }
  }

  async function joinTournament(id: string) {
    if (joiningTournamentId) return;
    if (!apiBase) { setEngineError("خادم البطولات غير مضبوط."); return; }
    if (!sessionToken) {
      setEngineError("سجّل الدخول بحساب Pi للانضمام إلى البطولة.");
      return;
    }
    setJoiningTournamentId(id);
    try {
      const response = await fetch(apiBase + "/api/tournaments/" + id + "/join", {
        method: "POST", headers: { Authorization: "Bearer " + sessionToken }
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "تعذر الانضمام إلى البطولة");
      await loadGlobalData();
      setEngineError("");
    } catch (error) {
      setEngineError(error instanceof Error ? error.message : "تعذر الانضمام إلى البطولة");
    } finally { setJoiningTournamentId(""); }
  }

  function stopVoice() {
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current?.getTracks().forEach(track => track.stop());
    localStreamRef.current = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    voiceRequestedRef.current = false;
    voiceOfferStartedRef.current = false;
    pendingRtcSignalsRef.current = [];
    pendingIceCandidatesRef.current = [];
    setVoiceEnabled(false);
    setVoiceStatus("الصوت متوقف");
  }

  function sendChat() {
    const text = chatDraft.trim();
    if (!text || text.length > 500 || socketRef.current?.readyState !== WebSocket.OPEN) return;
    socketRef.current.send(JSON.stringify({ type: "chat", text }));
    setChatMessages(messages => [...messages, { username: piUser?.username || "أنت", text, sentAt: Date.now() }].slice(-80));
    setChatDraft("");
  }

  async function createVoicePeer() {
    if (peerRef.current) return peerRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    localStreamRef.current = stream;
    const peer = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    peerRef.current = peer;
    stream.getTracks().forEach(track => peer.addTrack(track, stream));
    peer.ontrack = event => {
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = event.streams[0];
        void remoteAudioRef.current.play().catch(() => setVoiceStatus("اضغط تشغيل الصوت للسماح بسماع الخصم"));
      }
    };
    peer.onicecandidate = event => {
      if (event.candidate && socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ type: "rtc-signal", signal: { type: "candidate", ...event.candidate.toJSON() } }));
      }
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") setVoiceStatus("المكالمة الصوتية متصلة");
      else if (peer.connectionState === "failed" || peer.connectionState === "disconnected") setVoiceStatus("انقطع الصوت؛ تحقق من الشبكة والأذونات");
    };
    return peer;
  }

  async function startVoice() {
    if (mode !== "online" || onlinePlayers < 2 || socketRef.current?.readyState !== WebSocket.OPEN) {
      setEngineError("اتصل بغرفة تضم لاعبين اثنين أولاً لتفعيل الصوت.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !("RTCPeerConnection" in window)) {
      setEngineError("المتصفح لا يدعم الاتصال الصوتي أو أن الصفحة ليست عبر HTTPS.");
      return;
    }
    try {
      voiceRequestedRef.current = true;
      await createVoicePeer();
      setVoiceEnabled(true);
      setVoiceStatus("تم تشغيل الميكروفون؛ جارٍ الاتصال بالخصم…");
      const queuedSignals = pendingRtcSignalsRef.current.splice(0);
      for (const signal of queuedSignals) await handleRtcSignal(signal);
      if (onlineColor === "w") {
        const peer = peerRef.current!;
        if (!voiceOfferStartedRef.current) {
          voiceOfferStartedRef.current = true;
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          socketRef.current?.send(JSON.stringify({ type: "rtc-signal", signal: { type: "offer", sdp: offer.sdp } }));
        }
      }
    } catch (error) {
      stopVoice();
      setEngineError(error instanceof Error ? error.message : "تعذر تشغيل الميكروفون");
    }
  }

  async function handleRtcSignal(signal: { type: "offer" | "answer" | "candidate"; sdp?: string; candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null }) {
    if (!voiceRequestedRef.current) {
      pendingRtcSignalsRef.current.push(signal);
      setVoiceStatus("الخصم جاهز للصوت؛ اضغط بدء المكالمة واسمح بالميكروفون.");
      return;
    }
    try {
      const peer = await createVoicePeer();
      if (signal.type === "candidate") {
        const candidate: RTCIceCandidateInit = { candidate: signal.candidate, sdpMid: signal.sdpMid, sdpMLineIndex: signal.sdpMLineIndex };
        if (!peer.remoteDescription) pendingIceCandidatesRef.current.push(candidate);
        else await peer.addIceCandidate(candidate);
        return;
      }
      if (signal.type === "offer") {
        await peer.setRemoteDescription({ type: "offer", sdp: signal.sdp });
        for (const candidate of pendingIceCandidatesRef.current.splice(0)) await peer.addIceCandidate(candidate);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        socketRef.current?.send(JSON.stringify({ type: "rtc-signal", signal: { type: "answer", sdp: answer.sdp } }));
        setVoiceEnabled(true);
        setVoiceStatus("جارٍ إنشاء الاتصال الصوتي…");
      } else if (signal.type === "answer") {
        await peer.setRemoteDescription({ type: "answer", sdp: signal.sdp });
        for (const candidate of pendingIceCandidatesRef.current.splice(0)) await peer.addIceCandidate(candidate);
      }
    } catch {
      setVoiceStatus("تعذر إنشاء الاتصال الصوتي");
    }
  }

  function clearReconnectTimer() {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }

  function disconnectOnline() {
    reconnectTargetRef.current = null;
    reconnectAttemptsRef.current = 0;
    clearReconnectTimer();
    stopVoice();
    const previousSocket = socketRef.current;
    socketRef.current = null;
    previousSocket?.close(1000, "Client disconnected");
    setActiveRoom("");
    setOnlineColor(null);
    setOnlinePlayers(0);
    setOnlineStatus("غير متصل");
    setChatMessages([]);
  }

  async function connectOnline(room: string, token: string, isReconnect = false) {
    if (!apiBase) {
      setEngineError("لم يتم ضبط عنوان خادم المباريات على Railway في إعدادات البناء.");
      return;
    }
    clearReconnectTimer();
    if (!isReconnect) {
      reconnectTargetRef.current = { room, token };
      reconnectAttemptsRef.current = 0;
    }
    const previousSocket = socketRef.current;
    socketRef.current = null;
    // Mark reconnect replacement explicitly so the server does not announce
    // a false opponent-disconnect while the new socket is being established.
    previousSocket?.close(isReconnect ? 4001 : 1000, isReconnect ? "Reconnected" : "Replacing room connection");
    const resumeVoiceAfterReconnect = isReconnect && voiceRequestedRef.current;
    stopVoice();
    if (resumeVoiceAfterReconnect) {
      // Preserve the user's explicit voice opt-in; the peer is recreated after
      // the authoritative room state arrives on the replacement socket.
      voiceRequestedRef.current = true;
      setVoiceStatus("عاد الاتصال؛ جارٍ إعادة تهيئة الصوت…");
    }
    let ticket: string;
    try {
      const ticketResponse = await fetch(`${apiBase}/api/rooms/${encodeURIComponent(room)}/socket-ticket`, {
        method: "POST",
        headers: { Authorization: "Bearer " + token }
      });
      const ticketData = await ticketResponse.json() as { ticket?: string; error?: string };
      if (!ticketResponse.ok || !ticketData.ticket) throw new Error(ticketData.error || "تعذر إنشاء تذكرة اتصال آمنة.");
      ticket = ticketData.ticket;
    } catch (error) {
      if (reconnectTargetRef.current?.room === room && reconnectTargetRef.current?.token === token) {
        setOnlineStatus("تعذر إنشاء اتصال آمن بالغرفة؛ حاول إعادة الاتصال.");
        setEngineError(error instanceof Error ? error.message : "تعذر الاتصال بالغرفة.");
      }
      return;
    }
    if (reconnectTargetRef.current?.room !== room || reconnectTargetRef.current?.token !== token) return;
    const wsBase = apiBase.replace(/^http/, "ws");
    const socket = new WebSocket(`${wsBase}/api/rooms/${room}?ticket=${encodeURIComponent(ticket)}`);
    socketRef.current = socket;
    setActiveRoom(room);
    setRoomCode(room);
    setOnlineResult("");
    setOnlineStatus(isReconnect ? "انقطع الاتصال؛ جارٍ إعادة الاتصال…" : "جارٍ الاتصال…");
    socket.onopen = () => {
      if (socketRef.current !== socket) return;
      reconnectAttemptsRef.current = 0;
      setOnlineStatus("متصل بالغرفة");
    };
    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(String(event.data)) as {
          type: string; fen?: string; moves?: string[]; you?: "w" | "b"; players?: number; count?: number; message?: string; status?: string; result?: string; drawOffered?: boolean;
          username?: string; text?: string; sentAt?: number; messages?: { username: string; text: string; sentAt: number }[]; signal?: { type: "offer" | "answer" | "candidate"; sdp?: string; candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null };
        };
        if (message.type === "state" && message.fen) {
          onlinePlyRef.current = Array.isArray(message.moves) ? message.moves.length : 0;
          const syncedGame = new Chess(message.fen);
          const syncedMoves = syncedGame.history({ verbose: true });
          if (syncedMoves.length > gameRef.current.history().length && syncedMoves.length) {
            playChessMoveSound(syncedMoves[syncedMoves.length - 1], soundEnabledRef.current);
          }
          setGame(syncedGame);
          if (message.you) setOnlineColor(message.you);
          if (message.you === "w" && voiceRequestedRef.current && !voiceOfferStartedRef.current) {
            // Let the player-count state commit before startVoice validates it.
            window.setTimeout(() => {
              if (socketRef.current === socket && voiceRequestedRef.current) void startVoice();
            }, 0);
          }
          setOnlinePlayers(message.players ?? 1);
          setOnlineResult(message.result === "white-wins" ? "فاز الأبيض" : message.result === "black-wins" ? "فاز الأسود" : message.result === "draw" ? "تعادل" : "");
          if (message.status === "finished" && token) void loadPlayerData(token);
          setSelected(null);
          setNotice("تمت مزامنة المباراة من الخادم");
        } else if (message.type === "chat-history" && Array.isArray(message.messages)) {
          setChatMessages(message.messages.filter((entry: unknown): entry is { username: string; text: string; sentAt: number } =>
            Boolean(entry && typeof entry === "object" &&
              typeof (entry as { username?: unknown }).username === "string" &&
              typeof (entry as { text?: unknown }).text === "string" &&
              typeof (entry as { sentAt?: unknown }).sentAt === "number"
            )
          ).slice(-80));
        } else if (message.type === "chat" && message.username && message.text) {
          setChatMessages(messages => [...messages, { username: message.username!, text: message.text!, sentAt: message.sentAt || Date.now() }].slice(-80));
        } else if (message.type === "rtc-signal" && message.signal) {
          void handleRtcSignal(message.signal);
        } else if (message.type === "player-count") {
          setOnlinePlayers(message.count ?? 0);
        } else if (message.type === "error") {
          setEngineError(message.message || "حدث خطأ في المباراة");
        } else if (message.type === "player-disconnected") {
          setOnlineStatus("انقطع اتصال اللاعب الآخر");
        }
      } catch {
        setEngineError("وصلت رسالة غير مفهومة من خادم المباراة");
      }
    };
    socket.onerror = () => {
      if (socketRef.current === socket) setOnlineStatus("تعذر الاتصال؛ جارٍ تجهيز إعادة المحاولة…");
    };
    socket.onclose = () => {
      if (socketRef.current !== socket) return;
      socketRef.current = null;
      const resumeVoiceAfterDisconnect = voiceRequestedRef.current;
      stopVoice();
      if (resumeVoiceAfterDisconnect) {
        // Keep the user's opt-in across the automatic socket reconnect.
        voiceRequestedRef.current = true;
        setVoiceStatus("انقطع الاتصال؛ سيتم استئناف الصوت بعد عودة الغرفة…");
      }
      setOnlinePlayers(0);
      setOnlineColor(null);
      const target = reconnectTargetRef.current;
      if (!target || target.room !== room || target.token !== token || !navigator.onLine) {
        setOnlineStatus("انقطع الاتصال بالغرفة.");
        return;
      }
      const attempt = reconnectAttemptsRef.current;
      if (attempt >= 8) {
        setOnlineStatus("تعذرت إعادة الاتصال تلقائياً. أعد المحاولة باستخدام رمز الغرفة.");
        return;
      }
      const delay = Math.min(1000 * (2 ** attempt), 15000);
      reconnectAttemptsRef.current += 1;
      setOnlineStatus(`انقطع الاتصال؛ إعادة المحاولة خلال ${Math.ceil(delay / 1000)} ث…`);
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        const current = reconnectTargetRef.current;
        if (current && current.room === room && current.token === token && navigator.onLine) {
          connectOnline(current.room, current.token, true);
        }
      }, delay);
    };
  }

  async function loadPlayerData(token: string) {
    if (!apiBase) return;
    setProfileLoading(true);
    try {
      const response = await fetch(apiBase + "/api/profile", {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store"
      });
      if (!response.ok) throw new Error("تعذر تحميل ملف اللاعب");
      const data = await response.json() as { profile: PlayerProfile | null; games?: PlayerGame[] };
      setPlayerProfile(data.profile);
      setPlayerGames(data.games || []);
    } catch {
      setNotice("تعذر تحديث سجل اللاعب حالياً؛ حاول مجدداً بعد قليل.");
    } finally {
      setProfileLoading(false);
    }
  }

  async function toggleGameReplay(gameId: string) {
    if (expandedReplayId === gameId) {
      setExpandedReplayId("");
      setReplayMoves([]);
      setReplayPly(0);
      setReplayError("");
      return;
    }
    if (!apiBase || !sessionToken) return;
    setExpandedReplayId(gameId);
    setReplayMoves([]);
    setReplayPly(0);
    setReplayError("");
    setReplayLoading(true);
    try {
      const response = await fetch(apiBase + "/api/games/" + encodeURIComponent(gameId), {
        headers: { Authorization: "Bearer " + sessionToken },
        cache: "no-store"
      });
      const data = await response.json() as { game?: { moves_json?: string[] }; error?: string };
      if (!response.ok || !data.game) throw new Error(data.error || "تعذر تحميل نقلات المباراة");
      setReplayMoves(Array.isArray(data.game.moves_json) ? data.game.moves_json : []);
    } catch (error) {
      setReplayError(error instanceof Error ? error.message : "تعذر تحميل النقلات");
    } finally {
      setReplayLoading(false);
    }
  }

  async function finishPiSignIn(accessToken: string) {
    if (!apiBase) throw new Error("عنوان خادم Pi Chess غير مضبوط بعد.");
    const response = await fetch(apiBase + "/api/auth/pi-signin", {
      method: "POST",
      headers: { "content-type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ accessToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    });
    const data = await response.json() as { user?: { uid: string; username: string }; sessionToken?: string; error?: string };
    if (!response.ok || !data.user || !data.sessionToken) throw new Error(data.error || "تعذر التحقق من حساب Pi.");
    setPiUser(data.user);
    setSessionToken(data.sessionToken);
    try { sessionStorage.setItem(PI_SESSION_KEY, data.sessionToken); } catch { /* session storage may be unavailable */ }
    await loadPlayerData(data.sessionToken);
    setNotice("تم التحقق من حساب Pi Sign-In بنجاح");
    let savedRoom = "";
    try { savedRoom = localStorage.getItem(SAVED_ROOM_KEY) || ""; } catch { /* storage may be unavailable */ }
    if (/^[A-Z0-9]{12}$/.test(savedRoom)) {
      setRoomCode(savedRoom);
      setMode("online");
      connectOnline(savedRoom, data.sessionToken);
      setNotice("تم تسجيل الدخول؛ جارٍ استعادة اتصال الغرفة المحفوظة…");
    }
  }

  useEffect(() => {
    if (window.location.pathname !== "/signin/callback" || piCallbackStartedRef.current) return;
    piCallbackStartedRef.current = true;
    setAuthBusy(true);
    setEngineError("");
    try {
      const accessToken = consumePiSignInCallback();
      if (!accessToken) throw new Error("لم يتم العثور على نتيجة Pi Sign-In.");
      void finishPiSignIn(accessToken).catch((error) => {
        setEngineError(error instanceof Error ? error.message : "فشل التحقق من حساب Pi.");
      }).finally(() => setAuthBusy(false));
    } catch (error) {
      setEngineError(error instanceof Error ? error.message : "فشل تسجيل الدخول عبر Pi.");
      setAuthBusy(false);
    }
  }, []);

  async function loginPi() {
    if (authBusy) return;
    setAuthBusy(true);
    setEngineError("");
    try {
      await beginPiSignIn();
    } catch (error) {
      setEngineError(error instanceof Error ? error.message : "تعذر بدء Pi Sign-In.");
      setAuthBusy(false);
    }
  }

  async function createOnlineRoom() {
    if (roomCreating) return;
    setEngineError("");
    if (!sessionToken) {
      setEngineError("سجّل الدخول بحساب Pi أولاً لإنشاء غرفة.");
      return;
    }
    if (!apiBase) {
      setEngineError("خادم اللعب غير مضبوط بعد. تحقق من إعدادات API على Railway.");
      return;
    }
    setRoomCreating(true);
    try {
      const response = await fetch(apiBase + "/api/rooms", { method: "POST", headers: { Authorization: "Bearer " + sessionToken } });
      const data = await response.json() as { roomId?: string; error?: string };
      if (!response.ok || !data.roomId) throw new Error(data.error || "تعذر إنشاء الغرفة");
      setRoomCode(data.roomId);
      try { localStorage.setItem(SAVED_ROOM_KEY, data.roomId); } catch { /* storage may be unavailable */ }
      connectOnline(data.roomId, sessionToken);
    } catch (error) {
      setEngineError(error instanceof Error ? error.message : "تعذر إنشاء الغرفة");
    } finally {
      setRoomCreating(false);
    }
  }

  function joinOnlineRoom() {
    const room = roomCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{12}$/.test(room)) {
      setEngineError("أدخل رمز غرفة صحيحاً مكوّناً من 12 حرفاً أو رقماً.");
      return;
    }
    setEngineError("");
    if (!sessionToken) {
      setEngineError("سجّل الدخول بحساب Pi أولاً للانضمام إلى غرفة.");
      return;
    }
    try { localStorage.setItem(SAVED_ROOM_KEY, room); } catch { /* storage may be unavailable */ }
    connectOnline(room, sessionToken);
  }

  useEffect(() => {
    try {
      const savedRoom = localStorage.getItem(SAVED_ROOM_KEY);
      if (savedRoom && /^[A-Z0-9]{12}$/.test(savedRoom)) setRoomCode(savedRoom);
      const saved = localStorage.getItem("pi-chess-local-game-v1");
      if (saved) {
        const parsed = JSON.parse(saved) as { fen?: string; pgn?: string; mode?: Mode; difficulty?: string; savedAt?: number };
        if (parsed.pgn) {
          const restored = new Chess();
          restored.loadPgn(parsed.pgn);
          setGame(restored);
        } else if (parsed.fen) {
          setGame(new Chess(parsed.fen));
        }
        if (parsed.mode === "computer" || parsed.mode === "local") setMode(parsed.mode);
        if (parsed.difficulty && Object.prototype.hasOwnProperty.call(trainingDepth, parsed.difficulty)) setDifficulty(parsed.difficulty as Difficulty);
        else if (parsed.difficulty === "easy") setDifficulty("beginner");
        else if (parsed.difficulty === "medium") setDifficulty("intermediate");
        else if (parsed.difficulty === "hard") setDifficulty("advanced");
        setSavedGameReady(true);
      }
    } catch { localStorage.removeItem("pi-chess-local-game-v1"); }
  }, []);

  // Restore only our own short-lived, server-signed session. Never persist the Pi access token.
  useEffect(() => {
    let active = true;
    async function restorePiSession() {
      if (!apiBase) return;
      let savedToken = "";
      try { savedToken = sessionStorage.getItem(PI_SESSION_KEY) || ""; } catch { return; }
      if (!savedToken) return;
      try {
        const response = await fetch(apiBase + "/api/me", {
          method: "GET",
          headers: { Authorization: "Bearer " + savedToken },
          cache: "no-store",
          signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) {
          try { sessionStorage.removeItem(PI_SESSION_KEY); } catch { /* storage may be unavailable */ }
          return;
        }
        const verified = await response.json() as { uid?: string; username?: string };
        if (!active || typeof verified.uid !== "string" || typeof verified.username !== "string") return;
        setPiUser({ uid: verified.uid, username: verified.username });
        setSessionToken(savedToken);
        await loadPlayerData(savedToken);
        if (active) setNotice("تم استعادة جلسة Pi الموثّقة بأمان.");
      } catch {
        if (active) setNotice("تعذر استعادة جلسة Pi الآن؛ تحقق من الاتصال ثم أعد المحاولة.");
      }
    }
    void restorePiSession();
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (mode !== "computer") {
      workerRef.current?.terminate();
      workerRef.current = null;
      setEngineReady(false);
      setOfflineEngine(false);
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
        if (line === "uciok") {
          worker.postMessage("setoption name Skill Level value " + trainingSkill[difficulty]);
          worker.postMessage("isready");
        }
        if (line === "readyok" && active) setEngineReady(true);
        if (pendingHintRef.current && line.startsWith("info ")) {
          pendingHintInfoRef.current.push(line);
          if (pendingHintInfoRef.current.length > 40) pendingHintInfoRef.current.shift();
        }
        if (line.startsWith("bestmove ")) {
          busyRef.current = false;
          if (active) setEngineThinking(false);
          const uci = line.split(/\s+/)[1];
          if (pendingHintRef.current) {
            pendingHintRef.current = false;
            // Hints temporarily use full engine strength; restore the selected training level
            // before the next computer turn so a hint does not silently change match difficulty.
            worker.postMessage("setoption name Skill Level value " + trainingSkill[difficulty]);
            const hint = parseEngineHint(pendingHintInfoRef.current, line);
            pendingHintInfoRef.current = [];
            if (active && hint) {
              setHintMove({ from: hint.bestMove.slice(0, 2) as Square, to: hint.bestMove.slice(2, 4) as Square });
              setNotice(describeEngineHint(hint, gameRef.current.fen()) + " — المربّع الذهبي هو مصدر النقلة، والأخضر وجهتها.");
            }
            else if (active) setNotice("لم يعثر المحرك على نقلة مقترحة في هذا الوضع.");
            return;
          }
          const current = gameRef.current;
          if (active && uci && uci !== "(none)" && current.turn() === "b" && !current.isGameOver()) {
            const next = cloneGame(current);
            try {
              const playedMove = next.move({
                from: uci.slice(0, 2) as Square,
                to: uci.slice(2, 4) as Square,
                promotion: (uci[4] || "q") as "q" | "r" | "b" | "n"
              });
              playChessMoveSound(playedMove, soundEnabledRef.current);
              setGame(next);
              setNotice("نقلة الكمبيوتر: " + uci);
            } catch {
              setEngineError("تعذر تطبيق نقلة الكمبيوتر. أعد تشغيل المباراة.");
            }
          }
        }
      };
      worker.onerror = () => {
        pendingHintRef.current = false;
        pendingHintInfoRef.current = [];
        busyRef.current = false;
        if (active) {
          setEngineThinking(false);
          setOfflineEngine(true);
          setEngineReady(true);
          setEngineError("تعمل نسخة الكمبيوتر المحلية الاحتياطية دون اتصال.");
        }
      };
      worker.postMessage("uci");
    } catch {
      setOfflineEngine(true);
      setEngineReady(true);
      setEngineError("تعذر تشغيل Stockfish؛ تم تفعيل الخصم الاحتياطي المحدود القوة.");
    }
    return () => {
      active = false;
      workerRef.current?.terminate();
      workerRef.current = null;
      busyRef.current = false;
    };
  }, [mode]);

  useEffect(() => {
    if (mode !== "computer" || !offlineEngine || game.turn() !== "b" || game.isGameOver() || resigned || engineThinking) return;
    const timer = window.setTimeout(() => {
      const uci = chooseFallbackMove(game.fen());
      if (!uci) {
        setEngineError("تعذر إيجاد نقلة قانونية في وضع الكمبيوتر الاحتياطي.");
        return;
      }
      const next = cloneGame(game);
      try {
        const playedMove = next.move({
          from: uci.slice(0, 2) as Square,
          to: uci.slice(2, 4) as Square,
          ...(uci[4] ? { promotion: uci[4] as "q" | "r" | "b" | "n" } : {})
        });
        playChessMoveSound(playedMove, soundEnabledRef.current);
        setGame(next);
        setNotice("نقلة الكمبيوتر الاحتياطي (تحليل مادي وردّ الخصم): " + playedMove.san);
      } catch {
        setEngineError("تعذر تطبيق نقلة الكمبيوتر الاحتياطي؛ أعد تشغيل المباراة.");
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [game, mode, offlineEngine, resigned, engineThinking]);

  useEffect(() => {
    if (mode === "online") return;
    try { localStorage.setItem("pi-chess-local-game-v1", JSON.stringify({ fen: game.fen(), pgn: game.pgn(), mode, difficulty, savedAt: Date.now() })); }
    catch { setNotice("تعذر حفظ المباراة محلياً؛ مساحة التخزين ممتلئة."); }
  }, [game, mode, difficulty]);

  useEffect(() => {
    if (mode !== "computer" || !engineReady || offlineEngine || !workerRef.current || busyRef.current) return;
    if (game.turn() !== "b" || game.isGameOver() || resigned) return;
    const fen = game.fen();
    if (requestedFenRef.current === fen) return;
    requestedFenRef.current = fen;
    busyRef.current = true;
    setEngineThinking(true);
    workerRef.current.postMessage("setoption name Skill Level value " + trainingSkill[difficulty]);
    workerRef.current.postMessage("position fen " + fen);
    workerRef.current.postMessage("go depth " + trainingDepth[difficulty]);
  }, [game, mode, engineReady, difficulty, resigned]);

  useEffect(() => {
    const updateNetwork = () => {
      setNetworkOnline(navigator.onLine);
      if (!navigator.onLine) {
        clearReconnectTimer();
        if (reconnectTargetRef.current) setOnlineStatus("لا يوجد اتصال بالإنترنت؛ ستتم إعادة المحاولة عند عودته.");
        return;
      }
      const target = reconnectTargetRef.current;
      if (target && (!socketRef.current || socketRef.current.readyState === WebSocket.CLOSED)) {
        clearReconnectTimer();
        reconnectTimerRef.current = window.setTimeout(() => {
          reconnectTimerRef.current = null;
          const current = reconnectTargetRef.current;
          if (current && navigator.onLine) connectOnline(current.room, current.token, true);
        }, 300);
      }
    };
    window.addEventListener("online", updateNetwork);
    window.addEventListener("offline", updateNetwork);
    return () => {
      window.removeEventListener("online", updateNetwork);
      window.removeEventListener("offline", updateNetwork);
      clearReconnectTimer();
    };
  }, []);
  useEffect(() => { void loadGlobalData(); }, []);
  useEffect(() => () => {
    reconnectTargetRef.current = null;
    clearReconnectTimer();
    stopVoice();
    const socket = socketRef.current;
    socketRef.current = null;
    socket?.close(1000, "App unmounted");
  }, []);

  function resetGame() {
    setHintMove(null);
    setPromotionPending(null);
    if (mode === "online" && socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "rematch" }));
      return;
    }
    setGame(new Chess());
    setSelected(null);
    setHintMove(null);
    setResigned(false);
    setNotice("تم بدء مباراة جديدة");
    setEngineError("");
    requestedFenRef.current = "";
    busyRef.current = false;
    setEngineThinking(false);
  }

  function openWorldTournaments() {
    navigateToPage("tournaments");
  }

  function switchMode(nextMode: Mode) {
    disconnectOnline();
    if (nextMode !== "online") {
      try { localStorage.removeItem(SAVED_ROOM_KEY); } catch { /* storage may be unavailable */ }
      setRoomCode("");
    }
    setMode(nextMode);
    setGame(new Chess());
    setSelected(null);
    setHintMove(null);
    setPromotionPending(null);
    setResigned(false);
    setOnlineResult("");
    setNotice(nextMode === "computer" ? "مباراة جديدة ضد الكمبيوتر" : nextMode === "local" ? "مباراة محلية جديدة" : "اختر غرفة أو ابدأ المطابقة العالمية");
    setEngineError("");
    requestedFenRef.current = "";
    busyRef.current = false;
    setEngineThinking(false);
  }

  useEffect(() => {
    if (activePage === "multiplayer" && mode !== "online") switchMode("online");
    if (activePage === "ai-chess" && mode !== "computer") switchMode("computer");
  }, [activePage]);

  function canPlayerMove(allowPromotionChoice = false): boolean {
    if (game.isGameOver() || resigned || onlineResult || engineThinking || (promotionPending && !allowPromotionChoice)) return false;
    if (mode === "computer" && game.turn() !== "w") return false;
    if (mode === "online" && (onlinePlayers < 2 || !onlineColor || game.turn() !== onlineColor || socketRef.current?.readyState !== WebSocket.OPEN)) return false;
    return true;
  }

  function completeMove(to: Square, promotion: "q" | "r" | "b" | "n" = "q", fromOverride?: Square) {
    const from = fromOverride || selected;
    if (!from || !canPlayerMove(true)) return;
    const legalMoves = game.moves({ square: from, verbose: true });
    if (!legalMoves.some(move => move.to === to && (!move.promotion || move.promotion === promotion))) {
      setEngineError("هذه النقلة غير قانونية. اختر مربعاً محدداً بعلامة خضراء.");
      return;
    }
    const next = new Chess(game.fen());
    try {
      const move = next.move({ from, to, promotion });
      setHintMove(null);
      setPromotionPending(null);
      if (mode !== "online") playChessMoveSound(move, soundEnabledRef.current);
      if (mode === "online") {
        if (socketRef.current?.readyState !== WebSocket.OPEN) {
          setEngineError("انقطع اتصال المباراة؛ لم تُرسل النقلة.");
          return;
        }
        socketRef.current.send(JSON.stringify({ type: "move", from, to, promotion, ply: onlinePlyRef.current }));
      } else {
        setGame(next);
      }
      setSelected(null);
      setNotice(move.san);
      setEngineError("");
    } catch {
      setEngineError("تعذر تنفيذ النقلة. اختر نقلة قانونية وحاول مجدداً.");
      setPromotionPending(null);
    }
  }

  function playSquare(square: Square) {
    if (hintMove) setHintMove(null);
    if (!canPlayerMove()) return;
    unlockChessAudio();

    // Tapping the selected square again deselects it.
    if (selected === square) {
      setSelected(null);
      return;
    }

    if (selected) {
      const candidates = game.moves({ square: selected, verbose: true }).filter(move => move.to === square);
      if (candidates.length) {
        if (candidates.some(move => move.promotion)) {
          setPromotionPending(square);
          return;
        }
        completeMove(square, "q");
        return;
      }
    }

    const piece = game.get(square);
    if (piece && piece.color === game.turn()) {
      setSelected(square);
      setEngineError("");
    } else if (!selected) {
      setSelected(null);
    }
  }

  function handleSquareDrop(from: Square, to: Square) {
    if (!canPlayerMove() || from === to) return;
    const movingPiece = game.get(from);
    if (!movingPiece || movingPiece.color !== game.turn()) return;
    const candidates = game.moves({ square: from, verbose: true }).filter(move => move.to === to);
    if (!candidates.length) {
      setEngineError("هذه النقلة غير قانونية.");
      return;
    }
    setSelected(from);
    if (candidates.some(move => move.promotion)) {
      setPromotionPending(to);
      return;
    }
    completeMove(to, "q", from);
  }

  async function copyPgn() {
    try {
      await navigator.clipboard.writeText(game.pgn());
      setNotice("تم نسخ سجل المباراة بصيغة PGN");
    } catch {
      setEngineError("تعذر النسخ؛ تحقق من إذن الحافظة في المتصفح.");
    }
  }

  function requestTrainingHint() {
    if (mode !== "computer" || !engineReady || offlineEngine || !workerRef.current || busyRef.current || game.turn() !== "w" || game.isGameOver()) {
      setEngineError("التلميح يحتاج محرك Stockfish جاهزاً، وفي دورك ضد الكمبيوتر.");
      return;
    }
    pendingHintRef.current = true;
    pendingHintInfoRef.current = [];
    setHintMove(null);
    busyRef.current = true;
    setEngineThinking(true);
    workerRef.current.postMessage("setoption name Skill Level value 20");
    workerRef.current.postMessage("position fen " + game.fen());
    workerRef.current.postMessage("go depth 13");
    setNotice("المساعد التدريبي يحلل أفضل نقلة…");
  }

  function undoMove() {
    if (mode === "online" || game.history().length === 0 || engineThinking) return;
    const next = new Chess(game.fen());
    next.undo();
    if (mode === "computer" && next.turn() === "b" && next.history().length > 0) next.undo();
    setGame(next);
    setSelected(null);
    setHintMove(null);
    setPromotionPending(null);
    setResigned(false);
    requestedFenRef.current = "";
    busyRef.current = false;
    setNotice("تم التراجع عن النقلة");
  }

  function resign() {
    if (game.isGameOver() || resigned) return;
    if (mode === "online") socketRef.current?.send(JSON.stringify({ type: "resign" }));
    else setResigned(true);
    setSelected(null);
    setNotice("تم إرسال الاستسلام");
  }

  return (
    <main className="app-shell" id="home" data-page={activePage} data-ai-started={aiGameStarted ? "true" : "false"}>
      <header className="topbar premium-topbar">
        <a className="brand grandmaster-brand" href="/" onClick={event => { event.preventDefault(); navigateToPage("home"); }} aria-label="GRANDMASTER — PiChess World">
          <span className="brand-mark"><Crown size={27} strokeWidth={2.2} aria-hidden="true" /></span>
          <span className="brand-wordmark"><b>GRANDMASTER</b><small>CHESS AI · PI NETWORK</small></span>
        </a>
        <div className="topbar-actions premium-topbar-actions">
          <button type="button" className="notification-link premium-notification" onClick={() => setNotificationsOpen(open => !open)} aria-label={language === "ar" ? `الإشعارات: ${unreadChallengeCount} تحديات واردة` : `Notifications: ${unreadChallengeCount} incoming challenges`} aria-expanded={notificationsOpen} aria-controls="header-notifications" title={language === "ar" ? "الإشعارات" : "Notifications"}>
            <Bell size={20} strokeWidth={2.2} />
            {unreadChallengeCount > 0 && <span className="notification-dot" aria-label={String(unreadChallengeCount)}>{unreadChallengeCount > 9 ? "9+" : unreadChallengeCount}</span>}
          </button>
          <div className="language-switch premium-language-switch" role="group" aria-label="Language">
            <button type="button" className={language === "ar" ? "language-choice active" : "language-choice"} aria-pressed={language === "ar"} onClick={() => setLanguage("ar")}>AR</button>
            <button type="button" className={language === "en" ? "language-choice active" : "language-choice"} aria-pressed={language === "en"} onClick={() => setLanguage("en")}>EN</button>
          </div>
          {!appInstalled && <button className="install-app-button premium-install-button" type="button" onClick={() => void installApp()} aria-label={language === "ar" ? "تثبيت PiChess" : "Install PiChess"}><Download size={15} /><span>{language === "ar" ? "تثبيت" : "Install"}</span></button>}
          {piUser
            ? <button type="button" className="topbar-account premium-pi-button" onClick={() => navigateToPage("profile")}><span className="premium-pi-symbol">π</span><span>@{piUser.username}</span></button>
            : <button type="button" className="topbar-login premium-pi-button" onClick={() => void loginPi()} disabled={authBusy}><span className="premium-pi-symbol">π</span><span>{authBusy ? (language === "ar" ? "جارٍ الدخول…" : "Signing in…") : "Pi Sign In"}</span></button>}
          {notificationsOpen && <div className="notification-popover" id="header-notifications" role="status">
            <strong>{language === "ar" ? "الإشعارات" : "Notifications"}</strong>
            {unreadChallengeCount > 0
              ? <><p>{language === "ar" ? `لديك ${unreadChallengeCount} تحديات واردة بانتظار ردك.` : `You have ${unreadChallengeCount} incoming challenges waiting for your response.`}</p><button type="button" className="notification-open-challenges" onClick={() => { setNotificationsOpen(false); navigateToPage("multiplayer"); }}>{language === "ar" ? "عرض التحديات" : "View challenges"}</button></>
              : <p>{language === "ar" ? "لا توجد إشعارات جديدة حالياً." : "No new notifications right now."}</p>}
          </div>}
        </div>
      </header>
      <nav className="main-nav" aria-label="التنقل الرئيسي">
        <button type="button" className={activePage === "home" ? "active" : ""} aria-current={activePage === "home" ? "page" : undefined} onClick={() => navigateToPage("home")}>⌂ الرئيسية</button>
        <button type="button" className={activePage === "multiplayer" || activePage === "create-room" ? "active" : ""} aria-current={activePage === "multiplayer" || activePage === "create-room" ? "page" : undefined} onClick={() => navigateToPage("multiplayer")}>♟ اللعب الجماعي</button>
        <button type="button" className={activePage === "ai-chess" ? "active" : ""} aria-current={activePage === "ai-chess" ? "page" : undefined} onClick={() => navigateToPage("ai-chess")}>♞ الذكاء الاصطناعي</button>
        <button type="button" className={activePage === "tournaments" ? "active" : ""} aria-current={activePage === "tournaments" ? "page" : undefined} onClick={() => navigateToPage("tournaments")}>🏆 البطولات</button>
        <button type="button" className={activePage === "leaderboards" ? "active" : ""} aria-current={activePage === "leaderboards" ? "page" : undefined} onClick={() => navigateToPage("leaderboards")}>♛ التصنيف</button>
      </nav>
      {activePage !== "home" && <section className="route-heading" aria-labelledby="route-page-title">
        <div className="route-heading-icon" aria-hidden="true">{PAGE_META[activePage].icon}</div>
        <div className="route-heading-copy">
          <span className="eyebrow">{PAGE_META[activePage].eyebrow}</span>
          <h1 id="route-page-title">{PAGE_META[activePage].title}</h1>
          <p>{PAGE_META[activePage].description}</p>
        </div>
        <div className="route-heading-actions">
          {activePage === "multiplayer"
            ? <><button type="button" className="route-primary-action" onClick={() => piUser ? void startQuickMatch() : void loginPi()} disabled={authBusy || matchmakingState === "waiting"}>{authBusy ? "جارٍ تسجيل الدخول…" : matchmakingState === "waiting" ? "جارٍ البحث عن خصم…" : piUser ? "العب الآن" : "تسجيل الدخول للمطابقة"}</button>{matchmakingState === "waiting" && <button type="button" className="route-secondary-action" onClick={() => void cancelQuickMatch()}>إلغاء البحث</button>}<button type="button" className="route-secondary-action" onClick={() => navigateToPage("create-room")}>إنشاء غرفة</button></>
             : activePage === "create-room"
               ? <button type="button" className="route-primary-action" onClick={() => piUser ? void createOnlineRoom() : void loginPi()} disabled={authBusy || roomCreating}>{roomCreating ? "جارٍ إنشاء الغرفة…" : "إنشاء الغرفة الآن"}</button>
             : activePage === "ai-chess"
              ? <button type="button" className="route-primary-action" onClick={resetGame}>مباراة جديدة</button>
              : <button type="button" className="route-home-action" onClick={() => navigateToPage("home")}>الرئيسية</button>}
        </div>
      </section>}
      {activePage === "home" && <>
        <section className="premium-hero" aria-labelledby="premium-hero-title">
          <div className="premium-hero-copy">
            <span className="premium-eyebrow"><span className="premium-live-dot" /> PI NETWORK · GLOBAL CHESS EXPERIENCE</span>
            <p className="premium-welcome">{language === "en" ? "WELCOME TO PiCHESS" : "مرحباً بك في PiCHESS"}</p>
            <h1 id="premium-hero-title">{language === "en" ? <>OWN THE BOARD. <em>CLAIM THE CROWN.</em></> : <>اصنع <em>مجدك</em> على رقعة الشطرنج</>}</h1>
            <p className="premium-hero-description">{language === "en" ? "Play brilliant chess, challenge real opponents, and rise through the global arena." : "العب باحتراف، تحدَّ خصوماً حقيقيين، وارتقِ في ساحة الشطرنج العالمية."}</p>
            <div className="premium-hero-actions">
              <button type="button" className="premium-start-button" onClick={() => navigateToPage("multiplayer")}>
                {language === "en" ? "START PLAYING" : "ابدأ اللعب"} <span aria-hidden="true">↗</span>
              </button>
              <span className={networkOnline ? "premium-network-state online" : "premium-network-state offline"}>
                <span />{networkOnline ? (language === "en" ? "ONLINE" : "متصل بالإنترنت") : (language === "en" ? "OFFLINE · LOCAL PLAY AVAILABLE" : "دون اتصال · اللعب المحلي متاح")}
              </span>
            </div>
          </div>
          <div className="premium-hero-stage" aria-hidden="true">
            <div className="premium-stage-halo" />
            <div className="premium-stage-ring ring-a" />
            <div className="premium-stage-ring ring-b" />
            <div className="premium-stage-grid" />
            <div className="premium-hero-board-frame">
              <div className="premium-hero-board">
                {Array.from({ length: 64 }, (_, index) => {
                  const row = Math.floor(index / 8);
                  const col = index % 8;
                  const square = files[col] + String(8 - row);
                  const piece = heroBoardPieces[square];
                  return <div key={square} className={"premium-hero-square " + ((row + col) % 2 === 0 ? "square-light" : "square-dark")}>
                    {piece && <ChessPieceArt type={piece.type} color={piece.color} className="hero-board-piece" />}
                  </div>;
                })}
              </div>
            </div>
            <div className="premium-board-seal"><span>♛</span><b>ROYAL EDITION</b><i /> CLASSIC PIECES</div>
            <span className="premium-stage-caption">{language === "en" ? "THINK · PLAY · MASTER" : "فكّر · العب · أتقن"}</span>
          </div>
          <div className="premium-hero-index"><span>01</span><i /> THE ROYAL CHESS ARENA</div>
        </section>

        <section className="premium-modes" aria-labelledby="premium-modes-title">
          <div className="premium-section-heading">
            <div>
              <span className="premium-eyebrow">{language === "en" ? "CHOOSE YOUR BATTLE" : "اختر ساحة التحدي"}</span>
              <h2 id="premium-modes-title">{language === "en" ? "CHOOSE YOUR GAME MODE" : "اختر طريقة اللعب"}</h2>
              <p>{language === "en" ? "Three paths. One ambition: become a chess legend." : "ثلاث تجارب مختلفة، وهدف واحد: أن تصبح أسطورة الشطرنج."}</p>
            </div>
            <span className="premium-section-mark">Pi<span>♛</span></span>
          </div>

          <div className="premium-mode-grid">
            <PremiumHomeShowcase />
            <button type="button" className="premium-mode-card premium-mode-ai" onClick={() => navigateToPage("ai-chess")} aria-label={language === "en" ? "Open AI Chess" : "افتح الشطرنج ضد الذكاء الاصطناعي"}>
              <span className="premium-card-number">01 / INTELLIGENCE</span>
              <span className="premium-mode-art premium-ai-art premium-illustration-art" data-premium-art="ai" aria-hidden="true">
                <span className="premium-robot-aura" />
                <svg className="premium-robot-portrait" viewBox="0 0 220 190" role="img" aria-label="Chess AI robot">
                  <defs><linearGradient id="robotGold" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff0b5"/><stop offset=".48" stopColor="#d9a844"/><stop offset="1" stopColor="#80501b"/></linearGradient><linearGradient id="robotMetal" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#52647c"/><stop offset="1" stopColor="#101a2b"/></linearGradient></defs>
                  <path d="M110 12v19m-9-19h18" stroke="url(#robotGold)" strokeWidth="5" strokeLinecap="round"/><circle cx="110" cy="10" r="7" fill="#f4d58c"/>
                  <rect x="42" y="35" width="136" height="112" rx="34" fill="url(#robotMetal)" stroke="url(#robotGold)" strokeWidth="5"/>
                  <path d="M55 77q55-38 110 0v26q-55 36-110 0Z" fill="#07111f" stroke="#b88738" strokeWidth="2"/>
                  <ellipse cx="82" cy="89" rx="12" ry="16" fill="#f7d985"/><ellipse cx="138" cy="89" rx="12" ry="16" fill="#f7d985"/>
                  <path d="M86 122q24 17 48 0" fill="none" stroke="#e8bd65" strokeWidth="5" strokeLinecap="round"/>
                  <path d="M42 82H22m176 0h-20M72 147l-9 22m85-22 9 22" stroke="#c99b4d" strokeWidth="8" strokeLinecap="round"/>
                  <path d="M80 153h60l13 20H67Z" fill="url(#robotGold)" stroke="#ffe7a1" strokeWidth="2"/>
                </svg>
                <ChessPieceArt type="n" color="w" className="premium-robot-knight" />
                <span className="premium-robot-label">AI</span>
              </span>
              <span className="premium-mode-content">
                <span className="premium-mode-eyebrow">{language === "en" ? "PLAY AGAINST AI" : "العب ضد الذكاء الاصطناعي"}</span>
                <b>AI CHESS</b>
                <small>{language === "en" ? "Challenge the intelligence. Improve your strategy." : "تحدَّ الذكاء الاصطناعي وطوّر استراتيجيتك."}</small>
                <span className="premium-mode-cta">{language === "en" ? "PLAY NOW" : "العب الآن"} <i>↗</i></span>
              </span>
            </button>

            <button type="button" className="premium-mode-card premium-mode-tournament" onClick={openWorldTournaments} aria-label={language === "en" ? "Explore tournaments" : "استكشف البطولات"}>
              <span className="premium-card-number">02 / GLORY</span>
              <span className="premium-mode-art premium-trophy-art" data-premium-art="trophy" aria-hidden="true">
                <span className="premium-trophy-aura" />
                <Trophy className="premium-trophy-icon" strokeWidth={1.05} />
                <span className="premium-trophy-star star-one">✦</span>
                <span className="premium-trophy-star star-two">✧</span>
                <span className="premium-trophy-crown" aria-hidden="true">♛</span>
                <span className="premium-trophy-base" />
                <span className="premium-trophy-pawn">♟</span>
              </span>
              <span className="premium-mode-content">
                <span className="premium-mode-eyebrow">{language === "en" ? "JOIN THE TOURNAMENT" : "انضم إلى البطولة"}</span>
                <b>TOURNAMENTS</b>
                <small>{language === "en" ? "Compete with champions. Fight for glory." : "نافس الأبطال، وقاتل من أجل المجد."}</small>
                <span className="premium-mode-cta">{language === "en" ? "EXPLORE TOURNAMENTS" : "استكشف البطولات"} <i>↗</i></span>
              </span>
            </button>

            <button type="button" className="premium-mode-card premium-mode-multiplayer" onClick={() => navigateToPage("multiplayer")} aria-label={language === "en" ? "Open multiplayer" : "افتح اللعب الجماعي"}>
              <span className="premium-card-number">03 / WORLDWIDE</span>
              <span className="premium-mode-art premium-multiplayer-art premium-illustration-art" data-premium-art="duel" aria-hidden="true">
                <span className="premium-player-aura" />
                <svg className="premium-player-portrait player-one" viewBox="0 0 150 170" role="img" aria-label="First chess player">
                  <defs><linearGradient id="playerGoldOne" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff0b4"/><stop offset="1" stopColor="#b47a27"/></linearGradient></defs>
                  <circle cx="75" cy="48" r="31" fill="url(#playerGoldOne)" stroke="#ffe6a0" strokeWidth="3"/><path d="M20 158q4-58 55-58t55 58Z" fill="#c18b36" stroke="#ffe4a0" strokeWidth="3"/><path d="M48 47q27-23 54 0" fill="none" stroke="#6d471d" strokeWidth="4" strokeLinecap="round"/>
                </svg>
                <svg className="premium-player-portrait player-two" viewBox="0 0 150 170" role="img" aria-label="Second chess player">
                  <defs><linearGradient id="playerSilverTwo" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#dce5f0"/><stop offset="1" stopColor="#52647b"/></linearGradient></defs>
                  <circle cx="75" cy="48" r="31" fill="url(#playerSilverTwo)" stroke="#e3edf8" strokeWidth="3"/><path d="M20 158q4-58 55-58t55 58Z" fill="#42536a" stroke="#cbd8e8" strokeWidth="3"/><path d="M48 47q27-23 54 0" fill="none" stroke="#172437" strokeWidth="4" strokeLinecap="round"/>
                </svg>
                <span className="premium-versus">VS</span>
                <span className="premium-player-board">♟　♞　♟</span>
              </span>
              <span className="premium-mode-content">
                <span className="premium-mode-eyebrow">{language === "en" ? "PLAY WITH PLAYERS" : "العب مع لاعبين حقيقيين"}</span>
                <b>MULTIPLAYER</b>
                <small>{language === "en" ? "Challenge real players around the world." : "تحدَّ لاعبين حقيقيين من جميع أنحاء العالم."}</small>
                <span className="premium-mode-cta">{language === "en" ? "PLAY WITH OTHERS" : "العب مع الآخرين"} <i>↗</i></span>
              </span>
            </button>
          </div>
        </section>

        {tournaments.length > 0 && <section className="premium-live-event" aria-label={language === "en" ? "Available tournament" : "بطولة متاحة"}>
          <div className="premium-event-emblem"><Trophy size={28} /></div>
          <div className="premium-event-copy">
            <span className="premium-eyebrow">{language === "en" ? "LIVE FROM THE ARENA" : "مباشر من الساحة"}</span>
            <h3>{tournaments[0].name}</h3>
            <p>{language === "en" ? `Organizer @${tournaments[0].organizer} · ${tournaments[0].entrants}/${tournaments[0].max_players} players` : `المنظم @${tournaments[0].organizer} · ${tournaments[0].entrants}/${tournaments[0].max_players} لاعب`}</p>
          </div>
          <button type="button" onClick={() => openWorldTournaments()}>{language === "en" ? "VIEW EVENT" : "عرض البطولة"} ↗</button>
        </section>}

        {playerProfile && <section className="premium-player-strip" aria-label={language === "en" ? "Player statistics" : "إحصائيات اللاعب"}>
          <div><span className="premium-eyebrow">{language === "en" ? "YOUR CHESS IDENTITY" : "هويتك في الشطرنج"}</span><b>{piUser ? "@" + piUser.username : (language === "en" ? "PLAYER PROFILE" : "ملف اللاعب")}</b></div>
          <div><small>{language === "en" ? "RATING" : "التقييم"}</small><strong>{playerProfile.rating}</strong><span>ELO</span></div>
          <div><small>{language === "en" ? "GAMES" : "المباريات"}</small><strong>{playerProfile.games_played}</strong></div>
          <div><small>{language === "en" ? "WINS" : "الانتصارات"}</small><strong>{playerProfile.wins}</strong></div>
          <button type="button" onClick={() => navigateToPage("profile")}>{language === "en" ? "VIEW PROFILE" : "عرض الملف"} ↗</button>
        </section>}

        <section className="premium-home-footer">
          <div><span className="premium-eyebrow">BECOME A CHESS LEGEND</span><h2>{language === "en" ? "YOUR NEXT MOVE DEFINES YOU." : "نقلتك القادمة تصنع الفرق."}</h2></div>
          <button type="button" onClick={() => navigateToPage("multiplayer")}>{language === "en" ? "ENTER THE ARENA" : "ادخل ساحة المنافسة"} ↗</button>
        </section>

        <section className="showcase-account premium-account-panel" aria-label={language === "en" ? "Player account" : "حساب اللاعب"}>
          <div className="showcase-account-heading"><div><span className="eyebrow">PLAYER IDENTITY</span><h2>{piUser ? (language === "en" ? "Welcome back, " : "مرحباً بعودتك، ") + piUser.username : (language === "en" ? "Welcome to Pi Chess" : "مرحباً بك في Pi Chess")}</h2><p>{piUser ? (language === "en" ? "Connected to your Pi Network identity." : "ملفك متصل بهوية Pi Network.") : (language === "en" ? "Sign in to view your real rating and ranking." : "سجّل الدخول لعرض تقييمك وترتيبك الحقيقي.")}</p></div><span className={piUser ? "verified-pill" : "guest-pill"}>{piUser ? "✓ VERIFIED ACCOUNT" : "GUEST PLAYER"}</span></div>
          <div className="showcase-account-body">
            <div className="showcase-avatar">{piUser ? piUser.username.slice(0,1).toUpperCase() : "♟"}</div>
            <div className="showcase-player-name"><b>{piUser ? "@" + piUser.username : (language === "en" ? "Guest Player" : "لاعب زائر")}</b><small>{piUser ? "Connected via Pi Network · Signed in with Pi Account" : "Pi Network account not connected"}</small></div>
            <div className="showcase-stat"><small>RATING</small><b>{playerProfile ? playerProfile.rating : "—"}</b><span>{playerProfile ? "ELO" : (language === "en" ? "Sign in" : "بعد تسجيل الدخول")}</span></div>
            <div className="showcase-stat"><small>WORLD RANK</small><b>{piUser && leaderboard.findIndex(player => player.username.toLowerCase() === piUser.username.toLowerCase()) >= 0 ? "#" + (leaderboard.findIndex(player => player.username.toLowerCase() === piUser.username.toLowerCase()) + 1) : "—"}</b><span>{globalReady ? (language === "en" ? "Top 10 leaderboard" : "من قائمة أفضل 10") : (language === "en" ? "Unavailable" : "غير متاح حالياً")}</span></div>
          </div>
          <div className="showcase-account-footer"><span>◈ {piUser ? "Connected via Pi Network" : "Secure Pi Network Login"}</span><span>{piUser ? "✓ Pi account verified in this session" : (language === "en" ? "Connect your Pi account" : "سجّل الدخول لربط حسابك")}</span>{!piUser && <button type="button" className="pi-login" onClick={loginPi} disabled={authBusy}>{authBusy ? (language === "en" ? "Verifying…" : "جارٍ التحقق…") : (language === "en" ? "Sign in with Pi" : "تسجيل الدخول عبر Pi")}</button>}</div>
        </section>
      </>}
      {activePage === "profile" && <>
      <section className="player-profile" id="profile" aria-label="ملف اللاعب">
        <div className="profile-heading">
          <div><div className="eyebrow">YOUR CHESS IDENTITY</div><h2>ملف اللاعب</h2><p>إنجازاتك ونتائجك الحقيقية في مباريات Pi Chess العالمية.</p></div>
          {piUser && <span className="profile-online"><ShieldCheck size={14} /> @{piUser.username}</span>}
        </div>
        {piUser ? (
          <div className="profile-content">
            <div className="profile-identity">
              <div className="profile-avatar" aria-hidden="true">{piUser.username.slice(0,1).toUpperCase()}</div>
              <div><b>@{piUser.username}</b><small>لاعب Pi Chess</small><span className="profile-tier">{(playerProfile?.rating ?? 1200) >= 2000 ? "خبير" : (playerProfile?.rating ?? 1200) >= 1600 ? "متقدم" : (playerProfile?.rating ?? 1200) >= 1200 ? "متوسط" : "مبتدئ"}</span></div>
            </div>
            <div className="profile-stats">
              <div><strong>{playerProfile?.rating ?? "—"}</strong><small>التقييم ELO</small></div>
              <div><strong>{playerProfile?.games_played ?? 0}</strong><small>المباريات</small></div>
              <div><strong>{playerProfile?.wins ?? 0}</strong><small>الانتصارات</small></div>
              <div><strong>{playerProfile?.draws ?? 0}</strong><small>التعادلات</small></div>
            </div>
            <div className="profile-progress">
              <div className="profile-progress-label"><b>تقدم اللاعب</b><span>{(playerProfile?.games_played ?? 0) * 25 + (playerProfile?.wins ?? 0) * 15} XP تقديرية</span></div>
              <div className="profile-progress-track"><span style={{ width: ((((playerProfile?.games_played ?? 0) * 25 + (playerProfile?.wins ?? 0) * 15) % 500) / 5) + "%" }} /></div>
              <small>الخبرة محسوبة من المباريات المسجلة وليست رصيداً مالياً.</small>
            </div>
            <div className="profile-analytics">
              <div className="profile-subheading"><b><Target size={16} /> تحليل الأداء</b><span>ملخص إحصائي لحسابك</span></div>
              <div className="analytics-grid">
                <div className="analytics-tile"><small>نسبة الفوز</small><strong>{profileAnalytics.winRate}%</strong><span>{profileAnalytics.wins} من {profileAnalytics.played} مباراة</span></div>
                <div className="analytics-tile"><small>الخسائر</small><strong>{profileAnalytics.losses}</strong><span>مباريات مسجلة</span></div>
                <div className="analytics-tile"><small>سلسلة النتائج</small><strong>{profileAnalytics.streak}</strong><span>{profileAnalytics.streakType === "win" ? "انتصارات متتالية" : profileAnalytics.streakType === "loss" ? "خسائر متتالية" : "لا توجد سلسلة حالياً"}</span></div>
                <div className="analytics-tile"><small>تغير التقييم</small><strong className={profileAnalytics.recentDelta > 0 ? "rating-up" : profileAnalytics.recentDelta < 0 ? "rating-down" : ""}>{profileAnalytics.recentDelta > 0 ? "+" : ""}{profileAnalytics.recentDelta}</strong><span>آخر {playerGames.length} مباريات محمّلة</span></div>
              </div>
              <div className="analytics-ratio"><div className="analytics-ratio-label"><span>انتصارات</span><b>{profileAnalytics.winRate}%</b></div><div className="analytics-ratio-track"><span style={{ width: profileAnalytics.winRate + "%" }} /></div><small>نسبة الفوز من إجمالي المباريات المسجلة، وليست توقعاً لنتيجة المباراة القادمة.</small></div>
            </div>
            <div className="profile-achievements">
              <div className="profile-subheading"><b><Trophy size={16} /> الإنجازات والميداليات</b><span>تُفتح تلقائياً حسب نتائجك</span></div>
              <div className="achievement-grid">
                {[
                  { icon: "♟", title: "أول مباراة", detail: "أكمل مباراة مسجلة", earned: (playerProfile?.games_played ?? 0) >= 1 },
                  { icon: "🥉", title: "خمسة انتصارات", detail: "حقق 5 انتصارات", earned: (playerProfile?.wins ?? 0) >= 5 },
                  { icon: "🏅", title: "لاعب مثابر", detail: "أكمل 25 مباراة", earned: (playerProfile?.games_played ?? 0) >= 25 },
                  { icon: "⭐", title: "نخبة 1500", detail: "بلوغ تقييم 1500", earned: (playerProfile?.rating ?? 0) >= 1500 },
                  { icon: "🤝", title: "روح رياضية", detail: "حقق 5 تعادلات", earned: (playerProfile?.draws ?? 0) >= 5 }
                ].map(item => <div className={item.earned ? "achievement earned" : "achievement locked"} key={item.title}>
                  <span className="achievement-icon">{item.icon}</span><span><b>{item.title}</b><small>{item.detail}</small></span><span className="achievement-state">{item.earned ? "مكتسب" : "مقفل"}</span>
                </div>)}
              </div>
            </div>
            <div className="profile-history">
              <div className="profile-subheading"><b><History size={16} /> آخر المباريات</b><span>{profileLoading ? "جارٍ التحديث…" : "آخر 10 مباريات عبر الإنترنت"}</span></div>
              {playerGames.length ? <div className="game-history-list">
                {playerGames.map(match => <div className="game-history-row" key={match.id}>
                  <span className={"game-result " + match.outcome}>{match.outcome === "win" ? "فوز" : match.outcome === "loss" ? "خسارة" : "تعادل"}</span>
                  <span className="game-opponent"><b>ضد @{match.opponent}</b><small>{match.color === "white" ? "لعبت بالأبيض" : "لعبت بالأسود"} · {new Date(match.created_at).toLocaleDateString("ar")}</small></span>
                  <strong className={match.rating_delta > 0 ? "rating-up" : match.rating_delta < 0 ? "rating-down" : ""}>{match.rating_delta > 0 ? "+" : ""}{match.rating_delta}</strong>
                  <button type="button" className="history-replay-button" onClick={() => void toggleGameReplay(match.id)} aria-expanded={expandedReplayId === match.id}>{expandedReplayId === match.id ? "إخفاء النقلات" : "عرض النقلات"}</button>
                  {expandedReplayId === match.id && <div className="history-replay">
                    {replayLoading ? "جارٍ تحميل النقلات…" : replayError || (replayMoves.length ? <><div className="replay-board-wrap" aria-label="رقعة إعادة مشاهدة المباراة">
                      <div className="replay-board">
                        {replayBoard.rows.map((rank,rowIndex) => rank.map((piece,colIndex) => {
                          const displayRank = playerGames.find(match => match.id === expandedReplayId)?.color === "black" ? rowIndex + 1 : 8 - rowIndex;
                          const square = `${replayBoard.files[colIndex]}${displayRank}`;
                          const isLastMove = replayBoard.lastMove?.from === square || replayBoard.lastMove?.to === square;
                          return <div key={square} className={`replay-square ${(rowIndex + colIndex) % 2 ? "dark" : "light"} ${isLastMove ? "replay-last-move" : ""}`} aria-label={square}>
                            {piece && <ChessPieceArt type={piece.type} color={piece.color} className="board-piece-art" />}
                            {colIndex === 0 && <small className="replay-rank">{displayRank}</small>}
                            {rowIndex === 7 && <small className="replay-file">{replayBoard.files[colIndex]}</small>}
                          </div>;
                        }))}
                      </div>
                      <div className="replay-board-meta"><span>النقلة {replayBoard.appliedPly} · {replayMoves.length}</span><span>الدور: {replayBoard.turn}</span></div>
                    </div><div className="replay-toolbar"><button type="button" onClick={() => setReplayPly(0)} disabled={replayPly === 0}>البداية</button><button type="button" onClick={() => setReplayPly(value => Math.max(0, value - 1))} disabled={replayPly === 0}>السابق</button><strong>النقلة {replayPly} / {replayMoves.length}</strong><button type="button" onClick={() => setReplayPly(value => Math.min(replayMoves.length, value + 1))} disabled={replayPly >= replayMoves.length}>التالي</button><button type="button" onClick={() => setReplayPly(replayMoves.length)} disabled={replayPly >= replayMoves.length}>النهاية</button></div><div className="replay-current">{replayPly === 0 ? "بداية المباراة" : "آخر نقلة: " + replayMoves[replayPly - 1]}</div><div className="replay-move-list">{replayMoves.map((move,index) => <button type="button" key={index} className={index === replayPly - 1 ? "active" : ""} onClick={() => setReplayPly(index + 1)}>{index + 1}. {move}</button>)}</div></> : "لا توجد نقلات محفوظة لهذه المباراة.")}
                  </div>}
                </div>)}
              </div> : <div className="history-empty"><History size={20} /><span>{profileLoading ? "جارٍ تحميل سجل المباريات…" : "لا توجد مباريات إنترنت مسجلة في حسابك بعد."}</span></div>}
            </div>
            <div className="profile-progress-note"><Target size={15} /> سجل المباريات والنتائج هنا يُحمّل من قاعدة البيانات بعد انتهاء مباريات الإنترنت؛ مباريات الكمبيوتر والمحلي لا تدخل في التصنيف العالمي.</div>
          </div>
        ) : (
          <>
          <div className="profile-guest"><div className="profile-avatar">♟</div><div><b>أنشئ هويتك كلاعب</b><p>سجّل الدخول باستخدام Pi لعرض تقييمك وميدالياتك وسجل مبارياتك.</p></div><button className="action-button primary" onClick={loginPi} disabled={authBusy}>{authBusy ? "جارٍ التحقق…" : "دخول Pi"}</button></div>
          <div className="profile-achievements">
            <div className="profile-subheading"><b><Trophy size={16} /> الإنجازات والميداليات</b><span>سجّل الدخول وافتح إنجازاتك</span></div>
            <div className="achievement-grid">
              <div className="achievement locked"><span className="achievement-icon">♟</span><span><b>أول مباراة</b><small>أكمل مباراة مسجلة</small></span><span className="achievement-state">مقفل</span></div>
              <div className="achievement locked"><span className="achievement-icon">🥉</span><span><b>خمسة انتصارات</b><small>حقق 5 انتصارات</small></span><span className="achievement-state">مقفل</span></div>
              <div className="achievement locked"><span className="achievement-icon">🏅</span><span><b>لاعب مثابر</b><small>أكمل 25 مباراة</small></span><span className="achievement-state">مقفل</span></div>
              <div className="achievement locked"><span className="achievement-icon">⭐</span><span><b>نخبة 1500</b><small>بلوغ تقييم 1500</small></span><span className="achievement-state">مقفل</span></div>
              <div className="achievement locked"><span className="achievement-icon">🤝</span><span><b>روح رياضية</b><small>حقق 5 تعادلات</small></span><span className="achievement-state">مقفل</span></div>
            </div>
          </div>
          <div className="profile-history">
            <div className="profile-subheading"><b><History size={16} /> آخر المباريات</b><span>سجل شخصي</span></div>
            <div className="history-empty"><History size={20} /><span>سجّل الدخول بحساب Pi لعرض نتائج مبارياتك المسجلة.</span></div>
          </div>
          </>
        )}
      </section>
            <PiPaymentsPanel apiBase={apiBase} sessionToken={sessionToken} uid={piUser?.uid} />
      </>}
      {activePage === "leaderboards" && <section className="standalone-page leaderboard-page" aria-labelledby="leaderboard-page-title">
        <div className="standalone-page-heading"><span className="eyebrow">GLOBAL PLAYER RANKINGS</span>{globalError && <div className="global-data-alert" role="alert">{globalError}</div>}<h2 id="leaderboard-page-title">التصنيف العالمي</h2><p>تابع ترتيب اللاعبين حسب نقاط ELO ونتائجهم في المباريات.</p></div>
        <div className="standalone-toolbar"><input className="leader-search-input" value={leaderboardQuery} onChange={event => setLeaderboardQuery(event.target.value)} placeholder="ابحث عن لاعب بالاسم…" aria-label="البحث في التصنيف العالمي" /><span>{globalReady ? "البيانات محدثة من الخادم" : "بانتظار اتصال الخادم"}</span></div>
        <div className="standalone-list">
          {leaderboard.length ? (() => { const filtered = leaderboard.filter(player => player.username.toLowerCase().includes(leaderboardQuery.trim().replace(/^@/, "").toLowerCase())); const visible = showAllLeaders ? filtered : filtered.slice(0, 20); return <>{visible.map(player => { const rank = leaderboard.findIndex(item => item.username === player.username) + 1; return <div className="leader-row standalone-leader-row" key={player.username}><span className="leader-rank">{rank <= 3 ? ["🥇","🥈","🥉"][rank - 1] : rank}</span><b>@{player.username}</b><strong>{player.rating} ELO</strong><small>{player.games_played} مباراة</small></div>; })}{filtered.length === 0 && <div className="hub-empty">لا توجد نتائج مطابقة.</div>}{filtered.length > 20 && <button className="leader-more-button" type="button" onClick={() => setShowAllLeaders(value => !value)}>{showAllLeaders ? "عرض أول 20" : "عرض جميع النتائج"}</button>}</>; })() : <div className="standalone-empty"><span>♛</span><b>التصنيف في انتظار أولى النتائج</b><p>ستظهر أسماء اللاعبين وتقييماتهم هنا بعد تسجيل نتائج مباريات الإنترنت.</p></div>}
        </div>
      </section>}
      {activePage === "tournaments" && <section className="standalone-page tournaments-page" aria-labelledby="tournaments-page-title">
        <div className="standalone-page-heading"><span className="eyebrow">COMPETE · IMPROVE · WIN</span>{globalError && <div className="global-data-alert" role="alert">{globalError}</div>}<h2 id="tournaments-page-title">بطولات Pi Chess</h2><p>انضم إلى منافسات المجتمع أو أنشئ بطولة مجانية وادعُ اللاعبين.</p></div>
        <div className="standalone-tournament-create">
          <div><b>أنشئ بطولة جديدة</b><small>اختر اسماً وعدد المشاركين. يتطلب الإنشاء تسجيل الدخول بحساب Pi.</small></div>
          <input value={tournamentName} maxLength={60} onChange={event => setTournamentName(event.target.value)} placeholder="اسم البطولة الجديدة" aria-label="اسم البطولة الجديدة" />
          <select value={tournamentCapacity} onChange={event => setTournamentCapacity(event.target.value)} aria-label="عدد اللاعبين"><option value="8">8 لاعبين</option><option value="16">16 لاعباً</option><option value="32">32 لاعباً</option><option value="64">64 لاعباً</option><option value="128">128 لاعباً</option></select>
          <button type="button" onClick={createTournament} disabled={tournamentBusy}>{tournamentBusy ? "جارٍ الإنشاء…" : "إنشاء بطولة مجانية"}</button>
        </div>
        <div className="standalone-section-title"><h3>البطولات المتاحة</h3><span>{tournaments.length} بطولة</span></div>
        <div className="standalone-list">
          {tournaments.length ? tournaments.map(event => { const full = event.entrants >= event.max_players; const closed = event.status !== "open" || full; const progress = Math.min(100, Math.round(event.entrants / Math.max(1, event.max_players) * 100)); return <article className="standalone-tournament-row" key={event.id}><div className="tournament-info"><b>{event.name}</b><small>المنظم @{event.organizer} · {event.entrants}/{event.max_players} مشارك</small><div className="tournament-capacity" role="progressbar" aria-label="نسبة اكتمال البطولة" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><span style={{width:progress+"%"}} /></div><small className="tournament-state">{full ? "اكتمل العدد" : event.status === "open" ? "التسجيل مفتوح" : "التسجيل مغلق"}</small></div><button type="button" onClick={() => joinTournament(event.id)} disabled={closed || joiningTournamentId !== ""}>{joiningTournamentId === event.id ? "جارٍ الانضمام…" : full ? "مكتملة" : closed ? "مغلقة" : "انضم للبطولة"}</button></article>; }) : <div className="standalone-empty"><span>♜</span><b>لا توجد بطولات منشورة حالياً</b><p>يمكنك إنشاء أول بطولة مجانية من النموذج أعلاه.</p></div>}
        </div>
      </section>}
      {activePage === "create-room" && <section className="standalone-page create-room-page" aria-labelledby="create-room-title">
        <div className="standalone-page-heading">
          <span className="eyebrow">PRIVATE MATCH · INVITE A FRIEND</span>
          <h2 id="create-room-title">غرفتك الخاصة تبدأ هنا</h2>
          <p>أنشئ غرفة مباشرة وشارك رمز الدعوة مع صديقك، أو أدخل رمز غرفة وصلك للانضمام.</p>
        </div>
        <div className="room-workspace">
          <article className="room-action-card">
            <span className="room-card-icon" aria-hidden="true">♜</span>
            <h3>إنشاء غرفة جديدة</h3>
            <p>سيتم إنشاء غرفة على خادم اللعب وربطك بها تلقائياً. تحتاج هذه العملية إلى تسجيل الدخول بحساب Pi.</p>
            <div className="room-facts"><span>♙ لاعبان فقط</span><span>⌁ اتصال مباشر</span><span>♧ دعوة برمز خاص</span></div>
            <button type="button" className="room-gold-button" onClick={() => piUser ? void createOnlineRoom() : void loginPi()} disabled={authBusy || roomCreating}>
              {roomCreating ? "جارٍ إنشاء الغرفة…" : authBusy ? "جارٍ تسجيل الدخول…" : piUser ? "إنشاء الغرفة الآن" : "تسجيل الدخول ثم إنشاء الغرفة"}
            </button>
            {activeRoom && <div className="room-invite-panel" aria-live="polite">
              <small>رمز الدعوة الخاص بك</small>
              <strong dir="ltr">{activeRoom}</strong>
              <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(activeRoom); setNotice("تم نسخ رمز الدعوة."); } catch { setEngineError("تعذر نسخ الرمز؛ حدده وانسخه يدوياً."); } }}>نسخ رمز الدعوة</button>
            </div>}
            {roomCreating && <p className="room-inline-status" role="status">نتواصل مع خادم الغرف لإنشاء جلستك…</p>}
          </article>
          <article className="room-action-card room-join-card">
            <span className="room-card-icon" aria-hidden="true">♞</span>
            <h3>الانضمام إلى غرفة</h3>
            <p>أدخل رمز الدعوة المكوّن من 12 حرفاً أو رقماً كما أرسله لك صاحب الغرفة.</p>
            <label htmlFor="standalone-room-code">رمز الغرفة</label>
            <input id="standalone-room-code" value={roomCode} maxLength={12} autoComplete="off" spellCheck={false} dir="ltr" onChange={event => setRoomCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="A1B2C3D4E5F6" />
            <small className="room-code-hint">{roomCode.length}/12 · أحرف وأرقام إنجليزية فقط</small>
            <button type="button" className="room-gold-button" onClick={() => piUser ? joinOnlineRoom() : void loginPi()} disabled={authBusy || roomCode.length !== 12}>
              {piUser ? "الانضمام إلى الغرفة" : "تسجيل الدخول للانضمام"}
            </button>
          </article>
        </div>
        <div className="room-connection-panel">
          <div><span className={onlinePlayers === 2 ? "room-status-dot connected" : "room-status-dot"} /> <b>{onlineStatus}</b></div>
          <span>اللاعبون: {onlinePlayers}/2</span>
          {onlineColor && <span>لون قطعك: {onlineColor === "w" ? "الأبيض" : "الأسود"}</span>}
        </div>
        {engineError && <p className="room-error" role="alert">{engineError}</p>}
        {!apiBase && <p className="room-error" role="status">خادم اللعب غير مضبوط حالياً؛ لن تعمل عمليات إنشاء الغرف أو الانضمام حتى إعداد عنوان API.</p>}
        <button type="button" className="room-back-link" onClick={() => navigateToPage("multiplayer")}>← العودة إلى صفحة اللعب الجماعي</button>
        <p className="room-feature-note">خيارات زمن المباراة وإعدادات الخصوصية المتقدمة غير معروضة حالياً لأنها غير مدعومة في طلب إنشاء الغرفة الحالي على الخادم.</p>
      </section>}
      {activePage === "multiplayer" && <ChallengesPanel apiBase={apiBase} sessionToken={sessionToken} onIncomingCountChange={handleIncomingChallengeCount} onJoinRoom={(roomId) => {
        setRoomCode(roomId);
        setMode("online");
        try { localStorage.setItem(SAVED_ROOM_KEY, roomId); } catch { /* storage may be unavailable */ }
        connectOnline(roomId, sessionToken);
      }} />}
      {activePage === "analysis" && <section className="analysis-preview" id="analysis" aria-label="تحليل المباراة">
        <div><span className="eyebrow">LIVE POSITION ANALYSIS</span><h2>تحليل المباراة</h2><p>ملخص مباشر لحالة الرقعة وسجل النقلات الحالية.</p></div>
        <div className="analysis-metrics"><div><small>حالة المباراة</small><b>{status}</b></div><div><small>عدد النقلات</small><b>{game.history().length}</b></div><div><small>الدور الحالي</small><b>{turnLabel}</b></div><div><small>آخر نقلة</small><b>{lastMove ? lastMove.san : "—"}</b></div></div>
        <p className="analysis-note">هذا ملخص لحالة المباراة الحالية؛ لا يعرض تقييماً رقمياً للموقف ما لم يكن تحليل المحرك متاحاً.</p>
      </section>}
      {activePage === "ai-chess" && !aiGameStarted && <section className="ai-level-selection" aria-labelledby="ai-level-title">
        <div className="ai-level-heading"><span className="eyebrow">CHOOSE YOUR CHALLENGE</span><h2 id="ai-level-title">اختر مستوى خصمك</h2><p>ابدأ بالمستوى المناسب لك، ويمكنك تغيير المستوى لاحقاً أثناء التدريب.</p></div>
        <div className="ai-level-grid">
          {trainingLevels.map(level => <button key={level.value} type="button" className={`ai-level-card ${difficulty === level.value ? "selected" : ""}`} aria-pressed={difficulty === level.value} onClick={() => setDifficulty(level.value)}>
            <span className="ai-level-mark">{level.value === "beginner" ? "♙" : level.value === "intermediate" ? "♘" : "♛"}</span><b>{level.label}</b><small>{trainingGoal[level.value]}</small><span className="ai-level-select">{difficulty === level.value ? "المستوى المحدد" : "اختيار المستوى"}</span>
          </button>)}
        </div>
        <div className="ai-level-footer"><span>{engineReady ? "محرك Stockfish جاهز" : "جارٍ تجهيز محرك Stockfish…"}</span><button type="button" className="route-primary-action" onClick={() => { switchMode("computer"); setAiGameStarted(true); }}>ابدأ المباراة</button></div>
      </section>}
      {((activePage === "ai-chess" && aiGameStarted) || (activePage === "multiplayer" && mode === "online" && onlinePlayers === 2)) && <section className="game-layout" id="play">
        <div className="board-card">
          <div className="board-heading"><div><span className="live-dot" /> مباراة مباشرة</div><span className="turn-label">{engineThinking ? "الكمبيوتر يفكر…" : status}</span></div>
          <div className="chessboard" role="grid" aria-label="رقعة الشطرنج">
            <GoldChessScene pieces={boardRows.flatMap((rank,rowIndex) => rank.flatMap((piece,colIndex) => piece ? [{ square: `${boardFiles[colIndex]}${onlineColor === "b" ? rowIndex + 1 : 8 - rowIndex}`, type: piece.type, color: piece.color }] : []))} flipped={onlineColor === "b"} />
            {boardRows.map((rank, rowIndex) => rank.map((piece, colIndex) => {
              const displayRank = onlineColor === "b" ? rowIndex + 1 : 8 - rowIndex;
              const square = `${boardFiles[colIndex]}${displayRank}` as Square;
              const isDark = (rowIndex + colIndex) % 2 === 1;
              return <button key={square} type="button" role="gridcell"
                aria-label={`${square} ${piece ? piece.color === "w" ? "قطعة بيضاء" : "قطعة سوداء" : "فارغ"}`}
                aria-selected={selected === square}
                data-square={square}
                tabIndex={focusedSquare === square ? 0 : -1}
                onFocus={() => setFocusedSquare(square)}
                onKeyDown={event => {
                  const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
                  const delta = moves[event.key];
                  if (!delta) return;
                  event.preventDefault();
                  const nextRow = rowIndex + delta[0];
                  const nextCol = colIndex + delta[1];
                  if (nextRow < 0 || nextRow > 7 || nextCol < 0 || nextCol > 7) return;
                  const nextSquare = `${boardFiles[nextCol]}${onlineColor === "b" ? nextRow + 1 : 8 - nextRow}` as Square;
                  setFocusedSquare(nextSquare);
                  document.querySelector<HTMLButtonElement>(`[data-square="${nextSquare}"]`)?.focus();
                }}
                className={`square ${isDark ? "dark" : "light"} ${selected === square ? "selected" : ""} ${hintMove?.from === square ? "hint-from" : ""} ${hintMove?.to === square ? "hint-to" : ""} ${lastMove?.from === square ? "last-from" : ""} ${lastMove?.to === square ? "last-to" : ""}`}
                draggable={Boolean(piece && piece.color === game.turn() && canPlayerMove())}
                onDragStart={event => {
                  if (!piece || piece.color !== game.turn() || !canPlayerMove()) {
                    event.preventDefault();
                    return;
                  }
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", square);
                  setSelected(square);
                }}
                onDragOver={event => event.preventDefault()}
                onDrop={event => {
                  event.preventDefault();
                  const from = event.dataTransfer.getData("text/plain") as Square;
                  if (from) handleSquareDrop(from, square);
                }}
                onClick={() => playSquare(square)}>
                {piece && <ChessPieceArt type={piece.type} color={piece.color} className="board-piece-art" />}
                {legalTargets.has(square) && <span className={piece ? "legal-capture" : "legal-dot"} />}
                {colIndex === 0 && <span className="coordinate rank">{displayRank}</span>}
                {rowIndex === 7 && <span className="coordinate file">{boardFiles[colIndex]}</span>}
              </button>;
            }))}
          </div>
          <div className="board-footer"><span>♙ الأبيض</span><span>♟ الأسود</span></div>
          <section className="move-history" aria-label="سجل النقلات">
            <div className="move-history-heading"><b>سجل المباراة</b><button type="button" onClick={copyPgn} disabled={!movePairs.length}>نسخ PGN</button></div>
            {movePairs.length ? <div className="move-history-list">
              {movePairs.slice(-12).map(move => <div className="move-pair" key={move.number}>
                <span className="move-number">{move.number}.</span><span>{move.white}</span><span>{move.black || "…"}</span>
              </div>)}
            </div> : <div className="move-history-empty">ستظهر النقلات هنا بعد بدء المباراة.</div>}
          </section>
          <div className="board-tools">
            <button type="button" className="sound-toggle" aria-pressed={soundEnabled} onClick={() => { unlockChessAudio(); setSoundEnabled(value => !value); }}>
              {soundEnabled ? "🔊 أصوات القطع مفعّلة" : "🔇 الأصوات متوقفة"}
            </button>
            {hintMove && <button type="button" className="sound-toggle hint-clear" onClick={() => setHintMove(null)}>إخفاء التلميح</button>}
          </div>
          {promotionPending && <div className="promotion-overlay" role="dialog" aria-modal="true" aria-label="اختيار قطعة الترقية">
            <div className="promotion-dialog">
              <b>ترقية العسكري</b>
              <p>اختر القطعة التي تريد الترقية إليها</p>
              <div className="promotion-options">
                {(["q", "r", "b", "n"] as const).map(type => <button key={type} type="button" onClick={() => completeMove(promotionPending, type)} aria-label={type === "q" ? "وزير" : type === "r" ? "قلعة" : type === "b" ? "فيل" : "حصان"}>
                  <ChessPieceArt type={type} color={game.turn() === "w" ? "w" : "b"} className="promotion-piece-art" />
                  <small>{type === "q" ? "وزير" : type === "r" ? "قلعة" : type === "b" ? "فيل" : "حصان"}</small>
                </button>)}
              </div>
              <button className="promotion-cancel" type="button" onClick={() => setPromotionPending(null)}>إلغاء</button>
            </div>
          </div>}
          {savedGameReady && <div className="saved-game-note">تم استعادة آخر مباراة محفوظة على هذا الجهاز.</div>}
        </div>
        <aside className="side-panel">
          <div className="panel-card">
            <div className="panel-title">طريقة اللعب</div>
            <button className={`mode-option ${mode === "computer" ? "active" : ""}`} onClick={() => switchMode("computer")}>
              <span className="mode-icon"><Cpu size={20} /></span><span><b>ضد الكمبيوتر</b><small>محرك Stockfish 19 Lite</small></span>
            </button>
            <button className={`mode-option ${mode === "local" ? "active" : ""}`} onClick={() => switchMode("local")}>
              <span className="mode-icon"><Users size={20} /></span><span><b>لاعبان محلياً</b><small>تناوب على نفس الجهاز</small></span>
            </button>
            <button className={`mode-option ${mode === "online" ? "active" : ""}`} onClick={() => switchMode("online")}>
              <span className="mode-icon"><Wifi size={20} /></span><span><b>عبر الإنترنت</b><small>إنشاء غرفة أو الانضمام برمز</small></span>
            </button>
            {mode === "computer" && <div className="difficulty training-panel" id="training">
              <label htmlFor="difficulty">مستوى الكمبيوتر</label>
              {offlineEngine && <small className="offline-engine-note">وضع الكمبيوتر الاحتياطي يعمل دون إنترنت (مستوى أساسي).</small>}
              <select id="difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty)}>
                {trainingLevels.map(level => <option key={level.value} value={level.value}>{level.label}</option>)}
              </select>
              <small>{engineReady ? "المحرك جاهز" : "جارٍ تحميل المحرك…"}</small>
              <small>{trainingGoal[difficulty]}</small>
              <button className="action-button" onClick={requestTrainingHint} disabled={!engineReady || offlineEngine || engineThinking || game.turn() !== "w" || game.isGameOver() || resigned}>احصل على تلميح تدريبي</button>
              <OpeningAcademy />
              <TacticsTrainer />
            </div>}
            {mode === "online" && <div className="online-controls">
              {matchmakingState === "waiting" ? <button className="action-button primary" onClick={cancelQuickMatch}>إلغاء البحث عن لاعب</button> : <button className="action-button primary" onClick={startQuickMatch}>مطابقة عالمية سريعة</button>}
              {matchmakingState === "waiting" && <small className="connection-status">نبحث عن لاعب قريب من تقييمك…</small>}
              <button className="action-button" onClick={createOnlineRoom}>إنشاء غرفة خاصة</button>
              <label htmlFor="room-code">رمز الغرفة</label>
              <input id="room-code" value={roomCode} maxLength={12} onChange={(event) => setRoomCode(event.target.value.toUpperCase())} placeholder="مثال: A1B2C3D4E5F6" />
              <button className="action-button" onClick={joinOnlineRoom}>انضم إلى الغرفة</button>
              {activeRoom && <div className="room-code">رمز الدعوة: <b>{activeRoom}</b><button onClick={() => navigator.clipboard?.writeText(activeRoom)}>نسخ</button></div>}
              <small className="connection-status">{onlineStatus} · اللاعبون: {onlinePlayers}/2 {onlineColor ? `· أنت ${onlineColor === "w" ? "الأبيض" : "الأسود"}` : ""}</small>
              <div className="room-chat">
                <div className="panel-title">دردشة المباراة الكتابية</div>
                <div className="chat-history" aria-live="polite">
                  {chatMessages.length ? chatMessages.map((message, index) => <div className="chat-line" key={message.sentAt + "-" + index}><b>@{message.username}</b><span>{message.text}</span></div>) : <small>لا توجد رسائل بعد. ابدأ محادثة مع خصمك.</small>}
                </div>
                <div className="chat-compose">
                  <input value={chatDraft} maxLength={500} onChange={event => setChatDraft(event.target.value)} onKeyDown={event => { if (event.key === "Enter") sendChat(); }} placeholder="اكتب رسالة…" aria-label="رسالة الدردشة" />
                  <button onClick={sendChat} disabled={!chatDraft.trim() || onlinePlayers < 2}>إرسال</button>
                </div>
              </div>
              <div className="voice-controls">
                <button className={voiceEnabled ? "action-button" : "action-button primary"} onClick={() => voiceEnabled ? stopVoice() : void startVoice()} disabled={onlinePlayers < 2}>
                  {voiceEnabled ? "إيقاف المكالمة الصوتية" : "بدء المكالمة الصوتية"}
                </button>
                <small className="connection-status">{voiceStatus} · لا يعمل الميكروفون إلا بعد موافقتك.</small>
                <audio ref={remoteAudioRef} autoPlay playsInline />
              </div>
            </div>}
            <div className="panel-divider" />
            <div className="panel-title">إدارة المباراة</div>
            <button className="action-button primary" onClick={resetGame}><RotateCcw size={17} /> مباراة جديدة</button>
            <button className="action-button" onClick={undoMove} disabled={mode === "online" || game.history().length === 0 || engineThinking}><Undo2 size={17} /> تراجع</button>
            <button className="action-button" onClick={resign} disabled={game.isGameOver() || resigned}><Flag size={17} /> استسلام</button>
            <div className="notice">{engineThinking && <LoaderCircle className="spin" size={14} />} {engineError || notice}</div>
          </div>
          <div className="online-card"><div className="online-icon"><Users size={19} /></div><div><b>مباريات عادلة</b><p>الخادم يتحقق من قانونية النقلات ويزامن حالة الرقعة مع اللاعبين.</p></div></div>
        </aside>
      </section>}
      <footer>Pi Chess <span>·</span> مشروع مستقل مفتوح المصدر</footer>
      <nav className="showcase-bottom-nav" aria-label="التنقل السفلي">
        <button type="button" className={activePage === "home" ? "active" : ""} aria-current={activePage === "home" ? "page" : undefined} onClick={() => navigateToPage("home")}><House size={24} strokeWidth={2.5} aria-hidden="true" /><small>الرئيسية</small></button>
        <button type="button" className={activePage === "tournaments" ? "active" : ""} aria-current={activePage === "tournaments" ? "page" : undefined} onClick={() => navigateToPage("tournaments")}><Trophy size={24} strokeWidth={2.4} aria-hidden="true" /><small>البطولات</small></button>
        <button type="button" className={activePage === "analysis" ? "active" : ""} aria-current={activePage === "analysis" ? "page" : undefined} onClick={() => navigateToPage("analysis")}><ChartNoAxesColumnIncreasing size={24} strokeWidth={2.5} aria-hidden="true" /><small>تحليل</small></button>
        <button type="button" className={activePage === "leaderboards" ? "active" : ""} aria-current={activePage === "leaderboards" ? "page" : undefined} onClick={() => navigateToPage("leaderboards")}><Crown size={24} strokeWidth={2.4} aria-hidden="true" /><small>التصنيف</small></button>
        <button type="button" className={activePage === "profile" ? "active" : ""} aria-current={activePage === "profile" ? "page" : undefined} onClick={() => navigateToPage("profile")}><UserRound size={24} strokeWidth={2.4} aria-hidden="true" /><small>الملف الشخصي</small></button>
      </nav>
    </main>
  );
}
