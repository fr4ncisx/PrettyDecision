export type ClapLeftVariant = 'clap_base_open' | 'clap_base' | 'clap_base_rebound';
export type ClapRightVariant = 'clap_open' | 'clap' | 'clap_rebound';

export interface ClapArmPose {
  x: number;
  y: number;
  angle: number;
}

export interface ClapTweenStep<V extends ClapLeftVariant | ClapRightVariant = ClapLeftVariant | ClapRightVariant>
  extends ClapArmPose {
  duration: number;
  ease: 'Sine.Out' | 'Quad.In';
  variant: V;
}

export interface ClapChoreographyConfig {
  scale: number;
  leftBase: ClapArmPose;
  leftOpen: ClapArmPose;
  leftRebound: ClapArmPose;
  leftExit: ClapArmPose;
  rightOpen: ClapArmPose;
  rightRebound: ClapArmPose;
  rightStrike: ClapArmPose;
  rightExit: ClapArmPose;
  impactPoint: { x: number; y: number };
  cuePoint: { x: number; y: number };
  leftSteps: ClapTweenStep<ClapLeftVariant>[];
  rightSteps: ClapTweenStep<ClapRightVariant>[];
}

export const CLAP_HIT_TIMINGS_MS = [220, 540, 860] as const;

const CLAP_SCALE = 1.04;
const PALM_OFFSET_UNSCALED = 393;
const RIGHT_WRIST_BEND_OFFSET_X = 24;

export function getClapPalmWorldPoint(
  pose: ClapArmPose,
  scale: number,
  isLocal: boolean,
  isRightHand = false
): { x: number; y: number } {
  const rad = (pose.angle * Math.PI) / 180;
  const dist = PALM_OFFSET_UNSCALED * scale;
  const dirSign = isLocal ? 1 : -1;
  const localDx = isRightHand ? RIGHT_WRIST_BEND_OFFSET_X * scale : 0;
  return {
    x: pose.x + localDx * Math.cos(rad) + dirSign * dist * Math.sin(rad),
    y: pose.y + dirSign * localDx * Math.sin(rad) - dirSign * dist * Math.cos(rad)
  };
}

function toSeatPose(
  x: number,
  localY: number,
  localAngle: number,
  isLocal: boolean
): ClapArmPose {
  return {
    x,
    y: isLocal ? localY : 1080 - localY,
    angle: isLocal ? localAngle : -localAngle
  };
}

function buildClapSequence<V extends ClapLeftVariant | ClapRightVariant>(
  openPose: ClapArmPose,
  approachPose: ClapArmPose,
  strikePose: ClapArmPose,
  reboundPose: ClapArmPose,
  exitPose: ClapArmPose,
  openVariant: V,
  strikeVariant: V,
  reboundVariant: V
): ClapTweenStep<V>[] {
  return [
    { ...openPose, duration: 100, ease: 'Sine.Out', variant: openVariant },
    { ...approachPose, duration: 75, ease: 'Quad.In', variant: openVariant },
    { ...strikePose, duration: 45, ease: 'Quad.In', variant: strikeVariant },
    { ...reboundPose, duration: 65, ease: 'Sine.Out', variant: reboundVariant },
    { ...openPose, duration: 105, ease: 'Sine.Out', variant: openVariant },
    { ...approachPose, duration: 105, ease: 'Quad.In', variant: openVariant },
    { ...strikePose, duration: 45, ease: 'Quad.In', variant: strikeVariant },
    { ...reboundPose, duration: 65, ease: 'Sine.Out', variant: reboundVariant },
    { ...openPose, duration: 105, ease: 'Sine.Out', variant: openVariant },
    { ...approachPose, duration: 105, ease: 'Quad.In', variant: openVariant },
    { ...strikePose, duration: 45, ease: 'Quad.In', variant: strikeVariant },
    { ...reboundPose, duration: 70, ease: 'Sine.Out', variant: reboundVariant },
    { ...exitPose, duration: 130, ease: 'Sine.Out', variant: openVariant }
  ];
}

export function getClapChoreography(isLocal: boolean): ClapChoreographyConfig {
  const leftOpen = toSeatPose(664, 1134, 45, isLocal);
  const leftApproach = toSeatPose(665, 1134, 46.5, isLocal);
  const leftBase = toSeatPose(666, 1134, 48, isLocal);
  const leftRebound = toSeatPose(662, 1135, 44, isLocal);
  const leftExit = toSeatPose(650, 1137, 39, isLocal);

  const rightOpen = toSeatPose(1322, 1148, -20, isLocal);
  const rightApproach = toSeatPose(1302, 1148, -36, isLocal);
  const rightStrike = toSeatPose(1288, 1148, -45, isLocal);
  const rightRebound = toSeatPose(1306, 1149, -32, isLocal);
  const rightExit = toSeatPose(1324, 1150, -22, isLocal);

  return {
    scale: CLAP_SCALE,
    leftBase,
    leftOpen,
    leftRebound,
    leftExit,
    rightOpen,
    rightRebound,
    rightStrike,
    rightExit,
    impactPoint: { x: 960, y: isLocal ? 854 : 226 },
    cuePoint: { x: 960, y: isLocal ? 660 : 420 },
    leftSteps: buildClapSequence(
      leftOpen,
      leftApproach,
      leftBase,
      leftRebound,
      leftExit,
      'clap_base_open',
      'clap_base',
      'clap_base_rebound'
    ),
    rightSteps: buildClapSequence(
      rightOpen,
      rightApproach,
      rightStrike,
      rightRebound,
      rightExit,
      'clap_open',
      'clap',
      'clap_rebound'
    )
  };
}
