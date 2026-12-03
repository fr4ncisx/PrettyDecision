import Phaser from 'phaser';
import type { SeatRole, TableState } from '../../../../shared/protocol.js';
import {
  RADIO_CHANGE_TUNING_MS,
  RADIO_DEFAULT_VOLUME,
  RADIO_TURN_ON_TUNING_MS
} from '../../../../shared/protocol.js';
import type { RetroAudio, RadioSyncTiming } from '../../audio/retroAudio.js';
import type { GameClient } from '../../net/gameClient.js';
import {
  RADIO_ANTENNA_POSES,
  RADIO_CLOSEUP_BUTTONS,
  RADIO_CLOSEUP_POSE,
  RADIO_DISPLAY_SCREEN,
  RADIO_TABLE_POSE,
  getStationDialNeedlePose,
  getVolumeMeterSegments
} from './radioLayout.js';
import type { TableCueHelper } from './TableCueHelper.js';

export class RadioRig {
  private readonly radioShadow: Phaser.GameObjects.Ellipse;
  private readonly antennaSprite: Phaser.GameObjects.Image;
  private readonly radioSprite: Phaser.GameObjects.Image;
  private readonly tuningNeedle: Phaser.GameObjects.Rectangle;
  private readonly powerLed: Phaser.GameObjects.Arc;
  private readonly powerLedGlow: Phaser.GameObjects.Arc;
  private readonly radioDialGlow: Phaser.GameObjects.Image;
  private readonly batteriesShadow: Phaser.GameObjects.Ellipse;
  private readonly batteriesSprite: Phaser.GameObjects.Image;

  private readonly closeupBackdrop: Phaser.GameObjects.Rectangle;
  private readonly closeupContainer: Phaser.GameObjects.Container;
  private readonly closeupBody: Phaser.GameObjects.Image;
  private readonly closeupTuningNeedle: Phaser.GameObjects.Rectangle;
  private readonly closeupPowerLedGlow: Phaser.GameObjects.Arc;
  private readonly closeupDialGlow: Phaser.GameObjects.Image;
  private readonly closeupLedBars: Phaser.GameObjects.Rectangle[] = [];
  private closeupDisplayBezel!: Phaser.GameObjects.Graphics;
  private closeupDisplayTag!: Phaser.GameObjects.Text;
  private closeupGlassReadout!: Phaser.GameObjects.Text;

  private batteriesInstalled = false;
  private radioOn = false;
  private closeupOpen = false;
  private radioHolder: SeatRole | null = null;
  private mySeat: SeatRole | null = null;
  private stationIndex = 0;
  private anchorAt: number | null = null;
  private volumePercent = RADIO_DEFAULT_VOLUME;
  private antennaPose = 0;
  private tuningUntilMs = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly client: GameClient,
    private readonly audio: RetroAudio,
    private readonly cues: TableCueHelper
  ) {
    const pose = RADIO_TABLE_POSE;

    scene.add
      .ellipse(pose.x + 12, pose.y + 68, 232, 42, 0x12100e, 0.28)
      .setAngle(-10.9)
      .setDepth(14.05);

    this.radioShadow = scene.add
      .ellipse(pose.x + 8, pose.y + 73, 212, 26, 0x110e0c, 0.56)
      .setAngle(-10.9)
      .setDepth(14.1);

    const initPose = RADIO_ANTENNA_POSES[0]!;
    this.antennaSprite = scene.add
      .image(pose.antennaPivotX, pose.antennaPivotY, 'prop_radio_antenna')
      .setOrigin(0.5, 1)
      .setAngle(initPose.angle)
      .setScale(1, initPose.scaleY)
      .setDepth(14.6)
      .setInteractive({
        hitArea: new Phaser.Geom.Rectangle(-14, -6, 44, 146),
        hitAreaCallback: Phaser.Geom.Rectangle.Contains,
        useHandCursor: true
      });
    this.cues.bindHoverTint(this.antennaSprite);
    this.antennaSprite.on('pointerdown', () => this.client.triggerProp('radio_antenna'));

    const hit = pose.tableBodyHitArea;
    this.radioSprite = scene.add
      .image(pose.x, pose.y, 'prop_radio_off')
      .setDepth(15.1)
      .setInteractive({
        hitArea: new Phaser.Geom.Rectangle(hit.x, hit.y, hit.width, hit.height),
        hitAreaCallback: Phaser.Geom.Rectangle.Contains,
        useHandCursor: true
      });
    this.cues.bindHoverTint(this.radioSprite);
    this.radioSprite.on('pointerdown', () => {
      if (this.mySeat && this.radioHolder === this.mySeat) {
        this.openCloseup();
      } else {
        this.client.grabRadio();
      }
    });

    const initNeedle = getStationDialNeedlePose(0, 12, false);
    this.tuningNeedle = scene.add
      .rectangle(initNeedle.x, initNeedle.y, 2.5, 15, 0xe63f34, 0.96)
      .setAngle(-6)
      .setDepth(16);

    this.powerLedGlow = scene.add
      .circle(pose.x + 102, pose.y - 40, 9, 0x5be87c, 0.25)
      .setDepth(39.5)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);
    this.powerLed = scene.add
      .circle(pose.x + 102, pose.y - 40, 3.4, 0x663431, 0.96)
      .setDepth(40);

    this.radioDialGlow = scene.add
      .image(pose.x + 14, pose.y - 33, 'lamp_glow')
      .setScale(0.32, 0.12)
      .setAngle(-6)
      .setDepth(39)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false)
      .setAlpha(0.24);

    this.batteriesShadow = scene.add
      .ellipse(pose.batteriesX + 2, pose.batteriesY + 12, 58, 28, 0x161412, 0.36)
      .setAngle(6)
      .setDepth(14.1);
    this.batteriesSprite = scene.add
      .image(pose.batteriesX, pose.batteriesY, 'prop_batteries')
      .setAngle(6)
      .setDepth(15.2)
      .setInteractive({ useHandCursor: true });
    this.cues.bindHoverTint(this.batteriesSprite);
    this.batteriesSprite.on('pointerdown', () => this.client.triggerProp('radio_batteries'));

    this.closeupBackdrop = scene.add
      .rectangle(960, 540, 1920, 1080, 0x0c0805, 0.5)
      .setDepth(RADIO_CLOSEUP_POSE.backdropDepth)
      .setInteractive()
      .setVisible(false);
    this.closeupBackdrop.on('pointerdown', () => this.closeCloseup());

    const closeupShadow = scene.add
      .ellipse(22, 182, 535, 76, 0x0d0907, 0.56)
      .setAngle(-10.9);
    this.closeupBody = scene.add
      .image(0, 0, 'prop_radio_closeup_off')
      .setInteractive();

    const initCloseupNeedle = getStationDialNeedlePose(0, 12, true);
    this.closeupTuningNeedle = scene.add
      .rectangle(initCloseupNeedle.x, initCloseupNeedle.y, 4, 34, 0xe63f34, 0.98)
      .setAngle(-5);

    this.closeupPowerLedGlow = scene.add
      .circle(254.5, -100, 20, 0x5be87c, 0.28)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);

    this.closeupContainer = scene.add
      .container(RADIO_CLOSEUP_POSE.x, RADIO_CLOSEUP_POSE.y, [
        closeupShadow,
        this.closeupBody,
        this.closeupTuningNeedle,
        this.closeupPowerLedGlow
      ])
      .setDepth(RADIO_CLOSEUP_POSE.depth)
      .setVisible(false);

    this.createCloseupInstrumentation();
    this.createCloseupHardwareButtons();

    this.closeupDialGlow = scene.add
      .image(RADIO_CLOSEUP_POSE.x + 36, RADIO_CLOSEUP_POSE.y - 78, 'lamp_glow')
      .setScale(0.76, 0.28)
      .setAngle(-5)
      .setDepth(RADIO_CLOSEUP_POSE.glowDepth)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false)
      .setAlpha(0.24);

    scene.input.keyboard?.on('keydown-ESC', () => this.closeCloseup());

    this.audio.setRadioVolume(this.volumePercent);
    this.refreshInstrumentation();
  }

  private drawDisplayScreen(isOn: boolean): void {
    const w = RADIO_DISPLAY_SCREEN.width;
    const h = RADIO_DISPLAY_SCREEN.height;
    this.closeupDisplayBezel.clear();
    this.closeupDisplayBezel.fillStyle(0x232621, 0.98);
    this.closeupDisplayBezel.fillRoundedRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 5);
    this.closeupDisplayBezel.lineStyle(1.4, 0x62675d, 0.9);
    this.closeupDisplayBezel.strokeRoundedRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 5);
    this.closeupDisplayBezel.fillStyle(isOn ? 0x0d1811 : 0x090d0a, 0.96);
    this.closeupDisplayBezel.fillRoundedRect(-w / 2, -h / 2, w, h, 3);
    this.closeupDisplayBezel.lineStyle(1, isOn ? 0x386646 : 0x1e2620, 0.95);
    this.closeupDisplayBezel.strokeRoundedRect(-w / 2, -h / 2, w, h, 3);
  }

  private createCloseupInstrumentation(): void {
    const screen = this.scene.add
      .container(RADIO_DISPLAY_SCREEN.x, RADIO_DISPLAY_SCREEN.y)
      .setAngle(RADIO_DISPLAY_SCREEN.angle);

    this.closeupDisplayBezel = this.scene.add.graphics();
    this.drawDisplayScreen(false);
    screen.add(this.closeupDisplayBezel);

    this.closeupDisplayTag = this.scene.add
      .text(-35, -8, 'VOL', {
        fontFamily: '"Silkscreen", monospace',
        fontStyle: 'bold',
        fontSize: '9px',
        color: '#8da38e'
      })
      .setOrigin(0.5);
    screen.add(this.closeupDisplayTag);

    for (let i = 0; i < 10; i++) {
      const bar = this.scene.add.rectangle(-18 + i * 7, -8, 5, 10, 0x1e2820, 0.9);
      this.closeupLedBars.push(bar);
      screen.add(bar);
    }

    this.closeupGlassReadout = this.scene.add
      .text(0, 10, 'OFF · 70%', {
        fontFamily: '"Silkscreen", monospace',
        fontStyle: 'bold',
        fontSize: '10px',
        color: '#8a9588'
      })
      .setOrigin(0.5);
    screen.add(this.closeupGlassReadout);

    this.closeupContainer.add(screen);
  }

  private createCloseupHardwareButtons(): void {
    const bindCloseupControl = (
      spec: { x: number; y: number; width: number; height: number },
      radius: number,
      angleDeg: number,
      onPress: () => void
    ): void => {
      const w = spec.width - 2;
      const h = spec.height - 2;
      const highlight = this.scene.add.graphics().setPosition(spec.x, spec.y).setAngle(angleDeg);
      const drawHalo = (hover: boolean) => {
        highlight.clear();
        highlight.fillStyle(0xfff1c4, hover ? 0.22 : 0.08);
        highlight.fillRoundedRect(-w / 2, -h / 2, w, h, radius);
        highlight.lineStyle(hover ? 2.6 : 1.8, hover ? 0xffe07d : 0xf5ba4c, hover ? 0.98 : 0.65);
        highlight.strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
      };
      drawHalo(false);

      const zone = this.scene.add
        .zone(spec.x, spec.y, spec.width, spec.height)
        .setInteractive({ useHandCursor: true });

      zone.on('pointerover', () => drawHalo(true));
      zone.on('pointerout', () => drawHalo(false));
      zone.on('pointerdown', () => {
        this.scene.tweens.killTweensOf(highlight);
        highlight.setScale(0.9);
        drawHalo(true);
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
    };

    bindCloseupControl(RADIO_CLOSEUP_BUTTONS.power, 9, -5.2, () => this.triggerRadioPower());
    bindCloseupControl(RADIO_CLOSEUP_BUTTONS.volDown, 12, -4, () => this.client.stepRadioVolume(-1));
    bindCloseupControl(RADIO_CLOSEUP_BUTTONS.volUp, 12, -4, () => this.client.stepRadioVolume(1));
    bindCloseupControl(RADIO_CLOSEUP_BUTTONS.tune, 14, -3, () => this.triggerRadioTune());
  }

  public openCloseup(): void {
    if (this.closeupOpen) {
      return;
    }
    this.closeupOpen = true;
    this.closeupBackdrop.setVisible(true);
    this.closeupContainer.setVisible(true).setScale(0.76).setAlpha(0.7);
    this.closeupDialGlow.setVisible(this.radioOn);
    this.scene.tweens.killTweensOf(this.closeupContainer);
    this.scene.tweens.add({
      targets: this.closeupContainer,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 170,
      ease: 'Back.Out'
    });
  }

  public closeCloseup(notifyServer = true): void {
    if (!this.closeupOpen) {
      return;
    }
    this.closeupOpen = false;
    this.scene.tweens.killTweensOf(this.closeupContainer);
    this.closeupContainer.setVisible(false).setScale(1).setAlpha(1);
    this.closeupBackdrop.setVisible(false);
    this.closeupDialGlow.setVisible(false);
    if (notifyServer && this.mySeat && this.radioHolder === this.mySeat) {
      this.client.releaseRadio();
    }
  }

  private triggerRadioPower(): void {
    if (!this.batteriesInstalled) {
      this.animateMissingBatteries();
    }
    this.client.triggerProp('radio');
  }

  private triggerRadioTune(): void {
    if (!this.batteriesInstalled) {
      this.animateMissingBatteries();
      this.client.triggerProp('radio');
      return;
    }
    this.client.triggerProp(this.radioOn ? 'radio_tune' : 'radio');
  }

  private getLedBarStyle(index: number, litCount: number): { color: number; alpha: number } {
    if (index >= litCount) {
      return { color: 0x1b241d, alpha: 0.85 };
    }
    let color = 0x5be87c;
    if (index >= 8) {
      color = 0xf2b04c;
    } else if (index >= 6) {
      color = 0xb4dc62;
    }
    return { color, alpha: this.radioOn ? 0.98 : 0.45 };
  }

  private refreshInstrumentation(): void {
    this.drawDisplayScreen(this.radioOn);
    this.closeupDisplayTag.setColor(this.radioOn ? '#99e6ac' : '#6f7c6f');

    const litCount = getVolumeMeterSegments(this.volumePercent);
    for (let i = 0; i < this.closeupLedBars.length; i++) {
      const style = this.getLedBarStyle(i, litCount);
      this.closeupLedBars[i]!.setFillStyle(style.color, style.alpha);
    }

    const stationLabel = this.audio.getCurrentRadioStationLabel();
    const readoutText = this.radioOn ? `${this.volumePercent}% · ${stationLabel}` : `OFF · ${this.volumePercent}%`;
    const readoutColor = this.radioOn ? '#dff6b8' : '#7d887c';
    this.closeupGlassReadout.setText(readoutText).setColor(readoutColor);
  }

  private syncCloseupHolder(prevHolder: SeatRole | null, prevSeat: SeatRole | null): void {
    if (prevHolder === this.radioHolder && prevSeat === this.mySeat) {
      return;
    }
    if (this.mySeat && this.radioHolder === this.mySeat) {
      this.openCloseup();
    } else {
      this.closeCloseup(false);
    }
  }

  private syncAntennaPose(prevPose: number, nextPose: number): void {
    if (prevPose === nextPose) {
      return;
    }
    const targetPose = RADIO_ANTENNA_POSES[nextPose % RADIO_ANTENNA_POSES.length] ?? RADIO_ANTENNA_POSES[0]!;
    this.scene.tweens.killTweensOf(this.antennaSprite);
    this.scene.tweens.add({
      targets: this.antennaSprite,
      angle: targetPose.angle,
      scaleY: targetPose.scaleY,
      duration: 210,
      ease: 'Back.Out'
    });
  }

  private syncRadioPlayback(
    prevOn: boolean,
    prevStation: number,
    prevAnchorAt: number | null,
    state: TableState,
    serverNow: number
  ): void {
    const stationChanged = state.radioOn && (prevStation !== state.radioStation || prevAnchorAt !== state.radioAnchorAt);
    if (prevOn === state.radioOn && !stationChanged) {
      return;
    }
    const timing: RadioSyncTiming = {
      anchorAt: state.radioAnchorAt,
      tuningMs: state.radioTuningMs,
      nowMs: serverNow
    };
    const remainingStatic = this.audio.setRadioState(state.radioOn, true, state.radioStation, timing);
    if (!state.radioOn) {
      return;
    }
    this.tuningUntilMs = remainingStatic > 0 ? Date.now() + remainingStatic : 0;
    const stationIdx = this.audio.getCurrentRadioStationIndex();
    const stationCount = this.audio.getRadioStationCount();
    const tableNeedle = getStationDialNeedlePose(stationIdx, stationCount, false);
    const closeNeedle = getStationDialNeedlePose(stationIdx, stationCount, true);
    this.tuningNeedle.setPosition(tableNeedle.x, tableNeedle.y);
    this.closeupTuningNeedle.setPosition(closeNeedle.x, closeNeedle.y);
    this.refreshInstrumentation();
  }

  public sync(state: TableState, mySeat: SeatRole | null, serverNow: number): void {
    const prevHolder = this.radioHolder;
    const prevSeat = this.mySeat;
    const prevOn = this.radioOn;
    const prevStation = this.stationIndex;
    const prevAnchorAt = this.anchorAt;
    const prevPose = this.antennaPose;

    this.radioHolder = state.radioHolder;
    this.mySeat = mySeat;
    this.batteriesInstalled = state.radioBatteries;
    this.radioOn = state.radioOn;
    this.stationIndex = state.radioStation;
    this.anchorAt = state.radioAnchorAt;
    this.volumePercent = state.radioVolume;
    this.antennaPose = state.radioAntennaPose;

    this.batteriesShadow.setVisible(!state.radioBatteries);
    this.batteriesSprite.setVisible(!state.radioBatteries);
    this.radioSprite.setTexture(state.radioOn ? 'prop_radio_on' : 'prop_radio_off');
    this.closeupBody.setTexture(state.radioOn ? 'prop_radio_closeup_on' : 'prop_radio_closeup_off');
    this.radioDialGlow.setVisible(state.radioOn);
    this.closeupDialGlow.setVisible(this.closeupOpen && state.radioOn);
    this.powerLed.setFillStyle(state.radioOn ? 0x5be87c : 0x663431, 0.96);
    this.powerLedGlow.setVisible(state.radioOn);
    this.closeupPowerLedGlow.setVisible(state.radioOn);

    this.audio.setRadioVolume(state.radioVolume);
    this.refreshInstrumentation();
    this.syncCloseupHolder(prevHolder, prevSeat);
    this.syncAntennaPose(prevPose, state.radioAntennaPose);

    if (!state.radioOn) {
      this.tuningUntilMs = 0;
      this.scene.tweens.killTweensOf(this.tuningNeedle);
      this.scene.tweens.killTweensOf(this.closeupTuningNeedle);
    }

    this.syncRadioPlayback(prevOn, prevStation, prevAnchorAt, state, serverNow);
  }

  public update(time: number): void {
    if (!this.radioOn) {
      return;
    }
    const baseGlow = Date.now() < this.tuningUntilMs ? 0.22 : 0.24;
    const pulse = baseGlow + Math.sin(time * 0.008) * 0.04;
    this.radioDialGlow.setAlpha(pulse);
    if (this.closeupOpen) {
      this.closeupDialGlow.setAlpha(pulse);
    }
  }

  public animateBatteriesInsert(): void {
    const pose = RADIO_TABLE_POSE;
    this.audio.playBatterySnap();
    this.batteriesShadow.setVisible(false);
    this.batteriesSprite.setVisible(false);

    const flying = this.scene.add
      .image(pose.batteriesX, pose.batteriesY, 'prop_batteries')
      .setAngle(6)
      .setDepth(28);
    this.scene.tweens.add({
      targets: flying,
      x: pose.x + 6,
      y: pose.y + 8,
      scaleX: 0.72,
      scaleY: 0.72,
      alpha: 0,
      duration: 240,
      ease: 'Back.In',
      onComplete: () => {
        flying.destroy();
        if (!this.scene.sys.isActive()) {
          return;
        }
        this.bounceRadio(1.05, 0.95);
        this.cues.spawnFloatingCue(pose.x, pose.y - 102, '¡Pilas!');
      }
    });
  }

  public animateRadioToggle(
    isOn: boolean,
    stationIndex: number,
    anchorAt: number | null,
    tuningMs: number,
    serverNow: number
  ): void {
    const pose = RADIO_TABLE_POSE;
    this.audio.playRadioPowerSwitch(isOn);
    const timing: RadioSyncTiming = { anchorAt, tuningMs, nowMs: serverNow };
    const remainingStatic = this.audio.setRadioState(isOn, isOn, stationIndex, timing);
    this.bounceRadio(0.96, 0.96);
    const cueX = this.closeupOpen ? RADIO_CLOSEUP_POSE.x : pose.x;
    const cueY = this.closeupOpen ? RADIO_CLOSEUP_POSE.y - 252 : pose.y - 102;
    this.cues.spawnFloatingCue(cueX, cueY, isOn ? '¡Krrr... ♪!' : '¡Clic!');

    this.scene.tweens.killTweensOf(this.tuningNeedle);
    this.scene.tweens.killTweensOf(this.closeupTuningNeedle);
    if (!isOn) {
      this.tuningUntilMs = 0;
      this.refreshInstrumentation();
      return;
    }

    const scanDur = remainingStatic > 0 ? remainingStatic : tuningMs || RADIO_TURN_ON_TUNING_MS;
    this.animateDialSweep(this.audio.getCurrentRadioStationIndex(), Math.max(1200, scanDur));
    this.refreshInstrumentation();
  }

  public animateRadioTune(
    stationIndex: number,
    anchorAt: number | null,
    tuningMs: number,
    serverNow: number
  ): void {
    const pose = RADIO_TABLE_POSE;
    this.audio.playRadioDialDetent();
    const timing: RadioSyncTiming = { anchorAt, tuningMs, nowMs: serverNow };
    const remainingStatic = this.audio.tuneRadioStation(stationIndex, true, timing);
    this.bounceRadio(0.98, 0.98);
    const label = this.audio.getCurrentRadioStationLabel();
    const cueX = this.closeupOpen ? RADIO_CLOSEUP_POSE.x : pose.x;
    const cueY = this.closeupOpen ? RADIO_CLOSEUP_POSE.y - 252 : pose.y - 102;
    this.cues.spawnFloatingCue(cueX, cueY, `¡${label} ♪!`);
    const scanDur = remainingStatic > 0 ? remainingStatic : tuningMs || RADIO_CHANGE_TUNING_MS;
    this.animateDialSweep(this.audio.getCurrentRadioStationIndex(), Math.max(850, scanDur));
    this.refreshInstrumentation();
  }

  public animateRadioVolume(_volumePercent: number): void {
    this.audio.playRadioDialDetent();
    this.refreshInstrumentation();
  }

  public animateRadioAntenna(): void {
    this.audio.playRadioAntennaMove();
    this.cues.spawnFloatingCue(RADIO_TABLE_POSE.antennaPivotX, RADIO_TABLE_POSE.y - 110, '*clac*');
  }

  private animateDialSweep(stationIdx: number, scanDur: number): void {
    this.sweepSingleNeedle(this.tuningNeedle, stationIdx, scanDur, false);
    this.sweepSingleNeedle(this.closeupTuningNeedle, stationIdx, scanDur, true);
  }

  private sweepSingleNeedle(
    needle: Phaser.GameObjects.Rectangle,
    stationIdx: number,
    scanDur: number,
    closeup: boolean
  ): void {
    this.scene.tweens.killTweensOf(needle);
    const stationCount = this.audio.getRadioStationCount();
    const minPose = getStationDialNeedlePose(0, stationCount, closeup);
    const maxPose = getStationDialNeedlePose(stationCount - 1, stationCount, closeup);
    const targetPose = getStationDialNeedlePose(stationIdx, stationCount, closeup);
    this.tuningUntilMs = Date.now() + scanDur;

    const swing = closeup ? 36 : 16;
    const midAX = Math.max(minPose.x, Math.min(maxPose.x, targetPose.x + (stationIdx % 2 === 0 ? swing : -swing)));
    const midBX = Math.max(minPose.x, Math.min(maxPose.x, targetPose.x + (stationIdx % 2 === 0 ? -swing * 0.55 : swing * 0.55)));
    const spanX = Math.max(1, maxPose.x - minPose.x);
    const midAT = (midAX - minPose.x) / spanX;
    const midBT = (midBX - minPose.x) / spanX;

    this.scene.tweens.chain({
      targets: needle,
      tweens: [
        {
          x: midAX,
          y: minPose.y + midAT * (maxPose.y - minPose.y),
          duration: Math.round(scanDur * 0.42),
          ease: 'Sine.InOut'
        },
        {
          x: midBX,
          y: minPose.y + midBT * (maxPose.y - minPose.y),
          duration: Math.round(scanDur * 0.34),
          ease: 'Sine.InOut'
        },
        {
          x: targetPose.x,
          y: targetPose.y,
          duration: Math.round(scanDur * 0.24),
          ease: 'Quad.Out'
        }
      ]
    });
  }

  private animateMissingBatteries(): void {
    const targets = this.closeupOpen ? this.closeupContainer : this.radioSprite;
    this.scene.tweens.killTweensOf(targets);
    targets.setAngle(0);
    this.scene.tweens.chain({
      targets,
      tweens: [
        { angle: -2.6, duration: 55, ease: 'Sine.Out' },
        { angle: 2.6, duration: 65, ease: 'Sine.InOut' },
        { angle: 0, duration: 55, ease: 'Sine.Out' }
      ],
      onComplete: () => {
        if (this.scene.sys.isActive()) {
          targets.setAngle(0);
        }
      }
    });
  }

  private bounceRadio(peakX: number, peakY: number): void {
    const target = this.closeupOpen ? this.closeupContainer : this.radioSprite;
    this.scene.tweens.killTweensOf(target);
    target.setScale(1, 1);
    this.scene.tweens.chain({
      targets: target,
      tweens: [
        { scaleX: peakX, scaleY: peakY, duration: 70, ease: 'Quad.Out' },
        { scaleX: 1, scaleY: 1, duration: 95, ease: 'Back.Out' }
      ],
      onComplete: () => {
        if (this.scene.sys.isActive()) {
          target.setScale(1, 1);
        }
      }
    });
  }

  public getSnapshot(): {
    batteries: boolean;
    on: boolean;
    closeupOpen: boolean;
    dialGlowVisible: boolean;
    batteriesSpriteVisible: boolean;
    stationIndex: number;
    needleX: number;
    volume: number;
    antennaPose: number;
    antennaAngle: number;
  } {
    return {
      batteries: this.batteriesInstalled,
      on: this.radioOn,
      closeupOpen: this.closeupOpen,
      dialGlowVisible: this.radioDialGlow.visible,
      batteriesSpriteVisible: this.batteriesSprite.visible,
      stationIndex: this.audio.getCurrentRadioStationIndex(),
      needleX: Number(this.tuningNeedle.x.toFixed(1)),
      volume: this.volumePercent,
      antennaPose: this.antennaPose,
      antennaAngle: Number(this.antennaSprite.angle.toFixed(1))
    };
  }
}
