import { GUESS_WHO_ANSWER_MISMATCH_MESSAGE } from '../../../shared/gameMachine.js';
import { getGuessWhoCharacter, guessWhoTraitLabel } from '../../../shared/guessWho.js';
import type {
  GuessWhoHistoryEntry,
  GuessWhoState,
  SeatRole,
  TableState
} from '../../../shared/protocol.js';

export function formatDisplayVersion(version: string): string {
  const [year = '0000', month = '01', day = '01'] = version.trim().split('.');
  return `V${year}${month.padStart(2, '0')}${day.padStart(2, '0')}`;
}

export function isGuessWhoAnswerMismatchNotice(message: string): boolean {
  return message === GUESS_WHO_ANSWER_MISMATCH_MESSAGE;
}

export function getTurnBanner(state: TableState | null, mySeat: SeatRole): string {
  if (!state) {
    return 'Conectando...';
  }
  const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
  const oppName = state.players[oppSeat].nickname || 'el otro jugador';

  switch (state.phase) {
    case 'waiting_peer':
      return 'Esperando al otro jugador';
    case 'guess_who':
      return state.activeSeat === mySeat ? 'Tu turno en Adiviná quién' : `${oppName} adivina quién`;
    case 'guess_who_discard':
      return state.activeSeat === mySeat
        ? 'Bajá las tarjetas y terminá tu turno'
        : 'La otra persona está descartando tarjetas';
    case 'guess_who_answer':
      return state.activeSeat === mySeat ? 'Respondé sobre tu personaje' : `${oppName} está respondiendo`;
    case 'guess_who_complete': {
      const winner = state.guessWho.winnerSeat;
      return winner ? `${state.players[winner].nickname} ganó Adiviná quién` : 'Adiviná quién terminó';
    }
    case 'writing_note':
      return state.starterSeat === mySeat
        ? 'Escribí una nota'
        : `${oppName} está escribiendo una nota`;
    case 'passed_answering':
      return state.paper.holderSeat === mySeat
        ? 'Leé la nota y respondé SÍ o NO'
        : `${oppName} está respondiendo tu nota`;
    case 'round_complete':
      return 'Ronda cerrada';
  }
}

export function getGuessWhoHistoryDescription(
  entry: GuessWhoHistoryEntry,
  players: TableState['players']
): string {
  const actorName = players[entry.actorSeat].nickname || 'Un jugador';
  if (entry.type === 'question') {
    const responderName = players[entry.responderSeat].nickname || 'Un jugador';
    return `${actorName} preguntó ${guessWhoTraitLabel(entry.trait)}; ${responderName} respondió ${entry.answer ? 'Sí' : 'No'}.`;
  }
  const characterName = getGuessWhoCharacter(entry.characterId).name;
  return `${actorName} probó con ${characterName} y ${entry.correct ? 'acertó' : 'no acertó'}.`;
}

export function getGuessWhoHistorySummary(entry: GuessWhoHistoryEntry): string {
  if (entry.type === 'question') {
    return `${guessWhoTraitLabel(entry.trait)} ${entry.answer ? 'Sí' : 'No'}`;
  }
  return `${getGuessWhoCharacter(entry.characterId).name}${entry.correct ? ': acertó' : ': no acertó'}`;
}

export function getGuessWhoResultText(
  guessWho: GuessWhoState,
  players: TableState['players']
): string {
  const winnerName = guessWho.winnerSeat
    ? players[guessWho.winnerSeat].nickname || 'Un jugador'
    : 'Nadie';
  const latestGuess = guessWho.history.filter((entry) => entry.type === 'guess').at(-1);
  return latestGuess?.type === 'guess' && latestGuess.correct
    ? `${winnerName} adivinó el personaje.`
    : `${winnerName} gana Adiviná quién.`;
}

export function getGuessWhoRailMessage(
  phase: TableState['phase'],
  guessWho: GuessWhoState,
  players: TableState['players']
): { key: string; text: string; ariaLabel: string } | null {
  if (phase === 'guess_who_answer' && guessWho.pendingQuestion) {
    const { actorSeat, trait } = guessWho.pendingQuestion;
    const asker = players[actorSeat].nickname || 'Un jugador';
    const text = `${asker} preguntó: ${guessWhoTraitLabel(trait)}`;
    return { key: `pending-${actorSeat}-${trait}`, text, ariaLabel: text };
  }
  const latest = guessWho.history.at(-1);
  if (!latest) {
    return null;
  }
  if (latest.type === 'guess') {
    const description = getGuessWhoHistoryDescription(latest, players);
    return {
      key: `g-${latest.actorSeat}-${latest.characterId}-${guessWho.history.length}`,
      text: description,
      ariaLabel: description
    };
  }
  if (phase === 'guess_who') {
    return null;
  }
  return {
    key: `q-${latest.actorSeat}-${latest.trait}-${guessWho.history.length}`,
    text: getGuessWhoHistorySummary(latest),
    ariaLabel: getGuessWhoHistoryDescription(latest, players)
  };
}

export interface LobbyAccessBlockedState {
  reason: 'full' | 'seat_taken' | 'radmin';
  badge: string;
  heading: string;
  detail: string;
}

export function getLobbyAccessBlockedState(
  suggestedSeat: SeatRole | null,
  tableState: TableState | null,
  serverError: { code: string; message: string } | null
): LobbyAccessBlockedState | null {
  if (tableState && tableState.players.host.connected && tableState.players.guest.connected) {
    const hostName = tableState.players.host.nickname || 'El anfitrión';
    const guestName = tableState.players.guest.nickname || 'la persona invitada';
    return {
      reason: 'full',
      badge: 'Acceso prohibido',
      heading: 'No hay más lugar en la mesa',
      detail: `${hostName} y ${guestName} ya ocuparon los dos asientos disponibles. Esta mesa admite únicamente dos jugadores.`
    };
  }
  if (serverError?.code === 'SEAT_TAKEN') {
    return {
      reason: 'seat_taken',
      badge: 'Acceso prohibido',
      heading: 'Asiento ocupado',
      detail: serverError.message || 'Ese asiento ya está ocupado por otro jugador.'
    };
  }
  if (suggestedSeat === null && tableState) {
    return {
      reason: 'radmin',
      badge: 'Acceso restringido',
      heading: 'Solo desde Radmin VPN',
      detail: 'No se detectó una dirección permitida de Radmin VPN para ingresar a esta partida.'
    };
  }
  return null;
}

export function shouldPreventTextSelection(target: { tagName?: string } | null): boolean {
  const tag = target?.tagName?.toUpperCase();
  return tag !== 'INPUT' && tag !== 'TEXTAREA';
}
