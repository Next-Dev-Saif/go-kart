import {
  CheckCircle2,
  Compass,
  Flag,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import type { TutorialHudState } from '../../../game/tutorial';
import { AbilityIcon, WeaponIcon } from '../../GameIcons';

interface TutorialRaceHudProps {
  tutorial: TutorialHudState;
  driftCharge: number;
  weaponThumbnails?: Record<string, string>;
  abilityThumbnails?: Record<string, string>;
  onSkipDrill: () => void;
  onExitToMenu: () => void;
  onStartRealRace: () => void;
}

const CATEGORY_LABEL = {
  mechanics: '01 MECHANICS',
  weapon: '02 WEAPONS',
  ability: '03 ABILITIES',
} as const;

/** Non-blocking in-race guided briefing overlay for the interactive Proving Ground mock race. */
export function TutorialRaceHud({
  tutorial,
  driftCharge,
  weaponThumbnails = {},
  abilityThumbnails = {},
  onSkipDrill,
  onExitToMenu,
  onStartRealRace,
}: TutorialRaceHudProps) {
  const { drill } = tutorial;
  const pct = Math.min(100, Math.round(((tutorial.drillIndex + 1) / tutorial.totalDrills) * 100));

  if (tutorial.completed) {
    return (
      <div className="mock-tutor-complete-wrap" role="region" aria-label="Proving ground complete">
        <div className="mock-tutor-complete">
          <div className="mock-tutor-complete-badge" aria-hidden="true">
            <Sparkles size={22} />
          </div>
          <span className="eyebrow">Proving Ground Cleared</span>
          <h2>Ready for the Grid</h2>
          <p>
            You practiced Drift Boost, all 8 Track Weapons, and all 8 Driver Abilities on the live
            circuit.
          </p>
          <div className="mock-tutor-complete-actions">
            <button type="button" className="action" onClick={onExitToMenu}>
              Explore Menu
            </button>
            <button type="button" className="action action--primary" onClick={onStartRealRace}>
              <Flag size={16} aria-hidden="true" />
              Start Real Race
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <section className="mock-tutor-card" aria-live="polite" aria-label="Guided mock race drill">
        <div className="mock-tutor-visual" aria-hidden="true">
          {drill.weaponId ? (
            <WeaponIcon
              id={drill.weaponId}
              thumbUrl={weaponThumbnails[drill.weaponId]}
              className="w-11 h-11"
            />
          ) : drill.abilityId ? (
            <AbilityIcon
              id={drill.abilityId}
              thumbUrl={abilityThumbnails[drill.abilityId]}
              className="w-11 h-11"
            />
          ) : (
            <Compass size={26} className="mock-tutor-compass" />
          )}
        </div>

        <div className="mock-tutor-body">
          <div className="mock-tutor-meta">
            <span className="mock-tutor-cat">
              {CATEGORY_LABEL[drill.category]}
              {drill.category !== 'mechanics' && ` · ${drill.categoryIndex}/${drill.categoryTotal}`}
            </span>
            <span className="mock-tutor-count">
              {tutorial.drillIndex + 1} / {tutorial.totalDrills}
            </span>
          </div>
          <h3>{drill.title}</h3>
          <p>{drill.instruction}</p>
        </div>

        <div className="mock-tutor-controls">
          <button
            type="button"
            className="mock-tutor-btn"
            onClick={onSkipDrill}
            aria-label="Skip to next training drill"
            title="Next drill"
          >
            <span>Next</span>
            <SkipForward size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="mock-tutor-btn is-exit"
            onClick={onExitToMenu}
            aria-label="Exit guided mock race"
            title="Exit guide"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="mock-tutor-progress" aria-hidden="true">
          <span style={{ transform: `scaleX(${pct / 100})` }} />
        </div>
      </section>

      <div
        className={`mock-tutor-cue ${tutorial.actionTriggered ? 'is-done' : ''}`}
        role="status"
        aria-live="polite"
      >
        {tutorial.actionTriggered ? (
          <>
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{tutorial.triggerBanner ?? 'Executed — Watch the effect!'}</span>
          </>
        ) : (
          <>
            <kbd>{drill.keyLabel}</kbd>
            <span>{drill.actionHint}</span>
            {drill.targetKind === 'drift' && (
              <i
                className="mock-tutor-drift-bar"
                style={{ '--charge': `${Math.min(100, Math.round((driftCharge / 0.72) * 100))}%` } as React.CSSProperties}
                aria-hidden="true"
              />
            )}
          </>
        )}
      </div>
    </>
  );
}
