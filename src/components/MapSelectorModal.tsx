import { ArrowUpRight, Check } from 'lucide-react';
import { MAP_LIST, type MapId } from '../game/maps';
import { Modal } from './core/Modal';

interface MapSelectorModalProps {
  selectedMapId: MapId;
  onSelect: (mapId: MapId) => void;
  onSelectAndRace: (mapId: MapId) => void;
  onClose: () => void;
}

/** Minimalist track selector modal with visual course cards and direct race launch. */
export function MapSelectorModal({
  selectedMapId,
  onSelect,
  onSelectAndRace,
  onClose,
}: MapSelectorModalProps) {
  return (
    <Modal title="Select Track" eyebrow="COURSES" onClose={onClose} wide>
      <div className="track-archive">
        {MAP_LIST.map((map) => (
          <article key={map.id} className={`track-entry ${selectedMapId === map.id ? 'is-selected' : ''}`}>
            <button
              type="button"
              className="track-select"
              aria-pressed={selectedMapId === map.id}
              onClick={() => onSelect(map.id)}
            >
              <div className="track-entry-image">
                <img src={map.bannerUrl} alt="" width={400} height={132} draggable={false} />
                <span className="lobby-course-badge" style={{ borderColor: map.accentHex }}>
                  {map.badgeText}
                </span>
                {selectedMapId === map.id && (
                  <span className="track-checked" aria-hidden="true">
                    <Check size={16} />
                  </span>
                )}
              </div>
              <div className="track-caption">
                <span className="eyebrow">
                  {map.difficulty} · {map.lengthLabel}
                </span>
                <h3>{map.name}</h3>
                <p>{map.subtitle}</p>
              </div>
            </button>
            <div className="track-entry-footer">
              <p>{map.hazardSummary}</p>
              <button
                type="button"
                className="action action--primary"
                data-map-race={map.id}
                onClick={() => onSelectAndRace(map.id)}
                aria-label={`Race ${map.name}`}
              >
                Race
                <ArrowUpRight size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </Modal>
  );
}
