import { BiomeId, GamePhase, WeatherKind } from './types';
import { voiceClipUrl } from './voiceLines';

export interface AmbientMixProfile {
  masterScale: number;
  foliageGain: number;
  foliageFreq: number;
  windGain: number;
  windFreq: number;
  rumbleGain: number;
  rumbleFreq: number;
  rainGain: number;
  fogGain: number;
  gustRate: number;
  howlRate: number;
  chirpRate: number;
  dripRate: number;
  ventRate: number;
}

export interface AmbientStateInput {
  biomeId: BiomeId;
  weatherKind: WeatherKind;
  weatherIntensity: number;
  phase: GamePhase;
  modalFrozen: boolean;
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

export function getAmbientProfile(input: AmbientStateInput): AmbientMixProfile {
  const wInt = input.weatherKind === 'clear' ? 0 : clamp01(input.weatherIntensity);
  const rainAmt = input.weatherKind === 'acid_rain' ? wInt : 0;
  const fogAmt = input.weatherKind === 'dense_fog' ? wInt : 0;

  let masterScale = 1;
  if (input.phase === 'gameover') {
    masterScale = 0;
  } else if (input.phase === 'paused' || input.modalFrozen) {
    masterScale = 0.22;
  } else if (input.phase === 'title') {
    masterScale = 0.45;
  }

  let foliageGain = 0;
  let foliageFreq = 1150;
  let windGain = 0;
  let windFreq = 420;
  let rumbleGain = 0;
  let rumbleFreq = 110;
  let gustRate = 0;
  let howlRate = 0;
  let chirpRate = 0;
  let dripRate = 0;
  let ventRate = 0;

  switch (input.biomeId) {
    case 'canopy':
      foliageGain = 0.16;
      foliageFreq = 1280;
      windGain = 0.08;
      windFreq = 540;
      rumbleGain = 0.03;
      rumbleFreq = 95;
      gustRate = 0.18;
      howlRate = 0.045;
      chirpRate = 0.22;
      break;
    case 'fernglade':
      foliageGain = 0.21;
      foliageFreq = 1480;
      windGain = 0.06;
      windFreq = 620;
      rumbleGain = 0.025;
      rumbleFreq = 105;
      gustRate = 0.22;
      howlRate = 0.075;
      chirpRate = 0.34;
      break;
    case 'ruins':
      foliageGain = 0.05;
      foliageFreq = 920;
      windGain = 0.19;
      windFreq = 310;
      rumbleGain = 0.09;
      rumbleFreq = 85;
      gustRate = 0.08;
      howlRate = 0.11;
      dripRate = 0.26;
      break;
    case 'caldera':
      foliageGain = 0.02;
      foliageFreq = 840;
      windGain = 0.12;
      windFreq = 260;
      rumbleGain = 0.23;
      rumbleFreq = 140;
      gustRate = 0.05;
      howlRate = 0.09;
      ventRate = 0.28;
      break;
    case 'glacier':
      foliageGain = 0.01;
      foliageFreq = 680;
      windGain = 0.26;
      windFreq = 390;
      rumbleGain = 0.08;
      rumbleFreq = 75;
      gustRate = 0.35;
      howlRate = 0.16;
      dripRate = 0.12;
      break;
    case 'high_canopy':
      foliageGain = 0.09;
      foliageFreq = 1420;
      windGain = 0.24;
      windFreq = 580;
      rumbleGain = 0.04;
      rumbleFreq = 88;
      gustRate = 0.34;
      howlRate = 0.14;
      chirpRate = 0.16;
      break;
    case 'sky_ledges':
      foliageGain = 0.02;
      foliageFreq = 980;
      windGain = 0.34;
      windFreq = 690;
      rumbleGain = 0.06;
      rumbleFreq = 80;
      gustRate = 0.52;
      howlRate = 0.22;
      chirpRate = 0.06;
      break;
    case 'cavern':
      foliageGain = 0;
      foliageFreq = 420;
      windGain = 0.045;
      windFreq = 220;
      rumbleGain = 0.14;
      rumbleFreq = 68;
      gustRate = 0;
      howlRate = 0.065;
      chirpRate = 0;
      dripRate = 0.44;
      ventRate = 0.05;
      break;
    case 'thermal_abyss':
      foliageGain = 0;
      foliageFreq = 420;
      windGain = 0.06;
      windFreq = 250;
      rumbleGain = 0.28;
      rumbleFreq = 115;
      gustRate = 0;
      howlRate = 0.05;
      chirpRate = 0;
      dripRate = 0.14;
      ventRate = 0.42;
      break;
  }

  const isUnderground = input.biomeId === 'cavern' || input.biomeId === 'thermal_abyss';

  // Weather modifiers shape both continuous loops and event cadence (sheltered underground)
  if (!isUnderground && rainAmt > 0) {
    foliageGain *= 1 - rainAmt * 0.45;
    foliageFreq = foliageFreq * (1 - rainAmt * 0.15) + 450 * rainAmt;
    windGain += rainAmt * 0.06;
    chirpRate *= 1 - rainAmt * 0.85;
    gustRate += rainAmt * 0.1;
  }

  if (!isUnderground && fogAmt > 0) {
    foliageGain *= 1 - fogAmt * 0.5;
    foliageFreq *= 1 - fogAmt * 0.32;
    windGain += fogAmt * 0.09;
    windFreq = windFreq * (1 - fogAmt * 0.28);
    rumbleGain += fogAmt * 0.05;
    howlRate += fogAmt * 0.09;
    chirpRate *= 1 - fogAmt * 0.65;
  }

  return {
    masterScale,
    foliageGain,
    foliageFreq,
    windGain,
    windFreq,
    rumbleGain,
    rumbleFreq,
    rainGain: isUnderground ? 0 : rainAmt * 0.22,
    fogGain: isUnderground ? 0 : fogAmt * 0.12,
    gustRate,
    howlRate,
    chirpRate,
    dripRate,
    ventRate,
  };
}

interface AmbientGraph {
  busGain: GainNode;
  foliageSrc: AudioBufferSourceNode;
  foliageFilter: BiquadFilterNode;
  foliageGain: GainNode;
  windSrc: AudioBufferSourceNode;
  windFilter: BiquadFilterNode;
  windGain: GainNode;
  rumbleSrc: AudioBufferSourceNode;
  rumbleFilter: BiquadFilterNode;
  rumbleGain: GainNode;
  rainSrc: AudioBufferSourceNode;
  rainFilter: BiquadFilterNode;
  rainGain: GainNode;
  fogOscA: OscillatorNode;
  fogOscB: OscillatorNode;
  fogFilter: BiquadFilterNode;
  fogGain: GainNode;
  lfoOsc: OscillatorNode;
  lfoFoliageDepth: GainNode;
  lfoWindDepth: GainNode;
}

/** Options for a synthesised professor voice (a babble of vowel-like syllables). */
export interface ProfessorVoiceOptions {
  /** Speaker pitch base in Hz; roughly 105 (low man) to 160 (higher, older voice). */
  pitch?: number;
  /** Stereo position: -1 hard left, 0 centre, +1 hard right. */
  pan?: number;
  /** 0 = right beside you, 1 = far down the hall; muffles the voice and lets the echo take over. */
  distance?: number;
  /** 'speak' is a nervous mutter; 'shout' is a short panicked call. */
  mode?: 'speak' | 'shout';
  /** Number of syllables in the phrase (2–7). */
  syllables?: number;
}

/** Options for a pre-rendered voice clip (public/voices/<id>.mp3). */
export interface VoiceClipOptions {
  /** Stereo position: -1 hard left, 0 centre, +1 hard right. */
  pan?: number;
  /** 0 = beside you, 1 = far down the hall; lowers, muffles and echoes the clip. */
  distance?: number;
  /** Loudness multiplier (1 = normal, ~1.15 for shouts/screams). */
  gain?: number;
  /**
   * Keep the close-up scream open instead of closing the hall muffle to ~2.6 kHz.
   * Used for the recorded scream layers (and stacked layers over the TTS words) so a
   * raw scream right beside you stays piercing rather than sounding like it is
   * behind a wall; the low-pass still narrows with distance.
   */
  bright?: boolean;
  /** Synthesised fallback used only if the clip cannot be fetched or decoded. */
  fallback?: ProfessorVoiceOptions;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private loopNoiseBuffer: AudioBuffer | null = null;
  private ambient: AmbientGraph | null = null;
  private muted = false;
  private lastBreathSoundAt = 0;

  // Pre-rendered professor voice clips (public/voices/<id>.mp3): raw fetches are
  // started by preloadVoiceClips and decoded lazily on first play.
  private voiceRaw = new Map<string, Promise<ArrayBuffer | null>>();
  private voiceBuffers = new Map<string, AudioBuffer>();
  private voiceFailed = new Set<string>();
  /** Soft limiter on the voice bus: lets layered screams add up loudly without hard clipping. */
  private voiceLimiter: DynamicsCompressorNode | null = null;

  private gustTimer = 1.8;
  private howlTimer = 4.5;
  private chirpTimer = 2.4;
  private dripTimer = 2.2;
  private ventTimer = 2.0;
  private rainSizzleTimer = 0.6;
  private lastAmbientState: AmbientStateInput = {
    biomeId: 'canopy',
    weatherKind: 'clear',
    weatherIntensity: 0,
    phase: 'title',
    modalFrozen: false,
  };

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 1.5, false);
      this.loopNoiseBuffer = this.createNoiseBuffer(this.ctx, 4.0, true);
      this.initAmbientGraph();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public dispose(): void {
    if (this.ambient) {
      const nodes: Array<{ stop: () => void }> = [
        this.ambient.foliageSrc,
        this.ambient.windSrc,
        this.ambient.rumbleSrc,
        this.ambient.rainSrc,
        this.ambient.fogOscA,
        this.ambient.fogOscB,
        this.ambient.lfoOsc,
      ];
      for (const node of nodes) {
        try {
          node.stop();
        } catch {
          // ignore already stopped
        }
      }
      this.ambient = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
      this.loopNoiseBuffer = null;
    }
    this.voiceRaw.clear();
    this.voiceBuffers.clear();
    this.voiceFailed.clear();
    this.voiceLimiter = null;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number, seamlessPink: boolean): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (!seamlessPink) {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    // Generate mildly smoothed pink-leaning noise and crossfade edges for click-free looping
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }

    const fadeSamples = Math.min(Math.floor(length * 0.08), Math.floor(ctx.sampleRate * 0.15));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const head = data[i];
      const tail = data[length - fadeSamples + i];
      data[i] = tail * (1 - t) + head * t;
    }

    return buffer;
  }

  private initAmbientGraph(): void {
    if (!this.ctx || !this.masterGain || !this.loopNoiseBuffer || this.ambient) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const busGain = ctx.createGain();
    busGain.gain.setValueAtTime(0, now);
    busGain.connect(this.masterGain);

    // 1. Foliage rustle loop
    const foliageSrc = ctx.createBufferSource();
    foliageSrc.buffer = this.loopNoiseBuffer;
    foliageSrc.loop = true;
    const foliageFilter = ctx.createBiquadFilter();
    foliageFilter.type = 'bandpass';
    foliageFilter.frequency.setValueAtTime(1250, now);
    foliageFilter.Q.setValueAtTime(1.1, now);
    const foliageGain = ctx.createGain();
    foliageGain.gain.setValueAtTime(0, now);
    foliageSrc.connect(foliageFilter);
    foliageFilter.connect(foliageGain);
    foliageGain.connect(busGain);

    // 2. Wind / ruins air loop
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.loopNoiseBuffer;
    windSrc.loop = true;
    windSrc.playbackRate.setValueAtTime(0.84, now);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.setValueAtTime(420, now);
    windFilter.Q.setValueAtTime(2.2, now);
    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0, now);
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(busGain);

    // 3. Geothermal / subterranean rumble loop
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = this.loopNoiseBuffer;
    rumbleSrc.loop = true;
    rumbleSrc.playbackRate.setValueAtTime(0.62, now);
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(110, now);
    rumbleFilter.Q.setValueAtTime(0.9, now);
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0, now);
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(busGain);

    // 4. Acid rain caustic patter loop
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer ?? this.loopNoiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(2400, now);
    rainFilter.Q.setValueAtTime(0.65, now);
    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0, now);
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(busGain);

    // 5. Dense fog eerie drone
    const fogOscA = ctx.createOscillator();
    fogOscA.type = 'sine';
    fogOscA.frequency.setValueAtTime(73.42, now); // D2
    const fogOscB = ctx.createOscillator();
    fogOscB.type = 'triangle';
    fogOscB.frequency.setValueAtTime(110.2, now); // slightly detuned A2
    const fogFilter = ctx.createBiquadFilter();
    fogFilter.type = 'lowpass';
    fogFilter.frequency.setValueAtTime(185, now);
    const fogGain = ctx.createGain();
    fogGain.gain.setValueAtTime(0, now);
    fogOscA.connect(fogFilter);
    fogOscB.connect(fogFilter);
    fogFilter.connect(fogGain);
    fogGain.connect(busGain);

    // Organic LFO modulating foliage & wind filter cutoff
    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.setValueAtTime(0.16, now);
    const lfoFoliageDepth = ctx.createGain();
    lfoFoliageDepth.gain.setValueAtTime(240, now);
    const lfoWindDepth = ctx.createGain();
    lfoWindDepth.gain.setValueAtTime(85, now);
    lfoOsc.connect(lfoFoliageDepth);
    lfoOsc.connect(lfoWindDepth);
    lfoFoliageDepth.connect(foliageFilter.frequency);
    lfoWindDepth.connect(windFilter.frequency);

    foliageSrc.start(now);
    windSrc.start(now + 0.05);
    rumbleSrc.start(now + 0.1);
    rainSrc.start(now + 0.02);
    fogOscA.start(now);
    fogOscB.start(now);
    lfoOsc.start(now);

    this.ambient = {
      busGain,
      foliageSrc,
      foliageFilter,
      foliageGain,
      windSrc,
      windFilter,
      windGain,
      rumbleSrc,
      rumbleFilter,
      rumbleGain,
      rainSrc,
      rainFilter,
      rainGain,
      fogOscA,
      fogOscB,
      fogFilter,
      fogGain,
      lfoOsc,
      lfoFoliageDepth,
      lfoWindDepth,
    };

    this.applyAmbientMix(this.lastAmbientState);
  }

  public updateAmbient(dt: number, state: AmbientStateInput): void {
    this.lastAmbientState = state;
    if (!this.ctx || !this.ambient) return;

    this.applyAmbientMix(state);

    if (this.muted || state.phase !== 'playing' || state.modalFrozen || dt <= 0) {
      return;
    }

    const profile = getAmbientProfile(state);

    // Occasional canopy/leaf rustle gusts
    if (profile.gustRate > 0) {
      this.gustTimer -= dt * profile.gustRate;
      if (this.gustTimer <= 0) {
        this.gustTimer = 0.65 + Math.random() * 0.9;
        this.playLeafGust(profile.foliageFreq);
      }
    }

    // Distant predator howls / jungle calls
    if (profile.howlRate > 0) {
      this.howlTimer -= dt * profile.howlRate;
      if (this.howlTimer <= 0) {
        this.howlTimer = 0.75 + Math.random() * 0.95;
        this.playDistantHowl(state.biomeId, state.weatherKind === 'dense_fog');
      }
    }

    // Delicate canopy/fernglade insect chirps
    if (profile.chirpRate > 0) {
      this.chirpTimer -= dt * profile.chirpRate;
      if (this.chirpTimer <= 0) {
        this.chirpTimer = 0.6 + Math.random() * 0.85;
        this.playCanopyChirp();
      }
    }

    // Echoing ruin stone drips
    if (profile.dripRate > 0) {
      this.dripTimer -= dt * profile.dripRate;
      if (this.dripTimer <= 0) {
        this.dripTimer = 0.55 + Math.random() * 0.95;
        this.playRuinsDrip();
      }
    }

    // Caldera steam/acid vents
    if (profile.ventRate > 0) {
      this.ventTimer -= dt * profile.ventRate;
      if (this.ventTimer <= 0) {
        this.ventTimer = 0.6 + Math.random() * 0.9;
        this.playThermalVent();
      }
    }

    // Close acid-rain caustic droplets
    if (profile.rainGain > 0.03) {
      this.rainSizzleTimer -= dt * (0.8 + state.weatherIntensity * 1.4);
      if (this.rainSizzleTimer <= 0) {
        this.rainSizzleTimer = 0.28 + Math.random() * 0.45;
        this.playAcidDrop();
      }
    }
  }

  private applyAmbientMix(state: AmbientStateInput): void {
    if (!this.ctx || !this.ambient) return;
    const now = this.ctx.currentTime;
    const profile = getAmbientProfile(state);
    const tc = 0.35;

    this.ambient.busGain.gain.setTargetAtTime(profile.masterScale, now, 0.22);
    this.ambient.foliageGain.gain.setTargetAtTime(profile.foliageGain, now, tc);
    this.ambient.foliageFilter.frequency.setTargetAtTime(profile.foliageFreq, now, tc);
    this.ambient.windGain.gain.setTargetAtTime(profile.windGain, now, tc);
    this.ambient.windFilter.frequency.setTargetAtTime(profile.windFreq, now, tc);
    this.ambient.rumbleGain.gain.setTargetAtTime(profile.rumbleGain, now, tc);
    this.ambient.rumbleFilter.frequency.setTargetAtTime(profile.rumbleFreq, now, tc);
    this.ambient.rainGain.gain.setTargetAtTime(profile.rainGain, now, tc);
    this.ambient.fogGain.gain.setTargetAtTime(profile.fogGain, now, tc);
  }

  private playLeafGust(centerFreq: number): void {
    if (!this.ctx || !this.ambient || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.9 + Math.random() * 0.7;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const startF = this.pitchJitter(centerFreq * 0.75, 0.15);
    filter.frequency.setValueAtTime(startF, now);
    filter.frequency.exponentialRampToValueAtTime(startF * 1.65, now + dur * 0.42);
    filter.frequency.exponentialRampToValueAtTime(startF * 0.8, now + dur);
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065 + Math.random() * 0.035, now + dur * 0.38);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambient.busGain);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  private playDistantHowl(biomeId: BiomeId, muffled: boolean): void {
    if (!this.ctx || !this.ambient || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = 1.5 + Math.random() * 0.9;
    const basePitch =
      biomeId === 'caldera' || biomeId === 'thermal_abyss'
        ? this.pitchJitter(145, 0.12)
        : biomeId === 'cavern'
          ? this.pitchJitter(330, 0.16)
          : biomeId === 'ruins'
            ? this.pitchJitter(215, 0.12)
            : this.pitchJitter(275, 0.14);

    const oscA = this.ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(basePitch * 0.88, now);
    oscA.frequency.exponentialRampToValueAtTime(basePitch * 1.24, now + dur * 0.35);
    oscA.frequency.exponentialRampToValueAtTime(basePitch * 0.72, now + dur);

    const oscB = this.ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(basePitch * 0.885, now);
    oscB.frequency.exponentialRampToValueAtTime(basePitch * 1.245, now + dur * 0.35);
    oscB.frequency.exponentialRampToValueAtTime(basePitch * 0.725, now + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(muffled ? basePitch * 1.35 : basePitch * 1.75, now);
    filter.Q.value = muffled ? 2.4 : 3.2;

    const gain = this.ctx.createGain();
    const peak = muffled ? 0.065 : 0.085;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + dur * 0.28);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambient.busGain);
    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + dur + 0.05);
    oscB.stop(now + dur + 0.05);
  }

  private playCanopyChirp(): void {
    if (!this.ctx || !this.ambient || this.muted) return;
    const now = this.ctx.currentTime;
    const pulses = Math.random() < 0.5 ? 2 : 3;
    const baseFreq = this.pitchJitter(2600, 0.22);

    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.065;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, t + 0.045);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.028, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

      osc.connect(gain);
      gain.connect(this.ambient.busGain);
      osc.start(t);
      osc.stop(t + 0.06);
    }
  }

  private playRuinsDrip(): void {
    if (!this.ctx || !this.ambient || this.muted) return;
    const now = this.ctx.currentTime;
    const freq = this.pitchJitter(680, 0.28);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.06);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.ambient.busGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  private playThermalVent(): void {
    if (!this.ctx || !this.ambient || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.55 + Math.random() * 0.4;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.pitchJitter(520, 0.2), now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + dur * 0.6);
    filter.Q.value = 1.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambient.busGain);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  private playAcidDrop(): void {
    if (!this.ctx || !this.ambient || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(this.pitchJitter(3400, 0.18), now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambient.busGain);
    src.start(now);
    src.stop(now + 0.1);
  }

  private pitchJitter(base: number, pct = 0.08): number {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  public playSlash(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Sharp whoosh noise
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.pitchJitter(1450), now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.14);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.17);

    // Bite/claw snap transient
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(this.pitchJitter(240), now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.22, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playThermalPulse(timeSec: number): void {
    if (timeSec - this.lastBreathSoundAt < 0.09) return;
    this.lastBreathSoundAt = timeSec;
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.pitchJitter(980, 0.12), now);
    filter.frequency.exponentialRampToValueAtTime(380, now + 0.12);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.02, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.14);
  }

  public playHit(heavy = false): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = heavy ? 'triangle' : 'square';
    osc.frequency.setValueAtTime(this.pitchJitter(heavy ? 150 : 210), now);
    osc.frequency.exponentialRampToValueAtTime(48, now + (heavy ? 0.15 : 0.08));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.36 : 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.09));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playEat(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Two-note crisp crunch + warm chime
    [320, 480].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(this.pitchJitter(freq), t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t + 0.08);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  public playEggBrace(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(74, now + 0.48);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.54);
  }

  public playEggLay(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Wet biological membrane release thrum
    const bioOsc = this.ctx.createOscillator();
    bioOsc.type = 'sine';
    bioOsc.frequency.setValueAtTime(155, now);
    bioOsc.frequency.exponentialRampToValueAtTime(86, now + 0.2);
    const bioGain = this.ctx.createGain();
    bioGain.gain.setValueAtTime(0.32, now);
    bioGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    bioOsc.connect(bioGain);
    bioGain.connect(this.masterGain);
    bioOsc.start(now);
    bioOsc.stop(now + 0.23);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(620, now);
      bp.frequency.exponentialRampToValueAtTime(1180, now + 0.14);
      bp.Q.value = 3.2;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.18, now + 0.03);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.18);
    }

    // Glistening egg resonance chime
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.2);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now + 0.04);
    osc.stop(now + 0.25);
  }

  public playHatch(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [440, 587.3, 880];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(this.pitchJitter(f, 0.03), t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  public playTelegraph(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.18);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playPlayerHurt(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playSplinter(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.pitchJitter(820), now);
    filter.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playGameOver(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [220, 174.6, 130.8].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.85, t + 0.28);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  public playLeap(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.24);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  /** One beat of the monstrous wings: a low thump under a broad airy whoosh. */
  public playWingFlap(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Broad air displaced by the membrane
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.pitchJitter(520), now);
    filter.frequency.exponentialRampToValueAtTime(170, now + 0.3);
    filter.Q.value = 0.9;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.36);

    // Heavy wing-root thump
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.pitchJitter(96), now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.2);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.3, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playPounceLand(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.32);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.48, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playReflect(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.08);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playNestClaim(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [329.6, 440, 659.2].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.08;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.26, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.42);
    });
  }

  public playBossAlert(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [98, 92.5].forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.85, now + 0.7);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  public playRoar(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Deep guttural fundamental + growl overtone
    [138, 96].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq * 1.25, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.58, now + 0.52);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.52);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(idx === 0 ? 0.34 : 0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.58);
    });

    // Breathy roar noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.Q.value = 1.4;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.24, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.46);
  }

  public playAcidSpit(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Wet pressurized venom-sac hiss
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, now);
    bp.frequency.exponentialRampToValueAtTime(760, now + 0.24);
    bp.Q.value = 2.2;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.27);

    // Guttural launch snap
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.16);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.22, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playAcidMelt(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1350, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.38);

    // Bubbling caustic pop
    [520, 740, 410].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.45, t + 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.08);
    });
  }

  public playEcholocationPing(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Sharp acoustic sonar chirp + 2 decaying cavern echo reflections
    const echoes = [
      { delay: 0, freq: 1180, endFreq: 540, peak: 0.24, dur: 0.28 },
      { delay: 0.19, freq: 920, endFreq: 460, peak: 0.11, dur: 0.24 },
      { delay: 0.42, freq: 720, endFreq: 390, peak: 0.055, dur: 0.22 },
    ];
    for (const e of echoes) {
      const t = now + e.delay;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(e.freq, t);
      osc.frequency.exponentialRampToValueAtTime(e.endFreq, t + e.dur);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(e.peak, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + e.dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + e.dur + 0.02);
    }
  }

  /* ----------------------- Living Site-501 residents ----------------------- */

  /** A dodo's indignant squawk: two nasal, pitch-bent notes (baw-KAW). */
  public playDodoSquawk(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [
      { at: 0, from: 640, to: 440, dur: 0.12, peak: 0.27 },
      { at: 0.11, from: 560, to: 330, dur: 0.17, peak: 0.21 },
    ];
    for (const n of notes) {
      if (!this.ctx || !this.masterGain) return;
      const t = now + n.at;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(this.pitchJitter(n.from, 0.06), t);
      osc.frequency.exponentialRampToValueAtTime(this.pitchJitter(n.to, 0.08), t + n.dur);

      // Nasal band-pass gives the "bawk" its kazoo-ish bite.
      const formant = this.ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(1080, t);
      formant.Q.value = 2.4;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(n.peak, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + n.dur + 0.02);
    }
  }

  /** Stubby wings flapping in panic: a handful of soft feathery puffs. */
  public playDodoFlutter(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.07;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(this.pitchJitter(780 - i * 55, 0.12), t);
      filter.Q.value = 1.1;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.13 - i * 0.02, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.09);
    }
  }

  /** A startled Site researcher: a short, wobbly, very human yelp. */
  public playResearcherYelp(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const base = this.pitchJitter(1, 0.1);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300 * base, now);
    osc.frequency.exponentialRampToValueAtTime(560 * base, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(330 * base, now + 0.23);

    // A fast wobble sells the panic.
    const vib = this.ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(27, now);
    const vibGain = this.ctx.createGain();
    vibGain.gain.setValueAtTime(22, now);
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    // Voice-ish formant.
    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(940, now);
    formant.Q.value = 1.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.3, now + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc.connect(formant);
    formant.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
    vib.start(now);
    vib.stop(now + 0.28);
  }

  /** A cornered researcher's trembling whimper. */
  public playResearcherCower(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.pitchJitter(235, 0.07), now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.32);

    const trem = this.ctx.createOscillator();
    trem.type = 'sine';
    trem.frequency.setValueAtTime(9.5, now);
    const tremGain = this.ctx.createGain();
    tremGain.gain.setValueAtTime(0.035, now);
    trem.connect(tremGain);
    tremGain.connect(osc.frequency);

    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(780, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    osc.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
    trem.start(now);
    trem.stop(now + 0.38);
  }

  /** A small greedy gulp — the matriarch finishing off a Site-501 resident. */
  public playResidentGulp(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /* ------------------------ Professor voices ------------------------ */

  /**
   * A synthesised professor voice: a short babble of vowel-like syllables
   * (a sawtooth through two moving formant band-passes), with a touch of
   * vibrato, an optional stereo position and a muffling low-pass + hall echo
   * that grow with distance. No samples — the "words" are shaped by the
   * formant frequencies and the syllable rhythm.
   */
  public playProfessorVoice(opts: ProfessorVoiceOptions = {}): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const basePitch = this.pitchJitter(opts.pitch ?? 128, 0.04);
    const dist = Math.max(0, Math.min(1, opts.distance ?? 0.25));
    const shout = opts.mode === 'shout';
    const syllableCount = Math.max(2, Math.min(7, opts.syllables ?? (shout ? 3 : 4)));

    // Output: overall level falls with distance, then optional stereo pan -> master.
    const out = ctx.createGain();
    out.gain.value = (shout ? 0.5 : 0.4) * (1 - dist * 0.58);
    let pan: StereoPannerNode | null = null;
    if (typeof ctx.createStereoPanner === 'function') {
      pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, opts.pan ?? 0));
      pan.connect(out);
    }
    out.connect(this.masterGain);
    const sink: AudioNode = pan ?? out;

    // Voice source: a sawtooth with a little human wobble.
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(basePitch, now);
    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.value = 5.0 + Math.random() * 1.6;
    const vibGain = ctx.createGain();
    vibGain.gain.value = basePitch * 0.035;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    // Two formant band-passes (F1/F2) fake the vowels; moved per syllable below.
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 4.5;
    f1.frequency.value = 520;
    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 6.5;
    f2.frequency.value = 1500;
    const f1Gain = ctx.createGain();
    f1Gain.gain.value = 1.0;
    const f2Gain = ctx.createGain();
    f2Gain.gain.value = 0.55;
    osc.connect(f1);
    osc.connect(f2);
    f1.connect(f1Gain);
    f2.connect(f2Gain);
    const voice = ctx.createGain();
    voice.gain.value = 0.0001;
    f1Gain.connect(voice);
    f2Gain.connect(voice);

    // Hall: a muffle low-pass, then direct + one echo tap.
    const muffle = ctx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = 2600 - dist * 1700;
    const echo = ctx.createDelay(0.6);
    echo.delayTime.value = 0.14 + Math.random() * 0.08;
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.value = 1400 - dist * 520;
    const echoGain = ctx.createGain();
    echoGain.gain.value = 0.18 + dist * 0.2;
    voice.connect(muffle);
    muffle.connect(sink);
    muffle.connect(echo);
    echo.connect(echoLp);
    echoLp.connect(echoGain);
    echoGain.connect(sink);

    // Syllables: vowel hops, pitch contour (statements fall, calls rise), tiny gaps.
    const vowelF1 = [420, 500, 640, 740, 360];
    const vowelF2 = [1100, 1450, 1850, 2300, 1250];
    let t = now;
    let endT = now;
    for (let i = 0; i < syllableCount; i++) {
      const dur = (shout ? 0.13 : 0.11) + Math.random() * 0.055;
      const gap = 0.022 + Math.random() * 0.03;
      const contour = shout
        ? i === syllableCount - 1
          ? 1.24
          : 0.95 + i * 0.06
        : 1.1 - i * 0.04;
      osc.frequency.setValueAtTime(basePitch * contour, t);
      osc.frequency.linearRampToValueAtTime(basePitch * contour * (shout ? 1.13 : 1.06), t + dur);
      const vi = Math.floor(Math.random() * vowelF1.length);
      f1.frequency.setValueAtTime(vowelF1[vi], t);
      f2.frequency.setValueAtTime(vowelF2[vi], t);
      voice.gain.setValueAtTime(0.0001, t);
      voice.gain.linearRampToValueAtTime(1, t + 0.016);
      voice.gain.setValueAtTime(0.82, t + dur * 0.7);
      voice.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      t += dur + gap;
      endT = t;
    }
    osc.start(now);
    osc.stop(endT + 0.04);
    vib.start(now);
    vib.stop(endT + 0.04);
  }

  /* ------------------- Pre-rendered professor voice clips ------------------- */

  /**
   * Starts fetching raw bytes for voice clips (public/voices/<id>.mp3) so the
   * first playback is instant. Safe to call before the first user gesture; the
   * bytes are decoded lazily on first play. Unknown/failed ids are ignored.
   */
  public preloadVoiceClips(ids: readonly string[]): void {
    if (typeof fetch !== 'function') return;
    for (const id of ids) {
      if (this.voiceRaw.has(id) || this.voiceBuffers.has(id) || this.voiceFailed.has(id)) continue;
      const url = voiceClipUrl(id);
      this.voiceRaw.set(
        id,
        fetch(url)
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .catch(() => null)
      );
    }
  }

  private async ensureVoiceBuffer(id: string): Promise<AudioBuffer | null> {
    const cached = this.voiceBuffers.get(id);
    if (cached) return cached;
    if (this.voiceFailed.has(id)) return null;
    let pending = this.voiceRaw.get(id);
    if (!pending) {
      this.preloadVoiceClips([id]);
      pending = this.voiceRaw.get(id);
    }
    if (!pending) return null;
    const bytes = await pending;
    const ctx = this.ctx;
    if (!bytes || !ctx) {
      this.voiceFailed.add(id);
      return null;
    }
    try {
      const buffer = await ctx.decodeAudioData(bytes.slice(0));
      this.voiceBuffers.set(id, buffer);
      return buffer;
    } catch {
      this.voiceFailed.add(id);
      return null;
    }
  }

  /**
   * Plays a pre-rendered voice clip through the same distance / pan / echo
   * chain as the synthesised professor voice, so real TTS lines still sound
   * like they come from across the lab. The clip is fetched and decoded lazily
   * (call preloadVoiceClips first for instant playback). If the asset is
   * missing or undecodable, falls back to playProfessorVoice so the professor
   * still has a voice.
   */
  public playVoiceClip(id: string, opts: VoiceClipOptions = {}): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    void this.ensureVoiceBuffer(id).then((buffer) => {
      // The engine may have been disposed (or muted) while the clip loaded.
      if (!this.ctx || !this.masterGain) return;
      if (buffer) {
        this.playVoiceBuffer(buffer, opts);
        return;
      }
      const fallback = opts.fallback ?? {};
      this.playProfessorVoice({ ...fallback, pan: opts.pan, distance: opts.distance });
    });
  }

  /**
   * A soft limiter on the voice bus (threshold -3 dBFS, 20:1). Voices are the only
   * thing we stack on purpose — a capture shriek + the dragged-in scream + the TTS
   * word, then the dying wail + the TTS word + the gulp — and without this the sum
   * would hard-clip at the master. Single voices pass through essentially unchanged.
   */
  private ensureVoiceLimiter(): DynamicsCompressorNode | null {
    if (!this.ctx || !this.masterGain) return null;
    if (!this.voiceLimiter) {
      const c = this.ctx.createDynamicsCompressor();
      c.threshold.value = -3;
      c.knee.value = 4;
      c.ratio.value = 20;
      c.attack.value = 0.002;
      c.release.value = 0.12;
      c.connect(this.masterGain);
      this.voiceLimiter = c;
    }
    return this.voiceLimiter;
  }

  private playVoiceBuffer(buffer: AudioBuffer, opts: VoiceClipOptions): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const dist = Math.max(0, Math.min(1, opts.distance ?? 0.25));

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    // Overall level falls with distance; optional stereo pan -> voice limiter -> master.
    const out = ctx.createGain();
    out.gain.value = (opts.gain ?? 1) * (1 - dist * 0.5);
    let pan: StereoPannerNode | null = null;
    if (typeof ctx.createStereoPanner === 'function') {
      pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, opts.pan ?? 0));
      pan.connect(out);
    }
    out.connect(this.ensureVoiceLimiter() ?? this.masterGain);
    const sink: AudioNode = pan ?? out;

    // Hall: muffle low-pass that closes with distance, plus one echo tap. A bright
    // close-up scream keeps the top end open (still narrowing as it gets farther away).
    const muffle = ctx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = opts.bright ? 9500 - dist * 3000 : 2600 - dist * 1700;
    source.connect(muffle);
    muffle.connect(sink);

    if (dist > 0.08) {
      const echo = ctx.createDelay(0.6);
      echo.delayTime.value = 0.14 + Math.random() * 0.08;
      const echoLp = ctx.createBiquadFilter();
      echoLp.type = 'lowpass';
      echoLp.frequency.value = 1400 - dist * 520;
      const echoGain = ctx.createGain();
      echoGain.gain.value = 0.16 + dist * 0.22;
      muffle.connect(echo);
      echo.connect(echoLp);
      echoLp.connect(echoGain);
      echoGain.connect(sink);
    }

    source.start(now);
  }

  /* ------------------------- The Prime's wind tongue ------------------------ */

  /** Wind tongue windup: an airy hiss that rises and gathers for the dash. */
  public playWindCharge(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.0;
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1750, now + 0.58);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.48);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.64);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.66);
  }

  /** Wind tongue launch: a ripping dash whoosh with a low doppler body. */
  public playWindDash(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Ripping air
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(300, now + 0.44);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.46, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.52);

    // Falling doppler body
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.34);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.3, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  /* -------------------- Jungle camp: cameras, streams, rifles ---------------- */

  /** Camera REC beep: two quick bright beeps as a vlogger starts filming. */
  public playCameraBeep(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.13].forEach((offset, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i === 0 ? 1320 : 1760, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  /** Livestream goes live: a rising three-note chime under the camera beep. */
  public playStreamStart(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [784, 988, 1319].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.085;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.2);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  /** A soft chat tick when the livestream chat moves. */
  public playStreamChat(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(900, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.05);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.05, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.075);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** The feed dies: a falling two-note "offline" tone. */
  public playStreamEnd(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [659, 392].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.16;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.82, t + 0.2);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  /** Adventure hunter's rifle: a sharp noise crack with a low thump. */
  public playRifleShot(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    bp.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.26);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.16);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.34, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }
}
