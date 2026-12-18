import { Chess } from "chess.js";

interface Env {
  CHESS_ROOMS: DurableObjectNamespace;
  ALLOWED_ORIGIN?: string;
  ROOM_TTL_SECONDS?: string;
}

interface RoomPlayer {
  playerId: string;
  color: "w" | "b";
}

interface RoomState {
  fen: string;
  moves: string[];
  players: RoomPlayer[];
  status: "waiting" | "playing" | "finished";
  drawOfferBy?: string;
  result?: string;
  rematchVotes?: string[];
  updatedAt: number;
}

type ClientMessage =
  | { type: "move"; from: string; to: string; promotion?: "q" | "r" | "b" | "n" }
  | { type: "resign" }
  | { type: "draw-offer" }
  | { type: "draw-accept" }
  | { type: "rematch" };

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });

function cors(request: Request, env: Env): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  });
  const origin = request.headers.get("Origin");
  const allowedOrigin = env.ALLOWED_ORIGIN || new URL(request.url).origin;
  if (origin === allowedOrigin) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = cors(request, env);
    const origin = request.headers.get("Origin");
    const allowedOrigin = env.ALLOWED_ORIGIN || new URL(request.url).origin;
    if (origin && origin !== allowedOrigin) return json({ error: "Origin not allowed" }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/api/rooms") {
      const roomId = crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
      const playerId = crypto.randomUUID();
      const room = env.CHESS_ROOMS.get(env.CHESS_ROOMS.idFromName(roomId));
      const response = await room.fetch("https://room.internal/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ playerId })
      });
      if (!response.ok) return json({ error: "Could not create room" }, 500);
      const payload = await response.json() as { color: "w" | "b" };
      const result = json({ roomId, playerId, color: payload.color });
      result.headers.set("Access-Control-Allow-Origin", headers.get("Access-Control-Allow-Origin") || allowedOrigin);
      result.headers.set("Vary", "Origin");
      return result;
    }

    const match = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{8})$/i);
    if (match && request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
      const roomId = match[1].toUpperCase();
      const playerId = url.searchParams.get("playerId");
      if (!playerId || playerId.length > 80) return json({ error: "Valid playerId required" }, 400);
      const room = env.CHESS_ROOMS.get(env.CHESS_ROOMS.idFromName(roomId));
      return room.fetch(new Request("https://room.internal/join?playerId=" + encodeURIComponent(playerId), request));
    }

    if (match && request.method === "GET") {
      const room = env.CHESS_ROOMS.get(env.CHESS_ROOMS.idFromName(match[1].toUpperCase()));
      const response = await room.fetch("https://room.internal/status");
      const result = new Response(response.body, response);
      result.headers.set("Access-Control-Allow-Origin", headers.get("Access-Control-Allow-Origin") || allowedOrigin);
      result.headers.set("Vary", "Origin");
      return result;
    }

    return json({ error: "Not found" }, 404);
  }
};

export class ChessRoom {
  private ctx: DurableObjectState;

  constructor(ctx: DurableObjectState, _env: Env) {
    this.ctx = ctx;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/create") {
      const body = await request.json() as { playerId?: string };
      if (!body.playerId) return json({ error: "playerId required" }, 400);
      const existing = await this.ctx.storage.get<RoomState>("room");
      if (existing) return json({ error: "Room already exists" }, 409);
      const room: RoomState = {
        fen: new Chess().fen(),
        moves: [],
        players: [{ playerId: body.playerId, color: "w" }],
        status: "waiting",
        updatedAt: Date.now()
      };
      await this.ctx.storage.put("room", room);
      await this.scheduleExpiry();
      return json({ color: "w" });
    }

    if (url.pathname === "/status") {
      const room = await this.ctx.storage.get<RoomState>("room");
      if (!room) return json({ error: "Room not found" }, 404);
      return json({ status: room.status, players: room.players.length, moves: room.moves.length });
    }

    if (url.pathname === "/join" && request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
      const room = await this.ctx.storage.get<RoomState>("room");
      if (!room) return json({ error: "Room not found" }, 404);
      const playerId = url.searchParams.get("playerId");
      if (!playerId) return json({ error: "playerId required" }, 400);
      let player = room.players.find((entry) => entry.playerId === playerId);
      if (!player) {
        if (room.players.length >= 2) return json({ error: "Room is full" }, 409);
        player = { playerId, color: "b" };
        room.players.push(player);
        room.status = "playing";
        room.updatedAt = Date.now();
        await this.ctx.storage.put("room", room);
      }
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ playerId, color: player.color });
      server.send(JSON.stringify({ type: "state", ...room, you: player.color }));
      this.broadcast({ type: "player-count", count: room.players.length });
      await this.scheduleExpiry();
      return new Response(null, { status: 101, webSocket: client });
    }
    return json({ error: "Not found" }, 404);
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const attachment = socket.deserializeAttachment() as RoomPlayer | null;
    if (!attachment) return;
    let message: ClientMessage;
    try {
      message = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw)) as ClientMessage;
    } catch {
      socket.send(JSON.stringify({ type: "error", message: "Invalid message" }));
      return;
    }

    const room = await this.ctx.storage.get<RoomState>("room");
    if (!room) return;
    if (!message || typeof message !== "object" || typeof message.type !== "string") {
      socket.send(JSON.stringify({ type: "error", message: "Invalid message" }));
      return;
    }
    if (room.status === "finished" && message.type !== "rematch") return;
    const player = room.players.find((entry) => entry.playerId === attachment.playerId);
    if (!player) return;

    if (message.type === "move") {
      const game = new Chess(room.fen);
      if (game.turn() !== player.color) {
        socket.send(JSON.stringify({ type: "error", message: "Not your turn" }));
        return;
      }
      try {
        const move = game.move({
          from: message.from,
          to: message.to,
          promotion: message.promotion || "q"
        });
        room.fen = game.fen();
        room.moves.push(move.san);
        if (game.isGameOver()) {
          room.status = "finished";
          room.result = game.isCheckmate()
            ? (game.turn() === "w" ? "black-wins" : "white-wins")
            : "draw";
        }
        room.drawOfferBy = undefined;
      } catch {
        socket.send(JSON.stringify({ type: "error", message: "Illegal move" }));
        return;
      }
    } else if (message.type === "resign") {
      room.status = "finished";
      room.result = player.color === "w" ? "black-wins" : "white-wins";
    } else if (message.type === "draw-offer") {
      room.drawOfferBy = player.playerId;
    } else if (message.type === "draw-accept") {
      if (!room.drawOfferBy || room.drawOfferBy === player.playerId) {
        socket.send(JSON.stringify({ type: "error", message: "No opponent draw offer" }));
        return;
      }
      room.status = "finished";
      room.result = "draw";
    } else if (message.type === "rematch") {
      room.rematchVotes ??= [];
      if (!room.rematchVotes.includes(player.playerId)) room.rematchVotes.push(player.playerId);
      if (room.players.length === 2 && room.rematchVotes.length === 2) {
        room.fen = new Chess().fen();
        room.moves = [];
        room.status = "playing";
        room.result = undefined;
        room.drawOfferBy = undefined;
        room.rematchVotes = [];
      }
    } else {
      socket.send(JSON.stringify({ type: "error", message: "Unsupported action" }));
      return;
    }

    room.updatedAt = Date.now();
    await this.ctx.storage.put("room", room);
    await this.scheduleExpiry();
    this.broadcast({ type: "state", ...room });
  }

  webSocketClose(_socket: WebSocket): void {
    this.broadcast({ type: "player-disconnected" });
  }

  webSocketError(_socket: WebSocket): void {
    this.broadcast({ type: "player-disconnected" });
  }

  async alarm(): Promise<void> {
    const room = await this.ctx.storage.get<RoomState>("room");
    if (room && Date.now() - room.updatedAt >= 24 * 60 * 60 * 1000) {
      await this.ctx.storage.deleteAll();
    } else if (room) {
      await this.scheduleExpiry();
    }
  }

  private broadcast(message: unknown): void {
    const payload = JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.send(payload); } catch { /* disconnected socket */ }
    }
  }

  private async scheduleExpiry(): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
  }
}
