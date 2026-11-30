import Phaser from 'phaser';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type ArmStyle,
  type DrinkChoice,
  type NoteComposeState,
  type SeatRole,
  type TableState
} from '../../shared/protocol.js';
import { PALETTE } from './art/pixelSprites.js';
import { RetroAudio } from './audio/retroAudio.js';
import { DesktopGuard } from './components/DesktopGuard.js';
import { LobbyDialog } from './components/LobbyDialog.js';
import { NoteDialog } from './components/NoteDialog.js';
import { TableHud } from './components/TableHud.js';
import { GameClient } from './net/gameClient.js';
import { BootScene } from './scenes/BootScene.js';
import { TableScene, type SceneBridge } from './scenes/TableScene.js';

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
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [noteOpen, setNoteOpen] = useState(false);
  const [noteMode, setNoteMode] = useState<'write' | 'read'>('write');
  const [noteDraft, setNoteDraft] = useState('');
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(false);

  const gameRootRef = useRef<HTMLDivElement>(null);
  const clientRef = useRef<GameClient | null>(null);
  const audioRef = useRef<RetroAudio | null>(null);
  const sceneRef = useRef<TableScene | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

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
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!isDesktop || !gameRootRef.current) {
      return;
    }

    const client = new GameClient();
    const audio = new RetroAudio();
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
        setNoteMode('read');
        setNoteOpen(true);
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
      fps: {
        target: 60,
        forceSetTimeOut: true
      },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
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

    client.setHandlers({
      onLobbyInfo: ({ suggestedSeat: nextSeat, radminIp: ip, state }) => {
        setSuggestedSeat(nextSeat);
        setRadminIp(ip);
        setTableState(state);
        setLobbyOpen(true);
      },
      onWelcome: ({ seat: assignedSeat, radminIp: ip, state }) => {
        setSeat(assignedSeat);
        setRadminIp(ip);
        setTableState(state);
        setLobbyError(null);
        setLobbyOpen(false);
        sceneRef.current?.setLocalSeat(assignedSeat);
        sceneRef.current?.applyState(state);
      },
      onState: (state) => {
        setTableState(state);
        sceneRef.current?.applyState(state);
        if (
          state.phase === 'answering' ||
          state.phase === 'waiting_peer' ||
          state.phase === 'round_complete'
        ) {
          setNoteOpen(false);
          setNoteDraft('');
        }
      },
      onFx: ({ actorSeat, kind, key, variant, targetSeat }) => {
        sceneRef.current?.handleFx(actorSeat, kind, key, variant, targetSeat);
      },
      onError: (code, message) => {
        if (code === 'INVALID_HELLO' || code === 'SEAT_TAKEN') {
          client.clearSession();
        }
        setLobbyError(message);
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
      sceneRef.current = null;
      client.dispose();
      audio.dispose();
      game.destroy(true);
    };
  }, [isDesktop, showNotice]);

  const handleLobbySubmit = useCallback(
    (nickname: string, armStyle: ArmStyle, drinkStyle: DrinkChoice) => {
      setLobbyError(null);
      clientRef.current?.sendHello(nickname, armStyle, drinkStyle);
    },
    []
  );

  const handleWritingChange = useCallback((mode: NoteComposeState) => {
    clientRef.current?.setWriting(mode);
  }, []);

  const handleSubmitQuestion = useCallback((cleanNote: string) => {
    setNoteOpen(false);
    setNoteDraft('');
    clientRef.current?.passQuestion(cleanNote);
  }, []);

  if (!isDesktop) {
    return <DesktopGuard />;
  }

  const mySeat = seat ?? 'host';
  const authorSeat = tableState?.paper.authorSeat;
  const authorName = authorSeat ? tableState?.players[authorSeat].nickname || 'Jugador' : 'Jugador';

  return (
    <main className="table-viewport">
      <div id="game-root" ref={gameRootRef} aria-label="Mesa de juego PrettyDecision" />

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
        onCloseRound={() => clientRef.current?.closePaper()}
        onGesture={(g) => clientRef.current?.triggerGesture(g)}
        onThrowCat={() => clientRef.current?.throwCat()}
        onToggleSfx={() => {
          if (audioRef.current) {
            setSfxEnabled(audioRef.current.toggleSfx());
          }
        }}
        onToggleMusic={() => {
          if (audioRef.current) {
            setMusicEnabled(audioRef.current.toggleMusic());
          }
        }}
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
        draft={noteDraft}
        readText={tableState?.paper.questionText ?? ''}
        authorName={authorName}
        onDraftChange={setNoteDraft}
        onCloseModal={() => setNoteOpen(false)}
        onWritingChange={handleWritingChange}
        onSubmitQuestion={handleSubmitQuestion}
      />
    </main>
  );
}
