import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildClient } from './build.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const clientDir = path.join(rootDir, 'client');
const sharedDir = path.join(rootDir, 'shared');

await buildClient({ dev: true });

const serverProc = Bun.spawn([process.execPath, '--watch', 'server/index.ts'], {
  cwd: rootDir,
  env: { ...process.env, PRETTY_DEV: '1' },
  stdin: 'inherit',
  stdout: 'inherit',
  stderr: 'inherit'
});

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let building = false;
let pending = false;

async function rebuild(): Promise<void> {
  if (building) {
    pending = true;
    return;
  }
  building = true;
  try {
    await buildClient({ dev: true });
    console.log('[dev] Cliente reconstruido.');
  } catch (err) {
    console.error('[dev] Error en rebuild:', err);
  } finally {
    building = false;
    if (pending) {
      pending = false;
      void rebuild();
    }
  }
}

const scheduleRebuild = () => {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  debounceTimer = setTimeout(() => {
    void rebuild();
  }, 90);
};

const clientWatcher = fs.watch(clientDir, { recursive: true }, scheduleRebuild);
const sharedWatcher = fs.watch(sharedDir, { recursive: true }, scheduleRebuild);

function stopAll(code = 0): void {
  clientWatcher.close();
  sharedWatcher.close();
  serverProc.kill();
  process.exit(code);
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

const exitCode = await serverProc.exited;
stopAll(exitCode);
