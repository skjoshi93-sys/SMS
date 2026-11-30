/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { geminiModelManager } from './src/server/geminiModelManager';
import { validateGeminiConfiguration, getEffectiveGeminiApiKey } from './src/server/geminiConfigValidator';
import { resolveAutoVersionState, getLatestPersistedVersionState } from './src/server/buildVersionTracker';
import { requireAuth, requireAdmin, type AuthRequest } from './src/middleware/auth.ts';
import { resolveTaxRuleSetForFy } from './src/lib/incomeTaxEngine.ts';
import {
  getSyncStatus,
  getFullSyncSnapshot,
  getDeltaChangesSince,
  applySyncPush,
  wipeCloudSqlDatabase,
  verifyPortalCredentials,
} from './src/db/repository.ts';
import { getOrCreateUser } from './src/db/users.ts';
import {
  signPortalSyncToken,
  verifyPortalSyncToken,
  parseCookieValue,
} from './src/lib/portalSession.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
const port = parseInt(process.env.PORT || '3000', 10);
const isProd = process.env.NODE_ENV === 'production';

// Disable ETag globally so mobile browsers & reverse proxies never serve 304 stale API responses
app.set('etag', false);

// Parse JSON and urlencoded payloads with generous payload size limits for image OCR & multi-page draft sync
app.use(express.json({ limit: '150mb' }));
app.use(express.urlencoded({ extended: true, limit: '150mb' }));

// Anti-caching and strict same-origin CORS middleware (never wildcard on authenticated routes)
app.use((req, res, next) => {
  const requestOrigin = req.headers.origin;
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (requestOrigin && forwardedHost) {
    try {
      const originUrl = new URL(requestOrigin);
      if (originUrl.host === forwardedHost) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
      }
    } catch {
      // ignore malformed origin header
    }
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Cache-Control, Pragma, Expires, Surrogate-Control, x-source, x-manual-approval');
  if (
    req.path.startsWith('/api/') ||
    req.path === '/' ||
    req.path.endsWith('.html') ||
    req.path === '/sw.js' ||
    req.path === '/manifest.json'
  ) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Paths to database storage and persistent cache files
const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const PERSISTENT_DRIVE_FILE = path.join(DATA_DIR, 'persistent_drive_account.json');
const OCR_DRAFT_FILE = path.join(DATA_DIR, 'ocr_draft.json');
const OCR_DRAFT_IMAGES_DIR = path.join(DATA_DIR, 'ocr_draft_images');
const SNAPSHOTS_DIR = path.join(DATA_DIR, 'snapshots');
const INCOME_TAX_FILE = path.join(DATA_DIR, 'income_tax_apa.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(SNAPSHOTS_DIR)) {
  fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
}
if (!fs.existsSync(OCR_DRAFT_IMAGES_DIR)) {
  fs.mkdirSync(OCR_DRAFT_IMAGES_DIR, { recursive: true });
}

// Default initial users
const DEFAULT_USERS = [
  {
    id: 'admin',
    username: 'admin',
    fullName: 'Developer',
    passwordHash: 'Mahera@786',
    role: 'Admin',
    permissions: {
      canAddStudent: true,
      canEditStudent: true,
      canDeleteStudent: true,
      canGenerateTC: true,
      canManageUsers: true,
      canBackupRestore: true,
    },
    createdAt: 1700000000000,
    updatedAt: 1700000000000
  },
  {
    id: 'operator',
    username: 'CF8952',
    fullName: 'स्कॉलर प्रभार (Operator)',
    passwordHash: 'Mahera@786',
    role: 'Operator',
    permissions: {
      canAddStudent: true,
      canEditStudent: true,
      canDeleteStudent: false,
      canGenerateTC: true,
      canManageUsers: false,
      canBackupRestore: false,
    },
    createdAt: 1700000000000,
    updatedAt: 1700000000000
  }
];

interface DatabaseSchema {
  students: any[];
  backups: any[];
  users: any[];
  schoolLogo: string;
  tcShowWatermark: boolean;
  studentRegisters: any[];
  lastUpdated: number;
  revision: number;
  explicitWipe?: boolean;
}

const DEFAULT_STUDENT_REGISTERS = [
  { id: 'reg-1', name: 'Register 1', registerNumber: 1, scholarFrom: 1, scholarTo: 266, description: 'Scholar Nos. 001 - 266', status: 'active', createdAt: 1700000000000 },
  { id: 'reg-2', name: 'Register 2', registerNumber: 2, scholarFrom: 267, scholarTo: 550, description: 'Scholar Nos. 267 - 550', status: 'active', createdAt: 1700000000001 },
  { id: 'reg-3', name: 'Register 3', registerNumber: 3, scholarFrom: 551, scholarTo: 1210, description: 'Scholar Nos. 551 - 1210', status: 'active', createdAt: 1700000000002 },
  { id: 'reg-4', name: 'Register 4', registerNumber: 4, scholarFrom: 1211, scholarTo: 1871, description: 'Scholar Nos. 1211 - 1871', status: 'active', createdAt: 1700000000003 },
  { id: 'reg-5', name: 'Register 5', registerNumber: 5, scholarFrom: 1872, scholarTo: 2528, description: 'Scholar Nos. 1872 - 2528', status: 'active', createdAt: 1700000000004 },
  { id: 'reg-6', name: 'Register 6', registerNumber: 6, scholarFrom: 2529, scholarTo: 99999, description: 'Scholar Nos. 2529 - Current Running', status: 'active', createdAt: 1700000000005 },
];

function normalizeStudentRegisters(raw: any): any[] {
  try {
    let parsed = raw;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return [];
      parsed = JSON.parse(trimmed);
    }
    if (Array.isArray(parsed)) {
      return parsed.filter(r => r && typeof r === 'object' && (r.id || r.registerNumber));
    }
  } catch {
    // ignore invalid JSON
  }
  return [];
}

function readDatabase(): DatabaseSchema {
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      if (content.trim()) {
        const parsed = JSON.parse(content);
        const parsedRegs = normalizeStudentRegisters(parsed.studentRegisters);
        return {
          students: Array.isArray(parsed.students) ? parsed.students : [],
          backups: Array.isArray(parsed.backups) ? parsed.backups : [],
          users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : DEFAULT_USERS,
          schoolLogo: parsed.schoolLogo || '',
          tcShowWatermark: parsed.tcShowWatermark !== false,
          studentRegisters: parsedRegs.length > 0 ? parsedRegs : DEFAULT_STUDENT_REGISTERS,
          lastUpdated: parsed.lastUpdated || Date.now(),
          revision: parsed.revision || 1,
          explicitWipe: Boolean(parsed.explicitWipe)
        };
      }
    }
  } catch (err) {
    console.error('[DATABASE] Error reading database.json:', err);
  }

  const initialDb: DatabaseSchema = {
    students: [],
    backups: [],
    users: DEFAULT_USERS,
    schoolLogo: '',
    tcShowWatermark: true,
    studentRegisters: DEFAULT_STUDENT_REGISTERS,
    lastUpdated: Date.now(),
    revision: 1
  };
  writeDatabase(initialDb);
  return initialDb;
}

function writeAtomicFileSync(targetFile: string, content: string): void {
  const dir = path.dirname(targetFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tempFile = `${targetFile}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  try {
    fs.writeFileSync(tempFile, content, 'utf-8');
    fs.renameSync(tempFile, targetFile);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch (e) {}
    }
    throw err;
  }
}

function writeDatabase(data: DatabaseSchema): boolean {
  try {
    const raw = JSON.stringify(data, null, 2);
    writeAtomicFileSync(DB_FILE, raw);

    // Also partition registers if registers exist
    try {
      partitionRegisters(data.students, data.revision, data.lastUpdated, data.studentRegisters);
    } catch (e) {
      // Non-critical register partition error
    }

    return true;
  } catch (err) {
    console.error('[DATABASE] Error writing database.json:', err);
    return false;
  }
}

function partitionRegisters(students: any[], revision: number, lastUpdated: number, configuredRegisters?: any[]) {
  const active = students.filter(s => s && !s.isDeleted);
  const validConfigured = normalizeStudentRegisters(configuredRegisters);
  const sourceRegisters = validConfigured.length > 0 ? validConfigured : DEFAULT_STUDENT_REGISTERS;
  const registers = sourceRegisters.map((r: any, idx: number) => ({
    num: Number(r.registerNumber || idx + 1),
    from: Number(r.scholarFrom || 0),
    to: Number(r.scholarTo || 0),
    name: r.name || `Register ${idx + 1}`
  }));

  for (const reg of registers) {
    const regStudents = active.filter(s => {
      if (reg.from <= 0 || reg.to < reg.from) return false;
      const roll = parseInt(String(s.rollNumber || s.scholarNo || '').replace(/\D/g, ''), 10);
      return !isNaN(roll) && roll >= reg.from && roll <= reg.to;
    });

    const regFile = path.join(DATA_DIR, `database_reg${reg.num}.json`);
    const regData = {
      registerNumber: reg.num,
      scholarFrom: reg.from,
      scholarTo: reg.to,
      name: reg.name,
      students: regStudents,
      lastUpdated,
      revision
    };
    try {
      writeAtomicFileSync(regFile, JSON.stringify(regData, null, 2));
    } catch (e) {}
  }
}

function computeDatabaseHash(data: DatabaseSchema): string {
  const active = (data.students || []).filter(s => s && !s.isDeleted);
  let maxUpdatedAt = 0;
  let checksum = 2166136261;
  for (let i = 0; i < active.length; i++) {
    const s = active[i];
    const u = Number(s.updatedAt || s.createdAt || 0);
    if (u > maxUpdatedAt) maxUpdatedAt = u;
    const token = `${s.rollNumber || s.scholarNo || ''}|${s.studentName || ''}|${u}`;
    for (let j = 0; j < token.length; j++) {
      checksum ^= token.charCodeAt(j);
      checksum = Math.imul(checksum, 16777619) >>> 0;
    }
  }
  return `h_${active.length}_${data.revision || 1}_${data.lastUpdated || 0}_${maxUpdatedAt}_${checksum.toString(36)}`;
}

// -------------------------------------------------------------
// Real-time Server-Sent Events (SSE) Fabric (Authenticated Tickets)
// -------------------------------------------------------------
const sseClients = new Set<express.Response>();
const sseTickets = new Map<string, { uid: string; expiresAt: number }>();

function cleanupExpiredSseTickets(): void {
  const now = Date.now();
  for (const [ticket, meta] of sseTickets.entries()) {
    if (meta.expiresAt <= now) {
      sseTickets.delete(ticket);
    }
  }
}

interface SyncBroadcastMeta {
  revision: number;
  count: number;
  dataHash: string;
  lastUpdated: number;
  explicitWipe?: boolean;
  schoolLogo?: string;
  tcShowWatermark?: boolean;
  studentRegisters?: any[];
}

function broadcastSyncUpdate(meta: SyncBroadcastMeta) {
  // Send lightweight metadata over SSE (never multi-MB student arrays)
  const payload = `data: ${JSON.stringify({
    type: 'sync_update',
    revision: meta.revision,
    count: meta.count,
    dataHash: meta.dataHash,
    explicitWipe: Boolean(meta.explicitWipe),
    schoolLogo: meta.schoolLogo,
    tcShowWatermark: meta.tcShowWatermark,
    studentRegisters: meta.studentRegisters,
    lastUpdated: meta.lastUpdated,
  })}\n\n`;

  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

// Keepalive pings for SSE clients every 20 seconds
setInterval(() => {
  for (const client of sseClients) {
    try {
      client.write(':keepalive\n\n');
    } catch {
      sseClients.delete(client);
    }
  }
}, 20000);

// -------------------------------------------------------------
// API Endpoints
// -------------------------------------------------------------

const SERVER_BOOT_TIME = Date.now();
const AUTO_VERSION_STATE = resolveAutoVersionState(process.cwd());

// Version Check (auto-tracked via buildVersionTracker, 100% synced with client bundle)
app.get('/api/version', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  const liveVersion = getLatestPersistedVersionState(process.cwd()) || AUTO_VERSION_STATE;
  res.json({
    version: liveVersion.version,
    buildNumber: liveVersion.buildDate,
    releaseDate: liveVersion.buildDate,
    buildTime: SERVER_BOOT_TIME
  });
});

// Google Hindi Input Tools (Transliteration IME) Cached Proxy
const hindiTranslitCache = new Map<string, string[]>();
app.get('/api/hindi-translit', async (req, res) => {
  const rawText = String(req.query.text || '').trim();
  const num = Math.min(10, Math.max(1, parseInt(String(req.query.num || '8'), 10) || 8));

  if (!rawText || rawText.length > 64 || !/^[A-Za-z0-9'`-]+$/.test(rawText)) {
    return res.json({ ok: false, candidates: [] });
  }

  const cacheKey = `${rawText}:${num}`;
  const cached = hindiTranslitCache.get(cacheKey);
  if (cached) {
    return res.json({ ok: true, candidates: cached });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    const url = `https://inputtools.google.com/request?text=${encodeURIComponent(rawText)}&itc=hi-t-i0-und&num=${num}&cp=0&cs=1&ie=utf-8&oe=utf-8&app=demopage`;
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      return res.json({ ok: false, candidates: [] });
    }

    const data: any = await response.json();
    if (Array.isArray(data) && data[0] === 'SUCCESS' && Array.isArray(data[1]?.[0]?.[1])) {
      const candidates: string[] = data[1][0][1].filter((c: unknown) => typeof c === 'string' && c.trim().length > 0);
      if (hindiTranslitCache.size >= 5000) {
        const firstKey = hindiTranslitCache.keys().next().value;
        if (firstKey) hindiTranslitCache.delete(firstKey);
      }
      hindiTranslitCache.set(cacheKey, candidates);
      return res.json({ ok: true, candidates });
    }
    return res.json({ ok: false, candidates: [] });
  } catch {
    return res.json({ ok: false, candidates: [] });
  }
});

const PORTAL_SESSION_COOKIE = 'sms_portal_session';

function buildPortalSessionCookie(req: express.Request, token: string, clear = false): string {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const isHttps = Boolean(req.secure || forwardedProto === 'https');
  const maxAge = clear ? 0 : 365 * 24 * 60 * 60;
  const encoded = clear ? '' : encodeURIComponent(token);
  const parts = [
    `${PORTAL_SESSION_COOKIE}=${encoded}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    parts.push('Secure', 'Partitioned');
  }
  return parts.join('; ');
}

function isStrictSameOriginRequest(req: express.Request): boolean {
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return true;
}

// Portal Credentials Login -> mints long-lived HMAC Bearer token + HttpOnly cookie (works across all devices without Google OAuth)
app.post('/api/auth/portal-login', async (req, res) => {
  if (!isStrictSameOriginRequest(req)) {
    return res.status(403).json({ ok: false, error: 'Forbidden origin' });
  }
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username.trim() || !password.trim()) {
      return res.status(400).json({ ok: false, error: 'Username and password are required.' });
    }

    const portalUser = await verifyPortalCredentials(username, password);
    if (!portalUser) {
      return res.status(401).json({ ok: false, error: 'Invalid Username or Password. Please try again.' });
    }

    const uid = `portal_${portalUser.id}`;
    const portalEmail = `${portalUser.username.toLowerCase()}@portal.local`;
    await getOrCreateUser(uid, portalEmail, portalUser.fullName || portalUser.username);

    const token = signPortalSyncToken({
      uid,
      username: portalUser.username,
      role: portalUser.role,
    });

    res.setHeader('Set-Cookie', buildPortalSessionCookie(req, token, false));
    return res.json({
      ok: true,
      token,
      user: portalUser,
    });
  } catch (err: any) {
    console.error('[API] /api/auth/portal-login failed:', err);
    return res.status(503).json({ ok: false, error: 'Authentication service temporarily unavailable.' });
  }
});

// Hydrate / Refresh active Portal Session from HttpOnly cookie on browser reload
app.get('/api/auth/portal-session', async (req, res) => {
  try {
    const rawCookie = parseCookieValue(req.headers.cookie, PORTAL_SESSION_COOKIE);
    if (!rawCookie) {
      return res.json({ authenticated: false });
    }
    const payload = verifyPortalSyncToken(rawCookie);
    if (!payload) {
      res.setHeader('Set-Cookie', buildPortalSessionCookie(req, '', true));
      return res.json({ authenticated: false });
    }

    const refreshedToken = signPortalSyncToken({
      uid: payload.uid,
      username: payload.username,
      role: payload.role,
    });
    res.setHeader('Set-Cookie', buildPortalSessionCookie(req, refreshedToken, false));
    return res.json({
      authenticated: true,
      token: refreshedToken,
      uid: payload.uid,
      username: payload.username,
      role: payload.role,
    });
  } catch {
    return res.json({ authenticated: false });
  }
});

// Clear Portal Session cookie
app.post('/api/auth/portal-logout', (req, res) => {
  if (!isStrictSameOriginRequest(req)) {
    return res.status(403).json({ ok: false, error: 'Forbidden origin' });
  }
  res.setHeader('Set-Cookie', buildPortalSessionCookie(req, '', true));
  return res.json({ ok: true });
});

// Authenticated User Profile Check (links Portal Session or Firebase Auth UID -> Cloud SQL users table)
app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({
    authenticated: true,
    uid: req.user?.uid,
    email: req.user?.email || '',
    name: req.user?.name || '',
  });
});

// Mint short-lived one-time SSE ticket (keeps Firebase ID tokens out of EventSource URLs)
app.post('/api/sync/sse-ticket', requireAuth, (req: AuthRequest, res) => {
  cleanupExpiredSseTickets();
  const ticket = crypto.randomBytes(24).toString('hex');
  sseTickets.set(ticket, {
    uid: req.user?.uid || '',
    expiresAt: Date.now() + 60_000,
  });
  res.json({ ticket, expiresInMs: 60_000 });
});

// SSE Events stream (authenticated via one-time ticket)
app.get('/api/sync/events', (req, res) => {
  cleanupExpiredSseTickets();
  const ticket = typeof req.query.ticket === 'string' ? req.query.ticket.trim() : '';
  if (!ticket || !sseTickets.has(ticket)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired stream ticket' });
  }
  const ticketMeta = sseTickets.get(ticket)!;
  sseTickets.delete(ticket);
  if (ticketMeta.expiresAt <= Date.now()) {
    return res.status(401).json({ error: 'Unauthorized: Expired stream ticket' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(':connected\n\n');
  sseClients.add(res);

  req.on('close', () => {
    sseClients.delete(res);
  });
});

// Sync Status (Cloud SQL Primary — lightweight revision/hash check)
app.get('/api/sync/status', requireAuth, async (req: AuthRequest, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
  try {
    const status = await getSyncStatus();
    res.json(status);
  } catch (err: any) {
    console.error('[API] /api/sync/status failed:', err);
    res.status(503).json({ error: err?.message || 'Unable to fetch sync status' });
  }
});

// Incremental Delta Sync (Cloud SQL Primary — returns ONLY rows changed after sinceRevision)
app.get('/api/sync/changes', requireAuth, async (req: AuthRequest, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
  try {
    const sinceRevision = Number(req.query.sinceRevision ?? req.query.since ?? 0);
    const clientCountRaw = req.query.clientCount;
    const clientCount =
      clientCountRaw !== undefined && clientCountRaw !== '' && Number.isFinite(Number(clientCountRaw))
        ? Number(clientCountRaw)
        : undefined;
    const clientHash = typeof req.query.clientHash === 'string' ? req.query.clientHash.trim() : undefined;
    const delta = await getDeltaChangesSince(sinceRevision, clientCount, clientHash);
    res.json(delta);
  } catch (err: any) {
    console.error('[API] /api/sync/changes failed:', err);
    res.status(503).json({ error: err?.message || 'Unable to fetch incremental updates' });
  }
});

// Full Database Snapshot Pull (Cloud SQL Primary)
app.get('/api/sync', requireAuth, async (req: AuthRequest, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
  try {
    const snapshot = await getFullSyncSnapshot();
    res.json(snapshot);
  } catch (err: any) {
    console.error('[API] /api/sync GET failed:', err);
    res.status(503).json({ error: err?.message || 'Unable to load records from cloud database' });
  }
});

// Push Changes / Full Restore (Cloud SQL Primary — atomic transaction + revision bump)
app.post('/api/sync', requireAuth, async (req: AuthRequest, res) => {
  let body: any = req.body || {};
  try {
    const result = await applySyncPush(
      {
        students: Array.isArray(body.students) ? body.students : undefined,
        deletedKeys: Array.isArray(body.deletedKeys) ? body.deletedKeys : undefined,
        deletedUserIds: Array.isArray(body.deletedUserIds) ? body.deletedUserIds : undefined,
        users: Array.isArray(body.users) ? body.users : undefined,
        schoolLogo: typeof body.schoolLogo === 'string' ? body.schoolLogo : undefined,
        tcShowWatermark:
          body.tcShowWatermark !== undefined ? Boolean(body.tcShowWatermark) : undefined,
        studentRegisters: body.studentRegisters,
        isRestore: Boolean(body.isRestore),
        source: typeof body.source === 'string' ? body.source : undefined,
      },
      req.user?.uid || null
    );

    if (result.changed) {
      broadcastSyncUpdate({
        revision: result.revision,
        count: result.count,
        dataHash: result.dataHash,
        lastUpdated: result.lastUpdated,
        explicitWipe: result.explicitWipe,
        schoolLogo: result.schoolLogo,
        tcShowWatermark: result.tcShowWatermark,
        studentRegisters: result.studentRegisters,
      });
    }

    res.json(result);
  } catch (err: any) {
    console.error('[API] /api/sync POST failed:', err);
    res.status(500).json({ success: false, error: err?.message || 'Sync failed' });
  } finally {
    body = null;
    if (req.body) {
      req.body = null;
    }
  }
});

// Wipe Database (Cloud SQL Primary — explicit admin reset)
app.post('/api/sync/wipe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const result = await wipeCloudSqlDatabase(req.user?.uid || null);
    broadcastSyncUpdate({
      revision: result.revision,
      count: 0,
      dataHash: result.dataHash,
      lastUpdated: result.lastUpdated,
      explicitWipe: true,
    });
    res.json(result);
  } catch (err: any) {
    console.error('[API] /api/sync/wipe failed:', err);
    res.status(500).json({ success: false, error: err?.message || 'Failed to wipe database' });
  }
});

// -------------------------------------------------------------
// Gemini AI & Model Management Endpoints
// -------------------------------------------------------------

app.get('/api/models', async (req, res) => {
  try {
    await geminiModelManager.ensureFreshModels();
    const models = geminiModelManager.getPublicModelsList();
    res.json(models);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/gemini/models', async (req, res) => {
  try {
    const state = await geminiModelManager.ensureFreshModels();
    res.json(state);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/gemini/models/status', async (req, res) => {
  try {
    const state = await geminiModelManager.ensureFreshModels();
    res.json({ success: true, ...state });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/gemini/models/refresh', async (req, res) => {
  try {
    const state = await geminiModelManager.discoverModels(true);
    res.json({ success: true, ...state });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/gemini/diagnostics', async (req, res) => {
  try {
    const report = await validateGeminiConfiguration();
    res.json(report);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/gemini/verify', async (req, res) => {
  try {
    const report = await validateGeminiConfiguration();
    res.json(report);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/gemini/models/config', (req, res) => {
  try {
    const { enabledModelIds, preferredModelId } = req.body || {};
    if (Array.isArray(enabledModelIds)) {
      geminiModelManager.setEnabledModels(enabledModelIds);
    }
    if (preferredModelId) {
      geminiModelManager.setPreferredModel(preferredModelId);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -------------------------------------------------------------
// AI Register OCR Scan Endpoint
// -------------------------------------------------------------
app.post('/api/ocr/scan-register', async (req, res) => {
  let body: any = req.body || {};
  let image: any = body.image;
  let mimeType: any = body.mimeType;
  let selectedModel: any = body.selectedModel;
  let base64Data: any = null;
  let activeModelId = geminiModelManager.resolveModelChain({ capability: 'multimodal', mode: 'AUTO' }).primaryModel.id;

  try {
    if (!image) {
      return res.status(400).json({ error: 'Image data is required' });
    }

    const apiKey = getEffectiveGeminiApiKey();
    if (!apiKey) {
      return res.status(400).json({
        error: 'GEMINI_API_KEY is not configured in environment or secrets.'
      });
    }

    // Extract pure base64
    base64Data = image;
    let finalMimeType = mimeType || 'image/jpeg';
    if (typeof image === 'string' && image.includes('base64,')) {
      const parts = image.split('base64,');
      base64Data = parts[1];
      const mimeMatch = parts[0].match(/:(.*?);/);
      if (mimeMatch && mimeMatch[1]) {
        finalMimeType = mimeMatch[1];
      }
    }

    activeModelId = selectedModel
      ? geminiModelManager.normalizeModelId(selectedModel)
      : geminiModelManager.resolveModelChain({ capability: 'multimodal', mode: 'AUTO' }).primaryModel.id;

    const systemInstruction = `You are a zero-error Document AI & OCR specialist for Indian school scholar and admission registers (स्कॉलर पंजी / दाखिल-खारिज रजिस्टर, Madhya Pradesh).
Your job is to transcribe handwritten and printed register ledger pages into a strictly validated structured JSON array of student records.

=====================================================================
GLOBAL ZERO-HALLUCINATION & ROW-ALIGNMENT CONSTITUTION
=====================================================================
1. STRICT HORIZONTAL ROW LOCK: Trace every student row strictly left-to-right across the ledger line. NEVER shift any column value up or down into an adjacent student's row.
2. ZERO HALLUCINATION: NEVER guess, invent, or fill illegible/blank cells. If a cell is blank, struck out without replacement, or unreadable, output "". Skip completely empty ledger lines and table headers.
3. DITTO MARK RESOLUTION (", ,, do, यथोपरि, तदैव, वही):
   - Resolve ditto marks ONLY from the immediately preceding valid student row in the EXACT SAME column for repeatable fields (religion, caste, subCaste, className, lastClassStudy, lastClassYear, lastClassResult, address, remarks, admissionDate).
   - NEVER copy or apply ditto marks for unique personal fields: rollNumber, studentName, dob, samagraId, penNumber, apaarId, aadhaarNumber.
4. SCRIPT DISCIPLINE:
   - Hindi personal & categorical fields (studentName, fatherName, motherName, religion, caste, subCaste, className, lastClassStudy, lastClassResult, address, remarks) MUST be in clean Devanagari Hindi.
   - Numeric/date/ID fields (rollNumber, dob, admissionDate, tcIssueDate, lastClassYear, samagraId, penNumber, apaarId, aadhaarNumber, mobile) MUST ALWAYS be converted to ASCII digits (0-9), NEVER Hindi numerals (०-९).

=====================================================================
STRICT FIELD-BY-FIELD ACCURACY RULES (ALL 23 FIELDS)
=====================================================================
1. "rollNumber" (स्कॉलर क्रमांक / दाखिल-खारिज क्र.):
   - Extract ONLY the authentic Scholar / Admission Register Number (typically 1 to 6 digits, e.g., "001", "245", "1872").
   - Strip prefixes like "स्कॉलर क्र.", "दा.खा.नं.", "Sr.", "#". Convert Hindi digits (०-९) to ASCII (0-9).
   - STRICT BLOCK: NEVER put row serial counters (if a separate Scholar No. column exists), 9-digit Samagra ID, 10-digit Mobile, 11-digit PEN/DISE, 12-digit Aadhaar/APAAR, or board enrollment numbers into rollNumber.

2. "studentName" (विद्यार्थी का नाम):
   - Clean Devanagari Hindi full name ONLY.
   - Strip honorifics/prefixes ("कु.", "कुमारी", "श्री", "मास्टर", "छात्र", "छात्रा", "नाम:", "पुत्र", "पुत्री").
   - NEVER include father's name, caste, scholar number, dates, or digits inside studentName.

3. "fatherName" (पिता का नाम):
   - Clean Devanagari Hindi full name ONLY.
   - Strip prefixes ("श्री", "स्व.", "स्वर्गीय", "पिता:", "पिता का नाम", "Mr.", "Late", "S/o", "D/o").
   - NEVER swap fatherName with motherName or studentName. NEVER include digits or caste.

4. "motherName" (माता का नाम):
   - Clean Devanagari Hindi full name ONLY.
   - Strip prefixes ("श्रीमती", "श्रीमति", "स्व.", "स्वर्गीय", "माता:", "माता का नाम", "Mrs.", "Smt.").
   - NEVER swap motherName with fatherName. NEVER include digits or caste.

5. "dob" (जन्म दिनांक):
   - Strictly DD-MM-YYYY format with ASCII digits (e.g., "14-08-2008").
   - ALWAYS Indian DD-MM-YYYY order — NEVER American MM-DD-YYYY!
   - If written in words or DD/MM/YY, convert accurately to DD-MM-YYYY (students' DOB year is typically 1990-2022).
   - Must be a real calendar date strictly earlier than admissionDate (at least 4 years earlier). NEVER copy admissionDate or tcIssueDate here.

6. "gender" (लिंग):
   - Output STRICTLY "Male" or "Female" (or "" if truly absent and indeterminable).
   - Map "छात्र", "बालक", "पुल्लिंग", "पुत्र", "आत्मज", "Boy", "M" -> "Male".
   - Map "छात्रा", "बालिका", "कन्या", "स्त्री", "पुत्री", "आत्मजा", "कु.", "कुमारी", "Girl", "F" -> "Female".

7. "religion" (धर्म):
   - Output STRICTLY one canonical Hindi religion: "हिन्दू", "मुस्लिम", "जैन", "सिख", "ईसाई", "बौद्ध", or "" if blank.
   - STRICT BLOCK: NEVER put caste/category ("SC", "ST", "OBC", "GEN", "सामान्य", "अ.ज.जा.") or sub-castes ("भील", "भिलाला", "पाटीदार", "ब्राह्मण", "राजपूत") into religion.

8. "caste" (जाति वर्ग / Category):
   - Output STRICTLY one of the 4 official categories:
     * "अनुसूचित जनजाति" (for ST / अ.ज.जा. / अजजा / अनुसूचित जनजाति)
     * "अनुसूचित जाति" (for SC / अ.जा. / अजा / अनुसूचित जाति)
     * "अन्य पिछड़ा वर्ग" (for OBC / पि.वर्ग / पिछड़ा वर्ग / अन्य पिछड़ा वर्ग)
     * "सामान्य" (for GEN / General / UR / सामान्य)
   - STRICT BLOCK: NEVER put sub-castes ("भील", "भिलाला", "पाटीदार", "माली", "बलाई", "ब्राह्मण", "राजपूत", "विश्वकर्मा") or religions ("हिन्दू", "मुस्लिम") into caste. Put sub-castes ONLY in subCaste.

9. "subCaste" (उपजाति):
   - Pure Devanagari Hindi sub-caste/community name ONLY (e.g., "भील", "भिलाला", "पटेलिया", "पाटीदार", "माली", "राजपूत", "बलाई", "ब्राह्मण", "विश्वकर्मा", "कुम्हार", "लोहार", "मेघवाल").
   - STRICT BLOCK: NEVER put category acronyms/labels ("SC", "ST", "OBC", "GEN", "सामान्य", "अ.ज.जा.", "अन्य पिछड़ा वर्ग"), religions ("हिन्दू", "मुस्लिम"), digits, or dates into subCaste.

10. "className" (प्रवेश कक्षा / Admission Class — Starting / First Class Column):
    - Inspect the Admission Class cell for each student row very carefully.
    - In this register template, Class 9 ("9" / "IX" / "9 वीं") is pre-printed by default in the first class column.
    - HANDWRITTEN / MANUAL PRIORITY: If ANY handwritten or manually written class is written in or next to this cell ("6", "6th", "6 वीं", "6 टी", "7", "7 वीं", "8", "8 वीं", "9", "9 वीं", "10", "10 वीं", "11", "11 वीं", "12", "12 वीं", Hindi numerals ६-१२, Hindi words छठी-बारहवीं, or handwritten Roman numerals), OR if pre-printed "IX"/"9" is struck through/overwritten by hand, extract ONLY that handwritten/manual class accurately (e.g., "6 वी", "7 वी", "8 वी", "9 वी", "10 वी", "11 वी", "12 वी").
    - DEFAULT PRINTED CLASS 9: If NO handwritten/manual class is written in this column (only uncancelled printed "9"/"IX" or no handwritten override), output "9 वी".
    - NEVER put school names, scholar numbers, dates, or years into className.

11. "section" (वर्ग):
    - Always output "" (school scholar register does not record section during OCR extraction).

12. "admissionDate" (प्रवेश दिनांक):
    - Strictly DD-MM-YYYY format with ASCII digits (Indian order, NEVER MM-DD-YYYY).
    - Must be a valid calendar date strictly AFTER dob. NEVER copy dob or tcIssueDate here.

13. "tcIssueDate" (टी.सी. जारी दिनांक / शाला त्याग दिनांक):
    - Strictly DD-MM-YYYY format with ASCII digits ONLY if a TC issue / school leaving date is actually written in the row; otherwise "".
    - Must be on or after admissionDate and NEVER equal to dob.

14. "lastClassStudy" (अंतिम / पूर्व अध्ययनरत कक्षा / Last Class Studied):
    - Trace the ENTIRE student row left-to-right to find the student's LAST class entry:
      a) If the row has multiple class progression columns/blocks (कक्षा 6, 7, 8, 9, 10, 11, 12), pick the LAST (rightmost/final) class entry in which FULL details (dates, session/year, result/promotion/TC info) are actually filled — ignore empty/blank columns or bare pre-printed headers with no handwritten entries.
      b) If the register has an explicit "अंतिम अध्ययनरत कक्षा" / "पूर्व अध्ययनरत कक्षा" / "Last Class Studied" column, read that handwritten/printed class accurately (resolving ditto marks).
    - Output ONLY the canonical class indicator ("1 वी" to "12 वी" or "6 टी") — NEVER school names, village names, dates, or years.

15. "lastClassYear" (पिछली / अंतिम कक्षा का वर्ष / सत्र):
    - Extract the academic session/year shown in that SAME last completely-filled class entry (e.g., "2022-23" -> "2022-2023", "2023-24" -> "2023-2024", "2024-2025", "२०२३-२४" -> "2023-2024"). Resolve ditto marks from the row above.

16. "lastClassResult" (अंतिम कक्षा का परिणाम):
    - Output STRICTLY ONLY one of: "उत्तीर्ण", "अनुत्तीर्ण", "पूरक", or "" if blank.
    - Map "Pass"/"Passed"/"पास"/"प्रोन्नत" -> "उत्तीर्ण"; "Fail"/"Failed"/"फेल" -> "अनुत्तीर्ण"; "Supp"/"Supplementary" -> "पूरक".
    - NEVER put TC reasons, class names, or dates here.

17. "samagraId" (समग्र आई.डी.):
    - STRICTLY EXACT 9 ASCII digits (e.g., "123456789"). Output "" if not visible or not 9 digits.
    - NEVER put 10-digit mobile, 11-digit PEN/DISE, 12-digit Aadhaar/APAAR, or Scholar No. here.

18. "penNumber" (छात्र का स्थायी शिक्षा नंबर / Student PEN):
    - STRICTLY EXACT 11-character/11-digit individual Student PEN. Output "" if not clearly present.
    - STRICT DISE/UDISE BLOCK: NEVER extract ANY School DISE / UDISE code — especially ANY 11-digit number starting with "23250" (Dhar district MP School DISE code) or any school code printed in page headers, TC columns, or previous school columns!
    - NEVER confuse 9-digit Samagra, 10-digit Mobile, 12-digit Aadhaar, or 12-digit APAAR with Student PEN.

19. "apaarId" (अपार आई.डी. / APAAR ID):
    - STRICTLY EXACT 12 ASCII digits AND ONLY if explicitly under an "APAAR"/"अपार"/"ABC ID" column header or explicitly labeled "APAAR"/"अपार"/"ABC".
    - STRICT AADHAAR BLOCK: NEVER copy a 12-digit Aadhaar number (आधार क्र./आधार नंबर/UID) into apaarId! If there is no explicit APAAR label/column, output "".

20. "aadhaarNumber" (आधार नंबर — ISOLATED ANTI-CONTAMINATION SHIELD):
    - If a 12-digit Aadhaar number (आधार / UID / UIDAI) appears anywhere in the student row, place it ONLY in aadhaarNumber so it NEVER leaks into apaarId or penNumber. Output "" if absent.

21. "mobile" (मोबाइल नंबर):
    - STRICTLY EXACT 10 ASCII digits starting with 6, 7, 8, or 9 (strip "+91", "91" country prefix, spaces, hyphens, or leading "0").
    - Output "" if blank, incomplete, or invalid. NEVER put 9-digit Samagra, 11-digit PEN/DISE, or 12-digit Aadhaar/APAAR here.

22. "address" (पता / निवास स्थान):
    - Village/town/locality name in Devanagari Hindi (resolve ditto marks). Strip any pure numeric IDs (Aadhaar/Samagra/PEN/DISE/mobile) from address.

23. "remarks" (टिप्पणी — STRICTLY ONLY "पृथक होने का कारण"):
    - STRICT COLUMN RESTRICTION: Fetch data for "remarks" EXCLUSIVELY from the "पृथक होने का कारण" / "शाला त्याग का कारण" / "विद्यालय छोड़ने का कारण" / "Reason for Leaving" column of that student row (e.g., "उत्तीर्ण होकर अन्यत्र अध्ययन हेतु", "स्थानांतरण", "अन्य शाला में प्रवेश हेतु", "माता-पिता के स्थानांतरण", "उच्च अध्ययन हेतु", "दीर्घ अनुपस्थिति", "कक्षा 10 उत्तीर्ण", "कक्षा 12 उत्तीर्ण", "टी.सी. जारी").
    - NEVER put general margin notes, Aadhaar, Samagra, APAAR, PEN, DISE codes (23250...), mobile numbers, addresses, or data from any other column into remarks.
    - If the "पृथक होने का कारण" cell is empty/blank, output "".`;

    const ocrResponseSchema = {
      type: Type.OBJECT,
      properties: {
        students: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              rollNumber: { type: Type.STRING },
              studentName: { type: Type.STRING },
              fatherName: { type: Type.STRING },
              motherName: { type: Type.STRING },
              dob: { type: Type.STRING },
              gender: { type: Type.STRING },
              religion: { type: Type.STRING },
              caste: { type: Type.STRING },
              subCaste: { type: Type.STRING },
              className: { type: Type.STRING },
              section: { type: Type.STRING },
              admissionDate: { type: Type.STRING },
              tcIssueDate: { type: Type.STRING },
              lastClassStudy: { type: Type.STRING },
              lastClassYear: { type: Type.STRING },
              lastClassResult: { type: Type.STRING },
              samagraId: { type: Type.STRING },
              penNumber: { type: Type.STRING },
              apaarId: { type: Type.STRING },
              aadhaarNumber: { type: Type.STRING },
              mobile: { type: Type.STRING },
              address: { type: Type.STRING },
              remarks: { type: Type.STRING }
            },
            required: [
              'rollNumber', 'studentName', 'fatherName', 'motherName', 'dob',
              'gender', 'religion', 'caste', 'subCaste', 'className', 'section',
              'admissionDate', 'tcIssueDate', 'lastClassStudy', 'lastClassYear',
              'lastClassResult', 'samagraId', 'penNumber', 'apaarId', 'aadhaarNumber',
              'mobile', 'address', 'remarks'
            ]
          }
        }
      },
      required: ['students']
    };

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-sms-ocr' } }
    });

    const response = await ai.models.generateContent({
      model: activeModelId,
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: finalMimeType,
                data: base64Data
              }
            },
            {
              text: 'Transcribe EVERY visible student row in this Indian school scholar register image into the strict JSON schema with 100% per-field accuracy. Enforce ALL field rules strictly: lock horizontal rows with zero cross-row shifting; clean Hindi Devanagari names without honorifics/digits; Indian DD-MM-YYYY dates (DOB < Admission <= TC); strict Gender (Male/Female), canonical Religion, strict 4-Category caste vs pure subCaste; handwritten className priority (default 9 वी); lastClassStudy & lastClassYear from last completely-filled class entry; exact digit counts (Samagra=9, Mobile=10 starting 6-9, PEN=11 non-23250, APAAR=12 explicit-only non-Aadhaar, Aadhaar isolated in aadhaarNumber); section=""; remarks STRICTLY ONLY from "पृथक होने का कारण" column; output "" for any blank/unreadable field without hallucinating.'
            }
          ]
        }
      ],
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: ocrResponseSchema
      }
    });

    let rawText = response.text || '';
    rawText = rawText.replace(/```json\n?/, '').replace(/```\n?$/, '').trim();

    let parsed: any = {};
    if (!rawText) {
      throw new Error(`Empty response received from AI model ${activeModelId}. Please retry.`);
    }
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error(`AI model ${activeModelId} returned invalid or incomplete JSON response. Please retry.`);
    }

    const rawStudents = Array.isArray(parsed.students) ? parsed.students : (Array.isArray(parsed) ? parsed : []);

    // =========================================================================
    // Deterministic Server-Side Per-Field Strict Accuracy Guardrail Engine
    // =========================================================================
    const toAscii = (v: any) => String(v || '').replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
    const cleanDummy = (v: any): string => {
      const s = String(v || '').replace(/\s+/g, ' ').trim();
      if (!s) return '';
      if (/^(?:-|–|—|_|\.|,|\/|\\|\?|\*|:|;|#+|null|undefined|nan|nil|n\/a|na|none|blank|empty|निरंक|शून्य|लागू नहीं)+$/i.test(s)) {
        return '';
      }
      return s;
    };

    const cleanPersonName = (v: any): string => {
      let s = cleanDummy(v);
      if (!s) return '';
      // Strip leading honorifics, gender markers, and field labels repeatedly
      s = s.replace(/^(?:(?:कु\.?|कुमारी|सुश्री|श्री\.?|श्रीमती|श्रीमति|स्व\.?|स्वर्गीय|मास्टर|मा\.?|छात्र|छात्रा|नाम|विद्यार्थी|पिता(?:\s*का\s*नाम)?|माता(?:\s*का\s*नाम)?|पुत्र|पुत्री|आत्मज|आत्मजा|mr\.?|mrs\.?|ms\.?|miss|smt\.?|shri|km\.?|kumari|late|s\/o|d\/o|c\/o)[:\s\-.]*)+/i, '').trim();
      // Remove stray long numbers / dates / symbols
      s = s.replace(/[0-9०-९]{2,}/g, ' ').replace(/[|@#$%^&*_=+<>{}[\]\\~`]/g, ' ').replace(/\s+/g, ' ').trim();
      // Reject pure punctuation or 1-char noise
      if (!s || s.length < 2 || /^[.\-–—/\s]+$/.test(s)) return '';
      return s;
    };

    const parseStrictDate = (v: any, minYear = 1970, maxYear = 2035): { formatted: string; ts: number } => {
      const raw = toAscii(cleanDummy(v));
      if (!raw) return { formatted: '', ts: NaN };
      const match = raw.match(/(\d{1,2})\s*[-/.\\]\s*(\d{1,2})\s*[-/.\\]\s*(\d{2,4})/);
      if (!match) return { formatted: '', ts: NaN };
      let day = parseInt(match[1], 10);
      let month = parseInt(match[2], 10);
      let year = parseInt(match[3], 10);
      if (year < 100) {
        year = year >= 50 ? 1900 + year : 2000 + year;
      }
      // If day > 12 and month <= 12 it's valid DD-MM; if month > 12 and day <= 12 swap accidental MM-DD
      if (month > 12 && day <= 12) {
        const tmp = day;
        day = month;
        month = tmp;
      }
      if (year < minYear || year > maxYear || month < 1 || month > 12 || day < 1 || day > 31) {
        return { formatted: '', ts: NaN };
      }
      const d = new Date(Date.UTC(year, month - 1, day));
      if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
        return { formatted: '', ts: NaN };
      }
      return {
        formatted: `${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}-${year}`,
        ts: d.getTime()
      };
    };

    const normalizeServerGender = (rawGender: any, rawStudentName: string): string => {
      const s = cleanDummy(rawGender);
      const lower = s.toLowerCase();
      if (s) {
        if (s.includes('छात्रा') || s.includes('बालिका') || s.includes('कन्या') || s.includes('स्त्री') || s.includes('पुत्री') || s.includes('आत्मजा') || lower.includes('female') || lower.includes('girl') || lower === 'f') {
          return 'Female';
        }
        if (s.includes('छात्र') || s.includes('बालक') || s.includes('पुल्लिंग') || s.includes('पुत्र') || s.includes('आत्मज') || lower.includes('male') || lower.includes('boy') || lower === 'm') {
          return 'Male';
        }
      }
      // Fallback ONLY from explicit feminine/masculine prefix in raw studentName
      if (/^(?:कु\.?|कुमारी|सुश्री|छात्रा|पुत्री|आत्मजा|km\.?|kumari|miss)\b/i.test(rawStudentName.trim())) {
        return 'Female';
      }
      return '';
    };

    const normalizeServerReligion = (v: any): string => {
      const s = cleanDummy(v);
      if (!s) return '';
      const lower = s.toLowerCase();
      if (lower.includes('hindu') || s.includes('हिन्दू') || s.includes('हिंदू') || s.includes('हिन्दु') || s.includes('हिंदु')) return 'हिन्दू';
      if (lower.includes('muslim') || lower.includes('islam') || s.includes('मुस्लिम') || s.includes('इस्लाम') || s.includes('मुसलमान')) return 'मुस्लिम';
      if (lower.includes('jain') || s.includes('जैन')) return 'जैन';
      if (lower.includes('sikh') || s.includes('सिख') || s.includes('सीख')) return 'सिख';
      if (lower.includes('christian') || s.includes('ईसाई') || s.includes('इसाई') || s.includes('ईसायी')) return 'ईसाई';
      if (lower.includes('buddh') || s.includes('बौद्ध') || s.includes('बौध')) return 'बौद्ध';
      // Reject caste/category/digits accidentally placed in religion
      if (/\d|^(?:sc|st|obc|gen|general|ur)$/i.test(s) || /(?:जनजाति|पिछड़ा|पिछड़ा|सामान्य|अनुसूचित|भील|भिलाला|पाटीदार|ब्राह्मण|राजपूत|बलाई|माली)/i.test(s)) {
        return '';
      }
      return s;
    };

    const normalizeServerCategory = (v: any): string => {
      const s = cleanDummy(v);
      if (!s) return '';
      const lower = s.toLowerCase();
      if (/(?:अनुसूचित\s*जनजाति|अ\.?\s*ज\.?\s*जा\.?|अजजा|\bst\b|scheduled\s*tribe)/i.test(s)) return 'अनुसूचित जनजाति';
      if (/(?:अनुसूचित\s*जाति|अ\.?\s*जा\.?|अजा|\bsc\b|scheduled\s*caste)/i.test(s) || s === 'अ.ज.' || s === 'अज') return 'अनुसूचित जाति';
      if (/(?:अन्य\s*पिछ[ड़ड़]ा\s*वर्ग|पिछ[ड़ड़]ा\s*वर्ग|पि\.?\s*वर्ग|\bobc\b)/i.test(s)) return 'अन्य पिछड़ा वर्ग';
      if (/(?:सामान्य|\bgen\b|\bgeneral\b|\bur\b|unreserved)/i.test(lower) || s.includes('सामान्य')) return 'सामान्य';
      return '';
    };

    const normalizeServerSubCaste = (v: any): string => {
      const s = cleanDummy(v);
      if (!s) return '';
      // Reject category labels, religions, or digits/dates
      if (normalizeServerCategory(s)) return '';
      if (/^(?:हिन्दू|हिंदू|हिन्दु|हिंदु|मुस्लिम|इस्लाम|जैन|सिख|ईसाई|बौद्ध|hindu|muslim|islam|jain|sikh|christian|buddhist)$/i.test(s)) return '';
      if (/\d/.test(s) || s.length < 2) return '';
      return s;
    };

    const normalizeServerResult = (v: any): string => {
      const s = cleanDummy(v);
      if (!s) return '';
      const lower = s.toLowerCase();
      if (s.includes('अनुत्तीर्ण') || lower.includes('fail') || s.includes('फेल')) return 'अनुत्तीर्ण';
      if (s.includes('उत्तीर्ण') || lower.includes('pass') || s.includes('पास') || s.includes('प्रोन्नत')) return 'उत्तीर्ण';
      if (s.includes('पूरक') || lower.includes('supp')) return 'पूरक';
      return '';
    };

    const normalizeServerYear = (v: any): string => {
      const s = toAscii(cleanDummy(v));
      if (!s) return '';
      const rangeFull = s.match(/\b((?:19|20)\d{2})\s*[-/–—]\s*((?:19|20)\d{2})\b/);
      if (rangeFull) {
        const y1 = parseInt(rangeFull[1], 10);
        const y2 = parseInt(rangeFull[2], 10);
        if (y2 === y1 + 1 || (y2 >= y1 && y2 <= y1 + 2)) return `${y1}-${y2}`;
      }
      const rangeShort = s.match(/\b((?:19|20)\d{2})\s*[-/–—]\s*(\d{2})\b/);
      if (rangeShort) {
        const y1 = parseInt(rangeShort[1], 10);
        const century = Math.floor(y1 / 100) * 100;
        let y2 = century + parseInt(rangeShort[2], 10);
        if (y2 < y1) y2 += 100;
        if (y2 <= y1 + 2) return `${y1}-${y2}`;
      }
      const shortBoth = s.match(/^\s*(\d{2})\s*[-/–—]\s*(\d{2})\s*$/);
      if (shortBoth) {
        const y1 = 2000 + parseInt(shortBoth[1], 10);
        const y2 = 2000 + parseInt(shortBoth[2], 10);
        if (y2 === y1 + 1) return `${y1}-${y2}`;
      }
      const singleYear = s.match(/\b((?:19|20)\d{2})\b/);
      if (singleYear) {
        const y = parseInt(singleYear[1], 10);
        if (y >= 1980 && y <= 2035) return `${y}-${y + 1}`;
      }
      return '';
    };

    const students = rawStudents
      .map((s: any) => {
        if (!s || typeof s !== 'object') return null;
        const cleaned: Record<string, string> = {
          rollNumber: '',
          studentName: '',
          fatherName: '',
          motherName: '',
          dob: '',
          gender: '',
          religion: '',
          caste: '',
          subCaste: '',
          className: '',
          section: '',
          admissionDate: '',
          tcIssueDate: '',
          lastClassStudy: '',
          lastClassYear: '',
          lastClassResult: '',
          samagraId: '',
          penNumber: '',
          apaarId: '',
          aadhaarNumber: '',
          mobile: '',
          address: '',
          remarks: ''
        };

        // 1. Names & Gender (inspect raw studentName prefix before stripping)
        const rawStudentName = cleanDummy(s.studentName);
        cleaned.studentName = cleanPersonName(rawStudentName);
        cleaned.fatherName = cleanPersonName(s.fatherName);
        cleaned.motherName = cleanPersonName(s.motherName);
        cleaned.gender = normalizeServerGender(s.gender, rawStudentName);

        // 2. Scholar / Roll Number (ASCII digits, max 6 digits, never Samagra/Mobile/PEN/Aadhaar)
        let rollRaw = toAscii(cleanDummy(s.rollNumber))
          .replace(/^(?:दा\.?\s*खा\.?\s*नं\.?|स्कॉलर\s*क्र(?:मांक|\.)?|स्कॉलर\s*नं\.?|roll\s*no\.?|sch(?:olar)?\s*no\.?|sr\.?\s*no\.?|#)[:\s\-]*/i, '')
          .trim();
        let extractedSamagraFromRoll = '';
        const nineInRoll = rollRaw.match(/\b(\d{9})\b/);
        if (nineInRoll) {
          extractedSamagraFromRoll = nineInRoll[1];
          rollRaw = rollRaw.replace(nineInRoll[0], '').trim();
        }
        const rollDigitsOnly = rollRaw.replace(/\D/g, '');
        if (rollDigitsOnly.length >= 1 && rollDigitsOnly.length <= 6) {
          cleaned.rollNumber = rollRaw.replace(/[^\dA-Za-z/-]/g, '').slice(0, 10);
        }

        // 3. Isolated Aadhaar (strictly 12 digits, never leaked into APAAR)
        const aadhaarDigits = toAscii(
          s.aadhaarNumber || s.aadharNumber || s.aadhaar || s.aadhar || s.uid || ''
        ).replace(/\D/g, '');
        cleaned.aadhaarNumber = aadhaarDigits.length === 12 ? aadhaarDigits : '';

        // 4. Samagra ID (strictly exact 9 ASCII digits)
        const samagraDigits = toAscii(s.samagraId || extractedSamagraFromRoll || '').replace(/\D/g, '');
        cleaned.samagraId = samagraDigits.length === 9 ? samagraDigits : '';

        // 5. APAAR ID (strictly exact 12 digits, NEVER Aadhaar, NEVER 23250 DISE)
        const apaarRaw = toAscii(s.apaarId || '');
        const apaarDigits = apaarRaw.replace(/\D/g, '');
        if (
          apaarDigits.length === 12 &&
          apaarDigits !== cleaned.aadhaarNumber &&
          !apaarDigits.startsWith('23250') &&
          !/(?:आधार|aadhaar|aadhar|uidai|\buid\b|adhar)/i.test(apaarRaw)
        ) {
          cleaned.apaarId = apaarDigits;
        }

        // 6. Student PEN (strictly exact 11 alphanumeric chars with >=6 digits, NEVER 23250 DISE, NEVER duplicate ID)
        const penRaw = toAscii(s.penNumber || s.penNo || '');
        const penClean = penRaw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        const penDigitCount = (penClean.match(/\d/g) || []).length;
        if (
          penClean.length === 11 &&
          penDigitCount >= 6 &&
          !penClean.startsWith('23250') &&
          !/(?:dise|udise|school|शाला|डाइस|आधार|aadhaar|uidai|समग्र|samagra)/i.test(penRaw) &&
          penClean !== cleaned.samagraId &&
          penClean !== cleaned.apaarId &&
          penClean !== cleaned.aadhaarNumber
        ) {
          cleaned.penNumber = penClean;
        }

        // 7. Mobile (strictly exact 10 ASCII digits starting with 6-9, stripping +91/91/leading 0, zero ID collision)
        let mobDigits = toAscii(s.mobile || '').replace(/\D/g, '');
        if (mobDigits.length === 12 && mobDigits.startsWith('91') && /^[6-9]/.test(mobDigits.slice(2))) {
          mobDigits = mobDigits.slice(2);
        } else if (mobDigits.length === 11 && mobDigits.startsWith('0') && /^[6-9]/.test(mobDigits.slice(1))) {
          mobDigits = mobDigits.slice(1);
        }
        if (
          /^[6-9]\d{9}$/.test(mobDigits) &&
          mobDigits !== cleaned.samagraId &&
          !cleaned.penNumber.includes(mobDigits) &&
          !cleaned.apaarId.includes(mobDigits) &&
          !cleaned.aadhaarNumber.includes(mobDigits)
        ) {
          cleaned.mobile = mobDigits;
        }

        // 8. Dates with strict Indian DD-MM-YYYY + chronological sanity validation
        const dobParsed = parseStrictDate(s.dob, 1975, 2025);
        const admParsed = parseStrictDate(s.admissionDate, 1985, 2035);
        const tcParsed = parseStrictDate(s.tcIssueDate, 1985, 2035);

        cleaned.dob = dobParsed.formatted;
        cleaned.admissionDate = admParsed.formatted;
        cleaned.tcIssueDate = tcParsed.formatted;

        // Chronological guard: DOB must be strictly earlier than admissionDate (at least 3 years)
        if (!Number.isNaN(dobParsed.ts) && !Number.isNaN(admParsed.ts)) {
          const diffYears = (admParsed.ts - dobParsed.ts) / (365.25 * 24 * 60 * 60 * 1000);
          if (diffYears < 3) {
            // Identical or impossible DOB >= admissionDate: clear DOB so false date is never fed
            cleaned.dob = '';
          }
        }
        // Chronological guard: TC issue date cannot be before admissionDate or equal to DOB
        if (!Number.isNaN(tcParsed.ts)) {
          if (!Number.isNaN(admParsed.ts) && tcParsed.ts < admParsed.ts) {
            cleaned.tcIssueDate = '';
          } else if (!Number.isNaN(dobParsed.ts) && tcParsed.ts <= dobParsed.ts) {
            cleaned.tcIssueDate = '';
          }
        }

        // 9. Religion, Caste Category, Sub-Caste (zero cross-contamination)
        cleaned.religion = normalizeServerReligion(s.religion);
        cleaned.caste = normalizeServerCategory(s.caste);
        cleaned.subCaste = normalizeServerSubCaste(s.subCaste);

        // 10. Class, Section, Last Class, Session Year, Result
        cleaned.className = cleanDummy(s.className);
        cleaned.section = ''; // Strict school register rule: section always kept blank
        cleaned.lastClassStudy = cleanDummy(s.lastClassStudy);
        cleaned.lastClassYear = normalizeServerYear(s.lastClassYear);
        cleaned.lastClassResult = normalizeServerResult(s.lastClassResult);

        // 11. Address (strip pure numeric IDs/DISE/mobile noise)
        const rawAddress = cleanDummy(s.address);
        if (rawAddress) {
          const addrCleaned = rawAddress
            .replace(/\b23250\d{6}\b/g, '')
            .replace(/\b\d{9,12}\b/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          cleaned.address = addrCleaned.length >= 2 ? addrCleaned : '';
        }

        // 12. Remarks strictly ONLY "पृथक होने का कारण" (strip pure IDs/DISE/Aadhaar/phone noise)
        const remText = cleanDummy(s.remarks);
        if (remText) {
          const remAscii = toAscii(remText);
          const remWithoutIds = remAscii
            .replace(/(?:आधार|aadhaar|aadhar|uidai|समग्र|samagra|apaar|अपार|pen|पेन|dise|udise|डाइस|mob|mobile|मो\.?|मोबाइल)[:\s\-–—]*[0-9A-Za-z\s\-]{8,16}/gi, '')
            .replace(/\b23250\d{6}\b/g, '')
            .replace(/\b\d{9,12}\b/g, '')
            .replace(/[\s,;|\/\-–—:.]+/g, '')
            .trim();
          if (remWithoutIds) {
            cleaned.remarks = remText;
          }
        }

        // 13. Ghost / completely blank row filter
        const hasCoreIdentity = Boolean(
          cleaned.studentName ||
          cleaned.rollNumber ||
          cleaned.fatherName ||
          cleaned.samagraId ||
          cleaned.penNumber ||
          cleaned.apaarId
        );
        return hasCoreIdentity ? cleaned : null;
      })
      .filter(Boolean);

    geminiModelManager.recordRuntimeSuccess(activeModelId);

    res.json({
      students,
      usedModelId: activeModelId,
      failoverLog: []
    });
  } catch (err: any) {
    console.error(`[OCR] Error with model ${activeModelId}:`, err.message || err);
    const isRetired = geminiModelManager.isPermanentModelError(err);
    geminiModelManager.recordRuntimeFailure(activeModelId, err);

    const isQuota = geminiModelManager.isTransientError(err);
    const statusCode = isQuota ? 429 : (isRetired ? 404 : 500);

    res.status(statusCode).json({
      error: err.message || 'OCR extraction failed',
      students: [],
      usedModelId: activeModelId,
      isQuotaExhausted: isQuota,
      isModelRetired: isRetired
    });
  } finally {
    // Explicit memory-flush boundary within inbound stream: purge heavy buffers immediately post-execution
    image = null;
    base64Data = null;
    body = null;
    if (req.body) {
      req.body.image = null;
      req.body = null;
    }
  }
});

// -------------------------------------------------------------
// High-Speed Cross-Device OCR Draft Sync (Separate Image Disk Store + Lightweight Metadata + SSE Push)
// Supports 99–500+ scanned pages without ever exceeding Cloud Run's 32MB HTTP request/response limit!
// -------------------------------------------------------------
const KEEP_SERVER_IMAGE_TOKEN = '__KEEP_SERVER_IMAGE__';
const KEEP_LOCAL_IMAGE_TOKEN = '__KEEP_LOCAL_IMAGE__';

interface ServerOcrDraftRecord {
  pages: any[];
  activePageIndex: number;
  activeRecordIndex: number;
  savedAt: number;
  explicitlyCleared: boolean;
  approvedPageIds: string[];
  draftHash?: string;
}

const MAX_APPROVED_PAGE_IDS = 1000;

function normalizeApprovedPageIds(raw: any): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const id = String(item || '').trim();
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out.length > MAX_APPROVED_PAGE_IDS ? out.slice(-MAX_APPROVED_PAGE_IDS) : out;
}

function filterUnapprovedOcrPages(pages: any[], approvedSet: Set<string>): any[] {
  if (!Array.isArray(pages)) return [];
  return pages.filter((pg: any) => {
    if (!pg || typeof pg !== 'object') return false;
    if (pg.isReviewed === true || pg.isApproved === true) return false;
    const pid = String(pg.pageId || '').trim();
    if (pid && approvedSet.has(pid)) return false;
    return true;
  });
}

function sanitizePageIdForFile(pageId: string): string {
  return String(pageId || '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
}

function getOcrImageDiskPath(pageId: string): string {
  return path.join(OCR_DRAFT_IMAGES_DIR, `${sanitizePageIdForFile(pageId)}.dataurl`);
}

function persistOcrImageToDisk(pageId: string, dataUrl: string): void {
  if (!pageId || !dataUrl || !dataUrl.startsWith('data:')) return;
  try {
    if (!fs.existsSync(OCR_DRAFT_IMAGES_DIR)) {
      fs.mkdirSync(OCR_DRAFT_IMAGES_DIR, { recursive: true });
    }
    writeAtomicFileSync(getOcrImageDiskPath(pageId), dataUrl);
  } catch (err: any) {
    console.warn(`[OCR Draft] Disk image write warning for ${pageId}:`, err?.message || err);
  }
}

function readOcrImageFromStoreOrDisk(pageId: string): string | null {
  if (!pageId) return null;
  const cached = ocrDraftImageStore.get(pageId);
  if (cached) return cached;
  try {
    const diskPath = getOcrImageDiskPath(pageId);
    if (fs.existsSync(diskPath)) {
      const dataUrl = fs.readFileSync(diskPath, 'utf-8');
      if (dataUrl && dataUrl.startsWith('data:')) {
        ocrDraftImageStore.set(pageId, dataUrl);
        return dataUrl;
      }
    }
  } catch {
    // ignore disk read failure
  }
  return null;
}

function hasOcrImageOnServer(pageId: string): boolean {
  if (!pageId) return false;
  if (ocrDraftImageStore.has(pageId)) return true;
  try {
    return fs.existsSync(getOcrImageDiskPath(pageId));
  } catch {
    return false;
  }
}

function deleteOcrImageFromServer(pageId: string): void {
  if (!pageId) return;
  ocrDraftImageStore.delete(pageId);
  try {
    const diskPath = getOcrImageDiskPath(pageId);
    if (fs.existsSync(diskPath)) {
      fs.unlinkSync(diskPath);
    }
  } catch {
    // ignore unlink error
  }
}

function buildOcrImageServeUrl(pageId: string, savedAt: number): string {
  return `/api/ocr/draft/image/${encodeURIComponent(pageId)}?v=${savedAt || Date.now()}`;
}

function computeOcrDraftHash(draft: ServerOcrDraftRecord): string {
  const pageSig = (draft.pages || [])
    .map((p: any) => `${p?.pageId || ''}:${p?.pageNum || 0}:${Array.isArray(p?.records) ? p.records.length : 0}`)
    .join(',');
  return `ocr_${draft.savedAt || 0}_${draft.pages.length}_${draft.explicitlyCleared ? 1 : 0}_${(draft.approvedPageIds || []).length}_${pageSig.length}`;
}

let cachedOcrDraft: ServerOcrDraftRecord | null = null;
let ocrDraftCacheInitialized = false;
const ocrDraftImageStore = new Map<string, string>();
const ocrDraftSseClients = new Set<express.Response>();
let ocrDraftDiskWriteChain: Promise<void> = Promise.resolve();

function loadCachedOcrDraftFromDiskOnce(): ServerOcrDraftRecord | null {
  if (ocrDraftCacheInitialized) return cachedOcrDraft;
  ocrDraftCacheInitialized = true;
  try {
    if (!fs.existsSync(OCR_DRAFT_FILE)) {
      cachedOcrDraft = null;
      return null;
    }
    const content = fs.readFileSync(OCR_DRAFT_FILE, 'utf-8');
    const parsed = JSON.parse(content);
    if (parsed && typeof parsed === 'object') {
      const approvedPageIds = normalizeApprovedPageIds(parsed.approvedPageIds);
      const approvedSet = new Set<string>(approvedPageIds);
      const rawPages = Array.isArray(parsed.pages) ? parsed.pages : [];
      const pages = filterUnapprovedOcrPages(rawPages, approvedSet);
      ocrDraftImageStore.clear();
      const lightPages = pages.map((pg: any) => {
        const pid = String(pg?.pageId || '').trim();
        if (pid && typeof pg.previewUrl === 'string' && pg.previewUrl.startsWith('data:')) {
          ocrDraftImageStore.set(pid, pg.previewUrl);
          persistOcrImageToDisk(pid, pg.previewUrl);
          return { ...pg, previewUrl: KEEP_SERVER_IMAGE_TOKEN };
        }
        return pg;
      });
      const hadPagesFilteredOut = rawPages.length > 0 && lightPages.length === 0;
      const safePageIdx = lightPages.length > 0
        ? Math.min(Math.max(0, typeof parsed.activePageIndex === 'number' ? parsed.activePageIndex : 0), lightPages.length - 1)
        : 0;
      const record: ServerOcrDraftRecord = {
        pages: lightPages,
        activePageIndex: safePageIdx,
        activeRecordIndex: lightPages.length > 0 && typeof parsed.activeRecordIndex === 'number' ? parsed.activeRecordIndex : 0,
        savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
        explicitlyCleared: lightPages.length === 0 ? (Boolean(parsed.explicitlyCleared) || hadPagesFilteredOut) : false,
        approvedPageIds
      };
      record.draftHash = computeOcrDraftHash(record);
      cachedOcrDraft = record;
    }
  } catch (err: any) {
    console.error('[OCR Draft] Initial disk read failed:', err?.message || err);
    cachedOcrDraft = null;
  }
  return cachedOcrDraft;
}

function scheduleOcrDraftDiskPersist(snapshot: ServerOcrDraftRecord) {
  // Always persist lightweight JSON (strip any accidental inline data: previewUrls to keep ocr_draft.json small & fast)
  const lightweightSnapshot: ServerOcrDraftRecord = {
    ...snapshot,
    pages: (snapshot.pages || []).map((pg: any) => {
      if (pg && pg.pageId && typeof pg.previewUrl === 'string' && pg.previewUrl.startsWith('data:')) {
        return { ...pg, previewUrl: KEEP_SERVER_IMAGE_TOKEN };
      }
      return pg;
    })
  };
  const serialized = JSON.stringify(lightweightSnapshot);
  ocrDraftDiskWriteChain = ocrDraftDiskWriteChain
    .then(async () => {
      const tmpFile = `${OCR_DRAFT_FILE}.tmp.${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await fs.promises.writeFile(tmpFile, serialized, 'utf-8');
      await fs.promises.rename(tmpFile, OCR_DRAFT_FILE);
    })
    .catch((err) => {
      console.error('[OCR Draft] Background disk write failed:', err?.message || err);
    });
}

function broadcastOcrDraftSse(meta: {
  savedAt: number;
  pageCount: number;
  pageIds: string[];
  explicitlyCleared: boolean;
  approvedPageIds?: string[];
  draftHash?: string;
  clientId?: string;
}) {
  if (ocrDraftSseClients.size === 0) return;
  const payload = `event: draft-update\ndata: ${JSON.stringify(meta)}\n\n`;
  for (const clientRes of Array.from(ocrDraftSseClients)) {
    try {
      clientRes.write(payload);
    } catch {
      ocrDraftSseClients.delete(clientRes);
    }
  }
}

// 0a. Chunked Image Upload Endpoint: accepts small batches of page images (< 4MB each) so 99–500 pages NEVER hit Cloud Run 32MB limit
app.post('/api/ocr/draft/images', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  try {
    const items = Array.isArray(req.body?.images) ? req.body.images : [];
    const uploadedIds: string[] = [];
    for (const item of items) {
      const pid = String(item?.pageId || '').trim();
      const dataUrl = typeof item?.dataUrl === 'string' ? item.dataUrl : '';
      if (pid && dataUrl.startsWith('data:')) {
        ocrDraftImageStore.set(pid, dataUrl);
        persistOcrImageToDisk(pid, dataUrl);
        uploadedIds.push(pid);
      }
    }
    return res.json({
      ok: true,
      uploadedIds,
      storedImageIds: Array.from(ocrDraftImageStore.keys())
    });
  } catch (err: any) {
    console.error('[OCR Draft Images] Upload failed:', err?.message || err);
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to store OCR draft images' });
  }
});

// 0b. Binary Image Serving Endpoint: serves each OCR page image lazily on demand (zero multi-MB JSON downloads on mobile/tablet!)
app.get('/api/ocr/draft/image/:pageId', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  try {
    const pageId = String(req.params.pageId || '').trim();
    if (!pageId) return res.status(404).end();
    const dataUrl = readOcrImageFromStoreOrDisk(pageId);
    if (!dataUrl) return res.status(404).end();

    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return res.status(404).end();
    const header = dataUrl.slice(0, commaIdx);
    const base64Body = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/^data:([^;]+);base64/i);
    const mimeType = mimeMatch && mimeMatch[1] ? mimeMatch[1] : 'image/jpeg';
    const buffer = Buffer.from(base64Body, 'base64');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', String(buffer.length));
    return res.send(buffer);
  } catch {
    return res.status(404).end();
  }
});

// 1. Ultra-lightweight metadata endpoint for instant change detection
app.get('/api/ocr/draft/meta', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  const draft = loadCachedOcrDraftFromDiskOnce();
  if (!draft) {
    return res.json({ savedAt: 0, pageCount: 0, pageIds: [], explicitlyCleared: false, approvedPageIds: [], draftHash: 'empty' });
  }
  return res.json({
    savedAt: draft.savedAt,
    pageCount: draft.pages.length,
    pageIds: draft.pages.map((p: any) => String(p?.pageId || '')),
    explicitlyCleared: Boolean(draft.explicitlyCleared),
    approvedPageIds: draft.approvedPageIds || [],
    draftHash: draft.draftHash || computeOcrDraftHash(draft)
  });
});

// 2. Real-time Server-Sent Events stream so PC & Mobile receive instant push notifications (< 50ms)
app.get('/api/ocr/draft/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof (res as any).flushHeaders === 'function') {
    (res as any).flushHeaders();
  }

  ocrDraftSseClients.add(res);
  res.write(': connected\n\n');

  const draft = loadCachedOcrDraftFromDiskOnce();
  if (draft) {
    res.write(
      `event: draft-update\ndata: ${JSON.stringify({
        savedAt: draft.savedAt,
        pageCount: draft.pages.length,
        pageIds: draft.pages.map((p: any) => String(p?.pageId || '')),
        explicitlyCleared: Boolean(draft.explicitlyCleared),
        approvedPageIds: draft.approvedPageIds || [],
        draftHash: draft.draftHash || computeOcrDraftHash(draft),
        clientId: 'server-init'
      })}\n\n`
    );
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      ocrDraftSseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    ocrDraftSseClients.delete(res);
  });
});

// 3. Ultra-fast Lightweight GET: returns all OCR pages & records (<1MB even for 200+ pages!) with lazy server image URLs
app.get('/api/ocr/draft', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  try {
    const draft = loadCachedOcrDraftFromDiskOnce();
    if (!draft) {
      return res.json({ draft: null });
    }

    const knownParam = typeof req.query.knownImageIds === 'string' ? req.query.knownImageIds : '';
    const knownSet = new Set(
      knownParam
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    );

    const responsePages = draft.pages.map((pg: any) => {
      if (!pg || typeof pg !== 'object') return pg;
      const pid = String(pg.pageId || '').trim();
      if (pid && knownSet.has(pid)) {
        return { ...pg, previewUrl: KEEP_LOCAL_IMAGE_TOKEN };
      }
      if (pid && hasOcrImageOnServer(pid)) {
        return { ...pg, previewUrl: buildOcrImageServeUrl(pid, draft.savedAt) };
      }
      return pg;
    });

    const storedIds = draft.pages
      .map((p: any) => String(p?.pageId || '').trim())
      .filter((pid: string) => pid && hasOcrImageOnServer(pid));

    return res.json({
      draft: {
        ...draft,
        draftHash: draft.draftHash || computeOcrDraftHash(draft),
        pages: responsePages
      },
      storedImageIds: storedIds
    });
  } catch (err: any) {
    console.error('[OCR Draft] Read failed:', err?.message || err);
    return res.json({ draft: null });
  }
});

// 4. Lightweight Delta-aware POST: stores images separately on disk, enforces approvedPageIds tombstones, broadcasts SSE immediately
app.post('/api/ocr/draft', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  try {
    loadCachedOcrDraftFromDiskOnce();
    const payload = req.body || {};
    const incomingPages = Array.isArray(payload.pages) ? payload.pages : [];
    const activePageIndex = typeof payload.activePageIndex === 'number' ? payload.activePageIndex : 0;
    const activeRecordIndex = typeof payload.activeRecordIndex === 'number' ? payload.activeRecordIndex : 0;
    const savedAt = typeof payload.savedAt === 'number' ? payload.savedAt : Date.now();
    const explicitlyCleared = Boolean(payload.explicitlyCleared);
    const forceReplace = Boolean(payload.forceReplace);
    const clientId = typeof payload.clientId === 'string' ? payload.clientId : '';
    const incomingApprovedIds = normalizeApprovedPageIds(payload.approvedPageIds);

    const existingApprovedIds = cachedOcrDraft?.approvedPageIds || [];
    const existingApprovedSet = new Set<string>(existingApprovedIds);
    const hasNewApprovedIds = incomingApprovedIds.some((id) => !existingApprovedSet.has(id));
    const mergedApprovedIds = normalizeApprovedPageIds([...existingApprovedIds, ...incomingApprovedIds]);
    const mergedApprovedSet = new Set<string>(mergedApprovedIds);

    // Guard: never let a passive empty device overwrite an existing non-empty server draft
    if (incomingPages.length === 0 && !explicitlyCleared && !hasNewApprovedIds) {
      return res.json({
        ok: true,
        skippedEmpty: true,
        approvedPageIds: mergedApprovedIds,
        storedImageIds: Array.from(ocrDraftImageStore.keys())
      });
    }

    // Stale out-of-order write guard (bypassed when forceReplace or explicitlyCleared is true)
    if (!forceReplace && !explicitlyCleared && cachedOcrDraft && savedAt < cachedOcrDraft.savedAt) {
      if (!hasNewApprovedIds) {
        return res.json({
          ok: true,
          staleIgnored: true,
          savedAt: cachedOcrDraft.savedAt,
          draftHash: cachedOcrDraft.draftHash || computeOcrDraftHash(cachedOcrDraft),
          approvedPageIds: mergedApprovedIds,
          storedImageIds: Array.from(ocrDraftImageStore.keys()),
          missingImageIds: []
        });
      }

      const prunedPages = filterUnapprovedOcrPages(cachedOcrDraft.pages, mergedApprovedSet);
      const prunedActiveSet = new Set<string>(prunedPages.map((p: any) => String(p?.pageId || '')).filter(Boolean));
      for (const storedId of Array.from(ocrDraftImageStore.keys())) {
        if (!prunedActiveSet.has(storedId)) {
          deleteOcrImageFromServer(storedId);
        }
      }
      const nextTs = Math.max(cachedOcrDraft.savedAt + 1, Date.now());
      const prunedDraft: ServerOcrDraftRecord = {
        pages: prunedPages,
        activePageIndex: prunedPages.length > 0 ? Math.min(cachedOcrDraft.activePageIndex, prunedPages.length - 1) : 0,
        activeRecordIndex: prunedPages.length > 0 ? cachedOcrDraft.activeRecordIndex : 0,
        savedAt: nextTs,
        explicitlyCleared: prunedPages.length === 0 ? true : false,
        approvedPageIds: mergedApprovedIds
      };
      prunedDraft.draftHash = computeOcrDraftHash(prunedDraft);
      cachedOcrDraft = prunedDraft;
      broadcastOcrDraftSse({
        savedAt: prunedDraft.savedAt,
        pageCount: prunedDraft.pages.length,
        pageIds: Array.from(prunedActiveSet),
        explicitlyCleared: prunedDraft.explicitlyCleared,
        approvedPageIds: mergedApprovedIds,
        draftHash: prunedDraft.draftHash,
        clientId
      });
      scheduleOcrDraftDiskPersist(prunedDraft);
      return res.json({
        ok: true,
        savedAt: prunedDraft.savedAt,
        draftHash: prunedDraft.draftHash,
        approvedPageIds: mergedApprovedIds,
        storedImageIds: Array.from(prunedActiveSet).filter((id) => hasOcrImageOnServer(id)),
        missingImageIds: []
      });
    }

    // Always strip any already-approved or reviewed pages before resolving/saving
    const filteredIncomingPages = filterUnapprovedOcrPages(incomingPages, mergedApprovedSet);

    const missingImageIds: string[] = [];
    const lightResolvedPages = filteredIncomingPages.map((pg: any) => {
      if (!pg || typeof pg !== 'object') return pg;
      const pid = String(pg.pageId || '').trim();
      const rawUrl = typeof pg.previewUrl === 'string' ? pg.previewUrl : '';

      if (pid && rawUrl.startsWith('data:')) {
        ocrDraftImageStore.set(pid, rawUrl);
        persistOcrImageToDisk(pid, rawUrl);
        return { ...pg, previewUrl: KEEP_SERVER_IMAGE_TOKEN };
      }

      if (rawUrl === KEEP_SERVER_IMAGE_TOKEN || rawUrl.startsWith('/api/ocr/draft/image/')) {
        if (pid && hasOcrImageOnServer(pid)) {
          return { ...pg, previewUrl: KEEP_SERVER_IMAGE_TOKEN };
        }
        if (pid) missingImageIds.push(pid);
        return { ...pg, previewUrl: '' };
      }

      return pg;
    });

    // Prune images of approved/removed pages from RAM and disk
    const activePageIdSet = new Set<string>(lightResolvedPages.map((p: any) => String(p?.pageId || '').trim()).filter(Boolean));
    for (const storedId of Array.from(ocrDraftImageStore.keys())) {
      if (!activePageIdSet.has(storedId)) {
        deleteOcrImageFromServer(storedId);
      }
    }
    try {
      if (fs.existsSync(OCR_DRAFT_IMAGES_DIR)) {
        const activeDiskFiles = new Set(Array.from(activePageIdSet).map((id) => `${sanitizePageIdForFile(id)}.dataurl`));
        for (const fname of fs.readdirSync(OCR_DRAFT_IMAGES_DIR)) {
          if (fname.endsWith('.dataurl') && !activeDiskFiles.has(fname)) {
            try { fs.unlinkSync(path.join(OCR_DRAFT_IMAGES_DIR, fname)); } catch {}
          }
        }
      }
    } catch {
      // ignore disk cleanup errors
    }

    const effectiveCleared = lightResolvedPages.length === 0
      ? (explicitlyCleared || hasNewApprovedIds || incomingPages.length > 0)
      : false;
    const safePageIdx = lightResolvedPages.length > 0
      ? Math.min(Math.max(0, activePageIndex), lightResolvedPages.length - 1)
      : 0;
    const safeRecordIdx = lightResolvedPages.length > 0 ? Math.max(0, activeRecordIndex) : 0;

    const draftObj: ServerOcrDraftRecord = {
      pages: lightResolvedPages,
      activePageIndex: safePageIdx,
      activeRecordIndex: safeRecordIdx,
      savedAt: Math.max(savedAt, (cachedOcrDraft?.savedAt || 0) + 1, Date.now()),
      explicitlyCleared: effectiveCleared,
      approvedPageIds: mergedApprovedIds
    };
    draftObj.draftHash = computeOcrDraftHash(draftObj);

    cachedOcrDraft = draftObj;

    // Broadcast instant real-time update to all other connected PC & Mobile devices
    broadcastOcrDraftSse({
      savedAt: draftObj.savedAt,
      pageCount: draftObj.pages.length,
      pageIds: Array.from(activePageIdSet),
      explicitlyCleared: draftObj.explicitlyCleared,
      approvedPageIds: mergedApprovedIds,
      draftHash: draftObj.draftHash,
      clientId
    });

    // Persist lightweight metadata asynchronously to disk without blocking the HTTP response
    scheduleOcrDraftDiskPersist(draftObj);

    const storedImageIds = Array.from(activePageIdSet).filter((id) => hasOcrImageOnServer(id));

    return res.json({
      ok: true,
      savedAt: draftObj.savedAt,
      draftHash: draftObj.draftHash,
      approvedPageIds: mergedApprovedIds,
      storedImageIds,
      missingImageIds
    });
  } catch (err: any) {
    console.error('[OCR Draft] Write failed:', err?.message || err);
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to save OCR draft' });
  }
});

// -------------------------------------------------------------
// Google Drive & Cloud Backup Endpoints
// -------------------------------------------------------------

function extractDriveAccessToken(req: express.Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
}

// OAuth Status
app.get('/api/auth/google/status', (req, res) => {
  const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();

  res.json({
    configured: Boolean(clientId),
    clientSideOAuth: true,
    clientId: clientId ? `${clientId.substring(0, 15)}...` : ''
  });
});

// In-memory active Drive OAuth token cache (strictly RAM-only, never persisted to disk)
const activeDriveSessions = new Map<string, { accessToken: string; expiresAt: number; updatedAt: number }>();

app.post('/api/drive/session-token', (req, res) => {
  try {
    const { email, accessToken, expiresIn } = req.body || {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const token = typeof accessToken === 'string' ? accessToken.trim() : '';
    if (!normalizedEmail || !token) {
      return res.status(400).json({ success: false, error: 'Email and accessToken are required' });
    }
    const ttlSec = Number(expiresIn) > 60 ? Number(expiresIn) : 3600;
    const now = Date.now();
    activeDriveSessions.set(normalizedEmail, {
      accessToken: token,
      expiresAt: now + ttlSec * 1000,
      updatedAt: now
    });
    return res.json({ success: true, expiresIn: ttlSec });
  } catch {
    return res.status(500).json({ success: false });
  }
});

app.get('/api/drive/session-token', (req, res) => {
  try {
    const emailParam = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
    if (!emailParam) {
      return res.json({ active: false, accessToken: null });
    }
    const entry = activeDriveSessions.get(emailParam);
    if (!entry) {
      return res.json({ active: false, accessToken: null });
    }
    const remainingMs = entry.expiresAt - Date.now();
    if (remainingMs <= 60000) {
      activeDriveSessions.delete(emailParam);
      return res.json({ active: false, accessToken: null });
    }
    return res.json({
      active: true,
      accessToken: entry.accessToken,
      expiresIn: Math.floor(remainingMs / 1000),
      tokenTimestamp: entry.updatedAt
    });
  } catch {
    return res.json({ active: false, accessToken: null });
  }
});

app.delete('/api/drive/session-token', (req, res) => {
  try {
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : typeof req.query.email === 'string'
          ? req.query.email.trim().toLowerCase()
          : '';
    if (email) {
      activeDriveSessions.delete(email);
    } else {
      activeDriveSessions.clear();
    }
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false });
  }
});

// Persistent Account & Schedule Metadata Storage (never stores raw OAuth tokens on disk)
const sanitizeDriveAccountMeta = (acc: any) => {
  if (!acc || typeof acc.email !== 'string' || !acc.email.trim()) return null;
  return {
    email: acc.email.trim(),
    accountName: acc.accountName || acc.email.trim(),
    picture: acc.picture || undefined,
    folderHierarchy: acc.folderHierarchy || null,
    lastBackupTime: acc.lastBackupTime || null,
    lastSyncTime: acc.lastSyncTime || null,
    addedAt: acc.addedAt || undefined,
  };
};

app.get('/api/drive/persistent-account', (req, res) => {
  try {
    if (fs.existsSync(PERSISTENT_DRIVE_FILE)) {
      const data = JSON.parse(fs.readFileSync(PERSISTENT_DRIVE_FILE, 'utf-8'));
      const rawAccounts = Array.isArray(data?.accounts)
        ? data.accounts
        : data?.email
          ? [data]
          : [];
      const sanitizedAccounts = rawAccounts
        .map(sanitizeDriveAccountMeta)
        .filter((a: any): a is NonNullable<ReturnType<typeof sanitizeDriveAccountMeta>> => Boolean(a));
      const primaryEmail =
        typeof data?.primaryEmail === 'string' && data.primaryEmail.trim()
          ? data.primaryEmail.trim()
          : sanitizedAccounts[0]?.email || null;
      const primaryAccount =
        sanitizedAccounts.find((a: any) => a.email.toLowerCase() === (primaryEmail || '').toLowerCase()) ||
        sanitizedAccounts[0] ||
        null;
      const scheduleSettings =
        data?.scheduleSettings && typeof data.scheduleSettings === 'object'
          ? {
              autoBackup: Boolean(data.scheduleSettings.autoBackup),
              schedule: data.scheduleSettings.schedule || 'Daily',
              backupMode: data.scheduleSettings.backupMode || 'both',
              lastSuccessfulAutoBackup: data.scheduleSettings.lastSuccessfulAutoBackup || null,
              nextScheduledBackup: data.scheduleSettings.nextScheduledBackup || null,
              lastBackupSummary: data.scheduleSettings.lastBackupSummary || null,
            }
          : null;
      return res.json({
        account: primaryAccount,
        accounts: sanitizedAccounts,
        primaryEmail,
        scheduleSettings,
      });
    }
  } catch (e) {}
  res.json({ account: null, accounts: [], primaryEmail: null, scheduleSettings: null });
});

app.post('/api/drive/persistent-account', (req, res) => {
  try {
    const { account, accounts, primaryEmail, scheduleSettings } = req.body || {};
    let existingData: any = {};
    try {
      if (fs.existsSync(PERSISTENT_DRIVE_FILE)) {
        existingData = JSON.parse(fs.readFileSync(PERSISTENT_DRIVE_FILE, 'utf-8')) || {};
      }
    } catch {}

    let mergedAccounts: any[] = [];
    if (Array.isArray(accounts)) {
      mergedAccounts = accounts.map(sanitizeDriveAccountMeta).filter(Boolean);
    } else {
      const prevAccounts = Array.isArray(existingData?.accounts)
        ? existingData.accounts.map(sanitizeDriveAccountMeta).filter(Boolean)
        : existingData?.email
          ? [sanitizeDriveAccountMeta(existingData)].filter(Boolean)
          : [];
      mergedAccounts = [...prevAccounts];
      const safeSingle = sanitizeDriveAccountMeta(account);
      if (safeSingle) {
        const idx = mergedAccounts.findIndex(
          (a) => a.email.toLowerCase() === safeSingle.email.toLowerCase()
        );
        if (idx >= 0) {
          mergedAccounts[idx] = { ...mergedAccounts[idx], ...safeSingle };
        } else {
          mergedAccounts.push(safeSingle);
        }
      }
    }

    const resolvedPrimary =
      typeof primaryEmail === 'string' && primaryEmail.trim()
        ? primaryEmail.trim()
        : existingData?.primaryEmail || mergedAccounts[0]?.email || null;

    const resolvedSchedule =
      scheduleSettings && typeof scheduleSettings === 'object'
        ? {
            autoBackup: Boolean(scheduleSettings.autoBackup),
            schedule: scheduleSettings.schedule || 'Daily',
            backupMode: scheduleSettings.backupMode || 'both',
            lastSuccessfulAutoBackup: scheduleSettings.lastSuccessfulAutoBackup || null,
            nextScheduledBackup: scheduleSettings.nextScheduledBackup || null,
            lastBackupSummary: scheduleSettings.lastBackupSummary || null,
          }
        : existingData?.scheduleSettings || null;

    const primaryAccount =
      mergedAccounts.find((a) => a.email.toLowerCase() === (resolvedPrimary || '').toLowerCase()) ||
      mergedAccounts[0] ||
      null;

    if (!primaryAccount && !resolvedSchedule) {
      return res.status(400).json({ success: false });
    }

    const payload = {
      ...(primaryAccount || {}),
      accounts: mergedAccounts,
      primaryEmail: primaryAccount?.email || null,
      scheduleSettings: resolvedSchedule,
    };
    writeAtomicFileSync(PERSISTENT_DRIVE_FILE, JSON.stringify(payload, null, 2));
    return res.json({ success: true });
  } catch (e) {}
  res.status(400).json({ success: false });
});

app.delete('/api/drive/persistent-account', (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email) {
      activeDriveSessions.delete(email);
    } else {
      activeDriveSessions.clear();
    }
    if (fs.existsSync(PERSISTENT_DRIVE_FILE)) {
      if (email) {
        try {
          const existing = JSON.parse(fs.readFileSync(PERSISTENT_DRIVE_FILE, 'utf-8')) || {};
          const prevAccounts = Array.isArray(existing?.accounts)
            ? existing.accounts.map(sanitizeDriveAccountMeta).filter(Boolean)
            : existing?.email
              ? [sanitizeDriveAccountMeta(existing)].filter(Boolean)
              : [];
          const remaining = prevAccounts.filter(
            (a: any) => a.email.toLowerCase() !== email
          );
          if (remaining.length > 0) {
            const nextPrimary =
              existing?.primaryEmail && existing.primaryEmail.toLowerCase() !== email
                ? existing.primaryEmail
                : remaining[0].email;
            const nextPrimaryAcc =
              remaining.find((a: any) => a.email.toLowerCase() === nextPrimary.toLowerCase()) ||
              remaining[0];
            writeAtomicFileSync(
              PERSISTENT_DRIVE_FILE,
              JSON.stringify(
                {
                  ...nextPrimaryAcc,
                  accounts: remaining,
                  primaryEmail: nextPrimaryAcc.email,
                  scheduleSettings: existing?.scheduleSettings || null,
                },
                null,
                2
              )
            );
            return res.json({ success: true, remainingCount: remaining.length });
          }
        } catch {}
      }
      fs.unlinkSync(PERSISTENT_DRIVE_FILE);
    }
    res.json({ success: true, remainingCount: 0 });
  } catch (e) {
    res.status(500).json({ success: false });
  }
});

// Drive Folder Initialization
app.post('/api/drive/init-folders', async (req, res) => {
  const accessToken = extractDriveAccessToken(req);
  if (!accessToken) {
    return res.status(401).json({ success: false, authExpired: true, error: 'Access token required' });
  }

  const MASTER_FOLDER_NAME = 'Model_School_Dhar_SMS_Backups';
  const SUBFOLDERS = ['Backup', 'Database', 'Database_Backup', 'PDF', 'Restore_Backup', 'TC', 'Excel_Backup', 'CSV_Backup'];

  try {
    const authHeader = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };

    // Search for existing master folder
    const masterQuery = `name='${MASTER_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const searchRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(masterQuery)}&fields=files(id,name)&pageSize=100`,
      { headers: authHeader }
    );
    const searchData = await searchRes.json();
    if (!searchRes.ok) {
      return res.status(searchRes.status).json({
        success: false,
        authExpired: searchRes.status === 401,
        error: searchData?.error?.message || 'Google Drive folder lookup failed'
      });
    }
    let masterFolderId = searchData.files?.[0]?.id;

    if (!masterFolderId) {
      const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({
          name: MASTER_FOLDER_NAME,
          mimeType: 'application/vnd.google-apps.folder',
          description: 'Automated database backups and student registers archive for Model School Dhar'
        })
      });
      const createData = await createRes.json();
      if (!createRes.ok || !createData.id) {
        return res.status(createRes.status || 500).json({
          success: false,
          authExpired: createRes.status === 401,
          error: createData?.error?.message || 'Failed to create master folder'
        });
      }
      masterFolderId = createData.id;
    }

    // Ensure subfolders exist
    const subFolderMap: Record<string, string> = {};
    const subQuery = `'${masterFolderId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const subSearchRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(subQuery)}&fields=files(id,name)&pageSize=100`,
      { headers: authHeader }
    );
    const subSearchData = await subSearchRes.json();
    if (!subSearchRes.ok) {
      return res.status(subSearchRes.status).json({
        success: false,
        authExpired: subSearchRes.status === 401,
        error: subSearchData?.error?.message || 'Failed to list subfolders'
      });
    }
    const existingSubs = subSearchData.files || [];

    for (const name of SUBFOLDERS) {
      const found = existingSubs.find((f: any) => f.name === name);
      if (found) {
        subFolderMap[name] = found.id;
      } else {
        const createSubRes = await fetch('https://www.googleapis.com/drive/v3/files', {
          method: 'POST',
          headers: authHeader,
          body: JSON.stringify({
            name,
            mimeType: 'application/vnd.google-apps.folder',
            parents: [masterFolderId]
          })
        });
        const createdSub = await createSubRes.json();
        if (!createSubRes.ok) {
          return res.status(createSubRes.status).json({
            success: false,
            authExpired: createSubRes.status === 401,
            error: createdSub?.error?.message || `Failed to create subfolder ${name}`
          });
        }
        subFolderMap[name] = createdSub.id;
      }
    }

    res.json({
      success: true,
      folderHierarchy: {
        masterFolderId,
        masterFolderName: MASTER_FOLDER_NAME,
        subFolders: subFolderMap
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Drive Quota & User Info
app.post('/api/drive/about', async (req, res) => {
  const accessToken = extractDriveAccessToken(req);
  if (!accessToken) return res.status(401).json({ success: false, authExpired: true, error: 'Access token required' });

  try {
    const driveRes = await fetch('https://www.googleapis.com/drive/v3/about?fields=storageQuota,user', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const data = await driveRes.json();
    if (!driveRes.ok) {
      return res.status(driveRes.status).json({
        success: false,
        authExpired: driveRes.status === 401,
        error: data?.error?.message || 'Failed to fetch Drive info'
      });
    }
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Drive File Upload
app.post('/api/drive/upload', async (req, res) => {
  const accessToken = extractDriveAccessToken(req);
  const { fileName, content, folderId, mimeType, isBase64 } = req.body || {};
  if (!accessToken) {
    return res.status(401).json({ success: false, authExpired: true, error: 'Access token required' });
  }
  if (!fileName) {
    return res.status(400).json({ success: false, error: 'Missing required parameters' });
  }

  try {
    const metadata = {
      name: fileName,
      parents: folderId ? [folderId] : undefined
    };

    const boundary = '-------314159265358979323846';
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const fileMime = mimeType || 'application/json';
    const rawContent = typeof content === 'string' ? content : JSON.stringify(content ?? '');
    const fileBody = isBase64 ? Buffer.from(rawContent, 'base64') : Buffer.from(rawContent, 'utf-8');

    const multipartRequestBody = Buffer.concat([
      Buffer.from(
        delimiter +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify(metadata) +
        delimiter +
        `Content-Type: ${fileMime}\r\n\r\n`
      ),
      fileBody,
      Buffer.from(closeDelimiter)
    ]);

    const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: multipartRequestBody
    });

    const data = await uploadRes.json();
    if (!uploadRes.ok) {
      return res.status(uploadRes.status).json({
        success: false,
        authExpired: uploadRes.status === 401,
        error: data.error?.message || 'Upload failed'
      });
    }

    res.json({ success: true, file: data });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Drive List Backups
app.post('/api/drive/list-backups', async (req, res) => {
  const accessToken = extractDriveAccessToken(req);
  const { folderId } = req.body || {};
  if (!accessToken) return res.status(401).json({ success: false, authExpired: true, error: 'Access token required' });

  try {
    const q = folderId ? `'${folderId}' in parents and trashed = false` : `trashed = false`;
    const listRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,size,createdTime,modifiedTime)&orderBy=${encodeURIComponent('modifiedTime desc')}&pageSize=100`,
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    );
    const data = await listRes.json();
    if (!listRes.ok) {
      return res.status(listRes.status).json({
        success: false,
        authExpired: listRes.status === 401,
        error: data?.error?.message || 'Failed to list backups'
      });
    }
    res.json({ success: true, files: data.files || [] });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Drive Download File
app.post('/api/drive/download', async (req, res) => {
  const accessToken = extractDriveAccessToken(req);
  const { fileId } = req.body || {};
  if (!accessToken) return res.status(401).json({ success: false, authExpired: true, error: 'Access token required' });
  if (!fileId) return res.status(400).json({ success: false, error: 'Missing parameters' });

  try {
    const fileRes = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!fileRes.ok) {
      const errData = await fileRes.json().catch(() => ({}));
      return res.status(fileRes.status).json({
        success: false,
        authExpired: fileRes.status === 401,
        error: errData?.error?.message || 'Failed to download file'
      });
    }
    const content = await fileRes.text();
    res.json({ success: true, content });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Drive Delete File
app.post('/api/drive/delete', async (req, res) => {
  const accessToken = extractDriveAccessToken(req);
  const { fileId } = req.body || {};
  if (!accessToken) return res.status(401).json({ success: false, authExpired: true, error: 'Access token required' });
  if (!fileId) return res.status(400).json({ success: false, error: 'Missing parameters' });

  try {
    const delRes = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!delRes.ok) {
      const errData = await delRes.json().catch(() => ({}));
      return res.status(delRes.status).json({
        success: false,
        authExpired: delRes.status === 401,
        error: errData?.error?.message || 'Failed to delete file'
      });
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -------------------------------------------------------------
// Admin-Only Income Tax & Annual Pay Account (APA) Module APIs
// -------------------------------------------------------------
app.get('/api/income-tax/data', requireAuth, requireAdmin, (_req: AuthRequest, res) => {
  try {
    if (fs.existsSync(INCOME_TAX_FILE)) {
      const raw = fs.readFileSync(INCOME_TAX_FILE, 'utf-8');
      if (raw.trim()) {
        const parsed = JSON.parse(raw);
        return res.json({ ok: true, data: parsed });
      }
    }
    return res.json({ ok: true, data: null });
  } catch (err: any) {
    console.error('[IncomeTax] Failed reading store:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to read income tax data' });
  }
});

app.post('/api/income-tax/data', requireAuth, requireAdmin, (req: AuthRequest, res) => {
  if (!isStrictSameOriginRequest(req)) {
    return res.status(403).json({ ok: false, error: 'Forbidden origin' });
  }
  try {
    const store = req.body?.data;
    if (!store || typeof store !== 'object') {
      return res.status(400).json({ ok: false, error: 'Valid income tax data payload is required' });
    }
    const payload = {
      ...store,
      updatedAt: Date.now(),
    };
    writeAtomicFileSync(INCOME_TAX_FILE, JSON.stringify(payload, null, 2));
    return res.json({ ok: true, updatedAt: payload.updatedAt });
  } catch (err: any) {
    console.error('[IncomeTax] Failed writing store:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to save income tax data' });
  }
});

const INCOME_TAX_BUDGET_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const incomeTaxBudgetCache = new Map<
  string,
  { ruleSet: any; modelId: string; cachedAt: number }
>();

app.post('/api/income-tax/fetch-budget-rules', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  if (!isStrictSameOriginRequest(req)) {
    return res.status(403).json({ ok: false, error: 'Forbidden origin' });
  }

  const financialYear = String(req.body?.financialYear || '').trim();
  if (!/^\d{4}-\d{2}$/.test(financialYear)) {
    return res.status(400).json({ ok: false, error: 'Valid Financial Year format (e.g. 2026-27) is required' });
  }

  // 1. Serve fresh cached AI rules if available
  const cached = incomeTaxBudgetCache.get(financialYear);
  if (cached && Date.now() - cached.cachedAt < INCOME_TAX_BUDGET_CACHE_TTL_MS) {
    return res.json({
      ok: true,
      ruleSet: cached.ruleSet,
      modelId: cached.modelId,
      source: 'cached_ai',
    });
  }

  const apiKey = getEffectiveGeminiApiKey();
  if (apiKey) {
    const ai = new GoogleGenAI({ apiKey });
    const chain = geminiModelManager.resolveModelChain({ capability: 'text', mode: 'AUTO' });
    const candidateModels = Array.from(
      new Set([
        ...chain.targetModelIds,
        'gemini-flash-latest',
        'gemini-3.5-flash-lite',
      ])
    );

    const prompt = `Provide the official Indian Income Tax Act slab rates, Standard Deduction (salaried), Section 87A rebate threshold & max rebate, marginal relief note in Hindi, and cess percentage for Financial Year ${financialYear} (both New Tax Regime and Old Tax Regime).
Return ONLY valid JSON matching this exact structure:
{
  "financialYear": "${financialYear}",
  "assessmentYear": "YYYY-YY",
  "label": "FY ${financialYear} (AY YYYY-YY)",
  "newRegime": {
    "standardDeduction": 75000,
    "section87aMaxIncome": 1200000,
    "section87aMaxRebate": 60000,
    "marginalReliefEnabled": true,
    "marginalReliefNoteHi": "करयोग्य आय Rs. 12 लाख से 12.60 तक होने पर",
    "zeroTaxThresholdDisplay": 400000,
    "cessPercent": 4,
    "slabs": [
      { "id": "s1", "labelHi": "रू. 0 से रू. 4.00 लाख तक", "rateLabel": "Nill", "minIncome": 0, "maxIncome": 400000, "ratePercent": 0 }
    ]
  },
  "oldRegime": {
    "standardDeduction": 50000,
    "section87aMaxIncome": 500000,
    "section87aMaxRebate": 12500,
    "marginalReliefEnabled": false,
    "marginalReliefNoteHi": "करयोग्य आय Rs. 5 लाख तक होने पर",
    "zeroTaxThresholdDisplay": 250000,
    "cessPercent": 4,
    "slabs": [
      { "id": "o1", "labelHi": "रू. 0 से रू. 2.50 लाख तक", "rateLabel": "Nill", "minIncome": 0, "maxIncome": 250000, "ratePercent": 0 }
    ]
  }
}`;

    for (const modelId of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model: modelId,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
          },
        });

        const rawText = (response.text || '').trim();
        const cleaned = rawText
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/```$/i, '')
          .trim();
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (!jsonMatch) continue;
        const parsed = JSON.parse(jsonMatch[0]);
        if (
          parsed &&
          Array.isArray(parsed.newRegime?.slabs) &&
          parsed.newRegime.slabs.length > 0 &&
          Array.isArray(parsed.oldRegime?.slabs) &&
          parsed.oldRegime.slabs.length > 0
        ) {
          incomeTaxBudgetCache.set(financialYear, {
            ruleSet: parsed,
            modelId,
            cachedAt: Date.now(),
          });
          return res.json({
            ok: true,
            ruleSet: parsed,
            modelId,
            source: 'live_ai',
          });
        }
      } catch (err: any) {
        const msg = err?.message || String(err);
        console.warn(`[IncomeTax] Model ${modelId} budget lookup skipped:`, msg.slice(0, 180));
        continue;
      }
    }
  }

  // 2. Permanent authoritative fallback when Gemini quota is exhausted (429) or key missing
  const fallbackRules = resolveTaxRuleSetForFy(financialYear);
  return res.json({
    ok: true,
    ruleSet: fallbackRules,
    modelId: 'Official Income Tax Act (Built-in)',
    source: 'builtin_authoritative',
    note: `Live Gemini API quota limit reached — automatically applied latest official Income Tax rules for FY ${financialYear}.`,
  });
});

// -------------------------------------------------------------
// Dev & Production Server Routing
// -------------------------------------------------------------
async function startServer() {
  if (!isProd) {
    // Serve a clean, zero-WebSocket /@vite/client shim while HMR/WS is disabled.
    // Prevents Vite 6 client.mjs from attempting wss://<host>:24678 connections that immediately
    // fail with "WebSocket closed without opened." behind reverse proxies / Cloud Run.
    app.get('/@vite/client', (req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.send(`
const sheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
const cspNonce = "document" in globalThis ? document.querySelector("meta[property=csp-nonce]")?.nonce : undefined;
let lastInsertedStyle;

function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (cspNonce) {
      style.setAttribute("nonce", cspNonce);
    }
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => {
        lastInsertedStyle = undefined;
      }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}

const hotDataMap = new Map();
function createHotContext(ownerPath) {
  if (!hotDataMap.has(ownerPath)) {
    hotDataMap.set(ownerPath, {});
  }
  return {
    get data() {
      return hotDataMap.get(ownerPath);
    },
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") {
    return url;
  }
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}

class ErrorOverlay extends (typeof HTMLElement !== "undefined" ? HTMLElement : class {}) {
  constructor(err) {
    super();
    this.err = err;
  }
}

export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };
`);
    });

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: {
          ignored: [
            '**/data/**',
            '**/data/**/*.json',
            '**/snapshots/**',
            '**/data/snapshots/**',
            '**/*.json',
            '**/*.json.tmp*',
            '**/.git/**',
            '**/public/**',
            '**/dist/**',
            '**/build/**',
            '**/.cache/**',
            '**/node_modules/**',
            '**/session/**',
            '**/.session/**',
            '**/*.log',
            '**/*.tmp',
            '**/*.lock',
            '**/bun.lock'
          ]
        }
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const assetsPrefix = path.join(distPath, 'assets') + path.sep;
    app.use(express.static(distPath, {
      etag: false,
      lastModified: false,
      setHeaders: (res, filePath) => {
        // Content-hashed Vite bundles under /assets/ are safe to cache (filename changes on every build);
        // everything else (index.html, sw.js, manifest.json, root files) is strictly no-store for Safari & all browsers.
        if (filePath.startsWith(assetsPrefix)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
          res.setHeader('Surrogate-Control', 'no-store');
        }
      }
    }));
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader('Surrogate-Control', 'no-store');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[SMS-SERVER] Operational on http://localhost:${port} [mode=${isProd ? 'production' : 'development'}]`);
    // Initial live sync of working Google AI Studio chat models + periodic 10-min auto-update
    geminiModelManager.discoverModels(true).catch(() => {});
    setInterval(() => {
      geminiModelManager.discoverModels(true).catch(() => {});
    }, 10 * 60 * 1000);
  });
}

startServer().catch(err => {
  console.error('[SMS-SERVER] Failed to start server:', err);
  process.exit(1);
});
