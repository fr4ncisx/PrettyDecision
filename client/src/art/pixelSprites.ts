import type Phaser from 'phaser';
import type { DrinkChoice, PaddleChoice } from '../../../shared/protocol.js';
import {
  AMBIENT_DARK_RGB,
  LAMP_OFF_COOL_RGB,
  computeLampCutoutDarknessAlpha,
  computeLampOffCoolAlpha,
  computeLampPatchAlpha
} from '../scenes/rigs/lightingLayout.js';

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
  fill: string | CanvasGradient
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
  drawRoundedBox(ctx, 18, 16, 270, 170, 10, '#e3cea9');

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(12, 12, 282, 178, 12);
  ctx.clip();

  ctx.fillStyle = PALETTE.paperBase;
  ctx.beginPath();
  ctx.moveTo(12, 190);
  ctx.lineTo(153, 88);
  ctx.lineTo(294, 190);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PALETTE.paperShadow;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(12, 190);
  ctx.lineTo(118, 114);
  ctx.moveTo(294, 190);
  ctx.lineTo(188, 114);
  ctx.stroke();

  ctx.fillStyle = 'rgba(107, 83, 68, 0.16)';
  ctx.beginPath();
  ctx.moveTo(12, 18);
  ctx.lineTo(153, 126);
  ctx.lineTo(294, 18);
  ctx.lineTo(294, 12);
  ctx.lineTo(12, 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = PALETTE.paperHi;
  ctx.beginPath();
  ctx.moveTo(12, 12);
  ctx.lineTo(153, 116);
  ctx.lineTo(294, 12);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PALETTE.paperShadow;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(14, 14);
  ctx.lineTo(153, 116);
  ctx.lineTo(292, 14);
  ctx.stroke();

  ctx.restore();

  ctx.beginPath();
  ctx.arc(153, 114, 21, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.brassDark;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(153, 112, 17, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.brassLight;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(153, 112, 11.5, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.brassDark;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(147, 106, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.amberCore;
  ctx.fill();
}

function drawRuledPaper(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  inverted = false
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

  ctx.save();
  if (inverted) {
    const centerX = 8 + shadowW / 2;
    const centerY = 8 + shadowH / 2;
    ctx.translate(centerX, centerY);
    ctx.rotate(Math.PI);
    ctx.translate(-centerX, -centerY);
  }

  ctx.fillStyle = '#d8c5a8';
  for (let y = startY; y <= endY; y += lineStep) {
    ctx.fillRect(leftX, y, lineW, 3);
  }
  ctx.fillStyle = '#d99a8e';
  ctx.fillRect(Math.round(width * 0.13), 30, 4, height - 64);
  ctx.restore();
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
  const grad = ctx.createLinearGradient(0, 112, 0, 0);
  grad.addColorStop(0, 'rgba(232, 223, 209, 0)');
  grad.addColorStop(0.2, 'rgba(232, 223, 209, 0.55)');
  grad.addColorStop(0.65, 'rgba(232, 223, 209, 0.22)');
  grad.addColorStop(1, 'rgba(232, 223, 209, 0)');
  ctx.lineCap = 'round';
  ctx.strokeStyle = grad;
  for (const width of [9, 4, 1.5]) {
    ctx.filter = width > 4 ? 'blur(3px)' : 'blur(1px)';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(25, 112);
    ctx.bezierCurveTo(10, 91, 38, 80, 26, 60);
    ctx.bezierCurveTo(8, 37, 34, 28, 23, 0);
    ctx.stroke();
  }
  ctx.filter = 'none';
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
  const colors = ['#526038', '#78804a', '#92915a', '#3f4c2c', '#b5a879'];
  for (let i = 0; i < 94; i++) {
    const y = 3 + ((i * 37) % 80);
    const spread = 5 + y * 0.16;
    const x = 24 + Math.sin(i * 7.13) * spread;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(i * 2.4);
    ctx.fillStyle = colors[i % colors.length]!;
    const w = i % 7 === 0 ? 1 : 1.5 + (i % 3) * 0.6;
    const h = i % 7 === 0 ? 4 : 1.2 + (i % 4) * 0.4;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
}

function drawLightSwitchProp(ctx: CanvasRenderingContext2D, isOn: boolean): void {
  drawRoundedBox(ctx, 6, 8, 64, 118, 12, PALETTE.woodShadow);
  drawRoundedBox(ctx, 9, 10, 58, 112, 10, PALETTE.woodBase);
  drawRoundedBox(ctx, 11, 12, 54, 106, 9, PALETTE.woodMid);

  const plateGrad = ctx.createLinearGradient(16, 17, 60, 115);
  plateGrad.addColorStop(0, PALETTE.brassLight);
  plateGrad.addColorStop(0.5, '#c89643');
  plateGrad.addColorStop(1, PALETTE.brassDark);
  drawRoundedBox(ctx, 15, 16, 46, 100, 7, PALETTE.woodShadow);
  drawRoundedBox(ctx, 16.5, 17.5, 43, 97, 6, plateGrad);

  ctx.strokeStyle = PALETTE.amberCore;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(19, 20, 38, 92, 4.5);
  ctx.stroke();

  for (const sy of [25, 107]) {
    ctx.beginPath();
    ctx.arc(38, sy, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.woodShadow;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(38, sy - 0.5, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#e7c178';
    ctx.fill();
    ctx.strokeStyle = PALETTE.woodShadow;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(36, sy - 0.5);
    ctx.lineTo(40, sy - 0.5);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(38, 37, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.woodShadow;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(38, 37, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = '#5c411b';
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = PALETTE.woodShadow;
  ctx.fillStyle = isOn ? PALETTE.amberCore : '#8d652c';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(38, 53, 4.8, 0.28 * Math.PI, 0.72 * Math.PI, true);
  ctx.lineTo(35.8, 59);
  ctx.lineTo(40.2, 59);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.woodShadow;
  ctx.fillRect(36.4, 59.5, 3.2, 2);
  if (isOn) {
    ctx.strokeStyle = PALETTE.amberCore;
    ctx.lineWidth = 1.2;
    for (const [x1, y1, x2, y2] of [
      [38, 45.5, 38, 47.2],
      [30.5, 48.5, 32, 49.8],
      [45.5, 48.5, 44, 49.8]
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(38, 82, 11.5, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.woodShadow;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(38, 82, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.brassDark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(38, 81, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#2c1e12';
  ctx.fill();

  const tipY = isOn ? 62 : 101;
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.woodShadow;
  ctx.lineWidth = 9.5;
  ctx.beginPath();
  ctx.moveTo(38, 82);
  ctx.lineTo(38, tipY);
  ctx.stroke();

  const leverGrad = ctx.createLinearGradient(34, Math.min(82, tipY), 42, Math.max(82, tipY));
  leverGrad.addColorStop(0, '#f3ebd8');
  leverGrad.addColorStop(0.5, '#d6b472');
  leverGrad.addColorStop(1, '#7d5622');
  ctx.strokeStyle = leverGrad;
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(38, 82);
  ctx.lineTo(38, tipY);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(38, tipY, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.amberCore;
  ctx.fill();
}

function drawAcRemoteButtonCap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  drawRoundedBox(ctx, x, y + 2, w, h, r, '#8b8781');
  drawRoundedBox(ctx, x, y, w, h, r, '#f7f5f0');
  ctx.strokeStyle = '#cbc6be';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x + 0.6, y + 0.6, w - 1.2, h - 1.2, Math.max(1, r - 0.5));
  ctx.stroke();
}

function drawAcRemoteCircleCap(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy + 1.8, r, 0, Math.PI * 2);
  ctx.fillStyle = '#8b8781';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#f7f5f0';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#cbc6be';
  ctx.stroke();
}

function drawAcRemoteProp(ctx: CanvasRenderingContext2D): void {
  drawRoundedBox(ctx, 11, 11, 188, 438, 44, PALETTE.woodShadow);

  const bodyGrad = ctx.createLinearGradient(14, 14, 196, 446);
  bodyGrad.addColorStop(0, '#fcfbf8');
  bodyGrad.addColorStop(0.55, '#edeae3');
  bodyGrad.addColorStop(1, '#d3cec4');
  drawRoundedBox(ctx, 14, 14, 182, 432, 41, bodyGrad);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(17, 17, 176, 426, 38);
  ctx.stroke();

  const bezelGrad = ctx.createLinearGradient(25, 28, 185, 314);
  bezelGrad.addColorStop(0, '#d0ceca');
  bezelGrad.addColorStop(0.7, '#bdbab5');
  bezelGrad.addColorStop(1, '#a9a6a0');
  drawRoundedBox(ctx, 25, 28, 160, 286, 30, '#8e8b85');
  drawRoundedBox(ctx, 26.5, 29.5, 157, 283, 29, bezelGrad);

  drawRoundedBox(ctx, 37, 41, 136, 126, 9, '#4c5049');
  drawRoundedBox(ctx, 41, 45, 128, 118, 6, '#9ba697');

  drawAcRemoteCircleCap(ctx, 60, 200, 16);
  ctx.strokeStyle = '#e0672b';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(60, 201, 6.2, -Math.PI * 0.3, Math.PI * 1.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(60, 193.5);
  ctx.lineTo(60, 199.5);
  ctx.stroke();

  drawAcRemoteButtonCap(ctx, 130, 186, 40, 27, 13);
  ctx.fillStyle = '#383633';
  ctx.font = '700 10px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Mode', 150, 200);

  drawAcRemoteButtonCap(ctx, 44, 226, 32, 72, 16);
  ctx.strokeStyle = '#383633';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(55, 241);
  ctx.lineTo(65, 241);
  ctx.moveTo(60, 236);
  ctx.lineTo(60, 246);
  ctx.moveTo(55, 283);
  ctx.lineTo(65, 283);
  ctx.stroke();
  ctx.font = '600 8.5px "Segoe UI", sans-serif';
  ctx.fillStyle = '#524f4a';
  ctx.fillText('Temp', 60, 262);

  drawAcRemoteCircleCap(ctx, 105, 238, 14.5);
  ctx.strokeStyle = '#474541';
  ctx.lineWidth = 1.6;
  for (const offset of [-3.5, 0, 3.5]) {
    ctx.beginPath();
    ctx.moveTo(105 + offset, 233);
    ctx.quadraticCurveTo(105 + offset * 1.4, 238, 105 + offset * 1.8, 243);
    ctx.stroke();
  }

  drawAcRemoteCircleCap(ctx, 105, 278, 14.5);
  ctx.fillStyle = '#474541';
  ctx.font = '600 6.8px "Segoe UI", sans-serif';
  ctx.fillText('Single', 105, 275);
  ctx.fillText('User', 105, 283);

  drawAcRemoteButtonCap(ctx, 134, 226, 32, 72, 16);
  ctx.strokeStyle = '#383633';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(145, 243);
  ctx.lineTo(150, 238);
  ctx.lineTo(155, 243);
  ctx.moveTo(145, 281);
  ctx.lineTo(150, 286);
  ctx.lineTo(155, 281);
  ctx.stroke();
  ctx.font = '600 8.5px "Segoe UI", sans-serif';
  ctx.fillStyle = '#524f4a';
  ctx.fillText('Fan', 150, 262);

  const lowerRows: ReadonlyArray<{ y: number; labels: readonly [string, string, string] }> = [
    { y: 332, labels: ['Timer', 'Options', 'Settings'] },
    { y: 374, labels: ['<', 'SET', '>'] }
  ];
  for (const row of lowerRows) {
    [56, 105, 154].forEach((cx, idx) => {
      drawAcRemoteButtonCap(ctx, cx - 21, row.y, 42, 26, 13);
      ctx.fillStyle = '#4a4742';
      ctx.font = row.y === 374 && idx !== 1 ? '700 12px "Segoe UI", sans-serif' : '600 8px "Segoe UI", sans-serif';
      ctx.fillText(row.labels[idx]!, cx, row.y + 13);
    });
  }
}

function drawAcRemoteSilhouette(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(14, 14, 182, 432, 41);
  ctx.fillStyle = 'rgba(255, 241, 196, 0.1)';
  ctx.fill();
  ctx.setLineDash([12, 8]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffd257';
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(41, 45, 128, 118, 6);
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = 'rgba(255, 241, 196, 0.55)';
  ctx.stroke();
  ctx.restore();
}

function drawAcBreezeWisp(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.lineCap = 'round';
  const lines: ReadonlyArray<{ y0: number; y1: number; y2: number; width: number }> = [
    { y0: 15, y1: 5, y2: 20, width: 7.5 },
    { y0: 27, y1: 16, y2: 31, width: 5.5 },
    { y0: 36, y1: 44, y2: 29, width: 3.5 }
  ];
  for (const line of lines) {
    const grad = ctx.createLinearGradient(0, 0, 200, 0);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.76, 'rgba(255, 255, 255, 0.68)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = line.width;
    ctx.filter = line.width >= 5 ? 'blur(2px)' : 'blur(1px)';
    ctx.beginPath();
    ctx.moveTo(4, line.y0);
    ctx.bezierCurveTo(58, line.y1, 134, line.y2, 196, line.y0 + 3);
    ctx.stroke();
  }
  ctx.filter = 'none';
  ctx.restore();
}

function drawAcModeIcon(ctx: CanvasRenderingContext2D, mode: 'cool' | 'heat'): void {
  ctx.save();
  ctx.lineCap = 'round';
  if (mode === 'cool') {
    ctx.strokeStyle = '#163547';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI) / 3;
      const dx = Math.cos(ang) * 8;
      const dy = Math.sin(ang) * 8;
      ctx.beginPath();
      ctx.moveTo(12 - dx, 12 - dy);
      ctx.lineTo(12 + dx, 12 + dy);
      ctx.stroke();
      for (const sign of [-1, 1]) {
        const bx = 12 + sign * Math.cos(ang) * 5.2;
        const by = 12 + sign * Math.sin(ang) * 5.2;
        const p1 = ang + sign * 0.65;
        const p2 = ang - sign * 0.65;
        ctx.beginPath();
        ctx.moveTo(bx + sign * Math.cos(p1) * 3, by + sign * Math.sin(p1) * 3);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + sign * Math.cos(p2) * 3, by + sign * Math.sin(p2) * 3);
        ctx.stroke();
      }
    }
  } else {
    ctx.fillStyle = '#d96b27';
    ctx.strokeStyle = '#4a2511';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(12, 12, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#4a2511';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(12 + Math.cos(ang) * 7, 12 + Math.sin(ang) * 7);
      ctx.lineTo(12 + Math.cos(ang) * 9.5, 12 + Math.sin(ang) * 9.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawRadioAntenna(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.lineCap = 'round';

  ctx.strokeStyle = '#1b1d22';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(8, 131);
  ctx.lineTo(8, 12);
  ctx.stroke();

  const lowerGrad = ctx.createLinearGradient(5, 0, 11, 0);
  lowerGrad.addColorStop(0, '#787e8a');
  lowerGrad.addColorStop(0.45, '#f2f5fa');
  lowerGrad.addColorStop(1, '#5a5f69');
  ctx.strokeStyle = lowerGrad;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(8, 131);
  ctx.lineTo(8, 66);
  ctx.stroke();

  ctx.strokeStyle = '#c8ced8';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(8, 68);
  ctx.lineTo(8, 13);
  ctx.stroke();

  ctx.fillStyle = '#383c44';
  ctx.fillRect(5, 65, 6, 3);
  ctx.fillRect(5.5, 39, 5, 2.5);

  ctx.beginPath();
  ctx.arc(8, 9, 4.4, 0, Math.PI * 2);
  ctx.fillStyle = '#202228';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(8, 9, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = '#e7ebf2';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(7, 8, 1.2, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}

function drawBatteriesProp(ctx: CanvasRenderingContext2D): void {
  const drawSingleBattery = (cx: number, cy: number, angleDeg: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((angleDeg * Math.PI) / 180);
    drawRoundedBox(ctx, -9, -18, 18, 36, 3, '#161417');
    drawRoundedBox(ctx, -4, -21, 8, 5, 2, '#c8ccd4');
    drawRoundedBox(ctx, -7.5, -16, 15, 11, 2, '#d97f2b');
    drawRoundedBox(ctx, -7.5, -14, 5, 9, 1, '#f3b155');
    drawRoundedBox(ctx, -7.5, -5, 15, 21, 2, '#242228');
    ctx.fillStyle = PALETTE.amberCore;
    ctx.fillRect(-1.5, -12, 3, 1.5);
    ctx.fillRect(-0.75, -12.75, 1.5, 3);
    ctx.restore();
  };
  drawSingleBattery(19, 23, -13);
  drawSingleBattery(41, 22, 10);
}

function drawCardTentFrame(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(14, 7);
  ctx.lineTo(114, 7);
  ctx.lineTo(122, 18);
  ctx.lineTo(6, 18);
  ctx.closePath();
  ctx.fillStyle = '#8b6e4e';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = PALETTE.woodShadow;
  ctx.stroke();

  ctx.strokeStyle = '#c4a678';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(16, 9);
  ctx.lineTo(112, 9);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(10, 14);
  ctx.lineTo(118, 14);
  ctx.quadraticCurveTo(123, 14, 123, 19);
  ctx.lineTo(125, 74);
  ctx.quadraticCurveTo(125, 80, 119, 80);
  ctx.lineTo(9, 80);
  ctx.quadraticCurveTo(3, 80, 3, 74);
  ctx.lineTo(5, 19);
  ctx.quadraticCurveTo(5, 14, 10, 14);
  ctx.closePath();

  const cardGrad = ctx.createLinearGradient(0, 14, 0, 80);
  cardGrad.addColorStop(0, PALETTE.paperHi);
  cardGrad.addColorStop(0.68, PALETTE.paperBase);
  cardGrad.addColorStop(1, '#d3bc99');
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = PALETTE.woodShadow;
  ctx.stroke();

  ctx.fillStyle = PALETTE.paperShadow;
  ctx.fillRect(7, 75, 114, 3);

  ctx.strokeStyle = '#b58a3f';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(13, 18.5);
  ctx.lineTo(115, 18.5);
  ctx.lineTo(119.5, 73.5);
  ctx.lineTo(8.5, 73.5);
  ctx.closePath();
  ctx.stroke();

  for (const [rx, ry] of [
    [13, 19],
    [115, 19],
    [10, 72],
    [118, 72]
  ] as const) {
    ctx.beginPath();
    ctx.arc(rx, ry, 2, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.brassLight;
    ctx.fill();
  }
}

function drawDrinkSlotSeal(ctx: CanvasRenderingContext2D, cx: number, cy: number, active: boolean): void {
  if (active) {
    ctx.beginPath();
    ctx.arc(cx, cy, 21.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(242, 176, 76, 0.28)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 18.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 241, 196, 0.65)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#b58a3f';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 15.5, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx + 12.5, cy - 12.5, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.amberGlow;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = PALETTE.woodShadow;
    ctx.stroke();
    return;
  }

  ctx.beginPath();
  ctx.arc(cx, cy, 17.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(216, 197, 168, 0.28)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(107, 83, 68, 0.35)';
  ctx.stroke();
}

function drawMiniMateIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, active: boolean): void {
  ctx.save();
  ctx.globalAlpha = active ? 1 : 0.56;

  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.woodShadow;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(cx + 2, cy - 2);
  ctx.lineTo(cx + 11, cy - 14);
  ctx.stroke();

  ctx.strokeStyle = '#c8ccd4';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx + 2, cy - 2);
  ctx.lineTo(cx + 11, cy - 14);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 9, cy - 3);
  ctx.quadraticCurveTo(cx - 12, cy + 12, cx - 5, cy + 14);
  ctx.lineTo(cx + 5, cy + 14);
  ctx.quadraticCurveTo(cx + 12, cy + 12, cx + 9, cy - 3);
  ctx.closePath();
  const woodGrad = ctx.createLinearGradient(cx - 10, cy, cx + 10, cy);
  woodGrad.addColorStop(0, PALETTE.woodHi);
  woodGrad.addColorStop(0.55, PALETTE.woodMid);
  woodGrad.addColorStop(1, PALETTE.woodBase);
  ctx.fillStyle = woodGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.woodShadow;
  ctx.stroke();

  drawRoundedBox(ctx, cx - 10, cy - 6, 20, 4.5, 2, PALETTE.woodShadow);
  drawRoundedBox(ctx, cx - 9, cy - 5.2, 18, 3, 1.5, PALETTE.brassLight);

  ctx.beginPath();
  ctx.ellipse(cx, cy - 5.5, 7.5, 2.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.yerbaLeaf;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx - 2, cy - 6, 3.2, 1.3, -0.2, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.yerbaLight;
  ctx.fill();

  ctx.restore();
}

function drawMiniCoffeeIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, active: boolean): void {
  ctx.save();
  ctx.globalAlpha = active ? 1 : 0.56;

  ctx.strokeStyle = '#8b6b4a';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (const offsetX of [-3.5, 3.5]) {
    ctx.beginPath();
    ctx.moveTo(cx - 1 + offsetX, cy - 8);
    ctx.quadraticCurveTo(cx - 3 + offsetX, cy - 11.5, cx - 0.5 + offsetX, cy - 15);
    ctx.stroke();
  }

  ctx.strokeStyle = PALETTE.woodShadow;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.arc(cx + 8, cy + 4, 5.2, -Math.PI * 0.48, Math.PI * 0.48);
  ctx.stroke();
  ctx.strokeStyle = '#dfd3c3';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx + 8, cy + 4, 5.2, -Math.PI * 0.48, Math.PI * 0.48);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 10, cy - 3);
  ctx.lineTo(cx + 8, cy - 3);
  ctx.lineTo(cx + 6.8, cy + 12);
  ctx.quadraticCurveTo(cx - 1, cy + 15.5, cx - 8.8, cy + 12);
  ctx.closePath();
  const mugGrad = ctx.createLinearGradient(cx - 10, cy, cx + 8, cy);
  mugGrad.addColorStop(0, '#eee3d5');
  mugGrad.addColorStop(0.65, '#dfd3c3');
  mugGrad.addColorStop(1, '#a9998b');
  ctx.fillStyle = mugGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.woodShadow;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx - 1, cy - 3, 9, 3.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#dfd3c3';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = PALETTE.woodShadow;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx - 1, cy - 2.8, 6.8, 2.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.coffeeStream;
  ctx.fill();

  ctx.restore();
}

function drawSwapArrows(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.strokeStyle = PALETTE.brassDark;
  ctx.fillStyle = PALETTE.brassDark;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(cx - 6.5, cy - 4);
  ctx.lineTo(cx + 5.5, cy - 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + 7, cy - 4);
  ctx.lineTo(cx + 3, cy - 7.2);
  ctx.lineTo(cx + 3, cy - 0.8);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + 6.5, cy + 4);
  ctx.lineTo(cx - 5.5, cy + 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy + 4);
  ctx.lineTo(cx - 3, cy + 0.8);
  ctx.lineTo(cx - 3, cy + 7.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDrinkMenuCard(ctx: CanvasRenderingContext2D, activeDrink: DrinkChoice): void {
  drawCardTentFrame(ctx);
  drawDrinkSlotSeal(ctx, 33, 47, activeDrink === 'mate');
  drawDrinkSlotSeal(ctx, 95, 47, activeDrink === 'coffee');
  drawMiniMateIcon(ctx, 33, 47, activeDrink === 'mate');
  drawMiniCoffeeIcon(ctx, 95, 47, activeDrink === 'coffee');
  drawSwapArrows(ctx, 64, 47);
}

function drawLightingOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rgb: { r: number; g: number; b: number },
  alphaAt: (worldX: number, worldY: number) => number
): void {
  const imageData = ctx.createImageData(width, height);
  const data = imageData.data;
  const scaleX = 1920 / width;
  const scaleY = 1080 / height;

  for (let py = 0; py < height; py++) {
    const worldY = (py + 0.5) * scaleY;
    for (let px = 0; px < width; px++) {
      const worldX = (px + 0.5) * scaleX;
      const idx = (py * width + px) * 4;
      data[idx] = rgb.r;
      data[idx + 1] = rgb.g;
      data[idx + 2] = rgb.b;
      data[idx + 3] = Math.round(Math.min(1, Math.max(0, alphaAt(worldX, worldY))) * 255);
    }
  }
  ctx.putImageData(imageData, 0, 0);
}

export function registerPixelSprites(scene: Phaser.Scene): void {
  makeCanvas(scene, 'lamp_glow', 1040, 1040, drawSmoothLampGlow);
  makeCanvas(scene, 'ambient_dark_lamp_cutout', 480, 270, (ctx) =>
    drawLightingOverlay(ctx, 480, 270, AMBIENT_DARK_RGB, computeLampCutoutDarknessAlpha)
  );
  makeCanvas(scene, 'ambient_dark_lamp_patch', 480, 270, (ctx) =>
    drawLightingOverlay(ctx, 480, 270, AMBIENT_DARK_RGB, (x, y) =>
      computeLampPatchAlpha(computeLampCutoutDarknessAlpha(x, y))
    )
  );
  makeCanvas(scene, 'lamp_off_left_cool', 480, 270, (ctx) =>
    drawLightingOverlay(ctx, 480, 270, LAMP_OFF_COOL_RGB, computeLampOffCoolAlpha)
  );
  makeCanvas(scene, 'paddle_yes', 176, 344, (ctx) => drawPaddle(ctx, 'yes', false));
  makeCanvas(scene, 'paddle_no', 176, 344, (ctx) => drawPaddle(ctx, 'no', false));
  makeCanvas(scene, 'paddle_yes_top', 176, 344, (ctx) => drawPaddle(ctx, 'yes', true));
  makeCanvas(scene, 'paddle_no_top', 176, 344, (ctx) => drawPaddle(ctx, 'no', true));
  makeCanvas(scene, 'paper_back', 312, 216, drawPaperBack);
  makeCanvas(scene, 'paper_compose', 312, 216, (ctx) => drawRuledPaper(ctx, 312, 216));
  makeCanvas(scene, 'paper_compose_top', 312, 216, (ctx) => drawRuledPaper(ctx, 312, 216, true));
  makeCanvas(scene, 'paper_front', 576, 344, (ctx) => drawRuledPaper(ctx, 576, 344));
  makeCanvas(scene, 'wood_ripple', 136, 72, drawWoodRipple);
  makeCanvas(scene, 'clap_burst', 92, 54, drawClapBurst);
  makeCanvas(scene, 'steam_puff', 48, 112, drawSteamPuff);
  makeCanvas(scene, 'heart_prop', 96, 96, drawHeartProp);
  makeCanvas(scene, 'prop_light_switch_on', 76, 132, (ctx) => drawLightSwitchProp(ctx, true));
  makeCanvas(scene, 'prop_light_switch_off', 76, 132, (ctx) => drawLightSwitchProp(ctx, false));
  makeCanvas(scene, 'prop_ac_remote', 210, 460, drawAcRemoteProp);
  makeCanvas(scene, 'prop_ac_remote_silhouette', 210, 460, drawAcRemoteSilhouette);
  makeCanvas(scene, 'ac_breeze_wisp', 200, 50, drawAcBreezeWisp);
  makeCanvas(scene, 'ac_icon_cool', 24, 24, (ctx) => drawAcModeIcon(ctx, 'cool'));
  makeCanvas(scene, 'ac_icon_heat', 24, 24, (ctx) => drawAcModeIcon(ctx, 'heat'));
  makeCanvas(scene, 'prop_radio_antenna', 16, 136, drawRadioAntenna);
  makeCanvas(scene, 'prop_batteries', 60, 44, drawBatteriesProp);
  makeCanvas(scene, 'prop_drink_card_mate', 128, 84, (ctx) => drawDrinkMenuCard(ctx, 'mate'));
  makeCanvas(scene, 'prop_drink_card_coffee', 128, 84, (ctx) => drawDrinkMenuCard(ctx, 'coffee'));
  makeCanvas(scene, 'coffee_stream', 44, 68, (ctx) =>
    drawLiquidStream(ctx, 68, PALETTE.coffeeStream, '#6b3a22', 30, 14)
  );
  makeCanvas(scene, 'water_stream', 40, 120, (ctx) =>
    drawLiquidStream(ctx, 120, 'rgba(205, 219, 207, 0.52)', 'rgba(241, 235, 211, 0.7)', 20, 20)
  );
  makeCanvas(scene, 'yerba_stream', 48, 86, drawYerbaStream);
}
