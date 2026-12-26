import { MessageSquare } from 'lucide-react';
import type { HudSnapshot } from '../../game/GameEngine';

interface VoiceCalloutPillProps {
  callout: NonNullable<HudSnapshot['voiceCallout']>;
}

const DIRECTION_ARROW = {
  left: '◀ ',
  right: '▶ ',
  ahead: '▲ ',
  behind: '▼ ',
} as const;

/** Shared character voice subtitle pill with spatial direction cue for rivals. */
export function VoiceCalloutPill({ callout }: VoiceCalloutPillProps) {
  const arrow = !callout.isPlayer && callout.direction ? DIRECTION_ARROW[callout.direction] : '';
  return (
    <div className={`voice-callout ${callout.isPlayer ? 'is-player' : ''}`}>
      <MessageSquare size={14} aria-hidden="true" />
      <strong>
        {callout.isPlayer ? callout.racerName : `${arrow}Rival · ${callout.racerName}`}
      </strong>
      <span>“{callout.text}”</span>
    </div>
  );
}
