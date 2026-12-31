import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Flag,
  LogIn,
  LogOut,
  Plus,
  Shuffle,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { getCharacter } from '../../../game/catalog';
import { availableMaps, MAPS, trackBadge, type MapId } from '../../../game/maps';
import type { RoomSnapshot } from '../../../game/protocol';

interface LobbyOverlayProps {
  course: MapId | undefined;
  mapThumbnails?: Record<string, string>;
  onCourseChange: (map?: MapId) => void;
  connected: boolean;
  driverName: string;
  onNameChange: (name: string) => void;
  snapshot: RoomSnapshot | null;
  localPlayerId: string | null;
  error: string | null;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartRace: () => void;
  onBack: () => void;
  onOpenGarage: () => void;
}

/** Multiplayer lobby pairing full-bleed track cards with alpha-glass room entry controls. */
export function LobbyOverlay({
  course,
  mapThumbnails = {},
  onCourseChange,
  connected,
  driverName,
  onNameChange,
  snapshot,
  localPlayerId,
  error,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartRace,
  onBack,
  onOpenGarage,
}: LobbyOverlayProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const host = snapshot?.hostId === localPlayerId;
  const canPickCourse = !snapshot || host;
  const canEnter = connected && driverName.trim().length > 0;
  const activeMap = course ? MAPS[course] : null;

  const copyCode = async () => {
    if (!snapshot) return;
    try {
      await navigator.clipboard.writeText(snapshot.code);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyState('idle'), 2400);
  };

  return (
    <main className="menu-screen lobby-screen">
      <header className="menu-heading">
        <div>
          <button
            type="button"
            className="icon-button"
            aria-label="Back to title"
            onClick={() => {
              if (snapshot) onLeaveRoom();
              onBack();
            }}
          >
            <ArrowLeft size={22} />
          </button>
          <div>
            <h1>Multiplayer</h1>
          </div>
        </div>
        <button type="button" className="action" onClick={onOpenGarage}>
          <Wrench size={16} />
          Edit Kart
        </button>
      </header>

      <div className="lobby-layout">
        {/* Prominent Course Showcase & Selection */}
        <section className="lobby-courses" aria-label="Race course selection">
          <div className="lobby-courses-header">
            <div>
              <span className="eyebrow">Track Selection</span>
              <h2>{activeMap ? activeMap.name : 'Random Course'}</h2>
            </div>
            {canPickCourse && (
              <button
                type="button"
                className="lobby-random-btn"
                aria-pressed={!course}
                onClick={() => onCourseChange(undefined)}
              >
                <Shuffle size={16} />
                Random
              </button>
            )}
          </div>

          {canPickCourse ? (
            <div className="lobby-course-grid">
              {availableMaps().map((map, idx) => {
                const selected = course === map.id;
                return (
                  <button
                    key={map.id}
                    type="button"
                    className={`lobby-course-card ${selected ? 'is-selected' : ''}`}
                    style={{ '--stagger': idx } as CSSProperties}
                    aria-pressed={selected}
                    onClick={() => onCourseChange(map.id)}
                  >
                    <img src={mapThumbnails[map.id] ?? map.bannerUrl} alt="" className="card-bg-media" width={480} height={270} draggable={false} />
                    <span className="card-bg-scrim" aria-hidden="true" />
                    <div className="lobby-course-art">
                      <span className="lobby-course-badge" style={{ borderColor: map.accentHex }}>
                        {trackBadge(map)}
                      </span>
                      {selected && (
                        <span className="lobby-course-check" aria-hidden="true">
                          <Check size={16} />
                        </span>
                      )}
                    </div>
                    <div className="lobby-course-body">
                      <div className="lobby-course-meta">
                        <span>{map.difficulty}</span>
                        <span>{map.lengthLabel}</span>
                      </div>
                      <h3>{map.name}</h3>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="lobby-course-hero">
              {activeMap ? (
                <>
                  <img src={mapThumbnails[activeMap.id] ?? activeMap.bannerUrl} alt="" className="card-bg-media" width={640} height={360} draggable={false} />
                  <span className="card-bg-scrim" aria-hidden="true" />
                  <div className="lobby-course-hero-art">
                    <span className="lobby-course-badge" style={{ borderColor: activeMap.accentHex }}>
                      Selected by Host
                    </span>
                  </div>
                  <div className="lobby-course-hero-body">
                    <span className="eyebrow">
                      {trackBadge(activeMap)} · {activeMap.difficulty} · {activeMap.lengthLabel}
                    </span>
                    <h3>{activeMap.name}</h3>
                    <p>{activeMap.subtitle} — {activeMap.hazardSummary}</p>
                  </div>
                </>
              ) : (
                <div className="lobby-course-hero-body">
                  <span className="eyebrow">Host Setting</span>
                  <h3>Random Course</h3>
                  <p>A standard course will be picked at race launch.</p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Room Sheet */}
        <section className="lobby-sheet" aria-label="Race room">
          <header className="sheet-header">
            <h2>{snapshot ? `Room ${snapshot.code}` : 'Create or Join Room'}</h2>
            <span role="status" className={`connection-status ${connected ? 'is-connected' : ''}`}>
              {connected ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}
              {connected ? 'Server ready' : 'Connecting…'}
            </span>
          </header>

          {error && (
            <div role="alert" className="error-message">
              <AlertCircle size={18} />
              {error}
            </div>
          )}

          {!snapshot ? (
            <>
              <label className="form-field" htmlFor="driver-name-input">
                <span>Driver Name</span>
                <input
                  id="driver-name-input"
                  type="text"
                  maxLength={18}
                  value={driverName}
                  onChange={(e) => onNameChange(e.target.value)}
                  placeholder="Enter callsign"
                  autoComplete="nickname"
                />
              </label>
              <button
                type="button"
                className="action action--primary action--wide"
                disabled={!canEnter}
                onClick={onCreateRoom}
              >
                <Plus size={18} />
                Create Race Room
              </button>
              <div className="join-divider">Or Join</div>
              <form
                className="join-room"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (canEnter && joinCode.trim().length >= 2) onJoinRoom(joinCode.trim());
                }}
              >
                <label className="form-field" htmlFor="room-code-input">
                  <span>Room Code</span>
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="CODE"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <button type="submit" className="action" disabled={!canEnter || joinCode.length < 2}>
                  <LogIn size={18} />
                  Join
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="share-code">
                <div>
                  <span className="eyebrow">Share Room Code</span>
                  <strong>{snapshot.code}</strong>
                </div>
                <button type="button" className="action" onClick={copyCode}>
                  {copyState === 'copied' ? <Check size={16} /> : <Copy size={16} />}
                  {copyState === 'copied' ? 'Copied' : 'Copy'}
                </button>
              </div>
              {copyState === 'failed' && (
                <p className="error-message" role="status">
                  Copy unavailable. Select or type the room code above.
                </p>
              )}
              <div aria-label="Connected drivers">
                {snapshot.players.map((player, index) => {
                  const driver = getCharacter(player.customization.characterId);
                  return (
                    <div key={player.id} className="entry-row">
                      <span className="entry-number">0{index + 1}</span>
                      <div>
                        <strong>
                          {player.name}
                          {player.id === localPlayerId ? ' (You)' : ''}
                        </strong>
                        <small>
                          {driver.name} · {driver.abilityName}
                        </small>
                      </div>
                      <span className="entry-role">
                        {player.isHost ? 'Host' : player.ready ? 'Ready' : 'Joined'}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="lobby-course">{snapshot.players.length}/4 racers connected</p>
              <div className="action-row">
                <button type="button" className="action" onClick={onLeaveRoom}>
                  <LogOut size={16} />
                  Leave
                </button>
                {host ? (
                  <button
                    type="button"
                    className="action action--primary"
                    disabled={!connected}
                    onClick={onStartRace}
                  >
                    <Flag size={18} />
                    Start Race
                  </button>
                ) : (
                  <span className="eyebrow inline-flex items-center gap-1.5" role="status">
                    <Clock size={14} aria-hidden="true" />
                    Waiting for host to start…
                  </span>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
