import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ServerWebSocket } from 'bun';
import {
  advanceCoffeeRefill,
  advanceMateCebar,
  areBothPlayersReady,
  closePassedTurn,
  createInitialState,
  joinPlayer,
  nextRound,
  oppositeSeat,
  passQuestion,
  pourYerba,
  selectPaddle,
  setSideCat,
  setWritingStatus,
  sipMate,
  sipOrStartRefill,
  startCebarMate,
  toggleLamp,
  vacateSeat
} from '../shared/gameMachine.js';
import {
  CAT_VARIANT_COUNT,
  isValidArmStyle,
  isValidDrinkChoice,
  isValidGestureType,
  isValidPaddleChoice,
  isValidSeatRole,
  type ClientMessage,
  type GestureType,
  type PropType,
  type SeatRole,
  type ServerMessage,
  type TableState
} from '../shared/protocol.js';
import {
  buildAllowedOrigins,
  isAllowedOrigin,
  isAllowedRadminOrLoopbackIp,
  isLoopbackIp,
  isRadminIp,
  normalizeIp
} from './radmin.js';

export interface GameServerOptions {
  radminIp: string | null;
  port: number;
  clientDistDir: string;
  bindHosts?: string[];
  allowLoopback?: boolean;
  allowLocalGuestParam?: boolean;
  extraOrigins?: string[];
}

export interface RunningGameServer {
  port: number;
  radminIp: string | null;
  urls: string[];
  getState: () => TableState;
  close: () => Promise<void>;
}

interface SocketData {
  seat: SeatRole | null;
  requestedSeatParam: SeatRole | null;
  remoteIp: string;
}

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
};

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

export async function startGameServer(options: GameServerOptions): Promise<RunningGameServer> {
  const allowLoopback = options.allowLoopback ?? true;
  const allowLocalGuestParam = options.allowLocalGuestParam ?? false;
  const distRoot = path.resolve(options.clientDistDir);

  let tableState = createInitialState();
  let lastCatVariant = -1;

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

  function getAllowedOrigins(): Set<string> {
    return buildAllowedOrigins(options.radminIp, boundPort, options.extraOrigins ?? []);
  }

  function broadcastState(): void {
    const msg: ServerMessage = { type: 'state', state: tableState };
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
    key: PropType | GestureType | 'throw_cat' | 'pet_cat' | 'high_five_hit',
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

  function pickNextCatVariant(targetSeat: SeatRole): number {
    const excluded = new Set<number>();
    if (lastCatVariant !== null) {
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

  function startRefillLoop(seat: SeatRole): void {
    clearRefillTimer(seat);
    refillTimers[seat] = setInterval(() => {
      const next = advanceCoffeeRefill(tableState, seat);
      if (next === tableState) {
        clearRefillTimer(seat);
        return;
      }
      tableState = next;
      broadcastState();
      if (!tableState.players[seat].coffeeRefilling) {
        clearRefillTimer(seat);
      }
    }, 760);
  }

  function startCebarLoop(seat: SeatRole): void {
    clearRefillTimer(seat);
    refillTimers[seat] = setInterval(() => {
      const next = advanceMateCebar(tableState, seat);
      if (next === tableState) {
        clearRefillTimer(seat);
        return;
      }
      tableState = next;
      broadcastState();
      if (!tableState.players[seat].mateCebando) {
        clearRefillTimer(seat);
      }
    }, 460);
  }

  function handleClientMessage(ws: ServerWebSocket<SocketData>, rawData: string): void {
    const meta = ws.data;
    const msg = parseClientMessage(rawData);
    if (!msg) {
      sendJson(ws, { type: 'error', code: 'BAD_JSON', message: 'Mensaje inválido.' });
      return;
    }

    if (msg.type === 'hello') {
      const drinkValid = msg.drinkStyle === undefined || isValidDrinkChoice(msg.drinkStyle);
      if (typeof msg.nickname !== 'string' || !isValidArmStyle(msg.armStyle) || !drinkValid) {
        sendJson(ws, { type: 'error', code: 'BAD_HELLO', message: 'Datos de ingreso inválidos.' });
        return;
      }
      const drinkStyle = msg.drinkStyle ?? 'coffee';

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
      if (existing && existing !== ws && existing.readyState === 1) {
        const tokenMatched = msg.sessionToken === seatTokens[assignedSeat];
        if (!tokenMatched) {
          sendJson(ws, {
            type: 'error',
            code: 'SEAT_TAKEN',
            message: 'Ese asiento ya está ocupado.'
          });
          ws.close(1008, 'Seat occupied');
          return;
        }
        existing.close(1000, 'Reconnected from new tab');
      }

      const joined = joinPlayer(tableState, assignedSeat, msg.nickname, msg.armStyle, drinkStyle);
      if (!joined.ok) {
        sendJson(ws, {
          type: 'error',
          code: 'INVALID_HELLO',
          message: joined.error ?? 'No pudiste entrar a la mesa.'
        });
        return;
      }

      lobbySockets.delete(ws);
      meta.seat = assignedSeat;
      seatSockets[assignedSeat] = ws;
      tableState = joined.state;

      sendJson(ws, {
        type: 'welcome',
        seat: assignedSeat,
        sessionToken: seatTokens[assignedSeat],
        radminIp: options.radminIp ?? '127.0.0.1',
        state: tableState
      });
      broadcastState();
      return;
    }

    const seat = meta.seat;
    if (!seat) {
      sendJson(ws, {
        type: 'error',
        code: 'NO_HELLO',
        message: 'Ingresá tu apodo antes de jugar.'
      });
      return;
    }

    switch (msg.type) {
      case 'turn:paddle': {
        if (!isValidPaddleChoice(msg.choice)) {
          sendJson(ws, { type: 'error', code: 'BAD_PADDLE', message: 'Paleta inválida.' });
          return;
        }
        const res = selectPaddle(tableState, seat, msg.choice);
        if (!res.ok) {
          sendJson(ws, { type: 'error', code: 'RULE_DENIED', message: res.error ?? 'No permitido.' });
          return;
        }
        tableState = res.state;
        broadcastState();
        return;
      }

      case 'turn:pass': {
        const noteText = typeof msg.noteText === 'string' ? msg.noteText : '';
        const res = passQuestion(tableState, seat, noteText);
        if (!res.ok) {
          sendJson(ws, { type: 'error', code: 'RULE_DENIED', message: res.error ?? 'No permitido.' });
          return;
        }
        tableState = res.state;
        broadcastState();
        return;
      }

      case 'turn:next_round': {
        const res = nextRound(tableState, seat);
        if (!res.ok) {
          sendJson(ws, { type: 'error', code: 'RULE_DENIED', message: res.error ?? 'No permitido.' });
          return;
        }
        tableState = res.state;
        broadcastState();
        return;
      }

      case 'paper:writing': {
        if (msg.mode !== 'idle' && msg.mode !== 'poised' && msg.mode !== 'typing') {
          return;
        }
        const res = setWritingStatus(tableState, seat, msg.mode);
        if (!res.ok) {
          return;
        }
        tableState = res.state;
        broadcastState();
        return;
      }

      case 'paper:close': {
        const res = closePassedTurn(tableState, seat);
        if (!res.ok) {
          sendJson(ws, { type: 'error', code: 'RULE_DENIED', message: res.error ?? 'No permitido.' });
          return;
        }
        tableState = res.state;
        broadcastState();
        return;
      }

      case 'table:prop': {
        if (msg.prop !== 'lamp' && msg.prop !== 'bell') {
          return;
        }
        if (msg.prop === 'lamp') {
          tableState = toggleLamp(tableState);
          broadcastState();
        }
        broadcastFx(seat, 'prop', msg.prop);
        return;
      }

      case 'mug:sip': {
        const res = sipOrStartRefill(tableState, seat);
        if (!res.ok) {
          sendJson(ws, { type: 'error', code: 'RULE_DENIED', message: res.error ?? 'No permitido.' });
          return;
        }
        tableState = res.state;
        broadcastState();
        if (res.mode === 'sip') {
          broadcastFx(seat, 'prop', 'mug_sip');
        } else if (res.mode === 'refill_start') {
          broadcastFx(seat, 'prop', 'mug_refill');
          startRefillLoop(seat);
        }
        return;
      }

      case 'yerba:pour': {
        const res = pourYerba(tableState, seat);
        if (!res.ok) {
          sendJson(ws, { type: 'error', code: 'RULE_DENIED', message: res.error ?? 'No permitido.' });
          return;
        }
        tableState = res.state;
        broadcastState();
        broadcastFx(seat, 'prop', 'mate_yerba');
        return;
      }

      case 'termo:cebar': {
        const res = startCebarMate(tableState, seat);
        if (!res.ok) {
          sendJson(ws, { type: 'error', code: 'RULE_DENIED', message: res.error ?? 'No permitido.' });
          return;
        }
        tableState = res.state;
        broadcastState();
        broadcastFx(seat, 'prop', 'mate_cebar');
        startCebarLoop(seat);
        return;
      }

      case 'mate:sip': {
        const res = sipMate(tableState, seat);
        if (!res.ok) {
          sendJson(ws, { type: 'error', code: 'RULE_DENIED', message: res.error ?? 'No permitido.' });
          return;
        }
        tableState = res.state;
        broadcastState();
        if (res.mode === 'emptied') {
          broadcastFx(seat, 'prop', 'mate_empty');
        } else {
          broadcastFx(seat, 'prop', 'mate_sip', res.isLastSip ? 1 : 0);
        }
        return;
      }

      case 'table:gesture': {
        if (!isValidGestureType(msg.gesture)) {
          return;
        }
        if (msg.gesture === 'high_five') {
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
          return;
        }
        if (pendingHighFive?.seat === seat) {
          clearPendingHighFive();
        }
        broadcastFx(seat, 'gesture', msg.gesture);
        return;
      }

      case 'table:throw_cat': {
        if (!areBothPlayersReady(tableState)) {
          sendJson(ws, {
            type: 'error',
            code: 'RULE_DENIED',
            message: 'Esperá al otro jugador para tirar el gatito.'
          });
          return;
        }
        const targetSeat = oppositeSeat(seat);
        const variant = pickNextCatVariant(targetSeat);
        tableState = setSideCat(tableState, seat, variant);
        broadcastState();
        broadcastFx(seat, 'cat', 'throw_cat', variant, targetSeat);
        return;
      }

      case 'table:pet_cat': {
        const targetSeat: SeatRole = isValidSeatRole(msg.targetSeat)
          ? msg.targetSeat
          : tableState.cats[oppositeSeat(seat)] !== null
            ? oppositeSeat(seat)
            : seat;
        const variant = tableState.cats[targetSeat];
        if (variant === null) {
          return;
        }
        broadcastFx(seat, 'cat', 'pet_cat', variant, targetSeat);
        return;
      }
    }
  }

  async function resolveStaticFile(pathname: string): Promise<string | null> {
    const safeRelPath = pathname === '/' ? 'index.html' : pathname.slice(1);
    const resolvedPath = path.resolve(distRoot, safeRelPath);
    if (resolvedPath !== distRoot && !resolvedPath.startsWith(distRoot + path.sep)) {
      return null;
    }

    try {
      const stat = await fs.stat(resolvedPath);
      if (stat.isFile()) {
        return resolvedPath;
      }
    } catch {
      const fallback = path.join(distRoot, 'index.html');
      if (await Bun.file(fallback).exists()) {
        return fallback;
      }
      return null;
    }

    const fallback = path.join(distRoot, 'index.html');
    if (await Bun.file(fallback).exists()) {
      return fallback;
    }
    return null;
  }

  for (const host of bindTargets) {
    const server = Bun.serve<SocketData>({
      hostname: host,
      port: boundPort,
      maxRequestBodySize: 16 * 1024,
      async fetch(req, bunServer) {
        const remoteIp = normalizeIp(bunServer.requestIP(req)?.address);
        if (!isAllowedRadminOrLoopbackIp(remoteIp, allowLoopback)) {
          return new Response(
            'Acceso bloqueado: PrettyDecision solo permite conexiones via Radmin VPN (26.x.x.x).',
            { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS } }
          );
        }

        const reqUrl = new URL(req.url);

        if (reqUrl.pathname === '/ws') {
          const origin = req.headers.get('origin') ?? undefined;
          if (!isAllowedOrigin(origin, getAllowedOrigins())) {
            return new Response('Forbidden', { status: 403, headers: SECURITY_HEADERS });
          }
          const seatParam = reqUrl.searchParams.get('seat');
          const requestedSeatParam: SeatRole | null =
            seatParam === 'guest' ? 'guest' : seatParam === 'host' ? 'host' : null;
          const upgraded = bunServer.upgrade(req, {
            data: {
              seat: null,
              requestedSeatParam,
              remoteIp
            }
          });
          if (upgraded) {
            return undefined;
          }
          return new Response('Upgrade failed', { status: 400, headers: SECURITY_HEADERS });
        }

        if (reqUrl.pathname === '/health') {
          return Response.json(
            {
              ok: true,
              radminIp: options.radminIp,
              phase: tableState.phase
            },
            { headers: SECURITY_HEADERS }
          );
        }

        if (req.method !== 'GET' && req.method !== 'HEAD') {
          return new Response('Method Not Allowed', { status: 405, headers: SECURITY_HEADERS });
        }

        const filePath = await resolveStaticFile(reqUrl.pathname);
        if (!filePath) {
          return new Response('Cliente no compilado. Ejecutá bun run build o bun run play.', {
            status: 404,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS }
          });
        }

        const file = Bun.file(filePath);
        if (req.method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: { 'Content-Type': file.type, ...SECURITY_HEADERS }
          });
        }
        return new Response(file, {
          status: 200,
          headers: { 'Content-Type': file.type, ...SECURITY_HEADERS }
        });
      },
      websocket: {
        maxPayloadLength: 16 * 1024,
        open(ws) {
          lobbySockets.add(ws);
          sendJson(ws, {
            type: 'lobby_info',
            suggestedSeat: resolveSeat(ws.data),
            radminIp: options.radminIp ?? '127.0.0.1',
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
