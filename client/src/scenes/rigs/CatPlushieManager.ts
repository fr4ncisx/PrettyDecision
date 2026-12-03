import type Phaser from 'phaser';
import type { SeatRole, TableState } from '../../../../shared/protocol.js';
import type { RetroAudio } from '../../audio/retroAudio.js';
import type { GameClient } from '../../net/gameClient.js';
import type { TableCueHelper } from './TableCueHelper.js';

interface CatRig {
  sprite?: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Ellipse;
  tween?: Phaser.Tweens.Tween;
  variant: number | null;
  midAir: boolean;
}

export class CatPlushieManager {
  private catRigs: Record<SeatRole, CatRig> = {
    host: { variant: null, midAir: false },
    guest: { variant: null, midAir: false }
  };

  constructor(
    private scene: Phaser.Scene,
    private client: GameClient,
    private audio: RetroAudio,
    private cues: TableCueHelper
  ) {}

  public syncPersistentCats(state: TableState, mySeat: SeatRole): void {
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

  public animateCatPet(targetSeat: SeatRole): void {
    this.audio.playCatMeow('pet');
    const rig = this.catRigs[targetSeat];
    const cat = rig.sprite;
    if (!cat || !cat.scene || rig.midAir) {
      return;
    }
    const restY = typeof cat.getData('restY') === 'number' ? (cat.getData('restY') as number) : cat.y;
    this.scene.tweens.killTweensOf(cat);
    cat.setY(restY).setScale(1, 1);
    this.scene.tweens.add({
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
    this.cues.spawnFloatingCue(cat.x, restY - 68, '*prrr*');
  }

  public animateCatThrow(
    fromLocal: boolean,
    catIndex: number,
    landingSeat: SeatRole,
    getLatestState: () => TableState | null
  ): void {
    this.clearSeatCat(landingSeat);
    const rig = this.catRigs[landingSeat];

    this.audio.playCatMeow('throw');

    const startX = 960;
    const startY = fromLocal ? 1130 : -50;
    const endX = 200;
    const endY = fromLocal ? 268 : 772;
    const ctrlX = 620;
    const ctrlY = fromLocal ? 480 : 560;

    rig.variant = catIndex;
    rig.midAir = true;
    const shadow = this.scene.add.ellipse(startX, startY + 24, 92, 44, 0x161412, 0.34).setDepth(18);
    const cat = this.scene.add.image(startX, startY, `cat_${catIndex}`).setDepth(32);

    rig.sprite = cat;
    rig.shadow = shadow;

    const isLandingStillValid = () => Boolean(cat.scene && getLatestState()?.cats[landingSeat] !== null);

    rig.tween = this.scene.tweens.addCounter({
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
        if (!isLandingStillValid()) {
          this.clearSeatCat(landingSeat);
          return;
        }
        cat.setDepth(17).setAngle(fromLocal ? 6 : -6);
        shadow.setDepth(15).setAlpha(0.35);
        rig.midAir = false;
        this.bindCatInteraction(cat, landingSeat, endY);

        this.scene.tweens.chain({
          targets: cat,
          tweens: [
            { scaleX: 1.2, scaleY: 0.8, duration: 65, yoyo: true },
            { y: endY - 36, scaleX: 0.94, scaleY: 1.08, duration: 140, ease: 'Quad.Out', yoyo: true },
            { y: endY - 14, duration: 95, ease: 'Quad.Out', yoyo: true }
          ],
          onComplete: () => {
            if (!isLandingStillValid()) {
              this.clearSeatCat(landingSeat);
              return;
            }
            cat.setScale(1).setY(endY).setAngle(fromLocal ? 6 : -6);
            this.cues.spawnFloatingCue(endX, endY - 68, '¡Miau!');
          }
        });
      }
    });
  }

  public clearAll(): void {
    this.clearSeatCat('host');
    this.clearSeatCat('guest');
  }

  public getSnapshot(seat: SeatRole) {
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
      this.scene.tweens.killTweensOf(rig.sprite);
      rig.sprite.destroy();
      rig.sprite = undefined;
    }
    if (rig.shadow) {
      this.scene.tweens.killTweensOf(rig.shadow);
      rig.shadow.destroy();
      rig.shadow = undefined;
    }
  }

  private bindCatInteraction(cat: Phaser.GameObjects.Image, targetSeat: SeatRole, restY: number): void {
    cat.setData('restY', restY);
    cat.setInteractive({ useHandCursor: true });
    this.cues.bindHoverTint(cat);
    cat.on('pointerdown', () => {
      this.audio.unlock();
      this.client.petCat(targetSeat);
    });
  }

  private placeSittingCat(seat: SeatRole, catIndex: number, isLocalSpot: boolean): void {
    this.clearSeatCat(seat);
    const rig = this.catRigs[seat];
    const x = 200;
    const y = isLocalSpot ? 772 : 268;
    rig.shadow = this.scene.add.ellipse(x, y + 24, 92, 44, 0x161412, 0.34).setDepth(15);
    rig.sprite = this.scene.add
      .image(x, y, `cat_${catIndex}`)
      .setDepth(17)
      .setAngle(isLocalSpot ? -6 : 6);
    this.bindCatInteraction(rig.sprite, seat, y);
    rig.variant = catIndex;
    rig.midAir = false;
  }
}
