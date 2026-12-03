import { describe, expect, it } from 'bun:test';
import {
  GUESS_WHO_CONTROLS_RECT,
  GUESS_WHO_GRID,
  GUESS_WHO_NAME_BAND_UV,
  GUESS_WHO_SCENE_SIZE,
  GUESS_WHO_SECRET_CARD,
  GUESS_WHO_TRAY_SIZE,
  getGuessWhoTileRect,
  getGuessWhoCardQuad,
  getGuessWhoHingedQuad,
  projectGuessWhoPoint,
  getGuessWhoQuadRegion,
  getGuessWhoTrayRect
} from '../client/src/scenes/guessWhoLayout.js';

describe('Guess Who tabletop layout', () => {
  it('places one local and one opponent tray opposite each other inside the table', () => {
    const localTray = getGuessWhoTrayRect('local');
    const opponentTray = getGuessWhoTrayRect('opponent');

    expect(localTray.y).toBeGreaterThan(opponentTray.y);
    expect(opponentTray.y + opponentTray.height).toBeLessThan(localTray.y);
    expect(localTray.x).toBeGreaterThanOrEqual(0);
    expect(localTray.x + localTray.width).toBeLessThanOrEqual(GUESS_WHO_SCENE_SIZE.width);
    expect(localTray.x + localTray.width).toBeLessThan(1488);
    expect(opponentTray.y + opponentTray.height).toBeLessThanOrEqual(GUESS_WHO_SCENE_SIZE.height);
    expect(GUESS_WHO_CONTROLS_RECT.y).toBeGreaterThanOrEqual(opponentTray.y + opponentTray.height);
    expect(GUESS_WHO_CONTROLS_RECT.y + GUESS_WHO_CONTROLS_RECT.height).toBeLessThanOrEqual(
      localTray.y
    );
  });

  it('fits thirty portrait hit areas inside each five-row tray', () => {
    for (const side of ['local', 'opponent'] as const) {
      const tray = getGuessWhoTrayRect(side);
      const cards = Array.from({ length: GUESS_WHO_GRID.columns * GUESS_WHO_GRID.rows }, (_, index) =>
        getGuessWhoTileRect(side, index)
      );

      expect(cards).toHaveLength(30);
      expect(cards.every((card) => card.x >= tray.x && card.x + card.width <= tray.x + tray.width)).toBe(true);
      expect(cards.every((card) => card.y >= tray.y && card.y + card.height <= tray.y + tray.height)).toBe(true);
      expect(tray.width).toBe(GUESS_WHO_TRAY_SIZE.width);
    }
  });
});

describe('Guess Who projected hinges', () => {
  it('keeps the hinge fixed throughout the full rotation from either seat', () => {
    for (const side of ['local', 'opponent'] as const) {
      for (let index = 0; index < 30; index++) {
        const upright = getGuessWhoCardQuad(side, index);
        for (const angle of [Math.PI / 6, Math.PI / 3, Math.PI / 2]) {
          const moved = getGuessWhoCardQuad(side, index, angle);
          expect(moved[2]).toEqual(upright[2]);
          expect(moved[3]).toEqual(upright[3]);
          expect(moved[0]).not.toEqual(upright[0]);
        }
        const lowered = getGuessWhoTileRect(side, index, true);
        const tray = getGuessWhoTrayRect(side);
        expect(lowered.x).toBeGreaterThanOrEqual(tray.x);
        expect(lowered.y).toBeGreaterThanOrEqual(tray.y);
        expect(lowered.x + lowered.width).toBeLessThanOrEqual(tray.x + tray.width);
        expect(lowered.y + lowered.height).toBeLessThanOrEqual(tray.y + tray.height);
      }
    }
  });

  it('makes distant cards smaller and keeps neighboring name bands separated', () => {
    const near = getGuessWhoTileRect('local', 24);
    const far = getGuessWhoTileRect('local', 0);
    expect(near.width).toBeGreaterThan(far.width);
    for (let row = 0; row < 4; row++) {
      const rear = getGuessWhoCardQuad('local', row * 6);
      const front = getGuessWhoCardQuad('local', (row + 1) * 6);
      expect(front[0].y).toBeGreaterThan(rear[3].y);
    }
  });

  it('places the secret in a front holder apart from the standing portrait rows', () => {
    const secret = getGuessWhoHingedQuad(
      'local',
      0,
      0,
      GUESS_WHO_SECRET_CARD.width,
      GUESS_WHO_SECRET_CARD.height
    );
    const nearestRow = getGuessWhoCardQuad('local', 24);
    expect(secret[0].y).toBeGreaterThan(nearestRow[3].y);
  });

  it('prevents lowered cards from overlapping neighboring upright rows or the secret card', () => {
    for (let row = 0; row < 4; row++) {
      const loweredRear = getGuessWhoTileRect('local', row * 6, true);
      const uprightFront = getGuessWhoTileRect('local', (row + 1) * 6, false);
      expect(loweredRear.y + loweredRear.height).toBeLessThan(uprightFront.y);
    }
    const loweredRow4 = getGuessWhoTileRect('local', 26, true);
    const secret = getGuessWhoHingedQuad(
      'local',
      0,
      0,
      GUESS_WHO_SECRET_CARD.width,
      GUESS_WHO_SECRET_CARD.height
    );
    expect(loweredRow4.y + loweredRow4.height).toBeLessThan(secret[0].y);
  });

  it('preserves the 256:344 vertical card aspect ratio for grid cards and secret holders', () => {
    const expectedRatio = 256 / 344;
    for (const side of ['local', 'opponent'] as const) {
      for (const index of [0, 12, 24]) {
        const rect = getGuessWhoTileRect(side, index, false);
        expect(Math.abs(rect.width / rect.height - expectedRatio)).toBeLessThan(0.03);
      }
      const secretQuad = getGuessWhoHingedQuad(
        side,
        0,
        0,
        GUESS_WHO_SECRET_CARD.width,
        GUESS_WHO_SECRET_CARD.height
      );
      const secretWidth = Math.abs(secretQuad[1].x - secretQuad[0].x);
      const secretHeight = Math.abs(secretQuad[3].y - secretQuad[0].y);
      expect(Math.abs(secretWidth / secretHeight - expectedRatio)).toBeLessThan(0.03);
      const tray = getGuessWhoTrayRect(side);
      expect(secretQuad[0].y).toBeGreaterThanOrEqual(tray.y);
      expect(secretQuad[3].y).toBeLessThanOrEqual(tray.y + tray.height);
    }
  });
});

describe('Guess Who shared camera', () => {
  it('shows height upward and makes the lower part of either tray wider', () => {
    for (const side of ['local', 'opponent'] as const) {
      const foot = projectGuessWhoPoint(side, 100, 0.5);
      const top = projectGuessWhoPoint(side, 100, 0.5, 60);
      expect(top.y).toBeLessThan(foot.y);
      const endA = projectGuessWhoPoint(side, 100, 0);
      const endB = projectGuessWhoPoint(side, 100, 1);
      const near = endA.y > endB.y ? endA : endB;
      const far = endA.y > endB.y ? endB : endA;
      expect(Math.abs(near.x - 960)).toBeGreaterThan(Math.abs(far.x - 960));
    }
  });

  it('keeps the independent name band inside the rotating card', () => {
    for (const angle of [0, Math.PI / 6, Math.PI / 3]) {
      const quad = getGuessWhoCardQuad('local', 0, angle);
      const name = getGuessWhoQuadRegion(
        quad,
        GUESS_WHO_NAME_BAND_UV.left,
        GUESS_WHO_NAME_BAND_UV.top,
        GUESS_WHO_NAME_BAND_UV.right,
        GUESS_WHO_NAME_BAND_UV.bottom
      );
      const xs = quad.map((p) => p.x);
      const ys = quad.map((p) => p.y);
      for (const point of name) {
        expect(point.x).toBeGreaterThanOrEqual(Math.min(...xs));
        expect(point.x).toBeLessThanOrEqual(Math.max(...xs));
        expect(point.y).toBeGreaterThanOrEqual(Math.min(...ys));
        expect(point.y).toBeLessThanOrEqual(Math.max(...ys));
      }
    }
  });
});
