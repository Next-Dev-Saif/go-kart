import { gridDuration, LIGHTS_SECONDS } from './src/game/gridTiming.ts';
import http from 'node:http';
import { isGestureEvent } from './src/game/gestures.ts';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  buildRankings,
  createRoom,
  generateRoomCode,
  joinRoom,
  leaveRoom,
  recordEventIdempotent,
  sanitizeDriverName,
  sanitizeRoomCode,
  toRoomSnapshot,
  type ClientMessage,
  type ServerMessage,
  type ServerRoom,
} from './src/game/protocol.ts';
import { isValidMapId, newYearEdition, pickRandomMapId } from './src/game/maps.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

interface ClientConn {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  lastGestureAt: number;
}

const rooms = new Map<string, ServerRoom>();
const clients = new Map<string, ClientConn>();
const countdownTimers = new Map<string, ReturnType<typeof setInterval>>();

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(roomCode: string, msg: ServerMessage, exceptId?: string): void {
  const room = rooms.get(roomCode);
  if (!room) return;
  const payload = JSON.stringify(msg);
  for (const playerId of room.players.keys()) {
    if (exceptId && playerId === exceptId) continue;
    const conn = clients.get(playerId);
    if (conn && conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(payload);
    }
  }
}

function broadcastSnapshot(roomCode: string): void {
  const room = rooms.get(roomCode);
  if (!room) return;
  broadcast(roomCode, { type: 'room:snapshot', snapshot: toRoomSnapshot(room) });
}

function clearRoomCountdown(roomCode: string): void {
  const timer = countdownTimers.get(roomCode);
  if (timer) {
    clearInterval(timer);
    countdownTimers.delete(roomCode);
  }
}

function detachClientFromRoom(conn: ClientConn): void {
  if (!conn.roomCode) return;
  const code = conn.roomCode;
  conn.roomCode = null;
  const room = rooms.get(code);
  if (!room) return;
  const empty = leaveRoom(room, conn.id);
  if (empty) {
    clearRoomCountdown(code);
    rooms.delete(code);
  } else {
    broadcastSnapshot(code);
  }
}

function startRoomCountdown(room: ServerRoom): void {
  clearRoomCountdown(room.code);
  room.edition = newYearEdition();
  if (room.mapId === 'horizon' && !room.edition) {
    room.mapId = 'pinecrest';
    broadcastSnapshot(room.code);
    broadcast(room.code, { type: 'room:error', message: 'The New Year event ended. Pinecrest Pass is selected.' });
    return;
  }
  room.phase = 'countdown';
  room.countdownRemaining = gridDuration(room.players.size) + LIGHTS_SECONDS;
  const startAt = Date.now() + room.countdownRemaining * 1000;
  room.raceStartAt = startAt;
  room.mapId ??= pickRandomMapId();
  room.processedEvents.clear();
  for (const p of room.players.values()) {
    p.finished = false;
    p.finishTime = null;
  }
  broadcastSnapshot(room.code);
  broadcast(room.code, { type: 'race:countdown', seconds: room.countdownRemaining, startAt, mapId: room.mapId });

  const timer = setInterval(() => {
    if (!rooms.has(room.code)) {
      clearRoomCountdown(room.code);
      return;
    }
    room.countdownRemaining = Math.ceil((startAt - Date.now()) / 1000);
    if (room.countdownRemaining <= 0) {
      clearRoomCountdown(room.code);
      room.phase = 'racing';
      room.countdownRemaining = 0;
      broadcastSnapshot(room.code);
      broadcast(room.code, { type: 'race:go', startAt });
    } else {
      broadcast(room.code, {
        type: 'race:countdown',
        seconds: room.countdownRemaining,
        startAt,
        mapId: room.mapId ?? 'pinecrest',
      });
    }
  }, 1000);
  countdownTimers.set(room.code, timer);
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const playerId = randomUUID().slice(0, 12);
  const conn: ClientConn = { id: playerId, ws, roomCode: null, lastGestureAt: -Infinity };
  clients.set(playerId, conn);

  send(ws, { type: 'welcome', playerId });

  ws.on('message', (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(String(raw)) as ClientMessage;
    } catch {
      return;
    }

    // During the walk-up and lights the starting grid is immutable.
    if (typeof msg?.type !== 'string') return;
    if (msg.type.startsWith('race:') && (!conn.roomCode || rooms.get(conn.roomCode)?.phase !== 'racing')) return;
    switch (msg.type) {
      case 'room:create': {
        detachClientFromRoom(conn);
        const code = generateRoomCode(new Set(rooms.keys()));
        const room = createRoom(code, playerId, msg.name, msg.customization);
        if (isValidMapId(msg.mapId)) {
          room.mapId = msg.mapId === 'horizon' && !newYearEdition() ? 'pinecrest' : msg.mapId;
        }
        rooms.set(code, room);
        conn.roomCode = code;
        send(ws, { type: 'room:snapshot', snapshot: toRoomSnapshot(room) });
        break;
      }

      case 'room:join': {
        const code = sanitizeRoomCode(msg.code);
        const room = rooms.get(code);
        if (!room) {
          send(ws, { type: 'room:error', message: `Room "${code}" not found.` });
          return;
        }
        if (conn.roomCode && conn.roomCode !== code) {
          detachClientFromRoom(conn);
        }
        const res = joinRoom(room, playerId, msg.name, msg.customization);
        if (!res.ok) {
          send(ws, { type: 'room:error', message: res.reason });
          return;
        }
        conn.roomCode = code;
        broadcastSnapshot(code);
        break;
      }

      case 'room:update': {
        if (!conn.roomCode) return;
        const room = rooms.get(conn.roomCode);
        const player = room?.players.get(playerId);
        if (!room || !player) return;
        player.customization = msg.customization;
        if (msg.name) player.name = sanitizeDriverName(msg.name);
        broadcastSnapshot(room.code);
        break;
      }

      case 'room:ready': {
        if (!conn.roomCode) return;
        const room = rooms.get(conn.roomCode);
        const player = room?.players.get(playerId);
        if (!room || !player) return;
        player.ready = Boolean(msg.ready);
        broadcastSnapshot(room.code);
        break;
      }

      case 'room:course': {
        const room = conn.roomCode && rooms.get(conn.roomCode);
        if (!room || room.hostId !== playerId || room.phase !== 'lobby') return;
        if (msg.mapId !== undefined && !isValidMapId(msg.mapId)) return;
        if (msg.mapId === 'horizon' && !newYearEdition()) {
          send(ws, { type: 'room:error', message: 'Midnight Horizon is available Dec 26 – Jan 7 UTC.' });
          return;
        }
        room.mapId = msg.mapId;
        broadcastSnapshot(room.code);
        break;
      }

      case 'room:start': {
        if (!conn.roomCode) return;
        const room = rooms.get(conn.roomCode);
        if (!room || room.hostId !== playerId) return;
        if (room.phase !== 'lobby') return;
        startRoomCountdown(room);
        break;
      }

      case 'room:rematch': {
        if (!conn.roomCode) return;
        const room = rooms.get(conn.roomCode);
        if (!room || room.hostId !== playerId) return;
        clearRoomCountdown(room.code);
        room.phase = 'lobby';
        room.countdownRemaining = 0;
        room.raceStartAt = null;
        room.mapId = undefined;
        room.edition = undefined;
        for (const p of room.players.values()) {
          p.finished = false;
          p.finishTime = null;
          p.ready = true;
        }
        broadcastSnapshot(room.code);
        break;
      }

      case 'room:leave': {
        detachClientFromRoom(conn);
        send(ws, { type: 'room:left' });
        break;
      }

      case 'race:gesture': {
        const room = conn.roomCode ? rooms.get(conn.roomCode) : undefined;
        if (!room || room.phase !== 'racing' || !room.players.has(playerId)) return;
        if (!isGestureEvent(msg.event) || Date.now() - conn.lastGestureAt < 6500) return;
        const raceTime = (Date.now() - (room.raceStartAt ?? Date.now())) / 1000;
        if (Math.abs(msg.event.t - raceTime) > 3) return;
        conn.lastGestureAt = Date.now();
        broadcast(room.code, { type: 'race:gesture', event: { ...msg.event, racerId: playerId } }, playerId);
        break;
      }

      case 'race:state': {
        if (!conn.roomCode) return;
        const safeState = { ...msg.state, id: playerId };
        broadcast(conn.roomCode, { type: 'race:state', state: safeState }, playerId);
        break;
      }

      case 'race:event': {
        if (!conn.roomCode) return;
        const room = rooms.get(conn.roomCode);
        if (!room) return;
        if (!recordEventIdempotent(room, msg.event.eventId)) return;
        broadcast(conn.roomCode, {
          type: 'race:event',
          event: { ...msg.event, ownerId: playerId },
        });
        break;
      }

      case 'race:pickup': {
        if (!conn.roomCode) return;
        const respawnAt = Date.now() + 7500;
        broadcast(conn.roomCode, {
          type: 'race:pickup',
          crateIndex: msg.crateIndex,
          ownerId: playerId,
          respawnAt,
        });
        break;
      }

      case 'race:hit': {
        if (!conn.roomCode) return;
        const room = rooms.get(conn.roomCode);
        if (!room) return;
        if (!recordEventIdempotent(room, `hit:${msg.eventId}:${msg.targetId}`)) return;
        broadcast(conn.roomCode, {
          type: 'race:hit',
          targetId: msg.targetId,
          kind: msg.kind,
          eventId: msg.eventId,
          ownerId: playerId,
        });
        break;
      }

      case 'race:finish': {
        if (!conn.roomCode) return;
        const room = rooms.get(conn.roomCode);
        const player = room?.players.get(playerId);
        if (!room || !player || player.finished) return;
        const clampedTime = Math.max(5, Math.min(600, Number(msg.finishTime) || 0));
        player.finished = true;
        player.finishTime = clampedTime;
        broadcastSnapshot(room.code);

        const allDone = Array.from(room.players.values()).every((p) => p.finished);
        if (allDone) {
          room.phase = 'finished';
          broadcastSnapshot(room.code);
          broadcast(room.code, { type: 'race:finished', results: buildRankings(room) });
        }
        break;
      }
    }
  });

  ws.on('close', () => {
    detachClientFromRoom(conn);
    clients.delete(playerId);
  });
});

async function setupFrontend(): Promise<void> {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Apex Ridge server listening on http://localhost:${PORT}`);
  });
}

setupFrontend().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
