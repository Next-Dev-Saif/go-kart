import type { CSSProperties } from 'react';
import { ArrowUpRight, Check } from 'lucide-react';
import { availableMaps, trackBadge, type MapId } from '../game/maps';
import { Modal } from './core/Modal';

interface MapSelectorModalProps {
  selectedMapId: MapId;
  mapThumbnails?: Record<string, string>;
  onSelect: (mapId: MapId) => void;
  onSelectAndRace: (mapId: MapId) => void;
  onClose: () => void;
}

/** Track selector modal with authentic 3D WebGL course renders and alpha-black scrims. */
export function MapSelectorModal({
  selectedMapId,
  mapThumbnails = {},
  onSelect,
  onSelectAndRace,
  onClose,
}: MapSelectorModalProps) {
  return (
    <Modal title="Select Track" eyebrow="COURSES" onClose={onClose} wide>
      <div className="track-archive">
        {availableMaps().map((map, idx) => (
          <article
            key={map.id}
            className={`track-entry ${selectedMapId === map.id ? 'is-selected' : ''}`}
            style={{ '--stagger': idx } as CSSProperties}
          >
            <img src={mapThumbnails[map.id] ?? map.bannerUrl} alt="" className="card-bg-media" width={480} height={270} draggable={false} />
            <span className="card-bg-scrim" aria-hidden="true" />
            <button
              type="button"
              className="track-select"
              aria-pressed={selectedMapId === map.id}
              onClick={() => onSelect(map.id)}
            >
              <div className="track-entry-image">
                <span className="lobby-course-badge" style={{ borderColor: map.accentHex }}>
                  {trackBadge(map)}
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
