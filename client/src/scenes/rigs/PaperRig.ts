import type Phaser from 'phaser';
import type { SeatRole, TableState } from '../../../../shared/protocol.js';
import { PALETTE } from '../../art/pixelSprites.js';
import type { RetroAudio } from '../../audio/retroAudio.js';
import { getTableNoteInkLayout } from './noteInkLayout.js';
import type { TableCueHelper } from './TableCueHelper.js';

export class PaperRig {
  private paperBack: Phaser.GameObjects.Image;
  private paperCompose: Phaser.GameObjects.Image;
  private paperComposeInk: Phaser.GameObjects.Graphics;
  private paperFront: Phaser.GameObjects.Image;
  private paperNoteText: Phaser.GameObjects.Text;
  private paperOwnerLabel: Phaser.GameObjects.Text;
  private lastInkSignature = '';
  private overlayOpen = false;

  constructor(
    private scene: Phaser.Scene,
    private audio: RetroAudio,
    getContext: () => { state: TableState | null; seat: SeatRole | null },
    onOpenNote: () => void,
    cues?: TableCueHelper
  ) {
    this.paperBack = scene.add
      .image(960, 632, 'paper_back')
      .setDepth(20)
      .setVisible(false)
      .setInteractive({ useHandCursor: true });

    const canOpenPaper = () => {
      const { state, seat } = getContext();
      if (!state || !seat) {
        return false;
      }
      if (state.phase === 'passed_answering' && state.paper.holderSeat === seat) {
        return true;
      }
      return (
        state.phase === 'writing_note' &&
        state.starterSeat === seat &&
        state.players[seat].noteCompose === 'idle'
      );
    };
    cues?.bindHoverTint(this.paperBack, canOpenPaper);
    this.paperBack.on('pointerdown', () => {
      if (canOpenPaper()) {
        onOpenNote();
      }
    });

    this.paperFront = scene.add.image(960, 540, 'paper_front').setDepth(21).setVisible(false);

    this.paperOwnerLabel = scene.add
      .text(960, 404, '', {
        fontFamily: 'monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: PALETTE.inkMuted
      })
      .setOrigin(0.5, 0.5)
      .setDepth(22)
      .setVisible(false);

    this.paperNoteText = scene.add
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

    this.paperCompose = scene.add.image(960, 648, 'paper_compose').setDepth(20).setVisible(false);
    this.paperComposeInk = scene.add.graphics().setDepth(21).setVisible(false);
  }

  public setOverlayOpen(open: boolean): void {
    this.overlayOpen = open;
  }

  private syncComposeInk(
    draftLength: number,
    centerX: number,
    centerY: number,
    isOppositePerspective: boolean
  ): void {
    const signature = `${draftLength}:${centerX}:${centerY}:${isOppositePerspective ? 1 : 0}`;
    if (signature === this.lastInkSignature) {
      this.paperComposeInk.setVisible(true);
      return;
    }
    this.lastInkSignature = signature;
    this.paperComposeInk.clear().setPosition(centerX, centerY).setVisible(true);

    const { strokes } = getTableNoteInkLayout(draftLength, isOppositePerspective);
    if (strokes.length === 0) {
      return;
    }

    this.paperComposeInk.lineStyle(1.85, 0x2654b8, 0.92);
    for (const stroke of strokes) {
      const first = stroke[0];
      if (!first) {
        continue;
      }
      this.paperComposeInk.beginPath();
      this.paperComposeInk.moveTo(first.x, first.y);
      for (let i = 1; i < stroke.length; i += 1) {
        const pt = stroke[i]!;
        this.paperComposeInk.lineTo(pt.x, pt.y);
      }
      this.paperComposeInk.strokePath();
    }
  }

  public update(
    state: TableState,
    mySeat: SeatRole,
    prevPhase: string | null,
    prevRevealedText: string | null
  ): void {
    const { phase, paper } = state;
    const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
    const localComposing = phase === 'writing_note' && state.players[mySeat].noteCompose !== 'idle';
    const oppComposing =
      phase === 'writing_note' &&
      state.players[oppSeat].connected &&
      state.players[oppSeat].noteCompose !== 'idle';

    if (localComposing || oppComposing) {
      const composeY = localComposing ? 648 : 432;
      const writerSeat = localComposing ? mySeat : oppSeat;
      const isOppositePerspective = !localComposing;
      this.paperCompose
        .setTexture(isOppositePerspective ? 'paper_compose_top' : 'paper_compose')
        .setVisible(true)
        .setPosition(960, composeY);
      this.syncComposeInk(state.players[writerSeat].noteDraftLength, 960, composeY, isOppositePerspective);
    } else {
      this.paperCompose.setVisible(false);
      this.paperComposeInk.setVisible(false);
      this.lastInkSignature = '';
    }

    if (phase === 'writing_note' && !localComposing && !oppComposing && state.starterSeat === mySeat) {
      this.paperFront.setVisible(false);
      this.paperNoteText.setVisible(false);
      this.scene.tweens.killTweensOf(this.paperBack);
      if (this.overlayOpen) {
        this.paperBack.setVisible(false);
        this.paperOwnerLabel.setVisible(false);
      } else {
        this.paperBack.setVisible(true).setPosition(960, 632);
        this.paperOwnerLabel
          .setVisible(true)
          .setColor(PALETTE.amberCore)
          .setShadow(2, 2, PALETTE.woodShadow, 2, false, true)
          .setPosition(960, 766)
          .setText('Clic para abrir el sobre');
      }
      return;
    }

    if (phase === 'passed_answering' && paper.holderSeat) {
      const isHolderLocal = paper.holderSeat === mySeat;
      const targetY = isHolderLocal ? 632 : 448;
      const startY = isHolderLocal ? 448 : 632;

      this.paperFront.setVisible(false);
      this.paperNoteText.setVisible(false);

      if (prevPhase !== 'passed_answering') {
        this.scene.tweens.killTweensOf(this.paperBack);
        this.audio.playPaperSlide();
        this.paperBack.setPosition(960, startY).setVisible(true);
        this.scene.tweens.add({
          targets: this.paperBack,
          x: 960,
          y: targetY,
          duration: 380,
          ease: 'Cubic.Out'
        });
      } else {
        this.paperBack.setVisible(true).setPosition(960, targetY);
      }

      if (isHolderLocal && !this.overlayOpen) {
        this.paperOwnerLabel
          .setVisible(true)
          .setColor(PALETTE.amberCore)
          .setShadow(2, 2, PALETTE.woodShadow, 2, false, true)
          .setPosition(960, 766)
          .setText(paper.answerReady ? 'Clic para releer la nota' : 'Clic para abrir el sobre');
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
        .setText(`Nota de ${authorName}`);
      this.paperNoteText.setVisible(true).setText(paper.revealedText);
      if (prevRevealedText !== paper.revealedText) {
        this.audio.playPaperFlip();
      }
      return;
    }

    this.paperBack.setVisible(false);
    this.paperFront.setVisible(false);
    this.paperNoteText.setVisible(false);
    this.paperOwnerLabel.setVisible(false).setPosition(960, 404);
  }
}
