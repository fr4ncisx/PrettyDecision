import { describe, expect, it } from 'bun:test';
import {
  advanceCoffeeRefill,
  advanceMateCebar,
  closePassedTurn,
  createInitialState,
  getSeatPaddleVisibility,
  getTakenArmStyle,
  joinPlayer,
  nextRound,
  passQuestion,
  pourYerba,
  selectPaddle,
  setSideCat,
  setWritingStatus,
  sipMate,
  sipOrStartRefill,
  startCebarMate,
  toggleLamp,
  vacateSeat
} from '../shared/gameMachine.js';
import { sanitizeNickname, sanitizeNoteText } from '../shared/protocol.js';

describe('sanitization', () => {
  it('strips control characters and caps length for nicknames and notes', () => {
    expect(sanitizeNickname('  Ana\u0000\n  Maria   ')).toBe('Ana Maria');
    expect(sanitizeNickname('A'.repeat(30))).toHaveLength(16);
    expect(sanitizeNoteText('Hola\nmundo\u0007!')).toBe('Hola mundo!');
    expect(sanitizeNoteText('x'.repeat(220))).toHaveLength(160);
  });
});

describe('gameMachine', () => {
  it('lets both join with opposite genders and gives Round 1 starter to female', () => {
    const s0 = createInitialState();
    const s1 = joinPlayer(s0, 'host', 'Lucas', 'male');
    expect(s1.ok).toBe(true);
    expect(s1.state.phase).toBe('waiting_peer');
    expect(getTakenArmStyle(s1.state, 'guest')).toBe('male');

    const conflict = joinPlayer(s1.state, 'guest', 'Mateo', 'male');
    expect(conflict.ok).toBe(false);

    const s2 = joinPlayer(s1.state, 'guest', 'Sofía', 'female');
    expect(s2.ok).toBe(true);
    expect(s2.state.phase).toBe('answering');
    expect(s2.state.starterSeat).toBe('guest');
    expect(s2.state.activeSeat).toBe('guest');
  });

  it('gives Round 1 starter to host if host entered as female', () => {
    const s1 = joinPlayer(createInitialState(), 'host', 'Sofía', 'female').state;
    const s2 = joinPlayer(s1, 'guest', 'Lucas', 'male').state;
    expect(s2.phase).toBe('answering');
    expect(s2.starterSeat).toBe('host');
  });

  it('vacates seat immediately on disconnect and resets round for next peer', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;
    state = joinPlayer(state, 'guest', 'Sofía', 'female').state;
    state = selectPaddle(state, 'guest', 'yes').state;
    state = setSideCat(state, 'host', 4);
    state = setSideCat(state, 'guest', 7);

    const vacated = vacateSeat(state, 'guest');
    expect(vacated.phase).toBe('waiting_peer');
    expect(vacated.cats).toEqual({ host: null, guest: null });
    expect(vacated.players.guest.connected).toBe(false);
    expect(vacated.players.guest.nickname).toBe('');
    expect(vacated.players.guest.armStyle).toBeNull();
    expect(vacated.players.host.connected).toBe(true);
    expect(vacated.players.host.paddle).toBeNull();
  });

  it('keeps independent cat slots per receiving side when players throw cats', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;
    state = joinPlayer(state, 'guest', 'Sofía', 'female').state;

    state = setSideCat(state, 'host', 3);
    expect(state.cats).toEqual({ host: null, guest: 3 });

    state = setSideCat(state, 'guest', 9);
    expect(state.cats).toEqual({ host: 9, guest: 3 });

    state = setSideCat(state, 'host', 11);
    expect(state.cats).toEqual({ host: 9, guest: 11 });
  });

  it('handles direct round end without passing and alternates starter', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;
    state = joinPlayer(state, 'guest', 'Sofía', 'female').state;

    const passTooEarly = passQuestion(state, 'guest');
    expect(passTooEarly.ok).toBe(false);

    state = selectPaddle(state, 'guest', 'yes').state;
    expect(state.phase).toBe('deciding_pass');

    state = nextRound(state, 'guest').state;
    expect(state.phase).toBe('answering');
    expect(state.round).toBe(2);
    expect(state.starterSeat).toBe('host');
    expect(state.players.host.paddle).toBeNull();
    expect(state.players.guest.paddle).toBeNull();
  });

  it('requires written note to pass and reveals it after receiver answers and closes', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;
    state = joinPlayer(state, 'guest', 'Sofía', 'female').state;
    state = selectPaddle(state, 'guest', 'yes').state;

    const emptyPass = passQuestion(state, 'guest', '   ');
    expect(emptyPass.ok).toBe(false);

    state = setWritingStatus(state, 'guest', 'poised').state;
    expect(state.players.guest.noteCompose).toBe('poised');
    state = setWritingStatus(state, 'guest', 'typing').state;
    expect(state.players.guest.noteCompose).toBe('typing');
    expect(setWritingStatus(state, 'host', 'typing').ok).toBe(false);

    const passed = passQuestion(state, 'guest', '¿Salimos esta noche?');
    expect(passed.ok).toBe(true);
    state = passed.state;
    expect(state.phase).toBe('passed_answering');
    expect(state.players.guest.noteCompose).toBe('idle');
    expect(state.paper.authorSeat).toBe('guest');
    expect(state.paper.holderSeat).toBe('host');
    expect(state.paper.questionText).toBe('¿Salimos esta noche?');
    expect(state.paper.revealedText).toBeNull();

    const closeWithoutPaddle = closePassedTurn(state, 'host');
    expect(closeWithoutPaddle.ok).toBe(false);

    state = selectPaddle(state, 'host', 'no').state;
    const closed = closePassedTurn(state, 'host');
    expect(closed.ok).toBe(true);
    expect(closed.state.phase).toBe('round_complete');
    expect(closed.state.paper.revealedText).toBe('¿Salimos esta noche?');

    const r2 = nextRound(closed.state, 'guest');
    expect(r2.ok).toBe(true);
    expect(r2.state.paper.authorSeat).toBeNull();
    expect(r2.state.paper.questionText).toBeNull();
    expect(r2.state.paper.revealedText).toBeNull();
    expect(r2.state.paper.holderSeat).toBeNull();
  });

  it('drains coffee per sip and slowly refills from empty', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;

    for (const expected of [2, 1, 0] as const) {
      const sipped = sipOrStartRefill(state, 'host');
      expect(sipped.ok).toBe(true);
      expect(sipped.mode).toBe('sip');
      state = sipped.state;
      expect(state.players.host.coffeeLevel).toBe(expected);
    }

    const refill = sipOrStartRefill(state, 'host');
    expect(refill.ok).toBe(true);
    expect(refill.mode).toBe('refill_start');
    state = refill.state;
    expect(state.players.host.coffeeRefilling).toBe(true);

    const blockedWhileRefilling = sipOrStartRefill(state, 'host');
    expect(blockedWhileRefilling.ok).toBe(false);

    state = advanceCoffeeRefill(state, 'host');
    expect(state.players.host.coffeeLevel).toBe(1);
    state = advanceCoffeeRefill(state, 'host');
    expect(state.players.host.coffeeLevel).toBe(2);
    state = advanceCoffeeRefill(state, 'host');
    expect(state.players.host.coffeeLevel).toBe(3);
    expect(state.players.host.coffeeRefilling).toBe(false);
  });

  it('enforces mate order (yerba first, then termo hot water) and marks last sip', () => {
    let state = joinPlayer(createInitialState(), 'guest', 'Sofía', 'female', 'mate').state;
    expect(state.players.guest.drinkStyle).toBe('mate');
    expect(state.players.guest.mateStage).toBe('empty');
    expect(state.players.guest.mateWaterLevel).toBe(0);

    expect(startCebarMate(state, 'guest').ok).toBe(false);
    expect(sipMate(state, 'guest').ok).toBe(false);

    const yerbaRes = pourYerba(state, 'guest');
    expect(yerbaRes.ok).toBe(true);
    state = yerbaRes.state;
    expect(state.players.guest.mateStage).toBe('dry_yerba');
    expect(pourYerba(state, 'guest').ok).toBe(false);
    expect(sipMate(state, 'guest').ok).toBe(false);

    const cebarRes = startCebarMate(state, 'guest');
    expect(cebarRes.ok).toBe(true);
    state = cebarRes.state;
    expect(state.players.guest.mateCebando).toBe(true);

    for (const expectedWater of [1, 2, 3] as const) {
      state = advanceMateCebar(state, 'guest');
      expect(state.players.guest.mateWaterLevel).toBe(expectedWater);
      expect(state.players.guest.mateStage).toBe('ready');
    }
    expect(state.players.guest.mateCebando).toBe(false);

    const sip1 = sipMate(state, 'guest');
    expect(sip1.ok).toBe(true);
    expect(sip1.isLastSip).toBe(false);
    state = sip1.state;

    const sip2 = sipMate(state, 'guest');
    expect(sip2.ok).toBe(true);
    expect(sip2.isLastSip).toBe(false);
    state = sip2.state;

    const sip3 = sipMate(state, 'guest');
    expect(sip3.ok).toBe(true);
    expect(sip3.isLastSip).toBe(true);
    expect(sip3.mode).toBe('sip');
    state = sip3.state;
    expect(state.players.guest.mateWaterLevel).toBe(0);
    expect(state.players.guest.mateCebadas).toBe(1);
    expect(sipMate(state, 'guest').ok).toBe(false);

    state = startCebarMate(state, 'guest').state;
    for (let i = 0; i < 3; i++) {
      state = advanceMateCebar(state, 'guest');
    }
    expect(state.players.guest.mateCebadas).toBe(2);

    state = sipMate(state, 'guest').state;
    state = sipMate(state, 'guest').state;
    const washedSip = sipMate(state, 'guest');
    expect(washedSip.ok).toBe(true);
    expect(washedSip.mode).toBe('washed');
    expect(washedSip.isLastSip).toBe(true);
    state = washedSip.state;
    expect(state.players.guest.mateStage).toBe('washed');
    expect(startCebarMate(state, 'guest').ok).toBe(false);
    expect(pourYerba(state, 'guest').ok).toBe(false);

    const emptied = sipMate(state, 'guest');
    expect(emptied.ok).toBe(true);
    expect(emptied.mode).toBe('emptied');
    expect(emptied.state.players.guest.mateStage).toBe('empty');
    expect(emptied.state.players.guest.mateCebadas).toBe(0);
    expect(pourYerba(emptied.state, 'guest').ok).toBe(true);
  });

  it('toggles lamp state', () => {
    const s0 = createInitialState();
    expect(toggleLamp(s0).lampOn).toBe(false);
  });

  it('shows paddles strictly by active turn, hiding passed starter paddles and leaving only final responder choice in round_complete', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;
    expect(getSeatPaddleVisibility(state, 'host', 'host')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });
    expect(getSeatPaddleVisibility(state, 'host', 'guest')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });

    state = joinPlayer(state, 'guest', 'Sofía', 'female').state;
    expect(getSeatPaddleVisibility(state, 'guest', 'guest')).toEqual({
      showYes: true,
      showNo: true,
      effectiveChoice: null
    });
    expect(getSeatPaddleVisibility(state, 'guest', 'host')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });
    expect(getSeatPaddleVisibility(state, 'host', 'guest')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });
    expect(getSeatPaddleVisibility(state, 'host', 'host')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });

    state = selectPaddle(state, 'guest', 'yes').state;
    expect(getSeatPaddleVisibility(state, 'guest', 'guest')).toEqual({
      showYes: true,
      showNo: true,
      effectiveChoice: 'yes'
    });
    expect(getSeatPaddleVisibility(state, 'host', 'guest')).toEqual({
      showYes: true,
      showNo: false,
      effectiveChoice: 'yes'
    });
    expect(getSeatPaddleVisibility(state, 'host', 'host')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });

    state = passQuestion(state, 'guest', '¿Vamos?').state;
    expect(getSeatPaddleVisibility(state, 'guest', 'guest')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });
    expect(getSeatPaddleVisibility(state, 'host', 'guest')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });
    expect(getSeatPaddleVisibility(state, 'host', 'host')).toEqual({
      showYes: true,
      showNo: true,
      effectiveChoice: null
    });
    expect(getSeatPaddleVisibility(state, 'guest', 'host')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });

    state = selectPaddle(state, 'host', 'no').state;
    expect(getSeatPaddleVisibility(state, 'host', 'host')).toEqual({
      showYes: true,
      showNo: true,
      effectiveChoice: 'no'
    });
    expect(getSeatPaddleVisibility(state, 'guest', 'host')).toEqual({
      showYes: false,
      showNo: true,
      effectiveChoice: 'no'
    });

    state = closePassedTurn(state, 'host').state;
    expect(getSeatPaddleVisibility(state, 'host', 'host')).toEqual({
      showYes: false,
      showNo: true,
      effectiveChoice: 'no'
    });
    expect(getSeatPaddleVisibility(state, 'guest', 'host')).toEqual({
      showYes: false,
      showNo: true,
      effectiveChoice: 'no'
    });
    expect(getSeatPaddleVisibility(state, 'guest', 'guest')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });

    state = nextRound(state, 'host').state;
    expect(getSeatPaddleVisibility(state, 'host', 'host')).toEqual({
      showYes: true,
      showNo: true,
      effectiveChoice: null
    });
    expect(getSeatPaddleVisibility(state, 'guest', 'host')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });
    expect(getSeatPaddleVisibility(state, 'guest', 'guest')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });
  });
});
