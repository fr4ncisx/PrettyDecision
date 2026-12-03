import type Phaser from 'phaser';
import type { DrinkChoice, PlayerProfile, PropType, SeatRole, TableState } from '../../../../shared/protocol.js';
import {
  DRINK_MENU_CARD_POSE,
  DRINK_SWITCH_ANIMATION,
  getDrinkMenuCardTexture,
  getDrinkSwitchTiming,
  getHotWaterPourFrame,
  getMateTexture,
  getSteamAppearance
} from '../../art/drinkAppearance.js';
import type { RetroAudio } from '../../audio/retroAudio.js';
import type { GameClient } from '../../net/gameClient.js';
import type { TableCueHelper } from './TableCueHelper.js';

interface DrinkPieceSpec {
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  baseX: number;
  baseY: number;
  shadowBaseX: number;
  shadowBaseY: number;
  shadowRestAlpha: number;
}

interface DrinkRig {
  isLocal: boolean;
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
  waterPourFx: Phaser.GameObjects.Graphics;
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
  lastConnected: boolean;
  lastDrinkStyle: DrinkChoice | null;
  switching: boolean;
  switchGen: number;
  switchEvents: Phaser.Time.TimerEvent[];
}

export class DrinkRigController {
  private localDrink: DrinkRig;
  private oppDrink: DrinkRig;
  private switchCardShadow: Phaser.GameObjects.Ellipse;
  private switchCard: Phaser.GameObjects.Image;
  private switchCardHovered = false;
  private switchLockUntilMs = 0;

  constructor(
    private scene: Phaser.Scene,
    private client: GameClient,
    private audio: RetroAudio,
    private cues: TableCueHelper,
    private onNotice: (text: string) => void
  ) {
    this.oppDrink = this.createDrinkRig(false);
    this.localDrink = this.createDrinkRig(true);

    this.switchCardShadow = scene.add
      .ellipse(
        DRINK_MENU_CARD_POSE.shadowX,
        DRINK_MENU_CARD_POSE.shadowY,
        DRINK_MENU_CARD_POSE.shadowWidth,
        DRINK_MENU_CARD_POSE.shadowHeight,
        0x161412,
        0.42
      )
      .setAngle(DRINK_MENU_CARD_POSE.angle)
      .setDepth(DRINK_MENU_CARD_POSE.shadowDepth)
      .setVisible(false);

    this.switchCard = scene.add
      .image(DRINK_MENU_CARD_POSE.x, DRINK_MENU_CARD_POSE.y, 'prop_drink_card_mate')
      .setAngle(DRINK_MENU_CARD_POSE.angle)
      .setDepth(DRINK_MENU_CARD_POSE.depth)
      .setVisible(false)
      .setInteractive({ useHandCursor: true });

    this.cues.bindHoverTint(this.switchCard);

    this.switchCard.on('pointerover', () => {
      this.switchCardHovered = true;
      this.tweenSwitchCardPose(1.05, -3, 1.5, 110, 'Quad.Out');
    });
    this.switchCard.on('pointerout', () => {
      this.switchCardHovered = false;
      this.tweenSwitchCardPose(1, 0, 0, 120, 'Quad.Out');
    });
    this.switchCard.on('pointerdown', () => {
      if (this.localDrink.switching || Date.now() < this.switchLockUntilMs) {
        return;
      }
      this.switchLockUntilMs = Date.now() + 250;
      this.scene.tweens.killTweensOf(this.switchCard);
      this.scene.tweens.add({
        targets: this.switchCard,
        scaleX: 0.92,
        scaleY: 0.9,
        y: DRINK_MENU_CARD_POSE.y + 2,
        angle: DRINK_MENU_CARD_POSE.angle - 4,
        duration: 75,
        yoyo: true,
        ease: 'Quad.Out',
        onComplete: () => {
          if (!this.scene.sys.isActive()) {
            return;
          }
          const targetScale = this.switchCardHovered ? 1.05 : 1;
          const targetYOffset = this.switchCardHovered ? -3 : 0;
          const targetAngleOffset = this.switchCardHovered ? 1.5 : 0;
          this.tweenSwitchCardPose(targetScale, targetYOffset, targetAngleOffset, 100, 'Back.Out');
        }
      });
      this.client.switchDrink();
    });
  }

  public updateDrinks(me: PlayerProfile, opp: PlayerProfile): void {
    this.updateDrinkRig(this.localDrink, me);
    this.updateDrinkRig(this.oppDrink, opp);
    this.switchCardShadow.setVisible(me.connected);
    this.switchCard
      .setVisible(me.connected)
      .setTexture(getDrinkMenuCardTexture(me.drinkStyle));
  }

  public getSwitchCardSnapshot() {
    return {
      visible: this.switchCard.visible,
      x: this.switchCard.x,
      y: this.switchCard.y,
      angle: this.switchCard.angle,
      scaleX: this.switchCard.scaleX,
      scaleY: this.switchCard.scaleY,
      depth: this.switchCard.depth,
      texture: this.switchCard.texture.key
    };
  }

  public getDrinkSnapshot() {
    const readRig = (rig: DrinkRig) => ({
      switching: rig.switching,
      drinkStyle: rig.lastDrinkStyle,
      mug: { visible: rig.mug.visible, x: rig.mug.x, y: rig.mug.y, angle: rig.mug.angle },
      mate: { visible: rig.mate.visible, x: rig.mate.x, y: rig.mate.y, angle: rig.mate.angle },
      termo: { visible: rig.termo.visible, x: rig.termo.x, y: rig.termo.y, angle: rig.termo.angle },
      yerba: { visible: rig.yerba.visible, x: rig.yerba.x, y: rig.yerba.y, angle: rig.yerba.angle },
      steamVisible: rig.steamDots.some((dot) => dot.visible)
    });
    return {
      local: readRig(this.localDrink),
      opp: readRig(this.oppDrink)
    };
  }

  private tweenSwitchCardPose(
    scale: number,
    yOffset: number,
    angleOffset: number,
    duration: number,
    ease: string
  ): void {
    this.scene.tweens.killTweensOf(this.switchCard);
    this.scene.tweens.add({
      targets: this.switchCard,
      scaleX: scale,
      scaleY: scale,
      y: DRINK_MENU_CARD_POSE.y + yOffset,
      angle: DRINK_MENU_CARD_POSE.angle + angleOffset,
      duration,
      ease
    });
  }

  public updateSteam(time: number): void {
    this.updateRigSteam(this.localDrink, time);
    this.updateRigSteam(this.oppDrink, time);
  }

  public handlePropFx(
    isLocal: boolean,
    key: PropType,
    variant: number | undefined,
    playerSeat: SeatRole,
    latestState: TableState | null
  ): void {
    const rig = isLocal ? this.localDrink : this.oppDrink;
    const mugCueY = isLocal ? 706 : 162;
    const mateCueY = isLocal ? 692 : 162;

    if (key === 'mug_sip') {
      this.audio.playCoffeeSip();
      this.bounceDrink(rig.mug, rig.mugBaseY, 20, 150);
      this.cues.spawnFloatingCue(1712, mugCueY, '*glup*');
    } else if (key === 'mug_refill') {
      this.audio.playCoffeeRefill();
      this.cues.spawnFloatingCue(1712, mugCueY, '*sirviendo café*');
    } else if (key === 'mate_yerba') {
      this.audio.playYerbaPour();
      this.animateYerbaPour(rig, mateCueY);
    } else if (key === 'mate_cebar') {
      this.audio.playWaterPour();
      this.cues.spawnFloatingCue(1654, mateCueY, '*cebando*');
    } else if (key === 'mate_sip') {
      const isLastSip = variant === 1;
      this.audio.playMateSip(isLastSip);
      this.bounceDrink(rig.mate, rig.mateBaseY, 18, isLastSip ? 210 : 150);
      const isWashedNow = latestState?.players[playerSeat].mateStage === 'washed';
      this.cues.spawnFloatingCue(
        1654,
        mateCueY,
        isWashedNow ? '*mate lavado*' : isLastSip ? '*rrrup...*' : '*mate*'
      );
    } else if (key === 'mate_empty') {
      this.audio.playYerbaEmpty();
      this.scene.tweens.killTweensOf(rig.mate);
      rig.mate.setPosition(1654, rig.mateBaseY).setAngle(0);
      this.scene.tweens.add({
        targets: rig.mate,
        angle: -26,
        y: rig.mateBaseY - 22,
        duration: 190,
        ease: 'Back.Out',
        yoyo: true,
        onComplete: () => rig.mate.setAngle(0).setY(rig.mateBaseY)
      });
      this.cues.spawnFloatingCue(1654, mateCueY, '*cambiando yerba*');
    } else if (key === 'drink_switch') {
      const switchedToMate = latestState?.players[playerSeat].drinkStyle === 'mate';
      this.audio.playDrinkSwitch(switchedToMate ? 'mate' : 'coffee');
    }
  }

  public clear(): void {
    this.cancelDrinkSwitch(this.localDrink);
    this.cancelDrinkSwitch(this.oppDrink);
  }

  private bounceDrink(
    target: Phaser.GameObjects.Image,
    baseY: number,
    liftPx: number,
    duration: number
  ): void {
    this.scene.tweens.killTweensOf(target);
    target.setY(baseY);
    this.scene.tweens.add({
      targets: target,
      y: baseY - liftPx,
      duration,
      ease: 'Quad.Out',
      yoyo: true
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

    const mugShadow = this.scene.add
      .ellipse(1708, mugBaseY + 32, 192, 128, 0x161412, 0.42)
      .setDepth(14)
      .setVisible(false);
    const mug = this.scene.add
      .image(1712, mugBaseY, 'prop_mug_3')
      .setDepth(15)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    const carafe = this.scene.add
      .image(1836, mugBaseY - 118, 'prop_carafe')
      .setDepth(19)
      .setAlpha(0)
      .setVisible(false);
    const coffeeStream = this.scene.add
      .image(1723, mugBaseY - 101, 'coffee_stream')
      .setOrigin(0.68, 0)
      .setDepth(17)
      .setAlpha(0)
      .setVisible(false);

    const mateShadow = this.scene.add
      .ellipse(1654, mateBaseY + 86, 160, 76, 0x161412, 0.44)
      .setDepth(14)
      .setVisible(false);
    const mate = this.scene.add
      .image(1654, mateBaseY, 'prop_mate_0')
      .setDepth(15)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    const termoShadow = this.scene.add
      .ellipse(termoBaseX, termoBaseY + 126, 134, 60, 0x161412, 0.44)
      .setDepth(14)
      .setVisible(false);
    const termo = this.scene.add
      .image(termoBaseX, termoBaseY, 'prop_termo')
      .setDepth(16)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    const yerbaShadow = this.scene.add
      .ellipse(yerbaBaseX, yerbaBaseY + 104, 132, 48, 0x161412, 0.44)
      .setDepth(14)
      .setVisible(false);
    const yerba = this.scene.add
      .image(yerbaBaseX, yerbaBaseY, 'prop_yerba')
      .setDepth(18)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);

    const waterStream = this.scene.add
      .image(1657, mateBaseY - 151, 'water_stream')
      .setOrigin(0.5, 0)
      .setDepth(15.5)
      .setAlpha(0)
      .setVisible(false);
    const waterPourFx = this.scene.add.graphics().setDepth(15.7);
    const yerbaStream = this.scene.add
      .image(1654, mateBaseY - 152, 'yerba_stream')
      .setOrigin(0.5, 0)
      .setDepth(15.5)
      .setAlpha(0)
      .setVisible(false);

    const steamDots: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < 3; i++) {
      const dot = this.scene.add
        .image(1704, steamStartY - i * 28, 'steam_puff')
        .setOrigin(0.5, 1)
        .setDepth(19)
        .setAlpha(0.5)
        .setVisible(false);
      steamDots.push(dot);
    }

    if (isLocal) {
      this.cues.bindHoverTint(mug);
      this.cues.bindHoverTint(mate);
      this.cues.bindHoverTint(termo);
      this.cues.bindHoverTint(yerba);
      mug.on('pointerdown', () => {
        if (!this.localDrink.switching) {
          this.client.sipMug();
        }
      });
      mate.on('pointerdown', () => {
        if (!this.localDrink.switching) {
          this.client.sipMate();
        }
      });
      termo.on('pointerdown', () => {
        if (!this.localDrink.switching) {
          this.client.cebarMate();
        }
      });
      yerba.on('pointerdown', () => {
        if (!this.localDrink.switching) {
          this.client.pourYerba();
        }
      });
    } else {
      mug.on('pointerdown', () => this.onNotice('Esa taza no es tuya.'));
      mate.on('pointerdown', () => this.onNotice('Ese mate no es tuyo.'));
      termo.on('pointerdown', () => this.onNotice('Ese mate no es tuyo.'));
      yerba.on('pointerdown', () => this.onNotice('Ese mate no es tuyo.'));
    }

    return {
      isLocal,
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
      waterPourFx,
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
      steamEndY,
      lastConnected: false,
      lastDrinkStyle: null,
      switching: false,
      switchGen: 0,
      switchEvents: []
    };
  }

  private getDrinkPieces(rig: DrinkRig, drinkStyle: DrinkChoice): DrinkPieceSpec[] {
    if (drinkStyle === 'coffee') {
      return [
        {
          sprite: rig.mug,
          shadow: rig.mugShadow,
          baseX: 1712,
          baseY: rig.mugBaseY,
          shadowBaseX: 1708,
          shadowBaseY: rig.mugBaseY + 32,
          shadowRestAlpha: 0.42
        }
      ];
    }
    return [
      {
        sprite: rig.mate,
        shadow: rig.mateShadow,
        baseX: 1654,
        baseY: rig.mateBaseY,
        shadowBaseX: 1654,
        shadowBaseY: rig.mateBaseY + 86,
        shadowRestAlpha: 0.44
      },
      {
        sprite: rig.termo,
        shadow: rig.termoShadow,
        baseX: rig.termoBaseX,
        baseY: rig.termoBaseY,
        shadowBaseX: rig.termoBaseX,
        shadowBaseY: rig.termoBaseY + 126,
        shadowRestAlpha: 0.44
      },
      {
        sprite: rig.yerba,
        shadow: rig.yerbaShadow,
        baseX: rig.yerbaBaseX,
        baseY: rig.yerbaBaseY,
        shadowBaseX: rig.yerbaBaseX,
        shadowBaseY: rig.yerbaBaseY + 104,
        shadowRestAlpha: 0.44
      }
    ];
  }

  private resetPieceToRest(piece: DrinkPieceSpec): void {
    this.scene.tweens.killTweensOf([piece.sprite, piece.shadow]);
    piece.sprite.setPosition(piece.baseX, piece.baseY).setAngle(0).setScale(1, 1);
    piece.shadow
      .setPosition(piece.shadowBaseX, piece.shadowBaseY)
      .setScale(1, 1)
      .setAlpha(piece.shadowRestAlpha);
  }

  private cancelDrinkSwitch(rig: DrinkRig): void {
    rig.switchGen += 1;
    rig.switching = false;
    for (const evt of rig.switchEvents) {
      evt.remove(false);
    }
    rig.switchEvents = [];
    for (const piece of [...this.getDrinkPieces(rig, 'coffee'), ...this.getDrinkPieces(rig, 'mate')]) {
      this.resetPieceToRest(piece);
    }
  }

  private syncSteamDots(rig: DrinkRig, player: PlayerProfile, visible: boolean): void {
    const isCoffee = player.connected && player.drinkStyle === 'coffee';
    const isMate = player.connected && player.drinkStyle === 'mate';
    const hasCoffeeSteam = isCoffee && (player.coffeeLevel > 0 || player.coffeeRefilling);
    const hasMateSteam = isMate && (player.mateWaterLevel > 0 || player.mateCebando);
    rig.steamX = isMate ? 1652 : 1704;
    rig.steamStartY = isMate ? rig.mateBaseY - 28 : rig.mugBaseY - 44;
    rig.steamEndY = rig.steamStartY - 108;
    for (const dot of rig.steamDots) {
      dot.setVisible(visible && (hasCoffeeSteam || hasMateSteam));
    }
  }

  private clearActivePouring(rig: DrinkRig): void {
    rig.pouringCoffeeActive = false;
    this.scene.tweens.killTweensOf([rig.carafe, rig.coffeeStream]);
    rig.carafe.setVisible(false).setAlpha(0).setAngle(0);
    rig.coffeeStream.setVisible(false).setAlpha(0).setScale(1, 1);

    rig.pouringWaterActive = false;
    this.scene.tweens.killTweensOf([rig.termo, rig.waterStream, rig.yerba, rig.yerbaStream]);
    rig.waterStream.setVisible(false).setAlpha(0).setScale(1, 1);
    rig.waterPourFx.clear();
    rig.yerbaStream.setVisible(false).setAlpha(0).setScale(1, 1);
  }

  private animatePieceExit(piece: DrinkPieceSpec, gen: number, rig: DrinkRig): void {
    this.scene.tweens.killTweensOf([piece.sprite, piece.shadow]);
    piece.sprite.setVisible(true);
    piece.shadow.setVisible(true);
    this.scene.tweens.add({
      targets: piece.sprite,
      y: piece.baseY + DRINK_SWITCH_ANIMATION.liftY,
      angle: DRINK_SWITCH_ANIMATION.exitAngle,
      duration: 110,
      ease: 'Quad.Out'
    });
    this.scene.tweens.add({
      targets: piece.sprite,
      x: DRINK_SWITCH_ANIMATION.offscreenX,
      duration: DRINK_SWITCH_ANIMATION.exitDurationMs,
      ease: 'Cubic.In',
      onComplete: () => {
        if (!this.scene.sys.isActive() || rig.switchGen !== gen) {
          return;
        }
        piece.sprite.setVisible(false);
        piece.shadow.setVisible(false);
        this.resetPieceToRest(piece);
      }
    });
    this.scene.tweens.add({
      targets: piece.shadow,
      x: DRINK_SWITCH_ANIMATION.offscreenX,
      scaleX: 0.78,
      scaleY: 0.72,
      alpha: 0.14,
      duration: DRINK_SWITCH_ANIMATION.exitDurationMs,
      ease: 'Cubic.In'
    });
  }

  private animatePieceEnter(
    piece: DrinkPieceSpec,
    enterDurationMs: number,
    gen: number,
    rig: DrinkRig,
    onLanded?: () => void
  ): void {
    if (!this.scene.sys.isActive() || rig.switchGen !== gen) {
      return;
    }
    this.scene.tweens.killTweensOf([piece.sprite, piece.shadow]);
    piece.sprite
      .setPosition(DRINK_SWITCH_ANIMATION.offscreenX, piece.baseY + DRINK_SWITCH_ANIMATION.liftY)
      .setAngle(DRINK_SWITCH_ANIMATION.enterStartAngle)
      .setScale(1, 1)
      .setVisible(true);
    piece.shadow
      .setPosition(DRINK_SWITCH_ANIMATION.offscreenX, piece.shadowBaseY)
      .setScale(0.78, 0.72)
      .setAlpha(0.14)
      .setVisible(true);

    this.scene.tweens.add({
      targets: piece.shadow,
      x: piece.shadowBaseX,
      duration: enterDurationMs,
      ease: 'Cubic.Out',
      onComplete: () => {
        if (!this.scene.sys.isActive() || rig.switchGen !== gen) {
          return;
        }
        this.scene.tweens.add({
          targets: piece.shadow,
          scaleX: 1,
          scaleY: 1,
          alpha: piece.shadowRestAlpha,
          duration: DRINK_SWITCH_ANIMATION.settleDurationMs,
          ease: 'Quad.Out'
        });
      }
    });

    this.scene.tweens.add({
      targets: piece.sprite,
      x: piece.baseX,
      duration: enterDurationMs,
      ease: 'Cubic.Out',
      onComplete: () => {
        if (!this.scene.sys.isActive() || rig.switchGen !== gen) {
          return;
        }
        this.scene.tweens.add({
          targets: piece.sprite,
          y: piece.baseY + DRINK_SWITCH_ANIMATION.landBounceY,
          angle: 0,
          duration: Math.round(DRINK_SWITCH_ANIMATION.settleDurationMs * 0.55),
          ease: 'Quad.Out',
          onComplete: () => {
            if (!this.scene.sys.isActive() || rig.switchGen !== gen) {
              return;
            }
            this.scene.tweens.add({
              targets: piece.sprite,
              y: piece.baseY,
              duration: Math.round(DRINK_SWITCH_ANIMATION.settleDurationMs * 0.45),
              ease: 'Quad.Out',
              onComplete: () => {
                if (!this.scene.sys.isActive() || rig.switchGen !== gen) {
                  return;
                }
                onLanded?.();
              }
            });
          }
        });
      }
    });
  }

  private startDrinkSwapAnimation(rig: DrinkRig, fromDrink: DrinkChoice, player: PlayerProfile): void {
    this.cancelDrinkSwitch(rig);
    this.clearActivePouring(rig);
    const gen = ++rig.switchGen;
    rig.switching = true;
    this.syncSteamDots(rig, player, false);

    for (const piece of this.getDrinkPieces(rig, player.drinkStyle)) {
      piece.sprite.setVisible(false);
      piece.shadow.setVisible(false);
    }

    for (const piece of this.getDrinkPieces(rig, fromDrink)) {
      this.animatePieceExit(piece, gen, rig);
    }

    const timing = getDrinkSwitchTiming(player.drinkStyle);
    if (player.drinkStyle === 'coffee') {
      const [mugPiece] = this.getDrinkPieces(rig, 'coffee');
      if (!mugPiece) {
        rig.switching = false;
        return;
      }
      mugPiece.sprite.setTexture(`prop_mug_${player.coffeeLevel}`);
      const evt = this.scene.time.delayedCall(timing.enterStartMs, () => {
        this.animatePieceEnter(mugPiece, DRINK_SWITCH_ANIMATION.coffeeEnterDurationMs, gen, rig, () => {
          rig.switching = false;
          this.syncSteamDots(rig, player, true);
          this.cues.spawnFloatingCue(1712, rig.isLocal ? 706 : 162, '¡Café!');
        });
      });
      rig.switchEvents.push(evt);
      return;
    }

    const [matePiece, termoPiece, yerbaPiece] = this.getDrinkPieces(rig, 'mate');
    if (!matePiece || !termoPiece || !yerbaPiece) {
      rig.switching = false;
      return;
    }
    matePiece.sprite.setTexture(getMateTexture(player));

    rig.switchEvents.push(
      this.scene.time.delayedCall(timing.mateEnterDelayMs, () => {
        this.animatePieceEnter(matePiece, DRINK_SWITCH_ANIMATION.mateEnterDurationMs, gen, rig, () => {
          this.syncSteamDots(rig, player, true);
          this.cues.spawnFloatingCue(1654, rig.isLocal ? 692 : 162, '¡Mate!');
        });
      }),
      this.scene.time.delayedCall(timing.termoEnterDelayMs, () => {
        this.animatePieceEnter(termoPiece, DRINK_SWITCH_ANIMATION.termoEnterDurationMs, gen, rig);
      }),
      this.scene.time.delayedCall(timing.yerbaEnterDelayMs, () => {
        this.animatePieceEnter(yerbaPiece, DRINK_SWITCH_ANIMATION.yerbaEnterDurationMs, gen, rig, () => {
          rig.switching = false;
        });
      })
    );
  }

  private updateDrinkRig(rig: DrinkRig, player: PlayerProfile): void {
    if (!player.connected) {
      this.cancelDrinkSwitch(rig);
      this.clearActivePouring(rig);
      rig.lastConnected = false;
      rig.lastDrinkStyle = null;
      for (const piece of [...this.getDrinkPieces(rig, 'coffee'), ...this.getDrinkPieces(rig, 'mate')]) {
        piece.sprite.setVisible(false);
        piece.shadow.setVisible(false);
      }
      this.syncSteamDots(rig, player, false);
      return;
    }

    const prevConnected = rig.lastConnected;
    const prevDrinkStyle = rig.lastDrinkStyle;
    rig.lastConnected = true;
    rig.lastDrinkStyle = player.drinkStyle;

    if (prevConnected && prevDrinkStyle !== null && prevDrinkStyle !== player.drinkStyle) {
      this.startDrinkSwapAnimation(rig, prevDrinkStyle, player);
      return;
    }

    if (rig.switching) {
      rig.mug.setTexture(`prop_mug_${player.coffeeLevel}`);
      rig.mate.setTexture(getMateTexture(player));
      return;
    }

    const isCoffee = player.drinkStyle === 'coffee';
    const isMate = player.drinkStyle === 'mate';

    if (!isCoffee) {
      rig.pouringCoffeeActive = false;
      this.scene.tweens.killTweensOf([rig.carafe, rig.coffeeStream]);
      rig.carafe.setVisible(false).setAlpha(0).setAngle(0);
      rig.coffeeStream.setVisible(false).setAlpha(0).setScale(1, 1);
    }
    if (!isMate) {
      rig.pouringWaterActive = false;
      this.scene.tweens.killTweensOf([rig.termo, rig.waterStream, rig.yerba, rig.yerbaStream]);
      rig.termo.setPosition(rig.termoBaseX, rig.termoBaseY).setAngle(0);
      rig.yerba.setPosition(rig.yerbaBaseX, rig.yerbaBaseY).setAngle(0);
      rig.waterStream.setVisible(false).setAlpha(0).setScale(1, 1);
      rig.yerbaStream.setVisible(false).setAlpha(0).setScale(1, 1);
    }

    rig.mug.setVisible(isCoffee).setTexture(`prop_mug_${player.coffeeLevel}`);
    rig.mugShadow.setVisible(isCoffee);
    this.setCoffeePourVisible(rig, isCoffee && player.coffeeRefilling);

    rig.mate.setVisible(isMate).setTexture(getMateTexture(player));
    rig.mateShadow.setVisible(isMate);
    rig.termo.setVisible(isMate);
    rig.termoShadow.setVisible(isMate);
    rig.yerba.setVisible(isMate);
    rig.yerbaShadow.setVisible(isMate);
    this.setMateCebarVisible(rig, isMate && player.mateCebando);

    this.syncSteamDots(rig, player, true);
  }

  private updateRigSteam(rig: DrinkRig, time: number): void {
    const span = rig.steamStartY - rig.steamEndY;
    for (let i = 0; i < rig.steamDots.length; i++) {
      const dot = rig.steamDots[i];
      if (!dot || !dot.visible) {
        continue;
      }
      const pose = getSteamAppearance(time, i);
      dot.setPosition(rig.steamX + pose.x, rig.steamStartY - pose.progress * span);
      dot.setAlpha(pose.alpha).setScale(pose.scaleX, pose.scaleY).setAngle(pose.angle);
    }

    rig.waterPourFx.clear();
    if (!rig.pouringWaterActive || !rig.waterStream.visible) {
      return;
    }

    const pour = getHotWaterPourFrame(rig.mateBaseY, time);
    for (let i = 0; i < pour.points.length - 1; i++) {
      const a = pour.points[i]!;
      const b = pour.points[i + 1]!;
      rig.waterPourFx.lineStyle(a.width, 0xd8eef4, 0.44);
      rig.waterPourFx.lineBetween(a.x, a.y, b.x, b.y);
      rig.waterPourFx.lineStyle(Math.max(1.2, a.width * 0.36), 0xf7fcfd, 0.78);
      rig.waterPourFx.lineBetween(a.x - 0.5, a.y, b.x - 0.5, b.y);
    }
    for (const bead of pour.beads) {
      rig.waterPourFx.fillStyle(0xffffff, bead.alpha);
      rig.waterPourFx.fillCircle(bead.x, bead.y, bead.radius);
    }
    rig.waterPourFx.lineStyle(1.4, 0xeef8fa, pour.rippleAlpha);
    rig.waterPourFx.strokeEllipse(pour.impactX, pour.impactY, pour.rippleRadius * 2, pour.rippleRadius * 0.7);
    rig.waterPourFx.fillStyle(0xf5f9fa, pour.steamAlpha);
    rig.waterPourFx.fillEllipse(pour.impactX - 3, pour.impactY - 9, 18, 10);
  }

  private animateYerbaPour(rig: DrinkRig, cueY: number): void {
    this.scene.tweens.killTweensOf(rig.yerba);
    this.scene.tweens.killTweensOf(rig.yerbaStream);
    rig.yerba.setPosition(rig.yerbaBaseX, rig.yerbaBaseY).setAngle(0);
    rig.yerbaStream
      .setVisible(true)
      .setAlpha(0)
      .setScale(1, 0.78)
      .setPosition(1654, rig.mateBaseY - 152);

    this.scene.tweens.chain({
      targets: rig.yerba,
      tweens: [
        {
          x: 1744,
          y: rig.mateBaseY - 138,
          angle: -42,
          duration: 210,
          ease: 'Quad.Out',
          onComplete: () => {
            rig.yerbaStream.setAlpha(0.95);
            this.scene.tweens.add({
              targets: rig.yerbaStream,
              y: rig.mateBaseY - 118,
              alpha: 0.25,
              duration: 380,
              onComplete: () => {
                rig.yerbaStream.setVisible(false);
                this.scene.tweens.add({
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
        }
      ]
    });
    this.cues.spawnFloatingCue(1654, cueY, '*poniendo yerba*');
  }

  private setPouringTransition(opts: {
    vessel: Phaser.GameObjects.Image;
    stream: Phaser.GameObjects.Image;
    active: boolean;
    isStillActive: () => boolean;
    startPos?: { x: number; y: number };
    pourTarget: { x: number; y: number; angle: number; alpha?: number };
    restTarget: { x: number; y?: number; alpha?: number; hideVessel?: boolean };
    streamPos: { x: number; y: number };
    streamAlpha: number;
    streamScaleY: number;
    streamDuration: number;
  }): void {
    this.scene.tweens.killTweensOf(opts.vessel);
    this.scene.tweens.killTweensOf(opts.stream);

    if (opts.active) {
      if (opts.startPos) {
        opts.vessel.setVisible(true).setPosition(opts.startPos.x, opts.startPos.y).setAlpha(0).setAngle(0);
      }
      opts.stream.setVisible(false).setPosition(opts.streamPos.x, opts.streamPos.y).setScale(1, 1);
      this.scene.tweens.add({
        targets: opts.vessel,
        ...opts.pourTarget,
        duration: 220,
        ease: 'Quad.Out',
        onComplete: () => {
          if (!opts.isStillActive() || !this.scene.sys.isActive()) {
            return;
          }
          opts.stream.setVisible(true).setAlpha(opts.streamAlpha).setScale(1, 1);
          this.scene.tweens.add({
            targets: opts.stream,
            scaleY: opts.streamScaleY,
            yoyo: true,
            repeat: -1,
            duration: opts.streamDuration
          });
        }
      });
      return;
    }

    opts.stream.setVisible(false);
    this.scene.tweens.add({
      targets: opts.vessel,
      x: opts.restTarget.x,
      ...(opts.restTarget.y !== undefined ? { y: opts.restTarget.y } : {}),
      angle: 0,
      ...(opts.restTarget.alpha !== undefined ? { alpha: opts.restTarget.alpha } : {}),
      duration: opts.restTarget.hideVessel ? 220 : 240,
      ...(opts.restTarget.hideVessel ? {} : { ease: 'Quad.InOut' }),
      onComplete: () => {
        if (opts.restTarget.hideVessel && !opts.isStillActive()) {
          opts.vessel.setVisible(false);
        }
      }
    });
  }

  private setCoffeePourVisible(rig: DrinkRig, pouring: boolean): void {
    if (pouring === rig.pouringCoffeeActive) {
      return;
    }
    rig.pouringCoffeeActive = pouring;
    this.setPouringTransition({
      vessel: rig.carafe,
      stream: rig.coffeeStream,
      active: pouring,
      isStillActive: () => rig.pouringCoffeeActive,
      startPos: { x: 1842, y: rig.mugBaseY - 114 },
      pourTarget: { x: 1790, y: rig.mugBaseY - 96, angle: -40, alpha: 1 },
      restTarget: { x: 1864, alpha: 0, hideVessel: true },
      streamPos: { x: 1723, y: rig.mugBaseY - 101 },
      streamAlpha: 0.95,
      streamScaleY: 1.05,
      streamDuration: 180
    });
  }

  private setMateCebarVisible(rig: DrinkRig, cebando: boolean): void {
    if (cebando === rig.pouringWaterActive) {
      return;
    }
    rig.pouringWaterActive = cebando;
    if (!cebando) {
      rig.waterPourFx.clear();
    }
    this.setPouringTransition({
      vessel: rig.termo,
      stream: rig.waterStream,
      active: cebando,
      isStillActive: () => rig.pouringWaterActive,
      pourTarget: { x: 1772, y: rig.mateBaseY - 104, angle: -44 },
      restTarget: { x: rig.termoBaseX, y: rig.termoBaseY },
      streamPos: { x: 1657, y: rig.mateBaseY - 151 },
      streamAlpha: 0.001,
      streamScaleY: 1.04,
      streamDuration: 160
    });
  }
}
