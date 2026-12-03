import { describe, expect, it } from 'bun:test';
import {
  AC_CLOSEUP_BUTTONS,
  AC_REMOTE_POSE,
  computeAcBreezePose,
  getAcBreezeAppearance,
  getAcDisplaySpec
} from '../client/src/scenes/rigs/acLayout.js';

describe('acLayout', () => {
  it('places the AC remote cleanly below the radio and left of Guess Who trays and lifted YES paddle', () => {
    const halfW = (AC_REMOTE_POSE.spriteWidth * AC_REMOTE_POSE.tableScale) / 2;
    const halfH = (AC_REMOTE_POSE.spriteHeight * AC_REMOTE_POSE.tableScale) / 2;
    expect(AC_REMOTE_POSE.tableX + halfW).toBeLessThan(476);
    expect(AC_REMOTE_POSE.tableY - halfH).toBeGreaterThan(585);
    expect(AC_REMOTE_POSE.tableX - halfW).toBeGreaterThan(330);
    expect(AC_REMOTE_POSE.closeupX).toBe(960);
    expect(AC_REMOTE_POSE.closeupY).toBe(540);
  });

  it('keeps close-up button hitboxes distinct and inside the remote body', () => {
    const buttons = Object.values(AC_CLOSEUP_BUTTONS);
    expect(buttons).toHaveLength(4);
    for (const btn of buttons) {
      expect(Math.abs(btn.x) + btn.width / 2).toBeLessThanOrEqual(AC_REMOTE_POSE.spriteWidth / 2);
      expect(Math.abs(btn.y) + btn.height / 2).toBeLessThanOrEqual(AC_REMOTE_POSE.spriteHeight / 2);
    }
    expect(AC_CLOSEUP_BUTTONS.tempUp.y).toBeLessThan(AC_CLOSEUP_BUTTONS.tempDown.y);
  });

  it('computes distinct LCD colors and very light sky-blue/orange breeze appearance for cool and heat', () => {
    const offSpec = getAcDisplaySpec(false, 24, 'cool');
    const coolSpec = getAcDisplaySpec(true, 21, 'cool');
    const heatSpec = getAcDisplaySpec(true, 28, 'heat');
    expect(offSpec.tempText).toBe('');
    expect(coolSpec.tempText).toBe('21°C');
    expect(heatSpec.tempText).toBe('28°C');
    expect(coolSpec.screenFill).not.toBe(heatSpec.screenFill);

    const coolBreeze = getAcBreezeAppearance('cool');
    const heatBreeze = getAcBreezeAppearance('heat');
    expect(coolBreeze.tint).toBe(0xb0ecff);
    expect(heatBreeze.tint).toBe(0xffc68c);
    expect(coolBreeze.maxAlpha).toBeGreaterThanOrEqual(0.28);
    expect(coolBreeze.maxAlpha).toBeLessThanOrEqual(0.4);
  });

  it('produces smooth continuous breeze wisp motion from top-left across the table', () => {
    const early = computeAcBreezePose(400, 0, 'cool');
    const mid = computeAcBreezePose(1800, 0, 'cool');
    expect(mid.x).toBeGreaterThan(early.x);
    expect(mid.y).toBeGreaterThan(early.y);
    expect(mid.alpha).toBeGreaterThan(0);
    expect(mid.alpha).toBeLessThanOrEqual(0.4);
  });
});
