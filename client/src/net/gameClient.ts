import type {
  ArmStyle,
  ClientMessage,
  DrinkChoice,
  FxEventKey,
  GameStartMode,
  GuessWhoCharacterId,
  GuessWhoPrivateState,
  GuessWhoTrait,
  GestureType,
  NoteComposeState,
  PaddleChoice,
  SeatRole,
  ServerMessage,
  TableState
} from '../../../shared/protocol.js';

export type ClientStatus = 'connecting' | 'connected' | 'disconnected';

export interface GameClientEvents {
  onStatus?: (status: ClientStatus) => void;
  onLobbyInfo?: (info: {
    suggestedSeat: SeatRole | null;
    radminIp: string;
    state: TableState;
  }) => void;
  onWelcome?: (payload: {
    seat: SeatRole;
    sessionToken: string;
    radminIp: string;
    state: TableState;
  }) => void;
  onState?: (state: TableState) => void;
  onGuessWhoPrivateState?: (state: GuessWhoPrivateState) => void;
  onFx?: (fx: {
    actorSeat: SeatRole;
    kind: 'prop' | 'gesture' | 'cat';
    key: FxEventKey;
    variant?: number;
    targetSeat?: SeatRole;
  }) => void;
  onError?: (code: string, message: string) => void;
}

const TOKEN_STORAGE_KEY = 'prettydecision.sessionToken';
const NICK_STORAGE_KEY = 'prettydecision.nickname';

export class GameClient {
  private ws: WebSocket | null = null;
  private seat: SeatRole | null = null;
  private radminIp = '127.0.0.1';
  private state: TableState | null = null;
  private serverClockOffsetMs = 0;
  private events: GameClientEvents = {};
  private reconnectTimer: number | null = null;
  private manualClose = false;

  public setHandlers(handlers: GameClientEvents): void {
    this.events = handlers;
  }

  public getSeat(): SeatRole | null {
    return this.seat;
  }

  public getRadminIp(): string {
    return this.radminIp;
  }

  public getState(): TableState | null {
    return this.state;
  }

  public getServerNow(): number {
    return Date.now() + this.serverClockOffsetMs;
  }

  public getSavedNickname(): string {
    return window.sessionStorage.getItem(NICK_STORAGE_KEY) ?? '';
  }

  public getSavedToken(): string | undefined {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY) ?? undefined;
  }

  public clearSession(): void {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.manualClose = false;
    this.events.onStatus?.('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const currentParams = new URLSearchParams(window.location.search);
    const seatParam = currentParams.get('seat');
    const query = seatParam === 'guest' || seatParam === 'host' ? `?seat=${seatParam}` : '';
    const url = `${protocol}//${window.location.host}/ws${query}`;

    const socket = new WebSocket(url);
    this.ws = socket;

    socket.addEventListener('open', () => {
      this.events.onStatus?.('connected');
    });

    socket.addEventListener('message', (event) => {
      if (typeof event.data !== 'string') {
        return;
      }
      this.handleMessage(event.data);
    });

    socket.addEventListener('close', () => {
      this.ws = null;
      if (this.manualClose) {
        return;
      }
      this.events.onStatus?.('disconnected');
      this.reconnectTimer ??= window.setTimeout(() => {
        this.reconnectTimer = null;
        this.connect();
      }, 1800);
    });
  }

  public sendHello(
    nickname: string,
    armStyle: ArmStyle,
    drinkStyle: DrinkChoice,
    gameMode?: GameStartMode
  ): void {
    window.sessionStorage.setItem(NICK_STORAGE_KEY, nickname);
    this.send({
      type: 'hello',
      nickname,
      armStyle,
      drinkStyle,
      ...(gameMode ? { gameMode } : {}),
      sessionToken: this.getSavedToken()
    });
  }

  public choosePaddle(choice: PaddleChoice): void {
    this.send({ type: 'turn:paddle', choice });
  }

  public passQuestion(noteText: string): void {
    this.send({ type: 'turn:pass', noteText });
  }

  public nextRound(): void {
    this.send({ type: 'turn:next_round' });
  }

  public askGuessWho(trait: GuessWhoTrait): void {
    this.send({ type: 'guess_who:ask', trait });
  }

  public answerGuessWho(answer: boolean): void {
    this.send({ type: 'guess_who:answer', answer });
  }

  public guessWho(characterId: GuessWhoCharacterId): void {
    this.send({ type: 'guess_who:guess', characterId });
  }

  public toggleGuessWhoCard(characterId: GuessWhoCharacterId): void {
    this.send({ type: 'guess_who:toggle', characterId });
  }

  public finishGuessWhoDiscard(): void {
    this.send({ type: 'guess_who:end_discard' });
  }

  public continueAfterGuessWho(mode: GameStartMode = 'notes'): void {
    this.send({ type: 'guess_who:continue', mode });
  }

  public setWriting(mode: NoteComposeState, length?: number): void {
    this.send(length === undefined ? { type: 'paper:writing', mode } : { type: 'paper:writing', mode, length });
  }

  public markPaperReadyToAnswer(): void {
    this.send({ type: 'paper:ready_to_answer' });
  }

  public triggerProp(
    prop: 'lamp' | 'bell' | 'remote' | 'radio_batteries' | 'radio' | 'radio_tune' | 'radio_antenna'
  ): void {
    this.send({ type: 'table:prop', prop });
  }

  public stepRadioVolume(delta: 1 | -1): void {
    this.send({ type: 'radio:volume', delta });
  }

  public grabRadio(): void {
    this.send({ type: 'radio:grab' });
  }

  public releaseRadio(): void {
    this.send({ type: 'radio:release' });
  }

  public yieldRadio(): void {
    this.send({ type: 'radio:yield' });
  }

  public declineRadioRequest(): void {
    this.send({ type: 'radio:decline_request' });
  }

  public grabAcRemote(): void {
    this.send({ type: 'ac:grab' });
  }

  public releaseAcRemote(): void {
    this.send({ type: 'ac:release' });
  }

  public toggleAcPower(): void {
    this.send({ type: 'ac:power' });
  }

  public stepAcTemperature(delta: 1 | -1): void {
    this.send({ type: 'ac:temp', delta });
  }

  public toggleAcMode(): void {
    this.send({ type: 'ac:mode' });
  }

  public sipMug(): void {
    this.send({ type: 'mug:sip' });
  }

  public pourYerba(): void {
    this.send({ type: 'yerba:pour' });
  }

  public cebarMate(): void {
    this.send({ type: 'termo:cebar' });
  }

  public sipMate(): void {
    this.send({ type: 'mate:sip' });
  }

  public switchDrink(): void {
    this.send({ type: 'drink:switch' });
  }

  public triggerGesture(gesture: GestureType): void {
    this.send({ type: 'table:gesture', gesture });
  }

  public releaseHeart(): void {
    this.send({ type: 'table:heart_release' });
  }

  public throwCat(): void {
    this.send({ type: 'table:throw_cat' });
  }

  public petCat(targetSeat?: SeatRole): void {
    this.send({ type: 'table:pet_cat', ...(targetSeat ? { targetSeat } : {}) });
  }

  public dispose(): void {
    this.manualClose = true;
    this.events = {};
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  private send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private handleMessage(raw: string): void {
    let parsed: ServerMessage;
    try {
      parsed = JSON.parse(raw) as ServerMessage;
    } catch {
      return;
    }

    switch (parsed.type) {
      case 'lobby_info':
        if (typeof parsed.serverNow === 'number') {
          this.serverClockOffsetMs = parsed.serverNow - Date.now();
        }
        this.radminIp = parsed.radminIp;
        this.state = parsed.state;
        this.events.onLobbyInfo?.({
          suggestedSeat: parsed.suggestedSeat,
          radminIp: parsed.radminIp,
          state: parsed.state
        });
        break;
      case 'welcome':
        if (typeof parsed.serverNow === 'number') {
          this.serverClockOffsetMs = parsed.serverNow - Date.now();
        }
        this.seat = parsed.seat;
        this.radminIp = parsed.radminIp;
        this.state = parsed.state;
        window.sessionStorage.setItem(TOKEN_STORAGE_KEY, parsed.sessionToken);
        this.events.onWelcome?.(parsed);
        break;
      case 'state':
        if (typeof parsed.serverNow === 'number') {
          this.serverClockOffsetMs = parsed.serverNow - Date.now();
        }
        this.state = parsed.state;
        this.events.onState?.(parsed.state);
        break;
      case 'guess_who:private_state':
        this.events.onGuessWhoPrivateState?.(parsed.state);
        break;
      case 'fx':
        this.events.onFx?.(parsed);
        break;
      case 'error':
        this.events.onError?.(parsed.code, parsed.message);
        break;
    }
  }
}
