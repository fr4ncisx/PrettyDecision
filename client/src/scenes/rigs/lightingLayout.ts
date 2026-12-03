export const AMBIENT_DARK_ALPHA = 0.85;
export const AMBIENT_DARK_RGB = { r: 5, g: 5, b: 11 } as const;
export const LAMP_OFF_COOL_RGB = { r: 16, g: 26, b: 46 } as const;
export const REMOTE_LED_ON_COLOR = 0x72eb8e;
export const REMOTE_LED_OFF_COLOR = 0xe05d53;

export interface LightingLayerTargets {
  ambientDarkBaseAlpha: number;
  ambientLampPatchAlpha: number;
  lampOffLeftCoolAlpha: number;
  lampGlowVisible: boolean;
  lampNightGlowVisible: boolean;
  remoteLedColor: number;
  remoteLedGlowVisible: boolean;
}

const CONE_ANGLE_RAD = (6 * Math.PI) / 180;
const CONE_COS = Math.cos(CONE_ANGLE_RAD);
const CONE_SIN = Math.sin(CONE_ANGLE_RAD);

function smoothFalloff(distanceRatio: number): number {
  if (distanceRatio >= 1) {
    return 0;
  }
  const t = Math.max(0, distanceRatio);
  return 1 - t * t * (3 - 2 * t);
}

export function computeLightingLayers(lampOn: boolean, ambientLightOn: boolean): LightingLayerTargets {
  return {
    ambientDarkBaseAlpha: ambientLightOn ? 0 : 1,
    ambientLampPatchAlpha: !ambientLightOn && !lampOn ? 1 : 0,
    lampOffLeftCoolAlpha: ambientLightOn && !lampOn ? 1 : 0,
    lampGlowVisible: lampOn,
    lampNightGlowVisible: lampOn && !ambientLightOn,
    remoteLedColor: ambientLightOn ? REMOTE_LED_ON_COLOR : REMOTE_LED_OFF_COLOR,
    remoteLedGlowVisible: !ambientLightOn
  };
}

export function computeLampCutoutDarknessAlpha(x: number, y: number): number {
  const domeDx = (x - 224) / 320;
  const domeDy = (y - 492) / 280;
  const domeDist = Math.hypot(domeDx, domeDy);
  const liftDome = smoothFalloff(domeDist) * 0.95;

  const relX = x - 520;
  const relY = y - 520;
  const rotX = relX * CONE_COS + relY * CONE_SIN;
  const rotY = -relX * CONE_SIN + relY * CONE_COS;
  const coneDist = Math.hypot(rotX / 940, rotY / 520);
  const liftCone = smoothFalloff(coneDist) * 0.78;

  const cutout = Math.min(0.96, 1 - (1 - liftDome) * (1 - liftCone));
  return AMBIENT_DARK_ALPHA * (1 - cutout);
}

export function computeLampPatchAlpha(baseDarkAlpha: number): number {
  if (baseDarkAlpha >= AMBIENT_DARK_ALPHA) {
    return 0;
  }
  const denominator = Math.max(0.0001, 1 - baseDarkAlpha);
  return Math.min(1, Math.max(0, (AMBIENT_DARK_ALPHA - baseDarkAlpha) / denominator));
}

export function computeLampOffCoolAlpha(x: number, y: number): number {
  const dx = (x - 320) / 760;
  const dy = (y - 510) / 560;
  return smoothFalloff(Math.hypot(dx, dy)) * 0.24;
}
