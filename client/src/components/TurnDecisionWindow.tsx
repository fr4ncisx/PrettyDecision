import type { PaddleChoice } from '../../../shared/protocol.js';

interface TurnDecisionWindowProps {
  showDecidePass: boolean;
  showReceiverActions: boolean;
  showRoundComplete: boolean;
  myChoice: PaddleChoice | null;
  suppressed: boolean;
  minimized: boolean;
  onMinimize: () => void;
  onExpand: () => void;
  onOpenWriteNote: () => void;
  onNextRound: () => void;
  onOpenReadNote: () => void;
  onCloseRound: () => void;
}

export function TurnDecisionWindow({
  showDecidePass,
  showReceiverActions,
  showRoundComplete,
  myChoice,
  suppressed,
  minimized,
  onMinimize,
  onExpand,
  onOpenWriteNote,
  onNextRound,
  onOpenReadNote,
  onCloseRound
}: TurnDecisionWindowProps) {
  if (suppressed || (!showDecidePass && !showReceiverActions && !showRoundComplete)) {
    return null;
  }

  const choiceLabel = myChoice === 'yes' ? 'SÍ' : myChoice === 'no' ? 'NO' : null;

  if (minimized) {
    let pillText = 'Ronda cerrada';
    if (showDecidePass) {
      pillText = choiceLabel ? `Elegiste ${choiceLabel}` : 'Decidir turno';
    } else if (showReceiverActions) {
      pillText = choiceLabel ? `Elegiste ${choiceLabel}` : 'Nota recibida';
    }

    return (
      <div className="decision-pill" role="region" aria-label={pillText}>
        <span className="decision-pill-label">{pillText}</span>
        {showReceiverActions && choiceLabel ? (
          <button type="button" className="pixel-btn primary" onClick={onCloseRound}>
            Cerrar ronda
          </button>
        ) : null}
        {showRoundComplete ? (
          <button type="button" className="pixel-btn primary" onClick={onNextRound}>
            Nueva ronda
          </button>
        ) : null}
        <button
          type="button"
          className="pixel-btn secondary decision-icon-btn"
          aria-label="Expandir ventana de decisión"
          title="Expandir"
          onClick={onExpand}
        >
          {showRoundComplete ? '+' : 'Abrir'}
        </button>
      </div>
    );
  }

  let title = 'Ronda cerrada';
  let description = 'Podés mirar la mesa o avanzar a la siguiente ronda.';
  let regionLabel = 'Fin de ronda';

  if (showDecidePass) {
    title = choiceLabel ? `Elegiste ${choiceLabel}` : 'Decidí el turno';
    description = '¿Pasás la pregunta escrita o cerrás para nueva ronda?';
    regionLabel = 'Decisión de turno';
  } else if (showReceiverActions) {
    title = 'Pregunta recibida';
    description = choiceLabel
      ? `Elegiste ${choiceLabel}. Ya podés cerrar la ronda.`
      : 'Leé la nota y elegí SÍ o NO sobre la mesa.';
    regionLabel = 'Responder nota';
  }

  return (
    <section className="decision-window pixel-panel" aria-label={regionLabel}>
      <header className="decision-window-header">
        <h2>{title}</h2>
        <button
          type="button"
          className="pixel-btn secondary decision-icon-btn"
          aria-label="Minimizar ventana de decisión"
          title="Minimizar"
          onClick={onMinimize}
        >
          −
        </button>
      </header>

      <p className="decision-window-copy">{description}</p>

      <div className="decision-window-actions">
        {showDecidePass ? (
          <>
            <button type="button" className="pixel-btn primary" onClick={onOpenWriteNote}>
              Pasar pregunta
            </button>
            <button type="button" className="pixel-btn secondary" onClick={onNextRound}>
              Nueva ronda
            </button>
          </>
        ) : null}

        {showReceiverActions ? (
          <>
            <button type="button" className="pixel-btn secondary" onClick={onOpenReadNote}>
              Leer nota
            </button>
            <button
              type="button"
              className="pixel-btn primary"
              disabled={!choiceLabel}
              onClick={onCloseRound}
            >
              Cerrar ronda
            </button>
          </>
        ) : null}

        {showRoundComplete ? (
          <button type="button" className="pixel-btn primary" onClick={onNextRound}>
            Nueva ronda
          </button>
        ) : null}
      </div>
    </section>
  );
}
