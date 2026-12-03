import type Phaser from 'phaser';
import type { GestureType } from '../../../../shared/protocol.js';
import type { RetroAudio } from '../../audio/retroAudio.js';
import type { ArmPaddleRig } from './ArmPaddleRig.js';
import { CLAP_HIT_TIMINGS_MS, getClapChoreography } from './clapAnimationLayout.js';
import {
  advanceHeartCharge,
  getHeartBurstParticles,
  getHeartChargeScale,
  getHeartExplodeScale,
  getHeartFlightEndScale,
  HEART_CHARGE_RELEASE_MS,
  HEART_MAX_ACTIVE_MINI_HEARTS,
  HEART_MAX_COMBO_LEVEL,
  HEART_MAX_CONCURRENT_HEARTS,
  HEART_POST_MAX_COOLDOWN_MS,
  type HeartBurstPattern,
  type HeartSubBurstParticle,
  pickNextHeartBurstPattern
} from './heartAnimationLayout.js';

interface ActiveHeartCharge {
  level: number;
  sprite: Phaser.GameObjects.Image;
  releaseTimer: Phaser.Time.TimerEvent | null;
}
import type { TableCueHelper } from './TableCueHelper.js';

interface GestureExecutionContext {
  isLocal: boolean;
  slot: 'local' | 'opp';
  seq: number;
  leftArm: Phaser.GameObjects.Image;
  rightArm: Phaser.GameObjects.Image;
  dir: number;
  cueY: number;
  rippleY: number;
  leftPose: ReturnType<ArmPaddleRig['getArmRestPose']>;
  rightPose: ReturnType<ArmPaddleRig['getArmRestPose']>;
  track: <T extends Phaser.Tweens.Tween | Phaser.Tweens.TweenChain>(tw: T) => T;
  finishArm: (isLeft: boolean) => void;
}

export class GestureChoreographer {
  private activeHearts: Phaser.GameObjects.Image[] = [];
  private activeHeartChains: Phaser.Tweens.TweenChain[] = [];
  private activeMiniHearts: Phaser.GameObjects.Image[] = [];
  private heartCharges: Record<'local' | 'opp', ActiveHeartCharge | null> = {
    local: null,
    opp: null
  };
  private heartCooldownUntil: Record<'local' | 'opp', number> = {
    local: 0,
    opp: 0
  };
  private lastHeartBurstPattern: HeartBurstPattern | null = null;
  private seatGestureTimers: Record<'local' | 'opp', Phaser.Time.TimerEvent[]> = {
    local: [],
    opp: []
  };
  private seatGestureTweens: Record<'local' | 'opp', Array<Phaser.Tweens.Tween | Phaser.Tweens.TweenChain>> = {
    local: [],
    opp: []
  };
  private seatGestureSeq: Record<'local' | 'opp', number> = { local: 0, opp: 0 };

  constructor(
    private scene: Phaser.Scene,
    private armRig: ArmPaddleRig,
    private audio: RetroAudio,
    private cues: TableCueHelper
  ) {}

  public clearSeatGesture(isLocal: boolean): void {
    const slot = isLocal ? 'local' : 'opp';
    this.seatGestureSeq[slot] += 1;
    for (const timer of this.seatGestureTimers[slot]) {
      timer.remove(false);
    }
    this.seatGestureTimers[slot] = [];
    for (const activeTween of this.seatGestureTweens[slot]) {
      if (!activeTween.isDestroyed()) {
        activeTween.destroy();
      }
    }
    this.seatGestureTweens[slot] = [];
    const { left, right } = this.armRig.getSeatArms(isLocal);
    this.scene.tweens.killTweensOf([left, right]);
  }

  public hasActiveSeatGesture(isLocal: boolean): boolean {
    const slot = isLocal ? 'local' : 'opp';
    return this.seatGestureTweens[slot].some(
      (tw) => !tw.isDestroyed() && !tw.isPendingRemove() && !tw.isRemoved() && !tw.isFinished()
    );
  }

  public handleGestureFx(isLocal: boolean, key: GestureType): void {
    const slot = isLocal ? 'local' : 'opp';
    if (key === 'heart') {
      this.triggerHeartCharge(isLocal);
      return;
    }

    if (this.heartCharges[slot]) {
      this.launchChargedHeart(isLocal, true);
    }

    this.clearSeatGesture(isLocal);
    const seq = this.seatGestureSeq[slot];
    const { left: leftArm, right: rightArm } = this.armRig.getSeatArms(isLocal);

    const vis = this.armRig.getLocalAndOppVisibility();
    const choice = (isLocal ? vis.local : vis.opp).effectiveChoice;
    const leftPose = this.armRig.getArmRestPose(isLocal, true, choice);
    const rightPose = this.armRig.getArmRestPose(isLocal, false, choice);

    this.armRig.dropSeatPaddlesForGesture(isLocal);
    this.armRig.restoreSeatArm(isLocal, true, true);
    this.armRig.restoreSeatArm(isLocal, false, true);

    const ctx: GestureExecutionContext = {
      isLocal,
      slot,
      seq,
      leftArm,
      rightArm,
      dir: isLocal ? -1 : 1,
      cueY: isLocal ? 744 : 336,
      rippleY: isLocal ? 692 : 388,
      leftPose,
      rightPose,
      track: (tw) => {
        this.seatGestureTweens[slot].push(tw);
        return tw;
      },
      finishArm: (isLeft) => {
        if (this.scene.sys.isActive() && this.seatGestureSeq[slot] === seq) {
          this.armRig.restoreSeatArm(isLocal, isLeft);
          if (!this.hasActiveSeatGesture(isLocal)) {
            this.armRig.restoreSeatPaddles(isLocal);
          }
        }
      }
    };

    this.gestureHandlers[key](ctx);
  }

  public handleHeartReleaseFx(isLocal: boolean): void {
    const slot = isLocal ? 'local' : 'opp';
    if (this.heartCharges[slot]) {
      this.launchChargedHeart(isLocal);
    }
  }

  public handleMutualHighFiveFx(): void {
    this.clearSeatGesture(true);
    this.clearSeatGesture(false);
    const localSeq = this.seatGestureSeq.local;
    const oppSeq = this.seatGestureSeq.opp;

    for (const isLoc of [true, false]) {
      this.armRig.dropSeatPaddlesForGesture(isLoc);
      this.armRig.restoreSeatArm(isLoc, true, true);
      this.armRig.restoreSeatArm(isLoc, false, true);
      this.armRig.setSeatArmVariant(isLoc, 'rest', 'highfive');
    }

    this.armRig.localRightArm.setDepth(26).setY(1344);
    this.armRig.oppRightArm.setDepth(25).setY(-264);

    const finishRight = (isLoc: boolean, seq: number) => {
      const slot = isLoc ? 'local' : 'opp';
      if (this.scene.sys.isActive() && this.seatGestureSeq[slot] === seq) {
        this.armRig.restoreSeatArm(isLoc, false);
        if (!this.hasActiveSeatGesture(isLoc)) {
          this.armRig.restoreSeatPaddles(isLoc);
        }
      }
    };

    this.seatGestureTimers.local.push(
      this.scene.time.delayedCall(150, () => {
        if (this.scene.sys.isActive() && this.seatGestureSeq.local === localSeq) {
          this.audio.playHighFive();
          this.cues.spawnClapBurst(1140, 540, false);
          this.cues.spawnClapBurst(1140, 540, true);
          this.cues.spawnFloatingCue(910, 480, '¡Choca esos 5!');
        }
      })
    );

    this.seatGestureTweens.local.push(
      this.scene.tweens.add({
        targets: this.armRig.localRightArm,
        x: 1185,
        y: 1139,
        scaleX: 1,
        scaleY: 0.94,
        angle: -12,
        duration: 150,
        hold: 250,
        ease: 'Quad.In',
        yoyo: true,
        onComplete: () => finishRight(true, localSeq)
      })
    );

    this.seatGestureTweens.opp.push(
      this.scene.tweens.add({
        targets: this.armRig.oppRightArm,
        x: 1185,
        y: -59,
        scaleX: 1,
        scaleY: 0.94,
        angle: 12,
        duration: 150,
        hold: 250,
        ease: 'Quad.In',
        yoyo: true,
        onComplete: () => finishRight(false, oppSeq)
      })
    );
  }

  private removeArrayItem<T>(items: T[], item: T): void {
    const idx = items.indexOf(item);
    if (idx >= 0) {
      items.splice(idx, 1);
    }
  }

  private destroyHeartSprite(heart: Phaser.GameObjects.Image, list: Phaser.GameObjects.Image[]): void {
    this.removeArrayItem(list, heart);
    this.scene.tweens.killTweensOf(heart);
    heart.destroy();
  }

  private clearHeartVisuals(): void {
    for (const chain of this.activeHeartChains.splice(0)) {
      if (!chain.isDestroyed()) {
        chain.destroy();
      }
    }
    for (const heart of this.activeHearts.splice(0)) {
      this.scene.tweens.killTweensOf(heart);
      heart.destroy();
    }
    for (const mini of this.activeMiniHearts.splice(0)) {
      this.scene.tweens.killTweensOf(mini);
      mini.destroy();
    }
    for (const slot of ['local', 'opp'] as const) {
      const charge = this.heartCharges[slot];
      if (charge) {
        if (charge.releaseTimer) {
          charge.releaseTimer.remove(false);
        }
        this.scene.tweens.killTweensOf(charge.sprite);
        charge.sprite.destroy();
        this.heartCharges[slot] = null;
      }
      this.heartCooldownUntil[slot] = 0;
    }
  }

  public clear(): void {
    this.clearSeatGesture(true);
    this.clearSeatGesture(false);
    this.clearHeartVisuals();
  }

  private readonly gestureHandlers: Record<GestureType, (ctx: GestureExecutionContext) => void> = {
    tap_wood: (ctx) => {
      this.audio.playWoodTap();
      this.cues.spawnWoodRipple(548, ctx.rippleY);
      this.seatGestureTimers[ctx.slot].push(
        this.scene.time.delayedCall(440, () => {
          if (this.scene.sys.isActive() && this.seatGestureSeq[ctx.slot] === ctx.seq) {
            this.audio.playWoodTap();
            this.cues.spawnWoodRipple(548, ctx.rippleY);
          }
        })
      );
      ctx.track(
        this.scene.tweens.add({
          targets: ctx.leftArm,
          x: ctx.leftPose.x + 26,
          y: ctx.leftPose.y + ctx.dir * 28,
          scaleY: 0.82,
          duration: 220,
          ease: 'Sine.Out',
          yoyo: true,
          repeat: 1,
          onComplete: () => ctx.finishArm(true)
        })
      );
      this.cues.spawnFloatingCue(548, ctx.cueY, '*toc toc*');
    },

    thumbs_up: (ctx) => {
      this.armRig.setSeatArmVariant(ctx.isLocal, 'rest', 'thumbsup');
      this.cues.spawnFloatingCue(1372, ctx.cueY, 'Pulgar arriba');
      const neutralPose = this.armRig.getArmRestPose(ctx.isLocal, false, null);
      ctx.track(
        this.scene.tweens.add({
          targets: ctx.rightArm,
          x: neutralPose.x - 8,
          duration: 260,
          hold: 1000,
          ease: 'Sine.InOut',
          yoyo: true,
          onComplete: () => ctx.finishArm(false)
        })
      );
    },

    wiggle_fingers: (ctx) => {
      this.audio.playFingerWiggle();
      let tick = 0;
      const flipTimer = this.scene.time.addEvent({
        delay: 180,
        repeat: 6,
        callback: () => {
          if (!this.scene.sys.isActive() || this.seatGestureSeq[ctx.slot] !== ctx.seq) {
            return;
          }
          tick += 1;
          this.armRig.setSeatArmVariant(ctx.isLocal, 'rest', tick % 2 === 1 ? 'wiggle_a' : 'wiggle_b');
        }
      });
      this.seatGestureTimers[ctx.slot].push(flipTimer);
      this.armRig.setSeatArmVariant(ctx.isLocal, 'rest', 'wiggle_a');
      ctx.track(
        this.scene.tweens.add({
          targets: ctx.rightArm,
          x: ctx.rightPose.x - 16,
          y: ctx.rightPose.y + ctx.dir * 24,
          angle: ctx.rightPose.angle + 5,
          duration: 240,
          ease: 'Sine.InOut',
          yoyo: true,
          repeat: 2,
          onComplete: () => ctx.finishArm(false)
        })
      );
      this.cues.spawnFloatingCue(1372, ctx.cueY, '*moviendo dedos*');
    },

    wave: (ctx) => {
      ctx.track(
        this.scene.tweens.add({
          targets: ctx.leftArm,
          y: ctx.leftPose.y + ctx.dir * 32,
          angle: ctx.isLocal ? -6 : 6,
          duration: 280,
          ease: 'Sine.InOut',
          yoyo: true,
          repeat: 2,
          onComplete: () => ctx.finishArm(true)
        })
      );
      this.cues.spawnFloatingCue(548, ctx.cueY, '¡Hola!');
    },

    clap: (ctx) => {
      this.audio.playClap();
      this.armRig.setSeatArmVariant(ctx.isLocal, 'clap_base_open', 'clap_open');
      const cfg = getClapChoreography(ctx.isLocal);
      ctx.leftArm.setScale(cfg.scale);
      ctx.rightArm.setScale(cfg.scale).setDepth(26);

      for (const hitMs of CLAP_HIT_TIMINGS_MS) {
        this.seatGestureTimers[ctx.slot].push(
          this.scene.time.delayedCall(hitMs, () => {
            if (this.scene.sys.isActive() && this.seatGestureSeq[ctx.slot] === ctx.seq) {
              this.cues.spawnClapBurst(cfg.impactPoint.x, cfg.impactPoint.y, !ctx.isLocal);
            }
          })
        );
      }

      const bindFrameSteps = <T extends { variant: 'clap_open' | 'clap' | 'clap_rebound' | 'clap_base_open' | 'clap_base' | 'clap_base_rebound' }>(
        isLeft: boolean,
        steps: T[]
      ) =>
        steps.map((step) => ({
          ...step,
          onStart: () => {
            if (this.scene.sys.isActive() && this.seatGestureSeq[ctx.slot] === ctx.seq) {
              this.armRig.setSeatArmSideVariant(ctx.isLocal, isLeft, step.variant);
            }
          }
        }));

      ctx.track(
        this.scene.tweens.chain({
          targets: ctx.leftArm,
          tweens: bindFrameSteps(true, cfg.leftSteps),
          onComplete: () => ctx.finishArm(true)
        })
      );
      ctx.track(
        this.scene.tweens.chain({
          targets: ctx.rightArm,
          tweens: bindFrameSteps(false, cfg.rightSteps),
          onComplete: () => ctx.finishArm(false)
        })
      );
      this.cues.spawnFloatingCue(cfg.cuePoint.x, cfg.cuePoint.y, '¡Bravo!');
    },

    high_five: (ctx) => {
      this.armRig.setSeatArmVariant(ctx.isLocal, 'rest', 'highfive');
      ctx.rightArm.setDepth(26);
      ctx.rightArm.setPosition(ctx.rightPose.x, ctx.isLocal ? 1344 : -264);
      const waitY = ctx.isLocal ? 1202 : -122;
      const hoverY = ctx.isLocal ? 1192 : -112;
      ctx.track(
        this.scene.tweens.chain({
          targets: ctx.rightArm,
          tweens: [
            {
              x: 1210,
              y: waitY,
              scaleX: 0.96,
              scaleY: 0.92,
              angle: ctx.isLocal ? -14 : 14,
              duration: 280,
              ease: 'Back.Out'
            },
            {
              y: hoverY,
              duration: 360,
              ease: 'Sine.InOut',
              yoyo: true,
              repeat: 2
            },
            {
              x: ctx.rightPose.x,
              y: ctx.isLocal ? 1344 : -264,
              scaleX: ctx.rightPose.scale,
              scaleY: ctx.rightPose.scale,
              angle: ctx.rightPose.angle,
              duration: 200,
              ease: 'Sine.In'
            }
          ],
          onComplete: () => ctx.finishArm(false)
        })
      );
      this.cues.spawnFloatingCue(920, ctx.isLocal ? 600 : 480, '¡Chocala!');
    },

    heart: (ctx) => {
      this.triggerHeartCharge(ctx.isLocal);
    },

    shrug: (ctx) => {
      this.audio.playShrug();
      this.armRig.setSeatArmVariant(ctx.isLocal, 'palm', 'palm');
      const shrugY = ctx.isLocal ? 1114 : -34;
      const leftOutAngle = ctx.isLocal ? -18 : 18;
      const rightOutAngle = ctx.isLocal ? 18 : -18;

      ctx.track(
        this.scene.tweens.add({
          targets: ctx.leftArm,
          x: 424,
          y: shrugY,
          angle: leftOutAngle,
          duration: 280,
          hold: 520,
          ease: 'Back.Out',
          yoyo: true,
          onComplete: () => ctx.finishArm(true)
        })
      );
      ctx.track(
        this.scene.tweens.add({
          targets: ctx.rightArm,
          x: 1470,
          y: shrugY,
          angle: rightOutAngle,
          duration: 280,
          hold: 520,
          ease: 'Back.Out',
          yoyo: true,
          onComplete: () => ctx.finishArm(false)
        })
      );
      this.cues.spawnFloatingCue(960, ctx.isLocal ? 690 : 390, 'paraguita');
    }
  };

  private createMiniHeartSprite(originX: number, originY: number, startScale: number, depth: number): Phaser.GameObjects.Image {
    while (this.activeMiniHearts.length >= HEART_MAX_ACTIVE_MINI_HEARTS) {
      const oldest = this.activeMiniHearts.shift();
      if (oldest) {
        this.scene.tweens.killTweensOf(oldest);
        oldest.destroy();
      }
    }
    const sprite = this.scene.add
      .image(originX, originY, 'heart_prop')
      .setDepth(depth)
      .setScale(startScale)
      .setAlpha(1);
    this.activeMiniHearts.push(sprite);
    return sprite;
  }

  private animateDispersingHeart(
    sprite: Phaser.GameObjects.Image,
    particle: HeartSubBurstParticle
  ): void {
    this.scene.tweens.add({
      targets: sprite,
      x: particle.targetX,
      y: particle.targetY,
      scale: particle.endScale,
      angle: particle.angleDeg,
      alpha: { value: 0, ease: 'Quad.In', duration: particle.durationMs },
      duration: particle.durationMs,
      ease: 'Cubic.Out',
      onComplete: () => {
        this.removeArrayItem(this.activeMiniHearts, sprite);
        sprite.destroy();
      }
    });
  }

  private spawnSubBurst(originX: number, originY: number, particles: HeartSubBurstParticle[]): void {
    for (const sub of particles) {
      const micro = this.createMiniHeartSprite(originX, originY, sub.startScale, 37);
      this.animateDispersingHeart(micro, sub);
    }
  }

  private spawnHeartExplosion(originX: number, originY: number, comboLevel: number): void {
    const pattern = pickNextHeartBurstPattern(this.lastHeartBurstPattern);
    this.lastHeartBurstPattern = pattern;
    const variantPhase = Math.random() * Math.PI * 2;
    const particles = getHeartBurstParticles(originX, originY, comboLevel, pattern, variantPhase);
    for (const particle of particles) {
      const mini = this.createMiniHeartSprite(originX, originY, particle.startScale, 36);
      if (particle.subBurst.length === 0) {
        this.animateDispersingHeart(mini, particle);
        continue;
      }

      this.scene.tweens.add({
        targets: mini,
        x: particle.targetX,
        y: particle.targetY,
        scale: particle.endScale,
        angle: particle.angleDeg,
        duration: particle.durationMs,
        ease: 'Cubic.Out',
        onComplete: () => {
          if (!this.scene.sys.isActive() || !this.activeMiniHearts.includes(mini)) {
            return;
          }
          this.spawnSubBurst(mini.x, mini.y, particle.subBurst);
          this.scene.tweens.add({
            targets: mini,
            scale: Number((particle.endScale * 1.42).toFixed(2)),
            alpha: 0,
            duration: 110,
            ease: 'Quad.Out',
            onComplete: () => {
              this.removeArrayItem(this.activeMiniHearts, mini);
              mini.destroy();
            }
          });
        }
      });
    }
  }

  private startHeartMaxShake(
    isLocal: boolean,
    heart: Phaser.GameObjects.Image,
    palmY: number,
    baseScale: number
  ): void {
    const slot = isLocal ? 'local' : 'opp';
    const { left: leftArm, right: rightArm } = this.armRig.getSeatArms(isLocal);
    const offerY = isLocal ? 1126 : -46;
    const offerLeftAngle = isLocal ? 16 : -16;
    const offerRightAngle = isLocal ? -16 : 16;

    this.scene.tweens.killTweensOf([heart, leftArm, rightArm]);
    heart.setPosition(960, palmY).setAlpha(1).setAngle(0);
    leftArm.setPosition(778, offerY).setAngle(offerLeftAngle);
    rightArm.setPosition(1142, offerY).setAngle(offerRightAngle);

    this.scene.tweens.add({
      targets: heart,
      x: { from: 954, to: 966 },
      y: { from: palmY - 4, to: palmY + 4 },
      angle: { from: -9, to: 9 },
      scale: { from: baseScale, to: Number((baseScale * 1.05).toFixed(2)) },
      duration: 58,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut'
    });

    this.seatGestureTweens[slot] = [
      this.scene.tweens.add({
        targets: leftArm,
        x: { from: 774, to: 782 },
        y: { from: offerY - 3, to: offerY + 3 },
        duration: 64,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut'
      }),
      this.scene.tweens.add({
        targets: rightArm,
        x: { from: 1138, to: 1146 },
        y: { from: offerY + 3, to: offerY - 3 },
        duration: 64,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut'
      })
    ];
  }

  private triggerHeartCharge(isLocal: boolean): void {
    const slot = isLocal ? 'local' : 'opp';
    const existing = this.heartCharges[slot];

    if (!existing && Date.now() < this.heartCooldownUntil[slot]) {
      return;
    }
    if (existing && existing.level >= HEART_MAX_COMBO_LEVEL) {
      return;
    }

    this.audio.playHeart();

    const palmY = isLocal ? 740 : 340;
    const offerY = isLocal ? 1126 : -46;
    const offerLeftAngle = isLocal ? 16 : -16;
    const offerRightAngle = isLocal ? -16 : 16;

    if (!existing) {
      this.clearSeatGesture(isLocal);
      const { left: leftArm, right: rightArm } = this.armRig.getSeatArms(isLocal);
      this.armRig.dropSeatPaddlesForGesture(isLocal);
      this.armRig.restoreSeatArm(isLocal, true, true);
      this.armRig.restoreSeatArm(isLocal, false, true);
      this.armRig.setSeatArmVariant(isLocal, 'palm', 'palm');

      this.seatGestureTweens[slot].push(
        this.scene.tweens.add({
          targets: leftArm,
          x: 778,
          y: offerY,
          angle: offerLeftAngle,
          duration: 200,
          ease: 'Sine.Out'
        }),
        this.scene.tweens.add({
          targets: rightArm,
          x: 1142,
          y: offerY,
          angle: offerRightAngle,
          duration: 200,
          ease: 'Sine.Out'
        })
      );

      const heart = this.scene.add
        .image(960, palmY, 'heart_prop')
        .setDepth(35)
        .setScale(0.6)
        .setAlpha(0);

      this.scene.tweens.add({
        targets: heart,
        scale: getHeartChargeScale(1),
        alpha: 1,
        duration: 140,
        ease: 'Back.Out'
      });

      const charge: ActiveHeartCharge = {
        level: 1,
        sprite: heart,
        releaseTimer: null
      };
      charge.releaseTimer = this.scene.time.delayedCall(HEART_CHARGE_RELEASE_MS, () => {
        this.launchChargedHeart(isLocal);
      });
      this.heartCharges[slot] = charge;
      return;
    }

    if (existing.releaseTimer) {
      existing.releaseTimer.remove(false);
      existing.releaseTimer = null;
    }

    const nextStep = advanceHeartCharge(existing.level);
    existing.level = nextStep.level;
    const targetScale = getHeartChargeScale(nextStep.level);

    if (nextStep.isMaxed) {
      this.startHeartMaxShake(isLocal, existing.sprite, palmY, targetScale);
      existing.releaseTimer = this.scene.time.delayedCall(12000, () => {
        this.launchChargedHeart(isLocal);
      });
      return;
    }

    const { left: leftArm, right: rightArm } = this.armRig.getSeatArms(isLocal);
    const pumpDir = isLocal ? -1 : 1;
    this.scene.tweens.killTweensOf([leftArm, rightArm]);
    this.seatGestureTweens[slot] = [
      this.scene.tweens.add({
        targets: leftArm,
        x: 784,
        y: offerY + pumpDir * 10,
        angle: offerLeftAngle,
        duration: 85,
        yoyo: true,
        ease: 'Quad.Out'
      }),
      this.scene.tweens.add({
        targets: rightArm,
        x: 1136,
        y: offerY + pumpDir * 10,
        angle: offerRightAngle,
        duration: 85,
        yoyo: true,
        ease: 'Quad.Out'
      })
    ];

    this.scene.tweens.killTweensOf(existing.sprite);
    existing.sprite.setAlpha(1);
    const tiltDir = nextStep.level % 2 === 0 ? 1 : -1;
    this.scene.tweens.add({
      targets: existing.sprite,
      scale: targetScale,
      angle: tiltDir * Math.min(8, nextStep.level),
      duration: 110,
      ease: 'Back.Out'
    });

    existing.releaseTimer = this.scene.time.delayedCall(HEART_CHARGE_RELEASE_MS, () => {
      this.launchChargedHeart(isLocal);
    });
  }

  private launchChargedHeart(fromLocal: boolean, skipArmPush = false): void {
    const slot = fromLocal ? 'local' : 'opp';
    const charge = this.heartCharges[slot];
    if (!charge) {
      return;
    }
    this.heartCharges[slot] = null;
    if (charge.releaseTimer) {
      charge.releaseTimer.remove(false);
      charge.releaseTimer = null;
    }

    const heart = charge.sprite;
    const chargeLevel = charge.level;
    if (chargeLevel >= HEART_MAX_COMBO_LEVEL) {
      this.heartCooldownUntil[slot] = Date.now() + HEART_POST_MAX_COOLDOWN_MS;
    }

    if (!this.scene.sys.isActive()) {
      heart.destroy();
      return;
    }

    if (!skipArmPush) {
      this.clearSeatGesture(fromLocal);
      const seq = this.seatGestureSeq[slot];
      const { left: leftArm, right: rightArm } = this.armRig.getSeatArms(fromLocal);
      const pushY = fromLocal ? 1110 : -30;
      const offerLeftAngle = fromLocal ? 16 : -16;
      const offerRightAngle = fromLocal ? -16 : 16;

      const finish = (isLeft: boolean) => {
        if (this.scene.sys.isActive() && !this.heartCharges[slot] && this.seatGestureSeq[slot] === seq) {
          this.armRig.restoreSeatArm(fromLocal, isLeft);
          if (!this.hasActiveSeatGesture(fromLocal)) {
            this.armRig.restoreSeatPaddles(fromLocal);
          }
        }
      };

      this.seatGestureTweens[slot].push(
        this.scene.tweens.add({
          targets: leftArm,
          x: 794,
          y: pushY,
          angle: offerLeftAngle,
          duration: 180,
          hold: 120,
          ease: 'Quad.Out',
          onComplete: () => finish(true)
        }),
        this.scene.tweens.add({
          targets: rightArm,
          x: 1126,
          y: pushY,
          angle: offerRightAngle,
          duration: 180,
          hold: 120,
          ease: 'Quad.Out',
          onComplete: () => finish(false)
        })
      );
    }

    while (this.activeHearts.length >= HEART_MAX_CONCURRENT_HEARTS) {
      const oldest = this.activeHearts[0];
      if (oldest) {
        const oldestLevel = Number(oldest.getData('comboLevel')) || 1;
        this.spawnHeartExplosion(oldest.x, oldest.y, oldestLevel);
        this.destroyHeartSprite(oldest, this.activeHearts);
      }
    }

    const palmY = fromLocal ? 740 : 340;
    const launchY = fromLocal ? 690 : 390;
    const endY = fromLocal ? 250 : 830;
    const launchScale = getHeartChargeScale(chargeLevel);
    const endScale = getHeartFlightEndScale(chargeLevel);
    const explodeScale = getHeartExplodeScale(chargeLevel);

    this.scene.tweens.killTweensOf(heart);
    heart.setPosition(960, palmY).setAlpha(1).setAngle(0).setData('comboLevel', chargeLevel);
    this.activeHearts.push(heart);

    const chain = this.scene.tweens.chain({
      targets: heart,
      tweens: [
        { y: launchY, scale: launchScale, duration: 150, ease: 'Sine.Out' },
        { y: endY, scale: endScale, duration: 860, ease: 'Sine.InOut' }
      ],
      onComplete: () => {
        this.removeArrayItem(this.activeHeartChains, chain);
        if (!this.scene.sys.isActive() || !this.activeHearts.includes(heart)) {
          return;
        }
        this.spawnHeartExplosion(heart.x, heart.y, chargeLevel);
        this.scene.tweens.add({
          targets: heart,
          scale: explodeScale,
          alpha: 0,
          duration: 140,
          ease: 'Quad.Out',
          onComplete: () => {
            this.destroyHeartSprite(heart, this.activeHearts);
          }
        });
      }
    });
    this.activeHeartChains.push(chain);
  }
}
