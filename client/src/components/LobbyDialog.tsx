import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { getTakenArmStyle, oppositeArm } from '../../../shared/gameMachine.js';
import {
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  sanitizeNickname,
  type ArmStyle,
  type DrinkChoice,
  type SeatRole,
  type TableState
} from '../../../shared/protocol.js';

interface LobbyDialogProps {
  open: boolean;
  suggestedSeat: SeatRole | null;
  radminIp: string;
  tableState: TableState | null;
  serverError: string | null;
  onSubmit: (nickname: string, armStyle: ArmStyle, drinkStyle: DrinkChoice) => void;
}

type WizardStep = 1 | 2 | 3;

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
  const [nickname, setNickname] = useState('');
  const [armStyle, setArmStyle] = useState<ArmStyle | null>(null);
  const [drinkStyle, setDrinkStyle] = useState<DrinkChoice | null>(null);
  const [dirty, setDirty] = useState(false);
  const [localError, setLocalError] = useState('');
  const [conflictNotice, setConflictNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const takenArm = tableState ? getTakenArmStyle(tableState, suggestedSeat) : null;
  const lockedArm: ArmStyle | null = takenArm ? oppositeArm(takenArm) : null;
  const effectiveArm: ArmStyle | null = lockedArm ?? armStyle;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      setStep(1);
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
    if (serverError.toLowerCase().includes('género')) {
      setArmStyle(lockedArm);
      setStep(lockedArm ? 3 : 2);
      setConflictNotice(serverError);
      return;
    }
    setStep(1);
    setLocalError(serverError);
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
    }
  }

  function handleBackStep(): void {
    if (step === 2) {
      setStep(1);
    } else if (step === 3) {
      setStep(lockedArm ? 1 : 2);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    if (step !== 3) {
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
      return;
    }
    setSubmitting(true);
    onSubmit(cleaned, effectiveArm, drinkStyle);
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

  let badgeText = 'Conectando...';
  if (suggestedSeat === 'host') {
    badgeText = `Sala lista · Anfitrión (${radminIp})`;
  } else if (suggestedSeat === 'guest') {
    badgeText = 'Conectado · Invitado';
  } else if (tableState) {
    badgeText = 'Sala llena o sin Radmin VPN';
  }

  const cleanPreviewNick = sanitizeNickname(nickname) || 'Jugador';
  const armLabel = effectiveArm === 'male' ? 'Masculino' : effectiveArm === 'female' ? 'Femenino' : '';
  const drinkLabel = drinkStyle === 'mate' ? 'Mate' : drinkStyle === 'coffee' ? 'Café' : '';

  const visibleSteps = lockedArm
    ? [
        { id: 1 as WizardStep, label: '1. Tu apodo' },
        { id: 3 as WizardStep, label: '2. Tu bebida' }
      ]
    : [
        { id: 1 as WizardStep, label: '1. Tu apodo' },
        { id: 2 as WizardStep, label: '2. Género' },
        { id: 3 as WizardStep, label: '3. Tu bebida' }
      ];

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

        <nav
          className={`wizard-steps ${visibleSteps.length === 2 ? 'two-steps' : ''}`}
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

        <form onSubmit={handleSubmit} noValidate>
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
                <button
                  type="button"
                  className="pixel-btn primary"
                  onClick={handleNextStep}
                >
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
                    <img
                      src="./assets/arm_male.png"
                      alt=""
                      className="wizard-card-img arm-thumb"
                    />
                    <span className="wizard-card-title">Masculino</span>
                    <span className="wizard-card-sub">En ronda 1 preguntás vos</span>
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
                      src="./assets/arm_female_bracelet.png"
                      alt=""
                      className="wizard-card-img arm-thumb"
                    />
                    <span className="wizard-card-title">Femenino</span>
                    <span className="wizard-card-sub">En ronda 1 respondés primero</span>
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
                  <p className="hint" style={{ margin: '0 0 0.55rem' }}>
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
                      <img src="./assets/prop_mate_3.png" alt="" className="wizard-card-img" />
                      <img src="./assets/prop_yerba.png" alt="" className="wizard-card-img" />
                    </div>
                    <span className="wizard-card-title">Mate</span>
                    <span className="wizard-card-sub">Yerba Playadito, termo y bombilla</span>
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
                      <img src="./assets/prop_mug_3.png" alt="" className="wizard-card-img" />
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
                <button
                  type="submit"
                  className="pixel-btn primary"
                  disabled={!drinkStyle || submitting}
                >
                  Entrar a la mesa
                </button>
              </div>
            </div>
          ) : null}
        </form>
      </div>
    </dialog>
  );
}
