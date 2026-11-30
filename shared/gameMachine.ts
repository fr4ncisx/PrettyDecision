import {
  MIN_NICKNAME_LENGTH,
  sanitizeNickname,
  sanitizeNoteText,
  type ArmStyle,
  type CoffeeLevel,
  type DrinkChoice,
  type NoteComposeState,
  type PaddleChoice,
  type SeatRole,
  type TableState
} from './protocol.js';

export interface TransitionResult {
  ok: boolean;
  state: TableState;
  error?: string;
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

export function createInitialState(): TableState {
  return {
    phase: 'waiting_peer',
    round: 1,
    starterSeat: 'guest',
    activeSeat: 'guest',
    lampOn: true,
    cats: { host: null, guest: null },
    paper: {
      authorSeat: null,
      holderSeat: null,
      questionText: null,
      revealedText: null
    },
    players: {
      host: {
        seat: 'host',
        nickname: '',
        armStyle: null,
        drinkStyle: 'coffee',
        connected: false,
        paddle: null,
        noteCompose: 'idle',
        coffeeLevel: 3,
        coffeeRefilling: false,
        mateStage: 'empty',
        mateWaterLevel: 0,
        mateCebadas: 0,
        mateCebando: false
      },
      guest: {
        seat: 'guest',
        nickname: '',
        armStyle: null,
        drinkStyle: 'coffee',
        connected: false,
        paddle: null,
        noteCompose: 'idle',
        coffeeLevel: 3,
        coffeeRefilling: false,
        mateStage: 'empty',
        mateWaterLevel: 0,
        mateCebadas: 0,
        mateCebando: false
      }
    }
  };
}

export function cloneState(state: TableState): TableState {
  return {
    ...state,
    cats: { ...state.cats },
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
  const seats: SeatRole[] = ['host', 'guest'];
  for (const s of seats) {
    if (s === selfSeat) {
      continue;
    }
    if (state.players[s].connected && state.players[s].armStyle) {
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
  drinkStyle: DrinkChoice = 'coffee'
): TransitionResult {
  const nickname = sanitizeNickname(rawNickname);
  if (nickname.length < MIN_NICKNAME_LENGTH) {
    return {
      ok: false,
      state,
      error: `Usá al menos ${MIN_NICKNAME_LENGTH} caracteres.`
    };
  }

  const other = oppositeSeat(seat);
  const otherPlayer = state.players[other];
  if (otherPlayer.connected && otherPlayer.armStyle === armStyle) {
    return {
      ok: false,
      state,
      error: 'Ese género ya está ocupado.'
    };
  }

  const next = cloneState(state);
  next.players[seat] = {
    seat,
    nickname,
    armStyle,
    drinkStyle,
    connected: true,
    paddle: null,
    noteCompose: 'idle',
    coffeeLevel: 3,
    coffeeRefilling: false,
    mateStage: 'empty',
    mateWaterLevel: 0,
    mateCebadas: 0,
    mateCebando: false
  };

  if (next.phase === 'waiting_peer' && areBothPlayersReady(next)) {
    const firstResponderSeat: SeatRole =
      next.players.host.armStyle === 'female' ? 'host' : 'guest';
    next.round = 1;
    next.starterSeat = firstResponderSeat;
    next.activeSeat = firstResponderSeat;
    next.phase = 'answering';
  }

  return { ok: true, state: next };
}

export function vacateSeat(state: TableState, seat: SeatRole): TableState {
  const next = cloneState(state);
  const other = oppositeSeat(seat);

  next.players[seat] = {
    seat,
    nickname: '',
    armStyle: null,
    drinkStyle: 'coffee',
    connected: false,
    paddle: null,
    noteCompose: 'idle',
    coffeeLevel: 3,
    coffeeRefilling: false,
    mateStage: 'empty',
    mateWaterLevel: 0,
    mateCebadas: 0,
    mateCebando: false
  };

  next.players[other].paddle = null;
  next.players[other].noteCompose = 'idle';

  next.phase = 'waiting_peer';
  next.round = 1;
  next.cats = { host: null, guest: null };
  next.paper = {
    authorSeat: null,
    holderSeat: null,
    questionText: null,
    revealedText: null
  };

  return next;
}

export function selectPaddle(
  state: TableState,
  seat: SeatRole,
  choice: PaddleChoice
): TransitionResult {
  if (!areBothPlayersReady(state)) {
    return {
      ok: false,
      state,
      error: 'Esperá al otro jugador.'
    };
  }

  const canStarterAnswer =
    (state.phase === 'answering' || state.phase === 'deciding_pass') &&
    seat === state.starterSeat;
  const canReceiverAnswer =
    state.phase === 'passed_answering' && seat === state.paper.holderSeat;

  if (!canStarterAnswer && !canReceiverAnswer) {
    return {
      ok: false,
      state,
      error: 'Esperá tu turno.'
    };
  }

  const next = cloneState(state);
  next.players[seat].paddle = choice;
  if (next.phase === 'answering') {
    next.phase = 'deciding_pass';
  }

  return { ok: true, state: next };
}

export function passQuestion(
  state: TableState,
  seat: SeatRole,
  rawNoteText = ''
): TransitionResult {
  if (!areBothPlayersReady(state)) {
    return {
      ok: false,
      state,
      error: 'Esperá al otro jugador.'
    };
  }

  if (state.phase !== 'deciding_pass' || seat !== state.starterSeat) {
    return {
      ok: false,
      state,
      error: 'Elegí SÍ o NO primero.'
    };
  }

  if (state.players[seat].paddle === null) {
    return {
      ok: false,
      state,
      error: 'Elegí SÍ o NO primero.'
    };
  }

  const cleanNote = sanitizeNoteText(rawNoteText);
  if (cleanNote.length === 0) {
    return {
      ok: false,
      state,
      error: 'Escribí la pregunta antes de pasarla.'
    };
  }

  const receiver = oppositeSeat(state.starterSeat);
  const next = cloneState(state);
  next.phase = 'passed_answering';
  next.activeSeat = receiver;
  next.players[seat].noteCompose = 'idle';
  next.paper = {
    authorSeat: seat,
    holderSeat: receiver,
    questionText: cleanNote,
    revealedText: null
  };

  return { ok: true, state: next };
}

export function setWritingStatus(
  state: TableState,
  seat: SeatRole,
  mode: NoteComposeState
): TransitionResult {
  if (state.phase !== 'deciding_pass' || seat !== state.starterSeat) {
    return {
      ok: false,
      state,
      error: 'No podés escribir la pregunta ahora.'
    };
  }

  const next = cloneState(state);
  next.players[seat].noteCompose = mode;
  return { ok: true, state: next };
}

export function closePassedTurn(state: TableState, seat: SeatRole): TransitionResult {
  if (state.phase !== 'passed_answering' || seat !== state.paper.holderSeat) {
    return {
      ok: false,
      state,
      error: 'No tenés el papel ahora.'
    };
  }

  if (state.players[seat].paddle === null) {
    return {
      ok: false,
      state,
      error: 'Elegí SÍ o NO primero.'
    };
  }

  const next = cloneState(state);
  next.players[seat].noteCompose = 'idle';
  next.paper = {
    authorSeat: state.paper.authorSeat,
    holderSeat: seat,
    questionText: state.paper.questionText,
    revealedText: state.paper.questionText
  };
  next.phase = 'round_complete';
  return { ok: true, state: next };
}

export function nextRound(state: TableState, seat: SeatRole): TransitionResult {
  if (!areBothPlayersReady(state)) {
    return {
      ok: false,
      state,
      error: 'Esperá al otro jugador.'
    };
  }

  const starterClosingDirect =
    state.phase === 'deciding_pass' &&
    seat === state.starterSeat &&
    state.players[seat].paddle !== null;
  const closingCompleted = state.phase === 'round_complete';

  if (!starterClosingDirect && !closingCompleted) {
    return {
      ok: false,
      state,
      error: 'Completá el turno antes de avanzar.'
    };
  }

  const nextStarter = oppositeSeat(state.starterSeat);
  const next = cloneState(state);
  next.round += 1;
  next.starterSeat = nextStarter;
  next.activeSeat = nextStarter;
  next.phase = 'answering';
  next.paper = {
    authorSeat: null,
    holderSeat: null,
    questionText: null,
    revealedText: null
  };
  next.players.host.paddle = null;
  next.players.host.noteCompose = 'idle';
  next.players.guest.paddle = null;
  next.players.guest.noteCompose = 'idle';

  return { ok: true, state: next };
}

export function sipOrStartRefill(state: TableState, seat: SeatRole): CoffeeTransitionResult {
  const player = state.players[seat];
  if (!player.connected) {
    return { ok: false, state, error: 'Asiento vacío.' };
  }
  if (player.drinkStyle !== 'coffee') {
    return { ok: false, state, error: 'Tu bebida en esta partida es mate.' };
  }
  if (player.coffeeRefilling) {
    return { ok: false, state, error: 'La taza se está llenando.' };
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
  const player = state.players[seat];
  if (!player.connected) {
    return { ok: false, state, error: 'Asiento vacío.' };
  }
  if (player.drinkStyle !== 'mate') {
    return { ok: false, state, error: 'Tu bebida en esta partida es café.' };
  }
  if (player.mateStage === 'washed') {
    return { ok: false, state, error: 'Vaciá primero el mate lavado haciéndole clic.' };
  }
  if (player.mateStage !== 'empty') {
    return { ok: false, state, error: 'El mate ya tiene yerba.' };
  }

  const next = cloneState(state);
  next.players[seat].mateStage = 'dry_yerba';
  next.players[seat].mateWaterLevel = 0;
  next.players[seat].mateCebadas = 0;
  return { ok: true, state: next };
}

export function startCebarMate(state: TableState, seat: SeatRole): TransitionResult {
  const player = state.players[seat];
  if (!player.connected) {
    return { ok: false, state, error: 'Asiento vacío.' };
  }
  if (player.drinkStyle !== 'mate') {
    return { ok: false, state, error: 'Tu bebida en esta partida es café.' };
  }
  if (player.mateStage === 'empty') {
    return { ok: false, state, error: 'Poné la yerba primero.' };
  }
  if (player.mateStage === 'washed') {
    return { ok: false, state, error: 'El mate está lavado. Clickeá el mate para cambiar la yerba.' };
  }
  if (player.mateCebando) {
    return { ok: false, state, error: 'Ya se está cebando el mate.' };
  }
  if (player.mateWaterLevel >= 3) {
    return { ok: false, state, error: 'El mate ya está lleno.' };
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
  const player = state.players[seat];
  if (!player.connected) {
    return { ok: false, state, error: 'Asiento vacío.' };
  }
  if (player.drinkStyle !== 'mate') {
    return { ok: false, state, error: 'Tu bebida en esta partida es café.' };
  }
  if (player.mateStage === 'empty') {
    return { ok: false, state, error: 'El mate está vacío, poné yerba primero.' };
  }
  if (player.mateCebando) {
    return { ok: false, state, error: 'Esperá a que termine de cebarse.' };
  }
  if (player.mateStage === 'washed') {
    const next = cloneState(state);
    next.players[seat].mateStage = 'empty';
    next.players[seat].mateWaterLevel = 0;
    next.players[seat].mateCebadas = 0;
    return { ok: true, state: next, mode: 'emptied' };
  }
  if (player.mateWaterLevel <= 0) {
    return { ok: false, state, error: 'Se acabó el agua, cebalo con el termo.' };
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

export function toggleLamp(state: TableState): TableState {
  const next = cloneState(state);
  next.lampOn = !state.lampOn;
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
  const activeSeat =
    state.phase === 'passed_answering'
      ? state.paper.holderSeat
      : state.phase === 'answering' || state.phase === 'deciding_pass'
        ? state.starterSeat
        : null;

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
