import Phaser from 'phaser';
import type { AcMode, PropType, SeatRole, TableState } from '../../../../shared/protocol.js';
import type { RetroAudio } from '../../audio/retroAudio.js';
import type { GameClient } from '../../net/gameClient.js';
import {
  AC_CLOSEUP_BUTTONS,
  AC_REMOTE_POSE,
  computeAcBreezePose,
  getAcBreezeAppearance,
  getAcDisplaySpec
} from './acLayout.js';
import type { TableCueHelper } from './TableCueHelper.js';

interface CloseupButtonControl {
  zone: Phaser.GameObjects.Zone;
  highlight: Phaser.GameObjects.Rectangle;
}

export class AcRig {
  private tableShadow: Phaser.GameObjects.Ellipse;
  private tableContainer: Phaser.GameObjects.Container;
  private tableBody: Phaser.GameObjects.Image;
  private tableLcdBg: Phaser.GameObjects.Rectangle;
  private tableLcdDigits: Phaser.GameObjects.Text;
  private tableLcdDegree: Phaser.GameObjects.Arc;
  private tableLcdCelsius: Phaser.GameObjects.Text;
  private tableLcdIcon: Phaser.GameObjects.Image;
  private silhouetteImg: Phaser.GameObjects.Image;
  private silhouetteTween: Phaser.Tweens.Tween | null = null;

  private closeupContainer: Phaser.GameObjects.Container;
  private closeupLcdBg: Phaser.GameObjects.Rectangle;
  private closeupLcdDigits: Phaser.GameObjects.Text;
  private closeupLcdDegree: Phaser.GameObjects.Arc;
  private closeupLcdCelsius: Phaser.GameObjects.Text;
  private closeupLcdIcon: Phaser.GameObjects.Image;
  private closeupLcdMode: Phaser.GameObjects.Text;
  private closeupLcdStatus: Phaser.GameObjects.Text;
  private closeupLcdGlow: Phaser.GameObjects.Image;
  private closeupButtons: CloseupButtonControl[] = [];

  private breezeWisps: Phaser.GameObjects.Image[] = [];
  private breezeEnvelope = 0;
  private breezeEnvelopeTween: Phaser.Tweens.Tween | null = null;

  private initialized = false;
  private acOn = false;
  private acTemp = 24;
  private acMode: AcMode = 'cool';
  private ambientLightOn = true;
  private lastHolder: SeatRole | null = null;
  private lastMySeat: SeatRole = 'host';
  private acTweenGen = 0;

  constructor(
    private scene: Phaser.Scene,
    private client: GameClient,
    private audio: RetroAudio,
    private cues: TableCueHelper
  ) {
    this.tableShadow = scene.add
      .ellipse(
        AC_REMOTE_POSE.shadowX,
        AC_REMOTE_POSE.shadowY,
        AC_REMOTE_POSE.shadowWidth,
        AC_REMOTE_POSE.shadowHeight,
        0x161412,
        0.42
      )
      .setAngle(AC_REMOTE_POSE.tableAngle)
      .setDepth(AC_REMOTE_POSE.shadowDepth);

    this.silhouetteImg = scene.add
      .image(AC_REMOTE_POSE.tableX, AC_REMOTE_POSE.tableY, 'prop_ac_remote_silhouette')
      .setScale(AC_REMOTE_POSE.tableScale)
      .setAngle(AC_REMOTE_POSE.tableAngle)
      .setDepth(AC_REMOTE_POSE.silhouetteDepth)
      .setVisible(false)
      .setInteractive({ useHandCursor: true });
    this.silhouetteImg.on('pointerover', () => this.silhouetteImg.setTint(0xfff1c4));
    this.silhouetteImg.on('pointerout', () => this.silhouetteImg.clearTint());
    this.silhouetteImg.on('pointerdown', () => {
      if (this.lastHolder === this.lastMySeat) {
        this.client.releaseAcRemote();
      }
    });

    this.tableBody = scene.add
      .image(0, 0, 'prop_ac_remote')
      .setInteractive({ useHandCursor: true });
    this.cues.bindHoverTint(this.tableBody);
    this.tableBody.on('pointerdown', () => {
      if (this.lastHolder === null) {
        this.client.grabAcRemote();
      }
    });

    this.tableLcdBg = scene.add.rectangle(0, -126, 124, 114, 0x9ca798, 1);
    this.tableLcdDigits = scene.add
      .text(-14, -142, '', {
        fontFamily: '"Silkscreen", monospace',
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#163547'
      })
      .setOrigin(0.5);
    this.tableLcdDegree = scene.add
      .circle(20, -153, 4.2)
      .setFillStyle(0x000000, 0)
      .setStrokeStyle(2.6, 0x163547, 1)
      .setVisible(false);
    this.tableLcdCelsius = scene.add
      .text(36, -138, 'C', {
        fontFamily: '"Silkscreen", monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#163547'
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.tableLcdIcon = scene.add
      .image(0, -96, 'ac_icon_cool')
      .setScale(1.15)
      .setVisible(false);

    this.tableContainer = scene.add
      .container(AC_REMOTE_POSE.tableX, AC_REMOTE_POSE.tableY, [
        this.tableBody,
        this.tableLcdBg,
        this.tableLcdDigits,
        this.tableLcdDegree,
        this.tableLcdCelsius,
        this.tableLcdIcon
      ])
      .setScale(AC_REMOTE_POSE.tableScale)
      .setAngle(AC_REMOTE_POSE.tableAngle)
      .setDepth(AC_REMOTE_POSE.tableDepth);

    const closeupShadow = scene.add
      .graphics()
      .fillStyle(0x0f0907, 0.56)
      .fillRoundedRect(-86, -210, 188, 438, 44);
    const closeupBody = scene.add.image(0, 0, 'prop_ac_remote').setInteractive();
    this.closeupLcdBg = scene.add.rectangle(0, -126, 124, 114, 0x9ca798, 1);
    this.closeupLcdStatus = scene.add
      .text(-54, -176, 'OFF', {
        fontFamily: '"Silkscreen", monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#485046'
      })
      .setOrigin(0, 0.5);
    this.closeupLcdDigits = scene.add
      .text(-14, -142, '', {
        fontFamily: '"Silkscreen", monospace',
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#163547'
      })
      .setOrigin(0.5);
    this.closeupLcdDegree = scene.add
      .circle(20, -153, 4.2)
      .setFillStyle(0x000000, 0)
      .setStrokeStyle(2.6, 0x163547, 1)
      .setVisible(false);
    this.closeupLcdCelsius = scene.add
      .text(36, -138, 'C', {
        fontFamily: '"Silkscreen", monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#163547'
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.closeupLcdIcon = scene.add
      .image(-37, -96, 'ac_icon_cool')
      .setVisible(false);
    this.closeupLcdMode = scene.add
      .text(14, -96, '', {
        fontFamily: '"Silkscreen", monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#163547'
      })
      .setOrigin(0.5);

    this.closeupContainer = scene.add
      .container(AC_REMOTE_POSE.closeupX, AC_REMOTE_POSE.closeupY, [
        closeupShadow,
        closeupBody,
        this.closeupLcdBg,
        this.closeupLcdStatus,
        this.closeupLcdDigits,
        this.closeupLcdDegree,
        this.closeupLcdCelsius,
        this.closeupLcdIcon,
        this.closeupLcdMode
      ])
      .setDepth(AC_REMOTE_POSE.closeupDepth)
      .setVisible(false);

    this.bindCloseupButton(AC_CLOSEUP_BUTTONS.power, 18, () => this.client.toggleAcPower());
    this.bindCloseupButton(AC_CLOSEUP_BUTTONS.tempUp, 12, () => this.client.stepAcTemperature(1));
    this.bindCloseupButton(AC_CLOSEUP_BUTTONS.tempDown, 12, () => this.client.stepAcTemperature(-1));
    this.bindCloseupButton(AC_CLOSEUP_BUTTONS.mode, 14, () => this.client.toggleAcMode());

    this.closeupLcdGlow = scene.add
      .image(AC_REMOTE_POSE.closeupX, AC_REMOTE_POSE.closeupY - 126, 'lamp_glow')
      .setScale(0.28, 0.24)
      .setDepth(AC_REMOTE_POSE.closeupGlowDepth)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false)
      .setAlpha(0);

    for (let i = 0; i < 6; i++) {
      const wisp = scene.add
        .image(-40, 80, 'ac_breeze_wisp')
        .setDepth(34)
        .setAlpha(0)
        .setVisible(false);
      this.breezeWisps.push(wisp);
    }
  }

  private bindCloseupButton(
    spec: { x: number; y: number; width: number; height: number },
    _radius: number,
    onPress: () => void
  ): void {
    const highlight = this.scene.add
      .rectangle(spec.x, spec.y, spec.width - 4, spec.height - 4, 0xfff1c4, 0)
      .setStrokeStyle(2, 0xf2b04c, 0);
    const zone = this.scene.add
      .zone(spec.x, spec.y, spec.width, spec.height)
      .setInteractive({ useHandCursor: true });

    zone.on('pointerover', () => {
      highlight.setFillStyle(0xfff1c4, 0.16).setStrokeStyle(2, 0xf2b04c, 0.85);
    });
    zone.on('pointerout', () => {
      highlight.setFillStyle(0xfff1c4, 0).setStrokeStyle(2, 0xf2b04c, 0);
    });
    zone.on('pointerdown', () => {
      this.scene.tweens.killTweensOf(highlight);
      highlight.setScale(0.88).setFillStyle(0xfff1c4, 0.34);
      this.scene.tweens.add({
        targets: highlight,
        scaleX: 1,
        scaleY: 1,
        duration: 95,
        ease: 'Back.Out'
      });
      onPress();
    });

    this.closeupContainer.add([highlight, zone]);
    this.closeupButtons.push({ zone, highlight });
  }

  public sync(state: TableState, mySeat: SeatRole): void {
    const prevOn = this.acOn;
    const prevHolder = this.lastHolder;
    const prevMySeat = this.lastMySeat;

    this.acOn = state.acOn;
    this.acTemp = state.acTemp;
    this.acMode = state.acMode;
    this.ambientLightOn = state.ambientLightOn;
    this.lastHolder = state.acRemoteHolder;
    this.lastMySeat = mySeat;

    this.updateDisplayVisuals();
    this.audio.setAcState(state.acOn, state.acMode, state.acTemp);

    if (!this.initialized || prevOn !== state.acOn) {
      this.tweenBreezeEnvelope(state.acOn, this.initialized);
    }

    const holderChanged = !this.initialized || prevHolder !== state.acRemoteHolder || prevMySeat !== mySeat;
    if (holderChanged) {
      this.applyHolderTransition(prevHolder, state.acRemoteHolder, mySeat, this.initialized);
    }

    this.initialized = true;
  }

  private updateDisplayVisuals(): void {
    const spec = getAcDisplaySpec(this.acOn, this.acTemp, this.acMode);
    const digitsText = this.acOn ? `${this.acTemp}` : '';
    const iconKey = this.acMode === 'heat' ? 'ac_icon_heat' : 'ac_icon_cool';

    this.tableLcdBg.setFillStyle(spec.screenFill, 1);
    this.tableLcdDigits.setText(digitsText).setColor(spec.inkColor);
    this.tableLcdDegree.setStrokeStyle(2.6, spec.inkHex, 1).setVisible(this.acOn);
    this.tableLcdCelsius.setColor(spec.inkColor).setVisible(this.acOn);
    this.tableLcdIcon.setTexture(iconKey).setVisible(this.acOn);

    this.closeupLcdBg.setFillStyle(spec.screenFill, 1);
    this.closeupLcdStatus.setText(this.acOn ? 'ON' : 'OFF').setColor(spec.inkColor);
    this.closeupLcdDigits.setText(digitsText).setColor(spec.inkColor);
    this.closeupLcdDegree.setStrokeStyle(2.6, spec.inkHex, 1).setVisible(this.acOn);
    this.closeupLcdCelsius.setColor(spec.inkColor).setVisible(this.acOn);
    this.closeupLcdIcon.setTexture(iconKey).setVisible(this.acOn);
    this.closeupLcdMode.setText(this.acOn ? spec.modeLabel : '').setColor(spec.inkColor);

    const holdingLocally = this.lastHolder === this.lastMySeat;
    const showDarkGlow = holdingLocally && this.acOn && !this.ambientLightOn;
    this.closeupLcdGlow
      .setVisible(showDarkGlow)
      .setTint(spec.glowColor)
      .setAlpha(showDarkGlow ? spec.glowAlpha : 0);
  }

  private tweenBreezeEnvelope(targetOn: boolean, animate: boolean): void {
    if (this.breezeEnvelopeTween) {
      this.breezeEnvelopeTween.stop();
      this.breezeEnvelopeTween = null;
    }
    const target = targetOn ? 1 : 0;
    if (!animate) {
      this.breezeEnvelope = target;
      return;
    }
    const proxy = { value: this.breezeEnvelope };
    this.breezeEnvelopeTween = this.scene.tweens.add({
      targets: proxy,
      value: target,
      duration: 420,
      ease: 'Sine.InOut',
      onUpdate: () => {
        this.breezeEnvelope = proxy.value;
      },
      onComplete: () => {
        this.breezeEnvelope = target;
        this.breezeEnvelopeTween = null;
      }
    });
  }

  private setSilhouetteActive(active: boolean): void {
    if (this.silhouetteTween) {
      this.silhouetteTween.stop();
      this.silhouetteTween = null;
    }
    this.silhouetteImg.clearTint().setVisible(active).setAlpha(active ? 0.92 : 0);
    if (active) {
      this.silhouetteTween = this.scene.tweens.add({
        targets: this.silhouetteImg,
        alpha: 0.56,
        duration: 850,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut'
      });
    }
  }

  private applyHolderTransition(
    prevHolder: SeatRole | null,
    nextHolder: SeatRole | null,
    mySeat: SeatRole,
    animate: boolean
  ): void {
    const gen = ++this.acTweenGen;
    this.scene.tweens.killTweensOf([this.tableContainer, this.tableShadow, this.closeupContainer]);

    if (nextHolder === mySeat) {
      this.tableContainer.setVisible(false);
      this.tableShadow.setVisible(false);
      this.setSilhouetteActive(true);
      this.closeupContainer.setVisible(true);
      if (!animate || prevHolder === mySeat) {
        this.closeupContainer
          .setPosition(AC_REMOTE_POSE.closeupX, AC_REMOTE_POSE.closeupY)
          .setScale(AC_REMOTE_POSE.closeupScale)
          .setAngle(0)
          .setAlpha(1);
        return;
      }
      this.closeupContainer
        .setPosition(AC_REMOTE_POSE.tableX, AC_REMOTE_POSE.tableY)
        .setScale(AC_REMOTE_POSE.tableScale)
        .setAngle(AC_REMOTE_POSE.tableAngle)
        .setAlpha(0.92);
      this.scene.tweens.add({
        targets: this.closeupContainer,
        x: AC_REMOTE_POSE.closeupX,
        y: AC_REMOTE_POSE.closeupY,
        scaleX: AC_REMOTE_POSE.closeupScale,
        scaleY: AC_REMOTE_POSE.closeupScale,
        angle: 0,
        alpha: 1,
        duration: 240,
        ease: 'Back.Out'
      });
      return;
    }

    this.setSilhouetteActive(false);

    if (nextHolder !== null) {
      if (animate && prevHolder === null) {
        this.closeupContainer.setVisible(false);
        this.tableContainer
          .setVisible(true)
          .setPosition(AC_REMOTE_POSE.tableX, AC_REMOTE_POSE.tableY)
          .setScale(AC_REMOTE_POSE.tableScale)
          .setAngle(AC_REMOTE_POSE.tableAngle)
          .setAlpha(1);
        this.tableShadow
          .setVisible(true)
          .setPosition(AC_REMOTE_POSE.shadowX, AC_REMOTE_POSE.shadowY)
          .setScale(1)
          .setAlpha(0.42);
        this.scene.tweens.add({
          targets: this.tableContainer,
          x: AC_REMOTE_POSE.oppExitX,
          y: AC_REMOTE_POSE.oppExitY,
          scaleX: AC_REMOTE_POSE.tableScale * 1.06,
          scaleY: AC_REMOTE_POSE.tableScale * 1.06,
          angle: 0,
          duration: 260,
          ease: 'Cubic.In',
          onComplete: () => {
            if (this.scene.sys.isActive() && this.acTweenGen === gen) {
              this.tableContainer.setVisible(false);
            }
          }
        });
        this.scene.tweens.add({
          targets: this.tableShadow,
          x: AC_REMOTE_POSE.oppExitX,
          y: AC_REMOTE_POSE.oppExitY + 18,
          scaleX: 0.72,
          scaleY: 0.72,
          alpha: 0,
          duration: 260,
          ease: 'Cubic.In',
          onComplete: () => {
            if (this.scene.sys.isActive() && this.acTweenGen === gen) {
              this.tableShadow.setVisible(false);
            }
          }
        });
        return;
      }
      this.closeupContainer.setVisible(false);
      this.tableContainer.setVisible(false);
      this.tableShadow.setVisible(false);
      return;
    }

    if (animate && prevHolder === mySeat) {
      this.tableContainer.setVisible(false);
      this.tableShadow.setVisible(false);
      this.closeupContainer
        .setVisible(true)
        .setPosition(AC_REMOTE_POSE.closeupX, AC_REMOTE_POSE.closeupY)
        .setScale(AC_REMOTE_POSE.closeupScale)
        .setAngle(0)
        .setAlpha(1);
      this.scene.tweens.add({
        targets: this.closeupContainer,
        x: AC_REMOTE_POSE.tableX,
        y: AC_REMOTE_POSE.tableY,
        scaleX: AC_REMOTE_POSE.tableScale,
        scaleY: AC_REMOTE_POSE.tableScale,
        angle: AC_REMOTE_POSE.tableAngle,
        duration: 210,
        ease: 'Quad.InOut',
        onComplete: () => {
          if (this.scene.sys.isActive() && this.acTweenGen === gen) {
            this.closeupContainer.setVisible(false);
            this.resetTableRemotePose();
          }
        }
      });
      return;
    }

    if (animate && prevHolder !== null && prevHolder !== mySeat) {
      this.closeupContainer.setVisible(false);
      this.tableContainer
        .setVisible(true)
        .setPosition(AC_REMOTE_POSE.oppExitX, AC_REMOTE_POSE.oppExitY)
        .setScale(AC_REMOTE_POSE.tableScale * 1.06)
        .setAngle(0)
        .setAlpha(1);
      this.tableShadow
        .setVisible(true)
        .setPosition(AC_REMOTE_POSE.oppExitX, AC_REMOTE_POSE.oppExitY + 18)
        .setScale(0.72)
        .setAlpha(0);
      this.scene.tweens.add({
        targets: this.tableContainer,
        x: AC_REMOTE_POSE.tableX,
        y: AC_REMOTE_POSE.tableY,
        scaleX: AC_REMOTE_POSE.tableScale,
        scaleY: AC_REMOTE_POSE.tableScale,
        angle: AC_REMOTE_POSE.tableAngle,
        duration: 280,
        ease: 'Cubic.Out'
      });
      this.scene.tweens.add({
        targets: this.tableShadow,
        x: AC_REMOTE_POSE.shadowX,
        y: AC_REMOTE_POSE.shadowY,
        scaleX: 1,
        scaleY: 1,
        alpha: 0.42,
        duration: 280,
        ease: 'Cubic.Out'
      });
      return;
    }

    this.closeupContainer.setVisible(false);
    this.resetTableRemotePose();
  }

  private resetTableRemotePose(): void {
    this.tableContainer
      .setVisible(true)
      .setPosition(AC_REMOTE_POSE.tableX, AC_REMOTE_POSE.tableY)
      .setScale(AC_REMOTE_POSE.tableScale)
      .setAngle(AC_REMOTE_POSE.tableAngle)
      .setAlpha(1);
    this.tableShadow
      .setVisible(true)
      .setPosition(AC_REMOTE_POSE.shadowX, AC_REMOTE_POSE.shadowY)
      .setScale(1)
      .setAlpha(0.42);
  }

  public updateBreeze(time: number): void {
    const show = this.breezeEnvelope > 0.01;
    const appearance = getAcBreezeAppearance(this.acMode);
    for (let i = 0; i < this.breezeWisps.length; i++) {
      const wisp = this.breezeWisps[i];
      if (!wisp) {
        continue;
      }
      if (!show) {
        wisp.setVisible(false);
        continue;
      }
      const pose = computeAcBreezePose(time, i, this.acMode);
      wisp
        .setVisible(true)
        .setTint(appearance.tint)
        .setPosition(pose.x, pose.y)
        .setScale(pose.scaleX, pose.scaleY)
        .setAngle(pose.angle)
        .setAlpha(pose.alpha * this.breezeEnvelope);
    }
  }

  public handlePropFx(key: PropType, variant: number | undefined, isLocal: boolean): void {
    const cueX = isLocal && this.lastHolder === this.lastMySeat ? AC_REMOTE_POSE.closeupX : AC_REMOTE_POSE.tableX;
    const cueY =
      isLocal && this.lastHolder === this.lastMySeat
        ? AC_REMOTE_POSE.closeupY - 255
        : this.lastHolder !== null && !isLocal
          ? 74
          : AC_REMOTE_POSE.tableY - 110;

    if (key === 'ac_power') {
      const poweredOn = variant === 1;
      this.audio.playAcBeep(poweredOn ? 'power_on' : 'power_off');
      this.cues.spawnFloatingCue(cueX, cueY, poweredOn ? '¡Aire!' : 'Apagado');
      return;
    }
    if (key === 'ac_temp') {
      this.audio.playAcBeep('step');
      if (typeof variant === 'number') {
        this.cues.spawnFloatingCue(cueX, cueY, `${variant} C ${this.acMode === 'cool' ? 'FRÍO' : 'CALOR'}`);
      }
      return;
    }
    if (key === 'ac_mode') {
      this.audio.playAcBeep('mode');
      this.cues.spawnFloatingCue(cueX, cueY, variant === 0 ? 'MODO FRÍO' : 'MODO CALOR');
    }
  }

  public clear(): void {
    this.acTweenGen += 1;
    this.scene.tweens.killTweensOf([this.tableContainer, this.tableShadow, this.closeupContainer]);
    if (this.silhouetteTween) {
      this.silhouetteTween.stop();
      this.silhouetteTween = null;
    }
    if (this.breezeEnvelopeTween) {
      this.breezeEnvelopeTween.stop();
      this.breezeEnvelopeTween = null;
    }
    this.audio.setAcState(false, 'cool', 24);
  }

  public getSnapshot() {
    return {
      acOn: this.acOn,
      acTemp: this.acTemp,
      acMode: this.acMode,
      holder: this.lastHolder,
      tableVisible: this.tableContainer.visible,
      tableX: this.tableContainer.x,
      tableY: this.tableContainer.y,
      closeupVisible: this.closeupContainer.visible,
      closeupX: this.closeupContainer.x,
      closeupY: this.closeupContainer.y,
      silhouetteVisible: this.silhouetteImg.visible,
      breezeVisible: this.breezeWisps.some((w) => w.visible),
      breezeTint: this.breezeWisps[0]?.tintTopLeft ?? null,
      lcdText: this.acOn ? `${this.acTemp}°C` : '',
      lcdModeText: this.closeupLcdMode.text
    };
  }
}
