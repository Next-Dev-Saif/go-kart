import {
  AlertTriangle,
  Camera,
  Crosshair,
  Flame,
  Gauge,
  Ghost,
  Info,
  PackagePlus,
  Pause,
  RotateCcw,
  Shield,
  ShieldAlert,
  Skull,
  Snowflake,
  Sparkles,
  Timer,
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
import { AbilityBurst } from './AbilityBurst';
import { TutorialRaceHud } from './TutorialRaceHud';
import { Minimap } from '../../Minimap';
import { VoiceCalloutPill } from '../../core/VoiceCalloutPill';
import {
  AbilityChargeRing,
  CountdownGantryVector,
  PositionCrestVector,
  SectorChevronBar,
  TachometerGauge,
  WeaponReticleFrame,
} from '../../core/HudVectors';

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

function BannerToneBadge({ tone }: { tone: HudSnapshot['bannerTone'] }) {
  switch (tone) {
    case 'boost':
      return <Flame size={20} strokeWidth={2.3} aria-hidden="true" />;
    case 'warn':
      return <AlertTriangle size={20} strokeWidth={2.3} aria-hidden="true" />;
    case 'hit':
      return <ShieldAlert size={20} strokeWidth={2.3} aria-hidden="true" />;
    case 'info':
    default:
      return <Info size={20} strokeWidth={2.3} aria-hidden="true" />;
  }
}

const BANNER_TONE_LABEL: Record<HudSnapshot['bannerTone'], string> = {
  boost: 'BOOST',
  warn: 'CAUTION',
  hit: 'IMPACT',
  info: 'RACE STATUS',
};
function CombatActionIcon({ item }: { item: CombatFeedItem }) {
  if (item.outcome === 'blocked') return <Shield size={13} strokeWidth={2.5} />;
  if (item.outcome === 'phased') return <Ghost size={13} strokeWidth={2.4} />;
  if (item.outcome === 'fired') return <Crosshair size={13} strokeWidth={2.4} />;
  if (item.tone === 'hazard') return <AlertTriangle size={13} strokeWidth={2.4} />;
  return <Skull size={13} strokeWidth={2.4} />;
}

function CombatSourceIcon({
  source,
  weaponThumbnails,
  abilityThumbnails,
}: {
  source: CombatBroadcastSource;
  weaponThumbnails: Record<string, string>;
  abilityThumbnails: Record<string, string>;
}) {
  if (WEAPON_ICON_IDS.has(source as WeaponId)) {
    return <WeaponIcon id={source as WeaponId} thumbUrl={weaponThumbnails[source]} className="cf-svg-icon" />;
  }
  if (ABILITY_ICON_IDS.has(source as AbilityId)) {
    return <AbilityIcon id={source as AbilityId} thumbUrl={abilityThumbnails[source]} className="cf-svg-icon" />;
  }
  if (source === 'caltrop') {
    return <AbilityIcon id="cloakSpike" thumbUrl={abilityThumbnails.cloakSpike} className="cf-svg-icon" />;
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
  weaponThumbnails?: Record<string, string>;
  abilityThumbnails?: Record<string, string>;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onPause: () => void;
  onRestart: () => void;
  onTriggerAbility: () => void;
  onTriggerWeapon: () => void;
  onTutorialSkipDrill?: () => void;
  onTutorialExitToMenu?: () => void;
  onTutorialStartRealRace?: () => void;
}

/** Immersive vector telemetry HUD with authentic 3D weapon & ability renders. */
export function RaceHud({
  hud,
  characterId,
  weaponThumbnails = {},
  abilityThumbnails = {},
  onToggleMute,
  onCycleCamera,
  onPause,
  onRestart,
  onTriggerAbility,
  onTriggerWeapon,
  onTutorialSkipDrill,
  onTutorialExitToMenu,
  onTutorialStartRealRace,
}: RaceHudProps) {
  const activeDriverId = (hud.tutorial?.active && hud.tutorial.drill.characterId) || (characterId as CharacterId);
  const driver = getCharacter(activeDriverId);
  const item = hud.heldWeapon ? getWeapon(hud.heldWeapon) : null;
  const reveal = hud.pickupReveal ? getWeapon(hud.pickupReveal.weaponId) : null;
  const ready = hud.abilityCooldown <= 0.05;
  const urgent = hud.bannerTone === 'hit' || hud.bannerTone === 'warn';
  const racing = hud.mode === 'playing';
  const charge = Math.max(0, Math.min(1, 1 - hud.abilityCooldown / Math.max(1, hud.abilityMaxCooldown)));
  const driftReady = hud.driftCharge >= 0.72;

  return (
    <section className="race-hud" data-midnight={hud.currentMapId === 'horizon' && !!hud.edition} aria-label="Race instruments">
      {racing && hud.abilityCue && (
        <AbilityBurst key={hud.abilityCue.startedAt} cue={hud.abilityCue} time={hud.raceTime} abilityThumbnails={abilityThumbnails} />
      )}
      <div className="hud-topline">
        <div className="race-classification">
          <div className="classification-number">
            <strong>{String(hud.rank).padStart(2, '0')}</strong>
            <span>/{String(hud.totalRacers).padStart(2, '0')}</span>
          </div>
          <div className="classification-timing">
            <div className="classification-header-row">
              <span className="eyebrow">{MAPS[hud.currentMapId].name}</span>
              <PositionCrestVector />
            </div>
            <div className="classification-time-row">
              <Timer size={15} aria-hidden="true" />
              <time>{formatRaceTime(hud.raceTime, 2)}</time>
            </div>
            <div aria-label={`Course progress ${hud.progressPct}%`}>
              <SectorChevronBar progressPct={hud.progressPct} />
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
                      <CombatSourceIcon
                        source={entry.source}
                        weaponThumbnails={weaponThumbnails}
                        abilityThumbnails={abilityThumbnails}
                      />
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

      {!hud.tutorial?.active && (
        <div className="race-notifications" role="status" aria-live="polite" aria-atomic="true">
          {hud.mode === 'countdown' && (
            <div className="countdown-wrap">
              <CountdownGantryVector active={!hud.countdown} />
              <span className="countdown-numeral">{hud.countdown || 'GO'}</span>
            </div>
          )}
          {racing && reveal && !hud.abilityCue && !(urgent && hud.bannerText) && (
            <div className="hud-ribbon hud-ribbon--pickup">
              <div className="hud-ribbon-badge">
                <WeaponIcon id={reveal.id} thumbUrl={weaponThumbnails[reveal.id]} className="hud-ribbon-glyph" />
              </div>
              <div className="hud-ribbon-copy">
                <span>ITEM ACQUIRED</span>
                <strong>{reveal.name}</strong>
              </div>
              <kbd>SPACE</kbd>
            </div>
          )}
          {racing && hud.bannerText && (urgent || (!hud.abilityCue && !reveal)) && (
            <div className={`hud-ribbon hud-ribbon--${hud.bannerTone}`}>
              <div className="hud-ribbon-badge">
                <span className="hud-ribbon-glyph">
                  <BannerToneBadge tone={hud.bannerTone} />
                </span>
              </div>
              <div className="hud-ribbon-copy">
                <span>{BANNER_TONE_LABEL[hud.bannerTone]}</span>
                <strong>{hud.bannerText}</strong>
              </div>
            </div>
          )}
          {hud.driverReaction && !hud.abilityCue && (
            <span className="driver-reaction" aria-label="Driver reaction">
              <Flame size={15} aria-hidden="true" />
              {hud.driverReaction}
            </span>
          )}
          {racing && hud.voiceCallout && <VoiceCalloutPill callout={hud.voiceCallout} />}
        </div>
      )}

      {racing && hud.tutorial?.active && onTutorialSkipDrill && onTutorialExitToMenu && onTutorialStartRealRace && (
        <TutorialRaceHud
          tutorial={hud.tutorial}
          driftCharge={hud.driftCharge}
          weaponThumbnails={weaponThumbnails}
          abilityThumbnails={abilityThumbnails}
          onSkipDrill={onTutorialSkipDrill}
          onExitToMenu={onTutorialExitToMenu}
          onStartRealRace={onTutorialStartRealRace}
        />
      )}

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
            <div className="slot-symbol-wrap">
              <AbilityChargeRing charge={charge} ready={ready} active={!!hud.abilityActiveLabel} />
              <div className="slot-symbol">
                <AbilityIcon
                  id={driver.abilityId}
                  thumbUrl={abilityThumbnails[driver.abilityId]}
                  className="w-8 h-8"
                />
              </div>
            </div>
            <div className="slot-content">
              <small>
                <span>{hud.abilityActiveLabel ? 'ACTIVE' : ready ? 'READY' : `${hud.abilityCooldown.toFixed(1)}s`}</span>
                <kbd>E</kbd>
              </small>
              <strong>{driver.abilityName}</strong>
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
            <div className="slot-symbol-wrap">
              <WeaponReticleFrame loaded={!!item} />
              <div className="slot-symbol">
                {item ? (
                  <WeaponIcon id={item.id} thumbUrl={weaponThumbnails[item.id]} className="w-8 h-8" />
                ) : (
                  <span className="empty-slot" aria-hidden="true">
                    <PackagePlus size={17} />
                  </span>
                )}
              </div>
            </div>
            <div className="slot-content">
              <small>
                <span>{item ? item.role : 'ITEM'}</span>
                <kbd>SPACE</kbd>
              </small>
              <strong>{item?.name ?? 'Empty'}</strong>
            </div>
          </button>
        </div>

        <div className={`speed-instrument ${hud.boosting ? 'is-boosting' : ''}`}>
          <div className="speed-telemetry-wing">
            <span className={`boost-pill ${hud.boosting ? '' : 'is-standby'}`}>
              {hud.boosting ? <Flame size={11} aria-hidden="true" /> : <Gauge size={11} aria-hidden="true" />}
              {hud.boosting ? 'BOOST' : 'DRIVE'}
            </span>
            <div className="drift-readout">
              <div className="drift-readout-head">
                <span>DRIFT</span>
                <strong>{driftReady ? <Sparkles size={11} aria-hidden="true" /> : 'Z'}</strong>
              </div>
              <div className="drift-readout-bar">
                <i style={{ transform: `scaleX(${Math.min(1, hud.driftCharge / 0.72)})` }} />
              </div>
            </div>
          </div>

          <div className="speed-gauge-shell">
            <TachometerGauge
              speedKmh={hud.speedKmh}
              boosting={hud.boosting}
              driftCharge={hud.driftCharge}
            />
            <div className="speed-gauge-center">
              <strong>{hud.speedKmh.toString().padStart(3, '0')}</strong>
              <span className="speed-unit">KM/H</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
