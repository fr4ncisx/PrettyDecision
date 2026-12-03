import { describe, expect, it } from 'bun:test';
import {
  advanceHeartCharge,
  completeHeartPressCooldown,
  consumeHeartPressIdleTimeout,
  createHeartPressState,
  getHeartBurstParticles,
  getHeartChargeScale,
  getHeartExplodeScale,
  getHeartFlightEndScale,
  handleHeartPressDown,
  handleHeartPressUp,
  HEART_BURST_PATTERNS,
  HEART_CASCADE_MIN_COMBO_LEVEL,
  HEART_CHARGE_RELEASE_MS,
  HEART_FLIGHT_END_SCALE,
  HEART_FLIGHT_EXPLODE_SCALE,
  HEART_FLIGHT_START_SCALE,
  HEART_MAX_ACTIVE_MINI_HEARTS,
  HEART_MAX_COMBO_LEVEL,
  HEART_MAX_CONCURRENT_HEARTS,
  HEART_MAX_SHAKE_HOLD_MS,
  HEART_POST_MAX_COOLDOWN_MS,
  pickNextHeartBurstPattern
} from '../client/src/scenes/rigs/heartAnimationLayout.js';

describe('heartAnimationLayout', () => {
  it('starts heart flight at original size and grows significantly before exploding', () => {
    expect(HEART_FLIGHT_START_SCALE).toBe(1);
    expect(HEART_FLIGHT_END_SCALE).toBeGreaterThanOrEqual(1.8);
    expect(HEART_FLIGHT_EXPLODE_SCALE).toBeGreaterThan(HEART_FLIGHT_END_SCALE);
  });

  it('spawns mini-hearts bursting into all four quadrants within table bounds', () => {
    const originX = 960;
    const originY = 250;
    const particles = getHeartBurstParticles(originX, originY);

    expect(particles.length).toBeGreaterThanOrEqual(10);
    expect(particles.every((p) => p.startScale > 0.3 && p.startScale <= 0.6)).toBe(true);
    expect(particles.every((p) => p.targetX >= 0 && p.targetX <= 1920)).toBe(true);
    expect(particles.every((p) => p.targetY >= 0 && p.targetY <= 1080)).toBe(true);

    expect(particles.some((p) => p.targetX > originX && p.targetY < originY)).toBe(true);
    expect(particles.some((p) => p.targetX < originX && p.targetY < originY)).toBe(true);
    expect(particles.some((p) => p.targetX > originX && p.targetY > originY)).toBe(true);
    expect(particles.some((p) => p.targetX < originX && p.targetY > originY)).toBe(true);
  });

  it('charges a single heart up to 100% hold shake without auto-launching and scales launch, flight and burst cleanly', () => {
    expect(HEART_MAX_CONCURRENT_HEARTS).toBeGreaterThanOrEqual(32);
    expect(HEART_MAX_COMBO_LEVEL).toBeGreaterThanOrEqual(8);
    expect(HEART_CHARGE_RELEASE_MS).toBeGreaterThanOrEqual(350);
    expect(HEART_CHARGE_RELEASE_MS).toBeLessThanOrEqual(700);
    expect(HEART_POST_MAX_COOLDOWN_MS).toBeGreaterThanOrEqual(350);

    const first = advanceHeartCharge(0);
    expect(first).toEqual({ level: 1, shouldAutoLaunch: false, isMaxed: false });
    expect(getHeartChargeScale(1)).toBe(HEART_FLIGHT_START_SCALE);

    let level = first.level;
    let prevChargeScale = getHeartChargeScale(level);
    let prevEndScale = getHeartFlightEndScale(level);
    for (let i = 2; i < HEART_MAX_COMBO_LEVEL; i += 1) {
      const step = advanceHeartCharge(level);
      expect(step.level).toBe(i);
      expect(step.shouldAutoLaunch).toBe(false);
      expect(step.isMaxed).toBe(false);
      const nextChargeScale = getHeartChargeScale(step.level);
      const nextEndScale = getHeartFlightEndScale(step.level);
      expect(nextChargeScale).toBeGreaterThan(prevChargeScale);
      expect(nextEndScale).toBeGreaterThanOrEqual(prevEndScale + 0.2);
      expect(nextEndScale).toBeGreaterThan(nextChargeScale);
      level = step.level;
      prevChargeScale = nextChargeScale;
      prevEndScale = nextEndScale;
    }

    const maxed = advanceHeartCharge(level);
    expect(maxed).toEqual({ level: HEART_MAX_COMBO_LEVEL, shouldAutoLaunch: false, isMaxed: true });
    expect(getHeartFlightEndScale(HEART_MAX_COMBO_LEVEL)).toBeGreaterThanOrEqual(4);
    expect(getHeartExplodeScale(HEART_MAX_COMBO_LEVEL)).toBeGreaterThan(
      getHeartFlightEndScale(HEART_MAX_COMBO_LEVEL)
    );

    const baseBurst = getHeartBurstParticles(960, 540, 1);
    const maxBurst = getHeartBurstParticles(960, 540, HEART_MAX_COMBO_LEVEL);
    expect(maxBurst.length).toBeGreaterThan(baseBurst.length);
    const avgRadius = (items: typeof baseBurst) =>
      items.reduce((sum, p) => sum + Math.hypot(p.targetX - 960, p.targetY - 540), 0) / items.length;
    expect(avgRadius(maxBurst)).toBeGreaterThan(avgRadius(baseBurst));
    expect(maxBurst[0]!.startScale).toBeGreaterThan(baseBurst[0]!.startScale);
  });

  it('holds 100% heart shaking until click release, ignores extra spam taps, and enforces post-launch cooldown', () => {
    let state = createHeartPressState();
    let now = 1000;

    for (let i = 1; i < HEART_MAX_COMBO_LEVEL; i += 1) {
      const down = handleHeartPressDown(state, now);
      expect(down.action).toBe('charge');
      if (down.action === 'charge') {
        expect(down.level).toBe(i);
      }
      state = down.state;
      const up = handleHeartPressUp(state, now + 30);
      expect(up.action).toBe('none');
      state = up.state;
      now += 60;
    }

    const maxDown = handleHeartPressDown(state, now);
    expect(maxDown.action).toBe('charge');
    if (maxDown.action === 'charge') {
      expect(maxDown.level).toBe(HEART_MAX_COMBO_LEVEL);
    }
    state = maxDown.state;

    const strayWhileMax = handleHeartPressDown(state, now + 80);
    expect(strayWhileMax.action).toBe('ignore');
    state = strayWhileMax.state;

    const heldRelease = handleHeartPressUp(state, now + HEART_MAX_SHAKE_HOLD_MS);
    expect(heldRelease.action).toBe('release_max');
    state = heldRelease.state;

    const looseClickDuringCooldown = handleHeartPressDown(state, now + HEART_MAX_SHAKE_HOLD_MS + 100);
    expect(looseClickDuringCooldown.action).toBe('ignore');

    const afterCooldown = handleHeartPressDown(
      state,
      now + HEART_MAX_SHAKE_HOLD_MS + HEART_POST_MAX_COOLDOWN_MS + 5
    );
    expect(afterCooldown.action).toBe('charge');
    if (afterCooldown.action === 'charge') {
      expect(afterCooldown.level).toBe(1);
    }

    let quickState = createHeartPressState();
    for (let i = 1; i <= HEART_MAX_COMBO_LEVEL; i += 1) {
      quickState = handleHeartPressDown(quickState, 5000 + i * 25).state;
      if (i < HEART_MAX_COMBO_LEVEL) {
        quickState = handleHeartPressUp(quickState, 5000 + i * 25 + 10).state;
      }
    }
    const quickUp = handleHeartPressUp(quickState, 5290);
    expect(quickUp.action).toBe('schedule_release_max');
    if (quickUp.action === 'schedule_release_max') {
      expect(quickUp.delayMs).toBeGreaterThan(0);
      expect(quickUp.delayMs).toBeLessThanOrEqual(HEART_MAX_SHAKE_HOLD_MS);
      expect(handleHeartPressDown(quickUp.state, 5350).action).toBe('ignore');

      const flushed = completeHeartPressCooldown(quickUp.state, 5290 + quickUp.delayMs);
      expect(handleHeartPressDown(flushed, 5290 + quickUp.delayMs + 100).action).toBe('ignore');
      expect(
        handleHeartPressDown(flushed, 5290 + quickUp.delayMs + HEART_POST_MAX_COOLDOWN_MS + 5).action
      ).toBe('charge');
    }

    const lowState = handleHeartPressUp(handleHeartPressDown(createHeartPressState(), 8000).state, 8040).state;
    const resetLow = consumeHeartPressIdleTimeout(lowState);
    const afterIdle = handleHeartPressDown(resetLow, 8600);
    expect(afterIdle.action).toBe('charge');
    if (afterIdle.action === 'charge') {
      expect(afterIdle.level).toBe(1);
    }
  });

  it('always selects a burst pattern different from the previous one', () => {
    expect(HEART_BURST_PATTERNS.length).toBe(5);
    expect(HEART_BURST_PATTERNS).toEqual([
      'confetti_cloud',
      'bouquet_clusters',
      'firework_bloom',
      'nebula_drift',
      'petal_scatter'
    ]);
    const probes = [0, 0.2, 0.5, 0.85, 0.9999];
    for (const prev of HEART_BURST_PATTERNS) {
      for (const roll of probes) {
        const next = pickNextHeartBurstPattern(prev, () => roll);
        expect(next).not.toBe(prev);
        expect(HEART_BURST_PATTERNS).toContain(next);
      }
    }
    expect(HEART_BURST_PATTERNS).toContain(pickNextHeartBurstPattern(null, () => 0));
  });

  it('produces distinct non-linear organic four-quadrant layouts across all heart burst patterns', () => {
    const originX = 960;
    const originY = 540;
    const signatures = new Set<string>();

    for (const pattern of HEART_BURST_PATTERNS) {
      for (const phase of [0.2, 1.4, 2.9]) {
        const particles = getHeartBurstParticles(originX, originY, 3, pattern, phase);
        expect(particles.length).toBeGreaterThanOrEqual(16);
        expect(particles.every((p) => p.startScale > 0.3 && p.startScale <= 0.72)).toBe(true);
        expect(particles.every((p) => p.targetX >= 0 && p.targetX <= 1920)).toBe(true);
        expect(particles.every((p) => p.targetY >= 0 && p.targetY <= 1080)).toBe(true);

        expect(particles.some((p) => p.targetX > originX && p.targetY < originY)).toBe(true);
        expect(particles.some((p) => p.targetX < originX && p.targetY < originY)).toBe(true);
        expect(particles.some((p) => p.targetX > originX && p.targetY > originY)).toBe(true);
        expect(particles.some((p) => p.targetX < originX && p.targetY > originY)).toBe(true);

        const uniqueRadii = new Set(
          particles.map((p) => Math.round(Math.hypot(p.targetX - originX, p.targetY - originY) / 24))
        );
        expect(uniqueRadii.size).toBeGreaterThanOrEqual(4);
      }

      const defaultLayout = getHeartBurstParticles(originX, originY, 3, pattern, 0.5)
        .map((p) => `${p.targetX},${p.targetY}`)
        .join('|');
      signatures.add(defaultLayout);
    }

    expect(signatures.size).toBe(HEART_BURST_PATTERNS.length);
  });

  it('triggers secondary organic micro-heart bursts only at high overcharge (levels 6 to 10) and scales up cleanly', () => {
    expect(HEART_CASCADE_MIN_COMBO_LEVEL).toBe(6);
    expect(HEART_MAX_ACTIVE_MINI_HEARTS).toBeGreaterThanOrEqual(720);

    for (let level = 1; level < HEART_CASCADE_MIN_COMBO_LEVEL; level += 1) {
      const simpleParticles = getHeartBurstParticles(960, 540, level, 'confetti_cloud', 0.4);
      expect(simpleParticles.every((p) => p.subBurst.length === 0)).toBe(true);
    }

    const level6 = getHeartBurstParticles(960, 540, 6, 'bouquet_clusters', 0.7);
    const level8 = getHeartBurstParticles(960, 540, 8, 'bouquet_clusters', 0.7);
    const level10 = getHeartBurstParticles(960, 540, HEART_MAX_COMBO_LEVEL, 'bouquet_clusters', 0.7);

    const burstingCount = (items: typeof level6) => items.filter((p) => p.subBurst.length > 0).length;
    const totalMicroCount = (items: typeof level6) =>
      items.reduce((sum, p) => sum + p.subBurst.length, 0);
    const avgMicroRadius = (items: typeof level6) => {
      const distances: number[] = [];
      for (const p of items) {
        for (const sub of p.subBurst) {
          distances.push(Math.hypot(sub.targetX - p.targetX, sub.targetY - p.targetY));
        }
      }
      return distances.reduce((sum, d) => sum + d, 0) / Math.max(1, distances.length);
    };

    const ratio6 = burstingCount(level6) / level6.length;
    const ratio8 = burstingCount(level8) / level8.length;
    const ratio10 = burstingCount(level10) / level10.length;

    expect(ratio6).toBeGreaterThanOrEqual(0.45);
    expect(ratio6).toBeLessThanOrEqual(0.6);
    expect(ratio8).toBeGreaterThan(ratio6);
    expect(ratio10).toBe(1);

    expect(totalMicroCount(level8)).toBeGreaterThan(totalMicroCount(level6));
    expect(totalMicroCount(level10)).toBeGreaterThan(totalMicroCount(level8));
    expect(avgMicroRadius(level10)).toBeGreaterThan(avgMicroRadius(level6));

    for (const parent of level10) {
      expect(parent.subBurst.length).toBeGreaterThanOrEqual(7);
      const uniqueAngles = new Set(parent.subBurst.map((sub) => Math.round(Math.atan2(sub.targetY - parent.targetY, sub.targetX - parent.targetX) * 10)));
      expect(uniqueAngles.size).toBeGreaterThanOrEqual(4);
      for (const sub of parent.subBurst) {
        expect(sub.startScale).toBeLessThan(parent.startScale);
        expect(sub.startScale).toBeLessThan(parent.endScale);
        expect(sub.targetX).toBeGreaterThanOrEqual(16);
        expect(sub.targetX).toBeLessThanOrEqual(1904);
        expect(sub.targetY).toBeGreaterThanOrEqual(16);
        expect(sub.targetY).toBeLessThanOrEqual(1064);
      }
    }
  });
});
