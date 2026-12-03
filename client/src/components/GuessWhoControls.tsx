import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type {
  GameStartMode,
  GuessWhoCharacterId,
  GuessWhoPrivateState,
  GuessWhoTrait,
  SeatRole,
  TableState
} from '../../../shared/protocol.js';
import {
  getAvailableGuessWhoTraits,
  getGuessWhoCharacter,
  getPendingGuessWhoDiscardIds,
  guessWhoTraitLabel,
  GUESS_WHO_CHARACTERS
} from '../../../shared/guessWho.js';
import {
  GUESS_WHO_CONTROLS_RECT,
  GUESS_WHO_INSPECTION_RECT,
  GUESS_WHO_SCENE_SIZE,
  getGuessWhoSecretCardRect,
  getGuessWhoTileRect,
  type GuessWhoRect
} from '../scenes/guessWhoLayout.js';
import {
  getGuessWhoRailMessage,
  getGuessWhoResultText
} from './hudHelpers.js';

interface GuessWhoControlsProps {
  open: boolean;
  seat: SeatRole | null;
  tableState: TableState | null;
  privateState: GuessWhoPrivateState | null;
  answerError: string | null;
  onAskQuestion: (trait: GuessWhoTrait) => void;
  onAnswerQuestion: (answer: boolean) => void;
  onGuessCharacter: (characterId: GuessWhoCharacterId) => void;
  onContinue: (mode: GameStartMode) => void;
  onToggleCard: (id: GuessWhoCharacterId) => void;
  onFinishDiscard: () => void;
}

function toSceneStyle(rect: GuessWhoRect): CSSProperties {
  return {
    left: `${(rect.x / GUESS_WHO_SCENE_SIZE.width) * 100}%`,
    top: `${(rect.y / GUESS_WHO_SCENE_SIZE.height) * 100}%`,
    width: `${(rect.width / GUESS_WHO_SCENE_SIZE.width) * 100}%`,
    height: `${(rect.height / GUESS_WHO_SCENE_SIZE.height) * 100}%`
  };
}

export function GuessWhoControls({
  open,
  seat,
  tableState,
  privateState,
  answerError,
  onAskQuestion,
  onAnswerQuestion,
  onGuessCharacter,
  onContinue,
  onToggleCard,
  onFinishDiscard
}: GuessWhoControlsProps) {
  const [hoveredCard, setHoveredCard] = useState<number | null>(null);
  const [focusedCard, setFocusedCard] = useState<number | null>(null);
  const [selectedGuess, setSelectedGuess] = useState<GuessWhoCharacterId | ''>('');
  const [turnAction, setTurnAction] = useState<'choose' | 'question' | 'guess'>('choose');
  const actionMenuRef = useRef<HTMLDivElement>(null);
  const restoreActionFocus = useRef(false);

  useEffect(() => {
    setHoveredCard(null);
    setFocusedCard(null);
  }, [open, seat]);

  useEffect(() => {
    if (turnAction === 'choose' && restoreActionFocus.current) {
      actionMenuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
      restoreActionFocus.current = false;
    }
  }, [turnAction]);

  useEffect(() => {
    setTurnAction('choose');
    setSelectedGuess('');
  }, [open, seat, tableState?.phase, tableState?.activeSeat]);

  if (!open || !seat || !tableState) {
    return null;
  }

  const { guessWho, phase, activeSeat, players } = tableState;
  const isMyTurn = phase === 'guess_who' && activeSeat === seat;
  const isAnswering = phase === 'guess_who_answer' && activeSeat === seat;
  const isDiscarding = phase === 'guess_who_discard' && activeSeat === seat;
  const pendingDiscardIds = new Set(
    isDiscarding ? getPendingGuessWhoDiscardIds(guessWho, seat) : []
  );
  const opponentSeat: SeatRole = seat === 'host' ? 'guest' : 'host';
  const opponentName = players[opponentSeat].nickname || 'la otra persona';
  const localSecretId = privateState?.secretCharacterId ?? guessWho.revealedCharacters?.[seat];
  const remainingIds = new Set(
    GUESS_WHO_CHARACTERS.filter(
      (character) => !guessWho.lowered[seat].includes(character.id) && !pendingDiscardIds.has(character.id)
    ).map((character) => character.id)
  );
  const effectiveSelectedGuess =
    selectedGuess && remainingIds.has(selectedGuess) && selectedGuess !== localSecretId ? selectedGuess : '';
  const availableTraits = getAvailableGuessWhoTraits(guessWho.history, seat);
  const resultText = getGuessWhoResultText(guessWho, players);
  const secretIndex = localSecretId
    ? GUESS_WHO_CHARACTERS.findIndex((character) => character.id === localSecretId)
    : -1;
  const showSecretSpotlight = isAnswering && Boolean(answerError) && secretIndex >= 0;
  const inspectedIndex = hoveredCard ?? focusedCard ?? (showSecretSpotlight ? secretIndex : null);
  const inspected = inspectedIndex === null ? null : GUESS_WHO_CHARACTERS[inspectedIndex];

  function renderGuessSelector(): ReactNode {
    return (
      <div className="guess-who-action-flow">
        <button
          type="button"
          className="guess-who-back"
          onClick={() => {
            restoreActionFocus.current = true;
            setSelectedGuess('');
            setTurnAction('choose');
          }}
        >
          Volver
        </button>
        <select
          autoFocus
          aria-label="Elegí el nombre del personaje"
          value={effectiveSelectedGuess}
          onChange={(event) => setSelectedGuess(event.target.value as GuessWhoCharacterId)}
        >
          <option value="">Elegí el personaje…</option>
          {GUESS_WHO_CHARACTERS.filter(
            (character) => remainingIds.has(character.id) && character.id !== localSecretId
          )
            .sort((a, b) => a.name.localeCompare(b.name, 'es'))
            .map((character) => (
              <option key={character.id} value={character.id}>
                {character.name}
              </option>
            ))}
        </select>
        {effectiveSelectedGuess ? (
          <button
            type="button"
            className="pixel-btn primary"
            onClick={() => {
              onGuessCharacter(effectiveSelectedGuess);
              setSelectedGuess('');
            }}
          >
            Adivinar a {getGuessWhoCharacter(effectiveSelectedGuess).name}
          </button>
        ) : null}
      </div>
    );
  }

  function renderTurnControls(): ReactNode {
    if (turnAction === 'choose') {
      return (
        <div className="guess-who-action-menu" ref={actionMenuRef}>
          <button
            type="button"
            className="pixel-btn primary"
            disabled={availableTraits.length === 0}
            title={availableTraits.length === 0 ? 'Ya hiciste todas las preguntas.' : undefined}
            onClick={() => setTurnAction('question')}
          >
            Hacer una pregunta
          </button>
          <button
            type="button"
            className="pixel-btn secondary"
            onClick={() => setTurnAction('guess')}
          >
            Ya sé quién es
          </button>
        </div>
      );
    }

    if (turnAction === 'guess') {
      return renderGuessSelector();
    }

    return (
      <div className="guess-who-action-flow">
        <button
          type="button"
          className="guess-who-back"
          onClick={() => {
            restoreActionFocus.current = true;
            setSelectedGuess('');
            setTurnAction('choose');
          }}
        >
          Volver
        </button>
        <select
          autoFocus
          aria-label="Elegí una pregunta"
          value=""
          onChange={(event) => onAskQuestion(event.target.value as GuessWhoTrait)}
        >
          <option value="" disabled>
            Elegí una pregunta…
          </option>
          {availableTraits.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  function renderPhaseBody(): ReactNode {
    if (phase === 'guess_who_complete') {
      return (
        <div className="guess-who-complete-stack" role="status" aria-live="polite">
          <strong className="guess-who-complete-result">{resultText}</strong>
          <div className="guess-who-complete-actions">
            <button type="button" className="pixel-btn primary" onClick={() => onContinue('guess_who')}>
              Nueva partida
            </button>
            <button type="button" className="pixel-btn secondary" onClick={() => onContinue('notes')}>
              Jugar a las notas
            </button>
          </div>
        </div>
      );
    }

    if (phase === 'guess_who_discard') {
      const remainingToLower = pendingDiscardIds.size;
      const railMessage = getGuessWhoRailMessage(phase, guessWho, players);
      return (
        <div className="guess-who-discard-stack">
          {railMessage ? (
            <p className="guess-who-discard-context" aria-label={railMessage.ariaLabel}>
              {railMessage.text}
            </p>
          ) : null}
          {isDiscarding ? (
            turnAction === 'guess' ? (
              renderGuessSelector()
            ) : (
              <>
                <strong className="guess-who-discard-instruction">
                  {remainingToLower > 0
                    ? `Bajá ${
                        remainingToLower === 1
                          ? '1 tarjeta resaltada'
                          : `${remainingToLower} tarjetas resaltadas`
                      }.`
                    : 'Listo para continuar.'}
                </strong>
                <div className="guess-who-discard-actions">
                  {remainingToLower === 0 ? (
                    <button
                      type="button"
                      className="pixel-btn primary guess-who-finish-btn"
                      onClick={onFinishDiscard}
                    >
                      Terminar turno
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="pixel-btn secondary guess-who-finish-btn"
                    onClick={() => setTurnAction('guess')}
                  >
                    Ya sé quién es
                  </button>
                </div>
              </>
            )
          ) : (
            <p className="guess-who-waiting" role="status">
              La otra persona está bajando sus tarjetas.
            </p>
          )}
        </div>
      );
    }

    if (phase === 'guess_who_answer') {
      return isAnswering ? (
        <div className="guess-who-answer-stack">
          <div className="guess-who-answer-buttons" role="group" aria-label="Responder pregunta">
            <strong>{guessWho.pendingQuestion ? guessWhoTraitLabel(guessWho.pendingQuestion.trait) : 'Tu personaje'}</strong>
            <button type="button" className="pixel-btn primary" onClick={() => onAnswerQuestion(true)}>
              Sí
            </button>
            <button type="button" className="pixel-btn secondary" onClick={() => onAnswerQuestion(false)}>
              No
            </button>
          </div>
          {answerError ? (
            <p className="guess-who-answer-error" role="alert" aria-live="assertive">
              Respuesta incorrecta · {answerError}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="guess-who-waiting" role="status" aria-live="polite">
          Esperando que {players[activeSeat].nickname || 'la otra persona'} responda.
        </p>
      );
    }

    if (!isMyTurn) {
      return (
        <p className="guess-who-waiting" role="status">
          Turno de {opponentName}.
        </p>
      );
    }

    if (!privateState) {
      return (
        <p className="guess-who-waiting" role="status">
          Preparando tu personaje…
        </p>
      );
    }

    return (
      <div className="guess-who-turn-controls" role="group" aria-label={`Preguntar por el personaje de ${opponentName}`}>
        {renderTurnControls()}
      </div>
    );
  }

  return (
    <div className="guess-who-controls-layer">
      {GUESS_WHO_CHARACTERS.map((character, index) => {
        const lowered = guessWho.lowered[seat].includes(character.id);
        const rect = getGuessWhoTileRect('local', index, lowered);
        const canToggle = pendingDiscardIds.has(character.id);

        return (
          <button
            key={character.id}
            type="button"
            className={canToggle ? 'guess-who-card-hitbox suggested-discard' : 'guess-who-card-hitbox'}
            style={toSceneStyle(rect)}
            aria-label={canToggle ? `Bajar ${character.name}` : `Inspeccionar ${character.name}`}
            aria-pressed={lowered}
            title={character.name}
            aria-disabled={!canToggle}
            onMouseEnter={() => setHoveredCard(index)}
            onMouseLeave={() => setHoveredCard(null)}
            onFocus={() => setFocusedCard(index)}
            onBlur={() => setFocusedCard(null)}
            onClick={() => {
              if (canToggle) {
                onToggleCard(character.id);
              }
            }}
          />
        );
      })}

      {localSecretId && secretIndex >= 0 ? (
        <button
          type="button"
          className={showSecretSpotlight ? 'guess-who-card-hitbox secret-spotlight' : 'guess-who-card-hitbox'}
          style={toSceneStyle(getGuessWhoSecretCardRect('local'))}
          aria-label={`Inspeccionar tu personaje secreto: ${getGuessWhoCharacter(localSecretId).name}`}
          onMouseEnter={() => setHoveredCard(secretIndex)}
          onMouseLeave={() => setHoveredCard(null)}
          onFocus={() => setFocusedCard(secretIndex)}
          onBlur={() => setFocusedCard(null)}
        />
      ) : null}

      <div className="guess-who-control-rail" style={toSceneStyle(GUESS_WHO_CONTROLS_RECT)}>
        <div className="guess-who-control-card">
          {renderPhaseBody()}
          {phase !== 'guess_who_complete' && phase !== 'guess_who_discard' ? (() => {
            const railMessage = getGuessWhoRailMessage(phase, guessWho, players);
            return railMessage ? (
              <ol className="guess-who-history-rail" aria-label="Historial de preguntas y adivinanzas">
                <li aria-label={railMessage.ariaLabel} key={railMessage.key}>
                  {railMessage.text}
                </li>
              </ol>
            ) : null;
          })() : null}
        </div>
      </div>

      {inspected && inspectedIndex !== null ? (
        <aside
          className="guess-who-inspection"
          style={toSceneStyle(GUESS_WHO_INSPECTION_RECT)}
          aria-label={`Detalle de ${inspected.name}`}
        >
          <div
            className={`guess-who-inspection-card ${seat}${
              showSecretSpotlight && inspectedIndex === secretIndex ? ' secret-alert' : ''
            }`}
          >
            {showSecretSpotlight && inspectedIndex === secretIndex ? (
              <span className="guess-who-inspection-badge">Tu personaje secreto</span>
            ) : null}
            <div
              className="guess-who-inspection-portrait"
              style={{
                backgroundImage: "url('./assets/guess_who_portraits.webp')",
                backgroundPosition: `${(inspectedIndex % 6) * 20}% ${Math.floor(inspectedIndex / 6) * 25}%`
              }}
            />
            <strong>{inspected.name}</strong>
          </div>
        </aside>
      ) : null}

      <span className="visually-hidden" aria-live="polite">
        {localSecretId
          ? `Tu personaje secreto es ${getGuessWhoCharacter(localSecretId).name}. El rival no lo ve.`
          : 'Preparando tu personaje secreto.'}
      </span>
      <span className="visually-hidden">El tablero rival muestra los reversos de las tarjetas.</span>
    </div>
  );
}
