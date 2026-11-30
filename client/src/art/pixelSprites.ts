import type Phaser from 'phaser';
import type { PaddleChoice } from '../../../shared/protocol.js';

export const PALETTE = {
  voidBg: '#0f0907',
  woodShadow: '#24140e',
  woodBase: '#3d2318',
  woodMid: '#573322',
  woodHi: '#744730',
  brassDark: '#7d5622',
  brassLight: '#e0ab4f',
  amberCore: '#fff1c4',
  amberGlow: '#f2b04c',
  steam: '#e8dfd1',
  yesShadow: '#2e5438',
  yesBase: '#4d8254',
  yesHi: '#7eb37b',
  noShadow: '#6e2724',
  noBase: '#ad423c',
  noHi: '#d96b62',
  paddleText: '#fff4df',
  paperShadow: '#b8a487',
  paperBase: '#ead9be',
  paperHi: '#f7ebd4',
  inkText: '#261a14',
  inkMuted: '#6b5344',
  heartFill: '#df536b',
  heartHi: '#ff9eb0',
  coffeeStream: '#3b1e11',
  waterStream: '#d7eef6',
  yerbaLeaf: '#629041',
  yerbaLight: '#8dbd62'
} as const;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const tex = scene.textures.createCanvas(key, width, height);
  if (!tex) {
    return;
  }
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  draw(ctx);
  tex.refresh();
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawSmoothLampGlow(ctx: CanvasRenderingContext2D): void {
  const grad = ctx.createRadialGradient(520, 520, 28, 520, 520, 510);
  grad.addColorStop(0, 'rgba(255, 241, 196, 0.44)');
  grad.addColorStop(0.35, 'rgba(242, 176, 76, 0.25)');
  grad.addColorStop(0.75, 'rgba(242, 176, 76, 0.08)');
  grad.addColorStop(1, 'rgba(242, 176, 76, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1040, 1040);
}

function drawPaddleHandle(ctx: CanvasRenderingContext2D, topHandle: boolean): void {
  const outerY = topHandle ? 8 : 152;
  const innerY = topHandle ? 14 : 152;
  const hiY = topHandle ? 18 : 156;
  drawRoundedBox(ctx, 71, outerY, 34, 184, 8, PALETTE.woodShadow);
  drawRoundedBox(ctx, 75, innerY, 26, 178, 6, PALETTE.woodMid);
  drawRoundedBox(ctx, 80, hiY, 8, 170, 4, PALETTE.woodHi);
}

function drawPaddle(ctx: CanvasRenderingContext2D, choice: PaddleChoice, topHandle: boolean): void {
  const shadow = choice === 'yes' ? PALETTE.yesShadow : PALETTE.noShadow;
  const base = choice === 'yes' ? PALETTE.yesBase : PALETTE.noBase;
  const hi = choice === 'yes' ? PALETTE.yesHi : PALETTE.noHi;
  const headY = topHandle ? 184 : 8;

  drawPaddleHandle(ctx, topHandle);
  drawRoundedBox(ctx, 16, headY, 144, 152, 20, PALETTE.woodShadow);
  drawRoundedBox(ctx, 22, headY + 6, 132, 140, 16, shadow);
  drawRoundedBox(ctx, 22, headY + 6, 126, 130, 14, base);
  drawRoundedBox(ctx, 32, headY + 12, 104, 10, 5, hi);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 54px "Trebuchet MS", "Segoe UI", sans-serif';
  ctx.fillStyle = PALETTE.woodShadow;
  const label = choice === 'yes' ? 'SÍ' : 'NO';
  ctx.fillText(label, 87, headY + 78);
  ctx.fillStyle = PALETTE.paddleText;
  ctx.fillText(label, 85, headY + 75);
}

function drawPaperBack(ctx: CanvasRenderingContext2D): void {
  drawRoundedBox(ctx, 14, 18, 290, 186, 16, PALETTE.woodShadow);
  drawRoundedBox(ctx, 8, 8, 290, 186, 14, PALETTE.paperShadow);
  drawRoundedBox(ctx, 12, 12, 282, 178, 12, PALETTE.paperBase);
  drawRoundedBox(ctx, 20, 16, 266, 10, 4, PALETTE.paperHi);

  ctx.fillStyle = PALETTE.paperShadow;
  ctx.beginPath();
  ctx.moveTo(240, 12);
  ctx.lineTo(294, 12);
  ctx.lineTo(294, 62);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = PALETTE.paperHi;
  ctx.beginPath();
  ctx.moveTo(246, 14);
  ctx.lineTo(292, 14);
  ctx.lineTo(292, 56);
  ctx.closePath();
  ctx.fill();

  drawRoundedBox(ctx, 114, 70, 82, 62, 14, PALETTE.inkMuted);
  drawRoundedBox(ctx, 122, 78, 66, 46, 10, PALETTE.paperBase);
  drawRoundedBox(ctx, 138, 94, 34, 14, 5, PALETTE.inkMuted);
}

function drawRuledPaper(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const shadowW = width - 30;
  const shadowH = height - 30;
  drawRoundedBox(ctx, 18, 22, shadowW, shadowH, 16, PALETTE.woodShadow);
  drawRoundedBox(ctx, 8, 8, shadowW, shadowH, 14, PALETTE.paperShadow);
  drawRoundedBox(ctx, 14, 14, shadowW - 12, shadowH - 12, 12, PALETTE.paperHi);
  drawRoundedBox(ctx, 22, 22, shadowW - 28, shadowH - 28, 10, PALETTE.paperBase);

  const lineStep = Math.round(height * 0.128);
  const startY = Math.round(height * 0.22);
  const endY = height - Math.round(height * 0.21);
  const leftX = Math.round(width * 0.08);
  const lineW = width - leftX * 2 - 12;

  ctx.fillStyle = '#d8c5a8';
  for (let y = startY; y <= endY; y += lineStep) {
    ctx.fillRect(leftX, y, lineW, 3);
  }
  ctx.fillStyle = '#d99a8e';
  ctx.fillRect(Math.round(width * 0.13), 30, 4, height - 64);
}

function drawWoodRipple(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = PALETTE.amberGlow;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(68, 36, 56, 24, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = PALETTE.amberCore;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(68, 36, 32, 14, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawClapBurst(ctx: CanvasRenderingContext2D): void {
  const rays = [
    [-26, 20, -40, 2],
    [0, 14, 0, -4],
    [26, 20, 40, 2]
  ] as const;
  ctx.lineCap = 'round';
  for (const [x1, y1, x2, y2] of rays) {
    ctx.strokeStyle = PALETTE.woodShadow;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(46 + x1, 24 + y1);
    ctx.lineTo(46 + x2, 24 + y2);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.amberCore;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(46 + x1, 24 + y1);
    ctx.lineTo(46 + x2, 24 + y2);
    ctx.stroke();
  }
}

function drawSteamPuff(ctx: CanvasRenderingContext2D): void {
  const grad = ctx.createRadialGradient(18, 18, 2, 18, 18, 16);
  grad.addColorStop(0, 'rgba(255, 241, 196, 0.72)');
  grad.addColorStop(0.55, 'rgba(232, 223, 209, 0.35)');
  grad.addColorStop(1, 'rgba(232, 223, 209, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 36, 36);
}

function drawHeartProp(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(48, 82);
  ctx.bezierCurveTo(10, 56, 8, 22, 28, 16);
  ctx.bezierCurveTo(40, 12, 48, 24, 48, 28);
  ctx.bezierCurveTo(48, 24, 56, 12, 68, 16);
  ctx.bezierCurveTo(88, 22, 86, 56, 48, 82);
  ctx.closePath();
  ctx.fillStyle = PALETTE.heartFill;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = PALETTE.woodShadow;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(30, 30, 8, 5, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.heartHi;
  ctx.fill();
  ctx.restore();
}

function drawLiquidStream(
  ctx: CanvasRenderingContext2D,
  height: number,
  color: string,
  hi: string,
  topX: number,
  endX: number
): void {
  const grad = ctx.createLinearGradient(topX, 0, endX, height);
  grad.addColorStop(0, hi);
  grad.addColorStop(0.28, color);
  grad.addColorStop(1, color);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(topX + 4, 0);
  ctx.quadraticCurveTo(endX + 7, height * 0.45, endX + 5, height - 4);
  ctx.lineTo(endX - 5, height - 4);
  ctx.quadraticCurveTo(endX - 1, height * 0.45, topX - 4, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = hi;
  ctx.beginPath();
  ctx.ellipse(endX, height - 5, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawYerbaStream(ctx: CanvasRenderingContext2D): void {
  const specks = [
    [22, 6], [29, 14], [17, 22], [30, 30], [23, 38],
    [16, 48], [29, 56], [24, 66], [18, 74], [27, 81]
  ] as const;
  for (let i = 0; i < specks.length; i++) {
    const pos = specks[i];
    if (!pos) {
      continue;
    }
    ctx.fillStyle = i % 2 === 0 ? PALETTE.yerbaLeaf : PALETTE.yerbaLight;
    ctx.beginPath();
    ctx.ellipse(pos[0], pos[1], 5.5, 3.2, (i % 3) * 0.6, 0, Math.PI * 2);
    ctx.fill();
    if (i % 3 === 1) {
      ctx.strokeStyle = '#d4bc84';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pos[0] - 4, pos[1] + 4);
      ctx.lineTo(pos[0] + 4, pos[1] + 7);
      ctx.stroke();
    }
  }
}

export function registerPixelSprites(scene: Phaser.Scene): void {
  makeCanvas(scene, 'lamp_glow', 1040, 1040, drawSmoothLampGlow);
  makeCanvas(scene, 'paddle_yes', 176, 344, (ctx) => drawPaddle(ctx, 'yes', false));
  makeCanvas(scene, 'paddle_no', 176, 344, (ctx) => drawPaddle(ctx, 'no', false));
  makeCanvas(scene, 'paddle_yes_top', 176, 344, (ctx) => drawPaddle(ctx, 'yes', true));
  makeCanvas(scene, 'paddle_no_top', 176, 344, (ctx) => drawPaddle(ctx, 'no', true));
  makeCanvas(scene, 'paper_back', 312, 216, drawPaperBack);
  makeCanvas(scene, 'paper_compose', 312, 216, (ctx) => drawRuledPaper(ctx, 312, 216));
  makeCanvas(scene, 'paper_front', 576, 344, (ctx) => drawRuledPaper(ctx, 576, 344));
  makeCanvas(scene, 'wood_ripple', 136, 72, drawWoodRipple);
  makeCanvas(scene, 'clap_burst', 92, 54, drawClapBurst);
  makeCanvas(scene, 'steam_puff', 36, 36, drawSteamPuff);
  makeCanvas(scene, 'heart_prop', 96, 96, drawHeartProp);
  makeCanvas(scene, 'coffee_stream', 44, 68, (ctx) =>
    drawLiquidStream(ctx, 68, PALETTE.coffeeStream, '#6b3a22', 30, 14)
  );
  makeCanvas(scene, 'water_stream', 40, 120, (ctx) =>
    drawLiquidStream(ctx, 120, '#9ad9f2', '#ffffff', 20, 20)
  );
  makeCanvas(scene, 'yerba_stream', 48, 86, drawYerbaStream);
}
