import { useCallback, useEffect, useRef, useState } from "react";
import { Swords, Send, RefreshCw, Check, X, Clock3 } from "lucide-react";

type Challenge = {
  id: string;
  room_id: string;
  status: "pending" | "accepted" | "declined" | "expired";
  created_at: string;
  expires_at: string;
  challenger: string;
  challenged: string;
  incoming: boolean;
};

type Props = {
  apiBase?: string;
  sessionToken: string;
  onJoinRoom: (roomId: string) => void;
  onIncomingCountChange?: (count: number) => void;
};

export default function ChallengesPanel({ apiBase, sessionToken, onJoinRoom, onIncomingCountChange }: Props) {
  const [username, setUsername] = useState("");
  const [playerQuery, setPlayerQuery] = useState("");
  const [players, setPlayers] = useState<Array<{username:string;rating:number;games_played:number;wins:number}>>([]);
  const [playersLoading, setPlayersLoading] = useState(false);
  const [playerSearchError, setPlayerSearchError] = useState("");
  const [items, setItems] = useState<Challenge[]>([]);
  const [loadingChallenges, setLoadingChallenges] = useState(false);
  const [busy, setBusy] = useState(false);
  const refreshController = useRef<AbortController | null>(null);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    if (!apiBase || !sessionToken) {
      setItems([]);
      setLoadingChallenges(false);
      return;
    }
    refreshController.current?.abort();
    const controller = new AbortController();
    refreshController.current = controller;
    setLoadingChallenges(true);
    try {
      const response = await fetch(apiBase + "/api/challenges", {
        headers: { Authorization: "Bearer " + sessionToken },
        cache: "no-store",
        signal: controller.signal
      });
      if (!response.ok) throw new Error("تعذر تحميل التحديات");
      const data = await response.json() as { challenges?: Challenge[] };
      if (!controller.signal.aborted) {
        setItems(Array.isArray(data.challenges) ? data.challenges : []);
        setMessage(current => current === "تعذر تحميل التحديات" ? "" : current);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage(error instanceof Error ? error.message : "تعذر تحديث التحديات");
      }
    } finally {
      if (!controller.signal.aborted) setLoadingChallenges(false);
    }
  }, [apiBase, sessionToken]);

  useEffect(() => {
    const query = playerQuery.trim().replace(/^@/, "");
    if (!apiBase || !sessionToken || query.length < 2) {
      setPlayers([]);
      setPlayersLoading(false);
      setPlayerSearchError("");
      return;
    }
    const controller = new AbortController();
    setPlayers([]);
    setPlayersLoading(true);
    setPlayerSearchError("");
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(apiBase + "/api/players?q=" + encodeURIComponent(query), {
          headers: { Authorization: "Bearer " + sessionToken },
          cache: "no-store",
          signal: controller.signal
        });
        if (!response.ok) throw new Error("تعذر البحث عن اللاعبين. حاول مرة أخرى.");
        const data = await response.json() as { players?: Array<{username:string;rating:number;games_played:number;wins:number}> };
        if (!controller.signal.aborted) setPlayers(data.players || []);
      } catch (error) {
        if (!controller.signal.aborted) {
          setPlayers([]);
          setPlayerSearchError(error instanceof Error ? error.message : "تعذر البحث عن اللاعبين.");
        }
      } finally {
        if (!controller.signal.aborted) setPlayersLoading(false);
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [apiBase, sessionToken, playerQuery]);

  useEffect(() => {
    void refresh();
    if (!apiBase || !sessionToken) return;
    const poll = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(poll, 15000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
      refreshController.current?.abort();
    };
  }, [apiBase, sessionToken, refresh]);

  async function sendChallenge(event: React.FormEvent) {
    event.preventDefault();
    const target = username.trim().replace(/^@/, "");
    if (!sessionToken) { setMessage("سجّل الدخول بحساب Pi لإرسال تحدٍ."); return; }
    if (!apiBase || !target) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(apiBase + "/api/challenges", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: "Bearer " + sessionToken },
        body: JSON.stringify({ username: target })
      });
      const data = await response.json() as { error?: string; opponent?: string };
      if (!response.ok) throw new Error(data.error || "تعذر إرسال التحدي");
      setUsername("");
      setMessage("تم إرسال التحدي إلى @" + (data.opponent || target));
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر إرسال التحدي");
    } finally {
      setBusy(false);
    }
  }

  async function respond(challenge: Challenge, action: "accept" | "decline") {
    if (!apiBase || !sessionToken || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(apiBase + "/api/challenges/" + challenge.id + "/" + action, {
        method: "POST",
        headers: { Authorization: "Bearer " + sessionToken }
      });
      const data = await response.json() as { error?: string; roomId?: string };
      if (!response.ok) throw new Error(data.error || "تعذرت معالجة التحدي");
      if (action === "accept" && data.roomId) onJoinRoom(data.roomId);
      setMessage(action === "accept" ? "تم قبول التحدي. جارٍ فتح الغرفة…" : "تم رفض التحدي.");
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذرت معالجة التحدي");
    } finally {
      setBusy(false);
    }
  }

  const incoming = items.filter(item => item.incoming && item.status === "pending");
  useEffect(() => { onIncomingCountChange?.(incoming.length); }, [incoming.length, onIncomingCountChange]);
  const outgoing = items.filter(item => !item.incoming && item.status === "pending");
  const acceptedOutgoing = items.filter(item => !item.incoming && item.status === "accepted");

  return (
    <section className="challenges-panel" id="challenges" aria-labelledby="challenges-title">
      <div className="challenges-heading">
        <div className="challenge-mark"><Swords size={21} /></div>
        <div><span className="eyebrow">PLAYER DUELS</span><h2 id="challenges-title">تحديات الأصدقاء</h2><p>ابحث عن لاعب Pi وأرسل له دعوة لمباراة مباشرة.</p></div>
        <button className="challenge-refresh" type="button" onClick={() => void refresh()} disabled={!sessionToken || busy || loadingChallenges} aria-label={loadingChallenges ? "جارٍ تحديث التحديات" : "تحديث التحديات"} aria-busy={loadingChallenges}><RefreshCw size={17} /></button>
      </div>
      <div className="challenge-player-search">
        <label htmlFor="challenge-search">اكتشف اللاعبين</label>
        <input
          id="challenge-search"
          value={playerQuery}
          onChange={event => setPlayerQuery(event.target.value)}
          maxLength={64}
          placeholder="ابحث باسم اللاعب…"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-controls="challenge-player-results"
          aria-expanded={players.length > 0}
          aria-busy={playersLoading}
        />
        {playersLoading && <p className="challenge-search-status" role="status">جارٍ البحث عن اللاعبين…</p>}
        {playerSearchError && <p className="challenge-search-error" role="alert">{playerSearchError}</p>}
        {players.length > 0 && <div className="challenge-player-results" id="challenge-player-results" role="listbox" aria-label="نتائج البحث عن اللاعبين">
          {players.map(player => <button type="button" role="option" aria-selected="false" key={player.username} onClick={() => { setUsername(player.username); setPlayerQuery(""); setPlayers([]); setPlayerSearchError(""); }}>
            <span><b>@{player.username}</b><small>{player.games_played} مباراة · {player.wins} فوز</small></span>
            <strong>{player.rating} ELO</strong>
          </button>)}
        </div>}
        {!playersLoading && !playerSearchError && playerQuery.trim().replace(/^@/, "").length >= 2 && players.length === 0 && <p className="challenge-hint" role="status">لم نعثر على لاعب بهذا الاسم. جرّب جزءاً آخر من اسم المستخدم.</p>}
      </div>
      <form className="challenge-compose" onSubmit={sendChallenge}>
        <label htmlFor="challenge-player">اسم لاعب Pi</label>
        <div className="challenge-input-row">
          <input id="challenge-player" value={username} onChange={event => setUsername(event.target.value)} maxLength={64} placeholder="مثال: chess_player" autoComplete="off" />
          <button type="submit" disabled={busy || !username.trim() || !sessionToken}><Send size={16} /> إرسال التحدي</button>
        </div>
      </form>
      {!sessionToken && <p className="challenge-hint">سجّل الدخول بحساب Pi لتتمكن من تحدي اللاعبين.</p>}
      {loadingChallenges && items.length === 0 && <p className="challenge-hint" role="status">جارٍ تحميل التحديات…</p>}
      <div className="challenge-columns">
        <div className="challenge-list">
          <h3>التحديات الواردة <span>{incoming.length}</span></h3>
          {incoming.length ? incoming.map(item => <article className="challenge-row" key={item.id}>
            <div><b>@{item.challenger}</b><small><Clock3 size={12} /> دعوة لمباراة خاصة</small></div>
            <div className="challenge-actions">
              <button type="button" className="challenge-accept" disabled={busy} onClick={() => void respond(item,"accept")} aria-label="قبول التحدي"><Check size={16} /></button>
              <button type="button" className="challenge-decline" disabled={busy} onClick={() => void respond(item,"decline")} aria-label="رفض التحدي"><X size={16} /></button>
            </div>
          </article>) : <p className="challenge-empty">لا توجد دعوات واردة حالياً.</p>}
        </div>
        <div className="challenge-list">
          <h3>دعوات أرسلتها <span>{outgoing.length}</span></h3>
          {acceptedOutgoing.map(item => <article className="challenge-row" key={item.id}>
            <div><b>@{item.challenged}</b><small><Check size={12} /> قبل التحدي — المباراة جاهزة</small></div>
            <button type="button" className="challenge-open-room" onClick={() => onJoinRoom(item.room_id)}>دخول الغرفة</button>
          </article>)}
          {outgoing.map(item => <article className="challenge-row" key={item.id}>
            <div><b>@{item.challenged}</b><small><Clock3 size={12} /> بانتظار الرد</small></div>
            <span className="challenge-pending">قيد الانتظار</span>
          </article>)}
          {!outgoing.length && !acceptedOutgoing.length && <p className="challenge-empty">لم ترسل دعوات معلّقة.</p>}
        </div>
      </div>
      {message && <p className="challenge-message" role="status">{message}</p>}
    </section>
  );
}
