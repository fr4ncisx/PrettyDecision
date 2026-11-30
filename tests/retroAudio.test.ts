import { afterEach, describe, expect, it } from 'bun:test';
import { RetroAudio } from '../client/src/audio/retroAudio.js';

interface RecordedOscillator {
  type: OscillatorType;
  ramps: Array<{ fn: string; value: number; time: number }>;
  startedAt: number | null;
  stoppedAt: number | null;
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
    resume: async () => {
      resumeCalls += 1;
      ctx.state = 'running';
    },
    close: async () => {
      ctx.state = 'closed';
    },
    createBuffer: (_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len)
    }),
    decodeAudioData: async (bytes: ArrayBuffer) => ({ byteLength: bytes.byteLength }),
    createBufferSource: () => ({
      buffer: null as unknown,
      connect: () => undefined,
      start: (when = 0) => {
        bufferStarts.push(when);
      }
    }),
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
      connect: () => undefined
    }),
    createOscillator: () => {
      const rec: RecordedOscillator = {
        type: 'sine',
        ramps: [],
        startedAt: null,
        stoppedAt: null
      };
      oscillators.push(rec);
      return {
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
        start: (when = 0) => {
          rec.startedAt = when;
        },
        stop: (when = 0) => {
          rec.stoppedAt = when;
        }
      };
    }
  };

  (globalThis as unknown as { window?: unknown }).window = {
    AudioContext: function MockAudioContext() {
      return ctx;
    },
    setTimeout: globalThis.setTimeout,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval
  };

  return {
    oscillators,
    filters,
    gainPeaks,
    bufferStarts,
    getResumeCalls: () => resumeCalls
  };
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
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const startsBefore = mock.bufferStarts.length;
    audio.playCatMeow('throw');
    audio.playCatMeow('pet');
    expect(mock.bufferStarts.length - startsBefore).toBe(2);
    expect(mock.oscillators).toHaveLength(0);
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

  it('falls back to shorter purr-chirp meow when petted without fetch', () => {
    const mock = installMockAudioWindow('running');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    const audio = new RetroAudio();
    audio.playCatMeow('pet');

    expect(mock.oscillators).toHaveLength(4);
    expect(mock.filters.map((f) => f.type)).toEqual(['lowpass', 'bandpass', 'bandpass']);
    const purrOsc = mock.oscillators[0];
    expect(purrOsc?.ramps[0]?.value).toBe(112);
    const lfoOsc = mock.oscillators[1];
    expect(lfoOsc?.ramps[0]?.value).toBe(26);
    const chirpOsc = mock.oscillators[2];
    expect(chirpOsc?.ramps.map((r) => r.value)).toEqual([485, 565, 505]);
  });

  it('resumes suspended AudioContext and schedules meow once running', async () => {
    const mock = installMockAudioWindow('suspended');
    (globalThis as unknown as { fetch?: unknown }).fetch = undefined;
    const audio = new RetroAudio();
    audio.playCatMeow('throw');

    expect(mock.getResumeCalls()).toBeGreaterThanOrEqual(1);
    await Promise.resolve();
    expect(mock.oscillators).toHaveLength(2);

    audio.unlock();
    expect(mock.getResumeCalls()).toBeGreaterThanOrEqual(1);
  });
});
