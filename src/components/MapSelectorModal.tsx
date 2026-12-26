import { Check, Flag, Map as MapIcon, X } from 'lucide-react';
import { MAP_LIST, type MapId } from '../game/maps';

interface MapSelectorModalProps {
  selectedMapId: MapId;
  onSelect: (mapId: MapId) => void;
  onSelectAndRace: (mapId: MapId) => void;
  onClose: () => void;
}

export function MapSelectorModal({
  selectedMapId,
  onSelect,
  onSelectAndRace,
  onClose,
}: MapSelectorModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select Race Track"
    >
      <div className="hud-cut w-full max-w-[820px] bg-[#0b1118]/98 border border-white/22 p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.82)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 pb-4 mb-4 border-b border-white/12">
          <div className="flex items-center gap-2.5">
            <MapIcon className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display italic font-bold text-2xl sm:text-3xl uppercase tracking-wider text-white leading-none">
                Select Track
              </h2>
              <p className="text-[11px] font-display uppercase tracking-[0.16em] text-slate-400 mt-1">
                All courses · 4.4 KM downhill · Multiplayer picks randomly
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close track selector"
            className="w-9 h-9 flex items-center justify-center bg-white/8 hover:bg-white/16 border border-white/15 text-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2x2 Track Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {MAP_LIST.map((map) => {
            const active = map.id === selectedMapId;
            return (
              <div
                key={map.id}
                onClick={() => onSelect(map.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(map.id);
                  }
                }}
                className={`group relative overflow-hidden border transition-all cursor-pointer flex flex-col ${
                  active
                    ? 'border-2 bg-[#141e2b]'
                    : 'border border-white/15 bg-[#0f1722] hover:border-white/40'
                }`}
                style={{
                  borderColor: active ? map.accentHex : undefined,
                }}
              >
                {/* Banner Image */}
                <div className="relative h-32 w-full overflow-hidden bg-[#0a0f16]">
                  <img
                    src={map.bannerUrl}
                    alt={map.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    draggable={false}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0f1722] via-[#0f1722]/25 to-transparent" />

                  {/* Corner Badges */}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span
                      className="px-2 py-0.5 text-[10px] font-display font-bold uppercase tracking-widest text-[#090d14]"
                      style={{ backgroundColor: map.accentHex }}
                    >
                      {map.badgeText}
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-display font-bold uppercase tracking-wider bg-black/70 text-white border border-white/20 tabular-nums">
                      {map.lengthLabel}
                    </span>
                  </div>

                  {active && (
                    <div
                      className="absolute top-2.5 right-2.5 w-6 h-6 flex items-center justify-center text-[#090d14]"
                      style={{ backgroundColor: map.accentHex }}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                    </div>
                  )}

                  <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2">
                    <div>
                      <div className="font-display italic font-bold text-xl uppercase tracking-wider text-white leading-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                        {map.name}
                      </div>
                      <div className="text-[11px] font-medium text-slate-200/90 mt-0.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                        {map.subtitle}
                      </div>
                    </div>
                    <span className="text-[10px] font-display uppercase tracking-wider text-slate-300 bg-black/60 px-1.5 py-0.5 border border-white/15">
                      {map.difficulty}
                    </span>
                  </div>
                </div>

                {/* Details + Quick Race */}
                <div className="p-3 flex items-center justify-between gap-3">
                  <p className="text-[11px] text-slate-300 leading-snug line-clamp-2 flex-1">
                    {map.hazardSummary}
                  </p>
                  <button
                    type="button"
                    data-map-race={map.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectAndRace(map.id);
                    }}
                    className="hud-cut-sm shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-xs font-display font-bold uppercase tracking-wider text-[#090d14] transition-opacity hover:opacity-90 cursor-pointer"
                    style={{ backgroundColor: map.accentHex }}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Race
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
