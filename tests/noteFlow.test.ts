import { describe, expect, it } from 'bun:test';
import {
  getNoteEnvelopeMeta,
  getNoteTurnKey,
  resolveInitialNoteStage,
  resolveNoteComposeEmission,
  shouldDismissNoteOnBackdropPointer,
  shouldSubmitNoteKeyDown
} from '../client/src/components/noteFlow.js';
import { createInitialState, joinPlayer, passQuestion } from '../shared/gameMachine.js';

describe('noteFlow', () => {
  it('computes turn keys and starts unopened turns as an envelope before skipping to sheet on reopen', () => {
    let state = joinPlayer(createInitialState(), 'host', 'Fran', 'male', 'mate', 'notes').state;
    state = joinPlayer(state, 'guest', 'Lu', 'female', 'coffee').state;

    const writeKey = getNoteTurnKey(state, 'write');
    expect(writeKey).toBe('write:1:guest');

    const opened = new Set<string>();
    expect(resolveInitialNoteStage('write', opened, writeKey)).toBe('envelope');

    opened.add(writeKey!);
    expect(resolveInitialNoteStage('write', opened, writeKey)).toBe('sheet');

    state = passQuestion(state, 'guest', '¿Sale ese mate?').state;
    const readKey = getNoteTurnKey(state, 'read');
    expect(readKey).toBe('read:1:guest:host');
    expect(resolveInitialNoteStage('read', opened, readKey)).toBe('envelope');

    opened.add(readKey!);
    expect(resolveInitialNoteStage('read', opened, readKey)).toBe('sheet');
  });

  it('returns null turn key when state is missing or mode mismatches phase', () => {
    let guessState = joinPlayer(createInitialState(), 'host', 'Fran', 'male', 'mate', 'guess_who').state;
    guessState = joinPlayer(guessState, 'guest', 'Lu', 'female', 'coffee').state;

    expect(getNoteTurnKey(null, 'write')).toBeNull();
    expect(getNoteTurnKey(guessState, 'write')).toBeNull();
    expect(getNoteTurnKey(guessState, 'read')).toBeNull();

    let noteState = joinPlayer(createInitialState(), 'host', 'Fran', 'male', 'mate', 'notes').state;
    noteState = joinPlayer(noteState, 'guest', 'Lu', 'female', 'coffee').state;
    expect(getNoteTurnKey(noteState, 'read')).toBeNull();
    expect(getNoteTurnKey(noteState, 'write')).toBe('write:1:guest');
  });

  it('builds localized envelope labels for writing and reading', () => {
    expect(getNoteEnvelopeMeta('write', 'Fran', 'Lu')).toEqual({
      badge: 'Para Fran',
      prompt: 'Clic para abrir el sobre',
      ariaLabel: 'Abrir sobre para escribir nota a Fran'
    });

    expect(getNoteEnvelopeMeta('read', 'Fran', 'Lu')).toEqual({
      badge: 'De Lu',
      prompt: 'Clic para abrir el sobre',
      ariaLabel: 'Abrir sobre con nota de Lu'
    });

    expect(getNoteEnvelopeMeta('write', '', '')).toEqual({
      badge: 'Para tu rival',
      prompt: 'Clic para abrir el sobre',
      ariaLabel: 'Abrir sobre para escribir una nota'
    });
  });

  it('keeps rival compose state idle until the writer opens the envelope', () => {
    expect(resolveNoteComposeEmission(false, 'write', 'envelope', false, 12)).toEqual({ mode: 'idle', length: 0 });
    expect(resolveNoteComposeEmission(true, 'write', 'envelope', false, 12)).toEqual({ mode: 'idle', length: 0 });
    expect(resolveNoteComposeEmission(true, 'write', 'opening', false, 12)).toEqual({ mode: 'poised', length: 12 });
    expect(resolveNoteComposeEmission(true, 'write', 'sheet', false, 12)).toEqual({ mode: 'poised', length: 12 });
    expect(resolveNoteComposeEmission(true, 'write', 'sheet', true, 12)).toEqual({ mode: 'typing', length: 12 });
    expect(resolveNoteComposeEmission(true, 'write', 'sending', true, 12)).toEqual({ mode: 'idle', length: 0 });
    expect(resolveNoteComposeEmission(true, 'read', 'sheet', true, 12)).toEqual({ mode: 'idle', length: 0 });
  });

  it('requires both pointerdown and pointerup outside the sheet and blocks dismiss while sending', () => {
    expect(shouldDismissNoteOnBackdropPointer(true, true, 'envelope')).toBe(true);
    expect(shouldDismissNoteOnBackdropPointer(true, true, 'sheet')).toBe(true);
    expect(shouldDismissNoteOnBackdropPointer(false, true, 'sheet')).toBe(false);
    expect(shouldDismissNoteOnBackdropPointer(true, false, 'sheet')).toBe(false);
    expect(shouldDismissNoteOnBackdropPointer(true, true, 'sending')).toBe(false);
  });

  it('submits on plain Enter unless Shift or IME composition is active', () => {
    expect(shouldSubmitNoteKeyDown('Enter', false, false)).toBe(true);
    expect(shouldSubmitNoteKeyDown('Enter', true, false)).toBe(false);
    expect(shouldSubmitNoteKeyDown('Enter', false, true)).toBe(false);
    expect(shouldSubmitNoteKeyDown('a', false, false)).toBe(false);
  });
});
