import { describe, expect, test } from 'bun:test';
import { RADIO_ANTENNA_POSE_COUNT, RADIO_MAX_VOLUME, RADIO_MIN_VOLUME } from '../shared/protocol.js';
import {
  RADIO_ANTENNA_POSES,
  RADIO_CLOSEUP_BUTTONS,
  RADIO_CLOSEUP_POSE,
  RADIO_DISPLAY_SCREEN,
  RADIO_TABLE_POSE,
  getStationDialNeedlePose,
  getVolumeMeterSegments
} from '../client/src/scenes/rigs/radioLayout.js';

describe('radioLayout', () => {
  test('defines distinct antenna poses that clear the top carrying handle on the table', () => {
    expect(RADIO_ANTENNA_POSES.length).toBe(RADIO_ANTENNA_POSE_COUNT);
    const seen = new Set<string>();

    for (const pose of RADIO_ANTENNA_POSES) {
      const key = `${pose.angle}:${pose.scaleY}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);

      const rad = ((pose.angle - 90) * Math.PI) / 180;
      const tipY = RADIO_TABLE_POSE.antennaPivotY + Math.sin(rad) * 136 * pose.scaleY;
      expect(tipY).toBeLessThan(RADIO_TABLE_POSE.y - 92);
    }
  });

  test('keeps closeup hardware hitboxes aligned over physical controls, tactile (>=34px), and non-overlapping', () => {
    const entries = Object.entries(RADIO_CLOSEUP_BUTTONS);
    expect(entries.length).toBe(4);
    expect(RADIO_CLOSEUP_BUTTONS.tune.x).toBeLessThan(0);
    expect(RADIO_CLOSEUP_BUTTONS.volDown.x).toBeGreaterThan(0);
    expect(RADIO_CLOSEUP_BUTTONS.volUp.x).toBeGreaterThan(RADIO_CLOSEUP_BUTTONS.volDown.x);
    expect(RADIO_CLOSEUP_BUTTONS.power.x).toBeGreaterThan(RADIO_CLOSEUP_BUTTONS.volUp.x);

    for (const [, btn] of entries) {
      expect(btn.width).toBeGreaterThanOrEqual(36);
      expect(btn.height).toBeGreaterThanOrEqual(34);
      expect(Math.abs(btn.x) + btn.width / 2).toBeLessThanOrEqual(RADIO_CLOSEUP_POSE.width / 2);
      expect(Math.abs(btn.y) + btn.height / 2).toBeLessThanOrEqual(RADIO_CLOSEUP_POSE.height / 2);
    }

    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const a = entries[i]![1];
        const b = entries[j]![1];
        const minGapX = (a.width + b.width) / 2 + 2;
        const minGapY = (a.height + b.height) / 2 + 2;
        const separated = Math.abs(a.x - b.x) >= minGapX || Math.abs(a.y - b.y) >= minGapY;
        expect(separated).toBe(true);
      }
    }
  });

  test('computes LED volume meter bars and clamped station needle pose following the -5 deg dial slope', () => {
    expect(getVolumeMeterSegments(RADIO_MIN_VOLUME)).toBe(0);
    expect(getVolumeMeterSegments(50)).toBe(5);
    expect(getVolumeMeterSegments(RADIO_MAX_VOLUME)).toBe(10);
    expect(getVolumeMeterSegments(140)).toBe(10);
    expect(getVolumeMeterSegments(-10)).toBe(0);

    const low = getStationDialNeedlePose(0, 12, false);
    const high = getStationDialNeedlePose(11, 12, false);
    const closeupLow = getStationDialNeedlePose(0, 12, true);
    const closeupHigh = getStationDialNeedlePose(11, 12, true);
    expect(high.x).toBeGreaterThan(low.x);
    expect(high.y).toBeLessThan(low.y);
    expect(closeupHigh.x - closeupLow.x).toBeGreaterThan(high.x - low.x);
    expect(closeupHigh.y).toBeLessThan(closeupLow.y);
  });

  test('places the digital volume/station display screen inside the cassette door window', () => {
    expect(RADIO_DISPLAY_SCREEN.width).toBeGreaterThanOrEqual(96);
    expect(RADIO_DISPLAY_SCREEN.height).toBeGreaterThanOrEqual(36);
    expect(RADIO_DISPLAY_SCREEN.x).toBeGreaterThan(0);
    expect(RADIO_DISPLAY_SCREEN.y).toBeGreaterThan(20);
    expect(RADIO_DISPLAY_SCREEN.angle).toBeLessThan(0);
  });
});
