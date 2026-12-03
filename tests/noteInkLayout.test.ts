import { describe, expect, it } from 'bun:test';
import { getNoteInkLayout, getTableNoteInkLayout } from '../client/src/scenes/rigs/noteInkLayout.js';

describe('noteInkLayout', () => {
  it('returns empty strokes and start cursor for zero length', () => {
    const empty = getNoteInkLayout(0);
    expect(empty.strokes).toHaveLength(0);
    expect(empty.tipOffsetX).toBeLessThan(-90);
    expect(empty.tipOffsetY).toBeLessThan(-50);
  });

  it('fills lines left-to-right across all five rows from 1 to 160 chars', () => {
    const halfLine1 = getNoteInkLayout(16);
    const fullLine1 = getNoteInkLayout(32);
    const midSheet = getNoteInkLayout(80);
    const fullSheet = getNoteInkLayout(160);

    expect(halfLine1.strokes.length).toBeGreaterThan(0);
    expect(fullLine1.tipOffsetY).toBe(halfLine1.tipOffsetY);
    expect(fullLine1.tipOffsetX).toBeGreaterThan(halfLine1.tipOffsetX);

    expect(midSheet.tipOffsetY).toBeGreaterThan(fullLine1.tipOffsetY);
    expect(fullSheet.tipOffsetY).toBeGreaterThan(midSheet.tipOffsetY);
    expect(fullSheet.tipOffsetX).toBeGreaterThan(80);
    expect(fullSheet.strokes.every((stroke) => stroke.every((pt) => pt.x >= -108 && pt.x <= 112))).toBe(true);
  });

  it('rotates opponent table ink 180 degrees around the ruled sheet center so line 1 starts near center and steps upward', () => {
    const oppEmpty = getTableNoteInkLayout(0, true);
    const oppHalf1 = getTableNoteInkLayout(16, true);
    const oppFull1 = getTableNoteInkLayout(32, true);
    const oppMid = getTableNoteInkLayout(80, true);
    const oppFull = getTableNoteInkLayout(160, true);

    expect(oppEmpty.tipOffsetX).toBeGreaterThan(80);
    expect(oppEmpty.tipOffsetY).toBeGreaterThan(40);
    expect(oppFull1.tipOffsetY).toBe(oppHalf1.tipOffsetY);
    expect(oppFull1.tipOffsetX).toBeLessThan(oppHalf1.tipOffsetX);
    expect(oppMid.tipOffsetY).toBeLessThan(oppFull1.tipOffsetY);
    expect(oppFull.tipOffsetY).toBeLessThan(oppMid.tipOffsetY);
    expect(getTableNoteInkLayout(24, false)).toEqual(getNoteInkLayout(24));
  });

  it('clamps out-of-range lengths cleanly', () => {
    expect(getNoteInkLayout(-10)).toEqual(getNoteInkLayout(0));
    expect(getNoteInkLayout(500)).toEqual(getNoteInkLayout(160));
  });
});
