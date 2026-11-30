/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'node:crypto';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  const dbSecret = process.env.SQL_PASSWORD?.trim();
  if (dbSecret) {
    return crypto
      .createHmac('sha256', dbSecret)
      .update('sms-portal-session-signing-v1')
      .digest('hex');
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

export interface PortalSessionPayload {
  uid: string;
  username: string;
  role: string;
  iat: number;
  exp: number;
}

const PORTAL_TOKEN_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 1 year (persistent active session)

export function signPortalSyncToken(input: {
  uid: string;
  username: string;
  role: string;
}): string {
  const now = Date.now();
  const payload: PortalSessionPayload = {
    uid: input.uid,
    username: input.username,
    role: input.role,
    iat: now,
    exp: now + PORTAL_TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `ps1.${encodedPayload}.${signature}`;
}

export function verifyPortalSyncToken(token: string): PortalSessionPayload | null {
  try {
    if (!token || !token.startsWith('ps1.')) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [, encodedPayload, providedSig] = parts;
    if (!encodedPayload || !providedSig) return null;

    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(encodedPayload)
      .digest('base64url');

    const providedBuf = Buffer.from(providedSig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (providedBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<PortalSessionPayload>;

    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.username !== 'string' ||
      !parsed.username ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }

    return {
      uid: parsed.uid,
      username: parsed.username,
      role: typeof parsed.role === 'string' ? parsed.role : 'Operator',
      iat: typeof parsed.iat === 'number' ? parsed.iat : 0,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function parseCookieValue(cookieHeader: string | undefined, cookieName: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    if (key === cookieName) {
      const rawVal = pair.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return null;
}
