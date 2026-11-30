export type ArmStyle = 'male' | 'female';
export type DrinkChoice = 'coffee' | 'mate';
export type MateStage = 'empty' | 'dry_yerba' | 'ready' | 'washed';
export type NoteComposeState = 'idle' | 'poised' | 'typing';
export type PaddleChoice = 'yes' | 'no';
export type SeatRole = 'host' | 'guest';
export type CoffeeLevel = 0 | 1 | 2 | 3;
export type TurnPhase =
  | 'waiting_peer'
  | 'answering'
  | 'deciding_pass'
  | 'passed_answering'
  | 'round_complete';

export type PropType =
  | 'lamp'
  | 'mug_sip'
  | 'mug_refill'
  | 'bell'
  | 'mate_yerba'
  | 'mate_cebar'
  | 'mate_sip'
  | 'mate_empty';
export type GestureType =
  | 'tap_wood'
  | 'wiggle_fingers'
  | 'wave'
  | 'clap'
  | 'high_five'
  | 'heart'
  | 'shrug';

export const CAT_VARIANT_COUNT = 13;

export interface PlayerProfile {
  seat: SeatRole;
  nickname: string;
  armStyle: ArmStyle | null;
  drinkStyle: DrinkChoice;
  connected: boolean;
  paddle: PaddleChoice | null;
  noteCompose: NoteComposeState;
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
}

export interface TableState {
  phase: TurnPhase;
  round: number;
  starterSeat: SeatRole;
  activeSeat: SeatRole;
  lampOn: boolean;
  cats: Record<SeatRole, number | null>;
  paper: PaperState;
  players: Record<SeatRole, PlayerProfile>;
}

export type ClientMessage =
  | {
      type: 'hello';
      nickname: string;
      armStyle: ArmStyle;
      drinkStyle?: DrinkChoice;
      sessionToken?: string;
    }
  | { type: 'turn:paddle'; choice: PaddleChoice }
  | { type: 'turn:pass'; noteText: string }
  | { type: 'turn:next_round' }
  | { type: 'paper:writing'; mode: NoteComposeState }
  | { type: 'paper:close' }
  | { type: 'table:prop'; prop: 'lamp' | 'bell' }
  | { type: 'mug:sip' }
  | { type: 'yerba:pour' }
  | { type: 'termo:cebar' }
  | { type: 'mate:sip' }
  | { type: 'table:gesture'; gesture: GestureType }
  | { type: 'table:throw_cat' }
  | { type: 'table:pet_cat'; targetSeat?: SeatRole };

export type ServerMessage =
  | {
      type: 'lobby_info';
      suggestedSeat: SeatRole | null;
      radminIp: string;
      state: TableState;
    }
  | {
      type: 'welcome';
      seat: SeatRole;
      sessionToken: string;
      radminIp: string;
      state: TableState;
    }
  | { type: 'state'; state: TableState }
  | {
      type: 'fx';
      actorSeat: SeatRole;
      kind: 'prop' | 'gesture' | 'cat';
      key: PropType | GestureType | 'throw_cat' | 'pet_cat' | 'high_five_hit';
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
    value === 'heart' ||
    value === 'shrug'
  );
}
