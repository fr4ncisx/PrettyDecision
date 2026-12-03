import type { AcMode } from '../../../../shared/protocol.js';

export const AC_REMOTE_POSE = {
  tableX: 398,
  tableY: 696,
  tableAngle: 8,
  tableScale: 0.38,
  tableDepth: 15,
  silhouetteDepth: 14.5,
  shadowX: 400,
  shadowY: 704,
  shadowWidth: 86,
  shadowHeight: 176,
  shadowDepth: 14,
  closeupX: 960,
  closeupY: 540,
  closeupScale: 1,
  closeupDepth: 36,
  closeupGlowDepth: 39.2,
  oppExitX: 416,
  oppExitY: -140,
  spriteWidth: 210,
  spriteHeight: 460
} as const;

export const AC_CLOSEUP_BUTTONS = {
  power: { x: -45, y: -30, width: 38, height: 38 },
  tempUp: { x: -45, y: 12, width: 38, height: 34 },
  tempDown: { x: -45, y: 52, width: 38, height: 34 },
  mode: { x: 45, y: -30, width: 42, height: 32 }
} as const;

export function getAcDisplaySpec(acOn: boolean, acTemp: number, acMode: AcMode) {
  if (!acOn) {
    return {
      screenFill: 0x9ca798,
      glowColor: 0x9ca798,
      glowAlpha: 0,
      tempText: '',
      modeIcon: '',
      modeLabel: '',
      inkColor: '#485046',
      inkHex: 0x485046
    };
  }
  if (acMode === 'heat') {
    return {
      screenFill: 0xf4d8b8,
      glowColor: 0xffb36b,
      glowAlpha: 0.36,
      tempText: `${acTemp}°C`,
      modeIcon: '☀',
      modeLabel: 'CALOR',
      inkColor: '#4a2511',
      inkHex: 0x4a2511
    };
  }
  return {
    screenFill: 0xc2e4ef,
    glowColor: 0x8ad8f8,
    glowAlpha: 0.34,
    tempText: `${acTemp}°C`,
    modeIcon: '❄',
    modeLabel: 'FRÍO',
    inkColor: '#163547',
    inkHex: 0x163547
  };
}

export function getAcBreezeAppearance(acMode: AcMode) {
  if (acMode === 'heat') {
    return {
      tint: 0xffc68c,
      maxAlpha: 0.34,
      cycleMs: 3100
    };
  }
  return {
    tint: 0xb0ecff,
    maxAlpha: 0.36,
    cycleMs: 2800
  };
}

export function computeAcBreezePose(time: number, index: number, acMode: AcMode) {
  const appearance = getAcBreezeAppearance(acMode);
  const progress = (time / appearance.cycleMs + index / 6) % 1;
  const lane = index % 6;
  const startX = -30 + (lane % 3) * 115;
  const startY = 38 + Math.floor(lane / 3) * 105 + lane * 14;
  const driftX = 520 + (lane % 2) * 90;
  const driftY = 230 + (lane % 3) * 28;
  const wave = Math.sin(progress * Math.PI * 3 + index * 1.3) * 14;
  return {
    progress,
    x: startX + progress * driftX,
    y: startY + progress * driftY + wave,
    alpha: Math.sin(progress * Math.PI) * appearance.maxAlpha,
    scaleX: 0.72 + progress * 0.68,
    scaleY: 0.8 + Math.sin(progress * Math.PI) * 0.28,
    angle: 22 + Math.cos(progress * Math.PI * 2 + index) * 4
  };
}
