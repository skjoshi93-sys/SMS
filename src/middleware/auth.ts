/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';
import { verifyPortalSyncToken, parseCookieValue } from '../lib/portalSession.ts';

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  name?: string;
  role?: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser | DecodedIdToken;
}

const PORTAL_SESSION_COOKIE = 'sms_portal_session';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function isCookieCsrfSafe(req: Request): boolean {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return true;
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return false;
    } catch {
      return false;
    }
  }
  const hasCustomHeader = Boolean(req.headers['x-requested-with'] || req.headers['content-type']?.includes('application/json'));
  return Boolean(origin || hasCustomHeader);
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  let token = '';
  let fromCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split('Bearer ')[1]?.trim() || '';
  }

  if (!token) {
    const cookieToken = parseCookieValue(req.headers.cookie, PORTAL_SESSION_COOKIE);
    if (cookieToken && isCookieCsrfSafe(req)) {
      token = cookieToken;
      fromCookie = true;
    }
  }

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  // 1. Verify signed Portal Session token (Bearer header or HttpOnly cookie)
  const portalPayload = verifyPortalSyncToken(token);
  if (portalPayload) {
    try {
      const portalEmail = `${portalPayload.username.toLowerCase()}@portal.local`;
      await getOrCreateUser(portalPayload.uid, portalEmail, portalPayload.username);
      req.user = {
        uid: portalPayload.uid,
        email: portalEmail,
        name: portalPayload.username,
        role: portalPayload.role,
      };
      return next();
    } catch (error) {
      console.error('Error linking portal user to Cloud SQL:', error);
      return res.status(500).json({ error: 'Authentication service temporarily unavailable' });
    }
  }

  if (fromCookie) {
    return res.status(401).json({ error: 'Unauthorized: Invalid session cookie' });
  }

  // 2. Fallback: Verify Firebase ID token when Firebase Admin is configured
  if (!adminAuth) {
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;
    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email || '',
      decodedToken.name || null
    );
    if (dbUser && typeof (dbUser as any).role === 'string') {
      (req.user as AuthenticatedUser).role = (dbUser as any).role;
    }
    return next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const role = String((req.user as AuthenticatedUser | undefined)?.role || '').trim().toLowerCase();
  if (role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden: Administrator access required' });
  }
  return next();
};
