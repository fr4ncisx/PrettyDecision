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
  isRadminIp
} from '../server/radmin.js';
import { CAT_VARIANT_COUNT, type ServerMessage } from '../shared/protocol.js';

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
});

describe('gameServer WebSocket & Radmin security (Bun.serve)', () => {
  const servers: RunningGameServer[] = [];
  const sockets: WebSocket[] = [];
  let tempDir = '';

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

  it('enforces Radmin Origin, gender roles, cat plushie throw, mug sip and empty seat on close', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-bun-test-'));
    await fs.writeFile(path.join(tempDir, 'index.html'), '<html><body>ok</body></html>', 'utf8');

    const srv = await startGameServer({
      radminIp: null,
      port: 0,
      clientDistDir: tempDir,
      bindHosts: ['127.0.0.1'],
      allowLoopback: true,
      allowLocalGuestParam: true
    });
    servers.push(srv);

    const badOriginRejected = await new Promise<boolean>((resolve) => {
      const badWs = connectTestWs(`ws://127.0.0.1:${srv.port}/ws`, 'https://rogue.example');
      sockets.push(badWs);
      badWs.addEventListener('error', () => resolve(true));
      badWs.addEventListener('close', () => resolve(true));
      badWs.addEventListener('open', () => resolve(false));
    });
    expect(badOriginRejected).toBe(true);

    const origin = `http://127.0.0.1:${srv.port}`;
    const hostWs = connectTestWs(`ws://127.0.0.1:${srv.port}/ws`, origin);
    const guestWs = connectTestWs(`ws://127.0.0.1:${srv.port}/ws?seat=guest`, origin);
    sockets.push(hostWs, guestWs);

    const hostQ = createMessageQueue(hostWs);
    const guestQ = createMessageQueue(guestWs);

    const hostLobby = await hostQ.next((m) => m.type === 'lobby_info');
    expect(hostLobby.type === 'lobby_info' && hostLobby.suggestedSeat).toBe('host');

    const guestLobby = await guestQ.next((m) => m.type === 'lobby_info');
    expect(guestLobby.type === 'lobby_info' && guestLobby.suggestedSeat).toBe('guest');

    hostWs.send(
      JSON.stringify({ type: 'hello', nickname: 'Mateo', armStyle: 'male', drinkStyle: 'coffee' })
    );
    await hostQ.next((m) => m.type === 'welcome');

    hostWs.send(JSON.stringify({ type: 'table:throw_cat' }));
    const soloCatErr = await hostQ.next((m) => m.type === 'error');
    expect(soloCatErr.type === 'error' && soloCatErr.code).toBe('RULE_DENIED');

    guestWs.send(
      JSON.stringify({ type: 'hello', nickname: 'Elena', armStyle: 'female', drinkStyle: 'mate' })
    );

    const readyStateMsg = await hostQ.next(
      (m) => m.type === 'state' && m.state.phase === 'answering'
    );
    expect(readyStateMsg.type === 'state' && readyStateMsg.state.starterSeat).toBe('guest');

    guestWs.send(JSON.stringify({ type: 'turn:paddle', choice: 'yes' }));
    await guestQ.next((m) => m.type === 'state' && m.state.phase === 'deciding_pass');

    guestWs.send(JSON.stringify({ type: 'turn:pass', noteText: '¿Nos vemos hoy?' }));
    const passedMsg = await hostQ.next(
      (m) => m.type === 'state' && m.state.phase === 'passed_answering'
    );
    expect(passedMsg.type === 'state' && passedMsg.state.paper.questionText).toBe('¿Nos vemos hoy?');

    hostWs.send(JSON.stringify({ type: 'turn:paddle', choice: 'no' }));
    hostWs.send(JSON.stringify({ type: 'paper:close' }));

    const doneMsg = await guestQ.next(
      (m) => m.type === 'state' && m.state.phase === 'round_complete'
    );
    expect(doneMsg.type === 'state' && doneMsg.state.paper.revealedText).toBe('¿Nos vemos hoy?');

    hostWs.send(JSON.stringify({ type: 'mug:sip' }));
    const mugMsg = await hostQ.next(
      (m) => m.type === 'state' && m.state.players.host.coffeeLevel === 2
    );
    expect(mugMsg.type).toBe('state');

    guestWs.send(JSON.stringify({ type: 'termo:cebar' }));
    const earlyCebarErr = await guestQ.next((m) => m.type === 'error');
    expect(earlyCebarErr.type === 'error' && earlyCebarErr.message).toContain('yerba');

    guestWs.send(JSON.stringify({ type: 'yerba:pour' }));
    const yerbaFx = await hostQ.next(
      (m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'mate_yerba'
    );
    expect(yerbaFx.type).toBe('fx');

    guestWs.send(JSON.stringify({ type: 'termo:cebar' }));
    const mateFilled = await guestQ.next(
      (m) => m.type === 'state' && m.state.players.guest.mateWaterLevel === 3 && !m.state.players.guest.mateCebando
    );
    expect(mateFilled.type).toBe('state');

    guestWs.send(JSON.stringify({ type: 'mate:sip' }));
    const mateSipFx = await hostQ.next(
      (m) => m.type === 'fx' && m.kind === 'prop' && m.key === 'mate_sip'
    );
    expect(mateSipFx.type === 'fx' && mateSipFx.variant).toBe(0);

    hostWs.send(JSON.stringify({ type: 'table:gesture', gesture: 'high_five' }));
    const gestureFx = await guestQ.next(
      (m) => m.type === 'fx' && m.kind === 'gesture' && m.key === 'high_five'
    );
    expect(gestureFx.type).toBe('fx');

    guestWs.send(JSON.stringify({ type: 'table:gesture', gesture: 'high_five' }));
    const hitFx = await hostQ.next(
      (m) => m.type === 'fx' && m.kind === 'gesture' && m.key === 'high_five_hit'
    );
    expect(hitFx.type).toBe('fx');

    guestWs.send(JSON.stringify({ type: 'table:gesture', gesture: 'shrug' }));
    const shrugFx = await hostQ.next(
      (m) => m.type === 'fx' && m.kind === 'gesture' && m.key === 'shrug'
    );
    expect(shrugFx.type).toBe('fx');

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

    guestWs.send(JSON.stringify({ type: 'table:throw_cat' }));
    const dualCatsState = await hostQ.next(
      (m) => m.type === 'state' && m.state.cats.host !== null && m.state.cats.guest !== null
    );
    const catToHost = await hostQ.next(
      (m) => m.type === 'fx' && m.kind === 'cat' && m.key === 'throw_cat' && m.targetSeat === 'host'
    );
    if (cat2.type === 'fx' && catToHost.type === 'fx' && dualCatsState.type === 'state') {
      expect(dualCatsState.state.cats).toEqual({
        host: catToHost.variant ?? null,
        guest: cat2.variant ?? null
      });
    }

    guestWs.send(JSON.stringify({ type: 'table:pet_cat', targetSeat: 'host' }));
    const petFx = await hostQ.next(
      (m) => m.type === 'fx' && m.kind === 'cat' && m.key === 'pet_cat' && m.targetSeat === 'host'
    );
    expect(petFx.type === 'fx' && petFx.variant).toBeGreaterThanOrEqual(0);

    guestWs.close();
    const vacatedMsg = await hostQ.next(
      (m) => m.type === 'state' && m.state.phase === 'waiting_peer' && !m.state.players.guest.connected
    );
    expect(vacatedMsg.type === 'state' && vacatedMsg.state.players.guest.nickname).toBe('');
    expect(vacatedMsg.type === 'state' && vacatedMsg.state.players.guest.armStyle).toBeNull();
    expect(vacatedMsg.type === 'state' && vacatedMsg.state.cats).toEqual({ host: null, guest: null });
  });
});
