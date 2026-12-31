import type { KartCustomization, WeaponId, AbilityId } from './catalog';
import type { CombatHitKind } from './crash';
import type { MapId } from './maps';
import type { GestureEvent } from './gestures';

export type RoomPhase = 'lobby' | 'countdown' | 'racing' | 'finished';

export interface PlayerLobbyInfo {
  id: string;
  name: string;
  ready: boolean;
  isHost: boolean;
  customization: KartCustomization;
  slotIndex: number;
  finished: boolean;
  finishTime: number | null;
}

export interface RoomSnapshot {
  code: string;
  phase: RoomPhase;
  hostId: string;
  players: PlayerLobbyInfo[];
  countdownRemaining: number;
  raceStartAt: number | null;
  mapId?: MapId;
  edition?: number;
}

export interface RacerSyncState {
  id: string;
  s: number;
  lat: number;
  speed: number;
  steer: number;
  headingOffset: number;
  crash?: import('./crash').Crash | null;
  spinTimer: number;
  boostTimer: number;
  shieldTimer: number;
  phaseTimer: number;
  empTimer: number;
  finished: boolean;
  finishTime: number | null;
}

export interface WorldHazardEvent {
  eventId: string;
  kind: 'oil' | 'rocket' | 'shock' | 'ice' | 'mine' | 'sonic' | 'ability' | 'sawblade' | 'caltrop' | 'napalm' | 'mortar';
  ownerId: string;
  weaponId?: WeaponId;
  abilityId?: AbilityId;
  s: number;
  lat: number;
  targetId?: string;
  cruiseAlt?: number;
  cruiseSpeed?: number;
}

export type ClientMessage =
  | { type: 'room:course'; mapId?: MapId }
  | { type: 'room:create'; mapId?: MapId; name: string; customization: KartCustomization }
  | { type: 'room:join'; code: string; name: string; customization: KartCustomization }
  | { type: 'room:update'; customization: KartCustomization; name?: string }
  | { type: 'room:ready'; ready: boolean }
  | { type: 'room:start' }
  | { type: 'room:leave' }
  | { type: 'room:rematch' }
  | { type: 'race:gesture'; event: GestureEvent }
  | { type: 'race:state'; state: RacerSyncState }
  | { type: 'race:event'; event: WorldHazardEvent }
  | { type: 'race:pickup'; crateIndex: number }
  | { type: 'race:hit'; targetId: string; kind: CombatHitKind; eventId: string }
  | { type: 'race:finish'; finishTime: number };

export type ServerMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'room:snapshot'; snapshot: RoomSnapshot }
  | { type: 'room:error'; message: string }
  | { type: 'room:left' }
  | { type: 'race:countdown'; seconds: number; startAt: number; mapId: MapId }
  | { type: 'race:go'; startAt: number }
  | { type: 'race:gesture'; event: GestureEvent }
  | { type: 'race:state'; state: RacerSyncState }
  | { type: 'race:event'; event: WorldHazardEvent }
  | { type: 'race:pickup'; crateIndex: number; ownerId: string; respawnAt: number }
  | { type: 'race:hit'; targetId: string; kind: CombatHitKind; eventId: string; ownerId: string }
  | { type: 'race:finished'; results: Array<{ id: string; name: string; finishTime: number | null; rank: number }> };

export interface ServerRoom {
  code: string;
  phase: RoomPhase;
  hostId: string;
  players: Map<string, PlayerLobbyInfo>;
  countdownRemaining: number;
  raceStartAt: number | null;
  mapId?: MapId;
  edition?: number;
  processedEvents: Set<string>;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(existing: Set<string>, rand: () => number = Math.random): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return 'APEX';
}

export function sanitizeDriverName(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Driver';
}

export function sanitizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function createRoom(
  code: string,
  hostId: string,
  hostName: string,
  customization: KartCustomization,
): ServerRoom {
  const room: ServerRoom = {
    code,
    phase: 'lobby',
    hostId,
    players: new Map(),
    countdownRemaining: 0,
    raceStartAt: null,
    processedEvents: new Set(),
  };
  room.players.set(hostId, {
    id: hostId,
    name: sanitizeDriverName(hostName),
    ready: true,
    isHost: true,
    customization,
    slotIndex: 0,
    finished: false,
    finishTime: null,
  });
  return room;
}

export function joinRoom(
  room: ServerRoom,
  playerId: string,
  name: string,
  customization: KartCustomization,
  maxPlayers = 4,
): { ok: true } | { ok: false; reason: string } {
  // Idempotent guard if player already exists
  if (room.players.has(playerId)) {
    return { ok: true };
  }
  if (room.phase !== 'lobby') {
    return { ok: false, reason: 'Race already in progress.' };
  }
  if (room.players.size >= maxPlayers) {
    return { ok: false, reason: 'Room is full (4/4).' };
  }
  const usedSlots = new Set(Array.from(room.players.values()).map((p) => p.slotIndex));
  let slotIndex = 0;
  while (usedSlots.has(slotIndex) && slotIndex < maxPlayers) slotIndex++;

  room.players.set(playerId, {
    id: playerId,
    name: sanitizeDriverName(name),
    ready: true,
    isHost: false,
    customization,
    slotIndex,
    finished: false,
    finishTime: null,
  });
  return { ok: true };
}

export function leaveRoom(room: ServerRoom, playerId: string): boolean {
  if (!room.players.has(playerId)) return false;
  room.players.delete(playerId);
  if (room.players.size === 0) return true; // empty room can be deleted

  if (room.hostId === playerId) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.isHost = true;
      nextHost.ready = true;
    }
  }
  return false;
}

export function recordEventIdempotent(room: ServerRoom, eventId: string): boolean {
  if (room.processedEvents.has(eventId)) return false;
  room.processedEvents.add(eventId);
  if (room.processedEvents.size > 400) {
    const first = room.processedEvents.values().next().value;
    if (first) room.processedEvents.delete(first);
  }
  return true;
}

export function toRoomSnapshot(room: ServerRoom): RoomSnapshot {
  return {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    countdownRemaining: room.countdownRemaining,
    raceStartAt: room.raceStartAt,
    mapId: room.mapId,
    edition: room.edition,
    players: Array.from(room.players.values()).sort((a, b) => a.slotIndex - b.slotIndex),
  };
}

export function buildRankings(room: ServerRoom) {
  const list = Array.from(room.players.values());
  list.sort((a, b) => {
    if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
    if (a.finishTime !== null) return -1;
    if (b.finishTime !== null) return 1;
    return a.slotIndex - b.slotIndex;
  });
  return list.map((p, i) => ({
    id: p.id,
    name: p.name,
    finishTime: p.finishTime,
    rank: i + 1,
  }));
}
