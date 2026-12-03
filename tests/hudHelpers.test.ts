import { describe, expect, it } from 'bun:test';
import {
  formatDisplayVersion,
  getGuessWhoHistoryDescription,
  getGuessWhoHistorySummary,
  getGuessWhoRailMessage,
  getGuessWhoResultText,
  getLobbyAccessBlockedState,
  getTurnBanner,
  isGuessWhoAnswerMismatchNotice,
  shouldPreventTextSelection
} from '../client/src/components/hudHelpers.js';
import { createInitialState, joinPlayer } from '../shared/gameMachine.js';

describe('hudHelpers', () => {
  it('formats turn banners across phases for local and opponent seats', () => {
    expect(getTurnBanner(null, 'host')).toBe('Conectando...');

    const s1 = joinPlayer(createInitialState(), 'host', 'Treer', 'female', 'mate', 'guess_who').state;
    expect(getTurnBanner(s1, 'host')).toBe('Esperando al otro jugador');

    const s2 = joinPlayer(s1, 'guest', 'Sofi', 'male', 'coffee').state;
    expect(getTurnBanner(s2, 'host')).toBe('Tu turno en Adiviná quién');
    expect(getTurnBanner(s2, 'guest')).toBe('Treer adivina quién');
  });

  it('formats Guess Who history descriptions, summaries and winner text', () => {
    const s1 = joinPlayer(createInitialState(), 'host', 'Treer', 'female', 'mate').state;
    const s2 = joinPlayer(s1, 'guest', 'Sofi', 'male', 'coffee').state;

    const qEntry = {
      type: 'question' as const,
      actorSeat: 'host' as const,
      responderSeat: 'guest' as const,
      trait: 'glasses' as const,
      answer: true
    };
    expect(getGuessWhoHistoryDescription(qEntry, s2.players)).toBe(
      'Treer preguntó ¿Usa anteojos?; Sofi respondió Sí.'
    );
    expect(getGuessWhoHistorySummary(qEntry)).toBe('¿Usa anteojos? Sí');

    const gEntry = {
      type: 'guess' as const,
      actorSeat: 'host' as const,
      characterId: 'ana' as const,
      correct: true
    };
    expect(getGuessWhoHistoryDescription(gEntry, s2.players)).toBe('Treer probó con Ana y acertó.');
    expect(getGuessWhoHistorySummary(gEntry)).toBe('Ana: acertó');

    s2.guessWho.winnerSeat = 'host';
    s2.guessWho.history.push(gEntry);
    expect(getGuessWhoResultText(s2.guessWho, s2.players)).toBe('Treer adivinó el personaje.');
  });

  it('replaces a stale wrong guess message once a new question is pending in guess_who_answer', () => {
    const s1 = joinPlayer(createInitialState(), 'host', 'Treer', 'female', 'mate').state;
    const s2 = joinPlayer(s1, 'guest', 'Sofi', 'male', 'coffee').state;

    expect(getGuessWhoRailMessage('guess_who', s2.guessWho, s2.players)).toBeNull();

    s2.guessWho.history.push({
      type: 'question',
      actorSeat: 'guest',
      responderSeat: 'host',
      trait: 'beard',
      answer: false
    });
    expect(getGuessWhoRailMessage('guess_who_discard', s2.guessWho, s2.players)?.text).toBe('¿Tiene barba? No');
    expect(getGuessWhoRailMessage('guess_who', s2.guessWho, s2.players)).toBeNull();

    s2.guessWho.history.push({
      type: 'guess',
      actorSeat: 'host',
      characterId: 'ana',
      correct: false
    });
    expect(getGuessWhoRailMessage('guess_who', s2.guessWho, s2.players)?.text).toBe(
      'Treer probó con Ana y no acertó.'
    );

    s2.guessWho.pendingQuestion = { actorSeat: 'guest', trait: 'glasses' };
    expect(getGuessWhoRailMessage('guess_who_answer', s2.guessWho, s2.players)?.text).toBe(
      'Sofi preguntó: ¿Usa anteojos?'
    );
  });

  it('blocks lobby access when both players are already seated or SEAT_TAKEN is returned', () => {
    const s1 = joinPlayer(createInitialState(), 'host', 'Treer', 'female', 'mate').state;
    const s2 = joinPlayer(s1, 'guest', 'Sofi', 'male', 'coffee').state;

    expect(getLobbyAccessBlockedState('host', s1, null)).toBeNull();
    expect(getLobbyAccessBlockedState(null, s2, null)).toEqual({
      reason: 'full',
      badge: 'Acceso prohibido',
      heading: 'No hay más lugar en la mesa',
      detail: 'Treer y Sofi ya ocuparon los dos asientos disponibles. Esta mesa admite únicamente dos jugadores.'
    });
    expect(getLobbyAccessBlockedState('host', s2, null)?.reason).toBe('full');
    expect(
      getLobbyAccessBlockedState('host', s1, { code: 'SEAT_TAKEN', message: 'Ese asiento ya está ocupado.' })
        ?.reason
    ).toBe('seat_taken');
    expect(getLobbyAccessBlockedState(null, s1, null)?.reason).toBe('radmin');
  });

  it('prevents text selection everywhere except input and textarea elements', () => {
    expect(shouldPreventTextSelection(null)).toBe(true);
    expect(shouldPreventTextSelection({ tagName: 'DIV' })).toBe(true);
    expect(shouldPreventTextSelection({ tagName: 'DIALOG' })).toBe(true);
    expect(shouldPreventTextSelection({ tagName: 'CODE' })).toBe(true);
    expect(shouldPreventTextSelection({ tagName: 'CANVAS' })).toBe(true);
    expect(shouldPreventTextSelection({ tagName: 'INPUT' })).toBe(false);
    expect(shouldPreventTextSelection({ tagName: 'TEXTAREA' })).toBe(false);
    expect(shouldPreventTextSelection({ tagName: 'textarea' })).toBe(false);
  });

  it('recognizes Guess Who dishonest answer feedback for frontal spotlight alert', () => {
    expect(isGuessWhoAnswerMismatchNotice('Respondé según tu personaje secreto.')).toBe(true);
    expect(isGuessWhoAnswerMismatchNotice('Esperá tu turno.')).toBe(false);
  });

  it('formats YYYY.M.D package versions into subtle VYYYYMMDD labels', () => {
    expect(formatDisplayVersion('2026.12.3')).toBe('V20261203');
    expect(formatDisplayVersion('2026.1.9')).toBe('V20260109');
    expect(formatDisplayVersion('2027.10.25')).toBe('V20271025');
  });
});
