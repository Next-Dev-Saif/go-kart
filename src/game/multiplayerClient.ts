import type { KartCustomization } from './catalog';
import type { CombatHitKind } from './crash';
import type { MapId } from './maps';
import type { GestureEvent } from './gestures';
import type {
  ClientMessage,
  RacerSyncState,
  RoomSnapshot,
  ServerMessage,
  WorldHazardEvent,
} from './protocol';

export interface MultiplayerCallbacks {
  onGesture?: (event: GestureEvent) => void;
  onWelcome?: (playerId: string) => void;
  onSnapshot?: (snapshot: RoomSnapshot) => void;
  onError?: (message: string) => void;
  onLeft?: () => void;
  onCountdown?: (seconds: number, startAt: number, mapId: MapId) => void;
  onGo?: (startAt: number) => void;
  onRemoteState?: (state: RacerSyncState) => void;
  onHazardEvent?: (event: WorldHazardEvent) => void;
  onCratePickup?: (crateIndex: number, ownerId: string, respawnAt: number) => void;
  onHit?: (targetId: string, kind: CombatHitKind, eventId: string, ownerId: string) => void;
  onRaceFinished?: (results: Array<{ id: string; name: string; finishTime: number | null; rank: number }>) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks = {};
  public playerId: string | null = null;
  public connected = false;
  private destroyed = false;
  private reconnectTimer: number | null = null;
  private pending: ClientMessage[] = [];

  setCallbacks(cb: MultiplayerCallbacks): void {
    this.callbacks = cb;
  }

  connect(): void {
    if (this.destroyed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.callbacks.onConnectionChange?.(true);
      while (this.pending.length > 0 && ws.readyState === WebSocket.OPEN) {
        const msg = this.pending.shift()!;
        ws.send(JSON.stringify(msg));
      }
    };

    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMessage;
      } catch {
        return;
      }
      switch (msg.type) {
        case 'welcome':
          this.playerId = msg.playerId;
          this.callbacks.onWelcome?.(msg.playerId);
          break;
        case 'room:snapshot':
          this.callbacks.onSnapshot?.(msg.snapshot);
          break;
        case 'room:error':
          this.callbacks.onError?.(msg.message);
          break;
        case 'room:left':
          this.callbacks.onLeft?.();
          break;
        case 'race:countdown':
          this.callbacks.onCountdown?.(msg.seconds, msg.startAt, msg.mapId);
          break;
        case 'race:go':
          this.callbacks.onGo?.(msg.startAt);
          break;
        case 'race:gesture':
          this.callbacks.onGesture?.(msg.event);
          break;
        case 'race:state':
          this.callbacks.onRemoteState?.(msg.state);
          break;
        case 'race:event':
          this.callbacks.onHazardEvent?.(msg.event);
          break;
        case 'race:pickup':
          this.callbacks.onCratePickup?.(msg.crateIndex, msg.ownerId, msg.respawnAt);
          break;
        case 'race:hit':
          this.callbacks.onHit?.(msg.targetId, msg.kind, msg.eventId, msg.ownerId);
          break;
        case 'race:finished':
          this.callbacks.onRaceFinished?.(msg.results);
          break;
      }
    };

    ws.onclose = () => {
      this.connected = false;
      this.callbacks.onConnectionChange?.(false);
      this.ws = null;
      if (!this.destroyed) {
        this.reconnectTimer = window.setTimeout(() => this.connect(), 2200);
      }
    };

    ws.onerror = () => {
      // close event handles reconnect
    };
  }

  send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else if (msg.type !== 'race:state' && msg.type !== 'race:gesture') {
      // Buffer non-high-frequency lobby/event messages until open
      this.pending.push(msg);
      this.connect();
    }
  }

  createRoom(name: string, customization: KartCustomization, mapId?: MapId): void {
    this.send({ type: 'room:create', name, customization, mapId });
  }

  joinRoom(code: string, name: string, customization: KartCustomization): void {
    this.send({ type: 'room:join', code, name, customization });
  }

  updateCustomization(customization: KartCustomization, name?: string): void {
    this.send({ type: 'room:update', customization, name });
  }

  setRoomCourse(mapId?: MapId): void {
    this.send({ type: 'room:course', mapId });
  }

  startRace(): void {
    this.send({ type: 'room:start' });
  }

  leaveRoom(): void {
    this.send({ type: 'room:leave' });
  }

  rematch(): void {
    this.send({ type: 'room:rematch' });
  }

  destroy(): void {
    this.destroyed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
