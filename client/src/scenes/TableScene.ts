import Phaser from 'phaser';
import { getSeatPaddleVisibility } from '../../../shared/gameMachine.js';
import {
  CAT_VARIANT_COUNT,
  type ArmStyle,
  type GestureType,
  type PaddleChoice,
  type PlayerProfile,
  type PropType,
  type SeatRole,
  type TableState
} from '../../../shared/protocol.js';
import { PALETTE } from '../art/pixelSprites.js';
import type { RetroAudio } from '../audio/retroAudio.js';
import type { GameClient } from '../net/gameClient.js';

export interface SceneBridge {
  client: GameClient;
  audio: RetroAudio;
  onSceneReady?: (scene: TableScene) => void;
  onOpenNote: () => void;
  onNotice: (text: string) => void;
}

declare global {
  interface Window {
    __TEST__?: {
      ready: boolean;
      seat: () => SeatRole | null;
      state: () => TableState | null;
      arms: () => {
        localLeft: { x: number; y: number; angle: number; scaleX: number; scaleY: number; texture: string };
        localRight: { x: number; y: number; angle: number; scaleX: number; scaleY: number; texture: string };
        oppLeft: { x: number; y: number; angle: number; scaleX: number; scaleY: number; texture: string; visible: boolean };
        oppRight: { x: number; y: number; angle: number; scaleX: number; scaleY: number; texture: string; visible: boolean };
      };
      cats: () => Record<
        SeatRole,
        { variant: number | null; x: number; y: number; midAir: boolean; texture: string } | null
      >;
      paddles: () => {
        localYes: { visible: boolean; x: number; y: number; alpha: number; texture: string };
        localNo: { visible: boolean; x: number; y: number; alpha: number; texture: string };
        oppYes: { visible: boolean; x: number; y: number; alpha: number; texture: string };
        oppNo: { visible: boolean; x: number; y: number; alpha: number; texture: string };
      };
    };
  }
}

interface CatRig {
  sprite?: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Ellipse;
  tween?: Phaser.Tweens.Tween;
  variant: number | null;
  midAir: boolean;
}

interface DrinkRig {
  mugShadow: Phaser.GameObjects.Ellipse;
  mug: Phaser.GameObjects.Image;
  carafe: Phaser.GameObjects.Image;
  coffeeStream: Phaser.GameObjects.Image;
  mateShadow: Phaser.GameObjects.Ellipse;
  mate: Phaser.GameObjects.Image;
  termoShadow: Phaser.GameObjects.Ellipse;
  termo: Phaser.GameObjects.Image;
  yerbaShadow: Phaser.GameObjects.Ellipse;
  yerba: Phaser.GameObjects.Image;
  waterStream: Phaser.GameObjects.Image;
  yerbaStream: Phaser.GameObjects.Image;
  steamDots: Phaser.GameObjects.Image[];
  pouringCoffeeActive: boolean;
  pouringWaterActive: boolean;
  mugBaseY: number;
  mateBaseY: number;
  termoBaseX: number;
  termoBaseY: number;
  yerbaBaseX: number;
  yerbaBaseY: number;
  steamX: number;
  steamStartY: number;
  steamEndY: number;
}

export class TableScene extends Phaser.Scene {
  private bridge!: SceneBridge;
  private latestState: TableState | null = null;
  private localSeat: SeatRole | null = null;

  private lampGlow!: Phaser.GameObjects.Image;
  private lampGlowNear!: Phaser.GameObjects.Image;
  private lampSprite!: Phaser.GameObjects.Image;
  private lampChain!: Phaser.GameObjects.Image;

  private localDrink!: DrinkRig;
  private oppDrink!: DrinkRig;

  private bellSprite!: Phaser.GameObjects.Image;

  private localYes!: Phaser.GameObjects.Image;
  private localNo!: Phaser.GameObjects.Image;
  private oppYes!: Phaser.GameObjects.Image;
  private oppNo!: Phaser.GameObjects.Image;
  private localYesShadow!: Phaser.GameObjects.Ellipse;
  private localNoShadow!: Phaser.GameObjects.Ellipse;
  private oppYesShadow!: Phaser.GameObjects.Ellipse;
  private oppNoShadow!: Phaser.GameObjects.Ellipse;

  private localLeftArm!: Phaser.GameObjects.Image;
  private localRightArm!: Phaser.GameObjects.Image;
  private oppLeftArm!: Phaser.GameObjects.Image;
  private oppRightArm!: Phaser.GameObjects.Image;
  private localLeftGripCap!: Phaser.GameObjects.Image;
  private localRightGripCap!: Phaser.GameObjects.Image;
  private oppLeftGripCap!: Phaser.GameObjects.Image;
  private oppRightGripCap!: Phaser.GameObjects.Image;

  private paperBack!: Phaser.GameObjects.Image;
  private paperCompose!: Phaser.GameObjects.Image;
  private paperFront!: Phaser.GameObjects.Image;
  private paperNoteText!: Phaser.GameObjects.Text;
  private paperOwnerLabel!: Phaser.GameObjects.Text;

  private oppPlaqueText!: Phaser.GameObjects.Text;
  private localPlaqueText!: Phaser.GameObjects.Text;

  private catRigs: Record<SeatRole, CatRig> = {
    host: { variant: null, midAir: false },
    guest: { variant: null, midAir: false }
  };
  private activeHeart?: Phaser.GameObjects.Image;
  private activeCues: Phaser.GameObjects.Text[] = [];

  private writeOscPhase = 0;
  private lastTickAt = 0;
  private seatGestureTimers: Record<'local' | 'opp', Phaser.Time.TimerEvent[]> = {
    local: [],
    opp: []
  };
  private seatGestureTweens: Record<
    'local' | 'opp',
    Array<Phaser.Tweens.Tween | Phaser.Tweens.TweenChain>
  > = {
    local: [],
    opp: []
  };
  private seatGestureSeq: Record<'local' | 'opp', number> = {
    local: 0,
    opp: 0
  };

  private prevPhase: string | null = null;
  private prevLocalPaddle: PaddleChoice | null = null;
  private prevOppPaddle: PaddleChoice | null = null;
  private prevRevealedText: string | null = null;

  constructor() {
    super('TableScene');
  }

  public create(): void {
    this.bridge = this.registry.get('bridge') as SceneBridge;

    this.add.image(960, 540, 'table_bg').setDisplaySize(1920, 1080).setDepth(0);

    this.lampGlow = this.add
      .image(244, 448, 'lamp_glow')
      .setOrigin(0.18, 0.45)
      .setScale(1.25, 0.72)
      .setAngle(7)
      .setDepth(2)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.88);

    this.lampGlowNear = this.add
      .image(264, 488, 'lamp_glow')
      .setOrigin(0.5, 0.5)
      .setScale(0.36, 0.26)
      .setDepth(2)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.48);

    this.createTablePlaques();
    this.createPaddles();
    this.createProps();
    this.createPaper();
    this.createArms();

    this.exposeTestHook();
    this.bridge.onSceneReady?.(this);

    const currentSeat = this.bridge.client.getSeat();
    const currentState = this.bridge.client.getState();
    if (currentSeat) {
      this.localSeat = currentSeat;
    }
    if (currentState) {
      this.applyState(currentState);
    }

    this.events.on('shutdown', () => {
      this.clearSeatGesture(true);
      this.clearSeatGesture(false);
      this.clearAllCats();
      this.tweens.killAll();
    });
  }

  public setLocalSeat(seat: SeatRole): void {
    this.localSeat = seat;
    if (this.latestState) {
      this.applyState(this.latestState);
    }
  }

  public applyState(state: TableState): void {
    this.latestState = state;
    if (!this.sys.isActive()) {
      return;
    }

    const mySeat = this.localSeat ?? this.bridge.client.getSeat() ?? 'host';
    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    const me = state.players[mySeat];
    const opp = state.players[oppSeat];

    this.localPlaqueText.setText(me.nickname || 'Vos');
    this.oppPlaqueText.setText(opp.connected && opp.nickname ? opp.nickname : 'Asiento vacío');

    this.updateLampVisual(state.lampOn);
    this.updateDrinkRig(this.localDrink, me);
    this.updateDrinkRig(this.oppDrink, opp);
    const vis = this.getLocalAndOppVisibility();
    this.updateSeatPresence(
      me.armStyle,
      vis.local.effectiveChoice,
      opp.connected,
      opp.armStyle,
      vis.opp.effectiveChoice
    );
    this.updatePaddlePositions(
      me.paddle,
      opp.paddle,
      opp.connected,
      state.phase,
      mySeat
    );
    this.updatePaperVisual(state, mySeat);
    this.syncPersistentCats(state, mySeat);

    this.prevPhase = state.phase;
    this.prevLocalPaddle = me.paddle;
    this.prevOppPaddle = opp.paddle;
    this.prevRevealedText = state.paper.revealedText;
  }

  public handleFx(
    actorSeat: SeatRole,
    kind: 'prop' | 'gesture' | 'cat',
    key: PropType | GestureType | 'throw_cat' | 'pet_cat' | 'high_five_hit',
    variant?: number,
    targetSeat?: SeatRole
  ): void {
    const mySeat = this.localSeat ?? this.bridge.client.getSeat() ?? 'host';
    const isLocal = actorSeat === mySeat;

    if (kind === 'cat') {
      const oppOfActor: SeatRole = actorSeat === 'host' ? 'guest' : 'host';
      const resolvedTarget: SeatRole = targetSeat ?? oppOfActor;
      if (key === 'pet_cat') {
        this.animateCatPet(resolvedTarget);
        return;
      }
      const catId =
        typeof variant === 'number' && variant >= 0 && variant < CAT_VARIANT_COUNT ? variant : 0;
      this.animateCatThrow(isLocal, catId, resolvedTarget);
      return;
    }

    if (kind === 'prop') {
      this.handlePropFx(isLocal, key as PropType, variant);
      return;
    }

    if (key === 'high_five_hit') {
      this.handleMutualHighFiveFx();
      return;
    }

    this.handleGestureFx(isLocal, key as GestureType);
  }

  private handlePropFx(isLocal: boolean, key: PropType, variant?: number): void {
    const rig = isLocal ? this.localDrink : this.oppDrink;
    const mugCueY = isLocal ? 706 : 162;
    const mateCueY = isLocal ? 692 : 162;

    if (key === 'bell') {
      this.bridge.audio.playBell();
      this.tweens.add({
        targets: this.bellSprite,
        scaleY: 0.84,
        scaleX: 1.12,
        duration: 75,
        yoyo: true,
        repeat: 1
      });
      this.spawnFloatingCue(1488, 448, '¡Ding!');
    } else if (key === 'mug_sip') {
      this.bridge.audio.playCoffeeSip();
      this.tweens.killTweensOf(rig.mug);
      rig.mug.setY(rig.mugBaseY);
      this.tweens.add({
        targets: rig.mug,
        y: rig.mugBaseY - 20,
        duration: 150,
        ease: 'Quad.Out',
        yoyo: true
      });
      this.spawnFloatingCue(1712, mugCueY, '*glup*');
    } else if (key === 'mug_refill') {
      this.bridge.audio.playCoffeeRefill();
      this.spawnFloatingCue(1712, mugCueY, '*sirviendo café*');
    } else if (key === 'mate_yerba') {
      this.bridge.audio.playYerbaPour();
      this.animateYerbaPour(rig, mateCueY);
    } else if (key === 'mate_cebar') {
      this.bridge.audio.playWaterPour();
      this.spawnFloatingCue(1654, mateCueY, '*cebando*');
    } else if (key === 'mate_sip') {
      const isLastSip = variant === 1;
      this.bridge.audio.playMateSip(isLastSip);
      this.tweens.killTweensOf(rig.mate);
      rig.mate.setY(rig.mateBaseY);
      this.tweens.add({
        targets: rig.mate,
        y: rig.mateBaseY - 18,
        duration: isLastSip ? 210 : 150,
        ease: 'Quad.Out',
        yoyo: true
      });
      const playerSeat = isLocal
        ? (this.localSeat ?? this.bridge.client.getSeat() ?? 'host')
        : ((this.localSeat ?? this.bridge.client.getSeat() ?? 'host') === 'host' ? 'guest' : 'host');
      const isWashedNow = this.latestState?.players[playerSeat].mateStage === 'washed';
      this.spawnFloatingCue(
        1654,
        mateCueY,
        isWashedNow ? '*mate lavado*' : isLastSip ? '*rrrup...*' : '*mate*'
      );
    } else if (key === 'mate_empty') {
      this.bridge.audio.playYerbaEmpty();
      this.tweens.killTweensOf(rig.mate);
      rig.mate.setPosition(1654, rig.mateBaseY).setAngle(0);
      this.tweens.add({
        targets: rig.mate,
        angle: -26,
        y: rig.mateBaseY - 22,
        duration: 190,
        ease: 'Back.Out',
        yoyo: true,
        onComplete: () => rig.mate.setAngle(0).setY(rig.mateBaseY)
      });
      this.spawnFloatingCue(1654, mateCueY, '*cambiando yerba*');
    } else if (key === 'lamp') {
      this.animateLampPull();
    }
  }

  private clearSeatGesture(isLocal: boolean): void {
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
    const leftArm = isLocal ? this.localLeftArm : this.oppLeftArm;
    const rightArm = isLocal ? this.localRightArm : this.oppRightArm;
    this.tweens.killTweensOf([leftArm, rightArm]);
  }

  private hasActiveSeatGesture(isLocal: boolean): boolean {
    const slot = isLocal ? 'local' : 'opp';
    return this.seatGestureTweens[slot].some(
      (tw) => !tw.isDestroyed() && !tw.isPendingRemove() && !tw.isRemoved() && !tw.isFinished()
    );
  }

  private setSeatArmVariant(
    isLocal: boolean,
    leftVariant: 'rest' | 'palm' | 'wiggle_a' | 'wiggle_b' | 'clap' | 'highfive',
    rightVariant: 'rest' | 'palm' | 'wiggle_a' | 'wiggle_b' | 'clap' | 'highfive'
  ): void {
    const style = this.getSeatArmStyle(isLocal);
    if (!style) {
      return;
    }
    const leftArm = isLocal ? this.localLeftArm : this.oppLeftArm;
    const rightArm = isLocal ? this.localRightArm : this.oppRightArm;
    leftArm.setTexture(this.armKey(style, true, leftVariant));
    rightArm.setTexture(this.armKey(style, false, rightVariant));
  }

  private handleGestureFx(isLocal: boolean, key: GestureType): void {
    this.clearSeatGesture(isLocal);
    const slot = isLocal ? 'local' : 'opp';
    const seq = this.seatGestureSeq[slot];
    const leftArm = isLocal ? this.localLeftArm : this.oppLeftArm;
    const rightArm = isLocal ? this.localRightArm : this.oppRightArm;
    const dir = isLocal ? -1 : 1;
    const cueY = isLocal ? 744 : 336;
    const rippleY = isLocal ? 692 : 388;

    const vis = this.getLocalAndOppVisibility();
    const choice = (isLocal ? vis.local : vis.opp).effectiveChoice;
    const leftPose = this.getArmRestPose(isLocal, true, choice);
    const rightPose = this.getArmRestPose(isLocal, false, choice);

    this.dropSeatPaddlesForGesture(isLocal);
    this.restoreSeatArm(isLocal, true, true);
    this.restoreSeatArm(isLocal, false, true);

    const track = <T extends Phaser.Tweens.Tween | Phaser.Tweens.TweenChain>(tw: T): T => {
      this.seatGestureTweens[slot].push(tw);
      return tw;
    };
    const finishArm = (isLeft: boolean) => {
      if (this.sys.isActive() && this.seatGestureSeq[slot] === seq) {
        this.restoreSeatArm(isLocal, isLeft);
        if (!this.hasActiveSeatGesture(isLocal)) {
          this.restoreSeatPaddles(isLocal);
        }
      }
    };

    if (key === 'tap_wood') {
      this.bridge.audio.playWoodTap();
      this.spawnWoodRipple(548, rippleY);
      this.seatGestureTimers[slot].push(
        this.time.delayedCall(440, () => {
          if (this.sys.isActive() && this.seatGestureSeq[slot] === seq) {
            this.bridge.audio.playWoodTap();
            this.spawnWoodRipple(548, rippleY);
          }
        })
      );
      track(
        this.tweens.add({
          targets: leftArm,
          x: leftPose.x + 26,
          y: leftPose.y + dir * 28,
          scaleY: 0.82,
          duration: 220,
          ease: 'Sine.Out',
          yoyo: true,
          repeat: 1,
          onComplete: () => finishArm(true)
        })
      );
      this.spawnFloatingCue(548, cueY, '*toc toc*');
    } else if (key === 'wiggle_fingers') {
      this.bridge.audio.playFingerWiggle();
      let tick = 0;
      const flipTimer = this.time.addEvent({
        delay: 180,
        repeat: 6,
        callback: () => {
          if (!this.sys.isActive() || this.seatGestureSeq[slot] !== seq) {
            return;
          }
          tick += 1;
          this.setSeatArmVariant(isLocal, 'rest', tick % 2 === 1 ? 'wiggle_a' : 'wiggle_b');
        }
      });
      this.seatGestureTimers[slot].push(flipTimer);
      this.setSeatArmVariant(isLocal, 'rest', 'wiggle_a');
      track(
        this.tweens.add({
          targets: rightArm,
          x: rightPose.x - 16,
          y: rightPose.y + dir * 24,
          angle: rightPose.angle + 5,
          duration: 240,
          ease: 'Sine.InOut',
          yoyo: true,
          repeat: 2,
          onComplete: () => finishArm(false)
        })
      );
      this.spawnFloatingCue(1372, cueY, '*moviendo dedos*');
    } else if (key === 'wave') {
      track(
        this.tweens.add({
          targets: leftArm,
          y: leftPose.y + dir * 32,
          angle: isLocal ? -6 : 6,
          duration: 280,
          ease: 'Sine.InOut',
          yoyo: true,
          repeat: 2,
          onComplete: () => finishArm(true)
        })
      );
      this.spawnFloatingCue(548, cueY, '¡Hola!');
    } else if (key === 'clap') {
      this.bridge.audio.playClap();
      this.setSeatArmVariant(isLocal, 'clap', 'clap');
      rightArm.setDepth(26);
      const openY = isLocal ? 1118 : -38;
      const closeY = isLocal ? 1106 : -26;
      const impactY = isLocal ? 656 : 424;
      const buildClapSteps = (isLeft: boolean) => {
        const s = isLeft ? -1 : 1;
        const openAng = (isLocal ? -5 : 5) * s;
        const midAng = (isLocal ? -7 : 7) * s;
        const closeAng = (isLocal ? -14 : 14) * s;
        const yOff = isLeft ? 0 : isLocal ? -4 : 4;
        return [
          { x: 960 + s * 204, y: openY + yOff, angle: openAng, duration: 100, ease: 'Sine.Out' },
          { x: 960 + s * 116, y: closeY + yOff, angle: closeAng, duration: 120, ease: 'Quad.In' },
          { x: 960 + s * 180, y: openY + yOff, angle: midAng, duration: 170, ease: 'Sine.Out' },
          { x: 960 + s * 116, y: closeY + yOff, angle: closeAng, duration: 150, ease: 'Quad.In' },
          { x: 960 + s * 180, y: openY + yOff, angle: midAng, duration: 170, ease: 'Sine.Out' },
          { x: 960 + s * 116, y: closeY + yOff, angle: closeAng, duration: 150, ease: 'Quad.In', hold: 140 }
        ];
      };

      for (const hitMs of [220, 540, 860]) {
        this.seatGestureTimers[slot].push(
          this.time.delayedCall(hitMs, () => {
            if (this.sys.isActive() && this.seatGestureSeq[slot] === seq) {
              this.spawnClapBurst(960, impactY, !isLocal);
            }
          })
        );
      }

      track(
        this.tweens.chain({
          targets: leftArm,
          tweens: buildClapSteps(true),
          onComplete: () => finishArm(true)
        })
      );

      track(
        this.tweens.chain({
          targets: rightArm,
          tweens: buildClapSteps(false),
          onComplete: () => finishArm(false)
        })
      );
      this.spawnFloatingCue(960, isLocal ? 690 : 390, '¡Bravo!');
    } else if (key === 'high_five') {
      this.setSeatArmVariant(isLocal, 'rest', 'highfive');
      rightArm.setDepth(26);
      rightArm.setPosition(rightPose.x, isLocal ? 1344 : -264);
      const waitY = isLocal ? 1202 : -122;
      const hoverY = isLocal ? 1192 : -112;
      track(
        this.tweens.chain({
          targets: rightArm,
          tweens: [
            {
              x: 1210,
              y: waitY,
              scaleX: 0.96,
              scaleY: 0.92,
              angle: isLocal ? -14 : 14,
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
              x: rightPose.x,
              y: isLocal ? 1344 : -264,
              scaleX: rightPose.scale,
              scaleY: rightPose.scale,
              angle: rightPose.angle,
              duration: 200,
              ease: 'Sine.In'
            }
          ],
          onComplete: () => finishArm(false)
        })
      );
      this.spawnFloatingCue(920, isLocal ? 600 : 480, '¡Chocala!');
    } else if (key === 'heart') {
      this.bridge.audio.playHeart();
      this.setSeatArmVariant(isLocal, 'palm', 'palm');
      const offerY = isLocal ? 1126 : -46;
      const pushY = isLocal ? 1110 : -30;
      const offerLeftAngle = isLocal ? 16 : -16;
      const offerRightAngle = isLocal ? -16 : 16;

      track(
        this.tweens.chain({
          targets: leftArm,
          tweens: [
            { x: 778, y: offerY, angle: offerLeftAngle, duration: 280, ease: 'Sine.Out' },
            { x: 794, y: pushY, angle: offerLeftAngle, duration: 240, ease: 'Quad.Out', hold: 220 }
          ],
          onComplete: () => finishArm(true)
        })
      );
      track(
        this.tweens.chain({
          targets: rightArm,
          tweens: [
            { x: 1142, y: offerY, angle: offerRightAngle, duration: 280, ease: 'Sine.Out' },
            { x: 1126, y: pushY, angle: offerRightAngle, duration: 240, ease: 'Quad.Out', hold: 220 }
          ],
          onComplete: () => finishArm(false)
        })
      );
      this.animateHeartFromPalms(isLocal);
    } else if (key === 'shrug') {
      this.bridge.audio.playShrug();
      this.setSeatArmVariant(isLocal, 'palm', 'palm');
      const shrugY = isLocal ? 1114 : -34;
      const leftOutAngle = isLocal ? -18 : 18;
      const rightOutAngle = isLocal ? 18 : -18;

      track(
        this.tweens.add({
          targets: leftArm,
          x: 424,
          y: shrugY,
          angle: leftOutAngle,
          duration: 280,
          hold: 520,
          ease: 'Back.Out',
          yoyo: true,
          onComplete: () => finishArm(true)
        })
      );
      track(
        this.tweens.add({
          targets: rightArm,
          x: 1470,
          y: shrugY,
          angle: rightOutAngle,
          duration: 280,
          hold: 520,
          ease: 'Back.Out',
          yoyo: true,
          onComplete: () => finishArm(false)
        })
      );
      this.spawnFloatingCue(960, isLocal ? 690 : 390, 'paraguita');
    }
  }

  private handleMutualHighFiveFx(): void {
    this.clearSeatGesture(true);
    this.clearSeatGesture(false);
    const localSeq = this.seatGestureSeq.local;
    const oppSeq = this.seatGestureSeq.opp;

    for (const isLoc of [true, false]) {
      this.dropSeatPaddlesForGesture(isLoc);
      this.restoreSeatArm(isLoc, true, true);
      this.restoreSeatArm(isLoc, false, true);
      this.setSeatArmVariant(isLoc, 'rest', 'highfive');
    }

    this.localRightArm.setDepth(26).setY(1344);
    this.oppRightArm.setDepth(25).setY(-264);

    const finishRight = (isLoc: boolean, seq: number) => {
      const slot = isLoc ? 'local' : 'opp';
      if (this.sys.isActive() && this.seatGestureSeq[slot] === seq) {
        this.restoreSeatArm(isLoc, false);
        if (!this.hasActiveSeatGesture(isLoc)) {
          this.restoreSeatPaddles(isLoc);
        }
      }
    };

    this.seatGestureTimers.local.push(
      this.time.delayedCall(150, () => {
        if (this.sys.isActive() && this.seatGestureSeq.local === localSeq) {
          this.bridge.audio.playHighFive();
          this.spawnClapBurst(1140, 540, false);
          this.spawnClapBurst(1140, 540, true);
          this.spawnFloatingCue(910, 480, '¡Choca esos 5!');
        }
      })
    );

    this.seatGestureTweens.local.push(
      this.tweens.add({
        targets: this.localRightArm,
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
      this.tweens.add({
        targets: this.oppRightArm,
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

  public update(time: number, delta: number): void {
    const state = this.latestState;
    if (!state) {
      return;
    }

    if (state.lampOn) {
      const flicker = 0.86 + Math.sin(time * 0.005) * 0.05 + Math.sin(time * 0.013) * 0.025;
      this.lampGlow.setAlpha(flicker);
      this.lampGlowNear.setAlpha(flicker * 0.54);
    }

    this.updateSteam(this.localDrink, time, delta);
    this.updateSteam(this.oppDrink, time, delta);

    const mySeat = this.localSeat ?? this.bridge.client.getSeat() ?? 'host';
    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    const localCompose = state.phase === 'deciding_pass' ? state.players[mySeat].noteCompose : 'idle';
    const oppCompose =
      state.phase === 'deciding_pass' && state.players[oppSeat].connected
        ? state.players[oppSeat].noteCompose
        : 'idle';
    const localComposing = localCompose !== 'idle';
    const oppComposing = oppCompose !== 'idle';

    if (localComposing && this.hasActiveSeatGesture(true)) {
      this.clearSeatGesture(true);
    }
    if (oppComposing && this.hasActiveSeatGesture(false)) {
      this.clearSeatGesture(false);
    }

    if (localComposing || oppComposing) {
      const isWriterLocal = localComposing;
      const activeMode = isWriterLocal ? localCompose : oppCompose;
      const targetArm = isWriterLocal ? this.localRightArm : this.oppRightArm;
      const writerStyle = state.players[isWriterLocal ? mySeat : oppSeat].armStyle;
      if (writerStyle) {
        this.tweens.killTweensOf(targetArm);
        targetArm.setTexture(this.armKey(writerStyle, false, 'write')).setDepth(26).setScale(0.85);

        const baseTipX = 950;
        const baseTipY = isWriterLocal ? 634 : 446;
        const baseAngle = isWriterLocal ? -4 : 4;
        let tipX = baseTipX;
        let tipY = baseTipY;
        let angleDeg = baseAngle;

        if (activeMode === 'typing') {
          this.writeOscPhase += delta * 0.015;
          const lineSweep = Math.sin(this.writeOscPhase * 0.35) * 42;
          const scribbleX = Math.sin(this.writeOscPhase * 2.1) * 7;
          const scribbleY = Math.sin(this.writeOscPhase * 3.2) * 5;
          tipX = baseTipX + lineSweep + scribbleX;
          tipY = baseTipY + scribbleY;
          angleDeg = baseAngle + Math.cos(this.writeOscPhase * 1.4) * 3.5;

          if (!isWriterLocal && time - this.lastTickAt > 340) {
            this.lastTickAt = time;
            this.bridge.audio.playPencilTick();
          }
        }

        const scale = 0.85;
        const isMale = writerStyle === 'male';
        const dxRaw = (isMale ? 209 - 249.5 : 179 - 201.5) * scale;
        const dyRaw = (isMale ? 6 - 767 : 6 - 730) * scale * (isWriterLocal ? 1 : -1);
        const rad = (angleDeg * Math.PI) / 180;
        const rx = dxRaw * Math.cos(rad) - dyRaw * Math.sin(rad);
        const ry = dxRaw * Math.sin(rad) + dyRaw * Math.cos(rad);
        targetArm.setPosition(tipX - rx, tipY - ry).setAngle(angleDeg);
      }
    }

    this.syncArmGripLayers();
  }

  private updateSteam(rig: DrinkRig, time: number, delta: number): void {
    const span = rig.steamStartY - rig.steamEndY;
    for (let i = 0; i < rig.steamDots.length; i++) {
      const dot = rig.steamDots[i];
      if (!dot || !dot.visible) {
        continue;
      }
      dot.y -= (delta / 1000) * (30 + i * 6);
      dot.x = rig.steamX + Math.sin(time * 0.004 + i * 1.9) * 10;
      if (dot.y < rig.steamEndY) {
        dot.y = rig.steamStartY;
        dot.setAlpha(0.55);
      } else {
        dot.setAlpha(Math.max(0.04, ((dot.y - rig.steamEndY) / span) * 0.6));
      }
    }
  }

  private createTablePlaques(): void {
    const oppBg = this.add.rectangle(180, 146, 288, 52, 0x24140e, 0.92).setDepth(12);
    oppBg.setStrokeStyle(3, 0x7d5622);
    this.oppPlaqueText = this.add
      .text(180, 146, 'Asiento vacío', {
        fontFamily: 'monospace',
        fontSize: '26px',
        color: PALETTE.amberCore
      })
      .setOrigin(0.5)
      .setDepth(13);

    const localBg = this.add.rectangle(180, 914, 288, 52, 0x24140e, 0.92).setDepth(12);
    localBg.setStrokeStyle(3, 0x7d5622);
    this.localPlaqueText = this.add
      .text(180, 914, 'Vos', {
        fontFamily: 'monospace',
        fontSize: '26px',
        color: PALETTE.amberCore
      })
      .setOrigin(0.5)
      .setDepth(13);
  }

  private createPaddles(): void {
    this.oppYesShadow = this.add
      .ellipse(716, 324, 148, 86, 0x120805, 0.24)
      .setDepth(9)
      .setVisible(false);
    this.oppNoShadow = this.add
      .ellipse(1204, 324, 148, 86, 0x120805, 0.24)
      .setDepth(9)
      .setVisible(false);
    this.oppYes = this.add
      .image(716, 256, 'paddle_yes_top')
      .setDepth(10)
      .setVisible(false);
    this.oppNo = this.add
      .image(1204, 256, 'paddle_no_top')
      .setDepth(10)
      .setVisible(false);

    this.localYesShadow = this.add
      .ellipse(716, 756, 148, 86, 0x120805, 0.24)
      .setDepth(9)
      .setVisible(false);
    this.localNoShadow = this.add
      .ellipse(1204, 756, 148, 86, 0x120805, 0.24)
      .setDepth(9)
      .setVisible(false);
    this.localYes = this.add
      .image(716, 824, 'paddle_yes')
      .setDepth(10)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);
    this.localNo = this.add
      .image(1204, 824, 'paddle_no')
      .setDepth(10)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    this.localYes.on('pointerover', () => {
      if (this.canLocalPickPaddle()) {
        this.localYes.setTint(0xe8ffe6);
      }
    });
    this.localYes.on('pointerout', () => this.localYes.clearTint());
    this.localYes.on('pointerdown', () => {
      if (this.canLocalPickPaddle()) {
        this.bridge.client.choosePaddle('yes');
      } else {
        this.bridge.onNotice('Esperá tu turno.');
      }
    });

    this.localNo.on('pointerover', () => {
      if (this.canLocalPickPaddle()) {
        this.localNo.setTint(0xffe6e3);
      }
    });
    this.localNo.on('pointerout', () => this.localNo.clearTint());
    this.localNo.on('pointerdown', () => {
      if (this.canLocalPickPaddle()) {
        this.bridge.client.choosePaddle('no');
      } else {
        this.bridge.onNotice('Esperá tu turno.');
      }
    });
  }

  private createDrinkRig(isLocal: boolean): DrinkRig {
    const mugBaseY = isLocal ? 816 : 268;
    const mateBaseY = isLocal ? 796 : 286;
    const termoBaseX = 1846;
    const termoBaseY = isLocal ? 668 : 234;
    const yerbaBaseX = 1796;
    const yerbaBaseY = isLocal ? 846 : 368;
    const steamStartY = isLocal ? 726 : 216;
    const steamEndY = isLocal ? 630 : 120;

    const mugShadow = this.add
      .ellipse(1708, mugBaseY + 32, 192, 128, 0x120805, 0.45)
      .setDepth(14)
      .setVisible(false);
    const mug = this.add
      .image(1712, mugBaseY, 'prop_mug_3')
      .setDepth(15)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    const carafe = this.add
      .image(1836, mugBaseY - 118, 'prop_carafe')
      .setDepth(19)
      .setAlpha(0)
      .setVisible(false);
    const coffeeStream = this.add
      .image(1723, mugBaseY - 101, 'coffee_stream')
      .setOrigin(0.68, 0)
      .setDepth(17)
      .setAlpha(0)
      .setVisible(false);

    const mateShadow = this.add
      .ellipse(1654, mateBaseY + 86, 160, 76, 0x120805, 0.48)
      .setDepth(14)
      .setVisible(false);
    const mate = this.add
      .image(1654, mateBaseY, 'prop_mate_0')
      .setDepth(15)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    const termoShadow = this.add
      .ellipse(termoBaseX, termoBaseY + 126, 134, 60, 0x120805, 0.48)
      .setDepth(14)
      .setVisible(false);
    const termo = this.add
      .image(termoBaseX, termoBaseY, 'prop_termo')
      .setDepth(16)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    const yerbaShadow = this.add
      .ellipse(yerbaBaseX, yerbaBaseY + 104, 132, 48, 0x120805, 0.48)
      .setDepth(14)
      .setVisible(false);
    const yerba = this.add
      .image(yerbaBaseX, yerbaBaseY, 'prop_yerba')
      .setDepth(18)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    const waterStream = this.add
      .image(1657, mateBaseY - 151, 'water_stream')
      .setOrigin(0.5, 0)
      .setDepth(15.5)
      .setAlpha(0)
      .setVisible(false);
    const yerbaStream = this.add
      .image(1654, mateBaseY - 152, 'yerba_stream')
      .setOrigin(0.5, 0)
      .setDepth(15.5)
      .setAlpha(0)
      .setVisible(false);

    const steamDots: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < 3; i++) {
      const dot = this.add
        .image(1704, steamStartY - i * 28, 'steam_puff')
        .setDepth(19)
        .setAlpha(0.5)
        .setVisible(false);
      steamDots.push(dot);
    }

    if (isLocal) {
      mug.on('pointerdown', () => this.bridge.client.sipMug());
      mate.on('pointerdown', () => this.bridge.client.sipMate());
      termo.on('pointerdown', () => this.bridge.client.cebarMate());
      yerba.on('pointerdown', () => this.bridge.client.pourYerba());
    } else {
      mug.on('pointerdown', () => this.bridge.onNotice('Esa taza no es tuya.'));
      mate.on('pointerdown', () => this.bridge.onNotice('Ese mate no es tuyo.'));
      termo.on('pointerdown', () => this.bridge.onNotice('Ese mate no es tuyo.'));
      yerba.on('pointerdown', () => this.bridge.onNotice('Ese mate no es tuyo.'));
    }

    return {
      mugShadow,
      mug,
      carafe,
      coffeeStream,
      mateShadow,
      mate,
      termoShadow,
      termo,
      yerbaShadow,
      yerba,
      waterStream,
      yerbaStream,
      steamDots,
      pouringCoffeeActive: false,
      pouringWaterActive: false,
      mugBaseY,
      mateBaseY,
      termoBaseX,
      termoBaseY,
      yerbaBaseX,
      yerbaBaseY,
      steamX: 1704,
      steamStartY,
      steamEndY
    };
  }

  private createProps(): void {
    this.add.ellipse(180, 616, 172, 80, 0x120805, 0.25).setDepth(14);
    this.add.ellipse(204, 608, 140, 72, 0x120805, 0.55).setDepth(14);

    this.lampSprite = this.add
      .image(212, 496, 'prop_lamp_on')
      .setFlipX(true)
      .setDepth(15)
      .setInteractive({ useHandCursor: true });
    this.lampSprite.on('pointerdown', () => this.bridge.client.triggerProp('lamp'));

    this.lampChain = this.add
      .image(180, 474, 'lamp_pull_chain')
      .setOrigin(0.5, 0)
      .setFlipX(true)
      .setDepth(16)
      .setInteractive({ useHandCursor: true });
    this.lampChain.on('pointerdown', () => this.bridge.client.triggerProp('lamp'));

    this.oppDrink = this.createDrinkRig(false);

    this.add.ellipse(1484, 572, 148, 84, 0x120805, 0.45).setDepth(14);
    this.bellSprite = this.add
      .image(1488, 540, 'prop_bell')
      .setDepth(15)
      .setInteractive({ useHandCursor: true });
    this.bellSprite.on('pointerdown', () => this.bridge.client.triggerProp('bell'));

    this.localDrink = this.createDrinkRig(true);
  }

  private createPaper(): void {
    this.paperBack = this.add
      .image(960, 632, 'paper_back')
      .setDepth(20)
      .setVisible(false)
      .setInteractive({ useHandCursor: true });

    this.paperBack.on('pointerdown', () => {
      const state = this.latestState;
      const mySeat = this.localSeat ?? this.bridge.client.getSeat();
      if (state && mySeat && state.phase === 'passed_answering' && state.paper.holderSeat === mySeat) {
        this.bridge.onOpenNote();
      }
    });

    this.paperFront = this.add.image(960, 540, 'paper_front').setDepth(21).setVisible(false);

    this.paperOwnerLabel = this.add
      .text(960, 404, '', {
        fontFamily: 'monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: PALETTE.inkMuted
      })
      .setOrigin(0.5, 0.5)
      .setDepth(22)
      .setVisible(false);

    this.paperNoteText = this.add
      .text(960, 556, '', {
        fontFamily: 'monospace',
        fontSize: '30px',
        color: PALETTE.inkText,
        wordWrap: { width: 472, useAdvancedWrap: true },
        align: 'center'
      })
      .setOrigin(0.5, 0.5)
      .setDepth(22)
      .setVisible(false);

    this.paperCompose = this.add.image(960, 648, 'paper_compose').setDepth(20).setVisible(false);
  }

  private createArms(): void {
    this.oppLeftArm = this.add
      .image(408, -56, 'arm_female_plain')
      .setOrigin(0.5, 0)
      .setScale(0.85)
      .setFlipX(true)
      .setFlipY(true)
      .setAngle(-15)
      .setDepth(25)
      .setVisible(false);
    this.oppRightArm = this.add
      .image(1512, -56, 'arm_female_bracelet')
      .setOrigin(0.5, 0)
      .setScale(0.85)
      .setFlipX(false)
      .setFlipY(true)
      .setAngle(15)
      .setDepth(25)
      .setVisible(false);

    this.localLeftArm = this.add
      .image(408, 1136, 'arm_male')
      .setOrigin(0.5, 1)
      .setScale(0.85)
      .setFlipX(true)
      .setFlipY(false)
      .setAngle(15)
      .setDepth(25)
      .setVisible(false);
    this.localRightArm = this.add
      .image(1512, 1136, 'arm_male')
      .setOrigin(0.5, 1)
      .setScale(0.85)
      .setFlipX(false)
      .setFlipY(false)
      .setAngle(-15)
      .setDepth(25)
      .setVisible(false);

    const makeCap = (originY: number, flipX: boolean, flipY: boolean) =>
      this.add
        .image(0, 0, 'arm_male_grip_cap')
        .setOrigin(0.5, originY)
        .setScale(0.82)
        .setFlipX(flipX)
        .setFlipY(flipY)
        .setDepth(25)
        .setVisible(false);

    this.oppLeftGripCap = makeCap(0, true, true);
    this.oppRightGripCap = makeCap(0, false, true);
    this.localLeftGripCap = makeCap(1, true, false);
    this.localRightGripCap = makeCap(1, false, false);
  }

  private animateLampPull(): void {
    this.bridge.audio.playLampPull();
    this.tweens.killTweensOf(this.lampChain);
    this.tweens.killTweensOf(this.lampSprite);

    this.lampChain.setPosition(180, 474).setScale(1).setAngle(0);
    this.lampSprite.setPosition(212, 496).setAngle(0);

    this.tweens.add({
      targets: this.lampChain,
      y: 490,
      scaleY: 1.2,
      duration: 85,
      ease: 'Quad.Out',
      yoyo: true,
      onComplete: () => {
        this.tweens.add({
          targets: this.lampChain,
          angle: 7,
          duration: 100,
          ease: 'Sine.Out',
          onComplete: () => {
            this.tweens.add({
              targets: this.lampChain,
              angle: -4,
              duration: 110,
              ease: 'Sine.InOut',
              onComplete: () => {
                this.tweens.add({
                  targets: this.lampChain,
                  angle: 0,
                  duration: 110,
                  ease: 'Sine.Out'
                });
              }
            });
          }
        });
      }
    });

    this.tweens.add({
      targets: this.lampSprite,
      y: 500,
      angle: -1.4,
      duration: 85,
      ease: 'Quad.Out',
      yoyo: true
    });
  }

  private animateYerbaPour(rig: DrinkRig, cueY: number): void {
    this.tweens.killTweensOf(rig.yerba);
    this.tweens.killTweensOf(rig.yerbaStream);
    rig.yerba.setPosition(rig.yerbaBaseX, rig.yerbaBaseY).setAngle(0);
    rig.yerbaStream
      .setVisible(true)
      .setAlpha(0)
      .setScale(1, 0.78)
      .setPosition(1654, rig.mateBaseY - 152);

    this.tweens.add({
      targets: rig.yerba,
      x: 1756,
      y: rig.mateBaseY - 118,
      angle: -42,
      duration: 210,
      ease: 'Quad.Out',
      onComplete: () => {
        rig.yerbaStream.setAlpha(0.95);
        this.tweens.add({
          targets: rig.yerbaStream,
          y: rig.mateBaseY - 118,
          alpha: 0.25,
          duration: 380,
          onComplete: () => {
            rig.yerbaStream.setVisible(false);
            this.tweens.add({
              targets: rig.yerba,
              x: rig.yerbaBaseX,
              y: rig.yerbaBaseY,
              angle: 0,
              duration: 220,
              ease: 'Quad.InOut'
            });
          }
        });
      }
    });
    this.spawnFloatingCue(1654, cueY, '*poniendo yerba*');
  }

  private setCoffeePourVisible(rig: DrinkRig, pouring: boolean): void {
    if (pouring === rig.pouringCoffeeActive) {
      return;
    }
    rig.pouringCoffeeActive = pouring;
    this.tweens.killTweensOf(rig.carafe);
    this.tweens.killTweensOf(rig.coffeeStream);

    if (pouring) {
      rig.carafe.setVisible(true).setPosition(1842, rig.mugBaseY - 114).setAlpha(0).setAngle(0);
      rig.coffeeStream.setVisible(false).setPosition(1723, rig.mugBaseY - 101).setScale(1, 1);
      this.tweens.add({
        targets: rig.carafe,
        x: 1790,
        y: rig.mugBaseY - 96,
        angle: -40,
        alpha: 1,
        duration: 220,
        ease: 'Quad.Out',
        onComplete: () => {
          if (!rig.pouringCoffeeActive || !this.sys.isActive()) {
            return;
          }
          rig.coffeeStream.setVisible(true).setAlpha(0.95).setScale(1, 1);
          this.tweens.add({
            targets: rig.coffeeStream,
            scaleY: 1.05,
            yoyo: true,
            repeat: -1,
            duration: 180
          });
        }
      });
      return;
    }

    rig.coffeeStream.setVisible(false);
    this.tweens.add({
      targets: rig.carafe,
      x: 1864,
      angle: 0,
      alpha: 0,
      duration: 220,
      onComplete: () => {
        if (!rig.pouringCoffeeActive) {
          rig.carafe.setVisible(false);
        }
      }
    });
  }

  private setMateCebarVisible(rig: DrinkRig, cebando: boolean): void {
    if (cebando === rig.pouringWaterActive) {
      return;
    }
    rig.pouringWaterActive = cebando;
    this.tweens.killTweensOf(rig.termo);
    this.tweens.killTweensOf(rig.waterStream);

    if (cebando) {
      rig.waterStream.setVisible(false).setPosition(1657, rig.mateBaseY - 151).setScale(1, 1);
      this.tweens.add({
        targets: rig.termo,
        x: 1772,
        y: rig.mateBaseY - 104,
        angle: -44,
        duration: 220,
        ease: 'Quad.Out',
        onComplete: () => {
          if (!rig.pouringWaterActive || !this.sys.isActive()) {
            return;
          }
          rig.waterStream.setVisible(true).setAlpha(0.94).setScale(1, 1);
          this.tweens.add({
            targets: rig.waterStream,
            scaleY: 1.04,
            yoyo: true,
            repeat: -1,
            duration: 160
          });
        }
      });
      return;
    }

    rig.waterStream.setVisible(false);
    this.tweens.add({
      targets: rig.termo,
      x: rig.termoBaseX,
      y: rig.termoBaseY,
      angle: 0,
      duration: 240,
      ease: 'Quad.InOut'
    });
  }

  private animateHeartFromPalms(fromLocal: boolean): void {
    if (this.activeHeart) {
      this.tweens.killTweensOf(this.activeHeart);
      this.activeHeart.destroy();
      this.activeHeart = undefined;
    }
    const palmY = fromLocal ? 740 : 340;
    const launchY = fromLocal ? 690 : 390;
    const endY = fromLocal ? 270 : 810;
    const heart = this.add.image(960, palmY, 'heart_prop').setDepth(35).setScale(0.25).setAlpha(0);
    this.activeHeart = heart;

    this.tweens.chain({
      targets: heart,
      tweens: [
        { scale: 0.85, alpha: 1, duration: 280, ease: 'Back.Out' },
        { y: launchY, scale: 0.95, duration: 240, ease: 'Sine.Out' },
        { y: endY, scale: 1.05, duration: 880, ease: 'Sine.InOut' },
        { scale: 1.28, alpha: 0, duration: 360 }
      ],
      onComplete: () => {
        heart.destroy();
        if (this.activeHeart === heart) {
          this.activeHeart = undefined;
        }
      }
    });
    this.spawnFloatingCue(960, fromLocal ? 670 : 410, '♥');
  }

  private clearSeatCat(seat: SeatRole): void {
    const rig = this.catRigs[seat];
    rig.midAir = false;
    rig.variant = null;
    if (rig.tween && !rig.tween.isDestroyed()) {
      rig.tween.destroy();
    }
    rig.tween = undefined;
    if (rig.sprite) {
      this.tweens.killTweensOf(rig.sprite);
      rig.sprite.destroy();
      rig.sprite = undefined;
    }
    if (rig.shadow) {
      this.tweens.killTweensOf(rig.shadow);
      rig.shadow.destroy();
      rig.shadow = undefined;
    }
  }

  private clearAllCats(): void {
    this.clearSeatCat('host');
    this.clearSeatCat('guest');
  }

  private bindCatInteraction(cat: Phaser.GameObjects.Image, targetSeat: SeatRole, restY: number): void {
    cat.setData('restY', restY);
    cat.setInteractive({ useHandCursor: true });
    cat.on('pointerdown', () => {
      this.bridge.audio.unlock();
      this.bridge.client.petCat(targetSeat);
    });
  }

  private placeSittingCat(seat: SeatRole, catIndex: number, isLocalSpot: boolean): void {
    this.clearSeatCat(seat);
    const rig = this.catRigs[seat];
    const x = 200;
    const y = isLocalSpot ? 772 : 268;
    rig.shadow = this.add.ellipse(x, y + 24, 92, 44, 0x120805, 0.35).setDepth(15);
    rig.sprite = this.add
      .image(x, y, `cat_${catIndex}`)
      .setDepth(17)
      .setAngle(isLocalSpot ? -6 : 6);
    this.bindCatInteraction(rig.sprite, seat, y);
    rig.variant = catIndex;
    rig.midAir = false;
  }

  private syncPersistentCats(state: TableState, mySeat: SeatRole): void {
    for (const seat of ['host', 'guest'] as const) {
      const variant = state.cats[seat];
      const rig = this.catRigs[seat];
      if (variant === null) {
        if (rig.sprite || rig.shadow || rig.midAir) {
          this.clearSeatCat(seat);
        }
        continue;
      }
      if (rig.midAir) {
        continue;
      }
      if (rig.sprite && rig.variant === variant) {
        continue;
      }
      this.placeSittingCat(seat, variant, seat === mySeat);
    }
  }

  private animateCatPet(targetSeat: SeatRole): void {
    this.bridge.audio.playCatMeow('pet');
    const rig = this.catRigs[targetSeat];
    const cat = rig.sprite;
    if (!cat || !cat.scene || rig.midAir) {
      return;
    }
    const restY = typeof cat.getData('restY') === 'number' ? (cat.getData('restY') as number) : cat.y;
    this.tweens.killTweensOf(cat);
    cat.setY(restY).setScale(1, 1);
    this.tweens.add({
      targets: cat,
      scaleX: 1.26,
      scaleY: 0.74,
      duration: 145,
      ease: 'Quad.Out',
      yoyo: true,
      onComplete: () => {
        if (cat.scene) {
          cat.setY(restY).setScale(1, 1);
        }
      }
    });
    this.spawnFloatingCue(cat.x, restY - 68, '*prrr*');
  }

  private animateCatThrow(fromLocal: boolean, catIndex: number, landingSeat: SeatRole): void {
    this.clearSeatCat(landingSeat);
    const rig = this.catRigs[landingSeat];

    this.bridge.audio.playCatMeow('throw');

    const startX = 960;
    const startY = fromLocal ? 1130 : -50;
    const endX = 200;
    const endY = fromLocal ? 268 : 772;
    const ctrlX = 620;
    const ctrlY = fromLocal ? 480 : 560;

    rig.variant = catIndex;
    rig.midAir = true;
    const shadow = this.add.ellipse(startX, startY + 24, 92, 44, 0x120805, 0.35).setDepth(18);
    const cat = this.add.image(startX, startY, `cat_${catIndex}`).setDepth(32);

    rig.sprite = cat;
    rig.shadow = shadow;

    rig.tween = this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 560,
      ease: 'Sine.InOut',
      onUpdate: (tw) => {
        if (!cat.scene || !shadow.scene) {
          return;
        }
        const t = tw.getValue() ?? 0;
        const inv = 1 - t;
        const x = inv * inv * startX + 2 * inv * t * ctrlX + t * t * endX;
        const y = inv * inv * startY + 2 * inv * t * ctrlY + t * t * endY;
        const arc = Math.sin(t * Math.PI);
        cat.setPosition(x, y);
        cat.setScale(1 + arc * 0.28);
        cat.setAngle(arc * (fromLocal ? -14 : 14));

        const sx = inv * inv * startX + 2 * inv * t * 460 + t * t * endX;
        const sy = inv * inv * (startY + 24) + 2 * inv * t * 540 + t * t * (endY + 24);
        shadow.setPosition(sx, sy);
        shadow.setAlpha(0.35 - arc * 0.17);
      },
      onComplete: () => {
        rig.tween = undefined;
        if (!cat.scene || this.latestState?.cats[landingSeat] === null) {
          this.clearSeatCat(landingSeat);
          return;
        }
        cat.setDepth(17).setAngle(fromLocal ? 6 : -6);
        shadow.setDepth(15).setAlpha(0.35);
        rig.midAir = false;
        this.bindCatInteraction(cat, landingSeat, endY);
        this.tweens.add({
          targets: cat,
          scaleX: 1.2,
          scaleY: 0.8,
          duration: 65,
          yoyo: true,
          onComplete: () => {
            if (!cat.scene || this.latestState?.cats[landingSeat] === null) {
              this.clearSeatCat(landingSeat);
              return;
            }
            this.tweens.add({
              targets: cat,
              y: endY - 36,
              scaleX: 0.94,
              scaleY: 1.08,
              duration: 140,
              ease: 'Quad.Out',
              yoyo: true,
              onComplete: () => {
                if (!cat.scene || this.latestState?.cats[landingSeat] === null) {
                  this.clearSeatCat(landingSeat);
                  return;
                }
                this.tweens.add({
                  targets: cat,
                  y: endY - 14,
                  duration: 95,
                  ease: 'Quad.Out',
                  yoyo: true,
                  onComplete: () => {
                    if (!cat.scene || this.latestState?.cats[landingSeat] === null) {
                      this.clearSeatCat(landingSeat);
                      return;
                    }
                    cat.setScale(1).setY(endY).setAngle(fromLocal ? 6 : -6);
                    this.spawnFloatingCue(endX, endY - 68, '¡Miau!');
                  }
                });
              }
            });
          }
        });
      }
    });
  }

  private canLocalPickPaddle(): boolean {
    const state = this.latestState;
    const mySeat = this.localSeat ?? this.bridge.client.getSeat();
    if (!state || !mySeat) {
      return false;
    }
    if (!state.players.host.connected || !state.players.guest.connected) {
      return false;
    }
    if ((state.phase === 'answering' || state.phase === 'deciding_pass') && mySeat === state.starterSeat) {
      return true;
    }
    return state.phase === 'passed_answering' && mySeat === state.paper.holderSeat;
  }

  private updateLampVisual(lampOn: boolean): void {
    this.lampSprite.setTexture(lampOn ? 'prop_lamp_on' : 'prop_lamp_off');
    this.lampGlow.setVisible(lampOn);
    this.lampGlowNear.setVisible(lampOn);
  }

  private resolveMateTexture(player: PlayerProfile): string {
    if (player.mateStage === 'empty') {
      return 'prop_mate_0';
    }
    if (player.mateStage === 'washed') {
      return 'prop_mate_washed';
    }
    if (player.mateStage === 'dry_yerba' || player.mateWaterLevel === 0) {
      return 'prop_mate_1';
    }
    if (player.mateWaterLevel < 3) {
      return 'prop_mate_2';
    }
    return 'prop_mate_3';
  }

  private updateDrinkRig(rig: DrinkRig, player: PlayerProfile): void {
    const isCoffee = player.connected && player.drinkStyle === 'coffee';
    const isMate = player.connected && player.drinkStyle === 'mate';

    rig.mug.setVisible(isCoffee).setTexture(`prop_mug_${player.coffeeLevel}`);
    rig.mugShadow.setVisible(isCoffee);
    this.setCoffeePourVisible(rig, isCoffee && player.coffeeRefilling);

    rig.mate.setVisible(isMate).setTexture(this.resolveMateTexture(player));
    rig.mateShadow.setVisible(isMate);
    rig.termo.setVisible(isMate);
    rig.termoShadow.setVisible(isMate);
    rig.yerba.setVisible(isMate);
    rig.yerbaShadow.setVisible(isMate);
    this.setMateCebarVisible(rig, isMate && player.mateCebando);

    const hasCoffeeSteam = isCoffee && (player.coffeeLevel > 0 || player.coffeeRefilling);
    const hasMateSteam = isMate && (player.mateWaterLevel > 0 || player.mateCebando);
    rig.steamX = isMate ? 1652 : 1704;
    for (const dot of rig.steamDots) {
      dot.setVisible(hasCoffeeSteam || hasMateSteam);
    }
  }

  private armKey(
    style: ArmStyle,
    isLeft: boolean,
    variant:
      | 'rest'
      | 'palm'
      | 'wiggle_a'
      | 'wiggle_b'
      | 'grip'
      | 'clap'
      | 'highfive'
      | 'write' = 'rest'
  ): string {
    const base =
      style === 'male' ? 'arm_male' : isLeft ? 'arm_female_bracelet' : 'arm_female_plain';
    return variant === 'rest' ? base : `${base}_${variant}`;
  }

  private getSeatArmStyle(isLocal: boolean): ArmStyle | null {
    const mySeat = this.localSeat ?? this.bridge.client.getSeat() ?? 'host';
    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    return this.latestState?.players[isLocal ? mySeat : oppSeat].armStyle ?? null;
  }

  private getPaddlePose(
    isLocal: boolean,
    isYes: boolean,
    held: boolean
  ): {
    x: number;
    y: number;
    angle: number;
    scale: number;
    depth: number;
    shadowX: number;
    shadowY: number;
    shadowScale: number;
    shadowAlpha: number;
  } {
    if (!held) {
      const restX = isYes ? 716 : 1204;
      const restY = isLocal ? 824 : 256;
      return {
        x: restX,
        y: restY,
        angle: 0,
        scale: 1,
        depth: 10,
        shadowX: restX,
        shadowY: restY + (isLocal ? -68 : 68),
        shadowScale: 1,
        shadowAlpha: 0.24
      };
    }

    const liftedX = isYes ? 548 : 1372;
    const liftedY = isLocal ? 656 : 424;
    const angle = isLocal ? (isYes ? 7 : -7) : isYes ? -7 : 7;
    return {
      x: liftedX,
      y: liftedY,
      angle,
      scale: 1.12,
      depth: 24,
      shadowX: liftedX + (isYes ? 18 : -18),
      shadowY: liftedY + (isLocal ? -36 : 36),
      shadowScale: 1.05,
      shadowAlpha: 0.44
    };
  }

  private getArmRestPose(
    isLocal: boolean,
    isLeft: boolean,
    choice: PaddleChoice | null,
    style: ArmStyle | null = this.getSeatArmStyle(isLocal)
  ): { x: number; y: number; angle: number; scale: number; variant: 'rest' | 'grip' } {
    const isGrip = (isLeft && choice === 'yes') || (!isLeft && choice === 'no');
    if (!isGrip) {
      return {
        x: isLeft ? 408 : 1512,
        y: isLocal ? 1136 : -56,
        angle: isLocal ? (isLeft ? 15 : -15) : isLeft ? -15 : 15,
        scale: 0.85,
        variant: 'rest'
      };
    }

    const paddlePose = this.getPaddlePose(isLocal, isLeft, true);
    const angRad = (paddlePose.angle * Math.PI) / 180;
    const handleDist = isLocal ? 102 : -102;
    const targetX = paddlePose.x - handleDist * Math.sin(angRad);
    const targetY = paddlePose.y + handleDist * Math.cos(angRad);
    const scale = 0.82;
    const isMale = style === 'male';
    const dxLocal = (isMale ? 108 - 119.5 : 89 - 91.5) * (isLeft ? -1 : 1);
    const dyLocal = (isMale ? 146 - 588 : 155 - 578) * (isLocal ? 1 : -1);
    const wx = scale * (dxLocal * Math.cos(angRad) - dyLocal * Math.sin(angRad));
    const wy = scale * (dxLocal * Math.sin(angRad) + dyLocal * Math.cos(angRad));

    return {
      x: Math.round(targetX - wx),
      y: Math.round(targetY - wy),
      angle: paddlePose.angle,
      scale,
      variant: 'grip'
    };
  }

  private syncArmGripLayers(): void {
    const pairs: Array<[Phaser.GameObjects.Image, Phaser.GameObjects.Image]> = [
      [this.localLeftArm, this.localLeftGripCap],
      [this.localRightArm, this.localRightGripCap],
      [this.oppLeftArm, this.oppLeftGripCap],
      [this.oppRightArm, this.oppRightGripCap]
    ];
    for (const [arm, cap] of pairs) {
      if (arm.visible && arm.texture.key.endsWith('_grip')) {
        const capKey = arm.texture.key.startsWith('arm_male')
          ? 'arm_male_grip_cap'
          : 'arm_female_grip_cap';
        arm.setDepth(23);
        cap
          .setTexture(capKey)
          .setPosition(arm.x, arm.y)
          .setAngle(arm.angle)
          .setScale(arm.scaleX, arm.scaleY)
          .setDepth(25)
          .setVisible(true);
      } else {
        if (arm.depth === 23) {
          arm.setDepth(25);
        }
        cap.setVisible(false);
      }
    }
  }

  private getLocalAndOppVisibility() {
    const state = this.latestState;
    const mySeat = this.localSeat ?? this.bridge.client.getSeat() ?? 'host';
    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    if (!state) {
      const empty = { showYes: false, showNo: false, effectiveChoice: null as PaddleChoice | null };
      return { local: empty, opp: empty };
    }
    return {
      local: getSeatPaddleVisibility(state, mySeat, mySeat),
      opp: getSeatPaddleVisibility(state, mySeat, oppSeat)
    };
  }

  private restoreSeatArm(isLocal: boolean, isLeft: boolean, forceNeutral = false): void {
    const mySeat = this.localSeat ?? this.bridge.client.getSeat() ?? 'host';
    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    const seatState = this.latestState?.players[isLocal ? mySeat : oppSeat];
    const vis = this.getLocalAndOppVisibility();
    const choice = forceNeutral ? null : (isLocal ? vis.local.effectiveChoice : vis.opp.effectiveChoice);
    const pose = this.getArmRestPose(isLocal, isLeft, choice, seatState?.armStyle ?? null);
    const arm = isLocal
      ? isLeft
        ? this.localLeftArm
        : this.localRightArm
      : isLeft
        ? this.oppLeftArm
        : this.oppRightArm;
    if (seatState?.armStyle) {
      arm.setTexture(this.armKey(seatState.armStyle, isLeft, pose.variant));
    }
    arm.setScale(pose.scale).setPosition(pose.x, pose.y).setAngle(pose.angle).setDepth(25);
    this.syncArmGripLayers();
  }

  private animatePaddleAndShadow(
    paddle: Phaser.GameObjects.Image,
    shadow: Phaser.GameObjects.Ellipse,
    pose: ReturnType<TableScene['getPaddlePose']>,
    alpha = 1
  ): void {
    paddle.setDepth(pose.depth);
    this.tweens.killTweensOf(paddle);
    this.tweens.add({
      targets: paddle,
      x: pose.x,
      y: pose.y,
      angle: pose.angle,
      scaleX: pose.scale,
      scaleY: pose.scale,
      alpha,
      duration: 180,
      ease: 'Quad.Out'
    });
    this.tweens.killTweensOf(shadow);
    this.tweens.add({
      targets: shadow,
      x: pose.shadowX,
      y: pose.shadowY,
      scale: pose.shadowScale,
      alpha: pose.shadowAlpha,
      duration: 180,
      ease: 'Quad.Out'
    });
  }

  private syncPaddleSlot(
    paddle: Phaser.GameObjects.Image,
    shadow: Phaser.GameObjects.Ellipse,
    visible: boolean,
    isLocal: boolean,
    isYes: boolean,
    lifted: boolean,
    alpha = 1
  ): void {
    const restPose = this.getPaddlePose(isLocal, isYes, false);
    if (!visible) {
      this.tweens.killTweensOf(paddle);
      this.tweens.killTweensOf(shadow);
      paddle
        .setVisible(false)
        .clearTint()
        .setPosition(restPose.x, restPose.y)
        .setAngle(restPose.angle)
        .setScale(restPose.scale)
        .setDepth(restPose.depth)
        .setAlpha(1);
      shadow
        .setVisible(false)
        .setPosition(restPose.shadowX, restPose.shadowY)
        .setScale(restPose.shadowScale)
        .setAlpha(restPose.shadowAlpha);
      return;
    }

    const pose = this.getPaddlePose(isLocal, isYes, lifted);
    if (!paddle.visible) {
      if (!isLocal) {
        paddle.setTexture(isYes ? 'paddle_yes_top' : 'paddle_no_top');
      }
      paddle
        .setVisible(true)
        .setAlpha(0)
        .setPosition(restPose.x, restPose.y + (isLocal ? 28 : -28))
        .setAngle(0)
        .setScale(restPose.scale);
      shadow
        .setVisible(true)
        .setAlpha(0)
        .setPosition(restPose.shadowX, restPose.shadowY)
        .setScale(restPose.shadowScale);
    }

    this.animatePaddleAndShadow(paddle, shadow, pose, alpha);
  }

  private dropSeatPaddlesForGesture(isLocal: boolean): void {
    const vis = this.getLocalAndOppVisibility();
    const seatVis = isLocal ? vis.local : vis.opp;
    const yesPaddle = isLocal ? this.localYes : this.oppYes;
    const noPaddle = isLocal ? this.localNo : this.oppNo;
    const yesShadow = isLocal ? this.localYesShadow : this.oppYesShadow;
    const noShadow = isLocal ? this.localNoShadow : this.oppNoShadow;
    this.syncPaddleSlot(yesPaddle, yesShadow, seatVis.showYes, isLocal, true, false);
    this.syncPaddleSlot(noPaddle, noShadow, seatVis.showNo, isLocal, false, false);
  }

  private restoreSeatPaddles(isLocal: boolean): void {
    const vis = this.getLocalAndOppVisibility();
    const seatVis = isLocal ? vis.local : vis.opp;
    const yesPaddle = isLocal ? this.localYes : this.oppYes;
    const noPaddle = isLocal ? this.localNo : this.oppNo;
    const yesShadow = isLocal ? this.localYesShadow : this.oppYesShadow;
    const noShadow = isLocal ? this.localNoShadow : this.oppNoShadow;
    const phase = this.latestState?.phase;
    const yesAlpha = isLocal && seatVis.effectiveChoice === 'no' && phase !== 'round_complete' ? 0.68 : 1;
    const noAlpha = isLocal && seatVis.effectiveChoice === 'yes' && phase !== 'round_complete' ? 0.68 : 1;
    this.syncPaddleSlot(
      yesPaddle,
      yesShadow,
      seatVis.showYes,
      isLocal,
      true,
      seatVis.effectiveChoice === 'yes',
      yesAlpha
    );
    this.syncPaddleSlot(
      noPaddle,
      noShadow,
      seatVis.showNo,
      isLocal,
      false,
      seatVis.effectiveChoice === 'no',
      noAlpha
    );
  }

  private updateSeatPresence(
    localStyle: ArmStyle | null,
    localChoice: PaddleChoice | null,
    oppConnected: boolean,
    oppStyle: ArmStyle | null,
    oppChoice: PaddleChoice | null
  ): void {
    const mySeat = this.localSeat ?? this.bridge.client.getSeat() ?? 'host';
    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    const state = this.latestState;
    const localComposing = state?.phase === 'deciding_pass' && state.players[mySeat].noteCompose !== 'idle';
    const oppComposing =
      oppConnected && state?.phase === 'deciding_pass' && state.players[oppSeat].noteCompose !== 'idle';

    const showLocal = localStyle !== null;
    this.localLeftArm.setVisible(showLocal);
    this.localRightArm.setVisible(showLocal);
    if (localStyle && !this.hasActiveSeatGesture(true)) {
      const leftVariant = this.getArmRestPose(true, true, localChoice, localStyle).variant;
      const rightVariant = localComposing
        ? 'write'
        : this.getArmRestPose(true, false, localChoice, localStyle).variant;
      this.localLeftArm.setTexture(this.armKey(localStyle, true, leftVariant));
      this.localRightArm.setTexture(this.armKey(localStyle, false, rightVariant));
    }

    const showOpp = oppConnected && oppStyle !== null;
    this.oppLeftArm.setVisible(showOpp);
    this.oppRightArm.setVisible(showOpp);
    if (oppStyle && !this.hasActiveSeatGesture(false)) {
      const leftVariant = this.getArmRestPose(false, true, oppChoice, oppStyle).variant;
      const rightVariant = oppComposing
        ? 'write'
        : this.getArmRestPose(false, false, oppChoice, oppStyle).variant;
      this.oppLeftArm.setTexture(this.armKey(oppStyle, true, leftVariant));
      this.oppRightArm.setTexture(this.armKey(oppStyle, false, rightVariant));
    }
    this.syncArmGripLayers();
  }

  private updatePaddlePositions(
    localChoice: PaddleChoice | null,
    oppChoice: PaddleChoice | null,
    oppConnected: boolean,
    phase: string,
    mySeat: SeatRole
  ): void {
    if (localChoice && localChoice !== this.prevLocalPaddle) {
      this.bridge.audio.playPaddleLift();
    }
    if (oppChoice && oppChoice !== this.prevOppPaddle) {
      this.bridge.audio.playPaddleLift();
    }
    if (this.prevPhase && this.prevPhase !== phase && phase === 'answering') {
      this.bridge.audio.playRoundReset();
    }

    const vis = this.getLocalAndOppVisibility();
    const localEffective = vis.local.effectiveChoice;
    const oppEffective = vis.opp.effectiveChoice;

    const localWriting =
      phase === 'deciding_pass' && this.latestState?.players[mySeat].noteCompose !== 'idle';
    const oppWriting =
      oppConnected &&
      phase === 'deciding_pass' &&
      this.latestState?.players[mySeat === 'host' ? 'guest' : 'host'].noteCompose !== 'idle';

    if (!this.hasActiveSeatGesture(true)) {
      const yesAlpha = localEffective === 'no' && phase !== 'round_complete' ? 0.68 : 1;
      const noAlpha = localEffective === 'yes' && phase !== 'round_complete' ? 0.68 : 1;
      this.syncPaddleSlot(
        this.localYes,
        this.localYesShadow,
        vis.local.showYes,
        true,
        true,
        localEffective === 'yes',
        yesAlpha
      );
      this.syncPaddleSlot(
        this.localNo,
        this.localNoShadow,
        vis.local.showNo,
        true,
        false,
        localEffective === 'no' && !localWriting,
        noAlpha
      );
    }

    if (!this.hasActiveSeatGesture(false)) {
      this.syncPaddleSlot(
        this.oppYes,
        this.oppYesShadow,
        vis.opp.showYes,
        false,
        true,
        oppEffective === 'yes'
      );
      this.syncPaddleSlot(
        this.oppNo,
        this.oppNoShadow,
        vis.opp.showNo,
        false,
        false,
        oppEffective === 'no' && !oppWriting
      );
    }

    if (localChoice !== this.prevLocalPaddle && this.hasActiveSeatGesture(true)) {
      this.clearSeatGesture(true);
    }
    if (!this.hasActiveSeatGesture(true)) {
      const leftPose = this.getArmRestPose(true, true, localEffective);
      this.tweenArm(this.localLeftArm, leftPose.x, leftPose.y, leftPose.angle, leftPose.scale);
      if (!localWriting) {
        const rightPose = this.getArmRestPose(true, false, localEffective);
        this.localRightArm.setDepth(25);
        this.tweenArm(
          this.localRightArm,
          rightPose.x,
          rightPose.y,
          rightPose.angle,
          rightPose.scale
        );
      }
    }

    if (oppConnected) {
      if (oppChoice !== this.prevOppPaddle && this.hasActiveSeatGesture(false)) {
        this.clearSeatGesture(false);
      }
      if (!this.hasActiveSeatGesture(false)) {
        const leftPose = this.getArmRestPose(false, true, oppEffective);
        this.tweenArm(this.oppLeftArm, leftPose.x, leftPose.y, leftPose.angle, leftPose.scale);
        if (!oppWriting) {
          const rightPose = this.getArmRestPose(false, false, oppEffective);
          this.oppRightArm.setDepth(25);
          this.tweenArm(
            this.oppRightArm,
            rightPose.x,
            rightPose.y,
            rightPose.angle,
            rightPose.scale
          );
        }
      }
    }
  }

  private updatePaperVisual(state: TableState, mySeat: SeatRole): void {
    const { phase, paper } = state;
    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    const localComposing = phase === 'deciding_pass' && state.players[mySeat].noteCompose !== 'idle';
    const oppComposing =
      phase === 'deciding_pass' &&
      state.players[oppSeat].connected &&
      state.players[oppSeat].noteCompose !== 'idle';

    if (localComposing || oppComposing) {
      this.paperCompose.setVisible(true).setPosition(960, localComposing ? 648 : 432);
    } else {
      this.paperCompose.setVisible(false);
    }

    if (phase === 'passed_answering' && paper.holderSeat) {
      const isHolderLocal = paper.holderSeat === mySeat;
      const targetY = isHolderLocal ? 632 : 448;
      const startY = isHolderLocal ? 448 : 632;

      this.paperFront.setVisible(false);
      this.paperNoteText.setVisible(false);

      if (this.prevPhase !== 'passed_answering') {
        this.bridge.audio.playPaperSlide();
        this.paperBack.setPosition(960, startY).setVisible(true);
        this.tweens.add({
          targets: this.paperBack,
          x: 960,
          y: targetY,
          duration: 380,
          ease: 'Cubic.Out'
        });
      } else {
        this.paperBack.setVisible(true).setPosition(960, targetY);
      }

      if (isHolderLocal) {
        this.paperOwnerLabel
          .setVisible(true)
          .setColor(PALETTE.amberCore)
          .setShadow(2, 2, PALETTE.woodShadow, 2, false, true)
          .setPosition(960, 766)
          .setText('Clic para leer la nota');
      } else {
        this.paperOwnerLabel.setVisible(false);
      }
      return;
    }

    if (phase === 'round_complete' && paper.revealedText) {
      this.paperBack.setVisible(false);
      this.paperFront.setVisible(true).setPosition(960, 540);
      const authorSeat = paper.authorSeat ?? paper.holderSeat;
      const authorName = authorSeat ? state.players[authorSeat].nickname || 'Jugador' : 'Jugador';
      this.paperOwnerLabel
        .setVisible(true)
        .setColor(PALETTE.inkMuted)
        .setShadow(0, 0, PALETTE.woodShadow, 0, false, false)
        .setPosition(960, 404)
        .setText(`Pregunta de ${authorName}`);
      this.paperNoteText.setVisible(true).setText(paper.revealedText);
      if (this.prevRevealedText !== paper.revealedText) {
        this.bridge.audio.playPaperFlip();
      }
      return;
    }

    this.paperBack.setVisible(false);
    this.paperFront.setVisible(false);
    this.paperNoteText.setVisible(false);
    this.paperOwnerLabel.setVisible(false).setPosition(960, 404);
  }

  private tweenArm(
    target: Phaser.GameObjects.Image,
    x: number,
    y: number,
    angle: number,
    scale = 0.85
  ): void {
    if (
      Math.abs(target.x - x) < 0.5 &&
      Math.abs(target.y - y) < 0.5 &&
      Math.abs(target.angle - angle) < 0.5 &&
      Math.abs(target.scaleX - scale) < 0.005
    ) {
      return;
    }
    this.tweens.killTweensOf(target);
    this.tweens.add({
      targets: target,
      x,
      y,
      angle,
      scaleX: scale,
      scaleY: scale,
      duration: 180,
      ease: 'Quad.Out'
    });
  }

  private spawnWoodRipple(x: number, y: number): void {
    const ripple = this.add.image(x, y, 'wood_ripple').setDepth(14).setScale(0.55).setAlpha(0.85);
    this.tweens.add({
      targets: ripple,
      scale: 1.4,
      alpha: 0,
      duration: 420,
      ease: 'Quad.Out',
      onComplete: () => ripple.destroy()
    });
  }

  private spawnClapBurst(x: number, y: number, flipY = false): void {
    const burst = this.add
      .image(x, y, 'clap_burst')
      .setDepth(28)
      .setFlipY(flipY)
      .setScale(0.65)
      .setAlpha(0.92);
    this.tweens.add({
      targets: burst,
      scale: 1.12,
      alpha: 0,
      duration: 240,
      ease: 'Quad.Out',
      onComplete: () => burst.destroy()
    });
  }

  private spawnFloatingCue(x: number, y: number, text: string): void {
    while (this.activeCues.length >= 4) {
      const oldest = this.activeCues.shift();
      if (oldest) {
        this.tweens.killTweensOf(oldest);
        oldest.destroy();
      }
    }
    const cue = this.add
      .text(x, y, text, {
        fontFamily: 'monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: PALETTE.amberCore,
        shadow: { offsetX: 3, offsetY: 3, color: PALETTE.woodShadow, fill: true }
      })
      .setOrigin(0.5)
      .setDepth(44);
    this.activeCues.push(cue);

    this.tweens.add({
      targets: cue,
      y: y - 48,
      alpha: 0,
      duration: 850,
      ease: 'Sine.Out',
      onComplete: () => {
        const idx = this.activeCues.indexOf(cue);
        if (idx >= 0) {
          this.activeCues.splice(idx, 1);
        }
        cue.destroy();
      }
    });
  }

  private exposeTestHook(): void {
    const readArm = (arm: Phaser.GameObjects.Image) => ({
      x: arm.x,
      y: arm.y,
      angle: arm.angle,
      scaleX: arm.scaleX,
      scaleY: arm.scaleY,
      texture: arm.texture.key
    });
    const readCat = (seat: SeatRole) => {
      const rig = this.catRigs[seat];
      if (!rig.sprite) {
        return null;
      }
      return {
        variant: rig.variant,
        x: rig.sprite.x,
        y: rig.sprite.y,
        midAir: rig.midAir,
        texture: rig.sprite.texture.key
      };
    };
    const readPaddle = (p: Phaser.GameObjects.Image) => ({
      visible: p.visible,
      x: p.x,
      y: p.y,
      alpha: p.alpha,
      texture: p.texture.key
    });
    window.__TEST__ = {
      ready: true,
      seat: () => this.localSeat ?? this.bridge.client.getSeat(),
      state: () => this.latestState ?? this.bridge.client.getState(),
      arms: () => ({
        localLeft: readArm(this.localLeftArm),
        localRight: readArm(this.localRightArm),
        oppLeft: { ...readArm(this.oppLeftArm), visible: this.oppLeftArm.visible },
        oppRight: { ...readArm(this.oppRightArm), visible: this.oppRightArm.visible }
      }),
      cats: () => ({
        host: readCat('host'),
        guest: readCat('guest')
      }),
      paddles: () => ({
        localYes: readPaddle(this.localYes),
        localNo: readPaddle(this.localNo),
        oppYes: readPaddle(this.oppYes),
        oppNo: readPaddle(this.oppNo)
      })
    };
  }
}
