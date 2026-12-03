import Phaser from 'phaser';
import { useCallback, useEffect, useRef, useState } from 'react';
import pkg from '../../package.json';
import {
  type ArmStyle,
  type DrinkChoice,
  type GameStartMode,
  type GuessWhoPrivateState,
  type NoteComposeState,
  type SeatRole,
  type TableState
} from '../../shared/protocol.js';
import { PALETTE } from './art/pixelSprites.js';
import { RetroAudio } from './audio/retroAudio.js';
import { DesktopGuard } from './components/DesktopGuard.js';
import { LobbyDialog } from './components/LobbyDialog.js';
import { GuessWhoControls } from './components/GuessWhoControls.js';
import { NoteDialog } from './components/NoteDialog.js';
import { getNoteTurnKey } from './components/noteFlow.js';
import { TableHud } from './components/TableHud.js';
import {
  formatDisplayVersion,
  isGuessWhoAnswerMismatchNotice,
  shouldPreventTextSelection
} from './components/hudHelpers.js';
import { GameClient } from './net/gameClient.js';
import { BootScene } from './scenes/BootScene.js';
import { TableScene, type SceneBridge } from './scenes/TableScene.js';
import {
  loadAudioSettings,
  saveAudioSettings,
  saveProfile,
  updateSavedProfileDrinkStyle
} from './storage/localPreferences.js';
import {
  completeHeartPressCooldown,
  consumeHeartPressIdleTimeout,
  createHeartPressState,
  handleHeartPressDown,
  handleHeartPressUp,
  HEART_CHARGE_RELEASE_MS,
  HEART_MAX_COMBO_LEVEL,
  type HeartPressState
} from './scenes/rigs/heartAnimationLayout.js';

function checkDesktopDevice(): boolean {
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const canHover = window.matchMedia('(hover: hover)').matches;
  return finePointer && canHover && window.innerWidth >= 720;
}

export function App() {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => checkDesktopDevice());
  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [suggestedSeat, setSuggestedSeat] = useState<SeatRole | null>(null);
  const [seat, setSeat] = useState<SeatRole | null>(null);
  const [radminIp, setRadminIp] = useState('127.0.0.1');
  const [tableState, setTableState] = useState<TableState | null>(null);
  const [lobbyError, setLobbyError] = useState<{ code: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [noteOpen, setNoteOpen] = useState(false);
  const [noteMode, setNoteMode] = useState<'write' | 'read'>('write');
  const [noteDraft, setNoteDraft] = useState('');
  const [openedNoteTurns, setOpenedNoteTurns] = useState<ReadonlySet<string>>(() => new Set());
  const [guessWhoPrivateState, setGuessWhoPrivateState] = useState<GuessWhoPrivateState | null>(null);
  const [guessWhoAnswerError, setGuessWhoAnswerError] = useState<string | null>(null);
  const [initialAudioSettings] = useState(() => loadAudioSettings());
  const [sfxEnabled, setSfxEnabled] = useState(initialAudioSettings.sfxEnabled);
  const [musicEnabled, setMusicEnabled] = useState(initialAudioSettings.musicEnabled);

  const gameRootRef = useRef<HTMLDivElement>(null);
  const clientRef = useRef<GameClient | null>(null);
  const audioRef = useRef<RetroAudio | null>(null);
  const sceneRef = useRef<TableScene | null>(null);
  const latestSeatRef = useRef<SeatRole | null>(null);
  const latestStateRef = useRef<TableState | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const heartPressRef = useRef<HeartPressState>(createHeartPressState());
  const heartIdleTimerRef = useRef<number | null>(null);
  const heartMaxReleaseTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    const onResize = () => {
      setIsDesktop(checkDesktopDevice());
    };
    const onSelectStart = (event: Event) => {
      if (shouldPreventTextSelection(event.target as { tagName?: string } | null)) {
        event.preventDefault();
      }
    };
    const onSelectAllKey = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'a' &&
        shouldPreventTextSelection(event.target as { tagName?: string } | null)
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('selectstart', onSelectStart);
    document.addEventListener('keydown', onSelectAllKey);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('selectstart', onSelectStart);
      document.removeEventListener('keydown', onSelectAllKey);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;
    let initialBuildId: string | null = null;

    const pollHealth = async () => {
      try {
        const res = await fetch('/health', { cache: 'no-store' });
        if (!res.ok) {
          return;
        }
        const data = (await res.json()) as { dev?: boolean; buildId?: string };
        if (cancelled || !data.dev || !data.buildId) {
          return;
        }
        if (initialBuildId === null) {
          initialBuildId = data.buildId;
          timer = window.setInterval(() => {
            void pollHealth();
          }, 1000);
          return;
        }
        if (data.buildId !== initialBuildId) {
          window.location.reload();
        }
      } catch {
      }
    };

    void pollHealth();
    return () => {
      cancelled = true;
      if (timer !== null) {
        window.clearInterval(timer);
      }
    };
  }, []);

  useEffect(() => {
    if (tableState?.phase === 'writing_note' && seat === tableState.starterSeat) {
      setNoteMode('write');
      setNoteDraft('');
      setNoteOpen(true);
    }
  }, [seat, tableState?.phase, tableState?.round, tableState?.starterSeat]);

  useEffect(() => {
    sceneRef.current?.setNoteOverlayOpen(noteOpen);
    if (noteOpen && seat && latestStateRef.current?.acRemoteHolder === seat) {
      clientRef.current?.releaseAcRemote();
    }
    if (noteOpen && seat && latestStateRef.current?.radioHolder === seat) {
      clientRef.current?.releaseRadio();
    }
  }, [noteOpen, seat]);

  useEffect(() => {
    if (!isDesktop || !gameRootRef.current) {
      return;
    }

    const client = new GameClient();
    const audio = new RetroAudio(loadAudioSettings());
    clientRef.current = client;
    audioRef.current = audio;

    const bridge: SceneBridge = {
      client,
      audio,
      onSceneReady: (readyScene) => {
        sceneRef.current = readyScene;
        const currentSeat = client.getSeat();
        const currentState = client.getState();
        if (currentSeat) {
          readyScene.setLocalSeat(currentSeat);
        }
        if (currentState) {
          readyScene.applyState(currentState);
        }
      },
      onOpenNote: () => {
        const currentState = latestStateRef.current;
        const currentSeat = latestSeatRef.current;
        if (currentState?.phase === 'writing_note' && currentSeat === currentState.starterSeat) {
          setNoteMode('write');
          setNoteOpen(true);
          return;
        }
        if (currentState?.phase === 'passed_answering' && currentSeat === currentState.paper.holderSeat) {
          setNoteMode('read');
          setNoteOpen(true);
        }
      },
      onNotice: showNotice
    };

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: gameRootRef.current,
      width: 1920,
      height: 1080,
      backgroundColor: PALETTE.voidBg,
      pixelArt: false,
      antialias: true,
      roundPixels: false,
      autoFocus: false,
      input: {
        windowEvents: false
      },
      fps: {
        target: 60,
        forceSetTimeOut: true
      },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.NO_CENTER,
        width: 1920,
        height: 1080
      },
      scene: [BootScene, TableScene]
    });

    if (game.sound) {
      game.sound.pauseOnBlur = false;
    }

    const keepRunning = () => {
      game.isPaused = false;
      game.loop.focus();
      game.loop.resume();
    };
    game.events.on(Phaser.Core.Events.BLUR, keepRunning);
    game.events.on(Phaser.Core.Events.PAUSE, keepRunning);

    const onVisibilityChange = () => {
      if (!document.hidden) {
        game.loop.resetDelta();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    game.registry.set('bridge', bridge);

    let prevTurnRound = -1;
    let prevTurnStarter: SeatRole | null = null;

    client.setHandlers({
      onLobbyInfo: ({ suggestedSeat: nextSeat, radminIp: ip, state }) => {
        setSuggestedSeat(nextSeat);
        setRadminIp(ip);
        setTableState(state);
        setLobbyOpen(true);
      },
      onWelcome: ({ seat: assignedSeat, radminIp: ip, state }) => {
        prevTurnRound = state.round;
        prevTurnStarter = state.starterSeat;
        latestSeatRef.current = assignedSeat;
        latestStateRef.current = state;
        setSeat(assignedSeat);
        setRadminIp(ip);
        setTableState(state);
        setLobbyError(null);
        setLobbyOpen(false);
        sceneRef.current?.setLocalSeat(assignedSeat);
        sceneRef.current?.applyState(state);
      },
      onState: (state) => {
        const roundChanged = state.round !== prevTurnRound || state.starterSeat !== prevTurnStarter;
        prevTurnRound = state.round;
        prevTurnStarter = state.starterSeat;
        latestStateRef.current = state;
        setTableState(state);
        sceneRef.current?.applyState(state);
        if (
          state.phase === 'waiting_peer' ||
          state.phase === 'writing_note'
        ) {
          setGuessWhoPrivateState(null);
          sceneRef.current?.setGuessWhoPrivateState(null);
        }
        if (state.phase !== 'guess_who_answer') {
          setGuessWhoAnswerError(null);
        }
        if (state.phase === 'waiting_peer' || state.phase === 'round_complete' || roundChanged) {
          setNoteOpen(false);
          setNoteDraft('');
        }
        if (state.phase === 'waiting_peer' || state.phase === 'guess_who' || roundChanged) {
          setOpenedNoteTurns(new Set());
        }
      },
      onGuessWhoPrivateState: (privateState) => {
        setGuessWhoPrivateState(privateState);
        sceneRef.current?.setGuessWhoPrivateState(privateState);
      },
      onFx: ({ actorSeat, kind, key, variant, targetSeat }) => {
        if (kind === 'prop' && key === 'drink_switch' && actorSeat === latestSeatRef.current) {
          const updatedDrink = latestStateRef.current?.players[actorSeat].drinkStyle;
          if (updatedDrink) {
            updateSavedProfileDrinkStyle(updatedDrink);
          }
        }
        sceneRef.current?.handleFx(actorSeat, kind, key, variant, targetSeat);
      },
      onError: (code, message) => {
        if (code === 'INVALID_HELLO' || code === 'INVALID_NICKNAME' || code === 'GENDER_TAKEN' || code === 'SEAT_TAKEN') {
          client.clearSession();
        }
        if (isGuessWhoAnswerMismatchNotice(message)) {
          setGuessWhoAnswerError(message);
          return;
        }
        setLobbyError({ code, message });
        showNotice(message);
      },
      onStatus: (status) => {
        if (status === 'disconnected') {
          showNotice('Conexión perdida. Reconectando...');
        }
      }
    });

    client.connect();

    const onResizeScale = () => game.scale.refresh();
    window.addEventListener('resize', onResizeScale);

    const unlockAudio = () => {
      audio.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { capture: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockAudio, { capture: true });
      window.removeEventListener('keydown', unlockAudio, { capture: true });
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onResizeScale);
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      if (heartIdleTimerRef.current !== null) {
        window.clearTimeout(heartIdleTimerRef.current);
      }
      if (heartMaxReleaseTimerRef.current !== null) {
        window.clearTimeout(heartMaxReleaseTimerRef.current);
      }
      sceneRef.current = null;
      client.dispose();
      audio.dispose();
      game.destroy(true);
    };
  }, [isDesktop, showNotice]);

  const handleLobbySubmit = useCallback(
    (
      nickname: string,
      armStyle: ArmStyle,
      drinkStyle: DrinkChoice,
      gameMode?: GameStartMode,
      options?: { preserveSavedArmStyle?: boolean }
    ) => {
      setLobbyError(null);
      if (options?.preserveSavedArmStyle) {
        updateSavedProfileDrinkStyle(drinkStyle);
      } else {
        saveProfile({ nickname, armStyle, drinkStyle });
      }
      clientRef.current?.sendHello(nickname, armStyle, drinkStyle, gameMode);
    },
    []
  );

  const handleWritingChange = useCallback((mode: NoteComposeState, length?: number) => {
    clientRef.current?.setWriting(mode, length);
  }, []);

  const handleSubmitQuestion = useCallback((cleanNote: string) => {
    setNoteOpen(false);
    setNoteDraft('');
    clientRef.current?.passQuestion(cleanNote);
  }, []);

  const handleMarkTurnOpened = useCallback((turnKey: string) => {
    setOpenedNoteTurns((prev) => {
      if (prev.has(turnKey)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(turnKey);
      return next;
    });
  }, []);

  const handlePlayOpenSound = useCallback(() => {
    audioRef.current?.playPaperFlip();
  }, []);

  const handlePlaySendSound = useCallback(() => {
    audioRef.current?.playPaperSlide();
  }, []);

  const handleReadyToAnswer = useCallback(() => {
    clientRef.current?.markPaperReadyToAnswer();
  }, []);

  const handleHeartPressStart = useCallback(() => {
    const result = handleHeartPressDown(heartPressRef.current, Date.now());
    heartPressRef.current = result.state;
    if (result.action === 'ignore') {
      return;
    }
    if (heartIdleTimerRef.current !== null) {
      window.clearTimeout(heartIdleTimerRef.current);
      heartIdleTimerRef.current = null;
    }
    clientRef.current?.triggerGesture('heart');
    if (result.level < HEART_MAX_COMBO_LEVEL) {
      heartIdleTimerRef.current = window.setTimeout(() => {
        heartIdleTimerRef.current = null;
        heartPressRef.current = consumeHeartPressIdleTimeout(heartPressRef.current);
      }, HEART_CHARGE_RELEASE_MS);
    }
  }, []);

  const handleHeartPressEnd = useCallback(() => {
    const now = Date.now();
    const result = handleHeartPressUp(heartPressRef.current, now);
    heartPressRef.current = result.state;
    if (result.action === 'none') {
      return;
    }
    if (heartIdleTimerRef.current !== null) {
      window.clearTimeout(heartIdleTimerRef.current);
      heartIdleTimerRef.current = null;
    }
    if (result.action === 'release_max') {
      if (heartMaxReleaseTimerRef.current !== null) {
        window.clearTimeout(heartMaxReleaseTimerRef.current);
        heartMaxReleaseTimerRef.current = null;
      }
      clientRef.current?.releaseHeart();
      return;
    }
    heartMaxReleaseTimerRef.current ??= window.setTimeout(() => {
      heartMaxReleaseTimerRef.current = null;
      heartPressRef.current = completeHeartPressCooldown(heartPressRef.current, Date.now());
      clientRef.current?.releaseHeart();
    }, result.delayMs);
  }, []);

  if (!isDesktop) {
    return <DesktopGuard />;
  }

  const authorSeat = tableState?.paper.authorSeat;
  const authorName = authorSeat ? tableState?.players[authorSeat].nickname || 'Jugador' : 'Jugador';
  const oppSeat: SeatRole = seat === 'host' ? 'guest' : 'host';
  const targetName = tableState?.players[oppSeat].nickname || '';
  const activeNoteTurnKey = getNoteTurnKey(tableState, noteMode);
  const displayVersion = formatDisplayVersion(pkg.version);

  return (
    <main className="table-viewport">
      <div id="game-root" ref={gameRootRef} aria-label="Mesa de juego PrettyDecision" />

      <div className="scene-overlay-frame">
        <GuessWhoControls
          open={
            tableState?.phase === 'guess_who' ||
            tableState?.phase === 'guess_who_answer' ||
            tableState?.phase === 'guess_who_discard' ||
            tableState?.phase === 'guess_who_complete'
          }
          seat={seat}
          tableState={tableState}
          privateState={guessWhoPrivateState}
          answerError={guessWhoAnswerError}
          onAskQuestion={(trait) => clientRef.current?.askGuessWho(trait)}
          onAnswerQuestion={(answer) => clientRef.current?.answerGuessWho(answer)}
          onGuessCharacter={(characterId) => clientRef.current?.guessWho(characterId)}
          onToggleCard={(id) => clientRef.current?.toggleGuessWhoCard(id)}
          onFinishDiscard={() => clientRef.current?.finishGuessWhoDiscard()}
          onContinue={(mode) => clientRef.current?.continueAfterGuessWho(mode)}
        />
      </div>

      <TableHud
        seat={seat}
        tableState={tableState}
        notice={notice}
        decisionSuppressed={lobbyOpen || noteOpen}
        sfxEnabled={sfxEnabled}
        musicEnabled={musicEnabled}
        onOpenWriteNote={() => {
          setNoteMode('write');
          setNoteOpen(true);
        }}
        onNextRound={() => clientRef.current?.nextRound()}
        onOpenReadNote={() => {
          setNoteMode('read');
          setNoteOpen(true);
        }}
        onGesture={(g) => clientRef.current?.triggerGesture(g)}
        onHeartPressStart={handleHeartPressStart}
        onHeartPressEnd={handleHeartPressEnd}
        onThrowCat={() => clientRef.current?.throwCat()}
        onToggleSfx={() => {
          if (audioRef.current) {
            const nextSfx = audioRef.current.toggleSfx();
            setSfxEnabled(nextSfx);
            saveAudioSettings({
              sfxEnabled: nextSfx,
              musicEnabled: audioRef.current.isMusicEnabled()
            });
          }
        }}
        onToggleMusic={() => {
          if (audioRef.current) {
            const nextMusic = audioRef.current.toggleMusic();
            setMusicEnabled(nextMusic);
            saveAudioSettings({
              sfxEnabled: audioRef.current.isSfxEnabled(),
              musicEnabled: nextMusic
            });
          }
        }}
        onYieldRadio={() => clientRef.current?.yieldRadio()}
        onDeclineRadioRequest={() => clientRef.current?.declineRadioRequest()}
      />

      <LobbyDialog
        open={lobbyOpen}
        suggestedSeat={suggestedSeat}
        radminIp={radminIp}
        tableState={tableState}
        serverError={lobbyError}
        onSubmit={handleLobbySubmit}
      />

      <NoteDialog
        open={noteOpen}
        mode={noteMode}
        turnKey={activeNoteTurnKey}
        openedTurnKeys={openedNoteTurns}
        draft={noteDraft}
        readText={tableState?.paper.questionText ?? ''}
        targetName={targetName}
        authorName={authorName}
        onMarkTurnOpened={handleMarkTurnOpened}
        onReadyToAnswer={handleReadyToAnswer}
        onPlayOpenSound={handlePlayOpenSound}
        onPlaySendSound={handlePlaySendSound}
        onDraftChange={setNoteDraft}
        onCloseModal={() => setNoteOpen(false)}
        onWritingChange={handleWritingChange}
        onSubmitQuestion={handleSubmitQuestion}
      />
      <span className="app-version" aria-label={`Versión ${displayVersion}`}>
        {displayVersion}
      </span>
    </main>
  );
}
