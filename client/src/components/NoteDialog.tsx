import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent
} from 'react';
import { MAX_NOTE_LENGTH, sanitizeNoteText, type NoteComposeState } from '../../../shared/protocol.js';
import {
  getNoteEnvelopeMeta,
  resolveInitialNoteStage,
  resolveNoteComposeEmission,
  shouldDismissNoteOnBackdropPointer,
  shouldSubmitNoteKeyDown,
  type NoteDialogMode,
  type NoteStage
} from './noteFlow.js';

const TYPING_IDLE_MS = 550;
const ENVELOPE_OPEN_MS = 360;
const ENVELOPE_SEND_MS = 230;

interface NoteDialogProps {
  open: boolean;
  mode: NoteDialogMode;
  turnKey: string | null;
  openedTurnKeys: ReadonlySet<string>;
  draft: string;
  readText: string;
  targetName: string;
  authorName: string;
  onMarkTurnOpened: (turnKey: string) => void;
  onReadyToAnswer?: () => void;
  onPlayOpenSound: () => void;
  onPlaySendSound: () => void;
  onDraftChange: (value: string) => void;
  onCloseModal: () => void;
  onWritingChange: (mode: NoteComposeState, length?: number) => void;
  onSubmitQuestion: (noteText: string) => void;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function NoteDialog({
  open,
  mode,
  turnKey,
  openedTurnKeys,
  draft,
  readText,
  targetName,
  authorName,
  onMarkTurnOpened,
  onReadyToAnswer,
  onPlayOpenSound,
  onPlaySendSound,
  onDraftChange,
  onCloseModal,
  onWritingChange,
  onSubmitQuestion
}: NoteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const envelopeBtnRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const readCloseBtnRef = useRef<HTMLButtonElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const stageTimerRef = useRef<number | null>(null);
  const composeStateRef = useRef<{ mode: NoteComposeState; length: number }>({ mode: 'idle', length: 0 });
  const draftLengthRef = useRef(0);
  draftLengthRef.current = Array.from(draft).length;

  const titleId = useId();
  const fieldId = useId();
  const counterId = useId();
  const errorId = useId();

  const [stage, setStage] = useState<NoteStage>('envelope');
  const [typingActive, setTypingActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const stageRef = useRef<NoteStage>(stage);
  stageRef.current = stage;

  const clearTypingTimer = useCallback(() => {
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
  }, []);

  const clearStageTimer = useCallback(() => {
    if (stageTimerRef.current !== null) {
      window.clearTimeout(stageTimerRef.current);
      stageTimerRef.current = null;
    }
  }, []);

  const syncCompose = useCallback(
    (isOpen: boolean, activeMode: NoteDialogMode, activeStage: NoteStage, isTyping: boolean, length: number) => {
      const next = resolveNoteComposeEmission(isOpen, activeMode, activeStage, isTyping, length);
      if (composeStateRef.current.mode !== next.mode || composeStateRef.current.length !== next.length) {
        composeStateRef.current = next;
        onWritingChange(next.mode, next.length);
      }
    },
    [onWritingChange]
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      clearTypingTimer();
      clearStageTimer();
      const initialStage = resolveInitialNoteStage(mode, openedTurnKeys, turnKey);
      setErrorMsg('');
      setTypingActive(false);
      setStage(initialStage);
      stageRef.current = initialStage;
      dialog.returnValue = '';
      dialog.showModal();
      syncCompose(true, mode, initialStage, false, draftLengthRef.current);
    } else if (!open && dialog.open) {
      clearTypingTimer();
      clearStageTimer();
      setTypingActive(false);
      dialog.close();
      syncCompose(false, mode, 'envelope', false, 0);
    }
  }, [open, mode, turnKey, openedTurnKeys, clearStageTimer, clearTypingTimer, syncCompose]);

  useEffect(() => {
    if (!open) {
      return;
    }
    syncCompose(true, mode, stage, typingActive, draftLengthRef.current);
  }, [open, mode, stage, typingActive, draft, syncCompose]);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (stage === 'envelope') {
      envelopeBtnRef.current?.focus();
    } else if (stage === 'sheet') {
      if (mode === 'write') {
        const area = textareaRef.current;
        if (area) {
          area.focus();
          const len = area.value.length;
          area.setSelectionRange(len, len);
        }
      } else {
        readCloseBtnRef.current?.focus();
      }
    }
  }, [open, stage, mode]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }
    let pressedOutside = false;
    const isOutsideInteractive = (clientX: number, clientY: number) => {
      const targets = dialog.querySelectorAll('.note-envelope-btn, .note-paper-sheet, .note-side-controls');
      if (targets.length === 0) {
        return false;
      }
      for (const el of targets) {
        const rect = el.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          return false;
        }
      }
      return true;
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = e.button === 0 && isOutsideInteractive(e.clientX, e.clientY);
    };
    const onPointerUp = (e: PointerEvent) => {
      const releasedOutside = isOutsideInteractive(e.clientX, e.clientY);
      if (shouldDismissNoteOnBackdropPointer(pressedOutside, releasedOutside, stageRef.current)) {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  useEffect(() => () => {
    clearTypingTimer();
    clearStageTimer();
  }, [clearStageTimer, clearTypingTimer]);

  function handleOpenEnvelope(): void {
    if (stage !== 'envelope') {
      return;
    }
    onPlayOpenSound();
    if (turnKey) {
      onMarkTurnOpened(turnKey);
    }
    if (prefersReducedMotion()) {
      setStage('sheet');
      return;
    }
    setStage('opening');
    clearStageTimer();
    stageTimerRef.current = window.setTimeout(() => {
      stageTimerRef.current = null;
      setStage('sheet');
    }, ENVELOPE_OPEN_MS);
  }

  const handleDismissToTable = useCallback(() => {
    if (mode === 'read' && stageRef.current === 'sheet') {
      onReadyToAnswer?.();
    }
    onCloseModal();
  }, [mode, onCloseModal, onReadyToAnswer]);

  function handleDialogClose(): void {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    clearTypingTimer();
    clearStageTimer();
    setTypingActive(false);
    syncCompose(false, mode, 'envelope', false, 0);
    if (open) {
      handleDismissToTable();
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    if (stage !== 'sheet') {
      return;
    }
    const clean = sanitizeNoteText(draft);
    if (clean.length === 0) {
      setErrorMsg('Escribí una nota antes de enviarla.');
      textareaRef.current?.focus();
      return;
    }
    clearTypingTimer();
    clearStageTimer();
    setTypingActive(false);
    onPlaySendSound();

    if (prefersReducedMotion()) {
      syncCompose(false, mode, 'sending', false, 0);
      onSubmitQuestion(clean);
      return;
    }

    setStage('sending');
    syncCompose(true, mode, 'sending', false, 0);
    stageTimerRef.current = window.setTimeout(() => {
      stageTimerRef.current = null;
      onSubmitQuestion(clean);
    }, ENVELOPE_SEND_MS);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>): void {
    if (shouldSubmitNoteKeyDown(e.key, e.shiftKey, e.nativeEvent.isComposing)) {
      e.preventDefault();
      formRef.current?.requestSubmit();
    }
  }

  const charCount = Array.from(draft).length;
  const envelopeMeta = getNoteEnvelopeMeta(mode, targetName, authorName);
  const sheetEyebrow = mode === 'write'
    ? (targetName.trim() ? `Para ${targetName.trim()}` : 'Tu nota')
    : `Nota de ${authorName}`;

  const showEnvelope = stage === 'envelope' || stage === 'opening';
  const showSheet = stage === 'sheet' || stage === 'sending';
  const isControlsVisible = stage === 'sheet';

  return (
    <dialog
      ref={dialogRef}
      id="note-dialog"
      className="note-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        if (stageRef.current === 'sending') {
          e.preventDefault();
        }
      }}
      onClose={handleDialogClose}
    >
      <h1 id={titleId} className="visually-hidden">
        {mode === 'write' ? 'Escribir nota' : `Nota de ${authorName}`}
      </h1>

      <div className="note-dialog-stage">
        {showEnvelope ? (
          <button
            ref={envelopeBtnRef}
            type="button"
            className={`note-envelope-btn ${stage === 'opening' ? 'is-opening' : ''}`}
            aria-label={envelopeMeta.ariaLabel}
            onClick={handleOpenEnvelope}
          >
            <span className="note-envelope-back" aria-hidden="true" />
            <span className="note-envelope-peeking-sheet" aria-hidden="true">
              <span className="note-envelope-peek-lines" />
            </span>
            <span className="note-envelope-pocket" aria-hidden="true" />
            <span className="note-envelope-flap" aria-hidden="true">
              <span className="note-envelope-seal">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M12 20.4 4.8 13.7a4.6 4.6 0 0 1 6.5-6.5L12 7.9l.7-.7a4.6 4.6 0 1 1 6.5 6.5L12 20.4Z"
                  />
                </svg>
              </span>
            </span>
            <span className="note-envelope-front-copy">
              <span className="note-envelope-badge">{envelopeMeta.badge}</span>
              <span className="note-envelope-prompt">{envelopeMeta.prompt}</span>
            </span>
          </button>
        ) : null}

        {showSheet ? (
          mode === 'write' ? (
            <form
              ref={formRef}
              className={`note-sheet-form ${stage === 'sending' ? 'is-sending' : ''}`}
              onSubmit={handleSubmit}
              noValidate
            >
              <div className={`note-paper-sheet ${stage === 'sending' ? 'is-sending' : ''}`}>
                <div className="note-sheet-margin" aria-hidden="true" />
                <div className="note-sheet-header">
                  <span className="note-sheet-eyebrow">{sheetEyebrow}</span>
                </div>
                <label htmlFor={fieldId} className="visually-hidden">
                  Tu mensaje
                </label>
                <textarea
                  ref={textareaRef}
                  id={fieldId}
                  name="note"
                  className="note-sheet-textarea"
                  rows={6}
                  maxLength={MAX_NOTE_LENGTH}
                  value={draft}
                  placeholder="Escribí tu nota acá..."
                  aria-invalid={errorMsg ? 'true' : undefined}
                  aria-describedby={`${counterId} ${errorId}`}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    if (nextValue !== draft) {
                      setTypingActive(true);
                      clearTypingTimer();
                      typingTimerRef.current = window.setTimeout(() => {
                        typingTimerRef.current = null;
                        setTypingActive(false);
                      }, TYPING_IDLE_MS);
                    }
                    onDraftChange(nextValue);
                    if (errorMsg) {
                      setErrorMsg('');
                    }
                  }}
                  onBlur={() => {
                    clearTypingTimer();
                    setTypingActive(false);
                  }}
                  onKeyDown={handleKeyDown}
                />
              </div>

              {isControlsVisible ? (
                <aside className="note-side-controls" aria-label="Controles de la nota">
                  <div className="note-side-meta">
                    <span className="note-side-title">Tu nota</span>
                    <span id={counterId} className="note-side-counter">
                      {charCount} / {MAX_NOTE_LENGTH}
                    </span>
                  </div>
                  <div className="note-side-actions">
                    <button type="submit" className="pixel-btn primary">
                      Enviar nota
                    </button>
                    <button type="button" className="pixel-btn secondary" onClick={onCloseModal}>
                      Volver a la mesa
                    </button>
                  </div>
                  <p className="note-side-hint">Enter: enviar · Shift+Enter: renglón · Esc: mesa</p>
                  <p id={errorId} className="note-side-error" aria-live="polite">
                    {errorMsg}
                  </p>
                </aside>
              ) : null}
            </form>
          ) : (
            <div className="note-sheet-form">
              <div className="note-paper-sheet read-mode">
                <div className="note-sheet-margin" aria-hidden="true" />
                <div className="note-sheet-header">
                  <span className="note-sheet-eyebrow">{sheetEyebrow}</span>
                </div>
                <div className="note-sheet-read" role="region" aria-label={`Nota de ${authorName}`}>
                  {readText}
                </div>
              </div>

              {isControlsVisible ? (
                <aside className="note-side-controls" aria-label="Cómo responder">
                  <div className="note-side-meta">
                    <span className="note-side-title">Nota recibida</span>
                  </div>
                  <p className="note-side-hint">
                    Leé el mensaje y elegí SÍ o NO con las paletas de la mesa.
                  </p>
                  <div className="note-side-actions">
                    <button
                      ref={readCloseBtnRef}
                      type="button"
                      className="pixel-btn primary"
                      onClick={handleDismissToTable}
                    >
                      Responder en la mesa
                    </button>
                  </div>
                </aside>
              ) : null}
            </div>
          )
        ) : null}
      </div>
    </dialog>
  );
}
