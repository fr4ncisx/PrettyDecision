import { useEffect, useState } from 'react';
import type { GestureType, SeatRole, TableState } from '../../../shared/protocol.js';
import { TurnDecisionWindow } from './TurnDecisionWindow.js';

interface TableHudProps {
  seat: SeatRole | null;
  tableState: TableState | null;
  notice: string | null;
  decisionSuppressed: boolean;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  onOpenWriteNote: () => void;
  onNextRound: () => void;
  onOpenReadNote: () => void;
  onCloseRound: () => void;
  onGesture: (gesture: GestureType) => void;
  onThrowCat: () => void;
  onToggleSfx: () => void;
  onToggleMusic: () => void;
}

function getTurnBanner(state: TableState | null, mySeat: SeatRole): string {
  if (!state) {
    return 'Conectando...';
  }
  const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
  const oppName = state.players[oppSeat].nickname || 'el otro jugador';

  switch (state.phase) {
    case 'waiting_peer':
      return 'Esperando al otro jugador';
    case 'answering':
      return state.starterSeat === mySeat ? 'Elegí SÍ o NO' : `Responde ${oppName}`;
    case 'deciding_pass':
      return state.starterSeat === mySeat ? '¿Pasar nota o nueva ronda?' : `Decide ${oppName}`;
    case 'passed_answering':
      return state.paper.holderSeat === mySeat
        ? 'Leé la nota, elegí SÍ o NO y cerrá la ronda'
        : `${oppName} está leyendo tu nota`;
    case 'round_complete':
      return 'Ronda cerrada';
  }
}

export function TableHud({
  seat,
  tableState,
  notice,
  decisionSuppressed,
  sfxEnabled,
  musicEnabled,
  onOpenWriteNote,
  onNextRound,
  onOpenReadNote,
  onCloseRound,
  onGesture,
  onThrowCat,
  onToggleSfx,
  onToggleMusic
}: TableHudProps) {
  const mySeat: SeatRole = seat ?? 'host';
  const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
  const me = tableState?.players[mySeat];
  const opp = tableState?.players[oppSeat];

  const turnBanner = getTurnBanner(tableState, mySeat);
  const showDecidePass =
    tableState?.phase === 'deciding_pass' && tableState.starterSeat === mySeat;
  const showReceiverActions =
    tableState?.phase === 'passed_answering' && tableState.paper.holderSeat === mySeat;
  const showRoundComplete = tableState?.phase === 'round_complete';
  const [decisionMinimized, setDecisionMinimized] = useState(false);

  useEffect(() => {
    setDecisionMinimized(tableState?.phase === 'round_complete');
  }, [tableState?.phase, showDecidePass, showReceiverActions, showRoundComplete]);

  const oppStatusLabel = opp?.connected ? 'En línea' : 'Asiento vacío';

  return (
    <div className="hud-layer">
      <div className="hud-top-stack">
        <header className="hud-strip">
          <div className="hud-player-pill">
            <span className={`status-dot ${opp?.connected ? 'online' : 'offline'}`} />
            <span>{oppStatusLabel}</span>
          </div>

          <div className="turn-banner" role="status" aria-live="polite">
            {turnBanner}
          </div>

          <span className="hud-round-chip">Ronda {tableState?.round ?? 1}</span>
        </header>

        {notice ? (
          <div className="hud-toast" role="status" aria-live="polite">
            {notice}
          </div>
        ) : null}

        <TurnDecisionWindow
          showDecidePass={showDecidePass}
          showReceiverActions={showReceiverActions}
          showRoundComplete={showRoundComplete}
          myChoice={me?.paddle ?? null}
          suppressed={decisionSuppressed}
          minimized={decisionMinimized}
          onMinimize={() => setDecisionMinimized(true)}
          onExpand={() => setDecisionMinimized(false)}
          onOpenWriteNote={onOpenWriteNote}
          onNextRound={onNextRound}
          onOpenReadNote={onOpenReadNote}
          onCloseRound={onCloseRound}
        />
      </div>

      <footer className="hud-bottom">
        <div className="hud-group">
          <button
            type="button"
            className="pixel-btn secondary"
            disabled={!opp?.connected}
            onClick={onThrowCat}
          >
            Tirar gatito
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={() => onGesture('tap_wood')}
          >
            Hacer toc-toc
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={() => onGesture('wiggle_fingers')}
          >
            Mover dedos
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={() => onGesture('wave')}
          >
            Saludar
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={() => onGesture('clap')}
          >
            Aplaudir
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={() => onGesture('high_five')}
          >
            Chocar los 5
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={() => onGesture('heart')}
          >
            Mandar corazón
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={() => onGesture('shrug')}
          >
            No sé
          </button>
          <button
            type="button"
            className={`pixel-btn ${sfxEnabled ? 'active' : ''}`}
            aria-pressed={sfxEnabled}
            onClick={onToggleSfx}
          >
            Efectos
          </button>
          <button
            type="button"
            className={`pixel-btn ${musicEnabled ? 'active' : ''}`}
            aria-pressed={musicEnabled}
            onClick={onToggleMusic}
          >
            Música
          </button>
        </div>
      </footer>
    </div>
  );
}
