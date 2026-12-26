import type { RacerEntity } from './physics';
import { sampleTrack } from './trackMath';
import { chooseGesture, gestureSeed, isGestureEvent, type GestureEvent } from './gestures';
import { RACE_TUNING } from './raceTuning';

/** Bounded cosmetic event timeline, shared by live animation and replay evaluation. */
export class DriverDirector {
  readonly events: GestureEvent[] = [];
  private state = new Map<string, { lastAt: number; rank: number; hit?: boolean }>();

  reset(): void { this.events.length = 0; this.state.clear(); }

  accept(event: GestureEvent): boolean {
    if (!isGestureEvent(event) || this.events.some(e => e.racerId === event.racerId && e.t === event.t)) return false;
    this.events.push(event);
    if (this.events.length > RACE_TUNING.maxGestures) this.events.shift();
    this.state.set(event.racerId, { lastAt: event.t, rank: this.state.get(event.racerId)?.rank ?? 1 });
    return true;
  }

  update(racer: RacerEntity, racers: RacerEntity[], time: number): GestureEvent | null {
    const previous = this.state.get(racer.id) ?? { lastAt: -10, rank: racer.rank };
    if (racer.hitFlashTimer > 0) previous.hit = true;
    const kind = chooseGesture({
      racerId: racer.id, time, lastAt: previous.lastAt, steer: racer.steer,
      curvature: sampleTrack(racer.s).curvature, speed: racer.speed,
      recovering: racer.spinTimer > 0 || racer.flipTimer > 0,
      hit: !!previous.hit,
      finished: racer.finished,
      overtook: racer.rank < previous.rank,
      rivalNearby: racers.some(r => r.id !== racer.id && Math.abs(r.s - racer.s) < 14 && Math.abs(r.lat - racer.lat) < 6),
    });
    this.state.set(racer.id, { ...previous, rank: racer.rank });
    if (!kind) return null;
    const event: GestureEvent = { racerId: racer.id, kind, t: time,
      duration: RACE_TUNING.gestureDuration, seed: gestureSeed(racer.id) };
    return this.accept(event) ? event : null;
  }

  /** Search by time rather than a mutable cursor so backward seeks remain correct. */
  static active(events: readonly GestureEvent[], id: string, time: number): GestureEvent | undefined {
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      if (e.racerId === id && time >= e.t && time < e.t + e.duration) return e;
    }
    return undefined;
  }
}
