import { TACTICS, lifetime, getCharacter, type Tactic } from './catalog.ts';
import type { TacticEvent, Decision } from './tactics';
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
  round?: import('./attackRounds').Round;
  latVel?: number;
  action?: TacticEvent;
  flight?: import('./combatFlight').FlightEvent;
  kind: 'round' | 'tactic' | 'flight' | 'oil' | 'rocket' | 'shock' | 'ice' | 'mine' | 'sonic' | 'ability' | 'sawblade' | 'caltrop' | 'napalm' | 'mortar';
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
  tactics: Map<string, { shot: TacticEvent; since: number; hits: Set<string> }>;
  missiles: Map<string, { owner: string; target?: string; at: number }>;
  flights: Map<string, { owner: string; banked?: boolean; move: import('./catalog').CombatMove; at: number; s: number; lat: number }>;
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
    tactics: new Map(),
    missiles: new Map(),
    flights: new Map(),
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
  for (const [id, field] of room.tactics) if (field.shot.ownerId === playerId) room.tactics.delete(id);
  for (const [id, rocket] of room.missiles) if (rocket.owner === playerId) room.missiles.delete(id);
  for (const [id, shot] of room.flights) if (shot.owner === playerId) room.flights.delete(id);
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

/** Validate launch ownership and phase ordering before relaying client-simulated shots.
 * Only the room can produce an interception, so a simultaneous salvo spends one escort. */
export function acceptFlight(room: ServerRoom, playerId: string, event: WorldHazardEvent, now: number): boolean {
  const f = event.flight;
  if (!f || room.phase !== 'racing' || !room.players.has(playerId) || room.players.get(playerId)?.finished ||
      typeof f.attackId !== 'string' || f.attackId.length > 120 ||
      !f.attackId.startsWith((f.move === 'railReturn' ? 'ab-' : 'wp-') + playerId + '-') ||
      event.eventId !== f.attackId + '-' + f.phase ||
      ![event.lat, event.s, f.at, f.aim].every(Number.isFinite) || Math.abs(f.aim) > 8 ||
      Math.abs(event.lat) > 9 || Math.abs(f.at - now) > 3) return false;
  for (const [key, shot] of room.flights) {
    if (now - shot.at > 5) room.flights.delete(key);
  }
  if (f.phase === 'launch') {
    if (!['interceptor', 'railReturn', 'skipDisc'].includes(f.move) || room.flights.has(f.attackId)) return false;
    if (f.move === 'interceptor') {
      for (const [key, shot] of room.flights) {
        if (shot.owner === playerId && shot.move === 'interceptor') room.flights.delete(key);
      }
    }
    room.flights.set(f.attackId, { owner: playerId, move: f.move, at: now, s: event.s, lat: event.lat });
    return true;
  }
  const shot = room.flights.get(f.attackId);
  if (!shot || shot.owner !== playerId || shot.move !== f.move) return false;
  if (f.phase === 'skip') return f.move === 'skipDisc';
  if (f.phase === 'bank') {
    if (f.move !== 'railReturn' || shot.banked) return false;
    shot.banked = true;
    return true;
  }
  if (f.phase === 'contact') {
    if (f.move !== 'skipDisc' || !event.targetId || event.targetId === playerId || !room.players.has(event.targetId)) return false;
  } else if (f.phase !== 'expire' && !(f.phase === 'catch' && f.move === 'railReturn')) return false;
  room.flights.delete(f.attackId);
  return true;
}

/** Consume the escort before publishing a hit. The target's latest pose places the spark. */
export function interceptMissile(room: ServerRoom, targetId: string, missileId: string, now: number): WorldHazardEvent | undefined {
  for (const [attackId, shot] of room.flights) {
    if (shot.owner !== targetId || shot.move !== 'interceptor' || now - shot.at >= 4) continue;
    room.flights.delete(attackId);
    return {
      eventId: attackId + '-intercept', kind: 'flight', ownerId: targetId,
      s: shot.s, lat: shot.lat,
      flight: { attackId, move: 'interceptor', phase: 'intercept', at: now, aim: 0, missileId },
    };
  }
}

const phases: Record<Tactic, Decision[]> = {
  snare: ['drag'], smoke: [], nitro: [], pitDrone: ['break'], airCannon: ['push', 'clear'],
  burst: ['pulse', 'drag', 'clear'], convoy: [], plate: [], sling: ['boost', 'break'],
  gates: ['drag', 'boost'], frost: ['slip'], salvo: ['pulse', 'drag'], markLane: ['miss'],
};

/** Contacts are simulated by the launcher. The room checks ownership, phase and one contact per kart. */
export function acceptTactic(room: ServerRoom, playerId: string, event: WorldHazardEvent, now: number) {
  const a = event.action;
  const player = room.players.get(playerId);
  if (!a || !player || room.phase !== 'racing' || a.ownerId !== playerId ||
      typeof a.id !== 'string' || a.id.length > 120 || typeof a.move !== 'string' ||
      !Object.prototype.hasOwnProperty.call(phases, a.move) || typeof a.phase !== 'string' ||
      ![a.s, a.lat, a.aim, a.at].every(Number.isFinite) || Math.abs(a.lat) > 9 || Math.abs(a.s) > 1e5 ||
      Math.abs(a.aim) > (a.move === 'burst' ? 3 : 1) || Math.abs(a.at - now) > 3 ||
      (a.targetId !== undefined && !room.players.has(a.targetId)) ||
      (a.reference !== undefined && typeof a.reference !== 'string') ||
      event.eventId !== [a.id, a.phase, a.targetId, a.reference, a.aim].join(':')) return false;
  for (const [id, field] of room.tactics) {
    if (now - field.since > lifetime[field.shot.move] + .6) room.tactics.delete(id);
  }
  if (a.phase === 'launch') {
    if (player.finished || a.reference !== undefined || room.tactics.has(a.id)) return false;
    const slot = TACTICS[a.move];
    if (a.id.startsWith('ab-' + playerId + '-')) {
      if (slot !== getCharacter(player.customization.characterId).abilityId) return false;
    } else if (!a.id.startsWith('wp-' + playerId + '-' + slot + '-') ||
        !['oil', 'mine', 'repair', 'sonic', 'turbo', 'rocket'].includes(slot)) return false;
    if (a.move === 'markLane') {
      const rocket = room.missiles.get(a.id);
      if (!rocket || rocket.owner !== playerId || !a.targetId || rocket.target !== a.targetId) return false;
    }
    if (a.move === 'plate') {
      for (const { shot } of room.tactics.values()) {
        if (shot.ownerId === playerId && shot.move === 'plate') return false;
      }
    }
    room.tactics.set(a.id, { shot: { ...a }, since: now, hits: new Set() });
    return true;
  }
  const field = room.tactics.get(a.id);
  if (!field || field.shot.ownerId !== playerId || field.shot.move !== a.move ||
      !phases[a.move].includes(a.phase) || a.at < field.shot.at || a.at - field.shot.at > lifetime[a.move] + .5) return false;
  if (a.phase === 'clear') {
    const other = a.reference && room.tactics.get(a.reference)?.shot;
    if (!other || (other.move !== 'snare' && !(a.move === 'airCannon' && other.move === 'smoke')) ||
        Math.abs(other.s - field.shot.s) > 90) return false;
    room.tactics.delete(other.id);
    return true;
  }
  if (a.reference !== undefined) return false;
  if (a.phase === 'miss') {
    if (field.shot.targetId !== a.targetId) return false;
    room.missiles.delete(a.id);
  } else if (a.phase === 'pulse') {
    const pulse = 'pulse-' + a.aim;
    if (field.hits.has(pulse)) return false;
    field.hits.add(pulse);
  } else if (a.phase !== 'break') {
    if (!a.targetId || field.hits.has(a.targetId) || (a.move === 'sling' && a.targetId !== playerId)) return false;
    field.hits.add(a.targetId);
  }
  if (['miss', 'break'].includes(a.phase) || a.move === 'snare' || a.move === 'sling') room.tactics.delete(a.id);
  return true;
}

export function deflectProjectile(room: ServerRoom, target: string, projectile: string, now: number): WorldHazardEvent | undefined {
  for (const [id, { shot, since }] of room.tactics) {
    if (shot.ownerId !== target || shot.move !== 'plate' || now - since >= lifetime.plate) continue;
    room.tactics.delete(id);
    return { kind: 'tactic', eventId: id + '-deflect', ownerId: target, s: shot.s + 2, lat: shot.lat,
      action: { ...shot, phase: 'deflect', s: shot.s + 2, at: now, reference: projectile } };
  }
}

export function validRound(shot: WorldHazardEvent, player: string) {
  const r = shot.round;
  return !!r && typeof r.kind === 'string' && ['ice','mine','oil','gatling'].includes(r.kind) &&
    typeof shot.eventId === 'string' && shot.eventId.length <= 120 &&
    shot.eventId.startsWith('wp-' + player + '-' + r.kind + '-') &&
    [shot.s, shot.lat, r.endS, r.endLat].every(Number.isFinite) &&
    Math.abs(shot.lat) <= 9 && Math.abs(r.endLat) <= 9 && Math.abs(shot.s) <= 10000 &&
    Math.abs(r.endS - shot.s) <= 90 && Math.abs(r.endLat - shot.lat) <= 5;
}

