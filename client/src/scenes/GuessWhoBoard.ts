import Phaser from 'phaser';
import {
  getGuessWhoCharacter,
  getPendingGuessWhoDiscardIds,
  GUESS_WHO_CHARACTERS
} from '../../../shared/guessWho.js';
import type { GuessWhoCharacterId, SeatRole, TableState } from '../../../shared/protocol.js';
import {
  getGuessWhoCardAnchor,
  getGuessWhoCardQuad,
  getGuessWhoHingedQuad,
  getGuessWhoQuadBounds,
  getGuessWhoQuadRegion,
  getGuessWhoSurfaceQuad,
  GUESS_WHO_GRID,
  GUESS_WHO_NAME_BAND_UV,
  GUESS_WHO_SECRET_CARD,
  GUESS_WHO_TRAY_COLORS,
  GUESS_WHO_TRAY_SIZE,
  projectGuessWhoPoint,
  type GuessWhoBoardSide,
  type GuessWhoQuad
} from './guessWhoLayout.js';

interface CardRig {
  index: number;
  angle: number;
  mesh: Phaser.GameObjects.Mesh2D | Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Graphics;
  highlight: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Mesh2D | Phaser.GameObjects.Image | null;
  lowered: boolean;
  initialized: boolean;
}

interface TrayRig {
  side: GuessWhoBoardSide;
  seat: SeatRole;
  frame: Phaser.GameObjects.Graphics;
  cards: CardRig[];
  secret: Phaser.GameObjects.Mesh2D | Phaser.GameObjects.Image;
  secretLabel: Phaser.GameObjects.Mesh2D | Phaser.GameObjects.Image;
}

export class GuessWhoBoard {
  private trays: TrayRig[];
  private visible = false;

  constructor(private scene: Phaser.Scene) {
    this.trays = (['local', 'opponent'] as const).map((side, index) => {
      const seat: SeatRole = index === 0 ? 'host' : 'guest';
      const cards = GUESS_WHO_CHARACTERS.map((character, cardIndex): CardRig => ({
        index: cardIndex,
        angle: 0,
        lowered: false,
        initialized: false,
        mesh: this.createMesh(this.cardTexture(seat, null)).setVisible(false),
        label: side === 'local' ? this.createMesh(this.nameTexture(character.id)).setVisible(false) : null,
        shadow: scene.add.graphics().setDepth(10).setVisible(false),
        highlight: scene.add.graphics().setDepth(12).setVisible(false)
      }));
      return {
        side,
        seat,
        cards,
        frame: scene.add.graphics().setDepth(9).setVisible(false),
        secret: this.createMesh(this.cardTexture(seat, null)).setDepth(13).setVisible(false),
        secretLabel: this.createMesh(this.nameTexture(GUESS_WHO_CHARACTERS[0]!.id)).setDepth(13.001).setVisible(false)
      };
    });
  }

  public update(state: TableState, localSeat: SeatRole, localSecret: GuessWhoCharacterId | null): void {
    const opponentSeat = localSeat === 'host' ? 'guest' : 'host';
    const active =
      ['guess_who', 'guess_who_answer', 'guess_who_discard', 'guess_who_complete'].includes(state.phase) &&
      state.players[localSeat].connected &&
      state.players[opponentSeat].connected;
    if (!active) {
      this.hide();
      return;
    }

    for (const tray of this.trays) {
      const seat = tray.side === 'local' ? localSeat : opponentSeat;
      if (!this.visible || tray.seat !== seat) {
        tray.seat = seat;
        this.drawTray(tray);
      }
      tray.frame.setVisible(true);
      this.updateSecretCard(tray, seat, state, localSecret);
      this.updateTrayCards(tray, seat, state);
    }
    this.visible = true;
  }

  public hide(): void {
    for (const tray of this.trays) {
      tray.frame.setVisible(false);
      tray.secret.setVisible(false);
      tray.secretLabel.setVisible(false);
      for (const card of tray.cards) {
        this.scene.tweens.killTweensOf(card);
        card.mesh.setVisible(false);
        card.shadow.setVisible(false);
        card.highlight.clear().setVisible(false);
        card.label?.setVisible(false);
        card.initialized = false;
      }
    }
    this.visible = false;
  }

  private updateSecretCard(
    tray: TrayRig,
    seat: SeatRole,
    state: TableState,
    localSecret: GuessWhoCharacterId | null
  ): void {
    const secretId =
      tray.side === 'local'
        ? localSecret
        : state.phase === 'guess_who_complete'
          ? state.guessWho.revealedCharacters?.[seat] ?? null
          : null;
    tray.secret.setTexture(this.cardTexture(seat, secretId));
    const projectedSecret = getGuessWhoHingedQuad(
      tray.side,
      0,
      0,
      GUESS_WHO_SECRET_CARD.width,
      GUESS_WHO_SECRET_CARD.height
    );
    const secretQuad: GuessWhoQuad =
      tray.side === 'opponent' && secretId
        ? [projectedSecret[1], projectedSecret[0], projectedSecret[3], projectedSecret[2]]
        : projectedSecret;
    this.setQuad(tray.secret, secretQuad);
    tray.secret.setVisible(true);
    tray.secretLabel.setVisible(secretId !== null);
    if (secretId) {
      tray.secretLabel.setTexture(this.nameTexture(secretId));
      this.setQuad(
        tray.secretLabel,
        getGuessWhoQuadRegion(
          secretQuad,
          GUESS_WHO_NAME_BAND_UV.left,
          GUESS_WHO_NAME_BAND_UV.top,
          GUESS_WHO_NAME_BAND_UV.right,
          GUESS_WHO_NAME_BAND_UV.bottom
        )
      );
    }
  }

  private updateTrayCards(tray: TrayRig, seat: SeatRole, state: TableState): void {
    const showPendingDiscards =
      tray.side === 'local' && state.phase === 'guess_who_discard' && state.activeSeat === seat;
    const pendingDiscards = showPendingDiscards
      ? new Set(getPendingGuessWhoDiscardIds(state.guessWho, seat))
      : null;

    const hasPendingDiscards = Boolean(pendingDiscards && pendingDiscards.size > 0);

    for (const card of tray.cards) {
      const character = GUESS_WHO_CHARACTERS[card.index]!;
      const lowered = state.guessWho.lowered[seat].includes(character.id);
      const highlight = Boolean(pendingDiscards?.has(character.id));
      const dimmed = hasPendingDiscards && !lowered && !highlight;
      card.mesh.setVisible(true);
      card.shadow.setVisible(true);
      if (!card.initialized || !this.visible) {
        card.angle = lowered ? Math.PI / 2 : 0;
        this.drawCard(tray, card, highlight, dimmed);
      } else if (lowered !== card.lowered) {
        this.scene.tweens.killTweensOf(card);
        this.scene.tweens.add({
          targets: card,
          angle: lowered ? Math.PI / 2 : 0,
          duration: 450,
          ease: 'Sine.InOut',
          onUpdate: () => this.drawCard(tray, card, false, false)
        });
      } else {
        this.drawCard(tray, card, highlight, dimmed);
      }
      card.lowered = lowered;
      card.initialized = true;
    }
  }

  private createMesh(texture: string): Phaser.GameObjects.Mesh2D | Phaser.GameObjects.Image {
    if (this.scene.sys.game.renderer.type === Phaser.CANVAS) {
      return this.scene.add.image(0, 0, texture).setOrigin(0, 0);
    }
    return this.scene.add.mesh2d(0, 0, texture, [], [0, 1, 2, 0, 0, 2, 3, 0], true).setOrigin(0, 0);
  }

  private setQuad(mesh: Phaser.GameObjects.Mesh2D | Phaser.GameObjects.Image, quad: GuessWhoQuad): void {
    if (mesh instanceof Phaser.GameObjects.Image) {
      const bounds = getGuessWhoQuadBounds(quad);
      mesh.setPosition(bounds.x, bounds.y).setDisplaySize(bounds.width, Math.max(0.01, bounds.height));
      mesh.setFlip(quad[0].x > quad[1].x, quad[0].y > quad[3].y);
      return;
    }
    mesh.vertices = quad.flatMap((point, index) => [
      point.x,
      point.y,
      index === 1 || index === 2 ? 1 : 0,
      index >= 2 ? 1 : 0
    ]);
  }

  private fill(graphics: Phaser.GameObjects.Graphics, quad: GuessWhoQuad, color: number, alpha = 1): void {
    graphics.fillStyle(color, alpha);
    graphics.fillPoints(
      quad.map((point) => new Phaser.Math.Vector2(point.x, point.y)),
      true
    );
  }

  private drawTray(tray: TrayRig): void {
    const g = tray.frame.clear();
    const { main: color, dark, light } = GUESS_WHO_TRAY_COLORS[tray.seat];
    const outerHalf = GUESS_WHO_TRAY_SIZE.width / 2;
    const innerHalf = outerHalf - 16;
    const rails: Array<[number, number, number, number]> = [
      [-outerHalf, -innerHalf, 0, 1.02],
      [innerHalf, outerHalf, 0, 1.02],
      [-outerHalf, outerHalf, -0.015, 0.035],
      [-outerHalf, outerHalf, 0.96, 1.02]
    ];
    for (let column = 0; column <= GUESS_WHO_GRID.columns; column++) {
      const x = (column - GUESS_WHO_GRID.columns / 2) * GUESS_WHO_GRID.columnPitch;
      rails.push([x - 5, x + 5, 0.035, 0.96]);
    }
    for (let row = 0; row < GUESS_WHO_GRID.rows; row++) {
      const z = getGuessWhoCardAnchor(row * GUESS_WHO_GRID.columns).z;
      rails.push([-innerHalf, innerHalf, z - 0.014, z + 0.016]);
    }
    for (const [left, right, near, far] of rails) {
      const quad = getGuessWhoSurfaceQuad(tray.side, left, right, near, far);
      this.fill(g, quad.map((p) => ({ x: p.x + 5, y: p.y + 7 })) as GuessWhoQuad, 0x090d12, 0.38);
      this.fill(g, quad.map((p) => ({ x: p.x, y: p.y + 5 })) as GuessWhoQuad, dark);
      this.fill(g, quad, color);
      g.lineStyle(1.5, light, 0.85).lineBetween(quad[0].x, quad[0].y, quad[1].x, quad[1].y);
    }
    for (let index = 0; index < GUESS_WHO_CHARACTERS.length; index++) {
      const { x: center, z } = getGuessWhoCardAnchor(index);
      for (const offset of [-GUESS_WHO_GRID.cardWidth / 2, GUESS_WHO_GRID.cardWidth / 2]) {
        const p = projectGuessWhoPoint(tray.side, center + offset, z);
        g.fillStyle(dark).fillCircle(p.x, p.y + 2, 4.2);
        g.fillStyle(light).fillCircle(p.x, p.y, 2.9);
      }
    }
  }

  private drawCard(tray: TrayRig, card: CardRig, highlighted: boolean, dimmed = false): void {
    const quad = getGuessWhoCardQuad(tray.side, card.index, card.angle);
    const reversed = card.angle >= Math.PI / 4;
    const showFront = tray.side === 'local' ? !reversed : false;
    const id = showFront ? GUESS_WHO_CHARACTERS[card.index]!.id : null;
    card.mesh.setTexture(this.cardTexture(tray.seat, id));
    this.setQuad(card.mesh, quad);
    const boundsY = Math.max(...quad.map((p) => p.y));
    card.mesh.setDepth(11 + boundsY / 10000);
    if (card.label) {
      card.label.setVisible(showFront);
      this.setQuad(
        card.label,
        getGuessWhoQuadRegion(
          quad,
          GUESS_WHO_NAME_BAND_UV.left,
          GUESS_WHO_NAME_BAND_UV.top,
          GUESS_WHO_NAME_BAND_UV.right,
          GUESS_WHO_NAME_BAND_UV.bottom
        )
      );
      card.label.setDepth(11.000001 + boundsY / 10000);
    }
    card.highlight.clear();
    if (highlighted && showFront) {
      const points = quad.map((point) => new Phaser.Math.Vector2(point.x, point.y));
      card.highlight.setVisible(true);
      card.highlight.setDepth(11.00002 + boundsY / 10000);
      card.highlight.fillStyle(0xffd257, 0.16);
      card.highlight.fillPoints(points, true);
      card.highlight.lineStyle(11, 0xf2b04c, 0.58);
      card.highlight.strokePoints(points, true);
      card.highlight.lineStyle(4.5, 0xffe46b, 1);
      card.highlight.strokePoints(points, true);
    } else if (dimmed && showFront) {
      const points = quad.map((point) => new Phaser.Math.Vector2(point.x, point.y));
      card.highlight.setVisible(true);
      card.highlight.setDepth(11.00002 + boundsY / 10000);
      card.highlight.fillStyle(0x120e0a, 0.48);
      card.highlight.fillPoints(points, true);
    } else {
      card.highlight.setVisible(false);
    }
    const { x: center, z } = getGuessWhoCardAnchor(card.index);
    const shadowHalf = GUESS_WHO_GRID.cardWidth / 2;
    const shadow = getGuessWhoSurfaceQuad(tray.side, center - shadowHalf, center + shadowHalf, z, z + 0.09);
    card.shadow.clear();
    this.fill(card.shadow, shadow, 0x050910, 0.12 + 0.15 * Math.sin(card.angle));
  }

  private nameTexture(id: GuessWhoCharacterId): string {
    const key = 'guess_who_name_' + id;
    if (this.scene.textures.exists(key)) return key;
    const canvas = document.createElement('canvas');
    canvas.width = 210;
    canvas.height = 110;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Name canvas is unavailable.');
    ctx.fillStyle = '#fff8e8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#141d29';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const name = getGuessWhoCharacter(id).name;
    let fontSize = 58;
    const fontFamily = '"Segoe UI", system-ui, Arial, sans-serif';
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    const measured = ctx.measureText(name).width;
    if (measured > 190) {
      fontSize = Math.floor(fontSize * (190 / measured));
      ctx.font = `700 ${fontSize}px ${fontFamily}`;
    }
    ctx.fillText(name, 105, 57);
    const texture = this.scene.textures.addCanvas(key, canvas);
    if (!texture) throw new Error('Cannot register name texture.');
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return key;
  }

  private cardTexture(seat: SeatRole, id: GuessWhoCharacterId | null): string {
    const key = 'guess_who_card_' + seat + '_' + (id ?? 'back');
    if (this.scene.textures.exists(key)) return key;
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 258;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Card canvas is unavailable.');
    ctx.scale(0.75, 0.75);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const { hexMain, hexDark, hexLight } = GUESS_WHO_TRAY_COLORS[seat];
    ctx.fillStyle = hexDark;
    ctx.fillRect(5, 4, 246, 336);
    ctx.fillStyle = hexMain;
    ctx.fillRect(9, 0, 238, 330);
    ctx.strokeStyle = hexLight;
    ctx.lineWidth = 5;
    ctx.strokeRect(12, 3, 232, 320);
    if (id) {
      ctx.fillStyle = '#fff8e8';
      ctx.fillRect(23, 20, 210, 172);
      const index = GUESS_WHO_CHARACTERS.findIndex((character) => character.id === id);
      const source = this.scene.textures.get('guess_who_portraits').getSourceImage() as HTMLImageElement;
      ctx.drawImage(source, (index % 6) * 256, Math.floor(index / 6) * 256, 256, 256, 42, 20, 172, 172);
      ctx.fillStyle = '#fff8e8';
      ctx.fillRect(23, 202, 210, 110);
    } else {
      ctx.strokeStyle = hexLight;
      ctx.lineWidth = 7;
      for (let y = 50; y < 300; y += 26) {
        ctx.beginPath();
        ctx.moveTo(38, y);
        ctx.lineTo(218, y);
        ctx.stroke();
      }
    }
    ctx.fillStyle = hexMain;
    ctx.fillRect(5, 319, 246, 19);
    const texture = this.scene.textures.addCanvas(key, canvas);
    if (!texture) throw new Error('Cannot register card texture.');
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return key;
  }
}
