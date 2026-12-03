export const RADIO_TABLE_POSE = {
  x: 428,
  y: 496,
  width: 240,
  height: 192,
  antennaPivotX: 374,
  antennaPivotY: 440,
  batteriesX: 576,
  batteriesY: 560,
  tableBodyHitArea: { x: 14, y: 42, width: 212, height: 146 }
} as const;

export const RADIO_CLOSEUP_POSE = {
  x: 960,
  y: 540,
  width: 600,
  height: 480,
  backdropDepth: 35.5,
  depth: 36,
  glowDepth: 39.2
} as const;

export const RADIO_ANTENNA_POSES: ReadonlyArray<{ angle: number; scaleY: number }> = [
  { angle: -24, scaleY: 1.06 },
  { angle: -6, scaleY: 0.96 },
  { angle: 12, scaleY: 1.04 },
  { angle: 30, scaleY: 0.94 },
  { angle: 46, scaleY: 1.0 },
  { angle: 62, scaleY: 0.92 }
];

export const RADIO_CLOSEUP_BUTTONS = {
  tune: { x: -112, y: -130, width: 64, height: 38 },
  volDown: { x: 174, y: -152, width: 38, height: 36 },
  volUp: { x: 218, y: -154, width: 38, height: 36 },
  power: { x: 253, y: -100, width: 46, height: 40 }
} as const;

export const RADIO_DISPLAY_SCREEN = {
  x: 46,
  y: 52,
  width: 106,
  height: 42,
  angle: -5.5
} as const;

export function getVolumeMeterSegments(volumePercent: number): number {
  const clamped = Math.max(0, Math.min(100, Math.round(volumePercent)));
  return Math.round(clamped / 10);
}

export function getStationDialNeedlePose(
  stationIndex: number,
  stationCount: number,
  closeup: boolean
): { x: number; y: number } {
  const safeCount = Math.max(2, stationCount);
  const t = Math.max(0, Math.min(1, stationIndex / (safeCount - 1)));
  if (closeup) {
    return {
      x: -49 + t * 144,
      y: -70 - t * 15
    };
  }
  return {
    x: RADIO_TABLE_POSE.x - 20 + t * 58,
    y: RADIO_TABLE_POSE.y - 28 - t * 6
  };
}
