import type { RadioStation } from './radioStations.js';

export type TrackRadioSourceFn = (source: AudioScheduledSourceNode) => void;

function scheduleVoice(
  ctx: AudioContext,
  dest: AudioNode,
  wave: OscillatorType,
  freq: number,
  startAt: number,
  durSec: number,
  attackSec: number,
  peakGain: number,
  track: TrackRadioSourceFn
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, startAt);
  gain.gain.setValueAtTime(0.001, startAt);
  gain.gain.linearRampToValueAtTime(peakGain, startAt + attackSec);
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + durSec);
  osc.connect(gain);
  gain.connect(dest);
  track(osc);
  osc.start(startAt);
  osc.stop(startAt + durSec + 0.03);
}

function scheduleNoiseBrush(
  ctx: AudioContext,
  dest: AudioNode,
  startAt: number,
  durSec: number,
  centerHz: number,
  peakGain: number,
  track: TrackRadioSourceFn
): void {
  const frames = Math.max(64, Math.floor(ctx.sampleRate * durSec));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / frames, 1.8);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(centerHz, startAt);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(peakGain, startAt);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  track(src);
  src.start(startAt);
}

function scheduleKickThump(
  ctx: AudioContext,
  dest: AudioNode,
  startAt: number,
  peakGain: number,
  track: TrackRadioSourceFn
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(165, startAt);
  osc.frequency.exponentialRampToValueAtTime(64, startAt + 0.14);
  gain.gain.setValueAtTime(0.001, startAt);
  gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.19);
  osc.connect(gain);
  gain.connect(dest);
  track(osc);
  osc.start(startAt);
  osc.stop(startAt + 0.21);
}

export function createSpeakerCabinetBus(
  ctx: AudioContext,
  output: GainNode,
  cutoffHz: number,
  now: number
): AudioNode {
  const cabinetHighpass = ctx.createBiquadFilter();
  cabinetHighpass.type = 'highpass';
  cabinetHighpass.Q.value = 1.05;
  cabinetHighpass.frequency.setValueAtTime(340, now);

  const cabinetLowpass = ctx.createBiquadFilter();
  cabinetLowpass.type = 'lowpass';
  cabinetLowpass.Q.value = 1.5;
  cabinetLowpass.frequency.setValueAtTime(cutoffHz, now);

  const speakerHorn = ctx.createBiquadFilter();
  speakerHorn.type = 'bandpass';
  speakerHorn.Q.value = 1.35;
  speakerHorn.frequency.setValueAtTime(920, now);

  const hornGain = ctx.createGain();
  hornGain.gain.setValueAtTime(0.54, now);

  const busMakeup = ctx.createGain();
  busMakeup.gain.setValueAtTime(1.65, now);

  cabinetHighpass.connect(cabinetLowpass);
  cabinetLowpass.connect(busMakeup);
  cabinetHighpass.connect(speakerHorn);
  speakerHorn.connect(hornGain);
  hornGain.connect(busMakeup);
  busMakeup.connect(output);
  return cabinetHighpass;
}

function scheduleChords(
  ctx: AudioContext,
  dest: AudioNode,
  station: RadioStation,
  chord: readonly number[],
  now: number,
  barSec: number,
  track: TrackRadioSourceFn
): void {
  if (station.chordMode === 'strum') {
    for (const hitOffset of [0, barSec * 0.375, barSec * 0.72]) {
      chord.forEach((freq, idx) => {
        const start = now + hitOffset + idx * 0.018;
        scheduleVoice(ctx, dest, 'triangle', freq * 1.5, start, barSec * 0.36, 0.012, 0.013, track);
      });
    }
    return;
  }

  if (station.chordMode === 'arp') {
    const pattern = [0, 1, 2, 3, 2, 1, 3, 2];
    const step = barSec / pattern.length;
    pattern.forEach((chordIdx, i) => {
      const freq = chord[chordIdx % chord.length]!;
      scheduleVoice(ctx, dest, 'triangle', freq * 1.5, now + i * step, step * 1.35, 0.014, 0.015, track);
    });
    return;
  }

  if (station.chordMode === 'plucked') {
    const order = [0, 2, 1, 3, 0, 2];
    const step = barSec / order.length;
    order.forEach((chordIdx, i) => {
      const freq = chord[chordIdx % chord.length]!;
      scheduleVoice(ctx, dest, 'triangle', freq * 2, now + i * step, step * 1.1, 0.01, 0.016, track);
    });
    return;
  }

  if (station.chordMode === 'organ') {
    const third = barSec / 3;
    for (const offset of [third, third * 2]) {
      for (const freq of chord.slice(1)) {
        scheduleVoice(ctx, dest, 'triangle', freq * 1.5, now + offset, third * 0.65, 0.025, 0.012, track);
      }
    }
    return;
  }

  if (station.chordMode === 'dub_stab') {
    for (const offset of [barSec * 0.25, barSec * 0.75]) {
      for (const freq of chord) {
        scheduleVoice(ctx, dest, 'sine', freq * 1.5, now + offset, barSec * 0.24, 0.018, 0.017, track);
        scheduleVoice(ctx, dest, 'sine', freq * 1.5, now + offset + barSec * 0.16, barSec * 0.22, 0.02, 0.007, track);
      }
    }
    return;
  }

  if (station.chordMode === 'kalimba') {
    for (const [stepPos, ci] of [[0, 1], [0.28, 2], [0.56, 3], [0.8, 1]] as const) {
      const freq = chord[ci % chord.length]!;
      const start = now + barSec * stepPos;
      scheduleVoice(ctx, dest, 'sine', freq * 2, start, 0.42, 0.007, 0.022, track);
      scheduleVoice(ctx, dest, 'triangle', freq * 4, start, 0.09, 0.005, 0.006, track);
    }
    return;
  }

  const attack = station.style === 'music_box' ? 0.48 : 0.26;
  for (let i = 0; i < chord.length; i += 1) {
    const freq = chord[i]!;
    scheduleVoice(ctx, dest, 'sine', freq, now, barSec * 1.02, attack, 0.019, track);
    if (i === 1 || i === 3) {
      scheduleVoice(ctx, dest, 'triangle', freq * station.padDetune, now, barSec * 1.0, attack + 0.06, 0.0075, track);
    }
  }
}

function scheduleBass(
  ctx: AudioContext,
  dest: AudioNode,
  station: RadioStation,
  bassNote: number,
  now: number,
  barSec: number,
  track: TrackRadioSourceFn
): void {
  const bassWave: OscillatorType = station.style === 'retro_synth80' ? 'sawtooth' : 'sine';
  const baseFreq = bassNote * 2;

  if (station.bassStyle === 'eighth') {
    const eighth = barSec / 8;
    for (let i = 0; i < 8; i += 1) {
      scheduleVoice(ctx, dest, bassWave, baseFreq, now + i * eighth, eighth * 0.82, 0.014, 0.024, track);
    }
    return;
  }

  if (station.bassStyle === 'walk') {
    const q = barSec / 4;
    const steps = [baseFreq, baseFreq * 1.122, baseFreq * 1.498, baseFreq * 1.335];
    steps.forEach((freq, i) => {
      scheduleVoice(ctx, dest, 'sine', freq, now + i * q, q * 0.86, 0.025, 0.038, track);
    });
    return;
  }

  if (station.bassStyle === 'syncopated') {
    const hits: ReadonlyArray<readonly [number, number, number]> = [
      [0, baseFreq, 0.32],
      [0.375, baseFreq * 1.498, 0.26],
      [0.75, baseFreq * 1.335, 0.22]
    ];
    for (const [pos, freq, durFrac] of hits) {
      scheduleVoice(ctx, dest, 'sine', freq, now + pos * barSec, barSec * durFrac, 0.02, 0.04, track);
    }
    return;
  }

  if (station.bassStyle === 'waltz') {
    const third = barSec / 3;
    scheduleVoice(ctx, dest, 'sine', baseFreq, now, third * 0.9, 0.03, 0.044, track);
    scheduleVoice(ctx, dest, 'sine', baseFreq * 1.498, now + third, third * 0.72, 0.02, 0.024, track);
    scheduleVoice(ctx, dest, 'sine', baseFreq * 1.498, now + third * 2, third * 0.72, 0.02, 0.02, track);
    return;
  }

  if (station.bassStyle === 'pulse') {
    const half = barSec * 0.5;
    scheduleVoice(ctx, dest, 'sine', baseFreq, now, half * 0.85, 0.035, 0.042, track);
    scheduleVoice(ctx, dest, 'sine', baseFreq * 1.498, now + half, half * 0.82, 0.035, 0.032, track);
    return;
  }

  scheduleVoice(ctx, dest, 'sine', baseFreq, now, barSec * 0.9, 0.1, 0.042, track);
}

function scheduleDrums(
  ctx: AudioContext,
  dest: AudioNode,
  station: RadioStation,
  now: number,
  barSec: number,
  track: TrackRadioSourceFn
): void {
  if (station.drumMode === 'lofi') {
    scheduleKickThump(ctx, dest, now, 0.046, track);
    scheduleKickThump(ctx, dest, now + barSec * 0.625, 0.034, track);
    scheduleNoiseBrush(ctx, dest, now + barSec * 0.25, 0.11, 980, 0.028, track);
    scheduleNoiseBrush(ctx, dest, now + barSec * 0.75, 0.12, 980, 0.03, track);
    for (let i = 0; i < 4; i += 1) {
      scheduleNoiseBrush(ctx, dest, now + barSec * (i * 0.25 + 0.125), 0.045, 1180, 0.011, track);
    }
    return;
  }

  if (station.drumMode === 'bossa') {
    for (const pos of [0, 0.1875, 0.375, 0.625, 0.75]) {
      scheduleVoice(ctx, dest, 'triangle', 740, now + barSec * pos, 0.042, 0.004, 0.016, track);
    }
    for (let i = 0; i < 8; i += 1) {
      scheduleNoiseBrush(ctx, dest, now + barSec * (i / 8), 0.038, 1120, i % 2 === 0 ? 0.011 : 0.007, track);
    }
    return;
  }

  if (station.drumMode === 'waltz') {
    const third = barSec / 3;
    scheduleKickThump(ctx, dest, now, 0.042, track);
    scheduleNoiseBrush(ctx, dest, now + third, 0.09, 960, 0.02, track);
    scheduleNoiseBrush(ctx, dest, now + third * 2, 0.09, 960, 0.018, track);
    return;
  }

  if (station.drumMode === 'synth80') {
    const quarter = barSec / 4;
    for (let i = 0; i < 4; i += 1) {
      scheduleKickThump(ctx, dest, now + i * quarter, 0.042, track);
    }
    scheduleNoiseBrush(ctx, dest, now + quarter, 0.12, 1020, 0.028, track);
    scheduleNoiseBrush(ctx, dest, now + quarter * 3, 0.12, 1020, 0.028, track);
    return;
  }

  if (station.drumMode === 'jazz_brush') {
    for (const [pos, gain] of [[0, 0.018], [0.25, 0.024], [0.415, 0.014], [0.5, 0.018], [0.75, 0.024], [0.915, 0.014]] as const) {
      scheduleNoiseBrush(ctx, dest, now + barSec * pos, 0.075, 1140, gain, track);
    }
    return;
  }

  if (station.drumMode === 'dub_rim') {
    scheduleKickThump(ctx, dest, now, 0.045, track);
    scheduleKickThump(ctx, dest, now + barSec * 0.5, 0.036, track);
    scheduleVoice(ctx, dest, 'square', 680, now + barSec * 0.25, 0.035, 0.003, 0.01, track);
    scheduleVoice(ctx, dest, 'square', 680, now + barSec * 0.75, 0.035, 0.003, 0.01, track);
  }
}

function scheduleLeadMotif(
  ctx: AudioContext,
  dest: AudioNode,
  station: RadioStation,
  motifBar: readonly (number | null)[],
  now: number,
  barSec: number,
  track: TrackRadioSourceFn
): void {
  const stepSec = barSec / motifBar.length;
  motifBar.forEach((note, stepIdx) => {
    if (note === null) {
      return;
    }
    const startAt = now + stepIdx * stepSec + 0.025;
    if (station.style === 'music_box') {
      scheduleVoice(ctx, dest, 'sine', note * 1.5, startAt, stepSec * 0.95, 0.008, 0.024, track);
      scheduleVoice(ctx, dest, 'sine', note * 3, startAt, 0.09, 0.005, 0.007, track);
      return;
    }
    if (station.style === 'kalimba_zen') {
      scheduleVoice(ctx, dest, 'sine', note, startAt, 0.48, 0.008, 0.028, track);
      scheduleVoice(ctx, dest, 'triangle', note * 2, startAt, 0.08, 0.005, 0.008, track);
      return;
    }
    const attack = station.style === 'harp_flute' ? 0.11 : station.style === 'retro_synth80' ? 0.025 : 0.045;
    const dur = stepSec * (station.style === 'ambient_drift' ? 1.45 : 0.95);
    const peak = station.style === 'retro_synth80' ? 0.019 : 0.027;
    scheduleVoice(ctx, dest, station.leadWave, note, startAt, dur, attack, peak, track);
    scheduleVoice(ctx, dest, 'sine', note, startAt + 0.3, dur * 0.85, 0.06, 0.0075, track);
  });
}

function scheduleAmbientTexture(
  ctx: AudioContext,
  dest: AudioNode,
  station: RadioStation,
  now: number,
  barSec: number,
  track: TrackRadioSourceFn
): void {
  const frames = Math.floor(ctx.sampleRate * barSec);
  const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let pink = 0;

  for (let i = 0; i < frames; i += 1) {
    const white = Math.random() * 2 - 1;
    pink = pink * 0.88 + white * 0.12;
    if (station.textureMode === 'vinyl') {
      const pop = Math.random() < 0.0014 ? (Math.random() * 2 - 1) * 1.4 : 0;
      data[i] = pink * 0.2 + pop;
    } else if (station.textureMode === 'rain') {
      data[i] = (white * 0.25 + pink * 0.75) * 0.32;
    } else {
      data[i] = pink * 0.16;
    }
  }

  const src = ctx.createBufferSource();
  src.buffer = buf;
  const gain = ctx.createGain();
  const level = station.textureMode === 'rain' ? 0.014 : station.textureMode === 'vinyl' ? 0.009 : 0.0045;
  gain.gain.setValueAtTime(level, now);
  src.connect(gain);
  gain.connect(dest);
  track(src);
  src.start(now);
}

export function scheduleRadioBar(
  ctx: AudioContext,
  output: GainNode,
  station: RadioStation,
  stepIndex: number,
  now: number,
  track: TrackRadioSourceFn
): void {
  const barSec = station.barMs / 1000;
  const idx = stepIndex % station.chords.length;
  const chord = station.chords[idx] ?? station.chords[0]!;
  const motifBar = station.motif[idx] ?? station.motif[0]!;
  const bassNote = station.bass[idx] ?? station.bass[0]!;
  const speakerBus = createSpeakerCabinetBus(ctx, output, station.cutoffHz, now);

  scheduleChords(ctx, speakerBus, station, chord, now, barSec, track);
  scheduleBass(ctx, speakerBus, station, bassNote, now, barSec, track);
  scheduleDrums(ctx, speakerBus, station, now, barSec, track);
  scheduleLeadMotif(ctx, speakerBus, station, motifBar, now, barSec, track);
  scheduleAmbientTexture(ctx, speakerBus, station, now, barSec, track);
}
