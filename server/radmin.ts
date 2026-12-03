import os from 'node:os';

export function normalizeIp(rawIp: string | undefined): string {
  if (!rawIp) {
    return '';
  }
  const withoutZone = rawIp.split('%')[0] ?? '';
  if (withoutZone.startsWith('::ffff:')) {
    return withoutZone.slice(7);
  }
  return withoutZone;
}

export function isValidIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) {
    return false;
  }
  for (const part of parts) {
    if (part.length === 0 || part.length > 3) {
      return false;
    }
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255 || String(num) !== part) {
      return false;
    }
  }
  return true;
}

export function isRadminIp(rawIp: string | undefined): boolean {
  const ip = normalizeIp(rawIp);
  if (!isValidIpv4(ip)) {
    return false;
  }
  return ip.startsWith('26.');
}

export function isLoopbackIp(rawIp: string | undefined): boolean {
  const ip = normalizeIp(rawIp);
  return ip === '127.0.0.1' || ip === '::1';
}

export function isAllowedRadminOrLoopbackIp(
  rawIp: string | undefined,
  allowLoopback = true
): boolean {
  if (isRadminIp(rawIp)) {
    return true;
  }
  return allowLoopback && isLoopbackIp(rawIp);
}

export function detectRadminIpv4(
  interfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = os.networkInterfaces()
): string | null {
  let fallbackRadminIp: string | null = null;

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) {
      continue;
    }
    for (const info of entries) {
      if (info.family !== 'IPv4' || info.internal) {
        continue;
      }
      if (!isRadminIp(info.address)) {
        continue;
      }
      if (name.toLowerCase().includes('radmin')) {
        return info.address;
      }
      fallbackRadminIp ??= info.address;
    }
  }

  return fallbackRadminIp;
}

export function buildAllowedOrigins(
  radminIp: string | null,
  port: number,
  extraOrigins: string[] = []
): Set<string> {
  const origins = new Set<string>(extraOrigins);
  origins.add(`http://127.0.0.1:${port}`);
  origins.add(`http://localhost:${port}`);
  if (radminIp) {
    origins.add(`http://${radminIp}:${port}`);
  }
  return origins;
}

export function resolveStartupBindings(radminIp: string | null): string[] {
  return radminIp ? [radminIp, '127.0.0.1'] : ['127.0.0.1'];
}

export function isAllowedOrigin(
  originHeader: string | undefined,
  allowedOrigins: Set<string>
): boolean {
  if (!originHeader) {
    return false;
  }
  return allowedOrigins.has(originHeader);
}
