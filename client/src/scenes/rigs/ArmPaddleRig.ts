import type Phaser from 'phaser';
import { getSeatPaddleVisibility } from '../../../../shared/gameMachine.js';
import type { ArmStyle, PaddleChoice, SeatRole, TableState } from '../../../../shared/protocol.js';
import type { RetroAudio } from '../../audio/retroAudio.js';
import type { GameClient } from '../../net/gameClient.js';

export type ArmSpriteVariant =
  | 'rest'
  | 'palm'
  | 'wiggle_a'
  | 'wiggle_b'
  | 'grip'
  | 'clap'
  | 'clap_open'
  | 'clap_rebound'
  | 'clap_base'
  | 'clap_base_open'
  | 'clap_base_rebound'
  | 'highfive'
  | 'thumbsup'
  | 'write';

export class ArmPaddleRig {
  public readonly localYes: Phaser.GameObjects.Image;
  public readonly localNo: Phaser.GameObjects.Image;
  public readonly oppYes: Phaser.GameObjects.Image;
  public readonly oppNo: Phaser.GameObjects.Image;
  private readonly localYesShadow: Phaser.GameObjects.Ellipse;
  private readonly localNoShadow: Phaser.GameObjects.Ellipse;
  private readonly oppYesShadow: Phaser.GameObjects.Ellipse;
  private readonly oppNoShadow: Phaser.GameObjects.Ellipse;

  public readonly localLeftArm: Phaser.GameObjects.Image;
  public readonly localRightArm: Phaser.GameObjects.Image;
  public readonly oppLeftArm: Phaser.GameObjects.Image;
  public readonly oppRightArm: Phaser.GameObjects.Image;
  private readonly localLeftGripCap: Phaser.GameObjects.Image;
  private readonly localRightGripCap: Phaser.GameObjects.Image;
  private readonly oppLeftGripCap: Phaser.GameObjects.Image;
  private readonly oppRightGripCap: Phaser.GameObjects.Image;

  constructor(
    private scene: Phaser.Scene,
    private client: GameClient,
    private audio: RetroAudio,
    private getContext: () => { state: TableState | null; seat: SeatRole },
    private onNotice: (text: string) => void
  ) {
    this.oppYesShadow = scene.add.ellipse(716, 324, 148, 86, 0x161412, 0.24).setDepth(9).setVisible(false);
    this.oppNoShadow = scene.add.ellipse(1204, 324, 148, 86, 0x161412, 0.24).setDepth(9).setVisible(false);
    this.oppYes = scene.add.image(716, 256, 'paddle_yes_top').setDepth(10).setVisible(false);
    this.oppNo = scene.add.image(1204, 256, 'paddle_no_top').setDepth(10).setVisible(false);

    this.localYesShadow = scene.add.ellipse(716, 756, 148, 86, 0x161412, 0.24).setDepth(9).setVisible(false);
    this.localNoShadow = scene.add.ellipse(1204, 756, 148, 86, 0x161412, 0.24).setDepth(9).setVisible(false);
    this.localYes = scene.add
      .image(716, 824, 'paddle_yes')
      .setDepth(10)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);
    this.localNo = scene.add
      .image(1204, 824, 'paddle_no')
      .setDepth(10)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    this.bindPaddleEvents(this.localYes, 'yes', 0xe8ffe6);
    this.bindPaddleEvents(this.localNo, 'no', 0xffe6e3);

    this.oppLeftArm = scene.add
      .image(408, -56, 'arm_female_plain')
      .setOrigin(0.5, 0)
      .setScale(0.85)
      .setFlipX(true)
      .setFlipY(true)
      .setAngle(-15)
      .setDepth(25)
      .setVisible(false);
    this.oppRightArm = scene.add
      .image(1512, -56, 'arm_female_bracelet')
      .setOrigin(0.5, 0)
      .setScale(0.85)
      .setFlipX(false)
      .setFlipY(true)
      .setAngle(15)
      .setDepth(25)
      .setVisible(false);

    this.localLeftArm = scene.add
      .image(408, 1136, 'arm_male')
      .setOrigin(0.5, 1)
      .setScale(0.85)
      .setFlipX(true)
      .setFlipY(false)
      .setAngle(15)
      .setDepth(25)
      .setVisible(false);
    this.localRightArm = scene.add
      .image(1512, 1136, 'arm_male')
      .setOrigin(0.5, 1)
      .setScale(0.85)
      .setFlipX(false)
      .setFlipY(false)
      .setAngle(-15)
      .setDepth(25)
      .setVisible(false);

    const makeCap = (originY: number, flipX: boolean, flipY: boolean) =>
      scene.add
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

  private bindPaddleEvents(paddle: Phaser.GameObjects.Image, choice: PaddleChoice, hoverTint: number): void {
    paddle.on('pointerover', () => {
      if (this.canLocalPickPaddle()) {
        paddle.setTint(hoverTint);
      }
    });
    paddle.on('pointerout', () => paddle.clearTint());
    paddle.on('pointerdown', () => {
      if (this.canLocalPickPaddle()) {
        this.client.choosePaddle(choice);
      } else {
        this.onNotice('Esperá tu turno.');
      }
    });
  }

  private canLocalPickPaddle(): boolean {
    const { state, seat } = this.getContext();
    if (!state || !state.players.host.connected || !state.players.guest.connected) {
      return false;
    }
    return state.phase === 'passed_answering' && seat === state.paper.holderSeat && state.paper.answerReady;
  }

  public armKey(style: ArmStyle, isLeft: boolean, variant: ArmSpriteVariant = 'rest'): string {
    const base = style === 'male' ? 'arm_male' : isLeft ? 'arm_female_bracelet' : 'arm_female_plain';
    return variant === 'rest' ? base : `${base}_${variant}`;
  }

  public getSeatArmStyle(isLocal: boolean): ArmStyle | null {
    const { state, seat } = this.getContext();
    const oppSeat: SeatRole = seat === 'host' ? 'guest' : 'host';
    return state?.players[isLocal ? seat : oppSeat].armStyle ?? null;
  }

  public getSeatArms(isLocal: boolean): { left: Phaser.GameObjects.Image; right: Phaser.GameObjects.Image } {
    return isLocal
      ? { left: this.localLeftArm, right: this.localRightArm }
      : { left: this.oppLeftArm, right: this.oppRightArm };
  }

  public getLocalAndOppVisibility() {
    const { state, seat } = this.getContext();
    const oppSeat: SeatRole = seat === 'host' ? 'guest' : 'host';
    if (!state) {
      const empty = { showYes: false, showNo: false, effectiveChoice: null as PaddleChoice | null };
      return { local: empty, opp: empty };
    }
    return {
      local: getSeatPaddleVisibility(state, seat, seat),
      opp: getSeatPaddleVisibility(state, seat, oppSeat)
    };
  }

  public getPaddlePose(isLocal: boolean, isYes: boolean, held: boolean) {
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

  public getArmRestPose(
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

  public syncArmGripLayers(): void {
    const pairs: Array<[Phaser.GameObjects.Image, Phaser.GameObjects.Image]> = [
      [this.localLeftArm, this.localLeftGripCap],
      [this.localRightArm, this.localRightGripCap],
      [this.oppLeftArm, this.oppLeftGripCap],
      [this.oppRightArm, this.oppRightGripCap]
    ];
    for (const [arm, cap] of pairs) {
      if (arm.visible && arm.texture.key.endsWith('_grip')) {
        const capKey = arm.texture.key.startsWith('arm_male') ? 'arm_male_grip_cap' : 'arm_female_grip_cap';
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

  public setSeatArmSideVariant(
    isLocal: boolean,
    isLeft: boolean,
    variant: Exclude<ArmSpriteVariant, 'grip' | 'write'>
  ): void {
    const style = this.getSeatArmStyle(isLocal);
    if (!style) {
      return;
    }
    const { left, right } = this.getSeatArms(isLocal);
    const arm = isLeft ? left : right;
    arm.setTexture(this.armKey(style, isLeft, variant));
  }

  public setSeatArmVariant(
    isLocal: boolean,
    leftVariant: Exclude<ArmSpriteVariant, 'grip' | 'thumbsup' | 'write'>,
    rightVariant: Exclude<ArmSpriteVariant, 'grip' | 'write'>
  ): void {
    this.setSeatArmSideVariant(isLocal, true, leftVariant);
    this.setSeatArmSideVariant(isLocal, false, rightVariant);
  }

  public restoreSeatArm(isLocal: boolean, isLeft: boolean, forceNeutral = false): void {
    const { state, seat } = this.getContext();
    const oppSeat: SeatRole = seat === 'host' ? 'guest' : 'host';
    const seatState = state?.players[isLocal ? seat : oppSeat];
    const vis = this.getLocalAndOppVisibility();
    const choice = forceNeutral ? null : (isLocal ? vis.local.effectiveChoice : vis.opp.effectiveChoice);
    const pose = this.getArmRestPose(isLocal, isLeft, choice, seatState?.armStyle ?? null);
    const { left, right } = this.getSeatArms(isLocal);
    const arm = isLeft ? left : right;
    if (seatState?.armStyle) {
      arm.setTexture(this.armKey(seatState.armStyle, isLeft, pose.variant));
    }
    arm.setScale(pose.scale).setPosition(pose.x, pose.y).setAngle(pose.angle).setDepth(25);
    this.syncArmGripLayers();
  }

  public dropSeatPaddlesForGesture(isLocal: boolean): void {
    const vis = this.getLocalAndOppVisibility();
    const seatVis = isLocal ? vis.local : vis.opp;
    const yesPaddle = isLocal ? this.localYes : this.oppYes;
    const noPaddle = isLocal ? this.localNo : this.oppNo;
    const yesShadow = isLocal ? this.localYesShadow : this.oppYesShadow;
    const noShadow = isLocal ? this.localNoShadow : this.oppNoShadow;
    this.syncPaddleSlot(yesPaddle, yesShadow, seatVis.showYes, isLocal, true, false);
    this.syncPaddleSlot(noPaddle, noShadow, seatVis.showNo, isLocal, false, false);
  }

  public restoreSeatPaddles(isLocal: boolean): void {
    this.restoreSeatArm(isLocal, true);
    this.restoreSeatArm(isLocal, false);
    const vis = this.getLocalAndOppVisibility();
    const seatVis = isLocal ? vis.local : vis.opp;
    const yesPaddle = isLocal ? this.localYes : this.oppYes;
    const noPaddle = isLocal ? this.localNo : this.oppNo;
    const yesShadow = isLocal ? this.localYesShadow : this.oppYesShadow;
    const noShadow = isLocal ? this.localNoShadow : this.oppNoShadow;
    const phase = this.getContext().state?.phase;
    const yesAlpha = isLocal && seatVis.effectiveChoice === 'no' && phase !== 'round_complete' ? 0.68 : 1;
    const noAlpha = isLocal && seatVis.effectiveChoice === 'yes' && phase !== 'round_complete' ? 0.68 : 1;
    this.syncPaddleSlot(yesPaddle, yesShadow, seatVis.showYes, isLocal, true, seatVis.effectiveChoice === 'yes', yesAlpha);
    this.syncPaddleSlot(noPaddle, noShadow, seatVis.showNo, isLocal, false, seatVis.effectiveChoice === 'no', noAlpha);
  }

  public updateSeatPresence(
    localStyle: ArmStyle | null,
    localChoice: PaddleChoice | null,
    oppConnected: boolean,
    oppStyle: ArmStyle | null,
    oppChoice: PaddleChoice | null,
    hasActiveLocalGesture: boolean,
    hasActiveOppGesture: boolean
  ): void {
    const { state, seat } = this.getContext();
    const oppSeat: SeatRole = seat === 'host' ? 'guest' : 'host';
    const localComposing = state?.phase === 'writing_note' && state.players[seat].noteCompose !== 'idle';
    const oppComposing =
      oppConnected && state?.phase === 'writing_note' && state.players[oppSeat].noteCompose !== 'idle';

    this.localLeftArm.setVisible(localStyle !== null);
    this.localRightArm.setVisible(localStyle !== null);
    if (localStyle && !hasActiveLocalGesture) {
      const leftVariant = this.getArmRestPose(true, true, localChoice, localStyle).variant;
      const rightVariant = localComposing ? 'write' : this.getArmRestPose(true, false, localChoice, localStyle).variant;
      this.localLeftArm.setTexture(this.armKey(localStyle, true, leftVariant));
      this.localRightArm.setTexture(this.armKey(localStyle, false, rightVariant));
    }

    const showOpp = oppConnected && oppStyle !== null;
    this.oppLeftArm.setVisible(showOpp);
    this.oppRightArm.setVisible(showOpp);
    if (oppStyle && !hasActiveOppGesture) {
      const leftVariant = this.getArmRestPose(false, true, oppChoice, oppStyle).variant;
      const rightVariant = oppComposing ? 'write' : this.getArmRestPose(false, false, oppChoice, oppStyle).variant;
      this.oppLeftArm.setTexture(this.armKey(oppStyle, true, leftVariant));
      this.oppRightArm.setTexture(this.armKey(oppStyle, false, rightVariant));
    }
    this.syncArmGripLayers();
  }

  public updatePaddlePositions(
    localChoice: PaddleChoice | null,
    oppChoice: PaddleChoice | null,
    oppConnected: boolean,
    phase: string,
    mySeat: SeatRole,
    prevLocalPaddle: PaddleChoice | null,
    prevOppPaddle: PaddleChoice | null,
    prevPhase: string | null,
    hasActiveGesture: (isLocal: boolean) => boolean,
    clearSeatGesture: (isLocal: boolean) => void
  ): void {
    if (localChoice && localChoice !== prevLocalPaddle) {
      this.audio.playPaddleLift();
    }
    if (oppChoice && oppChoice !== prevOppPaddle) {
      this.audio.playPaddleLift();
    }
    if (prevPhase && prevPhase !== phase && phase === 'writing_note') {
      this.audio.playRoundReset();
    }

    const { state } = this.getContext();
    const vis = this.getLocalAndOppVisibility();
    const localEffective = vis.local.effectiveChoice;
    const oppEffective = vis.opp.effectiveChoice;

    const localWriting = phase === 'writing_note' && state?.players[mySeat].noteCompose !== 'idle';
    const oppWriting =
      oppConnected &&
      phase === 'writing_note' &&
      state?.players[mySeat === 'host' ? 'guest' : 'host'].noteCompose !== 'idle';

    if (!hasActiveGesture(true)) {
      const yesAlpha = localEffective === 'no' && phase !== 'round_complete' ? 0.68 : 1;
      const noAlpha = localEffective === 'yes' && phase !== 'round_complete' ? 0.68 : 1;
      this.syncPaddleSlot(this.localYes, this.localYesShadow, vis.local.showYes, true, true, localEffective === 'yes', yesAlpha);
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

    if (!hasActiveGesture(false)) {
      this.syncPaddleSlot(this.oppYes, this.oppYesShadow, vis.opp.showYes, false, true, oppEffective === 'yes');
      this.syncPaddleSlot(
        this.oppNo,
        this.oppNoShadow,
        vis.opp.showNo,
        false,
        false,
        oppEffective === 'no' && !oppWriting
      );
    }

    if (localChoice !== prevLocalPaddle && hasActiveGesture(true)) {
      clearSeatGesture(true);
    }
    if (!hasActiveGesture(true)) {
      const leftPose = this.getArmRestPose(true, true, localEffective);
      this.tweenArm(this.localLeftArm, leftPose.x, leftPose.y, leftPose.angle, leftPose.scale);
      if (!localWriting) {
        const rightPose = this.getArmRestPose(true, false, localEffective);
        this.localRightArm.setDepth(25);
        this.tweenArm(this.localRightArm, rightPose.x, rightPose.y, rightPose.angle, rightPose.scale);
      }
    }

    if (oppConnected) {
      if (oppChoice !== prevOppPaddle && hasActiveGesture(false)) {
        clearSeatGesture(false);
      }
      if (!hasActiveGesture(false)) {
        const leftPose = this.getArmRestPose(false, true, oppEffective);
        this.tweenArm(this.oppLeftArm, leftPose.x, leftPose.y, leftPose.angle, leftPose.scale);
        if (!oppWriting) {
          const rightPose = this.getArmRestPose(false, false, oppEffective);
          this.oppRightArm.setDepth(25);
          this.tweenArm(this.oppRightArm, rightPose.x, rightPose.y, rightPose.angle, rightPose.scale);
        }
      }
    }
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
      this.scene.tweens.killTweensOf(paddle);
      this.scene.tweens.killTweensOf(shadow);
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

    paddle.setDepth(pose.depth);
    this.scene.tweens.killTweensOf(paddle);
    this.scene.tweens.add({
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
    this.scene.tweens.killTweensOf(shadow);
    this.scene.tweens.add({
      targets: shadow,
      x: pose.shadowX,
      y: pose.shadowY,
      scale: pose.shadowScale,
      alpha: pose.shadowAlpha,
      duration: 180,
      ease: 'Quad.Out'
    });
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
    this.scene.tweens.killTweensOf(target);
    this.scene.tweens.add({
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
}
