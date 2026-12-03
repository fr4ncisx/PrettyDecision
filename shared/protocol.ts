export type ArmStyle = 'male' | 'female';
export type AcMode = 'cool' | 'heat';
export type DrinkChoice = 'coffee' | 'mate';
export type GameStartMode = 'guess_who' | 'notes';
export type MateStage = 'empty' | 'dry_yerba' | 'ready' | 'washed';
export type NoteComposeState = 'idle' | 'poised' | 'typing';
export type PaddleChoice = 'yes' | 'no';
export type SeatRole = 'host' | 'guest';
export type CoffeeLevel = 0 | 1 | 2 | 3;
export type TurnPhase =
  | 'waiting_peer'
  | 'guess_who'
  | 'guess_who_answer'
  | 'guess_who_discard'
  | 'guess_who_complete'
  | 'writing_note'
  | 'passed_answering'
  | 'round_complete';
export type GuessWhoCharacterId =
  | 'ana'
  | 'beto'
  | 'cami'
  | 'dario'
  | 'eli'
  | 'fede'
  | 'gabi'
  | 'hugo'
  | 'ines'
  | 'joaquin'
  | 'kari'
  | 'leo'
  | 'maia'
  | 'nico'
  | 'olivia'
  | 'pablo'
  | 'renata'
  | 'santi'
  | 'tere'
  | 'ulises'
  | 'vico' | 'alma' | 'bruno' | 'delfi' | 'enzo' | 'flor' | 'gonza' | 'iris' | 'juan' | 'lola';
export type GuessWhoTrait =
  | 'glasses'
  | 'beard'
  | 'hat'
  | 'long_hair'
  | 'red_hair'
  | 'earrings'
  | 'red_outfit'
  | 'blue_hoodie'
  | 'moustache';
export type GuessWhoHistoryEntry =
  | { type: 'question'; actorSeat: SeatRole; responderSeat: SeatRole; trait: GuessWhoTrait; answer: boolean }
  | { type: 'guess'; actorSeat: SeatRole; characterId: GuessWhoCharacterId; correct: boolean };
export interface GuessWhoPrivateState {
  secretCharacterId: GuessWhoCharacterId;
}

export type PropType =
  | 'lamp'
  | 'mug_sip'
  | 'mug_refill'
  | 'bell'
  | 'mate_yerba'
  | 'mate_cebar'
  | 'mate_sip'
  | 'mate_empty'
  | 'drink_switch'
  | 'remote'
  | 'ac_grab'
  | 'ac_release'
  | 'ac_power'
  | 'ac_temp'
  | 'ac_mode'
  | 'radio_batteries'
  | 'radio'
  | 'radio_tune'
  | 'radio_volume'
  | 'radio_antenna';
export type GestureType =
  | 'tap_wood'
  | 'wiggle_fingers'
  | 'wave'
  | 'clap'
  | 'high_five'
  | 'thumbs_up'
  | 'heart'
  | 'shrug';

export const CAT_VARIANT_COUNT = 13;
export const RADIO_STATION_COUNT = 12;
export const RADIO_TURN_ON_TUNING_MS = 2400;
export const RADIO_CHANGE_TUNING_MS = 1100;
export const RADIO_MIN_VOLUME = 0;
export const RADIO_MAX_VOLUME = 100;
export const RADIO_VOLUME_STEP = 5;
export const RADIO_DEFAULT_VOLUME = 70;
export const RADIO_ANTENNA_POSE_COUNT = 6;
export const AC_MIN_TEMP = 16;
export const AC_MAX_TEMP = 30;
export const AC_DEFAULT_TEMP = 24;

export interface PlayerProfile {
  seat: SeatRole;
  nickname: string;
  armStyle: ArmStyle | null;
  drinkStyle: DrinkChoice;
  connected: boolean;
  paddle: PaddleChoice | null;
  noteCompose: NoteComposeState;
  noteDraftLength: number;
  coffeeLevel: CoffeeLevel;
  coffeeRefilling: boolean;
  mateStage: MateStage;
  mateWaterLevel: CoffeeLevel;
  mateCebadas: number;
  mateCebando: boolean;
}

export interface PaperState {
  authorSeat: SeatRole | null;
  holderSeat: SeatRole | null;
  questionText: string | null;
  revealedText: string | null;
  answerReady: boolean;
}

export interface GuessWhoState {
  lowered: Record<SeatRole, GuessWhoCharacterId[]>;
  discardBaseline: GuessWhoCharacterId[];
  history: GuessWhoHistoryEntry[];
  pendingQuestion: { actorSeat: SeatRole; trait: GuessWhoTrait } | null;
  winnerSeat: SeatRole | null;
  revealedCharacters: Record<SeatRole, GuessWhoCharacterId> | null;
}

export interface TableState {
  phase: TurnPhase;
  round: number;
  gameStartMode: GameStartMode;
  starterSeat: SeatRole;
  activeSeat: SeatRole;
  lampOn: boolean;
  ambientLightOn: boolean;
  acOn: boolean;
  acTemp: number;
  acMode: AcMode;
  acRemoteHolder: SeatRole | null;
  radioBatteries: boolean;
  radioOn: boolean;
  radioStation: number;
  radioAnchorAt: number | null;
  radioTuningMs: number;
  radioVolume: number;
  radioAntennaPose: number;
  radioHolder: SeatRole | null;
  radioRequestBy: SeatRole | null;
  cats: Record<SeatRole, number | null>;
  guessWho: GuessWhoState;
  paper: PaperState;
  players: Record<SeatRole, PlayerProfile>;
}

export type ClientMessage =
  | {
      type: 'hello';
      nickname: string;
      armStyle: ArmStyle;
      drinkStyle?: DrinkChoice;
      gameMode?: GameStartMode;
      sessionToken?: string;
    }
  | { type: 'turn:paddle'; choice: PaddleChoice }
  | { type: 'turn:pass'; noteText: string }
  | { type: 'turn:next_round' }
  | { type: 'guess_who:ask'; trait: GuessWhoTrait }
  | { type: 'guess_who:answer'; answer: boolean }
  | { type: 'guess_who:guess'; characterId: GuessWhoCharacterId }
  | { type: 'guess_who:continue'; mode?: GameStartMode }
  | { type: 'guess_who:toggle'; characterId: GuessWhoCharacterId }
  | { type: 'guess_who:end_discard' }
  | { type: 'paper:writing'; mode: NoteComposeState; length?: number }
  | { type: 'paper:ready_to_answer' }
  | {
      type: 'table:prop';
      prop: 'lamp' | 'bell' | 'remote' | 'radio_batteries' | 'radio' | 'radio_tune' | 'radio_antenna';
    }
  | { type: 'radio:volume'; delta: 1 | -1 }
  | { type: 'radio:grab' }
  | { type: 'radio:release' }
  | { type: 'radio:yield' }
  | { type: 'radio:decline_request' }
  | { type: 'ac:grab' }
  | { type: 'ac:release' }
  | { type: 'ac:power' }
  | { type: 'ac:temp'; delta: 1 | -1 }
  | { type: 'ac:mode' }
  | { type: 'mug:sip' }
  | { type: 'yerba:pour' }
  | { type: 'termo:cebar' }
  | { type: 'mate:sip' }
  | { type: 'drink:switch' }
  | { type: 'table:gesture'; gesture: GestureType }
  | { type: 'table:heart_release' }
  | { type: 'table:throw_cat' }
  | { type: 'table:pet_cat'; targetSeat?: SeatRole };

export type FxEventKey =
  | PropType
  | GestureType
  | 'throw_cat'
  | 'pet_cat'
  | 'high_five_hit'
  | 'heart_release';

export type ServerMessage =
  | {
      type: 'lobby_info';
      suggestedSeat: SeatRole | null;
      radminIp: string;
      serverNow?: number;
      state: TableState;
    }
  | {
      type: 'welcome';
      seat: SeatRole;
      sessionToken: string;
      radminIp: string;
      serverNow?: number;
      state: TableState;
    }
  | { type: 'state'; serverNow?: number; state: TableState }
  | { type: 'guess_who:private_state'; state: GuessWhoPrivateState }
  | {
      type: 'fx';
      actorSeat: SeatRole;
      kind: 'prop' | 'gesture' | 'cat';
      key: FxEventKey;
      variant?: number;
      targetSeat?: SeatRole;
    }
  | { type: 'error'; code: string; message: string };

export const MAX_NICKNAME_LENGTH = 16;
export const MIN_NICKNAME_LENGTH = 2;
export const MAX_NOTE_LENGTH = 160;

export function stripControlChars(input: string, allowNewline: boolean): string {
  let result = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    if (allowNewline && code === 10) {
      result += ' ';
      continue;
    }
    if (code < 32 || code === 127) {
      continue;
    }
    result += ch;
  }
  return result;
}

export function sanitizeNickname(raw: string): string {
  const cleaned = stripControlChars(raw, false).trim().replaceAll(/\s+/g, ' ');
  return Array.from(cleaned).slice(0, MAX_NICKNAME_LENGTH).join('');
}

export function sanitizeNoteText(raw: string): string {
  const cleaned = stripControlChars(raw, true).trim().replaceAll(/\s+/g, ' ');
  return Array.from(cleaned).slice(0, MAX_NOTE_LENGTH).join('');
}

export function isValidArmStyle(value: unknown): value is ArmStyle {
  return value === 'male' || value === 'female';
}

export function isValidSeatRole(value: unknown): value is SeatRole {
  return value === 'host' || value === 'guest';
}

export function isValidDrinkChoice(value: unknown): value is DrinkChoice {
  return value === 'coffee' || value === 'mate';
}

export function isValidGameStartMode(value: unknown): value is GameStartMode {
  return value === 'guess_who' || value === 'notes';
}

export function isValidPaddleChoice(value: unknown): value is PaddleChoice {
  return value === 'yes' || value === 'no';
}

export function isValidGestureType(value: unknown): value is GestureType {
  return (
    value === 'tap_wood' ||
    value === 'wiggle_fingers' ||
    value === 'wave' ||
    value === 'clap' ||
    value === 'high_five' ||
    value === 'thumbs_up' ||
    value === 'heart' ||
    value === 'shrug'
  );
}
