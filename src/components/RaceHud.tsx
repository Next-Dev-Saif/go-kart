import { Camera, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { getCharacter, getWeapon } from '../game/catalog';
import type { HudSnapshot } from '../game/GameEngine';
import { AbilityIcon, WeaponIcon } from './GameIcons';
import { Minimap } from './Minimap';

interface RaceHudProps {
  hud: HudSnapshot;
  characterId: string;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onPause: () => void;
  onRestart: () => void;
  onTriggerAbility: () => void;
  onTriggerWeapon: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

function ordinal(n: number): string {
  if (n === 1) return 'ST';
  if (n === 2) return 'ND';
  if (n === 3) return 'RD';
  return 'TH';
}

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
  const charDef = getCharacter(
    characterId as 'kira' | 'bram' | 'niko' | 'sora' | 'tessa' | 'dax' | 'mila' | 'reno',
  );
  const weaponDef = hud.heldWeapon ? getWeapon(hud.heldWeapon) : null;
  const revealDef = hud.pickupReveal ? getWeapon(hud.pickupReveal.weaponId) : null;
  const abilityReady = hud.abilityCooldown <= 0.05;
  const abilityPct = abilityReady
    ? 100
    : Math.max(0, Math.min(100, ((hud.abilityMaxCooldown - hud.abilityCooldown) / hud.abilityMaxCooldown) * 100));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-5">
      {/* Top Perimeter Clusters */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Position, Race Time, Downhill Progress */}
        <div className="hud-cut bg-[#0b1118]/86 border border-white/15 px-4 py-2.5 shadow-[0_8px_22px_rgba(0,0,0,0.45)] min-w-[168px]">
          <div className="flex items-baseline gap-2">
            <span className="font-display italic font-bold text-4xl sm:text-5xl text-amber-400 tabular-nums leading-none hud-stroke-sm">
              {hud.rank}
              <span className="text-lg align-top ml-0.5 text-white">{ordinal(hud.rank)}</span>
            </span>
            <span className="font-display font-bold text-sm text-slate-300 tabular-nums">
              / {hud.totalRacers}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 mt-1.5 pt-1.5 border-t border-white/10 text-xs font-display tabular-nums">
            <span className="text-white font-semibold">{formatTime(hud.raceTime)}</span>
            <span className="text-sky-300 font-bold">{hud.progressPct}%</span>
          </div>
        </div>

        {/* Top-Right: Compact utility icon buttons + Minimap */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              aria-label="Switch camera view"
              title="Camera (C)"
              className="w-9 h-9 flex items-center justify-center bg-[#0b1118]/86 hover:bg-[#1a2430] border border-white/18 text-slate-200 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              title="Mute (M)"
              className="w-9 h-9 flex items-center justify-center bg-[#0b1118]/86 hover:bg-[#1a2430] border border-white/18 text-slate-200 cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            {!hud.isMultiplayer && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                aria-label="Restart race"
                title="Restart (R)"
                className="w-9 h-9 flex items-center justify-center bg-[#0b1118]/86 hover:bg-[#1a2430] border border-white/18 text-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause game"
              title="Pause (Esc)"
              className="w-9 h-9 flex items-center justify-center bg-[#0b1118]/86 hover:bg-[#1a2430] border border-white/18 text-slate-200 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
          <div className="hidden sm:block">
            <Minimap racers={hud.minimapRacers} />
          </div>
          {revealDef && hud.mode === 'playing' && (
            <div
              className="hud-cut bg-[#0b1118]/96 border-2 px-3.5 py-2.5 flex items-center gap-3 shadow-[0_12px_30px_rgba(0,0,0,0.72)] max-w-[264px]"
              style={{ borderColor: revealDef.color }}
            >
              <div
                className="hud-cut-sm w-12 h-12 flex items-center justify-center bg-[#060a10] border border-white/25 shrink-0"
                style={{
                  boxShadow: `inset 0 0 14px ${revealDef.color}55, 0 0 12px ${revealDef.color}44`,
                }}
              >
                <WeaponIcon id={revealDef.id} className="w-9 h-9" />
              </div>
              <div className="text-left min-w-0">
                <div
                  className="font-display font-bold text-[10px] uppercase tracking-[0.16em]"
                  style={{ color: revealDef.color }}
                >
                  Picked Up · [Space]
                </div>
                <div className="font-display italic font-bold text-base uppercase tracking-wide text-white leading-tight truncate">
                  {revealDef.name}
                </div>
                <div className="text-[10px] font-medium text-slate-300 truncate">{revealDef.role}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center Countdown / Transient Event Callout (unobstructed center for player kart) */}
      <div className="flex flex-col items-center justify-center gap-3 my-auto">
        {hud.mode === 'countdown' && hud.countdown > 0 && (
          <div className="font-display italic font-bold text-8xl sm:text-9xl text-amber-400 hud-stroke-text leading-none">
            {hud.countdown}
          </div>
        )}
        {hud.bannerText && hud.mode !== 'countdown' && (
          <div
            className={`font-display italic font-bold text-2xl sm:text-3xl tracking-wider uppercase hud-stroke-sm ${
              hud.bannerTone === 'hit'
                ? 'text-red-400'
                : hud.bannerTone === 'boost'
                  ? 'text-amber-300'
                  : hud.bannerTone === 'warn'
                    ? 'text-purple-300'
                    : 'text-sky-300'
            }`}
          >
            {hud.bannerText}
          </div>
        )}
      </div>

      {/* Bottom Perimeter Clusters */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Character Ability Socket */}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onTriggerAbility();
          }}
          className={`pointer-events-auto hud-cut bg-[#0b1118]/88 border px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
            abilityReady
              ? 'border-amber-400 shadow-[0_6px_18px_rgba(245,158,11,0.3)]'
              : 'border-white/15 opacity-90'
          }`}
        >
          <div
            className="w-11 h-11 flex items-center justify-center shrink-0 border border-white/25"
            style={{ backgroundColor: abilityReady ? charDef.suitColor : '#1e293b' }}
          >
            <AbilityIcon id={charDef.abilityId} className="w-7 h-7" />
          </div>
          <div className="min-w-[106px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-bold text-[11px] uppercase tracking-wider text-amber-400">
                [E] Ability
              </span>
              <span className="font-display font-bold text-xs tabular-nums text-white">
                {hud.abilityActiveLabel
                  ? 'ACTIVE'
                  : abilityReady
                    ? 'READY'
                    : `${hud.abilityCooldown.toFixed(1)}s`}
              </span>
            </div>
            <div className="text-xs font-semibold text-white truncate mt-0.5">
              {charDef.abilityName}
            </div>
            <div className="h-1.5 w-full bg-white/12 mt-1.5 overflow-hidden">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${abilityPct}%`,
                  backgroundColor: abilityReady ? charDef.accentColor : '#64748b',
                }}
              />
            </div>
          </div>
        </button>

        {/* Bottom-Right: Weapon Socket + Arcade Speedometer */}
        <div className="flex items-end gap-2.5">
          {/* Weapon Socket */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTriggerWeapon();
            }}
            className={`pointer-events-auto hud-cut bg-[#0b1118]/90 border px-3 py-2.5 flex items-center gap-2.5 text-left cursor-pointer transition-colors ${
              weaponDef ? 'shadow-[0_6px_20px_rgba(0,0,0,0.5)]' : 'border-white/15 opacity-82'
            }`}
            style={weaponDef ? { borderColor: weaponDef.color } : undefined}
          >
            <div
              className="hud-cut-sm w-12 h-12 flex items-center justify-center bg-[#060a10] border border-white/20 shrink-0"
              style={
                weaponDef
                  ? { boxShadow: `inset 0 0 14px ${weaponDef.color}55, 0 0 10px ${weaponDef.color}33` }
                  : undefined
              }
            >
              {weaponDef ? (
                <WeaponIcon id={weaponDef.id} className="w-9 h-9" />
              ) : (
                <span className="text-[10px] font-display text-slate-500 uppercase">Empty</span>
              )}
            </div>
            <div className="min-w-[84px] sm:min-w-[104px]">
              <div
                className="font-display font-bold text-[10px] uppercase tracking-wider"
                style={{ color: weaponDef ? weaponDef.color : '#7dd3fc' }}
              >
                [SPACE] Item
              </div>
              <div className="text-xs font-bold text-white truncate">
                {weaponDef ? weaponDef.name : 'Grab Crate'}
              </div>
              <div className="hidden sm:block text-[10px] text-slate-300 truncate">
                {weaponDef ? weaponDef.role : 'Road Spawns'}
              </div>
            </div>
          </button>

          {/* Slanted Speedometer */}
          <div className="hud-cut bg-[#0b1118]/88 border border-white/18 px-4 py-2 text-right min-w-[126px] shadow-[0_8px_22px_rgba(0,0,0,0.45)]">
            <div className="flex items-baseline justify-end gap-1.5">
              <span className="font-display font-bold text-[9px] uppercase tracking-widest text-emerald-400">
                AUTO
              </span>
              <span className="font-display italic font-bold text-4xl sm:text-5xl text-white tabular-nums leading-none hud-stroke-sm">
                {hud.speedKmh}
              </span>
            </div>
            <div className="flex items-center justify-end gap-1.5 mt-1">
              <div className="flex-1 h-1.5 bg-white/12 overflow-hidden">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${Math.min(100, (hud.speedKmh / 230) * 100)}%`,
                    backgroundColor: hud.speedKmh > 185 ? '#ef4444' : '#f59e0b',
                  }}
                />
              </div>
              <span className="font-display font-bold text-[10px] uppercase tracking-wider text-slate-300">
                KM/H
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
