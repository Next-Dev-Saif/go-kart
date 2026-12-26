import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CUSTOMIZATION } from './catalog';
import {
  buildRankings,
  createRoom,
  generateRoomCode,
  joinRoom,
  leaveRoom,
  recordEventIdempotent,
  sanitizeDriverName,
  sanitizeRoomCode,
} from './protocol';

test('room lifecycle creates, joins idempotently, promotes host, and cleans up', () => {
  const code = generateRoomCode(new Set());
  assert.equal(code.length, 4);

  const room = createRoom(code, 'p1', '  Kira!  ', DEFAULT_CUSTOMIZATION);
  assert.equal(room.players.get('p1')?.name, 'Kira');
  assert.equal(room.hostId, 'p1');

  const j1 = joinRoom(room, 'p2', 'Bram', DEFAULT_CUSTOMIZATION);
  assert.equal(j1.ok, true);
  // Idempotent duplicate join
  const jDup = joinRoom(room, 'p2', 'Bram', DEFAULT_CUSTOMIZATION);
  assert.equal(jDup.ok, true);
  assert.equal(room.players.size, 2);

  // Host leaves -> p2 promoted to host
  const empty1 = leaveRoom(room, 'p1');
  assert.equal(empty1, false);
  assert.equal(room.hostId, 'p2');
  assert.equal(room.players.get('p2')?.isHost, true);

  // Last player leaves -> room marked empty
  const empty2 = leaveRoom(room, 'p2');
  assert.equal(empty2, true);
});

test('room rejects joins after capacity or during active race', () => {
  const room = createRoom('TEST', 'p1', 'One', DEFAULT_CUSTOMIZATION);
  assert.equal(joinRoom(room, 'p2', 'Two', DEFAULT_CUSTOMIZATION).ok, true);
  assert.equal(joinRoom(room, 'p3', 'Three', DEFAULT_CUSTOMIZATION).ok, true);
  assert.equal(joinRoom(room, 'p4', 'Four', DEFAULT_CUSTOMIZATION).ok, true);
  assert.equal(joinRoom(room, 'p5', 'Five', DEFAULT_CUSTOMIZATION).ok, false);

  room.phase = 'racing';
  assert.equal(joinRoom(room, 'p6', 'Six', DEFAULT_CUSTOMIZATION).ok, false);
});

test('idempotent event tracking and ranking sort work reliably', () => {
  const room = createRoom('RNK1', 'p1', 'One', DEFAULT_CUSTOMIZATION);
  joinRoom(room, 'p2', 'Two', DEFAULT_CUSTOMIZATION);
  assert.equal(recordEventIdempotent(room, 'ev-1'), true);
  assert.equal(recordEventIdempotent(room, 'ev-1'), false);

  room.players.get('p1')!.finishTime = 45.2;
  room.players.get('p2')!.finishTime = 41.8;
  const ranks = buildRankings(room);
  assert.equal(ranks[0].id, 'p2');
  assert.equal(ranks[0].rank, 1);
  assert.equal(ranks[1].id, 'p1');
  assert.equal(ranks[1].rank, 2);

  assert.equal(sanitizeDriverName('   '), 'Driver');
  assert.equal(sanitizeRoomCode('ab-12'), 'AB12');
});
