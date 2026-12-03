import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function getClientBuildConfig(isDev: boolean): { minify: true; sourcemap: 'linked' | 'none' } {
  return {
    minify: true,
    sourcemap: isDev ? 'linked' : 'none'
  };
}

export async function buildClient(options: { dev?: boolean } = {}): Promise<void> {
  const isDev = options.dev ?? false;
  const outDir = path.join(rootDir, 'dist', 'client');
  const stageDir = path.join(rootDir, 'dist', '.client-staging');
  const backupDir = path.join(rootDir, 'dist', '.client-old');
  await fs.rm(stageDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 80 });
  await fs.rm(backupDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 80 });

  const buildConfig = getClientBuildConfig(isDev);
  const result = await Bun.build({
    entrypoints: [path.join(rootDir, 'client', 'index.html')],
    outdir: stageDir,
    minify: buildConfig.minify,
    sourcemap: buildConfig.sourcemap
  });

  if (!result.success) {
    await fs.rm(stageDir, { recursive: true, force: true });
    for (const log of result.logs) {
      console.error(log);
    }
    throw new Error('Error compilando el cliente React + Phaser con Bun.build.');
  }

  const srcAssetsDir = path.join(rootDir, 'client', 'assets');
  const distAssetsDir = path.join(stageDir, 'assets');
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

  await fs.mkdir(path.dirname(outDir), { recursive: true });
  try {
    await fs.rename(outDir, backupDir);
  } catch {}
  await fs.rename(stageDir, outDir);
  await fs.rm(backupDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 80 });
}

if (import.meta.main) {
  await buildClient({ dev: process.argv.includes('--dev') });
}
