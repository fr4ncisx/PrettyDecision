import { describe, expect, it } from 'bun:test';
import {
  DRINK_MENU_CARD_POSE,
  DRINK_SWITCH_ANIMATION,
  getDrinkMenuCardTexture,
  getDrinkSwitchTiming,
  getHotWaterPourFrame,
  getMateTexture,
  getSteamAppearance
} from '../client/src/art/drinkAppearance.js';
import {
  advanceMateCebar,
  createInitialState,
  joinPlayer,
  pourYerba,
  sipMate,
  startCebarMate
} from '../shared/gameMachine.js';

describe('mate appearance', () => {
  it('keeps the yerba damp after drinking and preserves the two-cebada lifecycle', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Mate', 'male', 'mate').state;
    const texture = () => getMateTexture(state.players.host);
    expect(texture()).toBe('prop_mate_0');
    state = pourYerba(state, 'host').state;
    expect(texture()).toBe('prop_mate_1');

    for (let cebada = 0; cebada < 2; cebada++) {
      state = startCebarMate(state, 'host').state;
      for (let level = 1; level <= 3; level++) {
        state = advanceMateCebar(state, 'host');
        expect(texture()).toBe(level === 3 ? 'prop_mate_3' : 'prop_mate_2');
      }
      for (let sip = 0; sip < 3; sip++) {
        state = sipMate(state, 'host').state;
      }
      expect(texture()).toBe(cebada === 0 ? 'prop_mate_damp' : 'prop_mate_washed');
    }

    state = sipMate(state, 'host').state;
    expect(texture()).toBe('prop_mate_0');
    state = pourYerba(state, 'host').state;
    expect(texture()).toBe('prop_mate_1');
  });
});

describe('steam appearance', () => {
  it('fades in and out without an opacity jump when a wisp wraps', () => {
    for (let index = 0; index < 3; index++) {
      const wrap = 6000 * (1 - index / 3);
      expect(getSteamAppearance(wrap - 0.01, index).alpha).toBeLessThan(0.001);
      expect(getSteamAppearance(wrap + 0.01, index).alpha).toBeLessThan(0.001);
    }
  });

  it('expands as it rises and remains subtle over long frames', () => {
    const young = getSteamAppearance(600, 0);
    const old = getSteamAppearance(4800, 0);
    expect(old.progress).toBeGreaterThan(young.progress);
    expect(old.scaleX).toBeGreaterThan(young.scaleX);
    expect(old.scaleY).toBeGreaterThan(young.scaleY);
    for (const time of [0, 100, 1500, 3000, 5999, 6000, 60_000, 3_600_000]) {
      for (let index = 0; index < 3; index++) {
        const pose = getSteamAppearance(time, index);
        expect(pose.progress).toBeGreaterThanOrEqual(0);
        expect(pose.progress).toBeLessThan(1);
        expect(pose.alpha).toBeGreaterThanOrEqual(0);
        expect(pose.alpha).toBeLessThanOrEqual(0.35);
        expect(Number.isFinite(pose.x)).toBe(true);
      }
    }
  });
});

describe('drink menu card appearance', () => {
  it('selects the matching card texture for each active drink choice', () => {
    expect(getDrinkMenuCardTexture('mate')).toBe('prop_drink_card_mate');
    expect(getDrinkMenuCardTexture('coffee')).toBe('prop_drink_card_coffee');
  });

  it('places the tent card cleanly above the local drink and below the remote at prop depth', () => {
    expect(DRINK_MENU_CARD_POSE.x).toBeGreaterThan(1620);
    expect(DRINK_MENU_CARD_POSE.x).toBeLessThan(1740);
    expect(DRINK_MENU_CARD_POSE.y - DRINK_MENU_CARD_POSE.height / 2).toBeGreaterThan(584);
    expect(DRINK_MENU_CARD_POSE.y + DRINK_MENU_CARD_POSE.height / 2).toBeLessThan(690);
    expect(DRINK_MENU_CARD_POSE.angle).not.toBe(0);
    expect(DRINK_MENU_CARD_POSE.depth).toBe(15);
    expect(DRINK_MENU_CARD_POSE.shadowDepth).toBe(14);
  });

  it('defines agile take-away and arrival choreography with staggered mate arrival', () => {
    expect(DRINK_SWITCH_ANIMATION.offscreenX).toBeGreaterThan(1920);
    expect(DRINK_SWITCH_ANIMATION.exitDurationMs).toBeGreaterThanOrEqual(240);
    expect(DRINK_SWITCH_ANIMATION.emptyPauseMs).toBeGreaterThanOrEqual(60);

    const toCoffee = getDrinkSwitchTiming('coffee');
    const toMate = getDrinkSwitchTiming('mate');

    expect(toCoffee.totalMs).toBeGreaterThanOrEqual(750);
    expect(toCoffee.totalMs).toBeLessThanOrEqual(900);
    expect(toMate.totalMs).toBeGreaterThanOrEqual(780);
    expect(toMate.totalMs).toBeLessThanOrEqual(920);
    expect(toMate.mateEnterDelayMs).toBe(toMate.enterStartMs);
    expect(toMate.termoEnterDelayMs).toBeGreaterThan(toMate.mateEnterDelayMs);
    expect(toMate.yerbaEnterDelayMs).toBeGreaterThan(toMate.termoEnterDelayMs);
    expect(toCoffee.landingAudioMs).toBeGreaterThan(toCoffee.enterStartMs);
    expect(toCoffee.landingAudioMs).toBeLessThanOrEqual(toCoffee.totalMs);
  });

  it('computes a parabolic hot water arc from the tilted red spout into the mate with ripples', () => {
    const f0 = getHotWaterPourFrame(732, 0);
    const f1 = getHotWaterPourFrame(732, 240);
    expect(f0.points.length).toBeGreaterThanOrEqual(8);
    expect(f0.points[0]!.x).toBeGreaterThan(1656);
    expect(f0.points[0]!.y).toBeLessThan(570);
    expect(f0.points.at(-1)!.x).toBeLessThan(f0.points[0]!.x);
    expect(f0.points.at(-1)!.y).toBeGreaterThan(690);
    expect(f0.rippleRadius).toBeGreaterThan(0);
    expect(f1.rippleRadius).not.toBe(f0.rippleRadius);
    expect(f0.steamAlpha).toBeGreaterThan(0);
  });
});
