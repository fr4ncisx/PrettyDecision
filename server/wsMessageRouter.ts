import type { ServerWebSocket } from 'bun';
import {
  areBothPlayersReady,
  continueAfterGuessWho,
  declineRadioRequest,
  finishGuessWhoDiscard,
  grabAcRemote,
  grabRadio,
  insertRadioBatteries,
  moveRadioAntenna,
  nextRadioStation,
  nextRound,
  oppositeSeat,
  passQuestion,
  markPaperReadyToAnswer,
  pourYerba,
  releaseAcRemote,
  releaseRadio,
  selectPaddle,
  setSideCat,
  setWritingStatus,
  sipMate,
  sipOrStartRefill,
  startCebarMate,
  stepAcTemperature,
  stepRadioVolume,
  submitGuessWhoAnswer,
  submitGuessWhoGuess,
  submitGuessWhoQuestion,
  switchDrink,
  toggleAcMode,
  toggleAcPower,
  toggleGuessWhoCard,
  toggleAmbientLight,
  toggleLamp,
  toggleRadio,
  yieldRadio,
  type TransitionResult
} from '../shared/gameMachine.js';
import { isValidGuessWhoCharacterId, isValidGuessWhoTrait } from '../shared/guessWho.js';
import {
  isValidGameStartMode,
  isValidGestureType,
  isValidPaddleChoice,
  isValidSeatRole,
  type ClientMessage,
  type FxEventKey,
  type GuessWhoCharacterId,
  type SeatRole,
  type ServerMessage,
  type TableState
} from '../shared/protocol.js';
import type { SocketData } from './httpRouter.js';

export interface WsCommandContext {
  getState: () => TableState;
  setState: (next: TableState) => void;
  getGuessWhoSecrets: () => Record<SeatRole, GuessWhoCharacterId | null>;
  dealGuessWhoSecrets: () => void;
  clearGuessWhoSecrets: () => void;
  sendError: (ws: ServerWebSocket<SocketData>, code: string, message: string) => void;
  broadcastState: () => void;
  broadcastFx: (
    actorSeat: SeatRole,
    kind: 'prop' | 'gesture' | 'cat',
    key: FxEventKey,
    variant?: number,
    targetSeat?: SeatRole
  ) => void;
  startCoffeeRefillLoop: (seat: SeatRole) => void;
  startMateCebarLoop: (seat: SeatRole) => void;
  clearDrinkProgressLoop: (seat: SeatRole) => void;
  handleHighFive: (seat: SeatRole) => void;
  clearPendingHighFiveForSeat: (seat: SeatRole) => void;
  pickNextCatVariant: (targetSeat: SeatRole) => number;
}

type AuthenticatedClientMessage = Exclude<ClientMessage, { type: 'hello' }>;
type HandlerMap = {
  [K in AuthenticatedClientMessage['type']]: (
    ctx: WsCommandContext,
    ws: ServerWebSocket<SocketData>,
    seat: SeatRole,
    msg: Extract<AuthenticatedClientMessage, { type: K }>
  ) => void;
};

function applyTransition(
  ctx: WsCommandContext,
  ws: ServerWebSocket<SocketData>,
  result: TransitionResult
): boolean {
  if (!result.ok) {
    ctx.sendError(ws, result.errorCode ?? 'RULE_DENIED', result.error ?? 'No permitido.');
    return false;
  }
  ctx.setState(result.state);
  ctx.broadcastState();
  return true;
}

const handlers: HandlerMap = {
  'turn:paddle': (ctx, ws, seat, msg) => {
    if (!isValidPaddleChoice(msg.choice)) {
      ctx.sendError(ws, 'BAD_PADDLE', 'Paleta inválida.');
      return;
    }
    applyTransition(ctx, ws, selectPaddle(ctx.getState(), seat, msg.choice));
  },

  'turn:pass': (ctx, ws, seat, msg) => {
    const noteText = typeof msg.noteText === 'string' ? msg.noteText : '';
    applyTransition(ctx, ws, passQuestion(ctx.getState(), seat, noteText));
  },

  'turn:next_round': (ctx, ws, seat) => {
    applyTransition(ctx, ws, nextRound(ctx.getState(), seat));
  },

  'guess_who:ask': (ctx, ws, seat, msg) => {
    if (!isValidGuessWhoTrait(msg.trait) || !ctx.getGuessWhoSecrets()[oppositeSeat(seat)]) {
      ctx.sendError(ws, 'RULE_DENIED', 'La pregunta no es válida.');
      return;
    }
    applyTransition(ctx, ws, submitGuessWhoQuestion(ctx.getState(), seat, msg.trait));
  },

  'guess_who:answer': (ctx, ws, seat, msg) => {
    const secretCharacterId = ctx.getGuessWhoSecrets()[seat];
    if (typeof msg.answer !== 'boolean' || !secretCharacterId) {
      ctx.sendError(ws, 'RULE_DENIED', 'La respuesta no es válida.');
      return;
    }
    applyTransition(ctx, ws, submitGuessWhoAnswer(ctx.getState(), seat, msg.answer, secretCharacterId));
  },

  'guess_who:guess': (ctx, ws, seat, msg) => {
    const secrets = ctx.getGuessWhoSecrets();
    if (!isValidGuessWhoCharacterId(msg.characterId) || !secrets.host || !secrets.guest) {
      ctx.sendError(ws, 'RULE_DENIED', 'El personaje no es válido.');
      return;
    }
    applyTransition(
      ctx,
      ws,
      submitGuessWhoGuess(ctx.getState(), seat, msg.characterId, {
        host: secrets.host,
        guest: secrets.guest
      })
    );
  },

  'guess_who:toggle': (ctx, ws, seat, msg) => {
    applyTransition(ctx, ws, toggleGuessWhoCard(ctx.getState(), seat, msg.characterId));
  },

  'guess_who:end_discard': (ctx, ws, seat) => {
    applyTransition(ctx, ws, finishGuessWhoDiscard(ctx.getState(), seat));
  },

  'guess_who:continue': (ctx, ws, seat, msg) => {
    if (msg.mode !== undefined && !isValidGameStartMode(msg.mode)) {
      ctx.sendError(ws, 'RULE_DENIED', 'Modo inválido.');
      return;
    }
    const mode = msg.mode ?? 'notes';
    const result = continueAfterGuessWho(ctx.getState(), seat, mode);
    if (!result.ok) {
      ctx.sendError(ws, result.errorCode ?? 'RULE_DENIED', result.error ?? 'No permitido.');
      return;
    }
    if (mode === 'guess_who') {
      ctx.dealGuessWhoSecrets();
    } else {
      ctx.clearGuessWhoSecrets();
    }
    ctx.setState(result.state);
    ctx.broadcastState();
  },

  'paper:writing': (ctx, _ws, seat, msg) => {
    if (msg.mode !== 'idle' && msg.mode !== 'poised' && msg.mode !== 'typing') {
      return;
    }
    const length = typeof msg.length === 'number' && Number.isFinite(msg.length) ? msg.length : undefined;
    const res = setWritingStatus(ctx.getState(), seat, msg.mode, length);
    if (!res.ok) {
      return;
    }
    ctx.setState(res.state);
    ctx.broadcastState();
  },

  'paper:ready_to_answer': (ctx, ws, seat) => {
    applyTransition(ctx, ws, markPaperReadyToAnswer(ctx.getState(), seat));
  },

  'table:prop': (ctx, ws, seat, msg) => {
    if (msg.prop === 'lamp') {
      ctx.setState(toggleLamp(ctx.getState()));
      ctx.broadcastState();
      ctx.broadcastFx(seat, 'prop', 'lamp');
      return;
    }
    if (msg.prop === 'remote') {
      ctx.setState(toggleAmbientLight(ctx.getState()));
      ctx.broadcastState();
      ctx.broadcastFx(seat, 'prop', 'remote');
      return;
    }
    if (msg.prop === 'bell') {
      ctx.broadcastFx(seat, 'prop', 'bell');
      return;
    }
    if (msg.prop === 'radio_batteries') {
      const res = insertRadioBatteries(ctx.getState());
      if (applyTransition(ctx, ws, res)) {
        ctx.broadcastFx(seat, 'prop', 'radio_batteries');
      }
      return;
    }
    if (msg.prop === 'radio') {
      const res = toggleRadio(ctx.getState(), Date.now(), seat);
      if (applyTransition(ctx, ws, res)) {
        ctx.broadcastFx(seat, 'prop', 'radio');
      }
      return;
    }
    if (msg.prop === 'radio_tune') {
      const res = nextRadioStation(ctx.getState(), Date.now(), seat);
      if (applyTransition(ctx, ws, res)) {
        ctx.broadcastFx(seat, 'prop', 'radio_tune');
      }
      return;
    }
    if (msg.prop === 'radio_antenna') {
      ctx.setState(moveRadioAntenna(ctx.getState()));
      ctx.broadcastState();
      ctx.broadcastFx(seat, 'prop', 'radio_antenna');
    }
  },

  'radio:volume': (ctx, ws, seat, msg) => {
    if (msg.delta !== 1 && msg.delta !== -1) {
      ctx.sendError(ws, 'RULE_DENIED', 'Ajuste de volumen inválido.');
      return;
    }
    const res = stepRadioVolume(ctx.getState(), msg.delta, seat);
    if (applyTransition(ctx, ws, res)) {
      ctx.broadcastFx(seat, 'prop', 'radio_volume', res.state.radioVolume);
    }
  },

  'radio:grab': (ctx, ws, seat) => {
    applyTransition(ctx, ws, grabRadio(ctx.getState(), seat));
  },

  'radio:release': (ctx, ws, seat) => {
    applyTransition(ctx, ws, releaseRadio(ctx.getState(), seat));
  },

  'radio:yield': (ctx, ws, seat) => {
    applyTransition(ctx, ws, yieldRadio(ctx.getState(), seat));
  },

  'radio:decline_request': (ctx, ws, seat) => {
    applyTransition(ctx, ws, declineRadioRequest(ctx.getState(), seat));
  },

  'ac:grab': (ctx, ws, seat) => {
    if (applyTransition(ctx, ws, grabAcRemote(ctx.getState(), seat))) {
      ctx.broadcastFx(seat, 'prop', 'ac_grab');
    }
  },

  'ac:release': (ctx, ws, seat) => {
    if (applyTransition(ctx, ws, releaseAcRemote(ctx.getState(), seat))) {
      ctx.broadcastFx(seat, 'prop', 'ac_release');
    }
  },

  'ac:power': (ctx, ws, seat) => {
    const res = toggleAcPower(ctx.getState(), seat);
    if (applyTransition(ctx, ws, res)) {
      ctx.broadcastFx(seat, 'prop', 'ac_power', res.state.acOn ? 1 : 0);
    }
  },

  'ac:temp': (ctx, ws, seat, msg) => {
    if (msg.delta !== 1 && msg.delta !== -1) {
      ctx.sendError(ws, 'RULE_DENIED', 'Ajuste de temperatura inválido.');
      return;
    }
    const res = stepAcTemperature(ctx.getState(), seat, msg.delta);
    if (applyTransition(ctx, ws, res)) {
      ctx.broadcastFx(seat, 'prop', 'ac_temp', res.state.acTemp);
    }
  },

  'ac:mode': (ctx, ws, seat) => {
    const res = toggleAcMode(ctx.getState(), seat);
    if (applyTransition(ctx, ws, res)) {
      ctx.broadcastFx(seat, 'prop', 'ac_mode', res.state.acMode === 'cool' ? 0 : 1);
    }
  },

  'mug:sip': (ctx, ws, seat) => {
    const res = sipOrStartRefill(ctx.getState(), seat);
    if (!applyTransition(ctx, ws, res)) {
      return;
    }
    if (res.mode === 'sip') {
      ctx.broadcastFx(seat, 'prop', 'mug_sip');
    } else if (res.mode === 'refill_start') {
      ctx.broadcastFx(seat, 'prop', 'mug_refill');
      ctx.startCoffeeRefillLoop(seat);
    }
  },

  'yerba:pour': (ctx, ws, seat) => {
    if (applyTransition(ctx, ws, pourYerba(ctx.getState(), seat))) {
      ctx.broadcastFx(seat, 'prop', 'mate_yerba');
    }
  },

  'termo:cebar': (ctx, ws, seat) => {
    if (applyTransition(ctx, ws, startCebarMate(ctx.getState(), seat))) {
      ctx.broadcastFx(seat, 'prop', 'mate_cebar');
      ctx.startMateCebarLoop(seat);
    }
  },

  'mate:sip': (ctx, ws, seat) => {
    const res = sipMate(ctx.getState(), seat);
    if (!applyTransition(ctx, ws, res)) {
      return;
    }
    if (res.mode === 'emptied') {
      ctx.broadcastFx(seat, 'prop', 'mate_empty');
    } else {
      ctx.broadcastFx(seat, 'prop', 'mate_sip', res.isLastSip ? 1 : 0);
    }
  },

  'drink:switch': (ctx, ws, seat) => {
    ctx.clearDrinkProgressLoop(seat);
    if (applyTransition(ctx, ws, switchDrink(ctx.getState(), seat))) {
      ctx.broadcastFx(seat, 'prop', 'drink_switch');
    }
  },

  'table:gesture': (ctx, _ws, seat, msg) => {
    if (!isValidGestureType(msg.gesture)) {
      return;
    }
    if (msg.gesture === 'high_five') {
      ctx.handleHighFive(seat);
      return;
    }
    ctx.clearPendingHighFiveForSeat(seat);
    ctx.broadcastFx(seat, 'gesture', msg.gesture);
  },

  'table:heart_release': (ctx, _ws, seat) => {
    ctx.clearPendingHighFiveForSeat(seat);
    ctx.broadcastFx(seat, 'gesture', 'heart_release');
  },

  'table:throw_cat': (ctx, ws, seat) => {
    if (!areBothPlayersReady(ctx.getState())) {
      ctx.sendError(ws, 'RULE_DENIED', 'Esperá al otro jugador para tirar el gatito.');
      return;
    }
    const targetSeat = oppositeSeat(seat);
    const variant = ctx.pickNextCatVariant(targetSeat);
    ctx.setState(setSideCat(ctx.getState(), seat, variant));
    ctx.broadcastState();
    ctx.broadcastFx(seat, 'cat', 'throw_cat', variant, targetSeat);
  },

  'table:pet_cat': (ctx, _ws, seat, msg) => {
    const state = ctx.getState();
    const opp = oppositeSeat(seat);
    let targetSeat: SeatRole = seat;
    if (isValidSeatRole(msg.targetSeat)) {
      targetSeat = msg.targetSeat;
    } else if (state.cats[opp] !== null) {
      targetSeat = opp;
    }
    const variant = state.cats[targetSeat];
    if (variant === null) {
      return;
    }
    ctx.broadcastFx(seat, 'cat', 'pet_cat', variant, targetSeat);
  }
};

export function dispatchAuthenticatedMessage(
  ctx: WsCommandContext,
  ws: ServerWebSocket<SocketData>,
  seat: SeatRole,
  msg: AuthenticatedClientMessage
): void {
  const handler = handlers[msg.type] as (
    context: WsCommandContext,
    socket: ServerWebSocket<SocketData>,
    actorSeat: SeatRole,
    payload: AuthenticatedClientMessage
  ) => void;
  handler?.(ctx, ws, seat, msg);
}

export function isServerPayload(value: unknown): value is ServerMessage {
  return Boolean(value && typeof value === 'object' && 'type' in value);
}
