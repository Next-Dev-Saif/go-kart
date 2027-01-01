import type * as THREE from 'three';
import type { Tactic } from './catalog';
import { applyDiscDrag, type RacerEntity } from './physics';
import { FINISH_S } from './trackMath';
import type { ProceduralTexturePack } from './textures';
import { TacticalVisuals } from './tacticalVisuals';
import { TacticalField, clampLane, launchPosition, lifetime, type TacticEvent } from './tactics';

type Hooks = {
  send: (event: TacticEvent) => void;
  feedback: (event: TacticEvent, owner: RacerEntity, target?: RacerEntity, blocked?: boolean) => void;
  warn: (text: string) => void;
};

function boost(racer: RacerEntity, duration: number, power: number) {
  racer.boostTimer = Math.max(racer.boostTimer, duration);
  racer.boostPower = power;
  racer.speed += power * .55;
}

/** Drives transient combat actors from the race clock. Only the launcher's client
 * emits decisions. Replay mode consumes events and leaves the pose stream intact. */
export class TacticRunner extends TacticalField {
  private visuals: TacticalVisuals;
  constructor(scene: THREE.Scene, textures: ProceduralTexturePack, private hooks: Hooks) {
    super();
    this.visuals = new TacticalVisuals(scene, textures);
  }

  launch(owner: RacerEntity, move: Tactic, id: string, now: number, target?: RacerEntity) {
    const event: TacticEvent = { ...launchPosition(owner, move), id, move, phase: 'launch',
      ownerId: owner.id, at: now, targetId: target?.id };
    this.hooks.send(event);
  }

  release(owner: RacerEntity, now: number) {
    const sling = this.find(owner.id, 'sling');
    if (!sling || owner.crash || now - sling.shot.at < .45) return false;
    this.hooks.send({ ...sling.shot, phase: 'boost', targetId: owner.id, at: now,
      aim: Math.sign(owner.steer) || sling.shot.aim });
    return true;
  }

  remove(id: string) {
    this.visuals.remove(id);
    this.active.delete(id);
  }

  /** A plate protects the front only. Contact with a wire or a gate never spends it. */
  deflect(racer: RacerEntity, now: number, projectileId: string) {
    const plate = this.find(racer.id, 'plate');
    if (!plate || racer.crash || now - plate.shot.at >= lifetime.plate) return false;
    this.hooks.send({ ...plate.shot, phase: 'deflect', reference: projectileId, at: now, s: racer.s + 2, lat: racer.lat });
    return true;
  }

  apply(event: TacticEvent, racers: RacerEntity[], playback: boolean, seeking = false) {
    const { move, id, phase, targetId } = event;
    const owner = racers.find(r => r.id === event.ownerId);
    if (!owner) return;
    const target = racers.find(r => r.id === targetId);
    let blocked = false;
    if (phase === 'launch') {
      if (move !== 'nitro') {
        if (move === 'pitDrone' || move === 'plate') {
          const prior = this.find(owner.id, move);
          if (prior) this.remove(prior.shot.id);
        }
        this.active.set(id, { shot: { ...event }, hits: new Set(), previous: 0, shots: 0 });
        this.visuals.add(event);
      }
      if (!playback && move === 'pitDrone') {
        const clean = !(owner.discDrag || owner.frostGrip || owner.spinTimer || owner.empFlashTimer);
        owner.discDrag = owner.frostGrip = owner.spinTimer = owner.empFlashTimer = 0;
        owner.cleanseTimer = clean ? 3 : 0;
      }
      if (!playback && move === 'nitro') boost(owner, 1.05, 14);
    } else if (phase === 'pulse') {
      const field = this.active.get(id);
      if (field) field.shot.targetId = targetId;
    } else if (phase === 'clear' && event.reference) {
      this.remove(event.reference);
    } else if (phase === 'break' || phase === 'miss' || phase === 'deflect') {
      this.remove(id);
      if (phase === 'deflect') {
        if (!playback) boost(owner, .8, 10);
        const arc = { ...event, id: id + '-arc' };
        this.active.set(arc.id, { shot: arc, hits: new Set(), previous: 0, shots: 0 });
        this.visuals.add(arc);
      }
    } else if (target) {
      if (move === 'snare' || move === 'sling') this.remove(id);
      if (!playback && !target.finished) {
        if (phase === 'boost') {
          if (move === 'sling') {
            boost(target, 1.3, 15);
            target.latVel += event.aim * 6;
          } else boost(target, .65, 8);
        } else if (phase === 'push') {
          blocked = !!(target.crash || target.invulnTimer || target.shieldTimer || this.find(target.id, 'plate'));
          if (!blocked) {
            target.lat = clampLane(target.lat + event.aim * .72, .55);
            target.latVel = Math.max(-10, Math.min(10, target.latVel + event.aim * 8));
            if (Math.abs(target.lat) >= 6.1 && target.lat * target.latVel > 0) target.latVel = 0;
          }
        } else if (phase === 'slip' || phase === 'drag') {
          if (phase === 'slip') {
            blocked = !!(target.cleanseTimer || target.shieldTimer || target.invulnTimer || target.crash);
            if (target.cleanseTimer) target.cleanseTimer = 0;
            if (!blocked) target.frostGrip = 1.25;
          } else blocked = applyDiscDrag(target) !== 'hit';
          if (!blocked && owner !== target) owner.hitsLanded++;
        }
      }
    }
    if (!seeking) this.hooks.feedback(event, owner, target, blocked);
  }

  update(now: number, racers: RacerEntity[], playback: boolean, airborne: boolean,
         camera: THREE.Vector3, reduced: boolean) {
    for (const [id, field] of this.active) {
      const { shot } = field;
      const { move } = shot;
      const owner = racers.find(r => r.id === shot.ownerId);
      const target = racers.find(r => r.id === shot.targetId);
      const age = Math.max(0, now - shot.at);
      if (!owner || shot.s >= FINISH_S || (owner.finished && move !== 'snare' && move !== 'gates')) {
        this.remove(id);
        continue;
      }
      if (!playback && (owner.isPlayer || owner.isAI)) {
        if (move === 'pitDrone' && !owner.cleanseTimer) {
          this.hooks.send({ ...shot, phase: 'break', at: now });
          continue;
        }
        this.step(field, now, owner, racers, (phase, victim, reference, aim) => {
          this.hooks.send({ ...shot, phase, targetId: victim?.id, at: now, reference, aim: aim ?? shot.aim });
        });
      }
      if (!this.active.has(id)) continue;
      if (age >= (shot.phase === 'deflect' ? .58 : lifetime[move])) {
        this.remove(id);
        continue;
      }
      if (move === 'salvo' && !field.warned && !playback) {
        const player = racers.find(r => r.isPlayer);
        if (player && owner !== player && Math.abs(player.s - shot.s - 54) < 58) {
          this.hooks.warn(shot.aim > 0 ? 'SALVO · LEFT OPEN' : 'SALVO · RIGHT OPEN');
          field.warned = true;
        }
      }
      this.visuals.draw(shot, age, owner, target, airborne ? .9 : 0, camera, reduced);
    }
  }

  clear() {
    this.active.clear();
    this.visuals.clear();
  }

  dispose() {
    this.clear();
    this.visuals.dispose();
  }
}
