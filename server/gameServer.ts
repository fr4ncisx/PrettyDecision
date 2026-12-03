import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ServerWebSocket } from 'bun';
import {
  advanceCoffeeRefill,
  advanceMateCebar,
  areBothPlayersReady,
  createInitialState,
  joinPlayer,
  oppositeSeat,
  reconnectPlayer,
  vacateSeat
} from '../shared/gameMachine.js';
import { GUESS_WHO_CHARACTERS } from '../shared/guessWho.js';
import {
  CAT_VARIANT_COUNT,
  isValidArmStyle,
  isValidDrinkChoice,
  isValidGameStartMode,
  type ClientMessage,
  type FxEventKey,
  type GuessWhoCharacterId,
  type SeatRole,
  type ServerMessage,
  type TableState
} from '../shared/protocol.js';
import { createHttpHandler, type SocketData } from './httpRouter.js';
import { buildAllowedOrigins, isLoopbackIp, isRadminIp } from './radmin.js';
import { dispatchAuthenticatedMessage, type WsCommandContext } from './wsMessageRouter.js';

export interface GameServerOptions {
  radminIp: string | null;
  port: number;
  clientDistDir: string;
  bindHosts?: string[];
  allowLoopback?: boolean;
  allowLocalGuestParam?: boolean;
  extraOrigins?: string[];
  idleTimeoutSeconds?: number;
  devMode?: boolean;
}

export interface RunningGameServer {
  port: number;
  radminIp: string | null;
  idleTimeoutSeconds: number;
  urls: string[];
  getState: () => TableState;
  close: () => Promise<void>;
}

function sendJson(ws: ServerWebSocket<SocketData>, payload: ServerMessage): void {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

function parseClientMessage(raw: string): ClientMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.type !== 'string') {
      return null;
    }
    return parsed as ClientMessage;
  } catch {
    return null;
  }
}

function dealDistinctSecretCharacters(): Record<SeatRole, GuessWhoCharacterId | null> {
  const hostIndex = crypto.randomInt(GUESS_WHO_CHARACTERS.length);
  let guestIndex = crypto.randomInt(GUESS_WHO_CHARACTERS.length - 1);
  if (guestIndex >= hostIndex) {
    guestIndex += 1;
  }
  return {
    host: GUESS_WHO_CHARACTERS[hostIndex]?.id ?? null,
    guest: GUESS_WHO_CHARACTERS[guestIndex]?.id ?? null
  };
}

export async function startGameServer(options: GameServerOptions): Promise<RunningGameServer> {
  const allowLoopback = options.allowLoopback ?? true;
  const allowLocalGuestParam = options.allowLocalGuestParam ?? false;
  const devMode = options.devMode ?? false;
  const serverBootId = crypto.randomBytes(6).toString('hex');
  const distRoot = path.resolve(options.clientDistDir);

  let tableState = createInitialState();
  let lastCatVariant = -1;
  let guessWhoSecrets: Record<SeatRole, GuessWhoCharacterId | null> = { host: null, guest: null };

  const seatSockets: Record<SeatRole, ServerWebSocket<SocketData> | null> = {
    host: null,
    guest: null
  };
  const seatTokens: Record<SeatRole, string> = {
    host: crypto.randomBytes(16).toString('hex'),
    guest: crypto.randomBytes(16).toString('hex')
  };
  const refillTimers: Record<SeatRole, ReturnType<typeof setInterval> | null> = {
    host: null,
    guest: null
  };
  let pendingHighFive: { seat: SeatRole; timer: ReturnType<typeof setTimeout> } | null = null;
  const lobbySockets = new Set<ServerWebSocket<SocketData>>();

  let boundPort = options.port;
  const servers: Array<ReturnType<typeof Bun.serve<SocketData>>> = [];
  const bindTargets =
    options.bindHosts ??
    [
      ...(options.radminIp ? [options.radminIp] : []),
      ...(allowLoopback && options.radminIp !== '127.0.0.1' ? ['127.0.0.1'] : [])
    ];

  if (bindTargets.length === 0) {
    throw new Error('No hay ninguna interfaz Radmin VPN o loopback autorizada para enlazar.');
  }

  function clearRefillTimer(seat: SeatRole): void {
    const timer = refillTimers[seat];
    if (timer !== null) {
      clearInterval(timer);
      refillTimers[seat] = null;
    }
  }

  function clearPendingHighFive(): void {
    if (pendingHighFive) {
      clearTimeout(pendingHighFive.timer);
      pendingHighFive = null;
    }
  }

  function broadcastState(): void {
    const msg: ServerMessage = { type: 'state', serverNow: Date.now(), state: tableState };
    for (const seat of ['host', 'guest'] as const) {
      const sock = seatSockets[seat];
      if (sock) {
        sendJson(sock, msg);
      }
    }
    for (const waitingSock of lobbySockets) {
      sendJson(waitingSock, msg);
    }
  }

  function broadcastFx(
    actorSeat: SeatRole,
    kind: 'prop' | 'gesture' | 'cat',
    key: FxEventKey,
    variant?: number,
    targetSeat?: SeatRole
  ): void {
    const msg: ServerMessage = {
      type: 'fx',
      actorSeat,
      kind,
      key,
      ...(variant !== undefined ? { variant } : {}),
      ...(targetSeat !== undefined ? { targetSeat } : {})
    };
    for (const seat of ['host', 'guest'] as const) {
      const sock = seatSockets[seat];
      if (sock) {
        sendJson(sock, msg);
      }
    }
  }

  function sendPrivateGuessWhoState(targetSeat: SeatRole): void {
    const secretCharacterId = guessWhoSecrets[targetSeat];
    const socket = seatSockets[targetSeat];
    if (socket && secretCharacterId) {
      sendJson(socket, {
        type: 'guess_who:private_state',
        state: { secretCharacterId }
      });
    }
  }

  function pickNextCatVariant(targetSeat: SeatRole): number {
    const excluded = new Set<number>();
    if (lastCatVariant >= 0) {
      excluded.add(lastCatVariant);
    }
    const targetCurrent = tableState.cats[targetSeat];
    if (targetCurrent !== null) {
      excluded.add(targetCurrent);
    }
    const otherCurrent = tableState.cats[oppositeSeat(targetSeat)];
    if (otherCurrent !== null) {
      excluded.add(otherCurrent);
    }
    const candidates: number[] = [];
    for (let i = 0; i < CAT_VARIANT_COUNT; i++) {
      if (!excluded.has(i)) {
        candidates.push(i);
      }
    }
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
    lastCatVariant = chosen;
    return chosen;
  }

  function resolveSeat(meta: SocketData, sessionToken?: string): SeatRole | null {
    if (sessionToken) {
      if (sessionToken === seatTokens.host) {
        return 'host';
      }
      if (sessionToken === seatTokens.guest) {
        return 'guest';
      }
    }

    const isLocalClient =
      isLoopbackIp(meta.remoteIp) ||
      (options.radminIp !== null && meta.remoteIp === options.radminIp);

    if (isRadminIp(meta.remoteIp) && meta.remoteIp !== options.radminIp) {
      return 'guest';
    }

    if (isLocalClient) {
      if (meta.requestedSeatParam === 'guest' && allowLocalGuestParam) {
        return 'guest';
      }
      if (!seatSockets.host) {
        return 'host';
      }
      if (allowLocalGuestParam && !seatSockets.guest) {
        return 'guest';
      }
      return 'host';
    }

    return null;
  }

  function startDrinkProgressLoop(
    seat: SeatRole,
    intervalMs: number,
    advance: (state: TableState, targetSeat: SeatRole) => TableState,
    isActive: (state: TableState, targetSeat: SeatRole) => boolean
  ): void {
    clearRefillTimer(seat);
    refillTimers[seat] = setInterval(() => {
      const next = advance(tableState, seat);
      if (next === tableState) {
        clearRefillTimer(seat);
        return;
      }
      tableState = next;
      broadcastState();
      if (!isActive(tableState, seat)) {
        clearRefillTimer(seat);
      }
    }, intervalMs);
  }

  function handleHelloMessage(
    ws: ServerWebSocket<SocketData>,
    msg: Extract<ClientMessage, { type: 'hello' }>
  ): void {
    const meta = ws.data;
    const drinkValid = msg.drinkStyle === undefined || isValidDrinkChoice(msg.drinkStyle);
    const modeValid = msg.gameMode === undefined || isValidGameStartMode(msg.gameMode);
    if (typeof msg.nickname !== 'string' || !isValidArmStyle(msg.armStyle) || !drinkValid || !modeValid) {
      sendJson(ws, { type: 'error', code: 'BAD_HELLO', message: 'Datos de ingreso inválidos.' });
      return;
    }

    const assignedSeat = resolveSeat(meta, msg.sessionToken);
    if (!assignedSeat) {
      sendJson(ws, {
        type: 'error',
        code: 'UNAUTHORIZED_IP',
        message: 'Solo se permiten conexiones desde Radmin VPN.'
      });
      ws.close(1008, 'Unauthorized IP');
      return;
    }

    const existing = seatSockets[assignedSeat];
    let existingToClose: ServerWebSocket<SocketData> | null = null;
    if (existing && existing !== ws && existing.readyState === 1) {
      if (msg.sessionToken !== seatTokens[assignedSeat]) {
        sendJson(ws, { type: 'error', code: 'SEAT_TAKEN', message: 'Ese asiento ya está ocupado.' });
        ws.close(1008, 'Seat occupied');
        return;
      }
      existingToClose = existing;
    }

    const drinkStyle = msg.drinkStyle ?? 'coffee';
    const joined = existingToClose
      ? reconnectPlayer(tableState, assignedSeat, msg.nickname, msg.armStyle, drinkStyle)
      : joinPlayer(tableState, assignedSeat, msg.nickname, msg.armStyle, drinkStyle, msg.gameMode);

    if (!joined.ok) {
      sendJson(ws, {
        type: 'error',
        code: joined.errorCode ?? 'INVALID_HELLO',
        message: joined.error ?? 'No pudiste entrar a la mesa.'
      });
      return;
    }

    lobbySockets.delete(ws);
    meta.seat = assignedSeat;
    seatSockets[assignedSeat] = ws;
    existingToClose?.close(1000, 'Reconnected from new tab');

    const startsGuessWho = tableState.phase === 'waiting_peer' && joined.state.phase === 'guess_who';
    if (startsGuessWho) {
      guessWhoSecrets = dealDistinctSecretCharacters();
    }
    tableState = joined.state;

    sendJson(ws, {
      type: 'welcome',
      seat: assignedSeat,
      sessionToken: seatTokens[assignedSeat],
      radminIp: options.radminIp ?? '127.0.0.1',
      serverNow: Date.now(),
      state: tableState
    });

    if (startsGuessWho) {
      sendPrivateGuessWhoState('host');
      sendPrivateGuessWhoState('guest');
    } else if (['guess_who', 'guess_who_answer', 'guess_who_discard'].includes(tableState.phase)) {
      sendPrivateGuessWhoState(assignedSeat);
    }
    broadcastState();
  }

  const commandCtx: WsCommandContext = {
    getState: () => tableState,
    setState: (next) => {
      tableState = next;
    },
    getGuessWhoSecrets: () => guessWhoSecrets,
    dealGuessWhoSecrets: () => {
      guessWhoSecrets = dealDistinctSecretCharacters();
      sendPrivateGuessWhoState('host');
      sendPrivateGuessWhoState('guest');
    },
    clearGuessWhoSecrets: () => {
      guessWhoSecrets = { host: null, guest: null };
    },
    sendError: (ws, code, message) => sendJson(ws, { type: 'error', code, message }),
    broadcastState,
    broadcastFx,
    startCoffeeRefillLoop: (seat) =>
      startDrinkProgressLoop(seat, 760, advanceCoffeeRefill, (s, target) => s.players[target].coffeeRefilling),
    startMateCebarLoop: (seat) =>
      startDrinkProgressLoop(seat, 460, advanceMateCebar, (s, target) => s.players[target].mateCebando),
    clearDrinkProgressLoop: clearRefillTimer,
    handleHighFive: (seat) => {
      if (pendingHighFive && pendingHighFive.seat !== seat) {
        clearPendingHighFive();
        broadcastFx(seat, 'gesture', 'high_five_hit');
        return;
      }
      clearPendingHighFive();
      pendingHighFive = {
        seat,
        timer: setTimeout(() => {
          pendingHighFive = null;
        }, 2600)
      };
      broadcastFx(seat, 'gesture', 'high_five');
    },
    clearPendingHighFiveForSeat: (seat) => {
      if (pendingHighFive?.seat === seat) {
        clearPendingHighFive();
      }
    },
    pickNextCatVariant
  };

  function handleClientMessage(ws: ServerWebSocket<SocketData>, rawData: string): void {
    const msg = parseClientMessage(rawData);
    if (!msg) {
      sendJson(ws, { type: 'error', code: 'BAD_JSON', message: 'Mensaje inválido.' });
      return;
    }
    if (msg.type === 'hello') {
      handleHelloMessage(ws, msg);
      return;
    }
    const seat = ws.data.seat;
    if (!seat) {
      sendJson(ws, { type: 'error', code: 'NO_HELLO', message: 'Ingresá tu apodo antes de jugar.' });
      return;
    }
    dispatchAuthenticatedMessage(commandCtx, ws, seat, msg);
  }

  const fetchHandler = createHttpHandler({
    distRoot,
    allowLoopback,
    radminIp: options.radminIp,
    getAllowedOrigins: () => buildAllowedOrigins(options.radminIp, boundPort, options.extraOrigins ?? []),
    getPhase: () => tableState.phase,
    devMode,
    getBuildId: devMode
      ? async () => {
          try {
            const stat = await fs.stat(path.join(distRoot, 'index.html'));
            return `${serverBootId}:${Math.trunc(stat.mtimeMs)}`;
          } catch {
            return serverBootId;
          }
        }
      : undefined
  });

  const idleTimeoutSeconds = Math.max(10, Math.min(255, options.idleTimeoutSeconds ?? 120));

  for (const host of bindTargets) {
    const server = Bun.serve<SocketData>({
      hostname: host,
      port: boundPort,
      idleTimeout: idleTimeoutSeconds,
      maxRequestBodySize: 16 * 1024,
      fetch: fetchHandler,
      websocket: {
        maxPayloadLength: 16 * 1024,
        idleTimeout: idleTimeoutSeconds,
        sendPings: true,
        open(ws) {
          lobbySockets.add(ws);
          sendJson(ws, {
            type: 'lobby_info',
            suggestedSeat: areBothPlayersReady(tableState) ? null : resolveSeat(ws.data),
            radminIp: options.radminIp ?? '127.0.0.1',
            serverNow: Date.now(),
            state: tableState
          });
        },
        message(ws, raw) {
          const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
          handleClientMessage(ws, text);
        },
        close(ws) {
          lobbySockets.delete(ws);
          const seat = ws.data.seat;
          if (seat && seatSockets[seat] === ws) {
            seatSockets[seat] = null;
            clearRefillTimer(seat);
            if (pendingHighFive?.seat === seat) {
              clearPendingHighFive();
            }
            seatTokens[seat] = crypto.randomBytes(16).toString('hex');
            tableState = vacateSeat(tableState, seat);
            guessWhoSecrets = { host: null, guest: null };
            broadcastState();
          }
        }
      }
    });

    boundPort = server.port ?? boundPort;
    servers.push(server);
  }

  const urls = bindTargets.map((host) => `http://${host}:${boundPort}`);

  return {
    port: boundPort,
    radminIp: options.radminIp,
    idleTimeoutSeconds,
    urls,
    getState: () => tableState,
    close: async () => {
      clearRefillTimer('host');
      clearRefillTimer('guest');
      clearPendingHighFive();
      lobbySockets.clear();
      for (const seat of ['host', 'guest'] as const) {
        const sock = seatSockets[seat];
        if (sock) {
          sock.close(1001, 'Server shutting down');
          seatSockets[seat] = null;
        }
      }
      await Promise.all(servers.map((srv) => srv.stop(true)));
    }
  };
}
