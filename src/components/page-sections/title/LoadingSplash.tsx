import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import './loading.css';

interface LoadingProps {
  loaded: number;
  total: number;
  failed: boolean;
}

export function LoadingSplash({ loaded, total, failed }: LoadingProps) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 30000);
    return () => window.clearTimeout(timer);
  }, []);

  // Reserve one unit for the first rendered frame.
  const percent = Math.floor(100 * loaded / (total + 1));
  const status = failed ? 'Couldn’t load the game'
    : !total ? 'Preparing the circuit'
    : loaded === total ? 'Rendering the karts and circuit'
    : 'Loading models and textures';

  return (
    <main className="ridge-boot" aria-label="Apex Ridge startup">
      <svg className="ridge-landscape" viewBox="0 0 1440 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="ridge-dawn" x2="0" y2="1">
            <stop stopColor="#091526" />
            <stop offset=".5" stopColor="#384861" />
            <stop offset=".74" stopColor="#f09d86" />
          </linearGradient>
        </defs>
        <path fill="url(#ridge-dawn)" d="M0 0H1440V720H0Z" />
        <circle cx="845" cy="452" r="99" fill="#ffcfac" />
        <path fill="#43536b" d="M0 420 235 310 510 469 642 366 720 422 760 400 931 505 1120 355 1440 490V720H0Z"/>
        <path fill="#b4bdc6" d="m510 469 132-103 78 56-68-30 11 34-36-29Z"/>
        <path fill="#23334b" d="M0 260 205 385 390 337 600 484 815 522 1080 414 1250 276 1440 389V720H0Z"/>
        <path fill="#75879b" d="m1080 414 170-138 86 51-84-27-16 40-13-19Z"/>
        <path fill="#0b1726" d="M0 398 415 512 683 534 1010 499 1440 358V720H0Z"/>
        <path fill="#182a40" d="M0 720Q247 584 690 548T728 527Q1123 532 749 561T465 720Z"/>
        <path fill="none" stroke="#ffad8a" strokeWidth="3" d="M0 720Q247 584 690 548T728 527"/>
        <path fill="none" stroke="#b6eadb" strokeWidth="2" d="M465 720Q375 590 749 561T728 527"/>
      </svg>
      <div className="ridge-lockup">
        <img src="/apex-ridge-mark.svg" width="64" height="54" alt="" />
        <h1>Apex <span>Ridge</span></h1>
        <div className="ridge-status" role="status">
          <span>{status}</span>
          {!failed && <strong>{percent}%</strong>}
        </div>
        {!failed && <progress aria-label="Game loading" max={total + 1} value={loaded} />}
        {(failed || slow) && <div className="ridge-retry">
          <p>{failed ? 'Check your connection and WebGL support, then try again.' : 'Still loading. You can wait or retry.'}</p>
          <button type="button" onClick={() => window.location.reload()}>
            <RotateCcw size={16} aria-hidden="true" />
            Retry
          </button>
        </div>}
      </div>
    </main>
  );
}
