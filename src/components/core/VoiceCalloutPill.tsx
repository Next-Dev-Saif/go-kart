import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Radio } from 'lucide-react';
import type { HudSnapshot } from '../../game/GameEngine';

interface VoiceCalloutPillProps {
  callout: NonNullable<HudSnapshot['voiceCallout']>;
}

function DirectionIcon({ direction }: { direction: 'left' | 'right' | 'ahead' | 'behind' }) {
  switch (direction) {
    case 'left':
      return <ChevronLeft size={14} strokeWidth={2.6} />;
    case 'right':
      return <ChevronRight size={14} strokeWidth={2.6} />;
    case 'ahead':
      return <ChevronUp size={14} strokeWidth={2.6} />;
    case 'behind':
      return <ChevronDown size={14} strokeWidth={2.6} />;
  }
}

/** Shared character voice subtitle pill with Lucide spatial direction cue for rivals. */
export function VoiceCalloutPill({ callout }: VoiceCalloutPillProps) {
  return (
    <div className={`voice-callout ${callout.isPlayer ? 'is-player' : ''}`}>
      <Radio size={14} aria-hidden="true" />
      <strong>
        {!callout.isPlayer && callout.direction && (
          <span className="voice-callout-dir" aria-hidden="true">
            <DirectionIcon direction={callout.direction} />
          </span>
        )}
        {callout.isPlayer ? callout.racerName : `Rival · ${callout.racerName}`}
      </strong>
      <span>“{callout.text}”</span>
    </div>
  );
}
