import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startGameServer } from './gameServer.js';
import { detectRadminIpv4 } from './radmin.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isDev = process.argv.includes('--dev');
const port = Number(process.env.PORT ?? 3000);

const radminIp = detectRadminIpv4();
if (!radminIp && !isDev) {
  console.error('ERROR: No se detectó una interfaz Radmin VPN activa (IP 26.x.x.x).');
  console.error('Abre y conecta Radmin VPN antes de iniciar PrettyDecision.');
  process.exit(1);
}

const bindHosts = isDev
  ? [...(radminIp ? [radminIp] : []), '127.0.0.1']
  : [radminIp as string, '127.0.0.1'];

const running = await startGameServer({
  radminIp,
  port,
  clientDistDir: path.join(rootDir, 'dist', 'client'),
  bindHosts,
  allowLoopback: true,
  allowLocalGuestParam: isDev
});

console.log('=== PrettyDecision (Bun + Radmin VPN Only) ===');
console.log(`Interfaz Radmin VPN: ${running.radminIp ?? 'No detectada (modo dev local)'}`);
console.log(`URL Host (tu navegador): http://127.0.0.1:${running.port}`);
if (running.radminIp) {
  console.log(`URL Invitado (compartir por Discord): http://${running.radminIp}:${running.port}`);
}
if (isDev) {
  console.log('Modo dev: prueba invitado local en http://127.0.0.1:' + running.port + '/?seat=guest');
}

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
