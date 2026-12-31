import { useState, type CSSProperties } from 'react';
import { getCharacter } from '../../../game/catalog';
import { CUE_SECONDS, signatures, type AbilityCue } from '../../../game/abilityEffects';
import { AbilityIcon } from '../../GameIcons';
import './ability-burst.css';

export function AbilityBurst({
  cue,
  time,
  abilityThumbnails = {},
}: {
  cue: AbilityCue;
  time: number;
  abilityThumbnails?: Record<string, string>;
}) {
  // Resume partway through the effect if the race was paused during activation.
  const [offset] = useState(() => Math.max(0, time - cue.startedAt));
  const driver = getCharacter(cue.driver);
  const id = driver.abilityId;
  const { path, caption } = signatures[id];
  const message = id === 'harpoon' && !cue.locked ? 'No target in range' : caption;
  const style = {
    '--signature': driver.accentColor,
    '--cue-length': CUE_SECONDS + 's',
    '--cue-offset': -offset + 's',
  } as CSSProperties;

  return (
    <div className="ability-burst" data-ability={id} style={style}>
      <div className="ability-perimeter" aria-hidden="true">
        {['left', 'right'].map(side => (
          <svg key={side} className={`ability-edge ability-edge--${side}`}
            viewBox="0 0 110 480" preserveAspectRatio="none">
            <g className="ability-stamps" fill="currentColor">
              {[68, 120, 170, 217, 267, 322, 378, 421].map((y, i) => (
                <g key={y} transform={`translate(-4 ${y}) rotate(${(240 - y) * .13}) scale(${[.6, 1, .48, .78][i % 4]})`}>
                  <path d={path} opacity={i % 2 ? .9 : .58} />
                  <path d={path} fill="white" transform="scale(.73 .32)" opacity=".8" />
                </g>
              ))}
            </g>
          </svg>
        ))}
      </div>
      <div className="ability-ribbon">
        <div className="ability-badge"><AbilityIcon id={id} thumbUrl={abilityThumbnails[id]} className="ability-glyph" /></div>
        <div className="ability-copy" role="status">
          <span>{driver.name.split(' ')[0]} <b aria-hidden="true"> // </b> {message}</span>
          <strong>{driver.abilityName}</strong>
        </div>
      </div>
    </div>
  );
}
