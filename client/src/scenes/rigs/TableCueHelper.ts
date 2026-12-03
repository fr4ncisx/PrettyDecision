import type Phaser from 'phaser';
import { PALETTE } from '../../art/pixelSprites.js';

export class TableCueHelper {
  private activeCues: Phaser.GameObjects.Text[] = [];

  constructor(private scene: Phaser.Scene) {}

  public bindHoverTint(
    target: Phaser.GameObjects.Image,
    canHighlight?: () => boolean,
    hoverTint = 0xfff0cc
  ): void {
    target.on('pointerover', () => {
      if (!canHighlight || canHighlight()) {
        target.setTint(hoverTint);
      }
    });
    target.on('pointerout', () => target.clearTint());
  }

  public spawnWoodRipple(x: number, y: number): void {
    const ripple = this.scene.add.image(x, y, 'wood_ripple').setDepth(14).setScale(0.55).setAlpha(0.85);
    this.scene.tweens.add({
      targets: ripple,
      scale: 1.4,
      alpha: 0,
      duration: 420,
      ease: 'Quad.Out',
      onComplete: () => ripple.destroy()
    });
  }

  public spawnClapBurst(x: number, y: number, flipY = false): void {
    const burst = this.scene.add
      .image(x, y, 'clap_burst')
      .setDepth(28)
      .setFlipY(flipY)
      .setScale(0.65)
      .setAlpha(0.92);
    this.scene.tweens.add({
      targets: burst,
      scale: 1.12,
      alpha: 0,
      duration: 240,
      ease: 'Quad.Out',
      onComplete: () => burst.destroy()
    });
  }

  public spawnFloatingCue(x: number, y: number, text: string): void {
    while (this.activeCues.length >= 4) {
      const oldest = this.activeCues.shift();
      if (oldest) {
        this.scene.tweens.killTweensOf(oldest);
        oldest.destroy();
      }
    }
    const cue = this.scene.add
      .text(x, y, text, {
        fontFamily: '"Silkscreen", monospace',
        fontSize: '30px',
        fontStyle: 'bold',
        color: PALETTE.amberCore,
        shadow: { offsetX: 3, offsetY: 3, color: PALETTE.woodShadow, fill: true }
      })
      .setOrigin(0.5)
      .setDepth(44);
    this.activeCues.push(cue);

    this.scene.tweens.add({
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

  public clear(): void {
    for (const cue of this.activeCues) {
      this.scene.tweens.killTweensOf(cue);
      cue.destroy();
    }
    this.activeCues = [];
  }
}
