import { describe, expect, it } from 'bun:test';
import {
  CLAP_HIT_TIMINGS_MS,
  getClapChoreography,
  getClapPalmWorldPoint
} from '../client/src/scenes/rigs/clapAnimationLayout.js';

describe('clapAnimationLayout', () => {
  it('enters at a relaxed diagonal angle with lower foreground impact (~48-55 deg)', () => {
    for (const isLocal of [true, false]) {
      const cfg = getClapChoreography(isLocal);
      expect(Math.abs(cfg.leftBase.angle)).toBeGreaterThanOrEqual(46);
      expect(Math.abs(cfg.leftBase.angle)).toBeLessThanOrEqual(56);
      expect(Math.abs(cfg.rightStrike.angle)).toBeGreaterThanOrEqual(42);
      expect(Math.abs(cfg.rightStrike.angle)).toBeLessThanOrEqual(54);
      expect(Math.sign(cfg.leftBase.angle)).toBe(-Math.sign(cfg.rightStrike.angle));
      expect(Math.abs(cfg.rightStrike.angle)).toBeGreaterThan(Math.abs(cfg.rightOpen.angle));
      if (isLocal) {
        expect(cfg.impactPoint.y).toBeGreaterThanOrEqual(820);
      } else {
        expect(cfg.impactPoint.y).toBeLessThanOrEqual(260);
      }
    }
  });

  it('cycles through open, strike, and rebound frames across both seats', () => {
    for (const isLocal of [true, false]) {
      const cfg = getClapChoreography(isLocal);
      const leftVariants = new Set(cfg.leftSteps.map((s) => s.variant));
      const rightVariants = new Set(cfg.rightSteps.map((s) => s.variant));

      expect(leftVariants).toEqual(new Set(['clap_base_open', 'clap_base', 'clap_base_rebound']));
      expect(rightVariants).toEqual(new Set(['clap_open', 'clap', 'clap_rebound']));

      const openStepL = cfg.leftSteps.find((s) => s.variant === 'clap_base_open');
      const openStepR = cfg.rightSteps.find((s) => s.variant === 'clap_open');
      const hitStepL = cfg.leftSteps.find((s) => s.variant === 'clap_base');
      const hitStepR = cfg.rightSteps.find((s) => s.variant === 'clap');

      expect(openStepL).toBeDefined();
      expect(openStepR).toBeDefined();
      expect(hitStepL).toBeDefined();
      expect(hitStepR).toBeDefined();
      if (!openStepL || !openStepR || !hitStepL || !hitStepR) {
        continue;
      }

      const openLeftPalm = getClapPalmWorldPoint(openStepL, cfg.scale, isLocal, false);
      const openRightPalm = getClapPalmWorldPoint(openStepR, cfg.scale, isLocal, true);
      expect(openRightPalm.x - openLeftPalm.x).toBeGreaterThanOrEqual(95);

      const hitLeftPalm = getClapPalmWorldPoint(hitStepL, cfg.scale, isLocal, false);
      const hitRightPalm = getClapPalmWorldPoint(hitStepR, cfg.scale, isLocal, true);
      expect(Math.abs(hitLeftPalm.x - 960)).toBeLessThanOrEqual(28);
      expect(hitRightPalm.x - hitLeftPalm.x).toBeGreaterThanOrEqual(28);
      expect(hitRightPalm.x - hitLeftPalm.x).toBeLessThanOrEqual(72);
      expect(Math.abs(hitLeftPalm.y - hitRightPalm.y)).toBeLessThanOrEqual(38);

      expect(Math.abs(cfg.impactPoint.x - 960)).toBeLessThanOrEqual(12);
      expect(Math.abs(cfg.impactPoint.y - hitLeftPalm.y)).toBeLessThanOrEqual(32);
      if (isLocal) {
        expect(cfg.cuePoint.y).toBeLessThan(cfg.impactPoint.y);
      } else {
        expect(cfg.cuePoint.y).toBeGreaterThan(cfg.impactPoint.y);
      }
    }
  });

  it('keeps sleeve bottom corners outside the 1920x1080 viewport throughout the animation', () => {
    const halfSleeveWidth = 54;
    for (const isLocal of [true, false]) {
      const cfg = getClapChoreography(isLocal);
      const allPoses = [
        ...cfg.leftSteps.map((s) => ({ x: s.x, y: s.y, angle: s.angle })),
        ...cfg.rightSteps.map((s) => ({ x: s.x, y: s.y, angle: s.angle }))
      ];
      for (const pose of allPoses) {
        const lift = halfSleeveWidth * cfg.scale * Math.abs(Math.sin((pose.angle * Math.PI) / 180));
        if (isLocal) {
          expect(pose.y - lift).toBeGreaterThanOrEqual(1080);
        } else {
          expect(pose.y + lift).toBeLessThanOrEqual(0);
        }
      }
    }
  });

  it('synchronizes the three strike peaks with the 220/540/860ms clap audio timings', () => {
    expect([...CLAP_HIT_TIMINGS_MS]).toEqual([220, 540, 860]);
    const cfg = getClapChoreography(true);
    expect(cfg.leftSteps.length).toBe(cfg.rightSteps.length);

    const strikeCumulativeMs: number[] = [];
    let elapsed = 0;
    for (const step of cfg.rightSteps) {
      elapsed += step.duration;
      if (step.variant === 'clap') {
        strikeCumulativeMs.push(elapsed);
      }
    }
    expect(strikeCumulativeMs).toEqual([...CLAP_HIT_TIMINGS_MS]);

    const leftTotal = cfg.leftSteps.reduce((acc, s) => acc + s.duration, 0);
    const rightTotal = cfg.rightSteps.reduce((acc, s) => acc + s.duration, 0);
    expect(leftTotal).toBe(rightTotal);
  });
});
