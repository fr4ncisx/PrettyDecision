import { afterEach, describe, expect, it } from 'bun:test';
import { RADIO_STATIONS } from '../client/src/audio/radioStations.js';
import {
  computeRadioPlaybackPosition,
  computeSafeRadioMasterGain,
  RetroAudio
} from '../client/src/audio/retroAudio.js';

interface RecordedOscillator {
  type: OscillatorType;
  ramps: Array<{ fn: string; value: number; time: number }>;
  startedAt: number | null;
  stoppedAt: number | null;
  finish: () => void;
}

interface RecordedBufferSource {
  buffer: unknown;
  startedAt: number | null;
  stoppedAt: number | null;
  disconnected: boolean;
  onended: (() => void) | null;
  connect: () => void;
  disconnect: () => void;
  start: (when?: number) => void;
  stop: (when?: number) => void;
  finish: () => void;
}

interface RecordedFilter {
  type: BiquadFilterType;
  q: number;
  freqRamps: Array<{ value: number; time: number }>;
}

function installMockAudioWindow(initialState: AudioContextState) {
  const oscillators: RecordedOscillator[] = [];
  const filters: RecordedFilter[] = [];
  const gainPeaks: number[] = [];
  const bufferStarts: number[] = [];
  const bufferSources: RecordedBufferSource[] = [];
  let resumeCalls = 0;

  const makeParam = (sink?: Array<{ value: number; time: number }>, trackPeak = false) => ({
    value: 0,
    setValueAtTime(value: number, time: number) {
      if (trackPeak) {
        gainPeaks.push(value);
      }
      sink?.push({ value, time });
    },
    exponentialRampToValueAtTime(value: number, time: number) {
      if (trackPeak) {
        gainPeaks.push(value);
      }
      sink?.push({ value, time });
    },
    linearRampToValueAtTime(value: number, time: number) {
      if (trackPeak) {
        gainPeaks.push(value);
      }
      sink?.push({ value, time });
    }
  });

  const ctx = {
    state: initialState,
    currentTime: 1.5,
    sampleRate: 44100,
    destination: {},
    failStart: false,
    resume: async () => {
      resumeCalls += 1;
      await Promise.resolve();
      ctx.state = 'running';
    },
    close: async () => {
      ctx.state = 'closed';
    },
    createBuffer: (_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len)
    }),
    decodeAudioData: async (bytes: ArrayBuffer) => ({ byteLength: bytes.byteLength }),
    createBufferSource: () => {
      const source: RecordedBufferSource = {
        buffer: null,
        startedAt: null,
        stoppedAt: null,
        disconnected: false,
        onended: null,
        connect: () => undefined,
        disconnect: () => { source.disconnected = true; },
        start: (when = 0) => {
          if (ctx.failStart) {
            throw new Error('Audio start failed');
          }
          source.startedAt = when;
          bufferStarts.push(when);
        },
        stop: (when = 0) => { source.stoppedAt = when; },
        finish: () => source.onended?.()
      };
      bufferSources.push(source);
      return source;
    },
    createBiquadFilter: () => {
      const freqRamps: Array<{ value: number; time: number }> = [];
      const rec: RecordedFilter = {
        type: 'lowpass',
        q: 1,
        freqRamps
      };
      filters.push(rec);
      return {
        set type(v: BiquadFilterType) {
          rec.type = v;
        },
        get type() {
          return rec.type;
        },
        Q: {
          set value(v: number) {
            rec.q = v;
          },
          get value() {
            return rec.q;
          }
        },
        frequency: makeParam(freqRamps),
        connect: () => undefined
      };
    },
    createGain: () => ({
      gain: makeParam(undefined, true),
      connect: () => undefined,
      disconnect: () => undefined
    }),
    createOscillator: () => {
      const rec: RecordedOscillator = {
        type: 'sine',
        ramps: [],
        startedAt: null,
        stoppedAt: null,
        finish: () => undefined
      };
      oscillators.push(rec);
      const source = {
        onended: null as (() => void) | null,
        set type(v: OscillatorType) {
          rec.type = v;
        },
        get type() {
          return rec.type;
        },
        frequency: {
          setValueAtTime: (value: number, time: number) => rec.ramps.push({ fn: 'set', value, time }),
          exponentialRampToValueAtTime: (value: number, time: number) =>
            rec.ramps.push({ fn: 'exp', value, time })
        },
        connect: () => undefined,
        disconnect: () => undefined,
        start: (when = 0) => {
          rec.startedAt = when;
        },
        stop: (when = 0) => {
          rec.stoppedAt = when;
        }
      };
      rec.finish = () => source.onended?.();
      return source;
    }
  };

  (globalThis as unknown as { window?: unknown }).window = {
    AudioContext: function MockAudioContext() {
      return ctx;
    },
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval
  };

  return {
    oscillators,
    filters,
    gainPeaks,
    bufferStarts,
    bufferSources,
    ctx,
    getResumeCalls: () => resumeCalls
  };
}

async function flushAudioLoads(): Promise<void> {
  for (let i = 0; i < 12; i++) {
    await Promise.resolve();
  }
}

function installAudioFetch(): void {
  globalThis.fetch = (async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(16)
  })) as unknown as typeof fetch;
}

describe('RetroAudio cat meow & unlock', () => {
  const prevWindow = (globalThis as unknown as { window?: unknown }).window;
  const prevFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = prevFetch;
    if (prevWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window?: unknown }).window = prevWindow;
    }
  });

  it('plays decoded CC0 audio buffers when asset fetch succeeds', async () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch: unknown }).fetch = async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(16)
    });

    const audio = new RetroAudio();
    audio.unlock();
    await flushAudioLoads();

    const startsBefore = mock.bufferStarts.length;
    const oscBefore = mock.oscillators.length;
    audio.playCatMeow('throw');
    audio.playCatMeow('pet');
    expect(mock.bufferStarts.length - startsBefore).toBe(1);
    mock.bufferSources.at(-1)?.finish();
    audio.playCatMeow('pet');
    expect(mock.bufferStarts.length - startsBefore).toBe(2);
    expect(Math.max(...mock.gainPeaks)).toBeLessThanOrEqual(0.45);
    expect(mock.oscillators.length - oscBefore).toBe(0);
    audio.dispose();
  });

  it('falls back to soft multi-formant meow when fetch is unavailable', () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    const audio = new RetroAudio();
    audio.playCatMeow('throw');

    expect(mock.oscillators).toHaveLength(2);
    expect(mock.filters.map((f) => f.type)).toEqual(['lowpass', 'bandpass', 'bandpass']);
    expect(mock.oscillators[0]?.ramps.map((r) => r.value)).toEqual([460, 545, 495, 415]);
    const voicePeaks = mock.gainPeaks.filter((g) => g > 0.001 && g < 0.5);
    expect(Math.max(...voicePeaks)).toBeLessThanOrEqual(0.05);
  });

  it('falls back to a 2-second purr without chirping or overlapping', () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    const audio = new RetroAudio();
    audio.playCatMeow('pet');

    audio.playCatMeow('throw');
    expect(mock.oscillators).toHaveLength(2);
    const purrOsc = mock.oscillators[0];
    expect(purrOsc?.ramps[0]?.value).toBe(112);
    const lfoOsc = mock.oscillators[1];
    expect(lfoOsc?.ramps[0]?.value).toBe(26);
    expect(purrOsc!.stoppedAt! - purrOsc!.startedAt!).toBeCloseTo(2);
    purrOsc?.finish();
    audio.playCatMeow('throw');
    expect(mock.oscillators).toHaveLength(2);
    lfoOsc?.finish();
    audio.playCatMeow('throw');
    expect(mock.oscillators).toHaveLength(4);
  });

  it('discards cat events while suspended instead of replaying them after resume', async () => {
    const mock = installMockAudioWindow('suspended');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    const audio = new RetroAudio();
    for (let i = 0; i < 5; i++) {
      audio.playCatMeow('throw');
    }

    expect(mock.getResumeCalls()).toBeGreaterThanOrEqual(1);
    await flushAudioLoads();
    expect(mock.oscillators).toHaveLength(0);
    audio.playCatMeow('throw');
    expect(mock.oscillators).toHaveLength(2);

    audio.unlock();
    expect(mock.getResumeCalls()).toBeGreaterThanOrEqual(1);
  });

  it('uses one immediate fallback during loading and never replays old clicks after loading', async () => {
    const mock = installMockAudioWindow('running');
    let release!: () => void;
    const loading = new Promise<void>((resolve) => { release = resolve; });
    globalThis.fetch = (async () => {
      await loading;
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(16) };
    }) as unknown as typeof fetch;
    const audio = new RetroAudio();
    for (let i = 0; i < 5; i++) {
      audio.playCatMeow('throw');
    }
    expect(mock.oscillators).toHaveLength(2);
    release();
    await flushAudioLoads();
    expect(mock.bufferStarts).toHaveLength(0);
    for (const source of mock.oscillators) source.finish();
    audio.playCatMeow('pet');
    expect(mock.bufferStarts).toHaveLength(1);
  });

  it('does not queue or raise an unhandled rejection when audio resume is denied', async () => {
    const mock = installMockAudioWindow('suspended');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    mock.ctx.resume = async () => { throw new Error('Audio resume denied'); };
    const audio = new RetroAudio();
    audio.playCatMeow('throw');
    audio.unlock();
    await flushAudioLoads();
    expect(mock.oscillators).toHaveLength(0);
    mock.ctx.state = 'running';
    audio.playCatMeow('throw');
    expect(mock.oscillators).toHaveLength(2);
  });

  it('stops on mute, accepts a fresh event after unmute, and ignores stale ended callbacks', async () => {
    const mock = installMockAudioWindow('running');
    installAudioFetch();
    const audio = new RetroAudio();
    audio.unlock();
    await flushAudioLoads();
    audio.playCatMeow('throw');
    const first = mock.bufferSources.at(-1)!;
    expect(audio.toggleSfx()).toBe(false);
    expect(first.stoppedAt).not.toBeNull();
    expect(first.disconnected).toBe(true);
    audio.playCatMeow('pet');
    expect(mock.bufferStarts).toHaveLength(1);
    expect(audio.toggleSfx()).toBe(true);
    audio.playCatMeow('pet');
    first.finish();
    audio.playCatMeow('throw');
    expect(mock.bufferStarts).toHaveLength(2);
    mock.bufferSources.at(-1)?.finish();
    audio.playCatMeow('throw');
    expect(mock.bufferStarts).toHaveLength(3);
  });

  it('stops every synthesized cat source on mute without blocking other SFX', () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    const audio = new RetroAudio();
    audio.playCatMeow('pet');
    audio.playBell();
    expect(mock.oscillators).toHaveLength(4);
    audio.toggleSfx();
    expect(mock.oscillators[0]?.stoppedAt).toBe(mock.ctx.currentTime);
    expect(mock.oscillators[1]?.stoppedAt).toBe(mock.ctx.currentTime);
    expect(mock.oscillators[2]?.stoppedAt).toBeGreaterThan(mock.ctx.currentTime);
  });

  it('does not replay a failed fetch or decode and can play the next fallback', async () => {
    for (const failure of ['fetch', 'decode'] as const) {
      const mock = installMockAudioWindow('running');
      installAudioFetch();
      if (failure === 'fetch') {
        globalThis.fetch = (async () => { throw new Error('Offline'); }) as unknown as typeof fetch;
      } else {
        mock.ctx.decodeAudioData = async () => { throw new Error('Invalid audio'); };
      }
      const audio = new RetroAudio();
      audio.playCatMeow('throw');
      await flushAudioLoads();
      expect(mock.oscillators).toHaveLength(2);
      expect(mock.bufferStarts).toHaveLength(0);
      for (const source of mock.oscillators) source.finish();
      audio.playCatMeow('pet');
      expect(mock.oscillators).toHaveLength(4);
      audio.dispose();
    }
  });

  it('cleans up an unsuccessful playback so the next event is not blocked', async () => {
    const mock = installMockAudioWindow('running');
    installAudioFetch();
    const audio = new RetroAudio();
    audio.unlock();
    await flushAudioLoads();
    mock.ctx.failStart = true;
    expect(() => audio.playCatMeow('throw')).not.toThrow();
    mock.ctx.failStart = false;
    audio.playCatMeow('pet');
    expect(mock.bufferStarts).toHaveLength(1);
  });

  it('stops active playback on disposal and does not play when a pending load resolves', async () => {
    const mock = installMockAudioWindow('running');
    let release!: () => void;
    const loading = new Promise<void>((resolve) => { release = resolve; });
    globalThis.fetch = (async () => {
      await loading;
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(16) };
    }) as unknown as typeof fetch;
    const audio = new RetroAudio();
    audio.playCatMeow('throw');
    audio.dispose();
    expect(mock.oscillators.every((source) => source.stoppedAt === mock.ctx.currentTime)).toBe(true);
    release();
    await flushAudioLoads();
    expect(mock.ctx.state).toBe('closed');
    expect(mock.bufferStarts).toHaveLength(0);
    expect(mock.oscillators).toHaveLength(2);
  });

  it('cancels delayed SFX timers on mute or dispose and toggles ambient music loop cleanly', () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    const clearedTimeouts: unknown[] = [];
    const clearedIntervals: unknown[] = [];
    const scheduledTimeouts: Array<() => void> = [];
    let nextId = 1;
    (globalThis as unknown as { window: Record<string, unknown> }).window.setTimeout = (cb: () => void) => {
      scheduledTimeouts.push(cb);
      return nextId++;
    };
    (globalThis as unknown as { window: Record<string, unknown> }).window.clearTimeout = (id: unknown) => {
      clearedTimeouts.push(id);
    };
    (globalThis as unknown as { window: Record<string, unknown> }).window.setInterval = () => 99;
    (globalThis as unknown as { window: Record<string, unknown> }).window.clearInterval = (id: unknown) => {
      clearedIntervals.push(id);
    };

    const audio = new RetroAudio();
    audio.playClap();
    expect(scheduledTimeouts).toHaveLength(3);
    audio.toggleSfx();
    expect(clearedTimeouts).toHaveLength(3);

    expect(audio.isMusicEnabled()).toBe(true);
    expect(audio.toggleMusic()).toBe(false);
    expect(audio.isMusicEnabled()).toBe(false);
    expect(audio.toggleMusic()).toBe(true);
    expect(audio.isMusicEnabled()).toBe(true);
    expect(mock.oscillators).toHaveLength(0);
    audio.setRadioState(true, false, 0);
    expect(mock.oscillators.length).toBeGreaterThanOrEqual(3);
    audio.dispose();
    expect(clearedIntervals).toContain(99);
  });

  it('plays take-away foley immediately and schedules landing chime for drink switch', () => {
    const mock = installMockAudioWindow('running');
    const clearedTimeouts: unknown[] = [];
    const scheduledTimeouts: Array<{ cb: () => void; delay: number }> = [];
    let nextId = 1;
    (globalThis as unknown as { window: Record<string, unknown> }).window.setTimeout = (
      cb: () => void,
      delay = 0
    ) => {
      scheduledTimeouts.push({ cb, delay });
      return nextId++;
    };
    (globalThis as unknown as { window: Record<string, unknown> }).window.clearTimeout = (id: unknown) => {
      clearedTimeouts.push(id);
    };

    const audio = new RetroAudio();
    audio.playDrinkSwitch();
    expect(mock.oscillators.length).toBeGreaterThanOrEqual(1);
    expect(scheduledTimeouts).toHaveLength(2);
    expect(scheduledTimeouts[0]?.delay).toBeGreaterThanOrEqual(550);
    expect(scheduledTimeouts[1]?.delay).toBeGreaterThan(scheduledTimeouts[0]!.delay);

    const initialOscCount = mock.oscillators.length;
    scheduledTimeouts[0]!.cb();
    scheduledTimeouts[1]!.cb();
    expect(mock.oscillators.length).toBeGreaterThan(initialOscCount);

    audio.playDrinkSwitch();
    audio.toggleSfx();
    expect(clearedTimeouts.length).toBeGreaterThanOrEqual(2);
    audio.dispose();
  });

  it('plays AC split beep and gates gentle AC airflow hum by Efectos mute and power state', () => {
    const mock = installMockAudioWindow('running');
    const audio = new RetroAudio();
    audio.playAcBeep('power_on');
    expect(mock.oscillators.length).toBeGreaterThanOrEqual(1);

    const oscBeforeHum = mock.oscillators.length;
    audio.setAcState(true, 'cool', 24);
    expect(mock.oscillators.length).toBeGreaterThan(oscBeforeHum);

    const muted = audio.toggleSfx();
    expect(muted).toBe(false);
    expect(mock.oscillators.slice(oscBeforeHum).every((o) => o.stoppedAt === mock.ctx.currentTime)).toBe(true);

    const oscBeforeUnmute = mock.oscillators.length;
    expect(audio.toggleSfx()).toBe(true);
    expect(mock.oscillators.length).toBeGreaterThan(oscBeforeUnmute);

    audio.setAcState(false, 'cool', 24);
    expect(mock.oscillators.slice(oscBeforeUnmute).every((o) => o.stoppedAt === mock.ctx.currentTime)).toBe(true);
    audio.dispose();
  });

  it('plays no background music when radio is off, gates static by Music mute, and syncs exact bar across clients', () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    const clearedIntervals: unknown[] = [];
    const clearedTimeouts: unknown[] = [];
    const scheduledTimeouts: Array<{ id: number; cb: () => void; delay: number }> = [];
    const intervalCallbacks = new Map<number, () => void>();
    let nextTimer = 10;
    (globalThis as unknown as { window: Record<string, unknown> }).window.setTimeout = (
      cb: () => void,
      delay = 0
    ) => {
      const id = nextTimer++;
      scheduledTimeouts.push({ id, cb, delay });
      return id;
    };
    (globalThis as unknown as { window: Record<string, unknown> }).window.clearTimeout = (id: unknown) => {
      clearedTimeouts.push(id);
    };
    (globalThis as unknown as { window: Record<string, unknown> }).window.setInterval = (cb: () => void) => {
      const id = nextTimer++;
      intervalCallbacks.set(id, cb);
      return id;
    };
    (globalThis as unknown as { window: Record<string, unknown> }).window.clearInterval = (id: unknown) => {
      clearedIntervals.push(id);
      intervalCallbacks.delete(id as number);
    };

    const audio = new RetroAudio({ sfxEnabled: false, musicEnabled: true });
    expect(audio.isMusicEnabled()).toBe(true);
    expect(audio.getRadioStationCount()).toBe(12);

    audio.unlock();
    expect(mock.oscillators).toHaveLength(0);

    const visitedStations = new Set<number>();
    for (let i = 0; i < 12; i += 1) {
      const prevCount = scheduledTimeouts.length;
      audio.setRadioState(true, true);
      const added = scheduledTimeouts.slice(prevCount).at(-1);
      expect(added).toBeDefined();
      expect(added!.delay).toBe(2400);
      visitedStations.add(audio.getCurrentRadioStationIndex());
      added!.cb();
      audio.setRadioState(false, false);
    }

    expect(visitedStations.size).toBe(12);
    expect(mock.bufferStarts.length).toBeGreaterThanOrEqual(12);

    const beforeSpamTimeouts = scheduledTimeouts.length;
    for (let s = 0; s < 5; s += 1) {
      audio.setRadioState(true, true);
      audio.setRadioState(false, false);
    }
    expect(clearedTimeouts.length).toBeGreaterThanOrEqual(5);
    expect(scheduledTimeouts.length - beforeSpamTimeouts).toBeGreaterThanOrEqual(5);
    for (const stale of scheduledTimeouts.slice(beforeSpamTimeouts)) {
      stale.cb();
    }

    audio.setRadioState(true, false);
    expect(audio.toggleMusic()).toBe(false);
    const buffersBeforeMutedTurnOn = mock.bufferStarts.length;
    const oscBeforeMutedTurnOn = mock.oscillators.length;
    audio.setRadioState(false, false);
    audio.setRadioState(true, true);
    expect(mock.bufferStarts.length).toBe(buffersBeforeMutedTurnOn);
    expect(mock.oscillators.length).toBe(oscBeforeMutedTurnOn);

    expect(audio.toggleMusic()).toBe(true);
    expect(mock.oscillators.length).toBeGreaterThan(oscBeforeMutedTurnOn);
    expect(clearedIntervals.length).toBeGreaterThanOrEqual(2);

    const duringStatic = computeRadioPlaybackPosition({
      stationBarMs: 2220,
      anchorAt: 1000,
      tuningMs: 2400,
      nowMs: 1900
    });
    expect(duringStatic.remainingStaticMs).toBe(1500);
    expect(duringStatic.barIndex).toBe(0);

    const midSong = computeRadioPlaybackPosition({
      stationBarMs: 2220,
      anchorAt: 1000,
      tuningMs: 2400,
      nowMs: 1000 + 2400 + 2220 * 3 + 500
    });
    expect(midSong.remainingStaticMs).toBe(0);
    expect(midSong.barIndex).toBe(3);
    expect(midSong.nextBarDelayMs).toBe(1720);

    audio.dispose();
  });

  it('aligns late joiners directly to the active synced radio bar without replaying static', () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    const scheduledTimeouts: Array<{ id: number; cb: () => void; delay: number }> = [];
    const intervalCallbacks = new Map<number, () => void>();
    let nextTimer = 100;
    (globalThis as unknown as { window: Record<string, unknown> }).window.setTimeout = (
      cb: () => void,
      delay = 0
    ) => {
      const id = nextTimer++;
      scheduledTimeouts.push({ id, cb, delay });
      return id;
    };
    (globalThis as unknown as { window: Record<string, unknown> }).window.clearTimeout = () => undefined;
    (globalThis as unknown as { window: Record<string, unknown> }).window.setInterval = (cb: () => void) => {
      const id = nextTimer++;
      intervalCallbacks.set(id, cb);
      return id;
    };
    (globalThis as unknown as { window: Record<string, unknown> }).window.clearInterval = (id: unknown) => {
      intervalCallbacks.delete(id as number);
    };

    const audio = new RetroAudio();
    const barMs = RADIO_STATIONS[0]!.barMs;
    audio.setRadioState(true, false, 0, {
      anchorAt: 1000,
      tuningMs: 2400,
      nowMs: 1000 + 2400 + barMs * 2 + 400
    });

    expect(mock.bufferStarts).toHaveLength(0);
    expect(scheduledTimeouts.at(-1)?.delay).toBe(barMs - 400);
    scheduledTimeouts.at(-1)?.cb();
    expect(intervalCallbacks.size).toBe(1);
    const radioFilters = mock.filters.map((f) => f.type);
    expect(radioFilters).toContain('highpass');
    expect(radioFilters).toContain('lowpass');
    expect(radioFilters).toContain('bandpass');
    const hpFilter = mock.filters.find((f) => f.type === 'highpass');
    const lpFilter = mock.filters.find((f) => f.type === 'lowpass');
    expect(hpFilter?.freqRamps[0]?.value).toBeGreaterThanOrEqual(300);
    expect(lpFilter?.freqRamps[0]?.value).toBeLessThanOrEqual(1400);

    const tuneDelay = audio.tuneRadioStation(11, true, {
      anchorAt: 50_000,
      tuningMs: 1100,
      nowMs: 50_000
    });
    expect(tuneDelay).toBe(1100);
    expect(audio.getCurrentRadioStationIndex()).toBe(11);
    scheduledTimeouts.at(-1)?.cb();
    expect(intervalCallbacks.size).toBe(1);

    expect(RADIO_STATIONS).toHaveLength(12);
    const stationSignatures = new Set(
      RADIO_STATIONS.map(
        (s) => `${s.style}|${s.barMs}|${s.chords.length}|${JSON.stringify(s.chords)}|${JSON.stringify(s.motif)}`
      )
    );
    expect(stationSignatures.size).toBe(12);
    expect(new Set(RADIO_STATIONS.map((s) => s.style)).size).toBe(12);
    for (const s of RADIO_STATIONS) {
      expect(s.chords.length).toBeGreaterThanOrEqual(6);
      expect(s.chords.length).toBeLessThanOrEqual(8);
      expect(s.motif).toHaveLength(s.chords.length);
      expect(s.bass).toHaveLength(s.chords.length);
      expect(s.cutoffHz).toBeGreaterThanOrEqual(1180);
      expect(s.cutoffHz).toBeLessThanOrEqual(1380);
    }

    audio.dispose();
  });

  it('respects initial persisted audio preferences on unlock and SFX playback', () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    const audio = new RetroAudio({ sfxEnabled: false, musicEnabled: false });

    expect(audio.isSfxEnabled()).toBe(false);
    expect(audio.isMusicEnabled()).toBe(false);

    audio.unlock();
    audio.playBell();
    expect(mock.oscillators).toHaveLength(0);

    audio.dispose();
  });

  it('plays mechanical switch/detent clicks via Efectos and transistor thump + capacitor discharge tail via Música', () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    (globalThis as unknown as { window: Record<string, unknown> }).window.setTimeout = () => 1;
    (globalThis as unknown as { window: Record<string, unknown> }).window.clearTimeout = () => undefined;

    const audio = new RetroAudio({ sfxEnabled: true, musicEnabled: true });

    const oscBeforeSwitch = mock.oscillators.length;
    const bufBeforeSwitch = mock.bufferStarts.length;
    audio.playRadioPowerSwitch(true);
    audio.playRadioDialDetent();
    expect(mock.oscillators.length).toBeGreaterThan(oscBeforeSwitch);
    expect(mock.bufferStarts.length).toBeGreaterThan(bufBeforeSwitch);

    audio.toggleSfx();
    const oscMutedSfx = mock.oscillators.length;
    audio.playRadioPowerSwitch(false);
    audio.playRadioDialDetent();
    expect(mock.oscillators.length).toBe(oscMutedSfx);

    const oscBeforeOn = mock.oscillators.length;
    const bufBeforeOn = mock.bufferStarts.length;
    audio.setRadioState(true, true, 0);
    const onOscs = mock.oscillators.slice(oscBeforeOn);
    expect(onOscs.some((o) => o.type === 'sine' && o.ramps[0]?.value === 115)).toBe(true);
    expect(mock.bufferStarts.length).toBeGreaterThan(bufBeforeOn);

    const oscBeforeOff = mock.oscillators.length;
    const bufBeforeOff = mock.bufferStarts.length;
    const filtersBeforeOff = mock.filters.length;
    audio.setRadioState(false, true);
    const offOscs = mock.oscillators.slice(oscBeforeOff);
    const offFilters = mock.filters.slice(filtersBeforeOff);
    expect(offOscs.some((o) => o.type === 'sine' && o.ramps[0]?.value === 92)).toBe(true);
    expect(offOscs.some((o) => o.type === 'triangle' && o.ramps[0]?.value === 520)).toBe(true);
    expect(offFilters.some((f) => f.type === 'bandpass')).toBe(true);
    expect(mock.bufferStarts.length).toBeGreaterThan(bufBeforeOff);

    audio.toggleMusic();
    audio.setRadioState(true, false, 0);
    const oscMusicMuted = mock.oscillators.length;
    const bufMusicMuted = mock.bufferStarts.length;
    audio.setRadioState(false, true);
    expect(mock.oscillators.length).toBe(oscMusicMuted);
    expect(mock.bufferStarts.length).toBe(bufMusicMuted);

    audio.dispose();
  });

  it('caps radio master gain safely for headphones, supports 0-100% volume steps, and plays antenna slide SFX', () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;

    expect(computeSafeRadioMasterGain(0)).toBe(0);
    expect(computeSafeRadioMasterGain(70)).toBeGreaterThan(0.15);
    expect(computeSafeRadioMasterGain(70)).toBeLessThan(computeSafeRadioMasterGain(100));
    expect(computeSafeRadioMasterGain(100)).toBeLessThanOrEqual(0.5);

    const audio = new RetroAudio({ sfxEnabled: true, musicEnabled: true });
    audio.setRadioVolume(70);
    expect(audio.getRadioVolume()).toBe(70);
    audio.setRadioVolume(100);
    expect(audio.getRadioVolume()).toBe(100);
    audio.setRadioVolume(140);
    expect(audio.getRadioVolume()).toBe(100);
    audio.setRadioVolume(-10);
    expect(audio.getRadioVolume()).toBe(0);

    const oscBeforeAnt = mock.oscillators.length;
    const bufBeforeAnt = mock.bufferStarts.length;
    audio.playRadioAntennaMove();
    expect(mock.oscillators.length).toBeGreaterThan(oscBeforeAnt);
    expect(mock.bufferStarts.length).toBeGreaterThan(bufBeforeAnt);

    audio.dispose();
  });
});
