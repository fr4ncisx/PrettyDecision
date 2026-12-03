import { describe, expect, it } from 'bun:test';
import {
  AMBIENT_DARK_ALPHA,
  computeLampCutoutDarknessAlpha,
  computeLampPatchAlpha,
  computeLightingLayers
} from '../client/src/scenes/rigs/lightingLayout.js';

describe('lightingLayout', () => {
  it('computes independent layer targets for all four light combinations', () => {
    const bothOn = computeLightingLayers(true, true);
    expect(bothOn.ambientDarkBaseAlpha).toBe(0);
    expect(bothOn.ambientLampPatchAlpha).toBe(0);
    expect(bothOn.lampOffLeftCoolAlpha).toBe(0);
    expect(bothOn.lampGlowVisible).toBe(true);
    expect(bothOn.lampNightGlowVisible).toBe(false);
    expect(bothOn.remoteLedGlowVisible).toBe(false);

    const onlyAmbient = computeLightingLayers(false, true);
    expect(onlyAmbient.ambientDarkBaseAlpha).toBe(0);
    expect(onlyAmbient.ambientLampPatchAlpha).toBe(0);
    expect(onlyAmbient.lampOffLeftCoolAlpha).toBe(1);
    expect(onlyAmbient.lampGlowVisible).toBe(false);
    expect(onlyAmbient.lampNightGlowVisible).toBe(false);
    expect(onlyAmbient.remoteLedGlowVisible).toBe(false);

    const onlyLamp = computeLightingLayers(true, false);
    expect(onlyLamp.ambientDarkBaseAlpha).toBe(1);
    expect(onlyLamp.ambientLampPatchAlpha).toBe(0);
    expect(onlyLamp.lampOffLeftCoolAlpha).toBe(0);
    expect(onlyLamp.lampGlowVisible).toBe(true);
    expect(onlyLamp.lampNightGlowVisible).toBe(true);
    expect(onlyLamp.remoteLedGlowVisible).toBe(true);

    const bothOff = computeLightingLayers(false, false);
    expect(bothOff.ambientDarkBaseAlpha).toBe(1);
    expect(bothOff.ambientLampPatchAlpha).toBe(1);
    expect(bothOff.lampOffLeftCoolAlpha).toBe(0);
    expect(bothOff.lampGlowVisible).toBe(false);
    expect(bothOff.lampNightGlowVisible).toBe(false);
    expect(bothOff.remoteLedGlowVisible).toBe(true);
  });

  it('punches a bright cutout at the lamp, softens into the table center, and keeps edges at 85% darkness', () => {
    const atLamp = computeLampCutoutDarknessAlpha(212, 496);
    const atRadio = computeLampCutoutDarknessAlpha(412, 536);
    const atCenter = computeLampCutoutDarknessAlpha(960, 540);
    const atRemote = computeLampCutoutDarknessAlpha(1648, 516);
    const atCorner = computeLampCutoutDarknessAlpha(1900, 1060);

    expect(atLamp).toBeLessThan(0.08);
    expect(atRadio).toBeGreaterThan(atLamp);
    expect(atRadio).toBeLessThan(0.32);
    expect(atCenter).toBeGreaterThan(0.35);
    expect(atCenter).toBeLessThan(0.62);
    expect(atRemote).toBeGreaterThan(0.8);
    expect(atCorner).toBeCloseTo(AMBIENT_DARK_ALPHA, 2);
  });

  it('reconstructs exact uniform ambient darkness when stacking cutout and lamp patch', () => {
    const samplePoints: ReadonlyArray<readonly [number, number]> = [
      [212, 496],
      [412, 536],
      [960, 540],
      [1488, 540],
      [1648, 516],
      [40, 40],
      [1900, 1060]
    ];

    for (const [x, y] of samplePoints) {
      const base = computeLampCutoutDarknessAlpha(x, y);
      const patch = computeLampPatchAlpha(base);
      const combined = base + patch * (1 - base);
      expect(combined).toBeCloseTo(AMBIENT_DARK_ALPHA, 5);
      expect(patch).toBeGreaterThanOrEqual(0);
      expect(patch).toBeLessThanOrEqual(1);
    }
  });
});
