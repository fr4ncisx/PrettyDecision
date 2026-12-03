import { afterEach, describe, expect, it } from 'bun:test';
import { GameClient } from '../client/src/net/gameClient.js';
import { createInitialState } from '../shared/gameMachine.js';

interface FakeSocket {
  url: string;
  readyState: number;
  sent: string[];
  closed: boolean;
  listeners: Record<string, Array<(event: { data?: string }) => void>>;
  send: (raw: string) => void;
  close: () => void;
  addEventListener: (type: string, cb: (event: { data?: string }) => void) => void;
  emit: (type: string, event?: { data?: string }) => void;
}

function createFakeWindow() {
  const storage = new Map<string, string>();
  const sockets: FakeSocket[] = [];
  const clearedTimeouts: number[] = [];
  let timerSeq = 1;

  const win = {
    location: { protocol: 'http:', host: '127.0.0.1:3000', search: '' },
    sessionStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      }
    },
    setTimeout: (_cb: () => void) => timerSeq++,
    clearTimeout: (id: number) => {
      clearedTimeouts.push(id);
    }
  };

  class MockWebSocket {
    public static readonly CONNECTING = 0;
    public static readonly OPEN = 1;
    public static readonly CLOSING = 2;
    public static readonly CLOSED = 3;

    public readonly url: string;
    public readyState = 1;
    public readonly sent: string[] = [];
    public closed = false;
    public readonly listeners: Record<string, Array<(event: { data?: string }) => void>> = {};

    constructor(url: string) {
      this.url = url;
      sockets.push(this);
    }

    public send(raw: string): void {
      this.sent.push(raw);
    }

    public close(): void {
      this.closed = true;
      this.readyState = 3;
      this.emit('close');
    }

    public addEventListener(type: string, cb: (event: { data?: string }) => void): void {
      this.listeners[type] ??= [];
      this.listeners[type].push(cb);
    }

    public emit(type: string, event: { data?: string } = {}): void {
      for (const cb of this.listeners[type] ?? []) {
        cb(event);
      }
    }
  }

  (globalThis as unknown as { window: unknown }).window = win;
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = MockWebSocket;

  return { sockets, storage, clearedTimeouts, win };
}

describe('GameClient', () => {
  const prevWindow = (globalThis as unknown as { window?: unknown }).window;
  const prevWebSocket = (globalThis as unknown as { WebSocket?: unknown }).WebSocket;

  afterEach(() => {
    if (prevWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window?: unknown }).window = prevWindow;
    }
    if (prevWebSocket === undefined) {
      delete (globalThis as unknown as { WebSocket?: unknown }).WebSocket;
    } else {
      (globalThis as unknown as { WebSocket?: unknown }).WebSocket = prevWebSocket;
    }
  });

  it('persists session token on welcome, sends gameMode in hello, and clears reconnect on dispose', () => {
    const env = createFakeWindow();
    env.win.location.search = '?seat=guest';

    const client = new GameClient();
    const statuses: string[] = [];
    let welcomedSeat = '';
    client.setHandlers({
      onStatus: (status) => statuses.push(status),
      onWelcome: ({ seat }) => {
        welcomedSeat = seat;
      }
    });

    client.connect();
    expect(env.sockets).toHaveLength(1);
    const sock = env.sockets[0]!;
    expect(sock.url).toBe('ws://127.0.0.1:3000/ws?seat=guest');

    sock.emit('open');
    expect(statuses).toEqual(['connecting', 'connected']);

    sock.emit('message', {
      data: JSON.stringify({
        type: 'welcome',
        seat: 'host',
        sessionToken: 'tok-123',
        radminIp: '26.1.2.3',
        state: createInitialState()
      })
    });
    expect(welcomedSeat).toBe('host');
    expect(client.getSavedToken()).toBe('tok-123');

    client.sendHello('Treer', 'female', 'mate', 'notes');
    const sentHello = JSON.parse(sock.sent.at(-1)!) as Record<string, unknown>;
    expect(sentHello).toEqual({
      type: 'hello',
      nickname: 'Treer',
      armStyle: 'female',
      drinkStyle: 'mate',
      gameMode: 'notes',
      sessionToken: 'tok-123'
    });

    client.continueAfterGuessWho('guess_who');
    expect(JSON.parse(sock.sent.at(-1)!)).toEqual({ type: 'guess_who:continue', mode: 'guess_who' });

    client.continueAfterGuessWho('notes');
    expect(JSON.parse(sock.sent.at(-1)!)).toEqual({ type: 'guess_who:continue', mode: 'notes' });

    client.setWriting('typing', 48);
    expect(JSON.parse(sock.sent.at(-1)!)).toEqual({ type: 'paper:writing', mode: 'typing', length: 48 });

    client.markPaperReadyToAnswer();
    expect(JSON.parse(sock.sent.at(-1)!)).toEqual({ type: 'paper:ready_to_answer' });

    sock.emit('close');
    expect(statuses).toEqual(['connecting', 'connected', 'disconnected']);
    client.dispose();
    expect(env.clearedTimeouts.length).toBeGreaterThanOrEqual(1);
  });
});
