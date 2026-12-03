import type { NoteComposeState, TableState } from '../../../shared/protocol.js';

export type NoteDialogMode = 'write' | 'read';
export type NoteStage = 'envelope' | 'opening' | 'sheet' | 'sending';

export interface NoteEnvelopeMeta {
  badge: string;
  prompt: string;
  ariaLabel: string;
}

export function getNoteTurnKey(state: TableState | null, mode: NoteDialogMode): string | null {
  if (!state) {
    return null;
  }
  if (mode === 'write') {
    if (state.phase !== 'writing_note') {
      return null;
    }
    return `write:${state.round}:${state.starterSeat}`;
  }
  if (state.phase !== 'passed_answering' || !state.paper.authorSeat || !state.paper.holderSeat) {
    return null;
  }
  return `read:${state.round}:${state.paper.authorSeat}:${state.paper.holderSeat}`;
}

export function resolveInitialNoteStage(
  _mode: NoteDialogMode,
  openedTurnKeys: ReadonlySet<string>,
  turnKey: string | null
): NoteStage {
  if (turnKey && openedTurnKeys.has(turnKey)) {
    return 'sheet';
  }
  return 'envelope';
}

export function getNoteEnvelopeMeta(
  mode: NoteDialogMode,
  targetName: string,
  authorName: string
): NoteEnvelopeMeta {
  if (mode === 'write') {
    const cleanTarget = targetName.trim();
    return {
      badge: cleanTarget ? `Para ${cleanTarget}` : 'Para tu rival',
      prompt: 'Clic para abrir el sobre',
      ariaLabel: cleanTarget
        ? `Abrir sobre para escribir nota a ${cleanTarget}`
        : 'Abrir sobre para escribir una nota'
    };
  }
  const cleanAuthor = authorName.trim();
  return {
    badge: cleanAuthor ? `De ${cleanAuthor}` : 'Nota recibida',
    prompt: 'Clic para abrir el sobre',
    ariaLabel: cleanAuthor ? `Abrir sobre con nota de ${cleanAuthor}` : 'Abrir sobre con nota recibida'
  };
}

export function resolveNoteComposeEmission(
  open: boolean,
  mode: NoteDialogMode,
  stage: NoteStage,
  typingActive: boolean,
  draftLength: number
): { mode: NoteComposeState; length: number } {
  if (!open || mode !== 'write' || stage === 'envelope' || stage === 'sending') {
    return { mode: 'idle', length: 0 };
  }
  return {
    mode: typingActive ? 'typing' : 'poised',
    length: Math.max(0, Math.floor(draftLength))
  };
}

export function shouldDismissNoteOnBackdropPointer(
  pressedOutside: boolean,
  releasedOutside: boolean,
  stage: NoteStage
): boolean {
  return pressedOutside && releasedOutside && stage !== 'sending';
}

export function shouldSubmitNoteKeyDown(key: string, shiftKey: boolean, isComposing: boolean): boolean {
  return key === 'Enter' && !shiftKey && !isComposing;
}
