import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { MAX_NOTE_LENGTH, sanitizeNoteText, type NoteComposeState } from '../../../shared/protocol.js';

const TYPING_IDLE_MS = 550;

interface NoteDialogProps {
  open: boolean;
  mode: 'write' | 'read';
  draft: string;
  readText: string;
  authorName: string;
  onDraftChange: (value: string) => void;
  onCloseModal: () => void;
  onWritingChange: (mode: NoteComposeState) => void;
  onSubmitQuestion: (noteText: string) => void;
}

export function NoteDialog({
  open,
  mode,
  draft,
  readText,
  authorName,
  onDraftChange,
  onCloseModal,
  onWritingChange,
  onSubmitQuestion
}: NoteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const composeStateRef = useRef<NoteComposeState>('idle');
  const titleId = useId();
  const fieldId = useId();
  const counterId = useId();
  const errorId = useId();

  const [errorMsg, setErrorMsg] = useState('');

  const clearTypingTimer = useCallback(() => {
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
  }, []);

  const emitComposeMode = useCallback(
    (nextMode: NoteComposeState) => {
      if (nextMode !== 'typing') {
        clearTypingTimer();
      }
      if (composeStateRef.current !== nextMode) {
        composeStateRef.current = nextMode;
        onWritingChange(nextMode);
      }
    },
    [clearTypingTimer, onWritingChange]
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      setErrorMsg('');
      dialog.showModal();
      if (mode === 'write') {
        emitComposeMode('poised');
      }
    } else if (!open && dialog.open) {
      dialog.close();
      if (mode === 'write') {
        emitComposeMode('idle');
      }
    }
  }, [open, mode, emitComposeMode]);

  useEffect(() => () => clearTypingTimer(), [clearTypingTimer]);

  function handleDialogClose(): void {
    if (mode === 'write') {
      emitComposeMode('idle');
    }
    if (open) {
      onCloseModal();
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const clean = sanitizeNoteText(draft);
    if (clean.length === 0) {
      setErrorMsg('Escribí la pregunta o nota antes de pasarla.');
      textareaRef.current?.focus();
      return;
    }
    clearTypingTimer();
    composeStateRef.current = 'idle';
    onSubmitQuestion(clean);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>): void {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      formRef.current?.requestSubmit();
    }
  }

  const charCount = Array.from(draft).length;

  return (
    <dialog
      ref={dialogRef}
      id="note-dialog"
      aria-labelledby={titleId}
      onClose={handleDialogClose}
    >
      <div className="pixel-modal">
        {mode === 'write' ? (
          <>
            <header className="modal-header">
              <h1 id={titleId}>Pasar pregunta</h1>
              <p className="hint">Escribí la pregunta o nota para que la lea el otro jugador.</p>
            </header>

            <form ref={formRef} onSubmit={handleSubmit} noValidate>
              <div className="field">
                <label htmlFor={fieldId}>Tu mensaje</label>
                <textarea
                  ref={textareaRef}
                  id={fieldId}
                  name="note"
                  rows={4}
                  maxLength={MAX_NOTE_LENGTH}
                  value={draft}
                  autoFocus
                  aria-invalid={errorMsg ? 'true' : undefined}
                  aria-describedby={`${counterId} ${errorId}`}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    if (nextValue !== draft) {
                      emitComposeMode('typing');
                      clearTypingTimer();
                      typingTimerRef.current = window.setTimeout(() => {
                        typingTimerRef.current = null;
                        emitComposeMode('poised');
                      }, TYPING_IDLE_MS);
                    }
                    onDraftChange(nextValue);
                    if (errorMsg) {
                      setErrorMsg('');
                    }
                  }}
                  onBlur={() => {
                    if (mode === 'write' && open) {
                      emitComposeMode('poised');
                    }
                  }}
                  onKeyDown={handleKeyDown}
                />
                <div className="note-meta">
                  <span id={counterId} className="hint">
                    {charCount} / {MAX_NOTE_LENGTH}
                  </span>
                  <span id={errorId} className="field-error" aria-live="polite">
                    {errorMsg}
                  </span>
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="pixel-btn secondary" onClick={onCloseModal}>
                  Cancelar
                </button>
                <button type="submit" className="pixel-btn primary">
                  Pasar nota
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <header className="modal-header">
              <h1 id={titleId}>Nota de {authorName}</h1>
              <p className="hint">Leé el mensaje y elegí SÍ o NO en la mesa para contestar.</p>
            </header>

            <div className="read-note-paper" role="region" aria-label={`Nota de ${authorName}`}>
              {readText}
            </div>

            <div className="modal-actions">
              <button type="button" className="pixel-btn primary" onClick={onCloseModal} autoFocus>
                Cerrar
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
