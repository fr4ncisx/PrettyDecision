import fs from 'node:fs/promises';
import path from 'node:path';
import type { Server } from 'bun';
import type { SeatRole, TurnPhase } from '../shared/protocol.js';
import { isAllowedOrigin, isAllowedRadminOrLoopbackIp, normalizeIp } from './radmin.js';

export interface SocketData {
  seat: SeatRole | null;
  requestedSeatParam: SeatRole | null;
  remoteIp: string;
}

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
};

const COMPRESSIBLE_EXTENSIONS = new Set(['.js', '.mjs', '.css', '.html', '.svg', '.json', '.map']);

function isCompressibleFile(filePath: string): boolean {
  return COMPRESSIBLE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function getCacheControl(distRoot: string, filePath: string): string {
  const rel = path.relative(distRoot, filePath).replaceAll('\\', '/');
  if (rel === 'index.html') {
    return 'no-cache';
  }
  if (/^chunk-[^/]+\.(?:js|css)$/i.test(rel)) {
    return 'public, max-age=86400, immutable';
  }
  return 'public, max-age=300';
}

async function resolveStaticFile(distRoot: string, pathname: string): Promise<{ path: string; mtimeMs: number; size: number } | null> {
  const safeRelPath = pathname === '/' ? 'index.html' : pathname.slice(1);
  const resolvedPath = path.resolve(distRoot, safeRelPath);
  if (resolvedPath !== distRoot && !resolvedPath.startsWith(distRoot + path.sep)) {
    return null;
  }

  try {
    const stat = await fs.stat(resolvedPath);
    if (stat.isFile()) {
      return { path: resolvedPath, mtimeMs: stat.mtimeMs, size: stat.size };
    }
  } catch {
  }

  const fallback = path.join(distRoot, 'index.html');
  try {
    const stat = await fs.stat(fallback);
    if (stat.isFile()) {
      return { path: fallback, mtimeMs: stat.mtimeMs, size: stat.size };
    }
  } catch {
  }
  return null;
}

export interface HttpRouterDeps {
  distRoot: string;
  allowLoopback: boolean;
  radminIp: string | null;
  getAllowedOrigins: () => Set<string>;
  getPhase: () => TurnPhase;
  devMode?: boolean;
  getBuildId?: () => Promise<string>;
}

export function createHttpHandler(deps: HttpRouterDeps) {
  const gzipCache = new Map<string, { mtimeMs: number; data: Uint8Array }>();

  return async (req: Request, bunServer: Server<SocketData>): Promise<Response | undefined> => {
    const remoteIp = normalizeIp(bunServer.requestIP(req)?.address);
    if (!isAllowedRadminOrLoopbackIp(remoteIp, deps.allowLoopback)) {
      return new Response(
        'Acceso bloqueado: PrettyDecision solo permite conexiones via Radmin VPN (26.x.x.x).',
        { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS } }
      );
    }

    const reqUrl = new URL(req.url);

    if (reqUrl.pathname === '/ws') {
      const origin = req.headers.get('origin') ?? undefined;
      if (!isAllowedOrigin(origin, deps.getAllowedOrigins())) {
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
      return upgraded ? undefined : new Response('Upgrade failed', { status: 400, headers: SECURITY_HEADERS });
    }

    if (reqUrl.pathname === '/health') {
      const devPayload = deps.devMode
        ? { dev: true, buildId: await deps.getBuildId?.() }
        : {};
      return Response.json(
        {
          ok: true,
          radminIp: deps.radminIp,
          phase: deps.getPhase(),
          ...devPayload
        },
        { headers: SECURITY_HEADERS }
      );
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: SECURITY_HEADERS });
    }

    const resolved = await resolveStaticFile(deps.distRoot, reqUrl.pathname);
    if (!resolved) {
      return new Response('Cliente no compilado. Ejecutá bun run build o bun run dev.', {
        status: 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS }
      });
    }

    const file = Bun.file(resolved.path);
    const cacheControl = deps.devMode ? 'no-store' : getCacheControl(deps.distRoot, resolved.path);
    const acceptGzip = /\bgzip\b/i.test(req.headers.get('accept-encoding') ?? '');
    const shouldGzip = acceptGzip && resolved.size >= 256 && isCompressibleFile(resolved.path);

    const headers: Record<string, string> = {
      'Content-Type': file.type,
      'Cache-Control': cacheControl,
      ...SECURITY_HEADERS
    };
    if (shouldGzip) {
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
    }

    if (req.method === 'HEAD') {
      return new Response(null, { status: 200, headers });
    }

    if (shouldGzip) {
      let cached = gzipCache.get(resolved.path);
      if (!cached || cached.mtimeMs !== resolved.mtimeMs) {
        const raw = new Uint8Array(await file.arrayBuffer());
        cached = { mtimeMs: resolved.mtimeMs, data: Bun.gzipSync(raw) };
        if (gzipCache.size > 64) {
          gzipCache.clear();
        }
        gzipCache.set(resolved.path, cached);
      }
      return new Response(Buffer.from(cached.data), { status: 200, headers });
    }

    return new Response(file, { status: 200, headers });
  };
}
