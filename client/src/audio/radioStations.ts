export type RadioStationStyle =
  | 'lofi_rhodes'
  | 'bossa_nylon'
  | 'harp_flute'
  | 'waltz_organ'
  | 'retro_synth80'
  | 'kalimba_zen'
  | 'midnight_jazz'
  | 'tape_arp'
  | 'folk_pluck'
  | 'lounge_dub'
  | 'music_box'
  | 'ambient_drift';

export type RadioBassStyle = 'sustained' | 'pulse' | 'walk' | 'waltz' | 'eighth' | 'syncopated';
export type RadioChordMode = 'pad' | 'organ' | 'strum' | 'arp' | 'plucked' | 'dub_stab' | 'kalimba';
export type RadioDrumMode = 'none' | 'lofi' | 'bossa' | 'waltz' | 'synth80' | 'jazz_brush' | 'dub_rim';
export type RadioTextureMode = 'clean' | 'vinyl' | 'rain' | 'breeze';

export interface RadioStation {
  label: string;
  style: RadioStationStyle;
  barMs: number;
  chords: readonly (readonly number[])[];
  motif: readonly (readonly (number | null)[])[];
  bass: readonly number[];
  bassStyle: RadioBassStyle;
  chordMode: RadioChordMode;
  drumMode: RadioDrumMode;
  textureMode: RadioTextureMode;
  leadWave: OscillatorType;
  cutoffHz: number;
  padDetune: number;
}

export const RADIO_STATIONS: readonly RadioStation[] = [
  {
    label: 'FM 88.1',
    style: 'lofi_rhodes',
    barMs: 2220,
    chords: [
      [174.61, 220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 174.61, 220.0, 261.63],
      [130.81, 164.81, 196.0, 246.94],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 329.63]
    ],
    motif: [
      [440.0, null, 523.25, 493.88],
      [392.0, 440.0, null, 329.63],
      [349.23, null, 440.0, 392.0],
      [329.63, 392.0, null, 293.66],
      [523.25, null, 440.0, 392.0],
      [493.88, 440.0, null, 392.0]
    ],
    bass: [174.61, 164.81, 146.83, 130.81, 174.61, 196.0],
    bassStyle: 'pulse',
    chordMode: 'pad',
    drumMode: 'lofi',
    textureMode: 'rain',
    leadWave: 'sine',
    cutoffHz: 1290,
    padDetune: 1.003
  },
  {
    label: 'FM 89.7',
    style: 'bossa_nylon',
    barMs: 1860,
    chords: [
      [220.0, 261.63, 329.63, 392.0],
      [146.83, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 369.99],
      [130.81, 164.81, 196.0, 246.94],
      [174.61, 220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 174.61, 220.0, 261.63],
      [164.81, 207.65, 246.94, 293.66]
    ],
    motif: [
      [523.25, 493.88, null, 440.0, 392.0, null],
      [440.0, null, 523.25, 440.0, null, 349.23],
      [493.88, 440.0, null, 392.0, 369.99, null],
      [392.0, null, 440.0, 493.88, null, 329.63],
      [440.0, 523.25, null, 493.88, 440.0, null],
      [392.0, null, 440.0, 349.23, null, 329.63],
      [349.23, 392.0, null, 440.0, 329.63, null],
      [329.63, null, 415.3, 493.88, null, 440.0]
    ],
    bass: [220.0, 146.83, 196.0, 130.81, 174.61, 164.81, 146.83, 164.81],
    bassStyle: 'syncopated',
    chordMode: 'strum',
    drumMode: 'bossa',
    textureMode: 'clean',
    leadWave: 'triangle',
    cutoffHz: 1340,
    padDetune: 1.001
  },
  {
    label: 'FM 91.5',
    style: 'harp_flute',
    barMs: 2540,
    chords: [
      [196.0, 246.94, 293.66, 369.99],
      [146.83, 196.0, 220.0, 293.66],
      [164.81, 196.0, 246.94, 329.63],
      [130.81, 164.81, 196.0, 293.66],
      [185.0, 220.0, 277.18, 329.63],
      [146.83, 185.0, 220.0, 293.66]
    ],
    motif: [
      [587.33, null, 523.25, 493.88, null, 440.0],
      [440.0, 493.88, null, 523.25, null, 392.0],
      [493.88, null, 440.0, 392.0, null, 329.63],
      [392.0, 440.0, null, 493.88, null, 369.99],
      [554.37, null, 493.88, 440.0, null, 369.99],
      [440.0, null, 392.0, 369.99, 392.0, null]
    ],
    bass: [196.0, 146.83, 164.81, 130.81, 185.0, 146.83],
    bassStyle: 'sustained',
    chordMode: 'arp',
    drumMode: 'none',
    textureMode: 'breeze',
    leadWave: 'triangle',
    cutoffHz: 1300,
    padDetune: 1.0015
  },
  {
    label: 'FM 93.3',
    style: 'waltz_organ',
    barMs: 2040,
    chords: [
      [146.83, 185.0, 220.0, 277.18],
      [185.0, 220.0, 277.18, 329.63],
      [196.0, 246.94, 293.66, 369.99],
      [220.0, 277.18, 329.63, 392.0],
      [164.81, 196.0, 246.94, 293.66],
      [196.0, 233.08, 293.66, 349.23],
      [146.83, 185.0, 220.0, 293.66],
      [220.0, 246.94, 277.18, 329.63]
    ],
    motif: [
      [440.0, null, 554.37, 493.88, null, 440.0],
      [554.37, 493.88, null, 440.0, 369.99, null],
      [493.88, null, 587.33, 554.37, null, 493.88],
      [440.0, 493.88, null, 554.37, null, 392.0],
      [392.0, null, 440.0, 493.88, null, 369.99],
      [349.23, 440.0, null, 493.88, null, 440.0],
      [369.99, null, 440.0, 554.37, null, 440.0],
      [329.63, 369.99, null, 440.0, 392.0, null]
    ],
    bass: [146.83, 185.0, 196.0, 220.0, 164.81, 196.0, 146.83, 220.0],
    bassStyle: 'waltz',
    chordMode: 'organ',
    drumMode: 'waltz',
    textureMode: 'clean',
    leadWave: 'sine',
    cutoffHz: 1260,
    padDetune: 1.0035
  },
  {
    label: 'FM 95.1',
    style: 'retro_synth80',
    barMs: 1920,
    chords: [
      [155.56, 196.0, 233.08, 293.66],
      [130.81, 155.56, 196.0, 233.08],
      [207.65, 261.63, 311.13, 392.0],
      [233.08, 293.66, 349.23, 392.0],
      [174.61, 207.65, 261.63, 311.13],
      [130.81, 155.56, 196.0, 261.63],
      [207.65, 261.63, 311.13, 349.23],
      [233.08, 293.66, 349.23, 466.16]
    ],
    motif: [
      [392.0, null, 466.16, null, 587.33, 523.25],
      [466.16, 392.0, null, 349.23, null, 392.0],
      [523.25, null, 587.33, 466.16, null, 415.3],
      [466.16, 523.25, null, 392.0, null, 349.23],
      [523.25, null, 466.16, 415.3, null, 392.0],
      [392.0, 466.16, null, 523.25, null, 466.16],
      [415.3, null, 466.16, 523.25, 587.33, null],
      [466.16, null, 392.0, null, 349.23, null]
    ],
    bass: [155.56, 130.81, 207.65, 233.08, 174.61, 130.81, 207.65, 233.08],
    bassStyle: 'eighth',
    chordMode: 'pad',
    drumMode: 'synth80',
    textureMode: 'clean',
    leadWave: 'sawtooth',
    cutoffHz: 1350,
    padDetune: 1.0045
  },
  {
    label: 'FM 96.9',
    style: 'kalimba_zen',
    barMs: 2660,
    chords: [
      [130.81, 196.0, 246.94, 293.66],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 329.63],
      [164.81, 196.0, 246.94, 329.63],
      [146.83, 196.0, 220.0, 293.66]
    ],
    motif: [
      [523.25, null, null, 440.0, null, 392.0, null, null],
      [493.88, null, 440.0, null, 523.25, null, 392.0, null],
      [440.0, null, null, 349.23, null, 392.0, null, null],
      [392.0, null, 440.0, null, null, 329.63, null, null],
      [493.88, null, 523.25, null, 440.0, null, 392.0, null],
      [392.0, null, null, 329.63, 392.0, null, null, null]
    ],
    bass: [130.81, 220.0, 174.61, 196.0, 164.81, 146.83],
    bassStyle: 'sustained',
    chordMode: 'kalimba',
    drumMode: 'none',
    textureMode: 'breeze',
    leadWave: 'sine',
    cutoffHz: 1270,
    padDetune: 1.001
  },
  {
    label: 'FM 98.5',
    style: 'midnight_jazz',
    barMs: 2080,
    chords: [
      [146.83, 174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66, 349.23],
      [130.81, 164.81, 196.0, 246.94],
      [220.0, 261.63, 311.13, 392.0],
      [146.83, 174.61, 220.0, 293.66],
      [196.0, 233.08, 293.66, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [220.0, 261.63, 329.63, 369.99]
    ],
    motif: [
      [440.0, 392.0, null, 349.23, 329.63],
      [392.0, null, 493.88, 440.0, null],
      [329.63, 392.0, null, 440.0, 293.66],
      [349.23, null, 392.0, 329.63, null],
      [440.0, 523.25, null, 493.88, 392.0],
      [392.0, null, 349.23, 329.63, null],
      [329.63, 440.0, null, 392.0, 369.99],
      [392.0, null, 369.99, 329.63, null]
    ],
    bass: [146.83, 196.0, 130.81, 220.0, 146.83, 196.0, 164.81, 220.0],
    bassStyle: 'walk',
    chordMode: 'organ',
    drumMode: 'jazz_brush',
    textureMode: 'vinyl',
    leadWave: 'sine',
    cutoffHz: 1310,
    padDetune: 1.002
  },
  {
    label: 'FM 100.3',
    style: 'tape_arp',
    barMs: 2140,
    chords: [
      [233.08, 293.66, 349.23, 440.0],
      [196.0, 233.08, 293.66, 349.23],
      [155.56, 196.0, 233.08, 293.66],
      [174.61, 220.0, 261.63, 349.23],
      [146.83, 174.61, 233.08, 293.66],
      [130.81, 155.56, 196.0, 261.63],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 233.08, 293.66, 392.0]
    ],
    motif: [
      [587.33, null, null, 523.25, 466.16, null],
      [440.0, null, 392.0, null, 349.23, null],
      [311.13, null, 392.0, 466.16, null, null],
      [440.0, 392.0, null, 349.23, null, null],
      [466.16, null, 523.25, 440.0, null, 392.0],
      [392.0, null, 349.23, null, 311.13, null],
      [349.23, null, 440.0, 466.16, null, null],
      [466.16, 440.0, null, 392.0, null, null]
    ],
    bass: [233.08, 196.0, 155.56, 174.61, 146.83, 130.81, 174.61, 196.0],
    bassStyle: 'eighth',
    chordMode: 'arp',
    drumMode: 'lofi',
    textureMode: 'vinyl',
    leadWave: 'triangle',
    cutoffHz: 1360,
    padDetune: 1.0038
  },
  {
    label: 'FM 102.1',
    style: 'folk_pluck',
    barMs: 2340,
    chords: [
      [164.81, 196.0, 246.94, 293.66],
      [130.81, 164.81, 196.0, 246.94],
      [196.0, 246.94, 293.66, 329.63],
      [146.83, 220.0, 293.66, 329.63],
      [164.81, 196.0, 246.94, 329.63],
      [123.47, 146.83, 185.0, 246.94]
    ],
    motif: [
      [493.88, null, 440.0, 392.0],
      [392.0, 440.0, null, 329.63],
      [329.63, null, 392.0, 493.88],
      [440.0, null, 392.0, 369.99],
      [392.0, 493.88, null, 440.0],
      [369.99, null, 329.63, 293.66]
    ],
    bass: [164.81, 130.81, 196.0, 146.83, 164.81, 123.47],
    bassStyle: 'walk',
    chordMode: 'plucked',
    drumMode: 'none',
    textureMode: 'vinyl',
    leadWave: 'triangle',
    cutoffHz: 1320,
    padDetune: 1.0014
  },
  {
    label: 'FM 103.7',
    style: 'lounge_dub',
    barMs: 2420,
    chords: [
      [207.65, 261.63, 311.13, 392.0],
      [174.61, 207.65, 261.63, 311.13],
      [138.59, 174.61, 207.65, 261.63],
      [155.56, 196.0, 233.08, 311.13],
      [196.0, 233.08, 293.66, 349.23],
      [138.59, 174.61, 207.65, 293.66]
    ],
    motif: [
      [466.16, null, 523.25, null, 415.3, null],
      [392.0, null, null, 349.23, 392.0, null],
      [415.3, null, 466.16, null, 349.23, null],
      [311.13, null, 392.0, null, 466.16, null],
      [466.16, null, 392.0, null, 349.23, null],
      [415.3, null, 349.23, null, 311.13, null]
    ],
    bass: [207.65, 174.61, 138.59, 155.56, 196.0, 138.59],
    bassStyle: 'syncopated',
    chordMode: 'dub_stab',
    drumMode: 'dub_rim',
    textureMode: 'rain',
    leadWave: 'sine',
    cutoffHz: 1250,
    padDetune: 1.0022
  },
  {
    label: 'FM 105.5',
    style: 'music_box',
    barMs: 2620,
    chords: [
      [185.0, 220.0, 277.18, 329.63],
      [146.83, 185.0, 220.0, 277.18],
      [220.0, 277.18, 329.63, 369.99],
      [164.81, 207.65, 246.94, 329.63],
      [146.83, 185.0, 246.94, 293.66],
      [123.47, 146.83, 185.0, 246.94],
      [185.0, 220.0, 277.18, 369.99],
      [164.81, 207.65, 277.18, 329.63]
    ],
    motif: [
      [554.37, 493.88, 440.0, 554.37, null, 493.88],
      [440.0, null, 554.37, 493.88, 440.0, 369.99],
      [493.88, 554.37, null, 659.25, 554.37, 493.88],
      [440.0, 493.88, null, 440.0, 329.63, null],
      [493.88, 587.33, null, 554.37, 440.0, null],
      [369.99, 440.0, 493.88, null, 369.99, null],
      [554.37, null, 659.25, 554.37, 493.88, null],
      [440.0, 415.3, null, 493.88, 440.0, null]
    ],
    bass: [185.0, 146.83, 220.0, 164.81, 146.83, 123.47, 185.0, 164.81],
    bassStyle: 'waltz',
    chordMode: 'pad',
    drumMode: 'none',
    textureMode: 'clean',
    leadWave: 'sine',
    cutoffHz: 1330,
    padDetune: 1.0018
  },
  {
    label: 'FM 107.5',
    style: 'ambient_drift',
    barMs: 2980,
    chords: [
      [138.59, 174.61, 207.65, 261.63],
      [233.08, 277.18, 349.23, 415.3],
      [185.0, 233.08, 277.18, 349.23],
      [207.65, 261.63, 311.13, 349.23],
      [233.08, 277.18, 311.13, 415.3],
      [207.65, 233.08, 277.18, 349.23]
    ],
    motif: [
      [415.3, null, null, 523.25, null, 466.16],
      [523.25, null, 466.16, null, 415.3, null],
      [466.16, null, null, 554.37, 523.25, null],
      [415.3, null, 466.16, null, 349.23, null],
      [466.16, null, null, 523.25, 415.3, null],
      [349.23, null, 415.3, null, 311.13, null]
    ],
    bass: [138.59, 233.08, 185.0, 207.65, 233.08, 207.65],
    bassStyle: 'sustained',
    chordMode: 'pad',
    drumMode: 'none',
    textureMode: 'breeze',
    leadWave: 'sine',
    cutoffHz: 1240,
    padDetune: 1.004
  }
];
