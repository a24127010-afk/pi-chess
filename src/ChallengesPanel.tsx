import { useCallback, useEffect, useState } from "react";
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
};

export default function ChallengesPanel({ apiBase, sessionToken, onJoinRoom }: Props) {
  const [username, setUsername] = useState("");
  const [playerQuery, setPlayerQuery] = useState("");
  const [players, setPlayers] = useState<Array<{username:string;rating:number;games_played:number;wins:number}>>([]);
  const [items, setItems] = useState<Challenge[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    if (!apiBase || !sessionToken) return;
    try {
      const response = await fetch(apiBase + "/api/challenges", {
        headers: { Authorization: "Bearer " + sessionToken },
        cache: "no-store"
      });
      if (!response.ok) throw new Error("تعذر تحميل التحديات");
      const data = await response.json() as { challenges?: Challenge[] };
      setItems(data.challenges || []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تحديث التحديات");
    }
  }, [apiBase, sessionToken]);

  useEffect(() => {
    if (!apiBase || !sessionToken || playerQuery.trim().replace(/^@/,"").length < 2) {
      setPlayers([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(apiBase + "/api/players?q=" + encodeURIComponent(playerQuery.trim()), {
          headers: { Authorization: "Bearer " + sessionToken },
          cache: "no-store",
          signal: controller.signal
        });
        if (!response.ok) throw new Error("تعذر البحث عن اللاعبين");
        const data = await response.json() as { players?: Array<{username:string;rating:number;games_played:number;wins:number}> };
        setPlayers(data.players || []);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) setPlayers([]);
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [apiBase, sessionToken, playerQuery]);

  useEffect(() => {
    void refresh();
    if (!apiBase || !sessionToken) return;
    const timer = window.setInterval(() => void refresh(), 12000);
    return () => window.clearInterval(timer);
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
  const outgoing = items.filter(item => !item.incoming && item.status === "pending");
  const acceptedOutgoing = items.filter(item => !item.incoming && item.status === "accepted");

  return (
    <section className="challenges-panel" id="challenges" aria-labelledby="challenges-title">
      <div className="challenges-heading">
        <div className="challenge-mark"><Swords size={21} /></div>
        <div><span className="eyebrow">PLAYER DUELS</span><h2 id="challenges-title">تحديات الأصدقاء</h2><p>ابحث عن لاعب Pi وأرسل له دعوة لمباراة مباشرة.</p></div>
        <button className="challenge-refresh" type="button" onClick={() => void refresh()} disabled={!sessionToken || busy} aria-label="تحديث التحديات"><RefreshCw size={17} /></button>
      </div>
      <div className="challenge-player-search">
        <label htmlFor="challenge-search">اكتشف اللاعبين</label>
        <input id="challenge-search" value={playerQuery} onChange={event => setPlayerQuery(event.target.value)} maxLength={64} placeholder="ابحث باسم اللاعب…" autoComplete="off" />
        {players.length > 0 && <div className="challenge-player-results">
          {players.map(player => <button type="button" key={player.username} onClick={() => { setUsername(player.username); setPlayerQuery(""); setPlayers([]); }}>
            <span><b>@{player.username}</b><small>{player.games_played} مباراة · {player.wins} فوز</small></span>
            <strong>{player.rating} ELO</strong>
          </button>)}
        </div>}
        {playerQuery.trim().length >= 2 && players.length === 0 && <p className="challenge-hint">اكتب اسم لاعب مسجّل للعثور عليه.</p>}
      </div>
      <form className="challenge-compose" onSubmit={sendChallenge}>
        <label htmlFor="challenge-player">اسم لاعب Pi</label>
        <div className="challenge-input-row">
          <input id="challenge-player" value={username} onChange={event => setUsername(event.target.value)} maxLength={64} placeholder="مثال: chess_player" autoComplete="off" />
          <button type="submit" disabled={busy || !username.trim() || !sessionToken}><Send size={16} /> إرسال التحدي</button>
        </div>
      </form>
      {!sessionToken && <p className="challenge-hint">سجّل الدخول بحساب Pi لتتمكن من تحدي اللاعبين.</p>}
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
