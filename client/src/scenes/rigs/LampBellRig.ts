import Phaser from 'phaser';
import type { RetroAudio } from '../../audio/retroAudio.js';
import type { GameClient } from '../../net/gameClient.js';
import {
  AMBIENT_DARK_ALPHA,
  REMOTE_LED_OFF_COLOR,
  REMOTE_LED_ON_COLOR,
  computeLightingLayers
} from './lightingLayout.js';
import type { TableCueHelper } from './TableCueHelper.js';

export class LampBellRig {
  private lampGlow: Phaser.GameObjects.Image;
  private lampGlowNear: Phaser.GameObjects.Image;
  private lampNightGlow: Phaser.GameObjects.Image;
  private lampSprite: Phaser.GameObjects.Image;
  private lampChain: Phaser.GameObjects.Image;
  private bellSprite: Phaser.GameObjects.Image;
  private remoteSprite: Phaser.GameObjects.Image;
  private remoteLed: Phaser.GameObjects.Arc;
  private remoteLedGlow: Phaser.GameObjects.Arc;
  private ambientDarkBase: Phaser.GameObjects.Image;
  private ambientDarkLampPatch: Phaser.GameObjects.Image;
  private lampOffLeftCool: Phaser.GameObjects.Image;
  private lastAmbientLightOn = true;
  private lastLampOn = true;
  private lightingInitialized = false;

  constructor(
    private scene: Phaser.Scene,
    client: GameClient,
    private audio: RetroAudio,
    private cues: TableCueHelper
  ) {
    this.lampGlow = scene.add
      .image(244, 448, 'lamp_glow')
      .setOrigin(0.18, 0.45)
      .setScale(1.25, 0.72)
      .setAngle(7)
      .setDepth(2)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.68);

    this.lampGlowNear = scene.add
      .image(264, 488, 'lamp_glow')
      .setOrigin(0.5, 0.5)
      .setScale(0.36, 0.26)
      .setDepth(2)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.36);

    scene.add.ellipse(180, 616, 172, 80, 0x161412, 0.24).setDepth(14);
    scene.add.ellipse(204, 608, 140, 72, 0x161412, 0.5).setDepth(14);

    this.lampSprite = scene.add
      .image(212, 496, 'prop_lamp_on')
      .setFlipX(true)
      .setDepth(15)
      .setInteractive({ useHandCursor: true });
    this.cues.bindHoverTint(this.lampSprite);
    this.lampSprite.on('pointerdown', () => client.triggerProp('lamp'));

    this.lampChain = scene.add
      .image(180, 474, 'lamp_pull_chain')
      .setOrigin(0.5, 0)
      .setFlipX(true)
      .setDepth(16)
      .setInteractive({ useHandCursor: true });
    this.cues.bindHoverTint(this.lampChain);
    this.lampChain.on('pointerdown', () => client.triggerProp('lamp'));

    scene.add.ellipse(1484, 572, 148, 84, 0x161412, 0.42).setDepth(14);
    this.bellSprite = scene.add
      .image(1488, 540, 'prop_bell')
      .setDepth(15)
      .setInteractive({ useHandCursor: true });
    this.cues.bindHoverTint(this.bellSprite);
    this.bellSprite.on('pointerdown', () => client.triggerProp('bell'));

    scene.add
      .ellipse(1652, 524, 72, 134, 0x161412, 0.36)
      .setAngle(-11)
      .setDepth(14);
    this.remoteSprite = scene.add
      .image(1648, 516, 'prop_light_switch_on')
      .setAngle(-11)
      .setDepth(15)
      .setInteractive({ useHandCursor: true });
    this.cues.bindHoverTint(this.remoteSprite);
    this.remoteSprite.on('pointerdown', () => client.triggerProp('remote'));

    this.remoteLedGlow = scene.add
      .circle(1642, 488, 10, REMOTE_LED_OFF_COLOR, 0.3)
      .setDepth(39.5)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);
    this.remoteLed = scene.add.circle(1642, 488, 3.8, REMOTE_LED_ON_COLOR, 0.95).setDepth(40);

    this.ambientDarkBase = scene.add
      .image(960, 540, 'ambient_dark_lamp_cutout')
      .setDisplaySize(1920, 1080)
      .setDepth(38)
      .setAlpha(0);

    this.ambientDarkLampPatch = scene.add
      .image(960, 540, 'ambient_dark_lamp_patch')
      .setDisplaySize(1920, 1080)
      .setDepth(38.1)
      .setAlpha(0);

    this.lampOffLeftCool = scene.add
      .image(960, 540, 'lamp_off_left_cool')
      .setDisplaySize(1920, 1080)
      .setDepth(38.2)
      .setAlpha(0);

    this.lampNightGlow = scene.add
      .image(244, 448, 'lamp_glow')
      .setOrigin(0.18, 0.45)
      .setScale(1.36, 0.8)
      .setAngle(7)
      .setDepth(39)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false)
      .setAlpha(0.32);
  }

  public updateLightingVisual(lampOn: boolean, ambientLightOn: boolean): void {
    const targets = computeLightingLayers(lampOn, ambientLightOn);
    this.lampSprite.setTexture(lampOn ? 'prop_lamp_on' : 'prop_lamp_off');
    this.remoteSprite.setTexture(ambientLightOn ? 'prop_light_switch_on' : 'prop_light_switch_off');
    this.lampGlow.setVisible(targets.lampGlowVisible);
    this.lampGlowNear.setVisible(targets.lampGlowVisible);
    this.lampNightGlow.setVisible(targets.lampNightGlowVisible);
    this.remoteLed.setFillStyle(targets.remoteLedColor, 0.95);
    this.remoteLedGlow.setFillStyle(targets.remoteLedColor, 0.28).setVisible(targets.remoteLedGlowVisible);

    const ambientChanged = this.lightingInitialized && ambientLightOn !== this.lastAmbientLightOn;
    const lampChanged = this.lightingInitialized && lampOn !== this.lastLampOn;

    this.applyLayerAlpha(this.ambientDarkBase, targets.ambientDarkBaseAlpha, 240, ambientChanged);
    this.applyLayerAlpha(
      this.ambientDarkLampPatch,
      targets.ambientLampPatchAlpha,
      ambientChanged ? 240 : 110,
      ambientChanged || lampChanged
    );
    this.applyLayerAlpha(
      this.lampOffLeftCool,
      targets.lampOffLeftCoolAlpha,
      ambientChanged ? 240 : 120,
      ambientChanged || lampChanged
    );

    this.lastAmbientLightOn = ambientLightOn;
    this.lastLampOn = lampOn;
    this.lightingInitialized = true;
  }

  private applyLayerAlpha(
    layer: Phaser.GameObjects.Image,
    targetAlpha: number,
    duration: number,
    animate: boolean
  ): void {
    this.scene.tweens.killTweensOf(layer);
    if (animate) {
      this.scene.tweens.add({
        targets: layer,
        alpha: targetAlpha,
        duration,
        ease: 'Sine.InOut'
      });
    } else {
      layer.setAlpha(targetAlpha);
    }
  }

  public updateFlicker(time: number, lampOn: boolean, ambientLightOn: boolean): void {
    if (!lampOn) {
      return;
    }
    const flicker = 0.66 + Math.sin(time * 0.005) * 0.04 + Math.sin(time * 0.013) * 0.02;
    this.lampGlow.setAlpha(flicker);
    this.lampGlowNear.setAlpha(flicker * 0.52);
    if (!ambientLightOn) {
      this.lampNightGlow.setAlpha(flicker * 0.48);
    }
  }

  public animateBell(): void {
    this.audio.playBell();
    this.scene.tweens.killTweensOf(this.bellSprite);
    this.bellSprite.setScale(1, 1);
    this.scene.tweens.chain({
      targets: this.bellSprite,
      tweens: [
        { scaleX: 1.12, scaleY: 0.84, duration: 68, ease: 'Quad.Out' },
        { scaleX: 0.96, scaleY: 1.05, duration: 75, ease: 'Sine.InOut' },
        { scaleX: 1, scaleY: 1, duration: 88, ease: 'Sine.Out' }
      ],
      onComplete: () => {
        if (this.scene.sys.isActive()) {
          this.bellSprite.setScale(1, 1);
        }
      }
    });
    this.cues.spawnFloatingCue(1488, 448, '¡Ding!');
  }

  public animateRemotePress(): void {
    this.audio.playRemoteClick();
    this.scene.tweens.killTweensOf(this.remoteSprite);
    this.remoteSprite.setScale(1, 1);
    this.scene.tweens.chain({
      targets: this.remoteSprite,
      tweens: [
        { scaleX: 0.92, scaleY: 0.92, duration: 65, ease: 'Quad.Out' },
        { scaleX: 1, scaleY: 1, duration: 95, ease: 'Back.Out' }
      ],
      onComplete: () => {
        if (this.scene.sys.isActive()) {
          this.remoteSprite.setScale(1, 1);
        }
      }
    });
    this.cues.spawnFloatingCue(1648, 434, '¡Clic!');
  }

  public getBellScale(): { scaleX: number; scaleY: number } {
    return { scaleX: this.bellSprite.scaleX, scaleY: this.bellSprite.scaleY };
  }

  public getAmbientLightingState(): {
    alpha: number;
    on: boolean;
    lampOn: boolean;
    nightGlowVisible: boolean;
    lampPatchAlpha: number;
    leftCoolAlpha: number;
  } {
    return {
      alpha: this.ambientDarkBase.alpha * AMBIENT_DARK_ALPHA,
      on: this.lastAmbientLightOn,
      lampOn: this.lastLampOn,
      nightGlowVisible: this.lampNightGlow.visible,
      lampPatchAlpha: this.ambientDarkLampPatch.alpha,
      leftCoolAlpha: this.lampOffLeftCool.alpha
    };
  }

  public animateLampPull(): void {
    this.audio.playLampPull();
    this.scene.tweens.killTweensOf(this.lampChain);
    this.scene.tweens.killTweensOf(this.lampSprite);

    this.lampChain.setPosition(180, 474).setScale(1).setAngle(0);
    this.lampSprite.setPosition(212, 496).setAngle(0);

    this.scene.tweens.chain({
      targets: this.lampChain,
      tweens: [
        { y: 490, scaleY: 1.2, duration: 85, ease: 'Quad.Out', yoyo: true },
        { angle: 7, duration: 100, ease: 'Sine.Out' },
        { angle: -4, duration: 110, ease: 'Sine.InOut' },
        { angle: 0, duration: 110, ease: 'Sine.Out' }
      ]
    });

    this.scene.tweens.add({
      targets: this.lampSprite,
      y: 500,
      angle: -1.4,
      duration: 85,
      ease: 'Quad.Out',
      yoyo: true
    });
  }
}
