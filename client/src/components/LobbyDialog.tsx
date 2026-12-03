import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { getTakenArmStyle, oppositeArm } from '../../../shared/gameMachine.js';
import {
  loadSavedProfile,
  resolveSavedProfileEntry,
  type SavedProfile
} from '../storage/localPreferences.js';
import { getLobbyAccessBlockedState } from './hudHelpers.js';
import {
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  sanitizeNickname,
  type ArmStyle,
  type DrinkChoice,
  type GameStartMode,
  type SeatRole,
  type TableState
} from '../../../shared/protocol.js';

interface LobbyDialogProps {
  open: boolean;
  suggestedSeat: SeatRole | null;
  radminIp: string;
  tableState: TableState | null;
  serverError: { code: string; message: string } | null;
  onSubmit: (
    nickname: string,
    armStyle: ArmStyle,
    drinkStyle: DrinkChoice,
    gameMode?: GameStartMode,
    options?: { preserveSavedArmStyle?: boolean }
  ) => void;
}

type WizardStep = 0 | 1 | 2 | 3 | 4;

export function LobbyDialog({
  open,
  suggestedSeat,
  radminIp,
  tableState,
  serverError,
  onSubmit
}: LobbyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const nickId = useId();
  const helpId = useId();
  const errorId = useId();

  const [step, setStep] = useState<WizardStep>(1);
  const [savedProfile, setSavedProfile] = useState<SavedProfile | null>(null);
  const [cameFromSavedPrompt, setCameFromSavedPrompt] = useState(false);
  const [preserveSavedArmStyle, setPreserveSavedArmStyle] = useState(false);
  const [nickname, setNickname] = useState('');
  const [armStyle, setArmStyle] = useState<ArmStyle | null>(null);
  const [drinkStyle, setDrinkStyle] = useState<DrinkChoice | null>(null);
  const [gameMode, setGameMode] = useState<GameStartMode | null>(null);
  const [dirty, setDirty] = useState(false);
  const [localError, setLocalError] = useState('');
  const [conflictNotice, setConflictNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const isHost = suggestedSeat === 'host';
  const takenArm = tableState ? getTakenArmStyle(tableState, suggestedSeat) : null;
  const lockedArm: ArmStyle | null = takenArm ? oppositeArm(takenArm) : null;
  const effectiveArm: ArmStyle | null = lockedArm ?? armStyle;
  const finalStep: WizardStep = isHost ? 4 : 3;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      const storedProfile = loadSavedProfile();
      setSavedProfile(storedProfile);
      setCameFromSavedPrompt(false);
      setPreserveSavedArmStyle(false);
      setStep(storedProfile ? 0 : 1);
      setNickname('');
      setArmStyle(null);
      setDrinkStyle(null);
      setGameMode(null);
      setConflictNotice('');
      setLocalError('');
      setDirty(false);
      setSubmitting(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
      setSubmitting(false);
    }
  }, [open]);

  useEffect(() => {
    if (open && step === 1) {
      inputRef.current?.focus();
    }
  }, [open, step]);

  useEffect(() => {
    if (!lockedArm) {
      return;
    }
    const freeLabel = lockedArm === 'male' ? 'Masculino' : 'Femenino';
    setArmStyle(lockedArm);
    if (step === 2) {
      setStep(3);
      setConflictNotice(`El otro jugador ya entró. Tu género asignado es ${freeLabel}.`);
    }
  }, [lockedArm, step]);

  useEffect(() => {
    if (!serverError || !open) {
      return;
    }
    setSubmitting(false);
    if (serverError.code === 'GENDER_TAKEN') {
      setArmStyle(lockedArm);
      setStep(lockedArm ? 3 : 2);
      setConflictNotice(serverError.message);
      return;
    }
    setStep(1);
    setLocalError(serverError.message);
    inputRef.current?.focus();
  }, [serverError, open, lockedArm]);

  const port = typeof window !== 'undefined' ? window.location.port || '80' : '3000';
  const guestUrl =
    radminIp !== '127.0.0.1'
      ? `http://${radminIp}:${port}`
      : 'Activá Radmin VPN para ver el enlace';

  function validateNickname(raw: string): string | null {
    const cleaned = sanitizeNickname(raw);
    if (cleaned.length < MIN_NICKNAME_LENGTH) {
      setLocalError(`Usá al menos ${MIN_NICKNAME_LENGTH} caracteres.`);
      return null;
    }
    setLocalError('');
    return cleaned;
  }

  function handleNextStep(): void {
    if (step === 1) {
      setDirty(true);
      const cleaned = validateNickname(nickname);
      if (!cleaned) {
        inputRef.current?.focus();
        return;
      }
      if (lockedArm) {
        setArmStyle(lockedArm);
        setStep(3);
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2 && effectiveArm && effectiveArm !== takenArm) {
      setConflictNotice('');
      setStep(3);
      return;
    }
    if (step === 3 && isHost && drinkStyle) {
      setStep(4);
    }
  }

  function handleBackStep(): void {
    if (step === 2) {
      setStep(1);
    } else if (step === 3) {
      setStep(lockedArm ? 1 : 2);
    } else if (step === 4) {
      setStep(cameFromSavedPrompt && savedProfile ? 0 : 3);
    }
  }

  function handleLoadSavedProfile(): void {
    if (!savedProfile) {
      setStep(1);
      return;
    }
    const resolved = resolveSavedProfileEntry(savedProfile, lockedArm);
    setNickname(resolved.nickname);
    setArmStyle(resolved.armStyle);
    setDrinkStyle(resolved.drinkStyle);
    setPreserveSavedArmStyle(resolved.genderOverridden);
    if (isHost) {
      setCameFromSavedPrompt(true);
      setStep(4);
      return;
    }
    setSubmitting(true);
    onSubmit(resolved.nickname, resolved.armStyle, resolved.drinkStyle, undefined, {
      preserveSavedArmStyle: resolved.genderOverridden
    });
  }

  function handleCreateNewProfile(): void {
    setCameFromSavedPrompt(false);
    setPreserveSavedArmStyle(false);
    setNickname('');
    setArmStyle(lockedArm ?? null);
    setDrinkStyle(null);
    setGameMode(null);
    setConflictNotice('');
    setLocalError('');
    setDirty(false);
    setStep(1);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    if (step === 0) {
      handleLoadSavedProfile();
      return;
    }
    if (step !== finalStep) {
      handleNextStep();
      return;
    }
    const cleaned = validateNickname(nickname);
    if (!cleaned) {
      setStep(1);
      return;
    }
    if (!effectiveArm || effectiveArm === takenArm) {
      setArmStyle(null);
      setStep(2);
      setConflictNotice('Elegí un género disponible.');
      return;
    }
    if (!drinkStyle) {
      setStep(3);
      return;
    }
    if (isHost && !gameMode) {
      return;
    }
    setSubmitting(true);
    onSubmit(
      cleaned,
      effectiveArm,
      drinkStyle,
      isHost ? (gameMode ?? undefined) : undefined,
      preserveSavedArmStyle ? { preserveSavedArmStyle: true } : undefined
    );
  }

  async function handleCopyUrl(): Promise<void> {
    if (radminIp === '127.0.0.1') {
      return;
    }
    try {
      await navigator.clipboard.writeText(guestUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  const accessBlocked = getLobbyAccessBlockedState(suggestedSeat, tableState, serverError);

  let badgeText = 'Conectando...';
  if (accessBlocked) {
    badgeText = accessBlocked.badge;
  } else if (suggestedSeat === 'host') {
    badgeText = `Sala lista · Anfitrión (${radminIp})`;
  } else if (suggestedSeat === 'guest') {
    badgeText = 'Conectado · Invitado';
  }

  const cleanPreviewNick = sanitizeNickname(nickname) || 'Jugador';
  const armLabel = effectiveArm === 'male' ? 'Masculino' : effectiveArm === 'female' ? 'Femenino' : '';
  const drinkLabel = drinkStyle === 'mate' ? 'Mate' : drinkStyle === 'coffee' ? 'Café' : '';
  const modeLabel =
    gameMode === 'guess_who' ? 'Con Adiviná quién' : gameMode === 'notes' ? 'Directo a las notas' : '';

  const baseSteps: Array<{ id: WizardStep; label: string }> = lockedArm
    ? [
        { id: 1, label: '1. Tu apodo' },
        { id: 3, label: '2. Tu bebida' }
      ]
    : [
        { id: 1, label: '1. Tu apodo' },
        { id: 2, label: '2. Género' },
        { id: 3, label: '3. Tu bebida' }
      ];
  const visibleSteps = isHost
    ? [...baseSteps, { id: 4 as WizardStep, label: `${baseSteps.length + 1}. Inicio` }]
    : baseSteps;

  return (
    <dialog
      ref={dialogRef}
      id="lobby-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => e.preventDefault()}
    >
      <div className="pixel-modal wizard-modal">
        <header className="modal-header">
          <h1 id={titleId}>PrettyDecision</h1>
          <p className="badge">{badgeText}</p>
        </header>

        {accessBlocked ? (
          <section className="lobby-access-denied" role="alert" aria-live="assertive">
            <svg className="lobby-access-icon" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="16" cy="16" r="12" />
              <path d="M8.5 8.5 L23.5 23.5" />
            </svg>
            <h2>{accessBlocked.heading}</h2>
            <p>{accessBlocked.detail}</p>
            <p className="lobby-access-footnote">
              Cerrá esta pestaña. Nadie más puede ingresar mientras la mesa siga ocupada.
            </p>
          </section>
        ) : (
          <>
            {suggestedSeat === 'host' ? (
              <div className="share-box">
                <span className="share-label">Compartí este enlace:</span>
                <div className="share-row">
                  <code>{guestUrl}</code>
                  <button
                    type="button"
                    className="pixel-btn secondary"
                    onClick={() => {
                      void handleCopyUrl();
                    }}
                  >
                    {copied ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              </div>
            ) : null}

            {step > 0 ? (
              <nav
                className={`wizard-steps ${visibleSteps.length === 2 ? 'two-steps' : visibleSteps.length === 4 ? 'four-steps' : ''}`}
                aria-label="Pasos de ingreso"
              >
                {visibleSteps.map((item) => {
                  const stateClass = item.id === step ? 'active' : item.id < step ? 'done' : '';
                  return (
                    <div key={item.id} className={`wizard-step-pill ${stateClass}`}>
                      {item.label}
                    </div>
                  );
                })}
              </nav>
            ) : null}

            <form onSubmit={handleSubmit} noValidate>
          {step === 0 && savedProfile ? (
            (() => {
              const resolved = resolveSavedProfileEntry(savedProfile, lockedArm);
              const savedArmLabel = resolved.armStyle === 'male' ? 'Masculino' : 'Femenino';
              const savedDrinkLabel = resolved.drinkStyle === 'mate' ? 'Mate' : 'Café';
              return (
                <div className="wizard-pane">
                  <fieldset className="wizard-fieldset">
                    <legend>Perfil anterior guardado</legend>
                    <p className="wizard-saved-question">
                      ¿Querés cargar tu perfil anterior o crear uno nuevo?
                    </p>
                    {resolved.genderOverridden ? (
                      <p className="wizard-alert" role="status" aria-live="polite">
                        El otro jugador ya ocupó tu género anterior. Se te asignará{' '}
                        <strong>{savedArmLabel}</strong> automáticamente.
                      </p>
                    ) : null}
                    <div className="wizard-saved-card" aria-label="Datos del perfil guardado">
                      <div className="wizard-saved-item">
                        <span className="wizard-saved-label">Apodo</span>
                        <span className="wizard-saved-value">{resolved.nickname}</span>
                      </div>
                      <div className="wizard-saved-item">
                        <span className="wizard-saved-label">Género</span>
                        <span className="wizard-saved-value">{savedArmLabel}</span>
                      </div>
                      <div className="wizard-saved-item">
                        <span className="wizard-saved-label">Bebida</span>
                        <span className="wizard-saved-value">{savedDrinkLabel}</span>
                      </div>
                    </div>
                  </fieldset>

                  <div className="wizard-nav">
                    <button
                      type="button"
                      className="pixel-btn secondary"
                      onClick={handleCreateNewProfile}
                      disabled={submitting}
                    >
                      Crear perfil nuevo
                    </button>
                    <button
                      type="button"
                      className="pixel-btn primary"
                      onClick={handleLoadSavedProfile}
                      disabled={submitting}
                    >
                      Cargar perfil anterior
                    </button>
                  </div>
                </div>
              );
            })()
          ) : null}

          {step === 1 ? (
            <div className="wizard-pane">
              <div className="field">
                <label htmlFor={nickId}>¿Cómo querés que te vean en la mesa?</label>
                <input
                  ref={inputRef}
                  id={nickId}
                  name="nickname"
                  type="text"
                  value={nickname}
                  required
                  minLength={MIN_NICKNAME_LENGTH}
                  maxLength={MAX_NICKNAME_LENGTH}
                  placeholder="Tu apodo"
                  autoComplete="nickname"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  autoFocus
                  aria-invalid={localError ? 'true' : undefined}
                  aria-describedby={`${helpId} ${errorId}`}
                  {...({ autoCorrect: 'off' } as Record<string, string>)}
                  onChange={(e) => {
                    setNickname(e.target.value);
                    if (dirty) {
                      validateNickname(e.target.value);
                    }
                  }}
                  onBlur={() => {
                    if (nickname.length > 0) {
                      setDirty(true);
                      validateNickname(nickname);
                    }
                  }}
                />
                <span id={helpId} className="hint">
                  Entre {MIN_NICKNAME_LENGTH} y {MAX_NICKNAME_LENGTH} caracteres.
                </span>
                <span id={errorId} className="field-error" aria-live="polite">
                  {localError}
                </span>
              </div>

              <div className="wizard-nav end">
                <button type="button" className="pixel-btn primary" onClick={handleNextStep}>
                  Siguiente
                </button>
              </div>
            </div>
          ) : null}

          {step === 2 && !lockedArm ? (
            <div className="wizard-pane">
              <fieldset className="wizard-fieldset">
                <legend>Elegí tus brazos y rol inicial</legend>
                {conflictNotice ? (
                  <p className="wizard-alert" role="status" aria-live="polite">
                    {conflictNotice}
                  </p>
                ) : null}
                <div className="wizard-cards">
                  <label className={`wizard-card ${armStyle === 'male' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="armStyle"
                      value="male"
                      className="visually-hidden"
                      checked={armStyle === 'male'}
                      onChange={() => {
                        setArmStyle('male');
                        setConflictNotice('');
                      }}
                    />
                    <img src="./assets/arm_male.webp" alt="" className="wizard-card-img arm-thumb" />
                    <span className="wizard-card-title">Masculino</span>
                    <span className="wizard-card-sub">En la primera ronda recibís la nota</span>
                  </label>

                  <label className={`wizard-card ${armStyle === 'female' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="armStyle"
                      value="female"
                      className="visually-hidden"
                      checked={armStyle === 'female'}
                      onChange={() => {
                        setArmStyle('female');
                        setConflictNotice('');
                      }}
                    />
                    <img
                      src="./assets/arm_female_bracelet.webp"
                      alt=""
                      className="wizard-card-img arm-thumb"
                    />
                    <span className="wizard-card-title">Femenino</span>
                    <span className="wizard-card-sub">En la primera ronda escribís la nota</span>
                  </label>
                </div>
              </fieldset>

              <div className="wizard-nav">
                <button type="button" className="pixel-btn secondary" onClick={handleBackStep}>
                  Volver
                </button>
                <button
                  type="button"
                  className="pixel-btn primary"
                  disabled={!armStyle}
                  onClick={handleNextStep}
                >
                  Siguiente
                </button>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="wizard-pane">
              <fieldset className="wizard-fieldset">
                <legend>Elegí tu bebida en la mesa</legend>
                {lockedArm ? (
                  <p className="hint wizard-locked-hint">
                    Tu género disponible asignado: <strong>{armLabel}</strong>
                  </p>
                ) : null}
                <div className="wizard-cards">
                  <label className={`wizard-card ${drinkStyle === 'mate' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="drinkStyle"
                      value="mate"
                      className="visually-hidden"
                      checked={drinkStyle === 'mate'}
                      onChange={() => setDrinkStyle('mate')}
                    />
                    <div className="wizard-drink-thumbs">
                      <img src="./assets/prop_mate_3.webp" alt="" className="wizard-card-img" />
                      <img src="./assets/prop_yerba.webp" alt="" className="wizard-card-img" />
                    </div>
                    <span className="wizard-card-title">Mate</span>
                    <span className="wizard-card-sub">Yerba Primicia, termo y bombilla</span>
                  </label>

                  <label className={`wizard-card ${drinkStyle === 'coffee' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="drinkStyle"
                      value="coffee"
                      className="visually-hidden"
                      checked={drinkStyle === 'coffee'}
                      onChange={() => setDrinkStyle('coffee')}
                    />
                    <div className="wizard-drink-thumbs">
                      <img src="./assets/prop_mug_3.webp" alt="" className="wizard-card-img" />
                    </div>
                    <span className="wizard-card-title">Café</span>
                    <span className="wizard-card-sub">Taza recargable con jarra</span>
                  </label>
                </div>
              </fieldset>

              <div className="wizard-summary" aria-label="Resumen de elección">
                <span>{cleanPreviewNick}</span>
                <span aria-hidden="true">·</span>
                <span>{armLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{drinkLabel || 'Elegí tu bebida'}</span>
              </div>

              <div className="wizard-nav">
                <button type="button" className="pixel-btn secondary" onClick={handleBackStep}>
                  Volver
                </button>
                {isHost ? (
                  <button
                    type="button"
                    className="pixel-btn primary"
                    disabled={!drinkStyle}
                    onClick={handleNextStep}
                  >
                    Siguiente
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="pixel-btn primary"
                    disabled={!drinkStyle || submitting}
                  >
                    Entrar a la mesa
                  </button>
                )}
              </div>
            </div>
          ) : null}

          {step === 4 && isHost ? (
            <div className="wizard-pane">
              <fieldset className="wizard-fieldset">
                <legend>¿Cómo querés arrancar la partida?</legend>
                <div className="wizard-cards">
                  <label className={`wizard-card ${gameMode === 'guess_who' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="gameMode"
                      value="guess_who"
                      className="visually-hidden"
                      checked={gameMode === 'guess_who'}
                      onChange={() => setGameMode('guess_who')}
                    />
                    <svg className="wizard-mode-icon" viewBox="0 0 64 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
                      <rect x="8" y="6" width="22" height="34" rx="2" fill="#2454b4" stroke="#6086e0" />
                      <circle cx="19" cy="18" r="5" fill="#fff8e8" stroke="#17202c" strokeWidth="1.4" />
                      <path d="M12 31h14" stroke="#fff8e8" strokeWidth="3" />
                      <rect x="34" y="8" width="22" height="34" rx="2" fill="#d44227" stroke="#f87542" />
                      <path d="M40 18h10M40 25h10M40 32h10" stroke="#f87542" strokeWidth="2" />
                    </svg>
                    <span className="wizard-card-title">Con Adiviná quién</span>
                    <span className="wizard-card-sub">Minijuego previo antes de pasar a las notas</span>
                  </label>

                  <label className={`wizard-card ${gameMode === 'notes' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="gameMode"
                      value="notes"
                      className="visually-hidden"
                      checked={gameMode === 'notes'}
                      onChange={() => setGameMode('notes')}
                    />
                    <svg className="wizard-mode-icon" viewBox="0 0 64 48" aria-hidden="true" fill="none">
                      <rect x="12" y="7" width="40" height="34" rx="2" fill="#f7ebd4" stroke="#b58a3f" strokeWidth="2.2" />
                      <path d="M19 16h26M19 23h26M19 30h18" stroke="#6b5344" strokeWidth="2" strokeLinecap="round" />
                      <path d="M41 34l9-9 3 3-9 9-4 1z" fill="#e0ab4f" stroke="#261a14" strokeWidth="1.5" />
                    </svg>
                    <span className="wizard-card-title">Directo a las notas</span>
                    <span className="wizard-card-sub">Empezar directamente escribiendo la primera nota</span>
                  </label>
                </div>
              </fieldset>

              <div className="wizard-summary" aria-label="Resumen de elección">
                <span>{cleanPreviewNick}</span>
                <span aria-hidden="true">·</span>
                <span>{armLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{drinkLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{modeLabel || 'Elegí el inicio'}</span>
              </div>

              <div className="wizard-nav">
                <button type="button" className="pixel-btn secondary" onClick={handleBackStep}>
                  Volver
                </button>
                <button
                  type="submit"
                  className="pixel-btn primary"
                  disabled={!gameMode || submitting}
                >
                  Entrar a la mesa
                </button>
              </div>
            </div>
          ) : null}
        </form>
          </>
        )}
      </div>
    </dialog>
  );
}
