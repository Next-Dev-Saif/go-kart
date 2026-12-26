import { useState } from 'react';
import { ChevronLeft, Flag, Users } from 'lucide-react';
import {
  CHARACTERS,
  EXHAUST_STYLES,
  PAINTS,
  SPOILER_STYLES,
  TRIM_STYLES,
  WHEEL_STYLES,
  computeKartStats,
  getCharacter,
  type KartCustomization,
} from '../game/catalog';
import { AbilityIcon } from './GameIcons';

type GarageTab = 'driver' | 'paint' | 'wheels' | 'spoiler' | 'exhaust' | 'trim';

interface GarageOverlayProps {
  customization: KartCustomization;
  kartThumbnails?: Record<string, string>;
  onChange: (next: KartCustomization) => void;
  onBack: () => void;
  onRaceOffline: () => void;
  onOpenMultiplayer: () => void;
}

const TABS: Array<{ id: GarageTab; label: string }> = [
  { id: 'driver', label: 'Driver' },
  { id: 'paint', label: 'Paint' },
  { id: 'wheels', label: 'Wheels' },
  { id: 'spoiler', label: 'Spoiler' },
  { id: 'exhaust', label: 'Exhaust' },
  { id: 'trim', label: 'Livery' },
];

export function GarageOverlay({
  customization,
  kartThumbnails = {},
  onChange,
  onBack,
  onRaceOffline,
  onOpenMultiplayer,
}: GarageOverlayProps) {
  const [tab, setTab] = useState<GarageTab>('driver');
  const activeChar = getCharacter(customization.characterId);
  const stats = computeKartStats(customization);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="hud-cut-sm flex items-center gap-1.5 bg-[#0e151d]/90 hover:bg-[#1a2430] border border-white/20 px-4 py-2.5 text-sm font-display font-bold tracking-wider uppercase text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>
          <div>
            <h1 className="font-display italic font-bold text-2xl sm:text-3xl tracking-wider uppercase text-white hud-stroke-sm leading-none">
              Pit Garage
            </h1>
            <p className="text-xs text-amber-200/90 mt-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
              Drag 3D view to inspect kart
            </p>
          </div>
        </div>

        {/* Selected Driver Ability & Stat Readout (compact top-right cluster) */}
        <div className="pointer-events-auto hud-cut bg-[#0b1118]/90 border border-white/15 p-3.5 w-[240px] sm:w-[270px] shadow-[0_10px_28px_rgba(0,0,0,0.5)]">
          <div className="flex items-center gap-3 pb-2.5 border-b border-white/10">
            <div
              className="w-10 h-10 flex items-center justify-center shrink-0 border border-white/20"
              style={{ backgroundColor: activeChar.suitColor }}
            >
              <AbilityIcon id={activeChar.abilityId} className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-base text-white leading-tight truncate">
                {activeChar.name}
              </div>
              <div className="text-[11px] font-semibold text-amber-400 truncate">
                {activeChar.abilityName}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-300 mt-2 leading-snug">{activeChar.abilityDesc}</p>

          <div className="mt-3 space-y-1.5">
            <StatBar label="Speed" value={stats.speedBar} color="#f59e0b" />
            <StatBar label="Accel" value={stats.accelBar} color="#38bdf8" />
            <StatBar label="Grip" value={stats.handlingBar} color="#22c55e" />
          </div>
        </div>
      </div>

      {/* Bottom Dock: All customization controls + Race CTAs (keeps center 3D kart unobstructed!) */}
      <div className="pointer-events-auto flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="hud-cut bg-[#0b1118]/94 border border-white/18 p-3 max-w-[880px] w-full shadow-[0_12px_32px_rgba(0,0,0,0.62)]">
          {/* Category Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-2 mb-2.5 border-b border-white/10">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 text-xs font-display font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-[#0b1118]'
                      : 'bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Active Option Strip */}
          {tab === 'driver' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-[290px] overflow-y-auto pr-0.5">
              {CHARACTERS.map((ch) => {
                const selected = customization.characterId === ch.id;
                const thumb = kartThumbnails[ch.id];
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...customization,
                        characterId: ch.id,
                        paintId: ch.defaultPaint,
                      })
                    }
                    className={`group text-left border overflow-hidden transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white/14 border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.3)]'
                        : 'bg-[#0e1520] border-white/12 hover:border-white/35'
                    }`}
                  >
                    <div
                      className="relative h-[58px] sm:h-[66px] w-full overflow-hidden border-b border-white/10 flex items-center justify-center"
                      style={{
                        background: `linear-gradient(135deg, #101722 0%, ${ch.suitColor}44 100%)`,
                      }}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={`${ch.name} kart`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center"
                        />
                      ) : (
                        <AbilityIcon id={ch.abilityId} className="w-7 h-7 opacity-80" />
                      )}
                      <span
                        className="absolute top-1 left-1 w-1.5 h-3.5 border border-white/35"
                        style={{ backgroundColor: ch.suitColor }}
                      />
                    </div>
                    <div className="px-2 py-1.5">
                      <div className="font-display font-bold text-xs sm:text-[13px] text-white leading-tight truncate">
                        {ch.name}
                      </div>
                      <div className="text-[10px] text-amber-300/90 mt-0.5 truncate">
                        {ch.abilityName}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'paint' && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {PAINTS.map((p) => {
                const selected = customization.paintId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChange({ ...customization, paintId: p.id })}
                    className={`p-2 border transition-colors cursor-pointer text-left ${
                      selected
                        ? 'bg-white/14 border-amber-400'
                        : 'bg-white/4 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex h-6 w-full mb-1.5 border border-black/30">
                      <div className="flex-1" style={{ backgroundColor: p.hex }} />
                      <div className="w-3" style={{ backgroundColor: p.secondaryHex }} />
                    </div>
                    <div className="text-[11px] font-semibold text-white truncate">{p.label}</div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'wheels' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {WHEEL_STYLES.map((w) => {
                const selected = customization.wheelStyle === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onChange({ ...customization, wheelStyle: w.id })}
                    className={`text-left p-2.5 border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white/14 border-amber-400'
                        : 'bg-white/4 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-display font-bold text-sm text-white truncate">{w.label}</div>
                    <div className="text-[11px] text-amber-300/90 mt-0.5">{w.statNote}</div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'spoiler' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SPOILER_STYLES.map((s) => {
                const selected = customization.spoilerStyle === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChange({ ...customization, spoilerStyle: s.id })}
                    className={`text-left p-2.5 border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white/14 border-amber-400'
                        : 'bg-white/4 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-display font-bold text-sm text-white truncate">{s.label}</div>
                    <div className="text-[11px] text-amber-300/90 mt-0.5">{s.statNote}</div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'exhaust' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {EXHAUST_STYLES.map((e) => {
                const selected = customization.exhaustStyle === e.id;
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onChange({ ...customization, exhaustStyle: e.id })}
                    className={`text-left p-2.5 border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white/14 border-amber-400'
                        : 'bg-white/4 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-display font-bold text-sm text-white truncate">{e.label}</div>
                    <div className="text-[11px] text-amber-300/90 mt-0.5">{e.statNote}</div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'trim' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TRIM_STYLES.map((t) => {
                const selected = customization.trimStyle === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChange({ ...customization, trimStyle: t.id })}
                    className={`text-left p-2.5 border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white/14 border-amber-400'
                        : 'bg-white/4 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-display font-bold text-sm text-white truncate">{t.label}</div>
                    <div className="text-[11px] text-amber-300/90 mt-0.5">{t.statNote}</div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex sm:flex-row lg:flex-col gap-2 shrink-0">
          <button
            type="button"
            data-start="true"
            onClick={onRaceOffline}
            className="hud-cut flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-[#0b1118] font-display italic font-bold text-lg uppercase tracking-wider px-7 py-3.5 shadow-[0_8px_24px_rgba(245,158,11,0.35)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Flag className="w-5 h-5" />
            Race Now
          </button>
          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="hud-cut-sm flex items-center justify-center gap-2 bg-[#0e151d]/92 hover:bg-[#1a2430] text-white border border-white/25 font-display font-bold text-sm uppercase tracking-wider px-6 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Users className="w-4 h-4 text-sky-400" />
            Online Lobby
          </button>
        </div>
      </div>
    </div>
  );
}

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] font-display uppercase tracking-wider text-slate-300 w-11">
        {label}
      </span>
      <div className="flex-1 h-2 bg-white/10 overflow-hidden">
        <div
          className="h-full transition-all duration-200"
          style={{ width: `${Math.max(12, Math.min(100, value))}%`, backgroundColor: color }}
        />
      </div>
      <span className="text-[11px] font-display font-bold tabular-nums text-white w-7 text-right">
        {value}
      </span>
    </div>
  );
}
