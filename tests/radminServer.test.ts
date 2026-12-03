import { afterEach, describe, expect, it } from 'bun:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startGameServer, type RunningGameServer } from '../server/gameServer.js';
import {
  buildAllowedOrigins,
  detectRadminIpv4,
  isAllowedOrigin,
  isAllowedRadminOrLoopbackIp,
  isRadminIp,
  resolveStartupBindings
} from '../server/radmin.js';
import { getClientBuildConfig } from '../scripts/build.js';
import {
  filterGuessWhoCandidates,
  getGuessWhoCharacter,
  getPendingGuessWhoDiscardIds,
  GUESS_WHO_TRAITS
} from '../shared/guessWho.js';
import {
  CAT_VARIANT_COUNT,
  isValidGestureType,
  type GuessWhoCharacterId,
  type ServerMessage
} from '../shared/protocol.js';

function createMessageQueue(ws: WebSocket) {
  const queue: ServerMessage[] = [];
  const waiters: Array<(msg: ServerMessage) => void> = [];

  ws.addEventListener('message', (event) => {
    const raw = typeof event.data === 'string' ? event.data : String(event.data);
    const parsed = JSON.parse(raw) as ServerMessage;
    const waiter = waiters.shift();
    if (waiter) {
      waiter(parsed);
    } else {
      queue.push(parsed);
    }
  });

  return {
    next: (predicate?: (msg: ServerMessage) => boolean): Promise<ServerMessage> =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('WS message timeout')), 4000);
        const tryConsume = (msg: ServerMessage): boolean => {
          if (!predicate || predicate(msg)) {
            clearTimeout(timer);
            resolve(msg);
            return true;
          }
          return false;
        };

        while (queue.length > 0) {
          const item = queue.shift()!;
          if (tryConsume(item)) {
            return;
          }
        }

        const waitLoop = () => {
          waiters.push((msg) => {
            if (!tryConsume(msg)) {
              waitLoop();
            }
          });
        };
        waitLoop();
      })
  };
}

function connectTestWs(url: string, origin: string): WebSocket {
  return new WebSocket(url, {
    headers: { Origin: origin }
  } as unknown as string[]);
}

describe('radmin utilities', () => {
  it('accepts thumbs up gestures and rejects unknown gestures', () => {
    expect(isValidGestureType('thumbs_up')).toBe(true);
    expect(isValidGestureType('thumbs_down')).toBe(false);
  });

  it('validates 26.0.0.0/8 Radmin IPs and rejects normal LAN/public IPs', () => {
    expect(isRadminIp('26.142.19.8')).toBe(true);
    expect(isRadminIp('::ffff:26.10.2.4')).toBe(true);
    expect(isRadminIp('192.168.1.20')).toBe(false);
    expect(isRadminIp('10.0.0.5')).toBe(false);
    expect(isAllowedRadminOrLoopbackIp('127.0.0.1', true)).toBe(true);
    expect(isAllowedRadminOrLoopbackIp('127.0.0.1', false)).toBe(false);
    expect(isAllowedRadminOrLoopbackIp('192.168.0.15', true)).toBe(false);
  });

  it('prefers network interfaces named Radmin when multiple adapters exist', () => {
    const detected = detectRadminIpv4({
      Ethernet: [
        {
          address: '192.168.1.50',
          netmask: '255.255.255.0',
          family: 'IPv4',
          mac: '00:00:00:00:00:00',
          internal: false,
          cidr: '192.168.1.50/24'
        }
      ],
      'Radmin VPN': [
        {
          address: '26.55.120.9',
          netmask: '255.0.0.0',
          family: 'IPv4',
          mac: '00:00:00:00:00:01',
          internal: false,
          cidr: '26.55.120.9/8'
        }
      ]
    });
    expect(detected).toBe('26.55.120.9');
  });

  it('validates allowed WebSocket origins strictly', () => {
    const allowed = buildAllowedOrigins('26.55.120.9', 3000);
    expect(isAllowedOrigin('http://26.55.120.9:3000', allowed)).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:3000', allowed)).toBe(true);
    expect(isAllowedOrigin('https://evil.example', allowed)).toBe(false);
    expect(isAllowedOrigin(undefined, allowed)).toBe(false);
  });

  it('auto-detects Radmin bindings for unified startup and keeps dev builds minified with linked sourcemaps', () => {
    expect(resolveStartupBindings('26.55.120.9')).toEqual(['26.55.120.9', '127.0.0.1']);
    expect(resolveStartupBindings(null)).toEqual(['127.0.0.1']);
    expect(getClientBuildConfig(true)).toEqual({ minify: true, sourcemap: 'linked' });
    expect(getClientBuildConfig(false)).toEqual({ minify: true, sourcemap: 'none' });
  });
});

describe('gameServer WebSocket & Radmin security (Bun.serve)', () => {
  const servers: RunningGameServer[] = [];
  const sockets: WebSocket[] = [];
  let tempDir = '';

  async function bootTestServer(allowLoopback = true, devMode = false): Promise<RunningGameServer> {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-bun-test-'));
    await fs.writeFile(path.join(tempDir, 'index.html'), '<html><body>ok</body></html>', 'utf8');

    const srv = await startGameServer({
      radminIp: null,
      port: 0,
      clientDistDir: tempDir,
      bindHosts: ['127.0.0.1'],
      allowLoopback,
      allowLocalGuestParam: true,
      devMode
    });
    servers.push(srv);
    return srv;
  }

  async function seatPair(srv: RunningGameServer, gameMode?: 'guess_who' | 'notes') {
    const origin = `http://127.0.0.1:${srv.port}`;
    const hostWs = connectTestWs(`ws://127.0.0.1:${srv.port}/ws`, origin);
    const guestWs = connectTestWs(`ws://127.0.0.1:${srv.port}/ws?seat=guest`, origin);
    sockets.push(hostWs, guestWs);

    const hostQ = createMessageQueue(hostWs);
    const guestQ = createMessageQueue(guestWs);

    const hostLobby = await hostQ.next((m) => m.type === 'lobby_info');
    const guestLobby = await guestQ.next((m) => m.type === 'lobby_info');
    expect(hostLobby.type === 'lobby_info' && hostLobby.suggestedSeat).toBe('host');
    expect(guestLobby.type === 'lobby_info' && guestLobby.suggestedSeat).toBe('guest');

    hostWs.send(
      JSON.stringify({
        type: 'hello',
        nickname: 'Mateo',
        armStyle: 'male',
        drinkStyle: 'coffee',
        ...(gameMode ? { gameMode } : {})
      })
    );
    const hostWelcome = await hostQ.next((m) => m.type === 'welcome');
    if (hostWelcome.type !== 'welcome') {
      throw new Error('Expected host welcome.');
    }

    guestWs.send(
      JSON.stringify({ type: 'hello', nickname: 'Elena', armStyle: 'female', drinkStyle: 'mate' })
    );
    const guestWelcome = await guestQ.next((m) => m.type === 'welcome');
    if (guestWelcome.type !== 'welcome') {
      throw new Error('Expected guest welcome.');
    }

    return { origin, hostWs, guestWs, hostQ, guestQ, hostWelcome, guestWelcome };
  }

  afterEach(async () => {
    for (const s of sockets.splice(0)) {
      s.close();
    }
    for (const srv of servers.splice(0)) {
      await srv.close();
    }
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
      tempDir = '';
    }
  });

  it('enforces HTTP security headers, health, method guard, path traversal and Radmin Origin', async () => {
    const srv = await bootTestServer(true);

    const healthRes = await fetch(`http://127.0.0.1:${srv.port}/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('X-Frame-Options')).toBe('DENY');
    expect(await healthRes.json()).toEqual({ ok: true, radminIp: null, phase: 'waiting_peer' });

    const postRes = await fetch(`http://127.0.0.1:${srv.port}/`, { method: 'POST' });
    expect(postRes.status).toBe(405);

    const traversalRes = await fetch(`http://127.0.0.1:${srv.port}/../package.json`);
    const traversalBody = await traversalRes.text();
    expect(traversalBody).not.toContain('pretty-decision');

    const badOriginRejected = await new Promise<boolean>((resolve) => {
      const badWs = connectTestWs(`ws://127.0.0.1:${srv.port}/ws`, 'https://rogue.example');
      sockets.push(badWs);
      badWs.addEventListener('error', () => resolve(true));
      badWs.addEventListener('close', () => resolve(true));
      badWs.addEventListener('open', () => resolve(false));
    });
    expect(badOriginRejected).toBe(true);

    const lockedSrv = await bootTestServer(false);
    const blockedRes = await fetch(`http://127.0.0.1:${lockedSrv.port}/health`);
    expect(blockedRes.status).toBe(403);
  });

  it('rejects unauthorized seat takeover and allows host to skip Guess Who via gameMode notes', async () => {
    const srv = await bootTestServer(true);
    const { origin, hostWs, hostQ } = await seatPair(srv, 'notes');

    const noteState = await hostQ.next((m) => m.type === 'state' && m.state.phase === 'writing_note');
    expect(noteState.type === 'state' && noteState.state.gameStartMode).toBe('notes');

    const intruder = connectTestWs(`ws://127.0.0.1:${srv.port}/ws`, origin);
    sockets.push(intruder);
    const intruderQ = createMessageQueue(intruder);
    const intruderLobby = await intruderQ.next((m) => m.type === 'lobby_info');
    expect(intruderLobby.type === 'lobby_info' && intruderLobby.suggestedSeat).toBeNull();
    intruder.send(JSON.stringify({ type: 'hello', nickname: 'Otro', armStyle: 'male' }));
    const takenErr = await intruderQ.next((m) => m.type === 'error');
    expect(takenErr.type === 'error' && takenErr.code).toBe('SEAT_TAKEN');
    expect(hostWs.readyState).toBe(1);
  });

  it('runs Guess Who end-to-end, note passing, paddle reveal, drinks, gestures, cats and seat cleanup', async () => {
    const srv = await bootTestServer(true);
    const origin = `http://127.0.0.1:${srv.port}`;
    const hostWs = connectTestWs(`ws://127.0.0.1:${srv.port}/ws`, origin);
    const guestWs = connectTestWs(`ws://127.0.0.1:${srv.port}/ws?seat=guest`, origin);
    sockets.push(hostWs, guestWs);

    const hostQ = createMessageQueue(hostWs);
    const guestQ = createMessageQueue(guestWs);
    await hostQ.next((m) => m.type === 'lobby_info');
    await guestQ.next((m) => m.type === 'lobby_info');

    hostWs.send(JSON.stringify({ type: 'hello', nickname: 'Mateo', armStyle: 'male', drinkStyle: 'coffee' }));
    await hostQ.next((m) => m.type === 'welcome');

    hostWs.send(JSON.stringify({ type: 'table:throw_cat' }));
    const soloCatErr = await hostQ.next((m) => m.type === 'error');
    expect(soloCatErr.type === 'error' && soloCatErr.code).toBe('RULE_DENIED');

    guestWs.send(JSON.stringify({ type: 'hello', nickname: 'Elena', armStyle: 'female', drinkStyle: 'mate' }));
    await guestQ.next((m) => m.type === 'welcome');

    const hostPrivateState = await hostQ.next((m) => m.type === 'guess_who:private_state');
    const guestPrivateState = await guestQ.next((m) => m.type === 'guess_who:private_state');
    if (hostPrivateState.type !== 'guess_who:private_state' || guestPrivateState.type !== 'guess_who:private_state') {
      throw new Error('Expected a private character for both players.');
    }
    const secretCharacters: Record<'host' | 'guest', GuessWhoCharacterId> = {
      host: hostPrivateState.state.secretCharacterId,
      guest: guestPrivateState.state.secretCharacterId
    };
    expect(secretCharacters.host).not.toBe(secretCharacters.guest);

    const readyStateMsg = await hostQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who');
    await guestQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who');
    expect(JSON.stringify(readyStateMsg)).not.toContain(secretCharacters.host);
    expect(JSON.stringify(readyStateMsg)).not.toContain(secretCharacters.guest);

    guestWs.send(JSON.stringify({ type: 'guess_who:ask', trait: 'unknown_trait' }));
    const badTrait = await guestQ.next((m) => m.type === 'error');
    expect(badTrait.type === 'error' && badTrait.code).toBe('RULE_DENIED');

    if (readyStateMsg.type !== 'state') {
      throw new Error('Expected the shared Guess Who state.');
    }
    let guessState = readyStateMsg.state;
    for (let index = 0; index < GUESS_WHO_TRAITS.length * 2; index += 1) {
      const trait = GUESS_WHO_TRAITS[index % GUESS_WHO_TRAITS.length]!;
      const actorSeat = guessState.activeSeat;
      const actorSocket = actorSeat === 'host' ? hostWs : guestWs;
      const actorQueue = actorSeat === 'host' ? hostQ : guestQ;
      actorSocket.send(JSON.stringify({ type: 'guess_who:ask', trait: trait.id }));
      await hostQ.next(
        (m) => m.type === 'state' && m.state.phase === 'guess_who_answer' && m.state.guessWho.pendingQuestion?.trait === trait.id
      );
      await guestQ.next(
        (m) => m.type === 'state' && m.state.phase === 'guess_who_answer' && m.state.guessWho.pendingQuestion?.trait === trait.id
      );

      const responderSeat = actorSeat === 'host' ? 'guest' : 'host';
      const responderSocket = responderSeat === 'host' ? hostWs : guestWs;
      const responderQueue = responderSeat === 'host' ? hostQ : guestQ;
      const expectedAnswer = getGuessWhoCharacter(secretCharacters[responderSeat]).traits[trait.id];

      if (index === 0) {
        responderSocket.send(JSON.stringify({ type: 'guess_who:answer', answer: !expectedAnswer }));
        const dishonestAnswer = await responderQueue.next((m) => m.type === 'error');
        expect(dishonestAnswer.type === 'error' && dishonestAnswer.code).toBe('RULE_DENIED');
      }

      responderSocket.send(JSON.stringify({ type: 'guess_who:answer', answer: expectedAnswer }));
      const expectedHistoryLength = index + 1;
      const discardStateMsg = await hostQ.next(
        (m) => m.type === 'state' && m.state.phase === 'guess_who_discard' && m.state.guessWho.history.length === expectedHistoryLength
      );
      await guestQ.next(
        (m) => m.type === 'state' && m.state.phase === 'guess_who_discard' && m.state.guessWho.history.length === expectedHistoryLength
      );
      if (discardStateMsg.type !== 'state') throw new Error('Expected discard state.');
      const pendingDiscardIds = getPendingGuessWhoDiscardIds(discardStateMsg.state.guessWho, actorSeat);
      if (index === 0 && pendingDiscardIds.length > 0) {
        const stillValidId = filterGuessWhoCandidates(
          discardStateMsg.state.guessWho.history,
          actorSeat,
          secretCharacters[actorSeat]
        )[0]!.id;
        actorSocket.send(JSON.stringify({ type: 'guess_who:toggle', characterId: stillValidId }));
        const deniedToggle = await actorQueue.next((m) => m.type === 'error');
        expect(deniedToggle.type === 'error' && deniedToggle.code).toBe('RULE_DENIED');

        actorSocket.send(JSON.stringify({ type: 'guess_who:end_discard' }));
        const deniedEnd = await actorQueue.next((m) => m.type === 'error');
        expect(deniedEnd.type === 'error' && deniedEnd.code).toBe('RULE_DENIED');
      }
      for (const characterId of pendingDiscardIds) {
        actorSocket.send(JSON.stringify({ type: 'guess_who:toggle', characterId }));
        await hostQ.next(
          (m) => m.type === 'state' && m.state.guessWho.lowered[actorSeat].includes(characterId)
        );
        await guestQ.next(
          (m) => m.type === 'state' && m.state.guessWho.lowered[actorSeat].includes(characterId)
        );
      }
      actorSocket.send(JSON.stringify({ type: 'guess_who:end_discard' }));
      const hostFinished = await hostQ.next(
        (m) => m.type === 'state' && m.state.phase === 'guess_who' && m.state.guessWho.history.length === expectedHistoryLength
      );
      await guestQ.next(
        (m) => m.type === 'state' && m.state.phase === 'guess_who' && m.state.guessWho.history.length === expectedHistoryLength
      );
      if (hostFinished.type !== 'state') throw new Error('Expected finished discard.');
      guessState = hostFinished.state;
    }

    expect(guessState.round).toBe(10);
    const guesser = guessState.activeSeat;
    const remaining = filterGuessWhoCandidates(guessState.guessWho.history, guesser, secretCharacters[guesser]);
    expect(remaining).toHaveLength(1);
    (guesser === 'host' ? hostWs : guestWs).send(
      JSON.stringify({ type: 'guess_who:guess', characterId: remaining[0]!.id })
    );
    const minigameComplete = await hostQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who_complete');
    await guestQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who_complete');
    expect(minigameComplete.type === 'state' && minigameComplete.state.guessWho.revealedCharacters).toEqual(secretCharacters);

    guestWs.send(JSON.stringify({ type: 'guess_who:continue', mode: 'notes' }));
    await hostQ.next((m) => m.type === 'state' && m.state.phase === 'writing_note');
    await guestQ.next((m) => m.type === 'state' && m.state.phase === 'writing_note');

    guestWs.send(JSON.stringify({ type: 'paper:writing', mode: 'typing', length: 64 }));
    const writingProgress = await hostQ.next(
      (m) => m.type === 'state' && m.state.players.guest.noteCompose === 'typing' && m.state.players.guest.noteDraftLength === 64
    );
    expect(writingProgress.type === 'state' && writingProgress.state.players.guest.noteDraftLength).toBe(64);

    guestWs.send(JSON.stringify({ type: 'turn:pass', noteText: '¿Nos vemos hoy?' }));
    const passedState = await hostQ.next((m) => m.type === 'state' && m.state.phase === 'passed_answering');
    expect(passedState.type === 'state' && passedState.state.players.guest.noteDraftLength).toBe(0);
    expect(passedState.type === 'state' && passedState.state.paper.answerReady).toBe(false);

    hostWs.send(JSON.stringify({ type: 'turn:paddle', choice: 'no' }));
    const blockedPaddle = await hostQ.next((m) => m.type === 'error');
    expect(blockedPaddle.type).toBe('error');

    hostWs.send(JSON.stringify({ type: 'paper:ready_to_answer' }));
    const readyAnswerState = await hostQ.next(
      (m) => m.type === 'state' && m.state.phase === 'passed_answering' && m.state.paper.answerReady
    );
    expect(readyAnswerState.type === 'state' && readyAnswerState.state.paper.answerReady).toBe(true);

    hostWs.send(JSON.stringify({ type: 'turn:paddle', choice: 'no' }));
    const doneMsg = await guestQ.next((m) => m.type === 'state' && m.state.phase === 'round_complete');
    expect(doneMsg.type === 'state' && doneMsg.state.paper.revealedText).toBe('¿Nos vemos hoy?');

    hostWs.send(JSON.stringify({ type: 'mug:sip' }));
    await hostQ.next((m) => m.type === 'state' && m.state.players.host.coffeeLevel === 2);

    guestWs.send(JSON.stringify({ type: 'yerba:pour' }));
    await hostQ.next((m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'mate_yerba');
    guestWs.send(JSON.stringify({ type: 'termo:cebar' }));
    await guestQ.next(
      (m) => m.type === 'state' && m.state.players.guest.mateWaterLevel === 3 && !m.state.players.guest.mateCebando
    );
    guestWs.send(JSON.stringify({ type: 'mate:sip' }));
    const mateSipFx = await hostQ.next((m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'mate_sip');
    expect(mateSipFx.type === 'fx' && mateSipFx.variant).toBe(0);

    hostWs.send(JSON.stringify({ type: 'table:prop', prop: 'remote' }));
    const remoteState = await guestQ.next((m) => m.type === 'state' && m.state.ambientLightOn === false);
    expect(remoteState.type === 'state' && remoteState.state.ambientLightOn).toBe(false);
    const remoteFx = await guestQ.next((m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'remote');
    expect(remoteFx.type).toBe('fx');

    hostWs.send(JSON.stringify({ type: 'radio:grab' }));
    const hostGrabbedRadio = await hostQ.next((m) => m.type === 'state' && m.state.radioHolder === 'host');
    expect(hostGrabbedRadio.type === 'state' && hostGrabbedRadio.state.radioHolder).toBe('host');

    hostWs.send(JSON.stringify({ type: 'table:prop', prop: 'radio' }));
    const noBattErr = await hostQ.next((m) => m.type === 'error');
    expect(noBattErr.type === 'error' && noBattErr.code).toBe('RADIO_NO_BATTERIES');

    hostWs.send(JSON.stringify({ type: 'table:prop', prop: 'radio_batteries' }));
    const battState = await guestQ.next((m) => m.type === 'state' && m.state.radioBatteries === true);
    expect(battState.type === 'state' && battState.state.radioBatteries).toBe(true);
    const battFx = await guestQ.next((m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'radio_batteries');
    expect(battFx.type).toBe('fx');

    hostWs.send(JSON.stringify({ type: 'table:prop', prop: 'radio' }));
    const radioOnState = await guestQ.next((m) => m.type === 'state' && m.state.radioOn === true);
    expect(radioOnState.type === 'state' && radioOnState.state.radioOn).toBe(true);
    expect(radioOnState.type === 'state' && typeof radioOnState.state.radioAnchorAt).toBe('number');
    expect(radioOnState.type === 'state' && radioOnState.state.radioTuningMs).toBe(2400);
    expect(radioOnState.type === 'state' && typeof radioOnState.serverNow).toBe('number');
    const radioFx = await guestQ.next((m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'radio');
    expect(radioFx.type).toBe('fx');

    guestWs.send(JSON.stringify({ type: 'table:prop', prop: 'radio_tune' }));
    const guestTuneBlocked = await guestQ.next((m) => m.type === 'error' && m.code === 'RADIO_NOT_HELD');
    expect(guestTuneBlocked.type).toBe('error');

    guestWs.send(JSON.stringify({ type: 'radio:grab' }));
    const guestRequested = await hostQ.next((m) => m.type === 'state' && m.state.radioRequestBy === 'guest');
    expect(guestRequested.type === 'state' && guestRequested.state.radioHolder).toBe('host');

    hostWs.send(JSON.stringify({ type: 'radio:yield' }));
    const yieldedToGuest = await guestQ.next((m) => m.type === 'state' && m.state.radioHolder === 'guest');
    expect(yieldedToGuest.type === 'state' && yieldedToGuest.state.radioRequestBy).toBeNull();

    guestWs.send(JSON.stringify({ type: 'table:prop', prop: 'radio_tune' }));
    const tunedState = await hostQ.next((m) => m.type === 'state' && m.state.radioStation === 1);
    expect(tunedState.type === 'state' && tunedState.state.radioStation).toBe(1);
    expect(tunedState.type === 'state' && tunedState.state.radioTuningMs).toBe(1100);
    const tunedFx = await hostQ.next((m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'radio_tune');
    expect(tunedFx.type).toBe('fx');

    guestWs.send(JSON.stringify({ type: 'radio:volume', delta: 1 }));
    const volUpState = await hostQ.next((m) => m.type === 'state' && m.state.radioVolume === 75);
    expect(volUpState.type === 'state' && volUpState.state.radioVolume).toBe(75);
    const volFx = await hostQ.next((m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'radio_volume');
    expect(volFx.type).toBe('fx');

    hostWs.send(JSON.stringify({ type: 'table:prop', prop: 'radio_antenna' }));
    const antState = await guestQ.next((m) => m.type === 'state' && m.state.radioAntennaPose !== 0);
    expect(antState.type === 'state' && antState.state.radioAntennaPose).not.toBe(0);
    const antFx = await guestQ.next((m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'radio_antenna');
    expect(antFx.type).toBe('fx');

    guestWs.send(JSON.stringify({ type: 'radio:release' }));
    const releasedRadio = await hostQ.next((m) => m.type === 'state' && m.state.radioHolder === null);
    expect(releasedRadio.type === 'state' && releasedRadio.state.radioHolder).toBeNull();

    guestWs.send(JSON.stringify({ type: 'drink:switch' }));
    const switchedToCoffee = await hostQ.next((m) => m.type === 'state' && m.state.players.guest.drinkStyle === 'coffee');
    expect(switchedToCoffee.type === 'state' && switchedToCoffee.state.players.guest.drinkStyle).toBe('coffee');
    const switchFx = await hostQ.next((m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'drink_switch');
    expect(switchFx.type).toBe('fx');

    hostWs.send(JSON.stringify({ type: 'ac:grab' }));
    const acGrabbed = await guestQ.next((m) => m.type === 'state' && m.state.acRemoteHolder === 'host');
    expect(acGrabbed.type === 'state' && acGrabbed.state.acRemoteHolder).toBe('host');

    guestWs.send(JSON.stringify({ type: 'ac:grab' }));
    const acBusy = await guestQ.next((m) => m.type === 'error' && m.code === 'AC_REMOTE_BUSY');
    expect(acBusy.type).toBe('error');

    hostWs.send(JSON.stringify({ type: 'ac:power' }));
    const acPowered = await guestQ.next((m) => m.type === 'state' && m.state.acOn === true);
    expect(acPowered.type === 'state' && acPowered.state.acOn).toBe(true);

    hostWs.send(JSON.stringify({ type: 'ac:temp', delta: 1 }));
    const acTemp25 = await guestQ.next((m) => m.type === 'state' && m.state.acTemp === 25);
    expect(acTemp25.type === 'state' && acTemp25.state.acTemp).toBe(25);

    hostWs.send(JSON.stringify({ type: 'ac:mode' }));
    const acHeated = await guestQ.next((m) => m.type === 'state' && m.state.acMode === 'heat');
    expect(acHeated.type === 'state' && acHeated.state.acMode).toBe('heat');

    hostWs.send(JSON.stringify({ type: 'ac:release' }));
    const acReleased = await guestQ.next((m) => m.type === 'state' && m.state.acRemoteHolder === null);
    expect(acReleased.type === 'state' && acReleased.state.acRemoteHolder).toBeNull();

    hostWs.send(JSON.stringify({ type: 'table:gesture', gesture: 'high_five' }));
    await guestQ.next((m) => m.type === 'fx' && m.kind === 'gesture' && m.key === 'high_five');
    guestWs.send(JSON.stringify({ type: 'table:gesture', gesture: 'high_five' }));
    const hitFx = await hostQ.next((m) => m.type === 'fx' && m.kind === 'gesture' && m.key === 'high_five_hit');
    expect(hitFx.type).toBe('fx');

    hostWs.send(JSON.stringify({ type: 'table:gesture', gesture: 'heart' }));
    const heartFx = await guestQ.next((m) => m.type === 'fx' && m.kind === 'gesture' && m.key === 'heart');
    expect(heartFx.type).toBe('fx');
    hostWs.send(JSON.stringify({ type: 'table:heart_release' }));
    const heartRelFx = await guestQ.next((m) => m.type === 'fx' && m.kind === 'gesture' && m.key === 'heart_release');
    expect(heartRelFx.type).toBe('fx');

    hostWs.send(JSON.stringify({ type: 'table:throw_cat' }));
    const cat1 = await guestQ.next((m) => m.type === 'fx' && m.kind === 'cat');

    hostWs.send(JSON.stringify({ type: 'table:throw_cat' }));
    const cat2 = await guestQ.next((m) => m.type === 'fx' && m.kind === 'cat');
    if (cat1.type === 'fx' && cat2.type === 'fx') {
      expect(cat1.variant).toBeGreaterThanOrEqual(0);
      expect(cat1.variant).toBeLessThan(CAT_VARIANT_COUNT);
      expect(cat2.variant).not.toBe(cat1.variant);
      expect(cat2.targetSeat).toBe('guest');
    }

    guestWs.send(JSON.stringify({ type: 'table:pet_cat', targetSeat: 'guest' }));
    const petFx = await hostQ.next(
      (m) => m.type === 'fx' && m.kind === 'cat' && m.key === 'pet_cat' && m.targetSeat === 'guest'
    );
    expect(petFx.type).toBe('fx');

    guestWs.send(JSON.stringify({ type: 'ac:grab' }));
    const guestAcGrabbed = await hostQ.next((m) => m.type === 'state' && m.state.acRemoteHolder === 'guest');
    expect(guestAcGrabbed.type === 'state' && guestAcGrabbed.state.acRemoteHolder).toBe('guest');

    guestWs.close();
    const vacatedMsg = await hostQ.next(
      (m) => m.type === 'state' && m.state.phase === 'waiting_peer' && !m.state.players.guest.connected
    );
    expect(vacatedMsg.type === 'state' && vacatedMsg.state.cats).toEqual({ host: null, guest: null });
    expect(vacatedMsg.type === 'state' && vacatedMsg.state.acRemoteHolder).toBeNull();
  });

  it('restores private Guess Who character and preserves drink state on sessionToken reconnect', async () => {
    const srv = await bootTestServer(true);
    const { origin, hostWs, guestWs, hostQ, guestQ, hostWelcome } = await seatPair(srv, 'guess_who');

    const hostPrivateState = await hostQ.next((m) => m.type === 'guess_who:private_state');
    const guestPrivateState = await guestQ.next((m) => m.type === 'guess_who:private_state');
    await guestQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who');
    await hostQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who');
    if (hostPrivateState.type !== 'guess_who:private_state' || guestPrivateState.type !== 'guess_who:private_state') {
      throw new Error('Expected a private character for both seats.');
    }

    hostWs.send(JSON.stringify({ type: 'mug:sip' }));
    await hostQ.next((m) => m.type === 'state' && m.state.players.host.coffeeLevel === 2);

    guestWs.send(JSON.stringify({ type: 'guess_who:ask', trait: 'glasses' }));
    await guestQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who_answer');
    await hostQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who_answer');
    hostWs.send(
      JSON.stringify({
        type: 'guess_who:answer',
        answer: getGuessWhoCharacter(hostPrivateState.state.secretCharacterId).traits.glasses
      })
    );
    const guestDiscardMsg = await guestQ.next(
      (m) => m.type === 'state' && m.state.guessWho.history.length === 1
    );
    await hostQ.next((m) => m.type === 'state' && m.state.guessWho.history.length === 1);
    if (guestDiscardMsg.type !== 'state') throw new Error('Expected guest discard state.');
    for (const characterId of getPendingGuessWhoDiscardIds(guestDiscardMsg.state.guessWho, 'guest')) {
      guestWs.send(JSON.stringify({ type: 'guess_who:toggle', characterId }));
      await hostQ.next((m) => m.type === 'state' && m.state.guessWho.lowered.guest.includes(characterId));
      await guestQ.next((m) => m.type === 'state' && m.state.guessWho.lowered.guest.includes(characterId));
    }

    guestWs.send(JSON.stringify({ type: 'guess_who:end_discard' }));
    await hostQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who' && m.state.guessWho.history.length === 1);
    await guestQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who' && m.state.guessWho.history.length === 1);

    hostWs.send(JSON.stringify({ type: 'guess_who:ask', trait: 'beard' }));
    await hostQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who_answer');
    await guestQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who_answer');
    guestWs.send(
      JSON.stringify({
        type: 'guess_who:answer',
        answer: getGuessWhoCharacter(guestPrivateState.state.secretCharacterId).traits.beard
      })
    );
    const hostDiscardMsg = await hostQ.next(
      (m) => m.type === 'state' && m.state.guessWho.history.length === 2
    );
    await guestQ.next((m) => m.type === 'state' && m.state.guessWho.history.length === 2);
    if (hostDiscardMsg.type !== 'state') throw new Error('Expected host discard state.');
    const targetToLower = getPendingGuessWhoDiscardIds(hostDiscardMsg.state.guessWho, 'host')[0]!;

    hostWs.send(JSON.stringify({ type: 'guess_who:toggle', characterId: targetToLower }));
    await hostQ.next((m) => m.type === 'state' && m.state.guessWho.lowered.host.includes(targetToLower));
    await guestQ.next((m) => m.type === 'state' && m.state.guessWho.lowered.host.includes(targetToLower));

    const replacement = connectTestWs(`ws://127.0.0.1:${srv.port}/ws`, origin);
    sockets.push(replacement);
    const replacementQ = createMessageQueue(replacement);
    await replacementQ.next((m) => m.type === 'lobby_info');
    replacement.send(
      JSON.stringify({
        type: 'hello',
        nickname: 'Mateo',
        armStyle: 'male',
        drinkStyle: 'coffee',
        sessionToken: hostWelcome.sessionToken
      })
    );

    const replacementWelcome = await replacementQ.next((m) => m.type === 'welcome');
    const replacementPrivateState = await replacementQ.next((m) => m.type === 'guess_who:private_state');
    expect(replacementWelcome.type === 'welcome' && replacementWelcome.state.phase).toBe('guess_who_discard');
    expect(replacementWelcome.type === 'welcome' && replacementWelcome.state.guessWho.lowered.host).toEqual([
      targetToLower
    ]);
    expect(replacementWelcome.type === 'welcome' && replacementWelcome.state.players.host.coffeeLevel).toBe(2);
    expect(replacementWelcome.type === 'welcome' && replacementWelcome.state.guessWho.history).toHaveLength(2);
    if (replacementPrivateState.type !== 'guess_who:private_state') {
      throw new Error('Expected restored private character.');
    }
    expect(replacementPrivateState.state.secretCharacterId).toBe(hostPrivateState.state.secretCharacterId);
  });

  it('starts a new Guess Who match with fresh private secrets when continuing into guess_who', async () => {
    const srv = await bootTestServer(true);
    const { hostWs, guestWs, hostQ, guestQ } = await seatPair(srv, 'guess_who');

    const hostPrivate1 = await hostQ.next((m) => m.type === 'guess_who:private_state');
    const guestPrivate1 = await guestQ.next((m) => m.type === 'guess_who:private_state');
    await hostQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who');
    await guestQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who');
    if (hostPrivate1.type !== 'guess_who:private_state' || guestPrivate1.type !== 'guess_who:private_state') {
      throw new Error('Expected private characters for initial Guess Who match.');
    }

    guestWs.send(JSON.stringify({ type: 'guess_who:guess', characterId: hostPrivate1.state.secretCharacterId }));
    await hostQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who_complete');
    await guestQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who_complete');

    guestWs.send(JSON.stringify({ type: 'guess_who:continue', mode: 'guess_who' }));
    const hostPrivate2 = await hostQ.next((m) => m.type === 'guess_who:private_state');
    const guestPrivate2 = await guestQ.next((m) => m.type === 'guess_who:private_state');
    const hostNextMatch = await hostQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who');
    const guestNextMatch = await guestQ.next((m) => m.type === 'state' && m.state.phase === 'guess_who');

    if (
      hostPrivate2.type !== 'guess_who:private_state' ||
      guestPrivate2.type !== 'guess_who:private_state' ||
      hostNextMatch.type !== 'state' ||
      guestNextMatch.type !== 'state'
    ) {
      throw new Error('Expected new private states and Guess Who match.');
    }

    expect(hostPrivate2.state.secretCharacterId).not.toBe(guestPrivate2.state.secretCharacterId);
    expect(hostNextMatch.state.round).toBe(1);
    expect(hostNextMatch.state.starterSeat).toBe('host');
    expect(hostNextMatch.state.activeSeat).toBe('host');
    expect(hostNextMatch.state.guessWho.history).toEqual([]);
    expect(guestNextMatch.state.guessWho.lowered).toEqual({ host: [], guest: [] });
  });

  it('configures an extended idleTimeout (>= 120s) and serves gzip-compressed bundles with cache headers', async () => {
    const srv = await bootTestServer(true);
    expect(srv.idleTimeoutSeconds).toBeGreaterThanOrEqual(120);

    const sampleJs = 'console.log("prettydecision");'.repeat(120);
    await fs.writeFile(path.join(tempDir, 'chunk-test1234.js'), sampleJs, 'utf8');

    const http = await import('node:http');
    const getRaw = (reqPath: string, acceptEncoding = 'gzip') =>
      new Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }>((resolve, reject) => {
        const req = http.get(
          `http://127.0.0.1:${srv.port}${reqPath}`,
          { headers: { 'Accept-Encoding': acceptEncoding } },
          (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (c: Buffer) => chunks.push(c));
            res.on('end', () =>
              resolve({
                status: res.statusCode ?? 0,
                headers: res.headers,
                body: Buffer.concat(chunks)
              })
            );
          }
        );
        req.on('error', reject);
      });

    const jsRes = await getRaw('/chunk-test1234.js', 'gzip');
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers['content-encoding']).toBe('gzip');
    expect(jsRes.headers['vary']).toBe('Accept-Encoding');
    expect(jsRes.headers['cache-control']).toBe('public, max-age=86400, immutable');
    expect(jsRes.body.byteLength).toBeLessThan(sampleJs.length / 4);
    expect(new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(jsRes.body)))).toBe(sampleJs);

    const htmlRes = await getRaw('/', 'gzip');
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers['cache-control']).toBe('no-cache');
  });

  it('exposes live buildId on /health and disables static caching in devMode', async () => {
    const srv = await bootTestServer(true, true);
    const firstHealth = (await (await fetch(`http://127.0.0.1:${srv.port}/health`)).json()) as {
      ok: boolean;
      dev?: boolean;
      buildId?: string;
    };
    expect(firstHealth.ok).toBe(true);
    expect(firstHealth.dev).toBe(true);
    expect(typeof firstHealth.buildId).toBe('string');
    expect((firstHealth.buildId ?? '').length).toBeGreaterThan(0);

    await fs.writeFile(path.join(tempDir, 'app.js'), 'console.log(1);', 'utf8');
    const assetRes = await fetch(`http://127.0.0.1:${srv.port}/app.js`);
    expect(assetRes.headers.get('cache-control')).toBe('no-store');

    await new Promise((r) => setTimeout(r, 20));
    await fs.writeFile(path.join(tempDir, 'index.html'), '<html><body>v2</body></html>', 'utf8');
    const secondHealth = (await (await fetch(`http://127.0.0.1:${srv.port}/health`)).json()) as {
      buildId?: string;
    };
    expect(secondHealth.buildId).not.toBe(firstHealth.buildId);
  });
});
