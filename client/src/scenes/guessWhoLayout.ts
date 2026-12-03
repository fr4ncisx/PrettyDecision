import type { SeatRole } from '../../../shared/protocol.js';

export interface GuessWhoRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GuessWhoPoint {
  x: number;
  y: number;
}

export type GuessWhoBoardSide = 'local' | 'opponent';
export type GuessWhoQuad = [GuessWhoPoint, GuessWhoPoint, GuessWhoPoint, GuessWhoPoint];

export const GUESS_WHO_SCENE_SIZE = { width: 1920, height: 1080 } as const;
export const GUESS_WHO_TRAY_SIZE = { width: 620, height: 452 } as const;
export const GUESS_WHO_GRID = {
  columns: 6,
  rows: 5,
  columnPitch: 92,
  rowPitch: 0.175,
  farRow: 0.94,
  cardWidth: 54,
  cardHeight: 82
} as const;
export const GUESS_WHO_SECRET_CARD = { width: 58, height: 88 } as const;
export const GUESS_WHO_CONTROLS_RECT: GuessWhoRect = { x: 610, y: 412, width: 700, height: 104 };
export const GUESS_WHO_INSPECTION_RECT: GuessWhoRect = { x: 1290, y: 615, width: 230, height: 295 };
export const GUESS_WHO_NAME_BAND_UV = {
  left: 23 / 256,
  top: 202 / 344,
  right: 233 / 256,
  bottom: 312 / 344
} as const;
export const GUESS_WHO_TRAY_COLORS: Record<
  SeatRole,
  { main: number; dark: number; light: number; hexMain: string; hexDark: string; hexLight: string }
> = {
  host: {
    main: 0x2454b4,
    dark: 0x142b68,
    light: 0x6086e0,
    hexMain: '#2454b4',
    hexDark: '#142b68',
    hexLight: '#6086e0'
  },
  guest: {
    main: 0xd44227,
    dark: 0x842818,
    light: 0xf87542,
    hexMain: '#d44227',
    hexDark: '#842818',
    hexLight: '#f87542'
  }
};

export function getGuessWhoTrayRect(side: GuessWhoBoardSide): GuessWhoRect {
  return {
    x: 960 - GUESS_WHO_TRAY_SIZE.width / 2,
    y: side === 'local' ? 524 : 48,
    width: GUESS_WHO_TRAY_SIZE.width,
    height: side === 'local' ? GUESS_WHO_TRAY_SIZE.height : 360
  };
}

export function projectGuessWhoPoint(
  side: GuessWhoBoardSide,
  x: number,
  z: number,
  height = 0
): GuessWhoPoint {
  const direction = side === 'local' ? -1 : 1;
  const baseY = side === 'local' ? 964 : 104;
  const span = side === 'local' ? 400 : 310;
  const groundY = baseY + direction * z * span;
  const scale = 0.65 + (0.35 * groundY) / 964;
  return {
    x: 960 - direction * x * scale,
    y: groundY - height * 0.88 * scale
  };
}

export function getGuessWhoSurfaceQuad(
  side: GuessWhoBoardSide,
  left: number,
  right: number,
  near: number,
  far: number
): GuessWhoQuad {
  return [
    projectGuessWhoPoint(side, left, far),
    projectGuessWhoPoint(side, right, far),
    projectGuessWhoPoint(side, right, near),
    projectGuessWhoPoint(side, left, near)
  ];
}

export function getGuessWhoCardAnchor(index: number): { x: number; z: number } {
  return {
    x: ((index % GUESS_WHO_GRID.columns) - (GUESS_WHO_GRID.columns - 1) / 2) * GUESS_WHO_GRID.columnPitch,
    z: GUESS_WHO_GRID.farRow - Math.floor(index / GUESS_WHO_GRID.columns) * GUESS_WHO_GRID.rowPitch
  };
}

export function getGuessWhoCardQuad(side: GuessWhoBoardSide, index: number, angle = 0): GuessWhoQuad {
  const anchor = getGuessWhoCardAnchor(index);
  return getGuessWhoHingedQuad(
    side,
    anchor.x,
    anchor.z,
    GUESS_WHO_GRID.cardWidth,
    GUESS_WHO_GRID.cardHeight,
    angle
  );
}

export function getGuessWhoHingedQuad(
  side: GuessWhoBoardSide,
  center: number,
  z: number,
  width: number,
  height: number,
  angle = 0
): GuessWhoQuad {
  const foldDir = side === 'local' ? 1 : -1;
  const topZ = z + foldDir * ((height * Math.sin(angle)) / 720);
  const topHeight = height * Math.cos(angle);
  return [
    projectGuessWhoPoint(side, center - width / 2, topZ, topHeight),
    projectGuessWhoPoint(side, center + width / 2, topZ, topHeight),
    projectGuessWhoPoint(side, center + width / 2, z),
    projectGuessWhoPoint(side, center - width / 2, z)
  ];
}

export function getGuessWhoQuadBounds(quad: GuessWhoQuad): GuessWhoRect {
  const xs = quad.map((point) => point.x);
  const ys = quad.map((point) => point.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys)
  };
}

export function getGuessWhoTileRect(side: GuessWhoBoardSide, index: number, lowered = false): GuessWhoRect {
  return getGuessWhoQuadBounds(getGuessWhoCardQuad(side, index, lowered ? Math.PI / 2 : 0));
}

export function getGuessWhoSecretCardRect(side: GuessWhoBoardSide): GuessWhoRect {
  return getGuessWhoQuadBounds(
    getGuessWhoHingedQuad(side, 0, 0, GUESS_WHO_SECRET_CARD.width, GUESS_WHO_SECRET_CARD.height)
  );
}

export function getGuessWhoQuadRegion(
  quad: GuessWhoQuad,
  left: number,
  top: number,
  right: number,
  bottom: number
): GuessWhoQuad {
  const at = (u: number, v: number): GuessWhoPoint => ({
    x: (1 - v) * ((1 - u) * quad[0].x + u * quad[1].x) + v * ((1 - u) * quad[3].x + u * quad[2].x),
    y: (1 - v) * ((1 - u) * quad[0].y + u * quad[1].y) + v * ((1 - u) * quad[3].y + u * quad[2].y)
  });
  return [at(left, top), at(right, top), at(right, bottom), at(left, bottom)];
}
