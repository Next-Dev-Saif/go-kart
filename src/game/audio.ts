// Zero-dependency procedural Web Audio synthesizer for multi-layer racing kart engine,
// gear shifts, turbo whine, screeching rockets, unique weapon audio, abilities, and impacts.
import type { AbilityId, WeaponId } from './catalog';

export type ImpactKind = 'rocket' | 'oil' | 'shock' | 'emp' | 'ice' | 'mine' | 'sonic' | 'wall';

export class GameAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;

  // Multi-layer engine nodes
  private engineMainOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineRaspOsc: OscillatorNode | null = null;
  private engineWhineOsc: OscillatorNode | null = null;
  private engineNoiseSrc: AudioBufferSourceNode | null = null;
  private engineLowFilter: BiquadFilterNode | null = null;
  private engineRaspFilter: BiquadFilterNode | null = null;
  private engineNoiseFilter: BiquadFilterNode | null = null;
  private engineMainGain: GainNode | null = null;
  private engineRaspGain: GainNode | null = null;
  private engineWhineGain: GainNode | null = null;
  private engineNoiseGain: GainNode | null = null;
  private engineMasterGain: GainNode | null = null;

  private lastGear = 1;
  private lastSpeedRatio = 0;
  private popCooldown = 0;
  private muted = false;
  private unlocked = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.unlocked = true;

      // Soft master limiter/gain bus
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.85;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.12;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.masterGain = master;

      // Build reusable 2s white-noise buffer for roars, screeches, steam, explosions, exhaust pops
      const sampleRate = ctx.sampleRate;
      const buf = ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // --- Multi-layer Racing Kart Engine Synth ---
      const engMaster = ctx.createGain();
      engMaster.gain.value = 0;
      engMaster.connect(master);

      // Layer 1: Primary combustion sawtooth + sub-bass triangle
      const mainOsc = ctx.createOscillator();
      mainOsc.type = 'sawtooth';
      mainOsc.frequency.value = 68;

      const subOsc = ctx.createOscillator();
      subOsc.type = 'triangle';
      subOsc.frequency.value = 34;

      const lowFilter = ctx.createBiquadFilter();
      lowFilter.type = 'lowpass';
      lowFilter.frequency.value = 280;
      lowFilter.Q.value = 2.6;

      const mainGain = ctx.createGain();
      mainGain.gain.value = 0.42;

      mainOsc.connect(lowFilter);
      subOsc.connect(lowFilter);
      lowFilter.connect(mainGain);
      mainGain.connect(engMaster);

      // Layer 2: Detuned high-RPM cylinder rasp (gives realistic motorsport growl)
      const raspOsc = ctx.createOscillator();
      raspOsc.type = 'square';
      raspOsc.frequency.value = 104;
      raspOsc.detune.value = 9;

      const raspFilter = ctx.createBiquadFilter();
      raspFilter.type = 'bandpass';
      raspFilter.frequency.value = 460;
      raspFilter.Q.value = 2.1;

      const raspGain = ctx.createGain();
      raspGain.gain.value = 0.14;

      raspOsc.connect(raspFilter);
      raspFilter.connect(raspGain);
      raspGain.connect(engMaster);

      // Layer 3: Turbo/supercharger turbine whine
      const whineOsc = ctx.createOscillator();
      whineOsc.type = 'sine';
      whineOsc.frequency.value = 280;

      const whineGain = ctx.createGain();
      whineGain.gain.value = 0;

      whineOsc.connect(whineGain);
      whineGain.connect(engMaster);

      // Layer 4: Exhaust airflow / road wind hiss
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 620;
      noiseFilter.Q.value = 0.9;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.04;

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(engMaster);

      mainOsc.start();
      subOsc.start();
      raspOsc.start();
      whineOsc.start();
      noiseSrc.start();

      this.engineMainOsc = mainOsc;
      this.engineSubOsc = subOsc;
      this.engineRaspOsc = raspOsc;
      this.engineWhineOsc = whineOsc;
      this.engineNoiseSrc = noiseSrc;
      this.engineLowFilter = lowFilter;
      this.engineRaspFilter = raspFilter;
      this.engineNoiseFilter = noiseFilter;
      this.engineMainGain = mainGain;
      this.engineRaspGain = raspGain;
      this.engineWhineGain = whineGain;
      this.engineNoiseGain = noiseGain;
      this.engineMasterGain = engMaster;
    } catch {
      // ignore audio init restrictions
    }
  }

  private playNoise(
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    Q: number,
    duration: number,
    volume: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    filter.Q.value = Q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.025, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now, Math.random() * 0.7);
    src.stop(now + duration + 0.04);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.018, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  private playExhaustPop(volume = 0.09, delay = 0): void {
    this.playNoise('bandpass', 580, 140, 1.4, 0.085, volume, delay);
    this.playTone(135, 48, 0.07, 'triangle', volume * 0.85, delay);
  }

  public updateEngine(speedRatio: number, boosting: boolean, active: boolean, braking = false): void {
    if (
      !this.ctx ||
      !this.engineMainOsc ||
      !this.engineSubOsc ||
      !this.engineRaspOsc ||
      !this.engineWhineOsc ||
      !this.engineLowFilter ||
      !this.engineRaspFilter ||
      !this.engineNoiseFilter ||
      !this.engineMainGain ||
      !this.engineRaspGain ||
      !this.engineWhineGain ||
      !this.engineNoiseGain ||
      !this.engineMasterGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.engineMasterGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const clamped = Math.max(0, Math.min(1.25, speedRatio));
    // Simulated 4-speed racing gearbox for authentic RPM climb & upshift bark
    const gear =
      clamped < 0.26 ? 1 : clamped < 0.52 ? 2 : clamped < 0.77 ? 3 : 4;
    const gearMins = [0, 0, 0.22, 0.48, 0.73];
    const gearMaxs = [0, 0.3, 0.56, 0.81, 1.25];
    const gMin = gearMins[gear];
    const gMax = gearMaxs[gear];
    const rpmInGear = Math.max(0.12, Math.min(1.05, (clamped - gMin) / (gMax - gMin)));

    if (gear > this.lastGear && clamped > 0.25) {
      this.playExhaustPop(0.08);
    }
    this.popCooldown = Math.max(0, this.popCooldown - 0.016);
    if (braking && this.lastSpeedRatio - clamped > 0.008 && this.popCooldown <= 0 && clamped > 0.3) {
      this.playExhaustPop(0.06);
      this.popCooldown = 0.22;
    }
    this.lastGear = gear;
    this.lastSpeedRatio = clamped;

    const baseFreq =
      52 + rpmInGear * (86 + gear * 14) + clamped * 28 + (boosting ? 38 : 0);
    const raspFreq = baseFreq * 1.5;
    const whineFreq = 460 + rpmInGear * 920 + clamped * 540 + (boosting ? 720 : 0);

    this.engineMainOsc.frequency.setTargetAtTime(baseFreq, now, 0.045);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.045);
    this.engineRaspOsc.frequency.setTargetAtTime(raspFreq, now, 0.045);
    this.engineWhineOsc.frequency.setTargetAtTime(whineFreq, now, 0.06);

    this.engineLowFilter.frequency.setTargetAtTime(
      240 + rpmInGear * 680 + clamped * 320 + (boosting ? 600 : 0),
      now,
      0.05,
    );
    this.engineRaspFilter.frequency.setTargetAtTime(
      360 + rpmInGear * 940 + (boosting ? 420 : 0),
      now,
      0.05,
    );
    this.engineNoiseFilter.frequency.setTargetAtTime(
      420 + clamped * 1250 + (boosting ? 900 : 0),
      now,
      0.06,
    );

    const loadVol = 0.05 + clamped * 0.045 + (boosting ? 0.025 : 0);
    this.engineMasterGain.gain.setTargetAtTime(loadVol, now, 0.07);
    this.engineMainGain.gain.setTargetAtTime(braking ? 0.32 : 0.44, now, 0.05);
    this.engineRaspGain.gain.setTargetAtTime(
      0.08 + rpmInGear * 0.14 + (boosting ? 0.09 : 0),
      now,
      0.05,
    );
    this.engineWhineGain.gain.setTargetAtTime(
      boosting ? 0.065 : Math.max(0, (clamped - 0.45) * 0.04),
      now,
      0.08,
    );
    this.engineNoiseGain.gain.setTargetAtTime(
      0.04 + clamped * 0.08 + (boosting ? 0.09 : 0),
      now,
      0.06,
    );
  }

  public playPickup(): void {
    this.playTone(523.25, 783.99, 0.11, 'triangle', 0.14);
    this.playTone(783.99, 1046.5, 0.14, 'triangle', 0.12, 0.065);
    this.playTone(1046.5, 1567.98, 0.2, 'sine', 0.09, 0.12);
    this.playNoise('highpass', 2800, 5200, 1.8, 0.12, 0.045, 0.06);
  }

  public playBoost(): void {
    // Punchy turbo spool + jet whoosh + low exhaust boom
    this.playTone(95, 58, 0.28, 'sawtooth', 0.14);
    this.playTone(210, 1180, 0.42, 'sine', 0.08, 0.02);
    this.playTone(160, 620, 0.44, 'sawtooth', 0.09, 0.02);
    this.playNoise('bandpass', 480, 2900, 1.1, 0.56, 0.16);
    this.playExhaustPop(0.11, 0.04);
  }

  // Distinct, layered screeching missile launch sound + 7 other unique weapon sounds
  public playWeaponFire(kind: WeaponId): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    switch (kind) {
      case 'rocket': {
        // Ignition punch + roaring rocket motor
        this.playTone(160, 46, 0.22, 'sawtooth', 0.18);
        this.playNoise('bandpass', 320, 1950, 0.85, 0.92, 0.24);
        this.playNoise('highpass', 2400, 4800, 0.9, 0.75, 0.09, 0.03);

        // Signature screeching missile shriek (FM-modulated whistling tone sweeping sharply up then Doppler down)
        const screech = this.ctx.createOscillator();
        const mod = this.ctx.createOscillator();
        const modGain = this.ctx.createGain();
        const scFilter = this.ctx.createBiquadFilter();
        const scGain = this.ctx.createGain();

        screech.type = 'sawtooth';
        screech.frequency.setValueAtTime(1180, now);
        screech.frequency.exponentialRampToValueAtTime(2720, now + 0.19);
        screech.frequency.exponentialRampToValueAtTime(980, now + 0.98);

        mod.type = 'sine';
        mod.frequency.setValueAtTime(28, now);
        mod.frequency.linearRampToValueAtTime(42, now + 0.25);
        mod.frequency.linearRampToValueAtTime(19, now + 0.98);
        modGain.gain.setValueAtTime(65, now);
        modGain.gain.exponentialRampToValueAtTime(18, now + 0.98);

        scFilter.type = 'bandpass';
        scFilter.frequency.setValueAtTime(1500, now);
        scFilter.frequency.exponentialRampToValueAtTime(3100, now + 0.2);
        scFilter.frequency.exponentialRampToValueAtTime(1250, now + 0.98);
        scFilter.Q.value = 3.6;

        scGain.gain.setValueAtTime(0.0001, now);
        scGain.gain.linearRampToValueAtTime(0.14, now + 0.035);
        scGain.gain.setValueAtTime(0.125, now + 0.22);
        scGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);

        mod.connect(modGain);
        modGain.connect(screech.frequency);
        screech.connect(scFilter);
        scFilter.connect(scGain);
        scGain.connect(this.masterGain);

        screech.start(now);
        mod.start(now);
        screech.stop(now + 1.05);
        mod.stop(now + 1.05);

        // Secondary sharp whistling harmonic
        this.playTone(1760, 2950, 0.26, 'sine', 0.075, 0.01);
        this.playTone(2950, 1280, 0.68, 'sine', 0.06, 0.26);
        break;
      }

      case 'oil': {
        // Thick viscous splat & glug
        this.playTone(240, 72, 0.16, 'triangle', 0.15);
        this.playTone(175, 58, 0.18, 'sine', 0.13, 0.07);
        this.playTone(290, 95, 0.14, 'triangle', 0.09, 0.14);
        this.playNoise('bandpass', 420, 180, 2.2, 0.26, 0.14);
        break;
      }

      case 'shock': {
        // Electric arc discharge + resonant plasma sweep
        this.playTone(1950, 140, 0.42, 'sawtooth', 0.12);
        this.playTone(1480, 95, 0.36, 'square', 0.075, 0.02);
        this.playNoise('highpass', 1800, 650, 2.6, 0.38, 0.15);
        this.playTone(90, 38, 0.32, 'triangle', 0.16);
        break;
      }

      case 'turbo': {
        // Heavy nitrous valve crack + roaring jet surge
        this.playNoise('highpass', 3200, 6200, 1.5, 0.24, 0.13);
        this.playBoost();
        break;
      }

      case 'ice': {
        // Crystalline cryo spike formation & shimmering frost hiss
        this.playNoise('highpass', 3600, 7400, 1.1, 0.48, 0.14);
        this.playTone(2093, 3136, 0.18, 'sine', 0.09);
        this.playTone(2637, 1760, 0.24, 'triangle', 0.085, 0.045);
        this.playTone(3520, 2349, 0.32, 'sine', 0.065, 0.09);
        this.playTone(1397, 880, 0.22, 'triangle', 0.075, 0.14);
        break;
      }

      case 'mine': {
        // Heavy metallic clamp drop + ascending triple arming beep
        this.playNoise('bandpass', 720, 280, 1.8, 0.12, 0.14);
        this.playTone(145, 55, 0.12, 'triangle', 0.14);
        this.playTone(880, 880, 0.06, 'square', 0.07, 0.08);
        this.playTone(1174.66, 1174.66, 0.06, 'square', 0.075, 0.18);
        this.playTone(1567.98, 1567.98, 0.11, 'square', 0.085, 0.28);
        break;
      }

      case 'sonic': {
        // Massive brassy airhorn chord + sub pressure boom
        this.playTone(146.83, 138, 0.56, 'sawtooth', 0.12);
        this.playTone(220, 206, 0.56, 'sawtooth', 0.11);
        this.playTone(293.66, 275, 0.56, 'sawtooth', 0.09);
        this.playTone(110, 38, 0.45, 'triangle', 0.18);
        this.playNoise('lowpass', 2400, 320, 0.9, 0.48, 0.18);
        break;
      }

      case 'repair': {
        // Mechanical wrench latch + warm restorative chime chord
        this.playNoise('bandpass', 1800, 900, 2.5, 0.07, 0.1);
        this.playTone(523.25, 523.25, 0.24, 'triangle', 0.11, 0.04);
        this.playTone(659.25, 659.25, 0.26, 'triangle', 0.11, 0.11);
        this.playTone(783.99, 783.99, 0.3, 'triangle', 0.12, 0.18);
        this.playTone(1046.5, 1046.5, 0.42, 'sine', 0.11, 0.25);
        break;
      }
    }
  }

  public playAbility(kind: AbilityId): void {
    switch (kind) {
      case 'overdrive':
        this.playExhaustPop(0.14);
        this.playTone(110, 680, 0.52, 'sawtooth', 0.13);
        this.playTone(220, 1280, 0.48, 'sine', 0.08, 0.03);
        this.playNoise('bandpass', 500, 3400, 1.0, 0.55, 0.16);
        break;
      case 'aegis':
        this.playTone(293.66, 587.33, 0.34, 'sine', 0.13);
        this.playTone(440, 880, 0.38, 'triangle', 0.1, 0.06);
        this.playTone(659.25, 1318.5, 0.42, 'sine', 0.07, 0.12);
        this.playNoise('highpass', 2200, 4800, 2.0, 0.28, 0.06);
        break;
      case 'emp':
        this.playTone(980, 52, 0.62, 'sawtooth', 0.16);
        this.playTone(540, 68, 0.52, 'square', 0.085, 0.02);
        this.playNoise('bandpass', 2400, 180, 1.2, 0.56, 0.18);
        break;
      case 'phase':
        this.playTone(1320, 260, 0.42, 'sine', 0.11);
        this.playTone(990, 420, 0.36, 'triangle', 0.08, 0.06);
        this.playNoise('bandpass', 3400, 900, 1.8, 0.42, 0.09);
        break;
      case 'magnet':
        this.playTone(196, 880, 0.42, 'triangle', 0.12);
        this.playTone(392, 1318, 0.36, 'sine', 0.08, 0.05);
        this.playNoise('bandpass', 900, 2600, 2.4, 0.36, 0.07);
        break;
      case 'afterburn':
        this.playExhaustPop(0.15);
        this.playTone(95, 420, 0.46, 'sawtooth', 0.13);
        this.playNoise('lowpass', 2600, 320, 0.8, 0.6, 0.2);
        break;
      case 'stabilize':
        this.playTone(440, 880, 0.22, 'sine', 0.11);
        this.playTone(660, 1174, 0.26, 'triangle', 0.09, 0.05);
        this.playNoise('highpass', 1800, 4200, 2.2, 0.14, 0.06);
        break;
      case 'mirage':
        this.playTone(1760, 660, 0.38, 'sine', 0.1);
        this.playTone(2349, 1046, 0.32, 'triangle', 0.07, 0.05);
        this.playNoise('highpass', 3200, 6800, 1.4, 0.36, 0.11);
        break;
    }
  }

  public playImpact(kind: ImpactKind): void {
    switch (kind) {
      case 'rocket':
      case 'mine':
        // Deep booming explosion + roaring debris crackle
        this.playTone(125, 28, 0.56, 'sawtooth', 0.22);
        this.playTone(84, 24, 0.64, 'triangle', 0.2, 0.02);
        this.playNoise('lowpass', 2800, 120, 0.7, 0.68, 0.28);
        this.playNoise('bandpass', 1400, 340, 1.2, 0.42, 0.14, 0.05);
        break;
      case 'ice':
        // Shattering ice crystal crack
        this.playNoise('highpass', 3200, 6500, 1.2, 0.34, 0.18);
        this.playTone(2400, 920, 0.2, 'triangle', 0.12);
        this.playTone(3200, 1400, 0.22, 'sine', 0.09, 0.03);
        break;
      case 'oil':
        // Tire skid screech + damp thud
        this.playTone(140, 48, 0.28, 'triangle', 0.14);
        this.playNoise('bandpass', 1850, 980, 4.5, 0.36, 0.11);
        break;
      case 'shock':
      case 'emp':
        this.playTone(840, 72, 0.38, 'square', 0.12);
        this.playNoise('bandpass', 2600, 420, 2.0, 0.34, 0.16);
        break;
      case 'sonic':
        this.playTone(130, 36, 0.38, 'sawtooth', 0.18);
        this.playNoise('lowpass', 1600, 220, 0.8, 0.32, 0.16);
        break;
      case 'wall':
        this.playWallBump();
        break;
    }
  }

  public playHit(): void {
    this.playImpact('rocket');
  }

  public playWallBump(): void {
    this.playTone(135, 48, 0.15, 'triangle', 0.12);
    this.playNoise('bandpass', 920, 260, 1.6, 0.12, 0.1);
  }

  public playCountdown(isGo: boolean): void {
    if (isGo) {
      this.playTone(587.33, 880, 0.36, 'triangle', 0.15);
      this.playTone(880, 1174.66, 0.34, 'sine', 0.11, 0.04);
      this.playExhaustPop(0.09, 0.05);
    } else {
      this.playTone(440, 420, 0.16, 'triangle', 0.11);
    }
  }

  public playFinish(): void {
    this.playTone(523.25, 523.25, 0.16, 'triangle', 0.13, 0);
    this.playTone(659.25, 659.25, 0.16, 'triangle', 0.13, 0.12);
    this.playTone(783.99, 783.99, 0.2, 'triangle', 0.14, 0.24);
    this.playTone(1046.5, 1046.5, 0.48, 'triangle', 0.15, 0.36);
    this.playNoise('highpass', 3000, 6200, 1.0, 0.4, 0.06, 0.36);
  }

  public playUiTick(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playTone(660 * jitter, 520 * jitter, 0.055, 'triangle', 0.055);
  }

  public dispose(): void {
    try {
      this.engineMainOsc?.stop();
      this.engineSubOsc?.stop();
      this.engineRaspOsc?.stop();
      this.engineWhineOsc?.stop();
      this.engineNoiseSrc?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
