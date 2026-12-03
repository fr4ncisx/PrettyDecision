import {
  RADIO_CHANGE_TUNING_MS,
  RADIO_DEFAULT_VOLUME,
  RADIO_MAX_VOLUME,
  RADIO_MIN_VOLUME,
  RADIO_TURN_ON_TUNING_MS,
  type AcMode,
  type DrinkChoice
} from '../../../shared/protocol.js';
import { getDrinkSwitchTiming } from '../art/drinkAppearance.js';
import { RADIO_STATIONS } from './radioStations.js';
import { scheduleRadioBar } from './radioSynth.js';

export function computeSafeRadioMasterGain(volumePercent: number): number {
  const clamped = Math.min(RADIO_MAX_VOLUME, Math.max(RADIO_MIN_VOLUME, volumePercent));
  if (clamped <= 0) {
    return 0;
  }
  return Math.pow(clamped / 100, 1.35) * 0.48;
}

export interface RadioSyncTiming {
  anchorAt: number | null;
  tuningMs: number;
  nowMs: number;
}

export interface RadioPlaybackPosition {
  remainingStaticMs: number;
  barIndex: number;
  nextBarDelayMs: number;
}

export function computeRadioPlaybackPosition(opts: {
  stationBarMs: number;
  anchorAt: number | null;
  tuningMs: number;
  nowMs: number;
}): RadioPlaybackPosition {
  const safeBarMs = Math.max(200, opts.stationBarMs);
  const safeTuningMs = Math.max(0, opts.tuningMs);
  if (opts.anchorAt === null) {
    return { remainingStaticMs: 0, barIndex: 0, nextBarDelayMs: 0 };
  }
  const elapsedMs = Math.max(0, opts.nowMs - opts.anchorAt);
  if (elapsedMs < safeTuningMs) {
    return {
      remainingStaticMs: safeTuningMs - elapsedMs,
      barIndex: 0,
      nextBarDelayMs: 0
    };
  }
  const musicElapsedMs = elapsedMs - safeTuningMs;
  const barIndex = Math.floor(musicElapsedMs / safeBarMs);
  const offsetInBarMs = musicElapsedMs % safeBarMs;
  return {
    remainingStaticMs: 0,
    barIndex,
    nextBarDelayMs: offsetInBarMs === 0 ? 0 : safeBarMs - offsetInBarMs
  };
}

export class RetroAudio {
  private ctx: AudioContext | null = null;
  private sfxEnabled: boolean;
  private musicEnabled: boolean;

  constructor(initialSettings?: { sfxEnabled?: boolean; musicEnabled?: boolean }) {
    this.sfxEnabled = initialSettings?.sfxEnabled ?? true;
    this.musicEnabled = initialSettings?.musicEnabled ?? true;
  }
  private sfxTimers = new Set<number>();
  private radioOn = false;
  private radioStep = 0;
  private radioStationIndex = -1;
  private radioAnchorAt: number | null = null;
  private radioTuningMs = 0;
  private radioClockOffsetMs = 0;
  private radioSessionSeq = 0;
  private radioTimer: number | null = null;
  private radioAlignTimer: number | null = null;
  private radioTuningTimer: number | null = null;
  private radioSources = new Set<AudioScheduledSourceNode>();
  private radioMasterGain: GainNode | null = null;
  private radioLimiter: DynamicsCompressorNode | null = null;
  private radioVolumePercent = RADIO_DEFAULT_VOLUME;
  private catBuffers: Partial<Record<'throw' | 'pet', AudioBuffer>> = {};
  private catLoadPromise: Promise<void> | null = null;
  private catPlayback: { sources: Set<AudioScheduledSourceNode>; output: GainNode } | null = null;
  private acOn = false;
  private acMode: AcMode = 'cool';
  private acTemp = 24;
  private acHumPlayback: { sources: AudioScheduledSourceNode[]; output: GainNode } | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') {
      return null;
    }
    const AudioCtor = window.AudioContext;
    if (!AudioCtor) {
      return null;
    }
    if (!this.ctx) {
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    void this.ensureCatBuffers(ctx);
    const startIfRunning = () => {
      if (this.ctx !== ctx || ctx.state !== 'running') {
        return;
      }
      if (this.sfxEnabled && this.acOn && !this.acHumPlayback) {
        this.syncAcHum();
      }
      if (!this.musicEnabled || !this.radioOn) {
        return;
      }
      if (this.radioTuningTimer === null && this.radioAlignTimer === null && this.radioTimer === null) {
        this.syncActiveRadioPlayback(this.radioSessionSeq);
      }
    };

    if (ctx.state === 'suspended') {
      try {
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
      }
      void ctx.resume().then(startIfRunning).catch(() => undefined);
      return;
    }
    startIfRunning();
  }

  private ensureCatBuffers(ctx: AudioContext): Promise<void> {
    if (this.catBuffers.throw && this.catBuffers.pet) {
      return Promise.resolve();
    }
    if (this.catLoadPromise) {
      return this.catLoadPromise;
    }
    if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      return Promise.resolve();
    }
    const fetchOne = async (mode: 'throw' | 'pet', url: string) => {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          return;
        }
        const bytes = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(bytes);
        if (this.ctx === ctx) {
          this.catBuffers[mode] = decoded;
        }
      } catch {
      }
    };
    this.catLoadPromise = Promise.all([
      fetchOne('throw', './assets/sfx_cat_meow.mp3'),
      fetchOne('pet', './assets/sfx_cat_pet.mp3')
    ]).then(() => undefined);
    return this.catLoadPromise;
  }

  private withAudio(fn: (ctx: AudioContext, now: number) => void): void {
    if (!this.sfxEnabled) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'running') {
      fn(ctx, ctx.currentTime);
      return;
    }
    void ctx.resume().then(() => {
      if (this.sfxEnabled && this.ctx === ctx && ctx.state === 'running') {
        fn(ctx, ctx.currentTime);
      }
    });
  }

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public toggleSfx(): boolean {
    this.sfxEnabled = !this.sfxEnabled;
    if (!this.sfxEnabled) {
      this.clearSfxTimers();
      this.stopCatPlayback();
      this.stopAcHum();
    } else if (this.acOn) {
      this.syncAcHum();
    }
    return this.sfxEnabled;
  }

  private scheduleSfx(fn: () => void, delayMs: number): void {
    if (!this.sfxEnabled || typeof window === 'undefined') {
      return;
    }
    const id = window.setTimeout(() => {
      this.sfxTimers.delete(id);
      if (this.sfxEnabled) {
        fn();
      }
    }, delayMs);
    this.sfxTimers.add(id);
  }

  private clearSfxTimers(): void {
    if (typeof window === 'undefined') {
      this.sfxTimers.clear();
      return;
    }
    for (const id of this.sfxTimers) {
      window.clearTimeout(id);
    }
    this.sfxTimers.clear();
  }

  private withMusicAudio(fn: (ctx: AudioContext, now: number) => void): void {
    if (!this.musicEnabled) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'running') {
      fn(ctx, ctx.currentTime);
      return;
    }
    void ctx.resume().then(() => {
      if (this.musicEnabled && this.ctx === ctx && ctx.state === 'running') {
        fn(ctx, ctx.currentTime);
      }
    });
  }

  private getCurrentRadioNowMs(): number {
    return Date.now() + this.radioClockOffsetMs;
  }

  public toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    if (this.musicEnabled) {
      if (this.radioOn) {
        this.syncActiveRadioPlayback(this.radioSessionSeq);
      }
    } else {
      this.stopRadioPlayback();
    }
    return this.musicEnabled;
  }

  public getRadioStationCount(): number {
    return RADIO_STATIONS.length;
  }

  public getCurrentRadioStationIndex(): number {
    return Math.max(0, this.radioStationIndex);
  }

  public getCurrentRadioStationLabel(): string {
    const station = RADIO_STATIONS[this.getCurrentRadioStationIndex()] ?? RADIO_STATIONS[0]!;
    return station.label;
  }

  public getRadioVolume(): number {
    return this.radioVolumePercent;
  }

  public setRadioVolume(volumePercent: number): number {
    const clamped = Math.round(Math.min(RADIO_MAX_VOLUME, Math.max(RADIO_MIN_VOLUME, volumePercent)));
    this.radioVolumePercent = clamped;
    if (this.radioMasterGain && this.ctx) {
      const targetGain = computeSafeRadioMasterGain(clamped);
      const param = this.radioMasterGain.gain;
      if (typeof (param as AudioParam & { setTargetAtTime?: unknown }).setTargetAtTime === 'function') {
        param.setTargetAtTime(targetGain, this.ctx.currentTime, 0.02);
      } else {
        param.setValueAtTime(targetGain, this.ctx.currentTime);
      }
    }
    return clamped;
  }

  public playRadioAntennaMove(): void {
    this.noiseSweep(0.055, 2900, 1450, 0.045);
    this.tone(1680, 1180, 0.032, 'triangle', 0.055);
    this.scheduleSfx(() => {
      this.tone(1380, 860, 0.026, 'sine', 0.04);
    }, 28);
  }

  private normalizeStationIndex(index: number): number {
    const count = RADIO_STATIONS.length;
    return ((Math.trunc(index) % count) + count) % count;
  }

  public playPaddleLift(): void {
    this.tone(240, 390, 0.09, 'triangle', 0.14);
  }

  public playPaperSlide(): void {
    this.noiseSweep(0.22, 1100, 750, 0.08);
  }

  public playPaperFlip(): void {
    this.noiseSweep(0.08, 1700, 2100, 0.1);
    this.tone(520, 680, 0.06, 'sine', 0.07);
  }

  public playPencilTick(): void {
    this.noiseSweep(0.04, 2400, 2000, 0.04);
  }

  public playBell(): void {
    this.tone(1046, 1046, 0.34, 'sine', 0.16);
    this.tone(1568, 1568, 0.24, 'triangle', 0.07);
  }

  public playWoodTap(): void {
    this.tone(150, 88, 0.08, 'triangle', 0.16);
  }

  public playLampPull(): void {
    this.tone(1280, 920, 0.03, 'square', 0.05);
    this.scheduleSfx(() => {
      this.tone(420, 230, 0.055, 'triangle', 0.11);
    }, 75);
  }

  public playRemoteClick(): void {
    this.tone(1460, 820, 0.025, 'square', 0.045);
    this.scheduleSfx(() => {
      this.tone(620, 360, 0.035, 'triangle', 0.08);
    }, 28);
  }

  public playBatterySnap(): void {
    this.tone(980, 520, 0.032, 'square', 0.055);
    this.scheduleSfx(() => {
      this.tone(1320, 680, 0.03, 'triangle', 0.085);
    }, 30);
    this.scheduleSfx(() => {
      this.tone(560, 310, 0.04, 'triangle', 0.08);
    }, 68);
  }

  public playRadioPowerSwitch(isOn: boolean): void {
    this.noiseSweep(0.026, isOn ? 2450 : 1950, isOn ? 1150 : 880, 0.09);
    this.tone(isOn ? 820 : 680, isOn ? 340 : 250, 0.032, 'triangle', 0.095);
    this.scheduleSfx(() => {
      this.tone(isOn ? 1180 : 490, isOn ? 580 : 190, 0.024, 'square', 0.042);
    }, 18);
  }

  public playRadioDialDetent(): void {
    this.noiseSweep(0.022, 2100, 1380, 0.065);
    this.tone(760, 410, 0.028, 'triangle', 0.07);
  }

  public setRadioState(
    on: boolean,
    animateTuning = false,
    stationIndex?: number,
    timing?: RadioSyncTiming
  ): number {
    const normalizedTarget = stationIndex === undefined ? undefined : this.normalizeStationIndex(stationIndex);
    const sameTiming =
      timing !== undefined &&
      this.radioAnchorAt === timing.anchorAt &&
      this.radioTuningMs === timing.tuningMs;
    if (
      on === this.radioOn &&
      (!on || normalizedTarget === undefined || normalizedTarget === this.getCurrentRadioStationIndex()) &&
      (sameTiming || (!animateTuning && timing === undefined))
    ) {
      return 0;
    }

    const wasOn = this.radioOn;
    this.radioSessionSeq += 1;
    const seq = this.radioSessionSeq;
    this.radioOn = on;
    this.stopRadioPlayback();
    if (!on) {
      this.radioAnchorAt = null;
      this.radioTuningMs = 0;
      if (wasOn && (animateTuning || timing !== undefined)) {
        this.playRadioPowerOffTail(seq);
      }
      return 0;
    }

    if (normalizedTarget !== undefined) {
      this.radioStationIndex = normalizedTarget;
      this.radioStep = 0;
    } else if (!wasOn) {
      this.radioStationIndex = (this.radioStationIndex + 1) % RADIO_STATIONS.length;
      this.radioStep = 0;
    }

    if (timing) {
      this.radioClockOffsetMs = timing.nowMs - Date.now();
      this.radioAnchorAt = timing.anchorAt;
      this.radioTuningMs = timing.tuningMs;
      return this.syncActiveRadioPlayback(seq);
    }

    const localNow = this.getCurrentRadioNowMs();
    const tuningMs = animateTuning ? RADIO_TURN_ON_TUNING_MS : 0;
    this.radioAnchorAt = localNow;
    this.radioTuningMs = tuningMs;
    return this.syncActiveRadioPlayback(seq);
  }

  public tuneRadioStation(
    stationIndex: number,
    animateTuning = true,
    timing?: RadioSyncTiming
  ): number {
    const normalizedTarget = this.normalizeStationIndex(stationIndex);
    if (
      timing !== undefined &&
      this.radioOn &&
      this.radioStationIndex === normalizedTarget &&
      this.radioAnchorAt === timing.anchorAt &&
      this.radioTuningMs === timing.tuningMs
    ) {
      return 0;
    }

    this.radioSessionSeq += 1;
    const seq = this.radioSessionSeq;
    this.radioOn = true;
    this.stopRadioPlayback();
    this.radioStationIndex = normalizedTarget;
    this.radioStep = 0;

    if (timing) {
      this.radioClockOffsetMs = timing.nowMs - Date.now();
      this.radioAnchorAt = timing.anchorAt;
      this.radioTuningMs = timing.tuningMs;
      return this.syncActiveRadioPlayback(seq);
    }

    const localNow = this.getCurrentRadioNowMs();
    const tuningMs = animateTuning ? RADIO_CHANGE_TUNING_MS : 0;
    this.radioAnchorAt = localNow;
    this.radioTuningMs = tuningMs;
    return this.syncActiveRadioPlayback(seq);
  }

  private syncActiveRadioPlayback(seq: number): number {
    if (!this.radioOn || this.radioSessionSeq !== seq) {
      return 0;
    }
    const station = RADIO_STATIONS[this.getCurrentRadioStationIndex()] ?? RADIO_STATIONS[0]!;
    const pos = computeRadioPlaybackPosition({
      stationBarMs: station.barMs,
      anchorAt: this.radioAnchorAt,
      tuningMs: this.radioTuningMs,
      nowMs: this.getCurrentRadioNowMs()
    });

    if (pos.remainingStaticMs > 0) {
      this.radioStep = 0;
      if (!this.musicEnabled) {
        return pos.remainingStaticMs;
      }
      const isFreshPowerOn =
        this.radioTuningMs >= RADIO_TURN_ON_TUNING_MS &&
        pos.remainingStaticMs >= this.radioTuningMs - 550;
      if (isFreshPowerOn) {
        this.playRadioPowerOnThump(seq);
      }
      this.playRadioStaticBurst(pos.remainingStaticMs / 1000, seq, isFreshPowerOn);
      if (typeof window !== 'undefined') {
        this.radioTuningTimer = window.setTimeout(() => {
          this.radioTuningTimer = null;
          if (this.radioOn && this.radioSessionSeq === seq && this.musicEnabled) {
            this.startRadioStationLoop();
          }
        }, pos.remainingStaticMs);
      }
      return pos.remainingStaticMs;
    }

    if (!this.musicEnabled) {
      return 0;
    }

    if (pos.nextBarDelayMs > 0 && typeof window !== 'undefined') {
      this.radioStep = pos.barIndex + 1;
      this.radioAlignTimer = window.setTimeout(() => {
        this.radioAlignTimer = null;
        if (this.radioOn && this.radioSessionSeq === seq && this.musicEnabled) {
          this.startRadioStationLoop();
        }
      }, pos.nextBarDelayMs);
      return 0;
    }

    this.radioStep = pos.barIndex;
    this.startRadioStationLoop();
    return 0;
  }

  public playCoffeeSip(): void {
    this.noiseSweep(0.18, 620, 1680, 0.11);
    this.tone(320, 470, 0.14, 'sine', 0.05);
    this.scheduleSfx(() => {
      this.tone(860, 920, 0.06, 'sine', 0.06);
    }, 170);
  }

  public playCoffeeRefill(): void {
    this.noiseSweep(0.42, 480, 960, 0.06);
    this.tone(330, 440, 0.12, 'sine', 0.05);
    this.scheduleSfx(() => {
      this.tone(440, 560, 0.12, 'sine', 0.05);
    }, 210);
    this.scheduleSfx(() => {
      this.tone(560, 690, 0.14, 'sine', 0.055);
    }, 430);
  }

  public playCatMeow(mode: 'throw' | 'pet' = 'throw'): void {
    if (!this.sfxEnabled || this.catPlayback) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    void this.ensureCatBuffers(ctx);
    if (ctx.state !== 'running') {
      return;
    }
    try {
      const cached = this.catBuffers[mode];
      if (cached) {
        this.playBufferedCat(ctx, cached, ctx.currentTime, mode);
      } else {
        this.playCatMeowSynth(ctx, ctx.currentTime, mode);
      }
    } catch {
      this.stopCatPlayback();
    }
  }

  private trackCatPlayback(sources: AudioScheduledSourceNode[], output: GainNode): void {
    const playback = { sources: new Set(sources), output };
    this.catPlayback = playback;
    for (const source of sources) {
      source.onended = () => {
        source.onended = null;
        source.disconnect();
        playback.sources.delete(source);
        if (playback.sources.size === 0) {
          output.disconnect();
          if (this.catPlayback === playback) {
            this.catPlayback = null;
          }
        }
      };
    }
  }

  private stopCatPlayback(): void {
    const playback = this.catPlayback;
    this.catPlayback = null;
    if (!playback) {
      return;
    }
    for (const source of playback.sources) {
      source.onended = null;
      try {
        source.stop(this.ctx?.currentTime ?? 0);
      } catch {
      }
      source.disconnect();
    }
    playback.output.disconnect();
  }

  private playBufferedCat(
    ctx: AudioContext,
    buffer: AudioBuffer,
    when: number,
    mode: 'throw' | 'pet'
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(mode === 'pet' ? 0.45 : 0.42, when);
    src.connect(gain);
    gain.connect(ctx.destination);
    this.trackCatPlayback([src], gain);
    src.start(when);
  }

  private playCatMeowSynth(ctx: AudioContext, now: number, mode: 'throw' | 'pet'): void {
    const isPet = mode === 'pet';
    const endAt = isPet ? now + 2 : now + 0.24;

    const master = ctx.createGain();
    master.gain.setValueAtTime(isPet ? 1 : 1.15, now);
    master.connect(ctx.destination);

    if (isPet) {
      master.gain.setValueAtTime(1, endAt - 0.15);
      master.gain.linearRampToValueAtTime(0, endAt);
      const purrOsc = ctx.createOscillator();
      purrOsc.type = 'triangle';
      purrOsc.frequency.setValueAtTime(112, now);
      purrOsc.frequency.exponentialRampToValueAtTime(126, now + 0.12);

      const purrLfo = ctx.createOscillator();
      purrLfo.type = 'sine';
      purrLfo.frequency.setValueAtTime(26, now);

      const purrLfoDepth = ctx.createGain();
      purrLfoDepth.gain.setValueAtTime(0.012, now);

      const purrGain = ctx.createGain();
      purrGain.gain.setValueAtTime(0.001, now);
      purrGain.gain.linearRampToValueAtTime(0.016, now + 0.04);
      purrGain.gain.exponentialRampToValueAtTime(0.001, endAt);

      purrLfo.connect(purrLfoDepth);
      purrLfoDepth.connect(purrGain.gain);
      purrOsc.connect(purrGain);
      purrGain.connect(master);

      this.trackCatPlayback([purrOsc, purrLfo], master);
      purrLfo.start(now);
      purrOsc.start(now);
      purrLfo.stop(endAt);
      purrOsc.stop(endAt);
      return;
    }

    const voiceStart = now;
    const schedulePitch = (osc: OscillatorNode) => {
      osc.frequency.setValueAtTime(460, voiceStart);
      osc.frequency.exponentialRampToValueAtTime(545, voiceStart + 0.055);
      osc.frequency.exponentialRampToValueAtTime(495, voiceStart + 0.14);
      osc.frequency.exponentialRampToValueAtTime(415, endAt);
    };

    const glottalSource = ctx.createOscillator();
    glottalSource.type = 'sawtooth';
    schedulePitch(glottalSource);

    const glottalWarmth = ctx.createBiquadFilter();
    glottalWarmth.type = 'lowpass';
    glottalWarmth.Q.value = 0.7;
    glottalWarmth.frequency.setValueAtTime(1500, voiceStart);
    glottalSource.connect(glottalWarmth);

    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 4.2;
    f1.frequency.setValueAtTime(340, voiceStart);
    f1.frequency.exponentialRampToValueAtTime(760, voiceStart + 0.085);
    f1.frequency.exponentialRampToValueAtTime(410, endAt);

    const f1Gain = ctx.createGain();
    f1Gain.gain.setValueAtTime(0.001, voiceStart);
    f1Gain.gain.linearRampToValueAtTime(0.044, voiceStart + 0.025);
    f1Gain.gain.exponentialRampToValueAtTime(0.001, endAt);

    glottalWarmth.connect(f1);
    f1.connect(f1Gain);
    f1Gain.connect(master);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 5;
    f2.frequency.setValueAtTime(1020, voiceStart);
    f2.frequency.exponentialRampToValueAtTime(1580, voiceStart + 0.06);
    f2.frequency.exponentialRampToValueAtTime(1260, voiceStart + 0.11);
    f2.frequency.exponentialRampToValueAtTime(820, endAt);

    const f2Gain = ctx.createGain();
    f2Gain.gain.setValueAtTime(0.001, voiceStart);
    f2Gain.gain.linearRampToValueAtTime(0.022, voiceStart + 0.025);
    f2Gain.gain.exponentialRampToValueAtTime(0.001, endAt);

    glottalWarmth.connect(f2);
    f2.connect(f2Gain);
    f2Gain.connect(master);

    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    schedulePitch(bodyOsc);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, voiceStart);
    bodyGain.gain.linearRampToValueAtTime(0.016, voiceStart + 0.025);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, endAt);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(master);

    this.trackCatPlayback([glottalSource, bodyOsc], master);
    glottalSource.start(voiceStart);
    bodyOsc.start(voiceStart);
    glottalSource.stop(endAt + 0.02);
    bodyOsc.stop(endAt + 0.02);
  }

  public playYerbaPour(): void {
    this.noiseSweep(0.32, 1850, 1080, 0.07);
    this.tone(165, 110, 0.08, 'triangle', 0.06);
    this.scheduleSfx(() => {
      this.noiseSweep(0.11, 2250, 1380, 0.055);
    }, 110);
    this.scheduleSfx(() => {
      this.noiseSweep(0.09, 2050, 1280, 0.045);
    }, 220);
  }

  public playWaterPour(): void {
    this.noiseSweep(0.88, 690, 1220, 0.065);
    this.tone(360, 560, 0.28, 'sine', 0.038);
    this.scheduleSfx(() => {
      this.tone(480, 690, 0.26, 'sine', 0.04);
    }, 290);
    this.scheduleSfx(() => {
      this.tone(590, 790, 0.24, 'sine', 0.042);
    }, 590);
  }

  public playMateSip(isLastSip: boolean): void {
    if (isLastSip) {
      this.noiseSweep(0.46, 1280, 2950, 0.15);
      this.tone(190, 410, 0.28, 'sawtooth', 0.045);
      this.scheduleSfx(() => {
        this.noiseSweep(0.08, 2550, 1650, 0.13);
        this.tone(640, 1120, 0.06, 'triangle', 0.06);
      }, 120);
      this.scheduleSfx(() => {
        this.noiseSweep(0.09, 2750, 1480, 0.14);
        this.tone(720, 1240, 0.065, 'triangle', 0.065);
      }, 245);
      this.scheduleSfx(() => {
        this.tone(940, 620, 0.07, 'sine', 0.055);
      }, 365);
      return;
    }

    this.noiseSweep(0.28, 920, 1940, 0.11);
    this.tone(270, 540, 0.22, 'sine', 0.055);
    this.scheduleSfx(() => {
      this.tone(860, 1140, 0.055, 'sine', 0.058);
    }, 205);
  }

  public playYerbaEmpty(): void {
    this.tone(175, 92, 0.08, 'triangle', 0.12);
    this.scheduleSfx(() => {
      this.noiseSweep(0.16, 1520, 620, 0.075);
    }, 80);
  }

  public playClap(): void {
    const clapOnce = () => {
      this.noiseSweep(0.07, 1450, 880, 0.14);
      this.tone(185, 108, 0.05, 'triangle', 0.09);
    };
    this.scheduleSfx(clapOnce, 220);
    this.scheduleSfx(clapOnce, 540);
    this.scheduleSfx(clapOnce, 860);
  }

  public playFingerWiggle(): void {
    for (let i = 0; i < 4; i++) {
      this.scheduleSfx(() => {
        this.noiseSweep(0.05, 2200 + i * 180, 1750, 0.025);
        this.tone(420 + i * 35, 380 + i * 30, 0.04, 'sine', 0.025);
      }, i * 180);
    }
  }

  public playShrug(): void {
    this.tone(290, 410, 0.16, 'triangle', 0.08);
    this.scheduleSfx(() => {
      this.tone(380, 520, 0.22, 'sine', 0.085);
    }, 180);
  }

  public playHighFive(): void {
    this.noiseSweep(0.09, 1780, 940, 0.16);
    this.tone(220, 128, 0.06, 'triangle', 0.12);
    this.tone(740, 990, 0.11, 'sine', 0.06);
  }

  public playHeart(): void {
    this.tone(523.25, 587.33, 0.12, 'sine', 0.085);
    this.scheduleSfx(() => {
      this.tone(659.25, 783.99, 0.22, 'sine', 0.095);
    }, 110);
  }

  public playRoundReset(): void {
    this.tone(360, 260, 0.12, 'triangle', 0.1);
  }

  public playDrinkSwitch(targetDrink: DrinkChoice = 'coffee'): void {
    const { landingAudioMs } = getDrinkSwitchTiming(targetDrink);
    this.noiseSweep(0.14, 980, 1480, 0.055);
    this.tone(240, 360, 0.09, 'triangle', 0.07);
    this.scheduleSfx(() => {
      this.noiseSweep(0.06, 1180, 620, 0.06);
      this.tone(165, 92, 0.07, 'sine', 0.09);
      this.tone(440, 560, 0.065, 'triangle', 0.075);
    }, landingAudioMs);
    this.scheduleSfx(() => {
      this.tone(580, 720, 0.075, 'sine', 0.07);
    }, landingAudioMs + 55);
  }

  public playAcBeep(kind: 'power_on' | 'power_off' | 'step' | 'mode'): void {
    if (kind === 'power_on') {
      this.tone(1980, 2240, 0.055, 'sine', 0.055);
      this.scheduleSfx(() => {
        this.tone(2460, 2640, 0.07, 'sine', 0.06);
      }, 65);
      return;
    }
    if (kind === 'power_off') {
      this.tone(2200, 1520, 0.085, 'sine', 0.055);
      return;
    }
    if (kind === 'mode') {
      this.tone(2100, 2320, 0.045, 'sine', 0.05);
      return;
    }
    this.tone(2280, 2280, 0.042, 'sine', 0.05);
  }

  public setAcState(acOn: boolean, acMode: AcMode, acTemp: number): void {
    const changed = this.acOn !== acOn || this.acMode !== acMode || this.acTemp !== acTemp;
    this.acOn = acOn;
    this.acMode = acMode;
    this.acTemp = acTemp;
    if (!acOn || !this.sfxEnabled) {
      this.stopAcHum();
      return;
    }
    if (changed || !this.acHumPlayback) {
      this.syncAcHum();
    }
  }

  private syncAcHum(): void {
    this.stopAcHum();
    if (!this.acOn || !this.sfxEnabled) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') {
      return;
    }
    const now = ctx.currentTime;
    const output = ctx.createGain();
    output.gain.setValueAtTime(0.001, now);
    output.gain.linearRampToValueAtTime(1, now + 0.18);
    output.connect(ctx.destination);

    const frames = Math.max(1024, Math.floor(ctx.sampleRate * 1.2));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let smooth = 0;
    for (let i = 0; i < frames; i++) {
      const white = Math.random() * 2 - 1;
      smooth = smooth * 0.86 + white * 0.14;
      data[i] = smooth;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = buffer;
    noiseSrc.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    const filterFreq =
      this.acMode === 'cool'
        ? 390 + (30 - this.acTemp) * 8
        : 255 + (this.acTemp - 16) * 5;
    filter.frequency.setValueAtTime(filterFreq, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.022, now);
    noiseSrc.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(output);

    const humOsc = ctx.createOscillator();
    humOsc.type = 'sine';
    humOsc.frequency.setValueAtTime(this.acMode === 'cool' ? 66 : 58, now);
    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(0.005, now);
    humOsc.connect(humGain);
    humGain.connect(output);

    this.acHumPlayback = { sources: [noiseSrc, humOsc], output };
    noiseSrc.start(now);
    humOsc.start(now);
  }

  private stopAcHum(): void {
    const playback = this.acHumPlayback;
    this.acHumPlayback = null;
    if (!playback) {
      return;
    }
    const stopAt = this.ctx?.currentTime ?? 0;
    for (const src of playback.sources) {
      try {
        src.stop(stopAt);
        src.disconnect();
      } catch {
      }
    }
    try {
      playback.output.disconnect();
    } catch {
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    wave: OscillatorType,
    volume: number
  ): void {
    this.withAudio((ctx, now) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    });
  }

  private noiseSweep(
    durationSec: number,
    freqStart: number,
    freqEnd: number,
    volume: number
  ): void {
    this.withAudio((ctx, now) => {
      const frames = Math.floor(ctx.sampleRate * durationSec);
      const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frames; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(freqStart, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), now + durationSec);

      const gain = ctx.createGain();
      gain.gain.value = volume;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(now);
    });
  }

  private trackRadioSource(source: AudioScheduledSourceNode): void {
    this.radioSources.add(source);
    source.onended = () => {
      this.radioSources.delete(source);
    };
  }

  private getRadioOutput(ctx: AudioContext): GainNode {
    if (!this.radioMasterGain) {
      const master = ctx.createGain();
      master.gain.value = computeSafeRadioMasterGain(this.radioVolumePercent);
      if (typeof (ctx as AudioContext & { createDynamicsCompressor?: unknown }).createDynamicsCompressor === 'function') {
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -18;
        limiter.knee.value = 14;
        limiter.ratio.value = 10;
        limiter.attack.value = 0.004;
        limiter.release.value = 0.14;
        master.connect(limiter);
        limiter.connect(ctx.destination);
        this.radioLimiter = limiter;
      } else {
        master.connect(ctx.destination);
      }
      this.radioMasterGain = master;
    }
    return this.radioMasterGain;
  }

  private playRadioPowerOnThump(seq: number): void {
    this.withMusicAudio((ctx, now) => {
      if (!this.radioOn || !this.musicEnabled || this.radioSessionSeq !== seq) {
        return;
      }
      const output = this.getRadioOutput(ctx);
      const thumpOsc = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thumpOsc.type = 'sine';
      thumpOsc.frequency.setValueAtTime(115, now);
      thumpOsc.frequency.exponentialRampToValueAtTime(44, now + 0.14);
      thumpGain.gain.setValueAtTime(0.001, now);
      thumpGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      thumpOsc.connect(thumpGain);
      thumpGain.connect(output);
      this.trackRadioSource(thumpOsc);
      thumpOsc.start(now);
      thumpOsc.stop(now + 0.18);

      const frames = Math.floor(ctx.sampleRate * 0.04);
      const popBuf = ctx.createBuffer(1, frames, ctx.sampleRate);
      const popData = popBuf.getChannelData(0);
      for (let i = 0; i < frames; i++) {
        popData[i] = (Math.random() * 2 - 1) * (1 - i / frames);
      }
      const popSrc = ctx.createBufferSource();
      popSrc.buffer = popBuf;
      const popFilter = ctx.createBiquadFilter();
      popFilter.type = 'bandpass';
      popFilter.Q.value = 1.6;
      popFilter.frequency.setValueAtTime(420, now);
      const popGain = ctx.createGain();
      popGain.gain.setValueAtTime(0.075, now);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      popSrc.connect(popFilter);
      popFilter.connect(popGain);
      popGain.connect(output);
      this.trackRadioSource(popSrc);
      popSrc.start(now);
    });
  }

  private playRadioPowerOffTail(seq: number): void {
    this.withMusicAudio((ctx, now) => {
      if (this.radioOn || !this.musicEnabled || this.radioSessionSeq !== seq) {
        return;
      }
      const output = this.getRadioOutput(ctx);

      const thumpOsc = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thumpOsc.type = 'sine';
      thumpOsc.frequency.setValueAtTime(92, now);
      thumpOsc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
      thumpGain.gain.setValueAtTime(0.001, now);
      thumpGain.gain.linearRampToValueAtTime(0.09, now + 0.012);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      thumpOsc.connect(thumpGain);
      thumpGain.connect(output);
      this.trackRadioSource(thumpOsc);
      thumpOsc.start(now);
      thumpOsc.stop(now + 0.2);

      const capOsc = ctx.createOscillator();
      const capGain = ctx.createGain();
      capOsc.type = 'triangle';
      capOsc.frequency.setValueAtTime(520, now);
      capOsc.frequency.exponentialRampToValueAtTime(105, now + 0.24);
      capGain.gain.setValueAtTime(0.001, now);
      capGain.gain.linearRampToValueAtTime(0.02, now + 0.02);
      capGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      capOsc.connect(capGain);
      capGain.connect(output);
      this.trackRadioSource(capOsc);
      capOsc.start(now);
      capOsc.stop(now + 0.27);

      const tailSec = 0.26;
      const frames = Math.floor(ctx.sampleRate * tailSec);
      const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let pink = 0;
      for (let i = 0; i < frames; i++) {
        const progress = i / frames;
        const env = Math.pow(1 - progress, 1.7);
        const white = Math.random() * 2 - 1;
        pink = pink * 0.85 + white * 0.15;
        data[i] = (white * 0.28 + pink * 0.85) * env;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.2;
      filter.frequency.setValueAtTime(1650, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + tailSec);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.075, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + tailSec);

      noiseSrc.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(output);
      this.trackRadioSource(noiseSrc);
      noiseSrc.start(now);
    });
  }

  private playRadioStaticBurst(durationSec: number, seq: number, softStart = false): void {
    this.withMusicAudio((ctx, now) => {
      if (!this.radioOn || !this.musicEnabled || this.radioSessionSeq !== seq) {
        return;
      }
      const output = this.getRadioOutput(ctx);
      const frames = Math.floor(ctx.sampleRate * durationSec);
      const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let pink = 0;
      for (let i = 0; i < frames; i++) {
        const progress = i / frames;
        const fadeOut = progress < 0.78 ? 1 : Math.max(0, 1 - (progress - 0.78) / 0.22);
        const swell = 0.65 + 0.35 * Math.sin(progress * Math.PI * 5.2 + 0.4);
        const white = Math.random() * 2 - 1;
        pink = pink * 0.82 + white * 0.18;
        const pop = Math.random() < 0.0028 ? (Math.random() * 2 - 1) * 1.9 : 0;
        data[i] = (white * 0.42 + pink * 0.72 + pop) * fadeOut * swell;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.exponentialRampToValueAtTime(2150, now + durationSec * 0.28);
      filter.frequency.exponentialRampToValueAtTime(760, now + durationSec * 0.56);
      filter.frequency.exponentialRampToValueAtTime(1680, now + durationSec * 0.8);
      filter.frequency.exponentialRampToValueAtTime(1080, now + durationSec);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + (softStart ? 0.16 : 0.07));
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(output);
      this.trackRadioSource(source);
      source.start(now);

      const whistleTimes = [durationSec * 0.22, durationSec * 0.6];
      for (const offset of whistleTimes) {
        const wOsc = ctx.createOscillator();
        const wGain = ctx.createGain();
        wOsc.type = 'sine';
        const wStart = now + offset;
        const wDur = 0.28;
        wOsc.frequency.setValueAtTime(980, wStart);
        wOsc.frequency.exponentialRampToValueAtTime(480, wStart + wDur * 0.55);
        wOsc.frequency.exponentialRampToValueAtTime(840, wStart + wDur);
        wGain.gain.setValueAtTime(0.001, wStart);
        wGain.gain.linearRampToValueAtTime(0.011, wStart + 0.06);
        wGain.gain.exponentialRampToValueAtTime(0.001, wStart + wDur);
        wOsc.connect(wGain);
        wGain.connect(output);
        this.trackRadioSource(wOsc);
        wOsc.start(wStart);
        wOsc.stop(wStart + wDur + 0.02);
      }
    });
  }

  private startRadioStationLoop(): void {
    if (this.radioTimer !== null || !this.radioOn || !this.musicEnabled || typeof window === 'undefined') {
      return;
    }
    const seq = this.radioSessionSeq;
    const station = RADIO_STATIONS[this.getCurrentRadioStationIndex()] ?? RADIO_STATIONS[0]!;

    const playBar = () => {
      if (!this.radioOn || !this.musicEnabled || this.radioSessionSeq !== seq) {
        return;
      }
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') {
        return;
      }
      const output = this.getRadioOutput(ctx);
      scheduleRadioBar(ctx, output, station, this.radioStep, ctx.currentTime, (src) => {
        this.trackRadioSource(src);
      });
      this.radioStep += 1;
    };

    playBar();
    this.radioTimer = window.setInterval(playBar, station.barMs);
  }

  private stopRadioStationLoop(): void {
    if (typeof window !== 'undefined' && this.radioTimer !== null) {
      window.clearInterval(this.radioTimer);
    }
    this.radioTimer = null;
    this.stopRadioActiveSources();
  }

  private stopRadioActiveSources(): void {
    for (const src of this.radioSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
      }
    }
    this.radioSources.clear();
    if (this.radioMasterGain) {
      try {
        this.radioMasterGain.disconnect();
      } catch {
      }
      this.radioMasterGain = null;
    }
    if (this.radioLimiter) {
      try {
        this.radioLimiter.disconnect();
      } catch {
      }
      this.radioLimiter = null;
    }
  }

  private stopRadioPlayback(): void {
    if (typeof window !== 'undefined') {
      if (this.radioTuningTimer !== null) {
        window.clearTimeout(this.radioTuningTimer);
        this.radioTuningTimer = null;
      }
      if (this.radioAlignTimer !== null) {
        window.clearTimeout(this.radioAlignTimer);
        this.radioAlignTimer = null;
      }
      if (this.radioTimer !== null) {
        window.clearInterval(this.radioTimer);
        this.radioTimer = null;
      }
    } else {
      this.radioTuningTimer = null;
      this.radioAlignTimer = null;
      this.radioTimer = null;
    }
    this.stopRadioActiveSources();
  }

  public dispose(): void {
    this.radioOn = false;
    this.radioAnchorAt = null;
    this.radioTuningMs = 0;
    this.acOn = false;
    this.stopRadioPlayback();
    this.clearSfxTimers();
    this.stopCatPlayback();
    this.stopAcHum();
    this.catBuffers = {};
    this.catLoadPromise = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
