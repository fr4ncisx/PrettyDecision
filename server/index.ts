import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startGameServer } from './gameServer.js';
import { detectRadminIpv4, resolveStartupBindings } from './radmin.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT ?? 3000);
const radminIp = detectRadminIpv4();
const bindHosts = resolveStartupBindings(radminIp);

const running = await startGameServer({
  radminIp,
  port,
  clientDistDir: path.join(rootDir, 'dist', 'client'),
  bindHosts,
  allowLoopback: true,
  allowLocalGuestParam: true,
  devMode: process.env.PRETTY_DEV === '1'
});

console.log('=== PrettyDecision (Bun + Radmin VPN) ===');
console.log(`Interfaz Radmin VPN: ${running.radminIp ?? 'No detectada (modo solo local)'}`);
console.log(`URL Host (tu navegador): http://127.0.0.1:${running.port}`);
if (running.radminIp) {
  console.log(`URL Invitado (compartir por Discord): http://${running.radminIp}:${running.port}`);
}
console.log(`Invitado local (?seat=guest): http://127.0.0.1:${running.port}/?seat=guest`);

const shutdown = async () => {
  await running.close();
  process.exit(0);
};

process.on('SIGINT', () => {
  void shutdown();
});
process.on('SIGTERM', () => {
  void shutdown();
});
