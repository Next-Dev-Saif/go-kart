import {
  AlertTriangle,
  Camera,
  Crosshair,
  Flame,
  Ghost,
  Pause,
  RotateCcw,
  Shield,
  Skull,
  Snowflake,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { getCharacter, getWeapon, type AbilityId, type CharacterId, type WeaponId } from '../../../game/catalog';
import type { CombatBroadcastSource, CombatFeedItem } from '../../../game/combatFeed';
import type { HudSnapshot } from '../../../game/GameEngine';
import { MAPS } from '../../../game/maps';
import { formatRaceTime } from '../../../utils/raceFormat';
import { AbilityIcon, WeaponIcon } from '../../GameIcons';
import { Minimap } from '../../Minimap';
import { VoiceCalloutPill } from '../../core/VoiceCalloutPill';

const WEAPON_ICON_IDS = new Set<WeaponId>([
  'rocket',
  'oil',
  'shock',
  'ice',
  'mine',
  'turbo',
  'sonic',
  'repair',
]);

const ABILITY_ICON_IDS = new Set<AbilityId>([
  'gatling',
  'ramPlow',
  'sawblade',
  'cloakSpike',
  'harpoon',
  'napalm',
  'mortar',
  'cryoNova',
]);

function CombatActionIcon({ item }: { item: CombatFeedItem }) {
  if (item.outcome === 'blocked') return <Shield size={13} strokeWidth={2.5} />;
  if (item.outcome === 'phased') return <Ghost size={13} strokeWidth={2.4} />;
  if (item.outcome === 'fired') return <Crosshair size={13} strokeWidth={2.4} />;
  if (item.tone === 'hazard') return <AlertTriangle size={13} strokeWidth={2.4} />;
  return <Skull size={13} strokeWidth={2.4} />;
}

function CombatSourceIcon({ source }: { source: CombatBroadcastSource }) {
  if (WEAPON_ICON_IDS.has(source as WeaponId)) {
    return <WeaponIcon id={source as WeaponId} className="cf-svg-icon" />;
  }
  if (ABILITY_ICON_IDS.has(source as AbilityId)) {
    return <AbilityIcon id={source as AbilityId} className="cf-svg-icon" />;
  }
  if (source === 'caltrop') {
    return <AbilityIcon id="cloakSpike" className="cf-svg-icon" />;
  }
  if (source === 'iceBoulder' || source === 'blackIce') {
    return <Snowflake size={14} strokeWidth={2.4} />;
  }
  if (source === 'volcanoRock' || source === 'lavaGeyser' || source === 'duneBoulder') {
    return <Flame size={14} strokeWidth={2.4} />;
  }
  if (source === 'emp' || source === 'laserGate' || source === 'cyberPylon' || source === 'skyMine') {
    return <Zap size={14} strokeWidth={2.4} />;
  }
  if (source === 'gustRing' || source === 'dustDevil') {
    return <AlertTriangle size={14} strokeWidth={2.4} />;
  }
  return <Shield size={14} strokeWidth={2.4} />;
}

export interface RaceHudProps {
  hud: HudSnapshot;
  characterId: string;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onPause: () => void;
  onRestart: () => void;
  onTriggerAbility: () => void;
  onTriggerWeapon: () => void;
}

/** Minimalist frosted-glass telemetry perimeter leaving the racing line clear. */
export function RaceHud({
  hud,
  characterId,
  onToggleMute,
  onCycleCamera,
  onPause,
  onRestart,
  onTriggerAbility,
  onTriggerWeapon,
}: RaceHudProps) {
  const driver = getCharacter(characterId as CharacterId);
  const item = hud.heldWeapon ? getWeapon(hud.heldWeapon) : null;
  const reveal = hud.pickupReveal ? getWeapon(hud.pickupReveal.weaponId) : null;
  const ready = hud.abilityCooldown <= 0.05;
  const racing = hud.mode === 'playing';
  const charge = Math.max(0, Math.min(1, 1 - hud.abilityCooldown / Math.max(1, hud.abilityMaxCooldown)));

  return (
    <section className="race-hud" aria-label="Race instruments">
      <div className="hud-topline">
        <div className="race-classification">
          <div className="classification-number">
            <strong>{String(hud.rank).padStart(2, '0')}</strong>
            <span>/{String(hud.totalRacers).padStart(2, '0')}</span>
          </div>
          <div className="classification-timing">
            <span className="eyebrow">{MAPS[hud.currentMapId].name}</span>
            <time>{formatRaceTime(hud.raceTime, 2)}</time>
            <div className="course-progress" aria-label={`Course progress ${hud.progressPct}%`}>
              <span style={{ transform: `scaleX(${hud.progressPct / 100})` }} />
            </div>
          </div>
        </div>

        <div className="hud-utilities">
          <div className="utility-bar" role="toolbar" aria-label="Race actions">
            <button
              type="button"
              className="icon-button"
              onClick={onCycleCamera}
              aria-label={`Switch camera, current view ${hud.cameraStyle}`}
              title="Camera (C)"
            >
              <Camera size={18} />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={onToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              title="Audio (M)"
            >
              {hud.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            {!hud.isMultiplayer && (
              <button
                type="button"
                className="icon-button"
                onClick={onRestart}
                aria-label="Restart race"
                title="Restart (R)"
              >
                <RotateCcw size={18} />
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              onClick={onPause}
              aria-label="Pause game"
              title="Pause (Esc)"
            >
              <Pause size={18} />
            </button>
          </div>
          <div className="hud-minimap">
            <Minimap racers={hud.minimapRacers} />
          </div>
          {racing && hud.combatFeed.length > 0 && (
            <ul className="combat-feed" aria-label="Weapon and crash broadcast feed">
              {hud.combatFeed.map((entry) => {
                const summary = [entry.attackerName, entry.verb, entry.victimName, entry.weaponLabel]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <li
                    key={entry.id}
                    className={`combat-feed-item combat-feed-item--${entry.tone}${entry.involvesPlayer ? ' is-player' : ''}`}
                    aria-label={summary}
                    title={summary}
                  >
                    {entry.attackerName && (
                      <strong className="cf-attacker">{entry.attackerName}</strong>
                    )}
                    <span className="cf-action-badge" aria-hidden="true">
                      <CombatActionIcon item={entry} />
                    </span>
                    <span className="cf-source-badge" aria-hidden="true">
                      <CombatSourceIcon source={entry.source} />
                    </span>
                    {entry.victimName && (
                      <strong className="cf-victim">{entry.victimName}</strong>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="race-notifications" role="status" aria-live="polite" aria-atomic="true">
        {hud.mode === 'countdown' && <span className="countdown-numeral">{hud.countdown || 'GO'}</span>}
        {racing && reveal && (
          <div className="pickup-notice">
            <WeaponIcon id={reveal.id} className="w-7 h-7" />
            <span>
              <small>ITEM ACQUIRED</small>
              {reveal.name}
            </span>
            <kbd>SPACE</kbd>
          </div>
        )}
        {racing && hud.bannerText && !reveal && (
          <div className={`race-event race-event--${hud.bannerTone}`}>{hud.bannerText}</div>
        )}
        {hud.driverReaction && (
          <span className="driver-reaction" aria-label="Driver reaction">
            {hud.driverReaction}
          </span>
        )}
        {racing && hud.voiceCallout && <VoiceCalloutPill callout={hud.voiceCallout} />}
      </div>

      <div className="hud-bottomline">
        <div className="loadout-rack">
          <button
            type="button"
            className={`loadout-slot ${ready ? 'is-ready' : ''}`}
            onClick={onTriggerAbility}
            disabled={!racing || !ready || !!hud.abilityActiveLabel}
            aria-label={`${driver.abilityName}: ${
              hud.abilityActiveLabel
                ? 'active'
                : ready
                  ? 'ready'
                  : `${hud.abilityCooldown.toFixed(1)} seconds remaining`
            }`}
          >
            <div className="slot-symbol">
              <AbilityIcon id={driver.abilityId} className="w-7 h-7" />
            </div>
            <div className="slot-content">
              <small>
                <span>ABILITY</span>
                <kbd>E</kbd>
              </small>
              <strong>{driver.abilityName}</strong>
              <span className="slot-state">
                {hud.abilityActiveLabel ? 'ACTIVE' : ready ? 'READY' : `${hud.abilityCooldown.toFixed(1)}s`}
              </span>
            </div>
            <span className="slot-charge" style={{ transform: `scaleX(${charge})` }} />
          </button>

          <button
            type="button"
            className={`loadout-slot ${item ? 'is-loaded' : ''}`}
            onClick={onTriggerWeapon}
            disabled={!racing || !item}
            aria-label={item ? `Use ${item.name}` : 'Item slot empty, grab crate'}
          >
            <div className="slot-symbol">
              {item ? <WeaponIcon id={item.id} className="w-7 h-7" /> : <span className="empty-slot" aria-hidden="true">+</span>}
            </div>
            <div className="slot-content">
              <small>
                <span>ITEM</span>
                <kbd>SPACE</kbd>
              </small>
              <strong>{item?.name ?? 'Empty'}</strong>
              <span className="slot-state">{item?.role ?? 'GRAB CRATE'}</span>
            </div>
          </button>
        </div>

        <div className={`speed-instrument ${hud.boosting ? 'is-boosting' : ''}`}>
          <div className="speed-readout">
            <strong>{hud.speedKmh.toString().padStart(3, '0')}</strong>
            <div className="speed-meta">
              <span className="speed-unit">KM/H</span>
              {hud.boosting && <span className="boost-pill">BOOST</span>}
            </div>
          </div>
          <div className="speed-scale" aria-hidden="true">
            {Array.from({ length: 16 }, (_, i) => (
              <i key={i} className={(hud.speedKmh / 230) * 16 > i ? 'lit' : ''} />
            ))}
          </div>
          <div className="drift-readout">
            <span>DRIFT</span>
            <div>
              <i style={{ transform: `scaleX(${Math.min(1, hud.driftCharge / 0.72)})` }} />
            </div>
            <span>{hud.driftCharge >= 0.72 ? 'READY' : 'Z'}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
