import { describe, expect, it } from 'bun:test';
import {
  continueAfterGuessWho,
  toggleGuessWhoCard,
  finishGuessWhoDiscard,
  createInitialState,
  GUESS_WHO_ANSWER_MISMATCH_MESSAGE,
  joinPlayer,
  vacateSeat,
  submitGuessWhoAnswer,
  submitGuessWhoGuess,
  submitGuessWhoQuestion
} from '../shared/gameMachine.js';
import {
  filterGuessWhoCandidates,
  getAvailableGuessWhoTraits,
  getPendingGuessWhoDiscardIds,
  GUESS_WHO_CHARACTERS,
  GUESS_WHO_TRAITS
} from '../shared/guessWho.js';
import type { SeatRole, TableState } from '../shared/protocol.js';

function createReadyState() {
  const host = joinPlayer(createInitialState(), 'host', 'Fran', 'male').state;
  return joinPlayer(host, 'guest', 'Luz', 'female').state;
}

const secretCharacters: { host: 'ana'; guest: 'beto' } = { host: 'ana', guest: 'beto' };

function lowerAllPending(state: TableState, seat: SeatRole): TableState {
  let current = state;
  for (const id of getPendingGuessWhoDiscardIds(current.guessWho, seat)) {
    const toggled = toggleGuessWhoCard(current, seat, id);
    if (!toggled.ok) {
      throw new Error(toggled.error ?? `Failed to lower ${id}`);
    }
    current = toggled.state;
  }
  return current;
}

describe('Guess Who pregame', () => {
  it('keeps generated portrait traits consistent with the character data', () => {
    expect(GUESS_WHO_CHARACTERS).toHaveLength(30);
    expect(GUESS_WHO_TRAITS.some((trait) => trait.id === 'red_outfit' && trait.label === '¿Viste de rojo?')).toBe(true);
    expect(GUESS_WHO_TRAITS.some((trait) => trait.id === ('white_shirt' as never))).toBe(false);
    expect(GUESS_WHO_CHARACTERS.find((character) => character.id === 'cami')?.traits.long_hair).toBe(true);
    expect(GUESS_WHO_CHARACTERS.find((character) => character.id === 'gabi')?.traits.long_hair).toBe(true);
    expect(GUESS_WHO_CHARACTERS.find((character) => character.id === 'ines')?.traits.beard).toBe(false);
    expect(GUESS_WHO_CHARACTERS.find((character) => character.id === 'ines')?.traits.hat).toBe(true);
    expect(GUESS_WHO_CHARACTERS.find((character) => character.id === 'kari')?.traits.beard).toBe(false);
    expect(GUESS_WHO_CHARACTERS.find((character) => character.id === 'fede')?.traits.blue_hoodie).toBe(true);

    for (const characterId of ['pablo', 'vico', 'alma', 'delfi', 'enzo', 'iris', 'juan'] as const) {
      expect(GUESS_WHO_CHARACTERS.find((character) => character.id === characterId)?.traits.red_outfit).toBe(true);
    }

    for (const characterId of ['beto', 'dario', 'fede', 'hugo', 'joaquin', 'leo', 'nico', 'pablo', 'santi', 'ulises'] as const) {
      expect(GUESS_WHO_CHARACTERS.find((character) => character.id === characterId)?.traits.long_hair).toBe(false);
    }
  });

  it('starts before the first note with the female seat asking first', () => {
    const state = createReadyState();

    expect(state.phase).toBe('guess_who');
    expect(state.starterSeat).toBe('guest');
    expect(state.activeSeat).toBe('guest');
    expect(state.guessWho.history).toEqual([]);
    expect(state.guessWho.pendingQuestion).toBeNull();
    expect(state.guessWho.revealedCharacters).toBeNull();
  });

  it('waits for the character owner to answer and publishes the answer after validation', () => {
    const state = createReadyState();
    const asked = submitGuessWhoQuestion(state, 'guest', 'glasses');

    expect(asked.ok).toBe(true);
    expect(asked.state.phase).toBe('guess_who_answer');
    expect(asked.state.activeSeat).toBe('host');
    expect(asked.state.guessWho.pendingQuestion).toEqual({ actorSeat: 'guest', trait: 'glasses' });
    expect(asked.state.guessWho.history).toEqual([]);
    expect(JSON.stringify(asked.state)).not.toContain('secretCharacterId');

    const dishonestAnswer = submitGuessWhoAnswer(asked.state, 'host', true, secretCharacters.host);
    expect(dishonestAnswer.ok).toBe(false);
    expect(dishonestAnswer.error).toBe(GUESS_WHO_ANSWER_MISMATCH_MESSAGE);
    expect(dishonestAnswer.state.guessWho.pendingQuestion).toEqual(asked.state.guessWho.pendingQuestion);

    const answered = submitGuessWhoAnswer(asked.state, 'host', false, secretCharacters.host);
    expect(answered.ok).toBe(true);
    expect(answered.state.phase).toBe('guess_who_discard');
    expect(answered.state.activeSeat).toBe('guest');
    expect(answered.state.guessWho.pendingQuestion).toBeNull();
    expect(answered.state.guessWho.history).toEqual([
      { type: 'question', actorSeat: 'guest', responderSeat: 'host', trait: 'glasses', answer: false }
    ]);
  });

  it('lowers candidates that do not match the answer on the questioner board', () => {
    let state = createReadyState();
    state = submitGuessWhoQuestion(state, 'guest', 'glasses').state;
    state = submitGuessWhoAnswer(state, 'host', false, secretCharacters.host).state;

    const candidates = filterGuessWhoCandidates(state.guessWho.history, 'guest', secretCharacters.guest);
    expect(candidates.some((character) => character.id === 'ana')).toBe(true);
    expect(candidates.some((character) => character.id === 'beto')).toBe(false);
    expect(filterGuessWhoCandidates(state.guessWho.history, 'host', secretCharacters.host)).toHaveLength(
      GUESS_WHO_CHARACTERS.length - 1
    );
  });

  it('passes wrong guesses, reveals both secrets on a win, and then starts the note', () => {
    let state = createReadyState();
    const asked = submitGuessWhoQuestion(state, 'guest', 'glasses');
    state = finishGuessWhoDiscard(
      lowerAllPending(submitGuessWhoAnswer(asked.state, 'host', false, secretCharacters.host).state, 'guest'),
      'guest'
    ).state;

    const wrongGuess = submitGuessWhoGuess(state, 'host', 'cami', secretCharacters);
    expect(wrongGuess.ok).toBe(true);
    state = wrongGuess.state;
    expect(state.phase).toBe('guess_who');
    expect(state.activeSeat).toBe('guest');
    expect(state.guessWho.history.at(-1)).toEqual({
      type: 'guess',
      actorSeat: 'host',
      characterId: 'cami',
      correct: false
    });
    expect(submitGuessWhoGuess(state, 'host', 'cami', secretCharacters).ok).toBe(false);
    expect(filterGuessWhoCandidates(state.guessWho.history, 'guest', secretCharacters.guest).some((character) => character.id === 'cami')).toBe(true);
    expect(filterGuessWhoCandidates(state.guessWho.history, 'host', secretCharacters.host).some((character) => character.id === 'cami')).toBe(false);

    const win = submitGuessWhoGuess(state, 'guest', 'ana', secretCharacters);
    expect(win.ok).toBe(true);
    state = win.state;
    expect(state.phase).toBe('guess_who_complete');
    expect(state.guessWho.winnerSeat).toBe('guest');
    expect(state.guessWho.revealedCharacters).toEqual(secretCharacters);

    const resetToNotes = continueAfterGuessWho(state, 'host', 'notes');
    expect(resetToNotes.ok).toBe(true);
    expect(resetToNotes.state.phase).toBe('writing_note');
    expect(resetToNotes.state.starterSeat).toBe('guest');
    expect(resetToNotes.state.activeSeat).toBe('guest');
    expect(resetToNotes.state.round).toBe(1);
    expect(resetToNotes.state.guessWho.history).toEqual([]);
  });

  it('advances round on every full Guess Who turn cycle and starts a clean new match on guess_who continue', () => {
    let state = createReadyState();
    expect(state.round).toBe(1);
    expect(state.starterSeat).toBe('guest');

    state = finishGuessWhoDiscard(
      lowerAllPending(submitGuessWhoAnswer(submitGuessWhoQuestion(state, 'guest', 'glasses').state, 'host', false, secretCharacters.host).state, 'guest'),
      'guest'
    ).state;
    expect(state.activeSeat).toBe('host');
    expect(state.round).toBe(1);

    state = finishGuessWhoDiscard(
      lowerAllPending(submitGuessWhoAnswer(submitGuessWhoQuestion(state, 'host', 'glasses').state, 'guest', true, secretCharacters.guest).state, 'host'),
      'host'
    ).state;
    expect(state.phase).toBe('guess_who');
    expect(state.activeSeat).toBe('guest');
    expect(state.round).toBe(2);

    state = submitGuessWhoGuess(state, 'guest', 'cami', secretCharacters).state;
    expect(state.activeSeat).toBe('host');
    expect(state.round).toBe(2);

    const wrongHostGuess = GUESS_WHO_CHARACTERS.find(
      (character) => !state.guessWho.lowered.host.includes(character.id) && character.id !== secretCharacters.guest
    )!.id;
    state = submitGuessWhoGuess(state, 'host', wrongHostGuess, secretCharacters).state;
    expect(state.activeSeat).toBe('guest');
    expect(state.round).toBe(3);

    const win = submitGuessWhoGuess(state, 'guest', 'ana', secretCharacters).state;
    expect(win.phase).toBe('guess_who_complete');
    expect(win.round).toBe(3);

    const rematch = continueAfterGuessWho(win, 'host', 'guess_who');
    expect(rematch.ok).toBe(true);
    expect(rematch.state.phase).toBe('guess_who');
    expect(rematch.state.round).toBe(1);
    expect(rematch.state.starterSeat).toBe('host');
    expect(rematch.state.activeSeat).toBe('host');
    expect(rematch.state.guessWho).toEqual({
      history: [],
      pendingQuestion: null,
      winnerSeat: null,
      revealedCharacters: null,
      lowered: { host: [], guest: [] },
      discardBaseline: []
    });
  });

  it('gives every character a unique combination of visible traits', () => {
    const signatures = new Set(
      GUESS_WHO_CHARACTERS.map((character) =>
        GUESS_WHO_TRAITS.map(({ id }) => Number(character.traits[id])).join('')
      )
    );

    expect(signatures.size).toBe(GUESS_WHO_CHARACTERS.length);
  });

  it('rejects questions from the wrong seat, repeats and answers from the wrong seat', () => {
    const state = createReadyState();
    expect(submitGuessWhoQuestion(state, 'host', 'glasses').ok).toBe(false);

    const asked = submitGuessWhoQuestion(state, 'guest', 'glasses');
    expect(asked.ok).toBe(true);
    expect(submitGuessWhoQuestion(asked.state, 'host', 'hat').ok).toBe(false);
    expect(submitGuessWhoAnswer(asked.state, 'guest', false, secretCharacters.guest).ok).toBe(false);

    const answered = submitGuessWhoAnswer(asked.state, 'host', false, secretCharacters.host);
    expect(answered.ok).toBe(true);
    const clearedDiscard = lowerAllPending(answered.state, 'guest');
    expect(submitGuessWhoQuestion(finishGuessWhoDiscard(clearedDiscard, 'guest').state, 'host', 'glasses').ok).toBe(true);
  });

  it('hides traits already asked by the viewer while keeping them available for the opponent', () => {
    const initial = createReadyState();
    expect(getAvailableGuessWhoTraits(initial.guessWho.history, 'guest')).toHaveLength(GUESS_WHO_TRAITS.length);

    const asked = submitGuessWhoQuestion(initial, 'guest', 'glasses').state;
    const answered = submitGuessWhoAnswer(asked, 'host', false, secretCharacters.host).state;
    const afterGuestTurn = finishGuessWhoDiscard(lowerAllPending(answered, 'guest'), 'guest').state;

    const guestRemaining = getAvailableGuessWhoTraits(afterGuestTurn.guessWho.history, 'guest');
    expect(guestRemaining).toHaveLength(GUESS_WHO_TRAITS.length - 1);
    expect(guestRemaining.some((trait) => trait.id === 'glasses')).toBe(false);

    const hostRemaining = getAvailableGuessWhoTraits(afterGuestTurn.guessWho.history, 'host');
    expect(hostRemaining).toHaveLength(GUESS_WHO_TRAITS.length);
    expect(hostRemaining.some((trait) => trait.id === 'glasses')).toBe(true);
  });
});

describe('Strict Guess Who discards', () => {
  it('marks only upright non-matching cards and rejects non-eliminated, lift-back, or premature end-turn actions', () => {
    const asked = submitGuessWhoQuestion(createReadyState(), 'guest', 'glasses').state;
    const answered = submitGuessWhoAnswer(asked, 'host', false, 'ana').state;
    expect(answered.phase).toBe('guess_who_discard');
    expect(answered.guessWho.lowered.guest).toEqual([]);

    const pending = getPendingGuessWhoDiscardIds(answered.guessWho, 'guest');
    expect(pending).toContain('beto');
    expect(pending).not.toContain('ana');

    expect(toggleGuessWhoCard(answered, 'host', 'beto').ok).toBe(false);
    expect(toggleGuessWhoCard(answered, 'guest', 'invalid' as never).ok).toBe(false);
    expect(toggleGuessWhoCard(answered, 'guest', 'ana').ok).toBe(false);

    const loweredOne = toggleGuessWhoCard(answered, 'guest', 'beto');
    expect(loweredOne.ok).toBe(true);
    expect(loweredOne.state.guessWho.lowered.guest).toEqual(['beto']);
    expect(toggleGuessWhoCard(loweredOne.state, 'guest', 'beto').ok).toBe(false);
    expect(submitGuessWhoGuess(loweredOne.state, 'host', 'beto', secretCharacters).ok).toBe(false);
    expect(finishGuessWhoDiscard(loweredOne.state, 'guest').ok).toBe(false);

    const allLowered = lowerAllPending(loweredOne.state, 'guest');
    expect(getPendingGuessWhoDiscardIds(allLowered.guessWho, 'guest')).toEqual([]);
    expect(finishGuessWhoDiscard(allLowered, 'host').ok).toBe(false);

    const finished = finishGuessWhoDiscard(allLowered, 'guest').state;
    expect(finished.activeSeat).toBe('host');
    expect(finished.guessWho.lowered.guest).toEqual(expect.arrayContaining(pending));
    expect(toggleGuessWhoCard(finished, 'guest', 'beto').ok).toBe(false);
  });

  it('allows finishing discard immediately when all eliminated candidates were already lowered', () => {
    let state = submitGuessWhoAnswer(submitGuessWhoQuestion(createReadyState(), 'guest', 'glasses').state, 'host', false, 'ana').state;
    state = finishGuessWhoDiscard(lowerAllPending(state, 'guest'), 'guest').state;
    state = finishGuessWhoDiscard(
      lowerAllPending(submitGuessWhoAnswer(submitGuessWhoQuestion(state, 'host', 'beard').state, 'guest', false, 'beto').state, 'host'),
      'host'
    ).state;
    expect(toggleGuessWhoCard(state, 'guest', 'beto').ok).toBe(false);

    const redHairAlreadyOut = submitGuessWhoAnswer(submitGuessWhoQuestion(state, 'guest', 'red_hair').state, 'host', false, 'ana').state;
    expect(toggleGuessWhoCard(redHairAlreadyOut, 'guest', 'beto').ok).toBe(false);
    expect(vacateSeat(redHairAlreadyOut, 'host').guessWho.lowered).toEqual({ host: [], guest: [] });
  });

  it('excludes own secret card only when eliminated by opponent answers or wrong guesses and locks wrong guesses', () => {
    let state = createReadyState();
    expect(submitGuessWhoGuess(state, 'guest', 'invalid' as never, secretCharacters).ok).toBe(false);
    state = submitGuessWhoGuess(state, 'guest', 'cami', secretCharacters).state;
    expect(state.guessWho.lowered.guest).toEqual(['cami']);
    expect(state.activeSeat).toBe('host');

    state = finishGuessWhoDiscard(
      lowerAllPending(submitGuessWhoAnswer(submitGuessWhoQuestion(state, 'host', 'beard').state, 'guest', false, 'beto').state, 'host'),
      'host'
    ).state;
    state = submitGuessWhoAnswer(submitGuessWhoQuestion(state, 'guest', 'glasses').state, 'host', false, 'ana').state;
    expect(state.guessWho.discardBaseline).toContain('cami');
    expect(toggleGuessWhoCard(state, 'guest', 'cami').ok).toBe(false);
  });

  it('allows guessing directly after receiving an answer instead of ending turn first', () => {
    const asked = submitGuessWhoQuestion(createReadyState(), 'guest', 'glasses').state;
    const answered = submitGuessWhoAnswer(asked, 'host', false, secretCharacters.host).state;
    expect(answered.phase).toBe('guess_who_discard');

    const wrongDuringDiscard = submitGuessWhoGuess(answered, 'guest', 'cami', secretCharacters);
    expect(wrongDuringDiscard.ok).toBe(true);
    expect(wrongDuringDiscard.state.phase).toBe('guess_who');
    expect(wrongDuringDiscard.state.activeSeat).toBe('host');
    expect(wrongDuringDiscard.state.guessWho.discardBaseline).toEqual([]);
    expect(wrongDuringDiscard.state.guessWho.lowered.guest).toContain('cami');

    const allLowered = lowerAllPending(answered, 'guest');
    const winDuringDiscard = submitGuessWhoGuess(allLowered, 'guest', 'ana', secretCharacters);
    expect(winDuringDiscard.ok).toBe(true);
    expect(winDuringDiscard.state.phase).toBe('guess_who_complete');
    expect(winDuringDiscard.state.guessWho.winnerSeat).toBe('guest');
    expect(winDuringDiscard.state.guessWho.discardBaseline).toEqual([]);
  });
});
