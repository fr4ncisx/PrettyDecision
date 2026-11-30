import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function buildClient(options: { dev?: boolean } = {}): Promise<void> {
  const isDev = options.dev ?? false;
  const outDir = path.join(rootDir, 'dist', 'client');
  await fs.rm(outDir, { recursive: true, force: true });

  const result = await Bun.build({
    entrypoints: [path.join(rootDir, 'client', 'index.html')],
    outdir: outDir,
    minify: !isDev,
    sourcemap: isDev ? 'inline' : 'none'
  });

  if (!result.success) {
    for (const log of result.logs) {
      console.error(log);
    }
    throw new Error('Error compilando el cliente React + Phaser con Bun.build.');
  }

  const srcAssetsDir = path.join(rootDir, 'client', 'assets');
  const distAssetsDir = path.join(outDir, 'assets');
  try {
    await fs.mkdir(distAssetsDir, { recursive: true });
    const entries = await fs.readdir(srcAssetsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'raw') {
        continue;
      }
      await fs.cp(
        path.join(srcAssetsDir, entry.name),
        path.join(distAssetsDir, entry.name),
        { recursive: true }
      );
    }
  } catch {}
}

if (import.meta.main) {
  await buildClient({ dev: process.argv.includes('--dev') });
}
