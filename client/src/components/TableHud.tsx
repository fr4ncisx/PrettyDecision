import { useEffect, useRef } from 'react';
import type { GestureType, SeatRole, TableState } from '../../../shared/protocol.js';
import { getTurnBanner } from './hudHelpers.js';
import { TurnDecisionWindow } from './TurnDecisionWindow.js';

const actions: ReadonlyArray<{ gesture: GestureType; label: string }> = [
  { gesture: 'tap_wood', label: 'Hacer toc-toc' },
  { gesture: 'wiggle_fingers', label: 'Mover dedos' },
  { gesture: 'wave', label: 'Saludar' },
  { gesture: 'clap', label: 'Aplaudir' },
  { gesture: 'high_five', label: 'Chocar los 5' },
  { gesture: 'heart', label: 'Mandar corazón' },
  { gesture: 'shrug', label: 'No sé' },
  { gesture: 'thumbs_up', label: 'Pulgar arriba' }
];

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
  onGesture: (gesture: GestureType) => void;
  onHeartPressStart?: () => void;
  onHeartPressEnd?: () => void;
  onThrowCat: () => void;
  onToggleSfx: () => void;
  onToggleMusic: () => void;
  onYieldRadio?: () => void;
  onDeclineRadioRequest?: () => void;
}

interface RadioRequestBannerProps {
  readonly showYieldPrompt: boolean;
  readonly showWaiting: boolean;
  readonly requesterName: string;
  readonly holderName: string;
  readonly onYieldRadio?: () => void;
  readonly onDeclineRadioRequest?: () => void;
}

function RadioRequestBanner({
  showYieldPrompt,
  showWaiting,
  requesterName,
  holderName,
  onYieldRadio,
  onDeclineRadioRequest
}: Readonly<RadioRequestBannerProps>) {
  if (showYieldPrompt) {
    return (
      <div className="hud-toast hud-radio-request" role="alert">
        <span>{requesterName} quiere usar la radio</span>
        <div className="hud-radio-actions">
          <button type="button" className="pixel-btn primary" onClick={onYieldRadio}>
            Ceder
          </button>
          <button type="button" className="pixel-btn secondary" onClick={onDeclineRadioRequest}>
            Seguir usando
          </button>
        </div>
      </div>
    );
  }
  if (showWaiting) {
    return (
      <div className="hud-toast" role="status" aria-live="polite">
        Esperando que {holderName} ceda la radio...
      </div>
    );
  }
  return null;
}

interface GestureActionButtonProps {
  readonly gesture: GestureType;
  readonly label: string;
  readonly onGesture: (gesture: GestureType) => void;
  readonly onHeartPressStart?: () => void;
  readonly onHeartPressEnd?: () => void;
  readonly heartPointerHeldRef: { current: boolean };
}

function GestureActionButton({
  gesture,
  label,
  onGesture,
  onHeartPressStart,
  onHeartPressEnd,
  heartPointerHeldRef
}: Readonly<GestureActionButtonProps>) {
  if (gesture !== 'heart' || !onHeartPressStart) {
    return (
      <button type="button" className="pixel-btn" onClick={() => onGesture(gesture)}>
        {label}
      </button>
    );
  }
  return (
    <button
      type="button"
      className="pixel-btn"
      onPointerDown={(event) => {
        if (event.button !== 0) {
          return;
        }
        heartPointerHeldRef.current = true;
        onHeartPressStart();
      }}
      onKeyDown={(event) => {
        if (!event.repeat && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          heartPointerHeldRef.current = true;
          onHeartPressStart();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          heartPointerHeldRef.current = false;
          onHeartPressEnd?.();
        }
      }}
    >
      {label}
    </button>
  );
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
  onGesture,
  onHeartPressStart,
  onHeartPressEnd,
  onThrowCat,
  onToggleSfx,
  onToggleMusic,
  onYieldRadio,
  onDeclineRadioRequest
}: Readonly<TableHudProps>) {
  const heartPointerHeldRef = useRef(false);

  useEffect(() => {
    const finishHeartPress = () => {
      if (!heartPointerHeldRef.current) {
        return;
      }
      heartPointerHeldRef.current = false;
      onHeartPressEnd?.();
    };
    window.addEventListener('pointerup', finishHeartPress);
    window.addEventListener('pointercancel', finishHeartPress);
    window.addEventListener('blur', finishHeartPress);
    return () => {
      window.removeEventListener('pointerup', finishHeartPress);
      window.removeEventListener('pointercancel', finishHeartPress);
      window.removeEventListener('blur', finishHeartPress);
    };
  }, [onHeartPressEnd]);
  const mySeat: SeatRole = seat ?? 'host';
  const oppSeat: SeatRole = mySeat === 'host' ? 'guest' : 'host';
  const opp = tableState?.players[oppSeat];

  const turnBanner = getTurnBanner(tableState, mySeat);
  const showWriterTurn = tableState?.phase === 'writing_note' && tableState.starterSeat === mySeat;
  const showReceiverActions =
    tableState?.phase === 'passed_answering' && tableState.paper.holderSeat === mySeat;
  const showRoundComplete = tableState?.phase === 'round_complete';
  const radioRequestBy = tableState?.radioRequestBy ?? null;
  const showRadioYieldPrompt =
    Boolean(seat && tableState?.radioHolder === seat && radioRequestBy && radioRequestBy !== seat);
  const radioRequesterName =
    radioRequestBy ? tableState?.players[radioRequestBy].nickname || 'Tu acompañante' : 'Tu acompañante';
  const showRadioWaiting =
    Boolean(seat && radioRequestBy === seat && tableState?.radioHolder && tableState.radioHolder !== seat);
  const radioHolderName =
    tableState?.radioHolder ? tableState.players[tableState.radioHolder].nickname || 'Tu acompañante' : 'Tu acompañante';

  return (
    <div className="hud-layer">
      <div className="hud-top-stack">
        <header className="hud-strip">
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

        <RadioRequestBanner
          showYieldPrompt={showRadioYieldPrompt}
          showWaiting={showRadioWaiting}
          requesterName={radioRequesterName}
          holderName={radioHolderName}
          onYieldRadio={onYieldRadio}
          onDeclineRadioRequest={onDeclineRadioRequest}
        />

        <TurnDecisionWindow
          showWriterTurn={showWriterTurn}
          showReceiverActions={showReceiverActions}
          readAgain={Boolean(tableState?.paper.answerReady)}
          showRoundComplete={showRoundComplete}
          suppressed={decisionSuppressed}
          onOpenWriteNote={onOpenWriteNote}
          onNextRound={onNextRound}
          onOpenReadNote={onOpenReadNote}
        />
      </div>

      <footer className="hud-bottom" aria-label="Controles de la mesa">
        <fieldset className="hud-cat-group" aria-label="Peluche">
          <button type="button" className="pixel-btn primary" disabled={!opp?.connected} onClick={onThrowCat}>
            Tirar gatito
          </button>
        </fieldset>
        <fieldset className="hud-actions" aria-label="Acciones">
          {actions.map(({ gesture, label }) => (
            <GestureActionButton
              key={gesture}
              gesture={gesture}
              label={label}
              onGesture={onGesture}
              onHeartPressStart={onHeartPressStart}
              onHeartPressEnd={onHeartPressEnd}
              heartPointerHeldRef={heartPointerHeldRef}
            />
          ))}
        </fieldset>
        <fieldset className="hud-audio" aria-label="Audio">
          <button
            type="button"
            className={`pixel-btn hud-audio-icon ${sfxEnabled ? 'active' : ''}`}
            aria-label={`Efectos ${sfxEnabled ? 'activados' : 'silenciados'}`}
            data-tooltip="Efectos"
            aria-pressed={sfxEnabled}
            onClick={onToggleSfx}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" shapeRendering="crispEdges" fill="currentColor">
              <path d="M2 6h3l4-4v12L5 10H2V6z" />
              {sfxEnabled ? (
                <path d="M11 5h1v6h-1V5zm2-2h1v10h-1V3z" />
              ) : (
                <path d="M11 5h1v1h1v1h1V6h1V5h1v1h-1v1h-1v2h1v1h1v1h-1v-1h-1V9h-1v1h-1v1h-1v-1h1V9h1V7h-1V6h-1V5z" />
              )}
            </svg>
          </button>
          <button
            type="button"
            className={`pixel-btn hud-audio-icon ${musicEnabled ? 'active' : ''}`}
            aria-label={`Música de la radio ${musicEnabled ? 'activada' : 'desactivada'}`}
            data-tooltip="Música (Radio)"
            aria-pressed={musicEnabled}
            onClick={onToggleMusic}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" shapeRendering="crispEdges" fill="currentColor">
              <path d="M6 2h8v2H8v7H6V2zm6 2h2v7h-2V4z" />
              <rect x="3" y="10" width="4" height="3" />
              <rect x="10" y="9" width="4" height="3" />
              {!musicEnabled && <path d="M2 2h2v2H2V2zm2 2h2v2H4V4zm2 2h2v2H6V6zm2 2h2v2H8V8zm2 2h2v2h-2v-2zm2 2h2v2h-2v-2z" />}
            </svg>
          </button>
        </fieldset>
      </footer>
    </div>
  );
}
