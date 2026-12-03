interface TurnDecisionWindowProps {
  showWriterTurn: boolean;
  showReceiverActions: boolean;
  readAgain: boolean;
  showRoundComplete: boolean;
  suppressed: boolean;
  onOpenWriteNote: () => void;
  onNextRound: () => void;
  onOpenReadNote: () => void;
}

export function TurnDecisionWindow({
  showWriterTurn,
  showReceiverActions,
  readAgain,
  showRoundComplete,
  suppressed,
  onOpenWriteNote,
  onNextRound,
  onOpenReadNote
}: TurnDecisionWindowProps) {
  if (suppressed || (!showWriterTurn && !showReceiverActions && !showRoundComplete)) {
    return null;
  }

  const pillText = showWriterTurn
    ? 'Nota pendiente'
    : showReceiverActions
      ? 'Nota recibida'
      : 'Ronda cerrada';

  return (
    <div className="decision-pill" role="region" aria-label={pillText}>
      <span className="decision-pill-label">{pillText}</span>
      {showWriterTurn ? (
        <>
          <button type="button" className="pixel-btn primary" onClick={onOpenWriteNote}>
            Escribir nota
          </button>
          <button type="button" className="pixel-btn secondary" onClick={onNextRound}>
            Siguiente ronda
          </button>
        </>
      ) : null}
      {showReceiverActions ? (
        <button type="button" className="pixel-btn primary" onClick={onOpenReadNote}>
          {readAgain ? 'Releer nota' : 'Leer nota'}
        </button>
      ) : null}
      {showRoundComplete ? (
        <button type="button" className="pixel-btn primary" onClick={onNextRound}>
          Nueva ronda
        </button>
      ) : null}
    </div>
  );
}
