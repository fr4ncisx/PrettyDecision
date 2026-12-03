import { describe, expect, it } from 'bun:test';
import {
  advanceCoffeeRefill,
  advanceMateCebar,
  continueAfterGuessWho,
  createInitialState,
  declineRadioRequest,
  getSeatPaddleVisibility,
  getTakenArmStyle,
  grabAcRemote,
  grabRadio,
  joinPlayer,
  markPaperReadyToAnswer,
  moveRadioAntenna,
  nextRadioStation,
  nextRound,
  passQuestion,
  pourYerba,
  reconnectPlayer,
  releaseAcRemote,
  releaseRadio,
  selectPaddle,
  setSideCat,
  setWritingStatus,
  stepAcTemperature,
  stepRadioVolume,
  submitGuessWhoAnswer,
  submitGuessWhoGuess,
  submitGuessWhoQuestion,
  toggleAcMode,
  toggleAcPower,
  toggleGuessWhoCard,
  finishGuessWhoDiscard,
  insertRadioBatteries,
  sipMate,
  sipOrStartRefill,
  startCebarMate,
  switchDrink,
  toggleAmbientLight,
  toggleLamp,
  toggleRadio,
  vacateSeat,
  yieldRadio
} from '../shared/gameMachine.js';
import { getPendingGuessWhoDiscardIds } from '../shared/guessWho.js';
import {
  RADIO_ANTENNA_POSE_COUNT,
  RADIO_CHANGE_TUNING_MS,
  RADIO_DEFAULT_VOLUME,
  RADIO_MAX_VOLUME,
  RADIO_MIN_VOLUME,
  RADIO_STATION_COUNT,
  RADIO_TURN_ON_TUNING_MS,
  RADIO_VOLUME_STEP,
  sanitizeNickname,
  sanitizeNoteText,
  type GuessWhoCharacterId,
  type SeatRole,
  type TableState
} from '../shared/protocol.js';

function startNotePhase(state: TableState): TableState {
  const secretCharacters: Record<SeatRole, GuessWhoCharacterId> = { host: 'beto', guest: 'ana' };
  const question = submitGuessWhoQuestion(state, state.activeSeat, 'glasses');
  if (!question.ok) {
    throw new Error(question.error);
  }
  const answer = submitGuessWhoAnswer(question.state, question.state.activeSeat, true, secretCharacters.host);
  if (!answer.ok) {
    throw new Error(answer.error);
  }
  let discardState = answer.state;
  for (const id of getPendingGuessWhoDiscardIds(discardState.guessWho, discardState.activeSeat)) {
    const toggled = toggleGuessWhoCard(discardState, discardState.activeSeat, id);
    if (!toggled.ok) {
      throw new Error(toggled.error);
    }
    discardState = toggled.state;
  }
  const finishedDiscard = finishGuessWhoDiscard(discardState, discardState.activeSeat);
  if (!finishedDiscard.ok) {
    throw new Error(finishedDiscard.error);
  }
  const guess = submitGuessWhoGuess(finishedDiscard.state, finishedDiscard.state.activeSeat, 'ana', secretCharacters);
  if (!guess.ok) {
    throw new Error(guess.error);
  }
  return continueAfterGuessWho(guess.state, state.starterSeat).state;
}

describe('sanitization', () => {
  it('strips control characters and caps length for nicknames and notes', () => {
    expect(sanitizeNickname('  Ana\u0000\n  Maria   ')).toBe('Ana Maria');
    expect(sanitizeNickname('A'.repeat(30))).toHaveLength(16);
    expect(sanitizeNoteText('Hola\nmundo\u0007!')).toBe('Hola mundo!');
    expect(sanitizeNoteText('x'.repeat(220))).toHaveLength(160);
  });
});

describe('gameMachine', () => {
  it('lets both join with opposite genders and gives Round 1 note author to female', () => {
    const s0 = createInitialState();
    const s1 = joinPlayer(s0, 'host', 'Lucas', 'male');
    expect(s1.ok).toBe(true);
    expect(s1.state.phase).toBe('waiting_peer');
    expect(getTakenArmStyle(s1.state, 'guest')).toBe('male');

    const conflict = joinPlayer(s1.state, 'guest', 'Mateo', 'male');
    expect(conflict.ok).toBe(false);

    const s2 = joinPlayer(s1.state, 'guest', 'Sofía', 'female');
    expect(s2.ok).toBe(true);
    expect(s2.state.phase).toBe('guess_who');
    expect(s2.state.starterSeat).toBe('guest');
    expect(s2.state.activeSeat).toBe('guest');
  });

  it('gives Round 1 note author to host if host entered as female', () => {
    const s1 = joinPlayer(createInitialState(), 'host', 'Sofía', 'female').state;
    const s2 = joinPlayer(s1, 'guest', 'Lucas', 'male').state;
    expect(s2.phase).toBe('guess_who');
    expect(s2.starterSeat).toBe('host');
  });

  it('vacates seat immediately on disconnect and resets round for next peer', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;
    state = joinPlayer(state, 'guest', 'Sofía', 'female').state;
    state = startNotePhase(state);
    state = passQuestion(state, 'guest', '¿Seguimos?').state;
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

  it('requires a note and response before the next round, then alternates note authors', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;
    state = joinPlayer(state, 'guest', 'Sofía', 'female').state;

    expect(state.phase).toBe('guess_who');
    expect(state.starterSeat).toBe('guest');
    expect(passQuestion(state, 'guest', '¿Salimos esta noche?').ok).toBe(false);
    expect(selectPaddle(state, 'guest', 'yes').ok).toBe(false);
    expect(nextRound(state, 'guest').ok).toBe(false);

    state = startNotePhase(state);
    expect(state.phase).toBe('writing_note');
    const sent = passQuestion(state, 'guest', '¿Salimos esta noche?');
    expect(sent.ok).toBe(true);
    state = sent.state;
    expect(state.paper.answerReady).toBe(false);
    expect(selectPaddle(state, 'host', 'yes').ok).toBe(false);
    expect(markPaperReadyToAnswer(state, 'guest').ok).toBe(false);
    expect(nextRound(state, 'guest').ok).toBe(false);

    state = markPaperReadyToAnswer(state, 'host').state;
    expect(state.paper.answerReady).toBe(true);
    state = selectPaddle(state, 'host', 'yes').state;
    expect(state.phase).toBe('round_complete');
    expect(state.paper.revealedText).toBe('¿Salimos esta noche?');

    state = nextRound(state, 'guest').state;
    expect(state.phase).toBe('writing_note');
    expect(state.round).toBe(2);
    expect(state.starterSeat).toBe('host');
    expect(state.activeSeat).toBe('host');
    expect(state.players.host.paddle).toBeNull();
    expect(state.players.guest.paddle).toBeNull();
  });

  it('requires the active author to write a note and completes when the receiver answers', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;
    state = joinPlayer(state, 'guest', 'Sofía', 'female').state;
    state = startNotePhase(state);

    const emptyPass = passQuestion(state, 'guest', '   ');
    expect(emptyPass.ok).toBe(false);

    state = setWritingStatus(state, 'guest', 'poised', 0).state;
    expect(state.players.guest.noteCompose).toBe('poised');
    expect(state.players.guest.noteDraftLength).toBe(0);
    state = setWritingStatus(state, 'guest', 'typing', 42).state;
    expect(state.players.guest.noteCompose).toBe('typing');
    expect(state.players.guest.noteDraftLength).toBe(42);
    state = setWritingStatus(state, 'guest', 'typing', 999).state;
    expect(state.players.guest.noteDraftLength).toBe(160);
    state = setWritingStatus(state, 'guest', 'poised', 15).state;
    expect(state.players.guest.noteDraftLength).toBe(15);
    state = setWritingStatus(state, 'guest', 'idle').state;
    expect(state.players.guest.noteDraftLength).toBe(0);
    state = setWritingStatus(state, 'guest', 'typing', 21).state;
    expect(setWritingStatus(state, 'host', 'typing', 10).ok).toBe(false);
    expect(passQuestion(state, 'host', 'No soy quien escribe.').ok).toBe(false);

    const passed = passQuestion(state, 'guest', '¿Salimos esta noche?');
    expect(passed.ok).toBe(true);
    state = passed.state;
    expect(state.phase).toBe('passed_answering');
    expect(state.players.guest.noteCompose).toBe('idle');
    expect(state.players.guest.noteDraftLength).toBe(0);
    expect(state.paper.authorSeat).toBe('guest');
    expect(state.paper.holderSeat).toBe('host');
    expect(state.paper.questionText).toBe('¿Salimos esta noche?');
    expect(state.paper.revealedText).toBeNull();
    expect(state.paper.answerReady).toBe(false);

    expect(selectPaddle(state, 'guest', 'yes').ok).toBe(false);
    expect(selectPaddle(state, 'host', 'no').ok).toBe(false);
    state = markPaperReadyToAnswer(state, 'host').state;
    state = selectPaddle(state, 'host', 'no').state;
    expect(state.phase).toBe('round_complete');
    expect(state.paper.revealedText).toBe('¿Salimos esta noche?');

    const r2 = nextRound(state, 'guest');
    expect(r2.ok).toBe(true);
    expect(r2.state.paper.authorSeat).toBeNull();
    expect(r2.state.paper.questionText).toBeNull();
    expect(r2.state.paper.revealedText).toBeNull();
    expect(r2.state.paper.holderSeat).toBeNull();
  });

  it('allows the active writer in writing_note to skip directly to the next round', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male', 'coffee', 'notes').state;
    state = joinPlayer(state, 'guest', 'Sofía', 'female').state;
    expect(state.phase).toBe('writing_note');
    expect(state.starterSeat).toBe('guest');
    expect(state.round).toBe(1);

    state = setWritingStatus(state, 'guest', 'typing', 19).state;
    expect(nextRound(state, 'host').ok).toBe(false);

    const skipped = nextRound(state, 'guest');
    expect(skipped.ok).toBe(true);
    expect(skipped.state.phase).toBe('writing_note');
    expect(skipped.state.round).toBe(2);
    expect(skipped.state.starterSeat).toBe('host');
    expect(skipped.state.activeSeat).toBe('host');
    expect(skipped.state.players.guest.noteCompose).toBe('idle');
    expect(skipped.state.players.guest.noteDraftLength).toBe(0);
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

  it('toggles lamp and ambient light states cleanly', () => {
    const s0 = createInitialState();
    expect(s0.lampOn).toBe(true);
    expect(s0.ambientLightOn).toBe(true);
    expect(toggleLamp(s0).lampOn).toBe(false);
    const dimmed = toggleAmbientLight(s0);
    expect(dimmed.ambientLightOn).toBe(false);
    expect(toggleAmbientLight(dimmed).ambientLightOn).toBe(true);
  });

  it('requires installing batteries before toggling the vintage radio on and off', () => {
    const s0 = createInitialState();
    expect(s0.lampOn).toBe(true);
    expect(s0.ambientLightOn).toBe(true);
    expect(s0.radioBatteries).toBe(false);
    expect(s0.radioOn).toBe(false);

    const blocked = toggleRadio(s0);
    expect(blocked.ok).toBe(false);
    expect(blocked.errorCode).toBe('RADIO_NO_BATTERIES');

    const powered = insertRadioBatteries(s0);
    expect(powered.ok).toBe(true);
    expect(powered.state.radioBatteries).toBe(true);
    expect(powered.state.radioOn).toBe(false);
    expect(insertRadioBatteries(powered.state).ok).toBe(false);

    const turnedOn = toggleRadio(powered.state, 10_000);
    expect(turnedOn.ok).toBe(true);
    expect(turnedOn.state.radioOn).toBe(true);
    expect(turnedOn.state.radioStation).toBe(0);
    expect(turnedOn.state.radioAnchorAt).toBe(10_000);
    expect(turnedOn.state.radioTuningMs).toBe(RADIO_TURN_ON_TUNING_MS);

    const tuned1 = nextRadioStation(turnedOn.state, 15_000);
    expect(tuned1.ok).toBe(true);
    expect(tuned1.state.radioOn).toBe(true);
    expect(tuned1.state.radioStation).toBe(1);
    expect(tuned1.state.radioAnchorAt).toBe(15_000);
    expect(tuned1.state.radioTuningMs).toBe(RADIO_CHANGE_TUNING_MS);

    expect(RADIO_STATION_COUNT).toBe(12);
    let wrapped = tuned1.state;
    for (let i = 0; i < RADIO_STATION_COUNT - 1; i += 1) {
      wrapped = nextRadioStation(wrapped, 20_000 + i).state;
    }
    expect(wrapped.radioStation).toBe(0);

    const turnedOff = toggleRadio(turnedOn.state, 30_000);
    expect(turnedOff.ok).toBe(true);
    expect(turnedOff.state.radioOn).toBe(false);
    expect(turnedOff.state.radioAnchorAt).toBeNull();
    expect(turnedOff.state.radioTuningMs).toBe(0);

    const tuneWhileOff = nextRadioStation(turnedOff.state);
    expect(tuneWhileOff.ok).toBe(false);
    expect(tuneWhileOff.errorCode).toBe('RADIO_OFF');
  });

  it('steps radio volume in 5% increments between 0% and 100% and moves antenna to non-repeating poses', () => {
    let s = createInitialState();
    expect(s.radioVolume).toBe(RADIO_DEFAULT_VOLUME);
    expect(s.radioAntennaPose).toBe(0);
    expect(RADIO_VOLUME_STEP).toBe(5);

    const up = stepRadioVolume(s, 1);
    expect(up.ok).toBe(true);
    expect(up.state.radioVolume).toBe(RADIO_DEFAULT_VOLUME + 5);

    const down = stepRadioVolume(up.state, -1);
    expect(down.ok).toBe(true);
    expect(down.state.radioVolume).toBe(RADIO_DEFAULT_VOLUME);

    let maxState = s;
    while (maxState.radioVolume < RADIO_MAX_VOLUME) {
      maxState = stepRadioVolume(maxState, 1).state;
    }
    expect(maxState.radioVolume).toBe(100);
    const overMax = stepRadioVolume(maxState, 1);
    expect(overMax.ok).toBe(false);
    expect(overMax.errorCode).toBe('RADIO_VOLUME_LIMIT');

    let minState = s;
    while (minState.radioVolume > RADIO_MIN_VOLUME) {
      minState = stepRadioVolume(minState, -1).state;
    }
    expect(minState.radioVolume).toBe(0);
    const underMin = stepRadioVolume(minState, -1);
    expect(underMin.ok).toBe(false);
    expect(underMin.errorCode).toBe('RADIO_VOLUME_LIMIT');

    let ant = s;
    for (let i = 0; i < 16; i += 1) {
      const moved = moveRadioAntenna(ant, () => (i * 0.27) % 1);
      expect(moved.radioAntennaPose).not.toBe(ant.radioAntennaPose);
      expect(moved.radioAntennaPose).toBeGreaterThanOrEqual(0);
      expect(moved.radioAntennaPose).toBeLessThan(RADIO_ANTENNA_POSE_COUNT);
      ant = moved;
    }
  });

  it('enforces exclusive radio closeup possession, yield/decline requests, free antenna, and disconnect release', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;
    state = joinPlayer(state, 'guest', 'Sofía', 'female').state;
    state = insertRadioBatteries(state).state;

    expect(state.radioHolder).toBeNull();
    expect(state.radioRequestBy).toBeNull();

    const blockedControl = toggleRadio(state, 1000, 'host');
    expect(blockedControl.ok).toBe(false);
    expect(blockedControl.errorCode).toBe('RADIO_NOT_HELD');

    const hostGrab = grabRadio(state, 'host');
    expect(hostGrab.ok).toBe(true);
    expect(hostGrab.state.radioHolder).toBe('host');
    expect(hostGrab.state.radioRequestBy).toBeNull();
    state = hostGrab.state;

    expect(toggleRadio(state, 2000, 'guest').ok).toBe(false);
    expect(stepRadioVolume(state, -1, 'guest').ok).toBe(false);

    const freeAntenna = moveRadioAntenna(state, () => 0.4);
    expect(freeAntenna.radioAntennaPose).not.toBe(state.radioAntennaPose);

    const guestRequest = grabRadio(state, 'guest');
    expect(guestRequest.ok).toBe(true);
    expect(guestRequest.state.radioHolder).toBe('host');
    expect(guestRequest.state.radioRequestBy).toBe('guest');
    state = guestRequest.state;

    const declined = declineRadioRequest(state, 'host');
    expect(declined.ok).toBe(true);
    expect(declined.state.radioHolder).toBe('host');
    expect(declined.state.radioRequestBy).toBeNull();

    state = grabRadio(declined.state, 'guest').state;
    const yielded = yieldRadio(state, 'host');
    expect(yielded.ok).toBe(true);
    expect(yielded.state.radioHolder).toBe('guest');
    expect(yielded.state.radioRequestBy).toBeNull();
    state = yielded.state;

    expect(toggleRadio(state, 3000, 'guest').ok).toBe(true);
    expect(toggleRadio(state, 3000, 'host').ok).toBe(false);

    state = grabRadio(state, 'host').state;
    const releasedWithPending = releaseRadio(state, 'guest');
    expect(releasedWithPending.ok).toBe(true);
    expect(releasedWithPending.state.radioHolder).toBe('host');
    expect(releasedWithPending.state.radioRequestBy).toBeNull();

    const disconnected = vacateSeat(releasedWithPending.state, 'host');
    expect(disconnected.radioHolder).toBeNull();
    expect(disconnected.radioRequestBy).toBeNull();
  });

  it('enforces exclusive AC remote possession, 16-30C limits, cool/heat mode, and release on disconnect', () => {
    let s = joinPlayer(createInitialState(), 'host', 'Host', 'male', 'coffee').state;
    s = joinPlayer(s, 'guest', 'Guest', 'female', 'mate').state;

    expect(s.acOn).toBe(false);
    expect(s.acTemp).toBe(24);
    expect(s.acMode).toBe('cool');
    expect(s.acRemoteHolder).toBeNull();

    expect(toggleAcPower(s, 'host').ok).toBe(false);

    const grabbed = grabAcRemote(s, 'host');
    expect(grabbed.ok).toBe(true);
    expect(grabbed.state.acRemoteHolder).toBe('host');

    const stealAttempt = grabAcRemote(grabbed.state, 'guest');
    expect(stealAttempt.ok).toBe(false);
    expect(stealAttempt.errorCode).toBe('AC_REMOTE_BUSY');

    expect(toggleAcPower(grabbed.state, 'guest').ok).toBe(false);

    const tempWhileOff = stepAcTemperature(grabbed.state, 'host', 1);
    expect(tempWhileOff.ok).toBe(false);
    expect(tempWhileOff.errorCode).toBe('AC_POWER_OFF');

    const modeWhileOff = toggleAcMode(grabbed.state, 'host');
    expect(modeWhileOff.ok).toBe(false);
    expect(modeWhileOff.errorCode).toBe('AC_POWER_OFF');

    const turnedOn = toggleAcPower(grabbed.state, 'host');
    expect(turnedOn.ok).toBe(true);
    expect(turnedOn.state.acOn).toBe(true);

    let curr = turnedOn.state;
    for (let i = 0; i < 6; i++) {
      const up = stepAcTemperature(curr, 'host', 1);
      expect(up.ok).toBe(true);
      curr = up.state;
    }
    expect(curr.acTemp).toBe(30);
    const aboveMax = stepAcTemperature(curr, 'host', 1);
    expect(aboveMax.ok).toBe(false);
    expect(aboveMax.errorCode).toBe('AC_TEMP_LIMIT');

    for (let i = 0; i < 14; i++) {
      const down = stepAcTemperature(curr, 'host', -1);
      expect(down.ok).toBe(true);
      curr = down.state;
    }
    expect(curr.acTemp).toBe(16);
    const belowMin = stepAcTemperature(curr, 'host', -1);
    expect(belowMin.ok).toBe(false);
    expect(belowMin.errorCode).toBe('AC_TEMP_LIMIT');

    const heated = toggleAcMode(curr, 'host');
    expect(heated.ok).toBe(true);
    expect(heated.state.acMode).toBe('heat');

    expect(releaseAcRemote(heated.state, 'guest').ok).toBe(false);
    const released = releaseAcRemote(heated.state, 'host');
    expect(released.ok).toBe(true);
    expect(released.state.acRemoteHolder).toBeNull();

    const guestGrabbed = grabAcRemote(released.state, 'guest');
    expect(guestGrabbed.ok).toBe(true);
    expect(guestGrabbed.state.acRemoteHolder).toBe('guest');

    const vacated = vacateSeat(guestGrabbed.state, 'guest');
    expect(vacated.acRemoteHolder).toBeNull();
    expect(vacated.acOn).toBe(true);

    const bothVacated = vacateSeat(vacated, 'host');
    expect(bothVacated.acOn).toBe(false);
    expect(bothVacated.acTemp).toBe(24);
    expect(bothVacated.acMode).toBe('cool');
  });

  it('switches between mate and coffee mid-game and resets active drink progress cleanly', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Luna', 'female', 'mate').state;
    const poured = pourYerba(state, 'host');
    expect(poured.ok).toBe(true);
    state = startCebarMate(poured.state, 'host').state;
    expect(state.players.host.mateStage).toBe('dry_yerba');
    expect(state.players.host.mateCebando).toBe(true);

    const toCoffee = switchDrink(state, 'host');
    expect(toCoffee.ok).toBe(true);
    expect(toCoffee.state.players.host.drinkStyle).toBe('coffee');
    expect(toCoffee.state.players.host.coffeeLevel).toBe(3);
    expect(toCoffee.state.players.host.coffeeRefilling).toBe(false);
    expect(toCoffee.state.players.host.mateStage).toBe('empty');
    expect(toCoffee.state.players.host.mateWaterLevel).toBe(0);
    expect(toCoffee.state.players.host.mateCebadas).toBe(0);
    expect(toCoffee.state.players.host.mateCebando).toBe(false);

    let coffeeState = sipOrStartRefill(toCoffee.state, 'host').state;
    expect(coffeeState.players.host.coffeeLevel).toBe(2);

    const toMate = switchDrink(coffeeState, 'host');
    expect(toMate.ok).toBe(true);
    expect(toMate.state.players.host.drinkStyle).toBe('mate');
    expect(toMate.state.players.host.coffeeLevel).toBe(3);
    expect(toMate.state.players.host.mateStage).toBe('empty');

    const emptySeatSwitch = switchDrink(toMate.state, 'guest');
    expect(emptySeatSwitch.ok).toBe(false);
  });

  it('shows paddles only to the note receiver and keeps only their response after the round', () => {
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
      showYes: false,
      showNo: false,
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

    state = startNotePhase(state);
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
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });
    expect(getSeatPaddleVisibility(state, 'guest', 'host')).toEqual({
      showYes: false,
      showNo: false,
      effectiveChoice: null
    });

    state = markPaperReadyToAnswer(state, 'host').state;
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
    expect(state.phase).toBe('round_complete');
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
    expect(state.phase).toBe('writing_note');
    expect(getSeatPaddleVisibility(state, 'host', 'host')).toEqual({
      showYes: false,
      showNo: false,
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

  it('starts directly in writing_note when host selects notes mode, regardless of join order', () => {
    const s1 = joinPlayer(createInitialState(), 'host', 'Lucas', 'male', 'coffee', 'notes').state;
    expect(s1.gameStartMode).toBe('notes');
    const s2 = joinPlayer(s1, 'guest', 'Sofía', 'female', 'mate').state;
    expect(s2.phase).toBe('writing_note');
    expect(s2.starterSeat).toBe('guest');
    expect(s2.activeSeat).toBe('guest');

    const g1 = joinPlayer(createInitialState(), 'guest', 'Sofía', 'female', 'mate').state;
    const h2 = joinPlayer(g1, 'host', 'Lucas', 'male', 'coffee', 'notes').state;
    expect(h2.phase).toBe('writing_note');
    expect(h2.starterSeat).toBe('guest');

    const vacatedHost = vacateSeat(h2, 'host');
    expect(vacatedHost.gameStartMode).toBe('guess_who');
  });

  it('preserves drink, mate and paddle progress when reconnecting an active seat', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Lucas', 'male', 'coffee', 'notes').state;
    state = joinPlayer(state, 'guest', 'Sofía', 'female', 'mate').state;
    state = sipOrStartRefill(state, 'host').state;
    state = pourYerba(state, 'guest').state;
    state = passQuestion(state, 'guest', '¿Vamos?').state;
    state = markPaperReadyToAnswer(state, 'host').state;
    state = selectPaddle(state, 'host', 'yes').state;

    const reconnectedHost = reconnectPlayer(state, 'host', 'Lucas', 'male', 'coffee');
    expect(reconnectedHost.ok).toBe(true);
    expect(reconnectedHost.state.players.host.coffeeLevel).toBe(2);
    expect(reconnectedHost.state.players.host.paddle).toBe('yes');
    expect(reconnectedHost.state.phase).toBe('round_complete');

    const reconnectedGuest = reconnectPlayer(reconnectedHost.state, 'guest', 'Sofía', 'female', 'mate');
    expect(reconnectedGuest.ok).toBe(true);
    expect(reconnectedGuest.state.players.guest.mateStage).toBe('dry_yerba');
  });

  it('returns explicit error codes on invalid joins and guards edge drink transitions', () => {
    const s1 = joinPlayer(createInitialState(), 'host', 'Lucas', 'male').state;
    const conflict = joinPlayer(s1, 'guest', 'Mateo', 'male');
    expect(conflict.ok).toBe(false);
    expect(conflict.errorCode).toBe('GENDER_TAKEN');

    expect(advanceCoffeeRefill(s1, 'host')).toBe(s1);
    expect(advanceCoffeeRefill(s1, 'guest')).toBe(s1);
    expect(advanceMateCebar(s1, 'host')).toBe(s1);
    expect(pourYerba(s1, 'host').ok).toBe(false);
    expect(startCebarMate(s1, 'host').ok).toBe(false);
    expect(sipMate(s1, 'host').ok).toBe(false);
  });
});
