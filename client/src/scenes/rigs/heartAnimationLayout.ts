export const HEART_BURST_PATTERNS = [
  'confetti_cloud',
  'bouquet_clusters',
  'firework_bloom',
  'nebula_drift',
  'petal_scatter'
] as const;

export type HeartBurstPattern = (typeof HEART_BURST_PATTERNS)[number];

export interface HeartSubBurstParticle {
  targetX: number;
  targetY: number;
  startScale: number;
  endScale: number;
  angleDeg: number;
  durationMs: number;
}

export interface HeartBurstParticle {
  targetX: number;
  targetY: number;
  startScale: number;
  endScale: number;
  angleDeg: number;
  durationMs: number;
  subBurst: HeartSubBurstParticle[];
}

export interface HeartChargeStepResult {
  level: number;
  isMaxed: boolean;
  shouldAutoLaunch: boolean;
}

export interface HeartPressState {
  level: number;
  isPressed: boolean;
  maxReachedAt: number | null;
  cooldownUntil: number;
  pendingMaxRelease: boolean;
}

export type HeartPressDownResult =
  | { action: 'charge'; level: number; state: HeartPressState }
  | { action: 'ignore'; state: HeartPressState };

export type HeartPressUpResult =
  | { action: 'none'; state: HeartPressState }
  | { action: 'release_max'; state: HeartPressState }
  | { action: 'schedule_release_max'; delayMs: number; state: HeartPressState };

export const HEART_FLIGHT_START_SCALE = 1;
export const HEART_FLIGHT_END_SCALE = 1.95;
export const HEART_FLIGHT_EXPLODE_SCALE = 2.25;
export const HEART_CHARGE_RELEASE_MS = 460;
export const HEART_MAX_SHAKE_HOLD_MS = 460;
export const HEART_POST_MAX_COOLDOWN_MS = 450;
export const HEART_MAX_COMBO_LEVEL = 10;
export const HEART_CASCADE_MIN_COMBO_LEVEL = 6;
export const HEART_MAX_CONCURRENT_HEARTS = 48;
export const HEART_MAX_ACTIVE_MINI_HEARTS = 720;

const HEART_BASE_BURST_COUNT = 16;
const HEART_MIN_HELD_RELEASE_MS = 320;

function clampComboLevel(comboLevel: number): number {
  if (!Number.isFinite(comboLevel)) {
    return 1;
  }
  return Math.max(1, Math.min(HEART_MAX_COMBO_LEVEL, Math.floor(comboLevel)));
}

export function advanceHeartCharge(currentLevel: number): HeartChargeStepResult {
  const safe = Number.isFinite(currentLevel) && currentLevel > 0 ? Math.floor(currentLevel) : 0;
  const level = Math.min(HEART_MAX_COMBO_LEVEL, safe + 1);
  return {
    level,
    isMaxed: level >= HEART_MAX_COMBO_LEVEL,
    shouldAutoLaunch: false
  };
}

export function createHeartPressState(): HeartPressState {
  return {
    level: 0,
    isPressed: false,
    maxReachedAt: null,
    cooldownUntil: 0,
    pendingMaxRelease: false
  };
}

export function handleHeartPressDown(state: HeartPressState, now: number): HeartPressDownResult {
  if (
    now < state.cooldownUntil ||
    state.level >= HEART_MAX_COMBO_LEVEL ||
    state.pendingMaxRelease
  ) {
    return {
      action: 'ignore',
      state: state.level >= HEART_MAX_COMBO_LEVEL ? { ...state, isPressed: true } : state
    };
  }

  const nextLevel = state.level + 1;
  const isMaxed = nextLevel >= HEART_MAX_COMBO_LEVEL;
  return {
    action: 'charge',
    level: nextLevel,
    state: {
      level: nextLevel,
      isPressed: true,
      maxReachedAt: isMaxed ? now : null,
      cooldownUntil: state.cooldownUntil,
      pendingMaxRelease: false
    }
  };
}

export function completeHeartPressCooldown(state: HeartPressState, now: number): HeartPressState {
  return {
    level: 0,
    isPressed: false,
    maxReachedAt: null,
    cooldownUntil: now + HEART_POST_MAX_COOLDOWN_MS,
    pendingMaxRelease: false
  };
}

export function consumeHeartPressIdleTimeout(state: HeartPressState): HeartPressState {
  if (state.level <= 0 || state.level >= HEART_MAX_COMBO_LEVEL || state.pendingMaxRelease) {
    return state;
  }
  return {
    level: 0,
    isPressed: false,
    maxReachedAt: null,
    cooldownUntil: state.cooldownUntil,
    pendingMaxRelease: false
  };
}

export function handleHeartPressUp(state: HeartPressState, now: number): HeartPressUpResult {
  if (!state.isPressed) {
    return { action: 'none', state };
  }
  if (state.level < HEART_MAX_COMBO_LEVEL || state.pendingMaxRelease) {
    return {
      action: 'none',
      state: { ...state, isPressed: false }
    };
  }

  const heldMs = state.maxReachedAt === null ? 0 : Math.max(0, now - state.maxReachedAt);
  if (heldMs >= HEART_MIN_HELD_RELEASE_MS) {
    return {
      action: 'release_max',
      state: completeHeartPressCooldown(state, now)
    };
  }

  const delayMs = Math.max(120, HEART_MAX_SHAKE_HOLD_MS - heldMs);
  return {
    action: 'schedule_release_max',
    delayMs,
    state: {
      ...state,
      isPressed: false,
      pendingMaxRelease: true
    }
  };
}

export function getHeartChargeScale(chargeLevel: number): number {
  const level = clampComboLevel(chargeLevel);
  return Number((HEART_FLIGHT_START_SCALE + (level - 1) * 0.12).toFixed(2));
}

export function getHeartFlightEndScale(comboLevel: number): number {
  const level = clampComboLevel(comboLevel);
  return Number((HEART_FLIGHT_END_SCALE + (level - 1) * 0.26).toFixed(2));
}

export function getHeartExplodeScale(comboLevel: number): number {
  return Number((getHeartFlightEndScale(comboLevel) + 0.3).toFixed(2));
}

export function pickNextHeartBurstPattern(
  previous: HeartBurstPattern | null,
  random: () => number = Math.random
): HeartBurstPattern {
  const candidates =
    previous === null
      ? HEART_BURST_PATTERNS
      : HEART_BURST_PATTERNS.filter((pattern) => pattern !== previous);
  const clampedRoll = Math.max(0, Math.min(0.999999, Number.isFinite(random()) ? random() : 0));
  const index = Math.floor(clampedRoll * candidates.length);
  return candidates[index] ?? HEART_BURST_PATTERNS[0];
}

function getPatternCount(pattern: HeartBurstPattern, level: number): number {
  switch (pattern) {
    case 'bouquet_clusters':
      return 16 + (level - 1) * 2;
    case 'firework_bloom':
      return 18 + (level - 1) * 2;
    case 'confetti_cloud':
    case 'nebula_drift':
    case 'petal_scatter':
    default:
      return HEART_BASE_BURST_COUNT + (level - 1) * 2;
  }
}

function getQuadrantAngle(quadrant: number, jitterUnit: number): number {
  const baseAngle = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][quadrant] ?? 0;
  return baseAngle + 0.16 + jitterUnit * (Math.PI / 2 - 0.32);
}

function getBurstOffset(
  pattern: HeartBurstPattern,
  index: number,
  count: number,
  baseRadius: number,
  variantPhase: number
): { dx: number; dy: number; scaleDelta: number; endScaleBoost: number; angleDeg: number; durationDelta: number } {
  const quadrant = index % 4;
  const seed = (index + 1) * 17.23 + variantPhase * 3.71;
  const hA = hashUnit(seed * 1.13);
  const hB = hashUnit(seed * 2.47);
  const hC = hashUnit(seed * 3.89);

  switch (pattern) {
    case 'confetti_cloud': {
      const angle = getQuadrantAngle(quadrant, hA);
      const radialFrac = Math.sqrt((index + 0.6) / count);
      const distance = baseRadius * (0.44 + radialFrac * 0.94 + (hB - 0.5) * 0.44);
      return {
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance,
        scaleDelta: Number((hC * 0.17).toFixed(2)),
        endScaleBoost: Number((hB * 0.12).toFixed(2)),
        angleDeg: Math.round((hC - 0.5) * 100),
        durationDelta: Math.round((hB - 0.3) * 260)
      };
    }
    case 'bouquet_clusters': {
      const cluster = index % 4;
      const clusterSeed = (cluster + 1) * 41.9 + variantPhase * 2.83;
      const cA = getQuadrantAngle(cluster, hashUnit(clusterSeed * 1.29));
      const cR = baseRadius * (0.76 + hashUnit(clusterSeed * 2.17) * 0.58);
      const localAngle = hA * Math.PI * 2;
      const localDist = baseRadius * (0.14 + hB * 0.38);
      return {
        dx: Math.cos(cA) * cR + Math.cos(localAngle) * localDist,
        dy: Math.sin(cA) * cR + Math.sin(localAngle) * localDist,
        scaleDelta: Number((hC * 0.16).toFixed(2)),
        endScaleBoost: Number(((1 - hB) * 0.11).toFixed(2)),
        angleDeg: Math.round((hA - 0.5) * 86),
        durationDelta: Math.round(hB * 220 - 40)
      };
    }
    case 'firework_bloom': {
      const angle = getQuadrantAngle(quadrant, hA);
      const isOuter = hC > 0.38;
      const distance = baseRadius * (isOuter ? 0.92 + hB * 0.78 : 0.36 + hB * 0.42);
      return {
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance + (isOuter ? (hA - 0.3) * 20 : 0),
        scaleDelta: Number((hB * 0.15).toFixed(2)),
        endScaleBoost: Number((hC * 0.12).toFixed(2)),
        angleDeg: Math.round((hA - 0.5) * 94),
        durationDelta: isOuter ? Math.round(80 + hB * 180) : Math.round(-70 + hB * 100)
      };
    }
    case 'nebula_drift': {
      const angle = getQuadrantAngle(quadrant, 0.12 + hA * 0.76);
      const stretchX = 1.06 + (hC - 0.5) * 0.34;
      const stretchY = 0.96 + (hB - 0.5) * 0.32;
      const distance = baseRadius * (0.34 + hB * 1.38);
      return {
        dx: Math.cos(angle) * distance * stretchX,
        dy: Math.sin(angle) * distance * stretchY,
        scaleDelta: Number((hC * 0.18).toFixed(2)),
        endScaleBoost: Number((hA * 0.11).toFixed(2)),
        angleDeg: Math.round((hB - 0.5) * 82),
        durationDelta: Math.round(40 + hC * 230)
      };
    }
    case 'petal_scatter':
    default: {
      const angle = getQuadrantAngle(quadrant, hA);
      const distance = baseRadius * (0.42 + hB * 1.32);
      return {
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance,
        scaleDelta: Number((hC * 0.16).toFixed(2)),
        endScaleBoost: Number((hA * 0.12).toFixed(2)),
        angleDeg: Math.round((hB - 0.5) * 96),
        durationDelta: Math.round((hC - 0.25) * 280)
      };
    }
  }
}

function hashUnit(seed: number): number {
  return (Math.sin(seed) + 1) * 0.5;
}

function shouldParticleSubBurst(index: number, count: number, level: number): boolean {
  if (level < HEART_CASCADE_MIN_COMBO_LEVEL || count <= 0) {
    return false;
  }
  const cascadeT = (level - HEART_CASCADE_MIN_COMBO_LEVEL) / (HEART_MAX_COMBO_LEVEL - HEART_CASCADE_MIN_COMBO_LEVEL);
  const ratio = Math.min(1, 0.5 + cascadeT * 0.5);
  const burstCount = Math.max(1, Math.round(count * ratio));
  if (burstCount >= count) {
    return true;
  }
  return Math.floor(((index + 1) * burstCount) / count) > Math.floor((index * burstCount) / count);
}

function buildSubBurstParticles(
  originX: number,
  originY: number,
  level: number,
  parentIndex: number,
  variantPhase: number
): HeartSubBurstParticle[] {
  const cascadeT = (level - HEART_CASCADE_MIN_COMBO_LEVEL) / (HEART_MAX_COMBO_LEVEL - HEART_CASCADE_MIN_COMBO_LEVEL);
  const microCount = Math.round(4 + cascadeT * 4);
  const baseRadius = 56 + cascadeT * 56;
  const sectorSpan = (Math.PI * 2) / microCount;
  const phaseOffset = hashUnit((parentIndex + 1) * 31.7 + variantPhase * 2.3) * Math.PI * 2;
  const subParticles: HeartSubBurstParticle[] = [];

  for (let m = 0; m < microCount; m += 1) {
    const seedBase = (parentIndex + 1) * 19.31 + (m + 1) * 7.13 + variantPhase * 4.17;
    const hAngle = hashUnit(seedBase * 1.37);
    const hDist = hashUnit(seedBase * 2.91);
    const hScale = hashUnit(seedBase * 4.53);
    const angle = phaseOffset + m * sectorSpan + (hAngle - 0.5) * sectorSpan * 0.78;
    const distance = baseRadius * (0.54 + hDist * 0.74);
    const targetX = Math.max(16, Math.min(1904, Math.round(originX + Math.cos(angle) * distance)));
    const targetY = Math.max(16, Math.min(1064, Math.round(originY + Math.sin(angle) * distance)));
    const startScale = Number((0.22 + cascadeT * 0.14 + hScale * 0.04).toFixed(2));
    const endScale = Number((0.12 + cascadeT * 0.09 + hDist * 0.03).toFixed(2));

    subParticles.push({
      targetX,
      targetY,
      startScale,
      endScale,
      angleDeg: Math.round((hAngle - 0.5) * 104),
      durationMs: Math.round(380 + cascadeT * 120 + hDist * 180)
    });
  }

  return subParticles;
}

export function getHeartBurstParticles(
  originX: number,
  originY: number,
  comboLevel = 1,
  pattern: HeartBurstPattern = 'confetti_cloud',
  variantPhase = 0
): HeartBurstParticle[] {
  const level = clampComboLevel(comboLevel);
  const count = getPatternCount(pattern, level);
  const baseRadius = 112 + (level - 1) * 16;
  const scaleBoost = (level - 1) * 0.03;
  const particles: HeartBurstParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    const offset = getBurstOffset(pattern, i, count, baseRadius, variantPhase);
    const rawX = originX + offset.dx;
    const rawY = originY + offset.dy;
    const targetX = Math.max(24, Math.min(1896, Math.round(rawX)));
    const targetY = Math.max(24, Math.min(1056, Math.round(rawY)));

    particles.push({
      targetX,
      targetY,
      startScale: Number((0.4 + scaleBoost + offset.scaleDelta).toFixed(2)),
      endScale: Number((0.24 + (level - 1) * 0.03 + offset.endScaleBoost).toFixed(2)),
      angleDeg: offset.angleDeg,
      durationMs: Math.max(480, 700 + offset.durationDelta + (level - 1) * 40),
      subBurst: shouldParticleSubBurst(i, count, level)
        ? buildSubBurstParticles(targetX, targetY, level, i, variantPhase)
        : []
    });
  }

  return particles;
}
