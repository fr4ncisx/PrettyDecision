import {
  AC_DEFAULT_TEMP,
  AC_MAX_TEMP,
  AC_MIN_TEMP,
  MAX_NOTE_LENGTH,
  MIN_NICKNAME_LENGTH,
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
  type ArmStyle,
  type CoffeeLevel,
  type DrinkChoice,
  type GameStartMode,
  type GuessWhoCharacterId,
  type GuessWhoState,
  type GuessWhoTrait,
  type NoteComposeState,
  type PaddleChoice,
  type PaperState,
  type PlayerProfile,
  type SeatRole,
  type TableState
} from './protocol.js';
import {
  getGuessWhoCharacter,
  getPendingGuessWhoDiscardIds,
  isValidGuessWhoCharacterId,
  isValidGuessWhoTrait
} from './guessWho.js';

export interface TransitionResult {
  ok: boolean;
  state: TableState;
  error?: string;
  errorCode?: string;
}

export interface CoffeeTransitionResult extends TransitionResult {
  mode?: 'sip' | 'refill_start';
}

export interface MateSipTransitionResult extends TransitionResult {
  mode?: 'sip' | 'washed' | 'emptied';
  isLastSip?: boolean;
}

export function oppositeSeat(seat: SeatRole): SeatRole {
  return seat === 'host' ? 'guest' : 'host';
}

export function oppositeArm(armStyle: ArmStyle): ArmStyle {
  return armStyle === 'male' ? 'female' : 'male';
}

function createEmptyGuessWhoState(): GuessWhoState {
  return {
    history: [],
    pendingQuestion: null,
    winnerSeat: null,
    revealedCharacters: null,
    lowered: { host: [], guest: [] },
    discardBaseline: []
  };
}

function createEmptyPaperState(): PaperState {
  return {
    authorSeat: null,
    holderSeat: null,
    questionText: null,
    revealedText: null,
    answerReady: false
  };
}

function createDefaultPlayer(seat: SeatRole): PlayerProfile {
  return {
    seat,
    nickname: '',
    armStyle: null,
    drinkStyle: 'coffee',
    connected: false,
    paddle: null,
    noteCompose: 'idle',
    noteDraftLength: 0,
    coffeeLevel: 3,
    coffeeRefilling: false,
    mateStage: 'empty',
    mateWaterLevel: 0,
    mateCebadas: 0,
    mateCebando: false
  };
}

function fail(state: TableState, error: string, errorCode?: string): TransitionResult {
  return errorCode ? { ok: false, state, error, errorCode } : { ok: false, state, error };
}

function requireReady(state: TableState): TransitionResult | null {
  return areBothPlayersReady(state) ? null : fail(state, 'Esperá al otro jugador.');
}

function requireDrinkPlayer(
  state: TableState,
  seat: SeatRole,
  expectedDrink: DrinkChoice,
  wrongDrinkError: string
): TransitionResult | null {
  const player = state.players[seat];
  if (!player.connected) {
    return fail(state, 'Asiento vacío.');
  }
  if (player.drinkStyle !== expectedDrink) {
    return fail(state, wrongDrinkError);
  }
  return null;
}

function validateJoinInput(
  state: TableState,
  seat: SeatRole,
  rawNickname: string,
  armStyle: ArmStyle
): { ok: true; nickname: string } | { ok: false; result: TransitionResult } {
  const nickname = sanitizeNickname(rawNickname);
  if (nickname.length < MIN_NICKNAME_LENGTH) {
    return { ok: false, result: fail(state, `Usá al menos ${MIN_NICKNAME_LENGTH} caracteres.`, 'INVALID_NICKNAME') };
  }
  const other = oppositeSeat(seat);
  const otherPlayer = state.players[other];
  if (otherPlayer.connected && otherPlayer.armStyle === armStyle) {
    return { ok: false, result: fail(state, 'Ese género ya está ocupado.', 'GENDER_TAKEN') };
  }
  return { ok: true, nickname };
}

export function createInitialState(): TableState {
  return {
    phase: 'waiting_peer',
    round: 1,
    gameStartMode: 'guess_who',
    starterSeat: 'guest',
    activeSeat: 'guest',
    lampOn: true,
    ambientLightOn: true,
    acOn: false,
    acTemp: AC_DEFAULT_TEMP,
    acMode: 'cool',
    acRemoteHolder: null,
    radioBatteries: false,
    radioOn: false,
    radioStation: 0,
    radioAnchorAt: null,
    radioTuningMs: 0,
    radioVolume: RADIO_DEFAULT_VOLUME,
    radioAntennaPose: 0,
    radioHolder: null,
    radioRequestBy: null,
    cats: { host: null, guest: null },
    guessWho: createEmptyGuessWhoState(),
    paper: createEmptyPaperState(),
    players: {
      host: createDefaultPlayer('host'),
      guest: createDefaultPlayer('guest')
    }
  };
}

export function cloneState(state: TableState): TableState {
  return {
    ...state,
    cats: { ...state.cats },
    guessWho: {
      ...state.guessWho,
      lowered: { host: [...state.guessWho.lowered.host], guest: [...state.guessWho.lowered.guest] },
      discardBaseline: [...state.guessWho.discardBaseline],
      pendingQuestion: state.guessWho.pendingQuestion ? { ...state.guessWho.pendingQuestion } : null,
      history: state.guessWho.history.map((entry) => ({ ...entry }))
    },
    paper: { ...state.paper },
    players: {
      host: { ...state.players.host },
      guest: { ...state.players.guest }
    }
  };
}

export function areBothPlayersReady(state: TableState): boolean {
  return (
    state.players.host.connected &&
    state.players.guest.connected &&
    state.players.host.armStyle !== null &&
    state.players.guest.armStyle !== null &&
    state.players.host.nickname.length >= MIN_NICKNAME_LENGTH &&
    state.players.guest.nickname.length >= MIN_NICKNAME_LENGTH
  );
}

export function getTakenArmStyle(state: TableState, selfSeat: SeatRole | null): ArmStyle | null {
  for (const s of ['host', 'guest'] as const) {
    if (s !== selfSeat && state.players[s].connected && state.players[s].armStyle) {
      return state.players[s].armStyle;
    }
  }
  return null;
}

export function joinPlayer(
  state: TableState,
  seat: SeatRole,
  rawNickname: string,
  armStyle: ArmStyle,
  drinkStyle: DrinkChoice = 'coffee',
  gameMode?: GameStartMode
): TransitionResult {
  const validation = validateJoinInput(state, seat, rawNickname, armStyle);
  if (!validation.ok) {
    return validation.result;
  }

  const next = cloneState(state);
  if (seat === 'host' && gameMode) {
    next.gameStartMode = gameMode;
  }
  next.players[seat] = {
    ...createDefaultPlayer(seat),
    nickname: validation.nickname,
    armStyle,
    drinkStyle,
    connected: true
  };

  if (next.phase === 'waiting_peer' && areBothPlayersReady(next)) {
    const firstAuthorSeat: SeatRole =
      next.players.host.armStyle === 'female' ? 'host' : 'guest';
    next.round = 1;
    next.starterSeat = firstAuthorSeat;
    next.activeSeat = firstAuthorSeat;
    next.phase = next.gameStartMode === 'notes' ? 'writing_note' : 'guess_who';
    next.guessWho = createEmptyGuessWhoState();
    if (next.phase === 'writing_note' && next.acRemoteHolder === firstAuthorSeat) {
      next.acRemoteHolder = null;
    }
  }

  return { ok: true, state: next };
}

export function reconnectPlayer(
  state: TableState,
  seat: SeatRole,
  rawNickname: string,
  armStyle: ArmStyle,
  drinkStyle: DrinkChoice = 'coffee'
): TransitionResult {
  const existing = state.players[seat];
  if (!existing.connected || existing.armStyle === null) {
    return joinPlayer(state, seat, rawNickname, armStyle, drinkStyle);
  }
  const validation = validateJoinInput(state, seat, rawNickname, armStyle);
  if (!validation.ok) {
    return validation.result;
  }

  const next = cloneState(state);
  next.players[seat].nickname = validation.nickname;
  next.players[seat].armStyle = armStyle;
  next.players[seat].drinkStyle = drinkStyle;
  next.players[seat].connected = true;
  return { ok: true, state: next };
}

export function vacateSeat(state: TableState, seat: SeatRole): TableState {
  const next = cloneState(state);
  const other = oppositeSeat(seat);

  next.players[seat] = createDefaultPlayer(seat);
  next.players[other].paddle = null;
  next.players[other].noteCompose = 'idle';
  next.players[other].noteDraftLength = 0;

  if (seat === 'host') {
    next.gameStartMode = 'guess_who';
  }
  if (state.acRemoteHolder === seat) {
    next.acRemoteHolder = null;
  }
  if (state.radioHolder === seat) {
    next.radioHolder = null;
    next.radioRequestBy = null;
  } else if (state.radioRequestBy === seat) {
    next.radioRequestBy = null;
  }
  if (!next.players.host.connected && !next.players.guest.connected) {
    next.acOn = false;
    next.acTemp = AC_DEFAULT_TEMP;
    next.acMode = 'cool';
  }
  next.phase = 'waiting_peer';
  next.round = 1;
  next.cats = { host: null, guest: null };
  next.guessWho = createEmptyGuessWhoState();
  next.paper = createEmptyPaperState();

  return next;
}

export function markPaperReadyToAnswer(state: TableState, seat: SeatRole): TransitionResult {
  const blocked = requireReady(state);
  if (blocked) {
    return blocked;
  }

  const canMark =
    state.phase === 'passed_answering' &&
    seat === state.paper.holderSeat &&
    state.paper.authorSeat !== null &&
    state.paper.questionText !== null;

  if (!canMark) {
    return fail(state, 'Esperá tu turno.');
  }

  if (state.paper.answerReady) {
    return { ok: true, state };
  }

  const next = cloneState(state);
  next.paper.answerReady = true;
  return { ok: true, state: next };
}

export function selectPaddle(
  state: TableState,
  seat: SeatRole,
  choice: PaddleChoice
): TransitionResult {
  const blocked = requireReady(state);
  if (blocked) {
    return blocked;
  }

  const canReceiverAnswer =
    state.phase === 'passed_answering' &&
    seat === state.paper.holderSeat &&
    state.paper.authorSeat !== null &&
    state.paper.questionText !== null;

  if (!canReceiverAnswer) {
    return fail(state, 'Esperá tu turno.');
  }

  if (!state.paper.answerReady) {
    return fail(state, 'Abrí el sobre y leé la nota primero.');
  }

  const next = cloneState(state);
  next.players[seat].paddle = choice;
  next.phase = 'round_complete';
  next.paper.revealedText = next.paper.questionText;

  return { ok: true, state: next };
}

export function passQuestion(
  state: TableState,
  seat: SeatRole,
  rawNoteText = ''
): TransitionResult {
  const blocked = requireReady(state);
  if (blocked) {
    return blocked;
  }

  if (state.phase !== 'writing_note' || seat !== state.starterSeat) {
    return fail(state, 'Esperá tu turno para escribir la nota.');
  }

  const cleanNote = sanitizeNoteText(rawNoteText);
  if (cleanNote.length === 0) {
    return fail(state, 'Escribí una nota antes de enviarla.');
  }

  const receiver = oppositeSeat(state.starterSeat);
  const next = cloneState(state);
  next.phase = 'passed_answering';
  next.activeSeat = receiver;
  next.players[seat].noteCompose = 'idle';
  next.players[seat].noteDraftLength = 0;
  next.paper = {
    authorSeat: seat,
    holderSeat: receiver,
    questionText: cleanNote,
    revealedText: null,
    answerReady: false
  };

  return { ok: true, state: next };
}

export function setWritingStatus(
  state: TableState,
  seat: SeatRole,
  mode: NoteComposeState,
  draftLength?: number
): TransitionResult {
  if (state.phase !== 'writing_note' || seat !== state.starterSeat) {
    return fail(state, 'No podés escribir la nota ahora.');
  }

  const next = cloneState(state);
  next.players[seat].noteCompose = mode;
  if (mode === 'idle') {
    next.players[seat].noteDraftLength = 0;
  } else if (draftLength !== undefined && Number.isFinite(draftLength)) {
    next.players[seat].noteDraftLength = Math.max(0, Math.min(MAX_NOTE_LENGTH, Math.floor(draftLength)));
  }
  return { ok: true, state: next };
}

export function submitGuessWhoQuestion(
  state: TableState,
  seat: SeatRole,
  trait: GuessWhoTrait
): TransitionResult {
  const blocked = requireReady(state);
  if (blocked) {
    return blocked;
  }
  if (state.phase !== 'guess_who' || seat !== state.activeSeat) {
    return fail(state, 'Esperá tu turno en Adiviná quién.');
  }
  if (!isValidGuessWhoTrait(trait)) {
    return fail(state, 'Pregunta inválida.');
  }
  if (
    state.guessWho.history.some(
      (entry) => entry.type === 'question' && entry.actorSeat === seat && entry.trait === trait
    )
  ) {
    return fail(state, 'Esa pregunta ya se hizo.');
  }

  const next = cloneState(state);
  next.guessWho.pendingQuestion = { actorSeat: seat, trait };
  next.phase = 'guess_who_answer';
  next.activeSeat = oppositeSeat(seat);
  return { ok: true, state: next };
}

export const GUESS_WHO_ANSWER_MISMATCH_MESSAGE = 'Respondé según tu personaje secreto.';

export function submitGuessWhoAnswer(
  state: TableState,
  seat: SeatRole,
  answer: boolean,
  secretCharacterId: GuessWhoCharacterId
): TransitionResult {
  const blocked = requireReady(state);
  if (blocked) {
    return blocked;
  }

  const pendingQuestion = state.guessWho.pendingQuestion;
  if (state.phase !== 'guess_who_answer' || seat !== state.activeSeat || !pendingQuestion) {
    return fail(state, 'No tenés una pregunta pendiente para responder.');
  }
  if (typeof answer !== 'boolean' || !isValidGuessWhoCharacterId(secretCharacterId)) {
    return fail(state, 'Respuesta inválida.');
  }
  if (answer !== getGuessWhoCharacter(secretCharacterId).traits[pendingQuestion.trait]) {
    return fail(state, GUESS_WHO_ANSWER_MISMATCH_MESSAGE);
  }

  const next = cloneState(state);
  next.guessWho.history.push({
    type: 'question',
    actorSeat: pendingQuestion.actorSeat,
    responderSeat: seat,
    trait: pendingQuestion.trait,
    answer
  });
  next.guessWho.pendingQuestion = null;
  next.phase = 'guess_who_discard';
  next.activeSeat = pendingQuestion.actorSeat;
  next.guessWho.discardBaseline = [...next.guessWho.lowered[next.activeSeat]];
  return { ok: true, state: next };
}

export function toggleGuessWhoCard(
  state: TableState,
  seat: SeatRole,
  characterId: GuessWhoCharacterId
): TransitionResult {
  if (
    !areBothPlayersReady(state) ||
    state.phase !== 'guess_who_discard' ||
    state.activeSeat !== seat ||
    !isValidGuessWhoCharacterId(characterId)
  ) {
    return fail(state, 'No podés cambiar esa tarjeta ahora.');
  }
  if (state.guessWho.lowered[seat].includes(characterId)) {
    return fail(state, 'Esa tarjeta ya quedó bajada.');
  }
  if (!getPendingGuessWhoDiscardIds(state.guessWho, seat).includes(characterId)) {
    return fail(state, 'Solo podés bajar las tarjetas marcadas en dorado según las respuestas confirmadas.');
  }
  const next = cloneState(state);
  next.guessWho.lowered[seat] = [...next.guessWho.lowered[seat], characterId];
  return { ok: true, state: next };
}

function advanceGuessWhoTurn(next: TableState, seat: SeatRole): void {
  next.activeSeat = oppositeSeat(seat);
  if (next.activeSeat === next.starterSeat) {
    next.round += 1;
  }
}

export function finishGuessWhoDiscard(state: TableState, seat: SeatRole): TransitionResult {
  if (!areBothPlayersReady(state) || state.phase !== 'guess_who_discard' || state.activeSeat !== seat) {
    return fail(state, 'No podés terminar ese turno ahora.');
  }
  if (getPendingGuessWhoDiscardIds(state.guessWho, seat).length > 0) {
    return fail(state, 'Bajá todas las tarjetas marcadas en dorado antes de terminar el turno.');
  }
  const next = cloneState(state);
  next.phase = 'guess_who';
  advanceGuessWhoTurn(next, seat);
  next.guessWho.discardBaseline = [];
  return { ok: true, state: next };
}

export function submitGuessWhoGuess(
  state: TableState,
  seat: SeatRole,
  characterId: GuessWhoCharacterId,
  secretCharacters: Record<SeatRole, GuessWhoCharacterId>
): TransitionResult {
  const blocked = requireReady(state);
  if (blocked) {
    return blocked;
  }
  if ((state.phase !== 'guess_who' && state.phase !== 'guess_who_discard') || seat !== state.activeSeat) {
    return fail(state, 'Esperá tu turno en Adiviná quién.');
  }
  if (
    !isValidGuessWhoCharacterId(characterId) ||
    !isValidGuessWhoCharacterId(secretCharacters.host) ||
    !isValidGuessWhoCharacterId(secretCharacters.guest)
  ) {
    return fail(state, 'Personaje inválido.');
  }
  if (state.guessWho.lowered[seat].includes(characterId)) {
    return fail(state, 'Ese personaje ya quedó descartado.');
  }

  const correct = characterId === secretCharacters[oppositeSeat(seat)];
  const next = cloneState(state);
  next.guessWho.discardBaseline = [];
  next.guessWho.history.push({ type: 'guess', actorSeat: seat, characterId, correct });

  if (correct) {
    next.phase = 'guess_who_complete';
    next.guessWho.winnerSeat = seat;
    next.guessWho.revealedCharacters = { ...secretCharacters };
  } else {
    next.phase = 'guess_who';
    next.guessWho.lowered[seat].push(characterId);
    advanceGuessWhoTurn(next, seat);
  }

  return { ok: true, state: next };
}

export function continueAfterGuessWho(
  state: TableState,
  _seat: SeatRole,
  mode: GameStartMode = 'notes'
): TransitionResult {
  const blocked = requireReady(state);
  if (blocked) {
    return blocked;
  }
  if (state.phase !== 'guess_who_complete') {
    return fail(state, 'Terminá Adiviná quién antes de seguir.');
  }

  const next = cloneState(state);
  const nextStarter = mode === 'guess_who' ? oppositeSeat(state.starterSeat) : state.starterSeat;
  next.round = 1;
  next.starterSeat = nextStarter;
  next.activeSeat = nextStarter;
  next.phase = mode === 'guess_who' ? 'guess_who' : 'writing_note';
  next.guessWho = createEmptyGuessWhoState();
  if (next.phase === 'writing_note' && next.acRemoteHolder === nextStarter) {
    next.acRemoteHolder = null;
  }
  return { ok: true, state: next };
}

export function nextRound(state: TableState, seat: SeatRole): TransitionResult {
  const blocked = requireReady(state);
  if (blocked) {
    return blocked;
  }
  const canSkipWriting = state.phase === 'writing_note' && seat === state.starterSeat;
  if (state.phase !== 'round_complete' && !canSkipWriting) {
    return fail(state, 'Completá el turno antes de avanzar.');
  }

  const nextStarter = oppositeSeat(state.starterSeat);
  const next = cloneState(state);
  next.round += 1;
  next.starterSeat = nextStarter;
  next.activeSeat = nextStarter;
  next.phase = 'writing_note';
  next.paper = createEmptyPaperState();
  next.guessWho = createEmptyGuessWhoState();
  if (next.acRemoteHolder === nextStarter) {
    next.acRemoteHolder = null;
  }
  next.players.host.paddle = null;
  next.players.host.noteCompose = 'idle';
  next.players.host.noteDraftLength = 0;
  next.players.guest.paddle = null;
  next.players.guest.noteCompose = 'idle';
  next.players.guest.noteDraftLength = 0;

  return { ok: true, state: next };
}

export function sipOrStartRefill(state: TableState, seat: SeatRole): CoffeeTransitionResult {
  const blocked = requireDrinkPlayer(state, seat, 'coffee', 'Tu bebida en esta partida es mate.');
  if (blocked) {
    return blocked;
  }
  const player = state.players[seat];
  if (player.coffeeRefilling) {
    return fail(state, 'La taza se está llenando.');
  }

  const next = cloneState(state);
  if (player.coffeeLevel > 0) {
    next.players[seat].coffeeLevel = (player.coffeeLevel - 1) as CoffeeLevel;
    return { ok: true, state: next, mode: 'sip' };
  }

  next.players[seat].coffeeRefilling = true;
  return { ok: true, state: next, mode: 'refill_start' };
}

export function advanceCoffeeRefill(state: TableState, seat: SeatRole): TableState {
  const player = state.players[seat];
  if (!player.connected || !player.coffeeRefilling) {
    return state;
  }
  const next = cloneState(state);
  const nextLevel = Math.min(3, player.coffeeLevel + 1) as CoffeeLevel;
  next.players[seat].coffeeLevel = nextLevel;
  if (nextLevel >= 3) {
    next.players[seat].coffeeRefilling = false;
  }
  return next;
}

export function pourYerba(state: TableState, seat: SeatRole): TransitionResult {
  const blocked = requireDrinkPlayer(state, seat, 'mate', 'Tu bebida en esta partida es café.');
  if (blocked) {
    return blocked;
  }
  const player = state.players[seat];
  if (player.mateStage === 'washed') {
    return fail(state, 'Vaciá primero el mate lavado haciéndole clic.');
  }
  if (player.mateStage !== 'empty') {
    return fail(state, 'El mate ya tiene yerba.');
  }

  const next = cloneState(state);
  next.players[seat].mateStage = 'dry_yerba';
  next.players[seat].mateWaterLevel = 0;
  next.players[seat].mateCebadas = 0;
  return { ok: true, state: next };
}

export function startCebarMate(state: TableState, seat: SeatRole): TransitionResult {
  const blocked = requireDrinkPlayer(state, seat, 'mate', 'Tu bebida en esta partida es café.');
  if (blocked) {
    return blocked;
  }
  const player = state.players[seat];
  if (player.mateStage === 'empty') {
    return fail(state, 'Poné la yerba primero.');
  }
  if (player.mateStage === 'washed') {
    return fail(state, 'El mate está lavado. Clickeá el mate para cambiar la yerba.');
  }
  if (player.mateCebando) {
    return fail(state, 'Ya se está cebando el mate.');
  }
  if (player.mateWaterLevel >= 3) {
    return fail(state, 'El mate ya está lleno.');
  }

  const next = cloneState(state);
  next.players[seat].mateCebando = true;
  return { ok: true, state: next };
}

export function advanceMateCebar(state: TableState, seat: SeatRole): TableState {
  const player = state.players[seat];
  if (!player.connected || !player.mateCebando) {
    return state;
  }
  const next = cloneState(state);
  const nextLevel = Math.min(3, player.mateWaterLevel + 1) as CoffeeLevel;
  next.players[seat].mateStage = 'ready';
  next.players[seat].mateWaterLevel = nextLevel;
  if (nextLevel >= 3) {
    next.players[seat].mateCebando = false;
    next.players[seat].mateCebadas = player.mateCebadas + 1;
  }
  return next;
}

export function sipMate(state: TableState, seat: SeatRole): MateSipTransitionResult {
  const blocked = requireDrinkPlayer(state, seat, 'mate', 'Tu bebida en esta partida es café.');
  if (blocked) {
    return blocked;
  }
  const player = state.players[seat];
  if (player.mateStage === 'empty') {
    return fail(state, 'El mate está vacío, poné yerba primero.');
  }
  if (player.mateCebando) {
    return fail(state, 'Esperá a que termine de cebarse.');
  }
  if (player.mateStage === 'washed') {
    const next = cloneState(state);
    next.players[seat].mateStage = 'empty';
    next.players[seat].mateWaterLevel = 0;
    next.players[seat].mateCebadas = 0;
    return { ok: true, state: next, mode: 'emptied' };
  }
  if (player.mateWaterLevel <= 0) {
    return fail(state, 'Se acabó el agua, cebalo con el termo.');
  }

  const next = cloneState(state);
  const newWater = (player.mateWaterLevel - 1) as CoffeeLevel;
  const isLastSip = newWater === 0;
  next.players[seat].mateWaterLevel = newWater;
  if (newWater === 0 && player.mateCebadas >= 2) {
    next.players[seat].mateStage = 'washed';
    return { ok: true, state: next, mode: 'washed', isLastSip: true };
  }
  return { ok: true, state: next, mode: 'sip', isLastSip };
}

export function switchDrink(state: TableState, seat: SeatRole): TransitionResult {
  const player = state.players[seat];
  if (!player.connected) {
    return fail(state, 'Asiento vacío.');
  }
  const next = cloneState(state);
  const nextDrink: DrinkChoice = player.drinkStyle === 'mate' ? 'coffee' : 'mate';
  next.players[seat].drinkStyle = nextDrink;
  next.players[seat].coffeeLevel = 3;
  next.players[seat].coffeeRefilling = false;
  next.players[seat].mateStage = 'empty';
  next.players[seat].mateWaterLevel = 0;
  next.players[seat].mateCebadas = 0;
  next.players[seat].mateCebando = false;
  return { ok: true, state: next };
}

export function toggleLamp(state: TableState): TableState {
  const next = cloneState(state);
  next.lampOn = !state.lampOn;
  return next;
}

export function toggleAmbientLight(state: TableState): TableState {
  const next = cloneState(state);
  next.ambientLightOn = !state.ambientLightOn;
  return next;
}

export function grabAcRemote(state: TableState, seat: SeatRole): TransitionResult {
  if (!state.players[seat].connected) {
    return fail(state, 'Asiento vacío.');
  }
  if (state.acRemoteHolder === seat) {
    return fail(state, 'Ya tenés el control del aire.');
  }
  if (state.acRemoteHolder !== null) {
    return fail(state, 'El otro jugador está usando el control del aire.', 'AC_REMOTE_BUSY');
  }
  const next = cloneState(state);
  next.acRemoteHolder = seat;
  return { ok: true, state: next };
}

export function releaseAcRemote(state: TableState, seat: SeatRole): TransitionResult {
  if (state.acRemoteHolder !== seat) {
    return fail(state, 'No tenés el control del aire.');
  }
  const next = cloneState(state);
  next.acRemoteHolder = null;
  return { ok: true, state: next };
}

export function toggleAcPower(state: TableState, seat: SeatRole): TransitionResult {
  if (!state.players[seat].connected) {
    return fail(state, 'Asiento vacío.');
  }
  if (state.acRemoteHolder !== seat) {
    return fail(state, 'Agarrá el control del aire primero.');
  }
  const next = cloneState(state);
  next.acOn = !state.acOn;
  return { ok: true, state: next };
}

export function stepAcTemperature(state: TableState, seat: SeatRole, delta: 1 | -1): TransitionResult {
  if (!state.players[seat].connected) {
    return fail(state, 'Asiento vacío.');
  }
  if (state.acRemoteHolder !== seat) {
    return fail(state, 'Agarrá el control del aire primero.');
  }
  if (!state.acOn) {
    return fail(state, 'Encendé el aire primero.', 'AC_POWER_OFF');
  }
  const clamped = Math.min(AC_MAX_TEMP, Math.max(AC_MIN_TEMP, state.acTemp + delta));
  if (clamped === state.acTemp) {
    return fail(
      state,
      delta > 0 ? `Temperatura máxima (${AC_MAX_TEMP} °C).` : `Temperatura mínima (${AC_MIN_TEMP} °C).`,
      'AC_TEMP_LIMIT'
    );
  }
  const next = cloneState(state);
  next.acTemp = clamped;
  return { ok: true, state: next };
}

export function toggleAcMode(state: TableState, seat: SeatRole): TransitionResult {
  if (!state.players[seat].connected) {
    return fail(state, 'Asiento vacío.');
  }
  if (state.acRemoteHolder !== seat) {
    return fail(state, 'Agarrá el control del aire primero.');
  }
  if (!state.acOn) {
    return fail(state, 'Encendé el aire primero.', 'AC_POWER_OFF');
  }
  const next = cloneState(state);
  next.acMode = state.acMode === 'cool' ? 'heat' : 'cool';
  return { ok: true, state: next };
}

export function insertRadioBatteries(state: TableState): TransitionResult {
  if (state.radioBatteries) {
    return fail(state, 'La radio ya tiene las pilas colocadas.', 'RADIO_BATTERIES_READY');
  }
  const next = cloneState(state);
  next.radioBatteries = true;
  return { ok: true, state: next };
}

export function grabRadio(state: TableState, seat: SeatRole): TransitionResult {
  if (!state.players[seat].connected) {
    return fail(state, 'Asiento vacío.');
  }
  if (state.radioHolder === seat) {
    return { ok: true, state };
  }
  const next = cloneState(state);
  if (state.radioHolder === null) {
    next.radioHolder = seat;
    next.radioRequestBy = null;
    return { ok: true, state: next };
  }
  next.radioRequestBy = seat;
  return { ok: true, state: next };
}

export function releaseRadio(state: TableState, seat: SeatRole): TransitionResult {
  if (state.radioHolder !== seat) {
    return fail(state, 'No tenés la radio abierta.');
  }
  const next = cloneState(state);
  const pending = state.radioRequestBy;
  next.radioHolder = pending && pending !== seat && state.players[pending].connected ? pending : null;
  next.radioRequestBy = null;
  return { ok: true, state: next };
}

export function yieldRadio(state: TableState, seat: SeatRole): TransitionResult {
  return releaseRadio(state, seat);
}

export function declineRadioRequest(state: TableState, seat: SeatRole): TransitionResult {
  if (state.radioHolder !== seat) {
    return fail(state, 'No tenés la radio abierta.');
  }
  const next = cloneState(state);
  next.radioRequestBy = null;
  return { ok: true, state: next };
}

export function toggleRadio(state: TableState, nowMs = Date.now(), seat?: SeatRole): TransitionResult {
  if (seat && state.radioHolder !== seat) {
    return fail(state, 'Abrí la radio primero.', 'RADIO_NOT_HELD');
  }
  if (!state.radioBatteries) {
    return fail(state, 'Colocale las pilas antes de encender la radio.', 'RADIO_NO_BATTERIES');
  }
  const next = cloneState(state);
  const nextOn = !state.radioOn;
  next.radioOn = nextOn;
  next.radioAnchorAt = nextOn ? nowMs : null;
  next.radioTuningMs = nextOn ? RADIO_TURN_ON_TUNING_MS : 0;
  return { ok: true, state: next };
}

export function nextRadioStation(state: TableState, nowMs = Date.now(), seat?: SeatRole): TransitionResult {
  if (seat && state.radioHolder !== seat) {
    return fail(state, 'Abrí la radio primero.', 'RADIO_NOT_HELD');
  }
  if (!state.radioBatteries) {
    return fail(state, 'Colocale las pilas antes de usar la radio.', 'RADIO_NO_BATTERIES');
  }
  if (!state.radioOn) {
    return fail(state, 'Encendé la radio para cambiar de estación.', 'RADIO_OFF');
  }
  const next = cloneState(state);
  next.radioStation = (state.radioStation + 1) % RADIO_STATION_COUNT;
  next.radioAnchorAt = nowMs;
  next.radioTuningMs = RADIO_CHANGE_TUNING_MS;
  return { ok: true, state: next };
}

export function stepRadioVolume(state: TableState, delta: 1 | -1, seat?: SeatRole): TransitionResult {
  if (seat && state.radioHolder !== seat) {
    return fail(state, 'Abrí la radio primero.', 'RADIO_NOT_HELD');
  }
  const nextVolume = Math.min(
    RADIO_MAX_VOLUME,
    Math.max(RADIO_MIN_VOLUME, state.radioVolume + delta * RADIO_VOLUME_STEP)
  );
  if (nextVolume === state.radioVolume) {
    return fail(
      state,
      delta > 0 ? 'Volumen al máximo (100%).' : 'Volumen en silencio (0%).',
      'RADIO_VOLUME_LIMIT'
    );
  }
  const next = cloneState(state);
  next.radioVolume = nextVolume;
  return { ok: true, state: next };
}

export function moveRadioAntenna(state: TableState, randomFn: () => number = Math.random): TableState {
  const candidates: number[] = [];
  for (let i = 0; i < RADIO_ANTENNA_POSE_COUNT; i += 1) {
    if (i !== state.radioAntennaPose) {
      candidates.push(i);
    }
  }
  const raw = randomFn();
  const clamped = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  const chosen = candidates[Math.floor(clamped * candidates.length)] ?? (state.radioAntennaPose + 1) % RADIO_ANTENNA_POSE_COUNT;
  const next = cloneState(state);
  next.radioAntennaPose = chosen;
  return next;
}

export function setSideCat(state: TableState, throwerSeat: SeatRole, variant: number): TableState {
  const next = cloneState(state);
  next.cats[oppositeSeat(throwerSeat)] = variant;
  return next;
}

export interface SeatPaddleVisibility {
  showYes: boolean;
  showNo: boolean;
  effectiveChoice: PaddleChoice | null;
}

export function getSeatPaddleVisibility(
  state: TableState,
  viewerSeat: SeatRole,
  targetSeat: SeatRole
): SeatPaddleVisibility {
  if (!state.players.host.connected || !state.players.guest.connected) {
    return { showYes: false, showNo: false, effectiveChoice: null };
  }

  const choice = state.players[targetSeat].paddle;
  const activeSeat = state.phase === 'passed_answering' && state.paper.answerReady ? state.paper.holderSeat : null;

  if (activeSeat === targetSeat) {
    if (viewerSeat === targetSeat) {
      return { showYes: true, showNo: true, effectiveChoice: choice };
    }
    return {
      showYes: choice === 'yes',
      showNo: choice === 'no',
      effectiveChoice: choice
    };
  }

  if (state.phase === 'round_complete' && targetSeat === state.paper.holderSeat) {
    return {
      showYes: choice === 'yes',
      showNo: choice === 'no',
      effectiveChoice: choice
    };
  }

  return { showYes: false, showNo: false, effectiveChoice: null };
}
