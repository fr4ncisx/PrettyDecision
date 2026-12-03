import type { DrinkChoice, PlayerProfile } from '../../../shared/protocol.js';

export const DRINK_MENU_CARD_POSE = {
  x: 1688,
  y: 638,
  width: 128,
  height: 84,
  angle: -4,
  depth: 15,
  shadowX: 1690,
  shadowY: 668,
  shadowWidth: 124,
  shadowHeight: 42,
  shadowDepth: 14
} as const;

export const DRINK_SWITCH_ANIMATION = {
  offscreenX: 2040,
  liftY: -22,
  exitAngle: 10,
  enterStartAngle: -8,
  landBounceY: 5,
  exitDurationMs: 280,
  emptyPauseMs: 90,
  coffeeEnterDurationMs: 360,
  mateEnterDurationMs: 340,
  termoStaggerMs: 65,
  termoEnterDurationMs: 320,
  yerbaStaggerMs: 120,
  yerbaEnterDurationMs: 290,
  settleDurationMs: 70
} as const;

export function getDrinkSwitchTiming(targetDrink: DrinkChoice) {
  const enterStartMs = DRINK_SWITCH_ANIMATION.exitDurationMs + DRINK_SWITCH_ANIMATION.emptyPauseMs;
  if (targetDrink === 'coffee') {
    const landingMs = enterStartMs + DRINK_SWITCH_ANIMATION.coffeeEnterDurationMs;
    return {
      enterStartMs,
      mateEnterDelayMs: enterStartMs,
      termoEnterDelayMs: enterStartMs,
      yerbaEnterDelayMs: enterStartMs,
      landingAudioMs: landingMs - 20,
      totalMs: landingMs + DRINK_SWITCH_ANIMATION.settleDurationMs
    };
  }
  const mateEnterDelayMs = enterStartMs;
  const termoEnterDelayMs = enterStartMs + DRINK_SWITCH_ANIMATION.termoStaggerMs;
  const yerbaEnterDelayMs = enterStartMs + DRINK_SWITCH_ANIMATION.yerbaStaggerMs;
  const mateLandingMs = mateEnterDelayMs + DRINK_SWITCH_ANIMATION.mateEnterDurationMs;
  const yerbaLandingMs = yerbaEnterDelayMs + DRINK_SWITCH_ANIMATION.yerbaEnterDurationMs;
  return {
    enterStartMs,
    mateEnterDelayMs,
    termoEnterDelayMs,
    yerbaEnterDelayMs,
    landingAudioMs: mateLandingMs - 20,
    totalMs: yerbaLandingMs + DRINK_SWITCH_ANIMATION.settleDurationMs
  };
}

export function getDrinkMenuCardTexture(
  drinkStyle: DrinkChoice
): 'prop_drink_card_mate' | 'prop_drink_card_coffee' {
  return drinkStyle === 'mate' ? 'prop_drink_card_mate' : 'prop_drink_card_coffee';
}

export function getMateTexture(player: Pick<PlayerProfile, 'mateStage' | 'mateWaterLevel'>): string {
  if (player.mateStage === 'empty') {
    return 'prop_mate_0';
  }
  if (player.mateStage === 'washed') {
    return 'prop_mate_washed';
  }
  if (player.mateStage === 'dry_yerba') {
    return 'prop_mate_1';
  }
  if (player.mateWaterLevel === 0) {
    return 'prop_mate_damp';
  }
  if (player.mateWaterLevel < 3) {
    return 'prop_mate_2';
  }
  return 'prop_mate_3';
}

export interface HotWaterPourPoint {
  x: number;
  y: number;
  width: number;
}

export interface HotWaterPourFrame {
  points: HotWaterPourPoint[];
  beads: Array<{ x: number; y: number; radius: number; alpha: number }>;
  impactX: number;
  impactY: number;
  rippleRadius: number;
  rippleAlpha: number;
  steamAlpha: number;
}

export function getHotWaterPourFrame(mateBaseY: number, time: number): HotWaterPourFrame {
  const startX = 1660;
  const startY = mateBaseY - 176;
  const endX = 1652;
  const endY = mateBaseY - 30;
  const ctrlX = 1647 + Math.sin(time * 0.011) * 1.4;
  const ctrlY = mateBaseY - 118;

  const steps = 10;
  const points: HotWaterPourPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const flutter = Math.sin(time * 0.018 - t * 6.5) * (0.65 * t);
    const x = mt * mt * startX + 2 * mt * t * ctrlX + t * t * endX + flutter;
    const y = mt * mt * startY + 2 * mt * t * ctrlY + t * t * endY;
    const width = 5.4 - t * 2.1;
    points.push({ x, y, width });
  }

  const beads = [0, 1, 2, 3].map((idx) => {
    const t = (time * 0.0018 + idx * 0.25) % 1;
    const mt = 1 - t;
    return {
      x: mt * mt * startX + 2 * mt * t * ctrlX + t * t * endX,
      y: mt * mt * startY + 2 * mt * t * ctrlY + t * t * endY,
      radius: 1.5 + (1 - t) * 0.8,
      alpha: Math.sin(t * Math.PI) * 0.85
    };
  });

  const ripplePhase = (time * 0.0024) % 1;
  return {
    points,
    beads,
    impactX: endX,
    impactY: endY,
    rippleRadius: 5 + ripplePhase * 12,
    rippleAlpha: (1 - ripplePhase) * 0.55,
    steamAlpha: 0.2 + Math.sin(time * 0.006) * 0.06
  };
}

export function getSteamAppearance(time: number, index: number) {
  const progress = (time / 6000 + index / 3) % 1;
  return {
    progress,
    x: Math.sin(time * 0.001 + index * 1.9) * (3 + progress * 9),
    alpha: Math.sin(progress * Math.PI) * 0.32,
    scaleX: 0.55 + progress * 0.7,
    scaleY: 0.5 + progress * 0.5,
    angle: Math.sin(time * 0.0007 + index * 1.9) * 7
  };
}
