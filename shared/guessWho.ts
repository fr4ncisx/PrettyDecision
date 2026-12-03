import type {
  GuessWhoCharacterId,
  GuessWhoHistoryEntry,
  GuessWhoState,
  GuessWhoTrait,
  SeatRole
} from './protocol.js';

export interface GuessWhoCharacter {
  id: GuessWhoCharacterId;
  name: string;
  traits: Record<GuessWhoTrait, boolean>;
}

export const GUESS_WHO_TRAITS: ReadonlyArray<{ id: GuessWhoTrait; label: string }> = [
  { id: 'glasses', label: '¿Usa anteojos?' },
  { id: 'beard', label: '¿Tiene barba?' },
  { id: 'hat', label: '¿Lleva gorra?' },
  { id: 'long_hair', label: '¿Tiene el pelo largo?' },
  { id: 'red_hair', label: '¿Tiene el pelo rojizo?' },
  { id: 'earrings', label: '¿Usa aros?' },
  { id: 'red_outfit', label: '¿Viste de rojo?' },
  { id: 'blue_hoodie', label: '¿Lleva buzo azul?' },
  { id: 'moustache', label: '¿Tiene bigote sin barba?' }
];

export const GUESS_WHO_CHARACTERS: ReadonlyArray<GuessWhoCharacter> = [
  {
    id: 'ana', name: 'Ana',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: false, beard: false, hat: false, long_hair: true, red_hair: false }
  },
  {
    id: 'beto', name: 'Beto',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: true, beard: false, hat: false, long_hair: false, red_hair: false }
  },
  {
    id: 'cami', name: 'Cami',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: false, beard: false, hat: true, long_hair: true, red_hair: false }
  },
  {
    id: 'dario', name: 'Dario',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: false, beard: false, hat: false, long_hair: false, red_hair: true }
  },
  {
    id: 'eli', name: 'Eli',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: true, beard: false, hat: false, long_hair: true, red_hair: false }
  },
  {
    id: 'fede', name: 'Fede',
    traits: { earrings: false, red_outfit: false, blue_hoodie: true, moustache: false, glasses: false, beard: true, hat: true, long_hair: false, red_hair: false }
  },
  {
    id: 'gabi', name: 'Gabi',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: true, beard: false, hat: true, long_hair: true, red_hair: true }
  },
  {
    id: 'hugo', name: 'Hugo',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: false, beard: true, hat: false, long_hair: false, red_hair: false }
  },
  {
    id: 'ines', name: 'Inés',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: true, beard: false, hat: true, long_hair: false, red_hair: false }
  },
  {
    id: 'joaquin', name: 'Joaquín',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: false, beard: false, hat: true, long_hair: false, red_hair: true }
  },
  {
    id: 'kari', name: 'Kari',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: true, beard: false, hat: true, long_hair: true, red_hair: false }
  },
  {
    id: 'leo', name: 'Leo',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: true, beard: true, hat: true, long_hair: false, red_hair: true }
  },
  {
    id: 'maia', name: 'Maia',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: true, beard: false, hat: false, long_hair: true, red_hair: true }
  },
  {
    id: 'nico', name: 'Nico',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: false, beard: false, hat: false, long_hair: false, red_hair: false }
  },
  {
    id: 'olivia', name: 'Olivia',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: false, beard: false, hat: true, long_hair: false, red_hair: false }
  },
  {
    id: 'pablo', name: 'Pablo',
    traits: { earrings: false, red_outfit: true, blue_hoodie: false, moustache: false, glasses: true, beard: true, hat: false, long_hair: false, red_hair: false }
  },
  {
    id: 'renata', name: 'Renata',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: true, beard: false, hat: false, long_hair: false, red_hair: true }
  },
  {
    id: 'santi', name: 'Santi',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: true, beard: false, hat: true, long_hair: false, red_hair: true }
  },
  {
    id: 'tere', name: 'Tere',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: false, beard: false, hat: true, long_hair: true, red_hair: true }
  },
  {
    id: 'ulises', name: 'Ulises',
    traits: { earrings: false, red_outfit: false, blue_hoodie: false, moustache: false, glasses: false, beard: true, hat: false, long_hair: false, red_hair: true }
  },
  { id: 'vico', name: 'Vico', traits: { glasses: true, beard: false, hat: false, long_hair: false, red_hair: false, earrings: false, red_outfit: true, blue_hoodie: false, moustache: false } },
  { id: 'alma', name: 'Alma', traits: { glasses: false, beard: false, hat: false, long_hair: true, red_hair: false, earrings: true, red_outfit: true, blue_hoodie: false, moustache: false } },
  { id: 'bruno', name: 'Bruno', traits: { glasses: false, beard: false, hat: false, long_hair: false, red_hair: false, earrings: false, red_outfit: false, blue_hoodie: true, moustache: true } },
  { id: 'delfi', name: 'Delfi', traits: { glasses: false, beard: false, hat: false, long_hair: false, red_hair: false, earrings: true, red_outfit: true, blue_hoodie: false, moustache: false } },
  { id: 'enzo', name: 'Enzo', traits: { glasses: true, beard: false, hat: false, long_hair: false, red_hair: false, earrings: false, red_outfit: true, blue_hoodie: false, moustache: true } },
  { id: 'flor', name: 'Flor', traits: { glasses: false, beard: false, hat: true, long_hair: true, red_hair: false, earrings: true, red_outfit: false, blue_hoodie: true, moustache: false } },
  { id: 'gonza', name: 'Gonza', traits: { glasses: true, beard: true, hat: false, long_hair: false, red_hair: false, earrings: false, red_outfit: false, blue_hoodie: true, moustache: false } },
  { id: 'iris', name: 'Iris', traits: { glasses: true, beard: false, hat: false, long_hair: false, red_hair: true, earrings: true, red_outfit: true, blue_hoodie: false, moustache: false } },
  { id: 'juan', name: 'Juan', traits: { glasses: false, beard: false, hat: true, long_hair: false, red_hair: false, earrings: false, red_outfit: true, blue_hoodie: false, moustache: true } },
  { id: 'lola', name: 'Lola', traits: { glasses: false, beard: false, hat: false, long_hair: true, red_hair: false, earrings: true, red_outfit: false, blue_hoodie: true, moustache: false } }
];

export function isValidGuessWhoTrait(value: unknown): value is GuessWhoTrait {
  return GUESS_WHO_TRAITS.some((trait) => trait.id === value);
}

export function isValidGuessWhoCharacterId(value: unknown): value is GuessWhoCharacterId {
  return GUESS_WHO_CHARACTERS.some((character) => character.id === value);
}

export function getGuessWhoCharacter(characterId: GuessWhoCharacterId): GuessWhoCharacter {
  const found = GUESS_WHO_CHARACTERS.find((character) => character.id === characterId);
  if (!found) {
    throw new Error(`Personaje desconocido: ${characterId}`);
  }
  return found;
}

function extractGuessWhoClues(history: GuessWhoHistoryEntry[], viewerSeat: SeatRole) {
  const answers = history.filter(
    (event): event is Extract<GuessWhoHistoryEntry, { type: 'question' }> =>
      event.type === 'question' && event.actorSeat === viewerSeat
  );
  const wrongGuesses = new Set(
    history.flatMap((event) =>
      event.type === 'guess' && event.actorSeat === viewerSeat && !event.correct ? [event.characterId] : []
    )
  );
  return { answers, wrongGuesses };
}

function matchesGuessWhoHistory(
  character: GuessWhoCharacter,
  answers: Array<Extract<GuessWhoHistoryEntry, { type: 'question' }>>,
  wrongGuesses: Set<GuessWhoCharacterId>
): boolean {
  return (
    !wrongGuesses.has(character.id) &&
    answers.every((answer) => character.traits[answer.trait] === answer.answer)
  );
}

export function filterGuessWhoCandidates(
  history: GuessWhoHistoryEntry[],
  viewerSeat: SeatRole,
  ownSecretCharacterId?: GuessWhoCharacterId
): GuessWhoCharacter[] {
  const { answers, wrongGuesses } = extractGuessWhoClues(history, viewerSeat);
  return GUESS_WHO_CHARACTERS.filter(
    (character) => character.id !== ownSecretCharacterId && matchesGuessWhoHistory(character, answers, wrongGuesses)
  );
}

export function getPendingGuessWhoDiscardIds(
  guessWho: GuessWhoState,
  viewerSeat: SeatRole
): GuessWhoCharacterId[] {
  const { answers, wrongGuesses } = extractGuessWhoClues(guessWho.history, viewerSeat);
  const lowered = new Set(guessWho.lowered[viewerSeat]);
  return GUESS_WHO_CHARACTERS.filter(
    (character) => !lowered.has(character.id) && !matchesGuessWhoHistory(character, answers, wrongGuesses)
  ).map((character) => character.id);
}

export function getAvailableGuessWhoTraits(
  history: GuessWhoHistoryEntry[],
  viewerSeat: SeatRole
): ReadonlyArray<{ id: GuessWhoTrait; label: string }> {
  const askedTraits = new Set(
    history.flatMap((entry) =>
      entry.type === 'question' && entry.actorSeat === viewerSeat ? [entry.trait] : []
    )
  );
  return GUESS_WHO_TRAITS.filter(({ id }) => !askedTraits.has(id));
}

export function guessWhoTraitLabel(trait: GuessWhoTrait): string {
  const found = GUESS_WHO_TRAITS.find((item) => item.id === trait);
  if (!found) {
    throw new Error(`Rasgo desconocido: ${trait}`);
  }
  return found.label;
}
