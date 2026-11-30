export class RetroAudio {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private musicEnabled = false;
  private musicTimer: number | null = null;
  private step = 0;
  private catBuffers: Partial<Record<'throw' | 'pet', AudioBuffer>> = {};
  private catLoadPromise: Promise<void> | null = null;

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
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    void this.ensureCatBuffers(ctx);
    if (ctx.state === 'suspended') {
      try {
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
      }
      void ctx.resume();
    }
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
        this.catBuffers[mode] = decoded;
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
    return this.sfxEnabled;
  }

  public toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    if (this.musicEnabled) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
    return this.musicEnabled;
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
    window.setTimeout(() => {
      this.tone(420, 230, 0.055, 'triangle', 0.11);
    }, 75);
  }

  public playCoffeeSip(): void {
    this.noiseSweep(0.18, 620, 1680, 0.11);
    this.tone(320, 470, 0.14, 'sine', 0.05);
    window.setTimeout(() => {
      this.tone(860, 920, 0.06, 'sine', 0.06);
    }, 170);
  }

  public playCoffeeRefill(): void {
    this.noiseSweep(0.42, 480, 960, 0.06);
    this.tone(330, 440, 0.12, 'sine', 0.05);
    window.setTimeout(() => {
      this.tone(440, 560, 0.12, 'sine', 0.05);
    }, 210);
    window.setTimeout(() => {
      this.tone(560, 690, 0.14, 'sine', 0.055);
    }, 430);
  }

  public playCatMeow(mode: 'throw' | 'pet' = 'throw'): void {
    this.withAudio((ctx, now) => {
      const cached = this.catBuffers[mode];
      if (cached) {
        this.playBufferedCat(ctx, cached, now, mode);
        return;
      }
      if (typeof fetch === 'function' && typeof ctx.decodeAudioData === 'function') {
        void this.ensureCatBuffers(ctx).then(() => {
          const ready = this.catBuffers[mode];
          if (!this.sfxEnabled || this.ctx !== ctx || ctx.state !== 'running') {
            return;
          }
          if (ready) {
            this.playBufferedCat(ctx, ready, ctx.currentTime, mode);
          } else {
            this.playCatMeowSynth(ctx, ctx.currentTime, mode);
          }
        });
        return;
      }
      this.playCatMeowSynth(ctx, now, mode);
    });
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
    gain.gain.setValueAtTime(mode === 'pet' ? 0.62 : 0.68, when);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(when);
  }

  private playCatMeowSynth(ctx: AudioContext, now: number, mode: 'throw' | 'pet'): void {
    const isPet = mode === 'pet';
    const voiceStart = isPet ? now + 0.025 : now;
    const endAt = isPet ? now + 0.155 : now + 0.24;

    const master = ctx.createGain();
    master.gain.setValueAtTime(isPet ? 1.55 : 1.85, now);
    master.connect(ctx.destination);

    if (isPet) {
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
      purrGain.gain.setValueAtTime(0.016, now);
      purrGain.gain.exponentialRampToValueAtTime(0.001, endAt);

      purrLfo.connect(purrLfoDepth);
      purrLfoDepth.connect(purrGain.gain);
      purrOsc.connect(purrGain);
      purrGain.connect(master);

      purrLfo.start(now);
      purrOsc.start(now);
      purrLfo.stop(endAt + 0.02);
      purrOsc.stop(endAt + 0.02);
    }

    const schedulePitch = (osc: OscillatorNode) => {
      if (isPet) {
        osc.frequency.setValueAtTime(485, voiceStart);
        osc.frequency.exponentialRampToValueAtTime(565, voiceStart + 0.055);
        osc.frequency.exponentialRampToValueAtTime(505, endAt);
        return;
      }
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
    if (isPet) {
      f1.frequency.setValueAtTime(360, voiceStart);
      f1.frequency.exponentialRampToValueAtTime(680, voiceStart + 0.055);
      f1.frequency.exponentialRampToValueAtTime(460, endAt);
    } else {
      f1.frequency.setValueAtTime(340, voiceStart);
      f1.frequency.exponentialRampToValueAtTime(760, voiceStart + 0.085);
      f1.frequency.exponentialRampToValueAtTime(410, endAt);
    }

    const f1Gain = ctx.createGain();
    f1Gain.gain.setValueAtTime(0.001, voiceStart);
    f1Gain.gain.linearRampToValueAtTime(isPet ? 0.036 : 0.044, voiceStart + 0.025);
    f1Gain.gain.exponentialRampToValueAtTime(0.001, endAt);

    glottalWarmth.connect(f1);
    f1.connect(f1Gain);
    f1Gain.connect(master);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 5;
    if (isPet) {
      f2.frequency.setValueAtTime(1050, voiceStart);
      f2.frequency.exponentialRampToValueAtTime(1480, voiceStart + 0.055);
      f2.frequency.exponentialRampToValueAtTime(980, endAt);
    } else {
      f2.frequency.setValueAtTime(1020, voiceStart);
      f2.frequency.exponentialRampToValueAtTime(1580, voiceStart + 0.06);
      f2.frequency.exponentialRampToValueAtTime(1260, voiceStart + 0.11);
      f2.frequency.exponentialRampToValueAtTime(820, endAt);
    }

    const f2Gain = ctx.createGain();
    f2Gain.gain.setValueAtTime(0.001, voiceStart);
    f2Gain.gain.linearRampToValueAtTime(isPet ? 0.018 : 0.022, voiceStart + 0.025);
    f2Gain.gain.exponentialRampToValueAtTime(0.001, endAt);

    glottalWarmth.connect(f2);
    f2.connect(f2Gain);
    f2Gain.connect(master);

    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    schedulePitch(bodyOsc);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, voiceStart);
    bodyGain.gain.linearRampToValueAtTime(isPet ? 0.014 : 0.016, voiceStart + 0.025);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, endAt);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(master);

    glottalSource.start(voiceStart);
    bodyOsc.start(voiceStart);
    glottalSource.stop(endAt + 0.02);
    bodyOsc.stop(endAt + 0.02);
  }

  public playYerbaPour(): void {
    this.noiseSweep(0.32, 1850, 1080, 0.07);
    this.tone(165, 110, 0.08, 'triangle', 0.06);
    window.setTimeout(() => {
      this.noiseSweep(0.11, 2250, 1380, 0.055);
    }, 110);
    window.setTimeout(() => {
      this.noiseSweep(0.09, 2050, 1280, 0.045);
    }, 220);
  }

  public playWaterPour(): void {
    this.noiseSweep(0.88, 690, 1220, 0.065);
    this.tone(360, 560, 0.28, 'sine', 0.038);
    window.setTimeout(() => {
      this.tone(480, 690, 0.26, 'sine', 0.04);
    }, 290);
    window.setTimeout(() => {
      this.tone(590, 790, 0.24, 'sine', 0.042);
    }, 590);
  }

  public playMateSip(isLastSip: boolean): void {
    if (isLastSip) {
      this.noiseSweep(0.46, 1280, 2950, 0.15);
      this.tone(190, 410, 0.28, 'sawtooth', 0.045);
      window.setTimeout(() => {
        this.noiseSweep(0.08, 2550, 1650, 0.13);
        this.tone(640, 1120, 0.06, 'triangle', 0.06);
      }, 120);
      window.setTimeout(() => {
        this.noiseSweep(0.09, 2750, 1480, 0.14);
        this.tone(720, 1240, 0.065, 'triangle', 0.065);
      }, 245);
      window.setTimeout(() => {
        this.tone(940, 620, 0.07, 'sine', 0.055);
      }, 365);
      return;
    }

    this.noiseSweep(0.28, 920, 1940, 0.11);
    this.tone(270, 540, 0.22, 'sine', 0.055);
    window.setTimeout(() => {
      this.tone(860, 1140, 0.055, 'sine', 0.058);
    }, 205);
  }

  public playYerbaEmpty(): void {
    this.tone(175, 92, 0.08, 'triangle', 0.12);
    window.setTimeout(() => {
      this.noiseSweep(0.16, 1520, 620, 0.075);
    }, 80);
  }

  public playClap(): void {
    const clapOnce = () => {
      this.noiseSweep(0.07, 1450, 880, 0.14);
      this.tone(185, 108, 0.05, 'triangle', 0.09);
    };
    window.setTimeout(clapOnce, 220);
    window.setTimeout(clapOnce, 540);
    window.setTimeout(clapOnce, 860);
  }

  public playFingerWiggle(): void {
    for (let i = 0; i < 4; i++) {
      window.setTimeout(() => {
        this.noiseSweep(0.05, 2200 + i * 180, 1750, 0.025);
        this.tone(420 + i * 35, 380 + i * 30, 0.04, 'sine', 0.025);
      }, i * 180);
    }
  }

  public playShrug(): void {
    this.tone(290, 410, 0.16, 'triangle', 0.08);
    window.setTimeout(() => {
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
    window.setTimeout(() => {
      this.tone(659.25, 783.99, 0.22, 'sine', 0.095);
    }, 110);
  }

  public playRoundReset(): void {
    this.tone(360, 260, 0.12, 'triangle', 0.1);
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

  private startMusicLoop(): void {
    if (this.musicTimer !== null) {
      return;
    }
    const chords = [
      [220, 261.63, 329.63],
      [196, 246.94, 293.66],
      [174.61, 220, 261.63],
      [164.81, 196, 246.94]
    ];
    const playBar = () => {
      if (!this.musicEnabled) {
        return;
      }
      const ctx = this.ensureContext();
      if (!ctx) {
        return;
      }
      const chord = chords[this.step % chords.length] ?? chords[0];
      this.step += 1;
      const now = ctx.currentTime;
      for (const freq of chord ?? []) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.028, now + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.6);
      }
    };
    playBar();
    this.musicTimer = window.setInterval(playBar, 1650);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public dispose(): void {
    this.stopMusicLoop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
