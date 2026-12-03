import { MAX_NOTE_LENGTH } from '../../../../shared/protocol.js';

export interface NoteInkPoint {
  x: number;
  y: number;
}

export interface NoteInkLayout {
  strokes: NoteInkPoint[][];
  tipOffsetX: number;
  tipOffsetY: number;
}

const INK_ROW_COUNT = 5;
const CHARS_PER_LINE = MAX_NOTE_LENGTH / INK_ROW_COUNT;
const INK_START_X = -104;
const INK_WIDTH = 214;
const INK_ROW_OFFSETS_Y = [-66, -38, -10, 18, 46] as const;
const SAMPLE_STEP_PX = 2;
const WORD_CADENCE_PX = 44;
const WORD_INK_PX = 38;
const OPPONENT_ROTATION_OFFSET = -14;

export function getTableNoteInkLayout(rawLength: number, isOppositePerspective: boolean): NoteInkLayout {
  const base = getNoteInkLayout(rawLength);
  if (!isOppositePerspective) {
    return base;
  }
  return {
    strokes: base.strokes.map((stroke) =>
      stroke.map((pt) => ({
        x: OPPONENT_ROTATION_OFFSET - pt.x,
        y: OPPONENT_ROTATION_OFFSET - pt.y
      }))
    ),
    tipOffsetX: OPPONENT_ROTATION_OFFSET - base.tipOffsetX,
    tipOffsetY: OPPONENT_ROTATION_OFFSET - base.tipOffsetY
  };
}

export function getNoteInkLayout(rawLength: number): NoteInkLayout {
  const safeLength = Number.isFinite(rawLength)
    ? Math.max(0, Math.min(MAX_NOTE_LENGTH, Math.floor(rawLength)))
    : 0;

  if (safeLength === 0) {
    return {
      strokes: [],
      tipOffsetX: INK_START_X,
      tipOffsetY: INK_ROW_OFFSETS_Y[0]
    };
  }

  const cursorRow = Math.min(INK_ROW_COUNT - 1, Math.floor((safeLength - 1) / CHARS_PER_LINE));
  const strokes: NoteInkPoint[][] = [];
  let tipOffsetX = INK_START_X;
  const tipOffsetY = INK_ROW_OFFSETS_Y[cursorRow]!;

  for (let row = 0; row <= cursorRow; row += 1) {
    const rowChars = Math.min(CHARS_PER_LINE, Math.max(0, safeLength - row * CHARS_PER_LINE));
    const fillWidth = (rowChars / CHARS_PER_LINE) * INK_WIDTH;
    const rowBaselineY = INK_ROW_OFFSETS_Y[row]!;
    let currentStroke: NoteInkPoint[] = [];

    for (let dx = 0; dx <= fillWidth; dx += SAMPLE_STEP_PX) {
      const clampedDx = Math.min(dx, fillWidth);
      const inGap = clampedDx % WORD_CADENCE_PX >= WORD_INK_PX;
      if (inGap) {
        if (currentStroke.length >= 2) {
          strokes.push(currentStroke);
        }
        currentStroke = [];
        continue;
      }

      const x = INK_START_X + clampedDx;
      const y =
        rowBaselineY +
        Math.sin(clampedDx * 0.72 + row * 1.9) * 2.3 +
        Math.cos(clampedDx * 1.35 + row * 0.7) * 1.1;
      currentStroke.push({ x, y });
    }

    if (currentStroke.length >= 2) {
      strokes.push(currentStroke);
    }

    if (row === cursorRow) {
      tipOffsetX = INK_START_X + fillWidth;
    }
  }

  return { strokes, tipOffsetX, tipOffsetY };
}
