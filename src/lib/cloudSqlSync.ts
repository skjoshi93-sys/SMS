/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CloudSyncStatus {
  signedIn: boolean;
  email: string | null;
  lastSyncedAt: number | null;
  revision: number | null;
  requiresAuth: boolean;
  isSyncing: boolean;
  error: string | null;
  sessionHydrated: boolean;
}

// In-memory Portal Sync Bearer token (never persisted to localStorage/sessionStorage)
let portalSyncToken: string | null = null;
let portalSyncUsername: string | null = null;
let portalHydratePromise: Promise<boolean> | null = null;
let authReadyResolved = false;
let authReadyResolvers: Array<(active: boolean) => void> = [];
let authInitStarted = false;
let silentUpgradeCallback: (() => Promise<'upgraded' | 'revoked' | 'none'>) | null = null;

let currentStatus: CloudSyncStatus = {
  signedIn: false,
  email: null,
  lastSyncedAt: (() => {
    try {
      const raw = localStorage.getItem('sms_app_last_server_sync_timestamp');
      return raw ? Number(raw) : null;
    } catch {
      return null;
    }
  })(),
  revision: (() => {
    try {
      const raw = localStorage.getItem('sms_app_local_db_revision');
      return raw ? Number(raw) : null;
    } catch {
      return null;
    }
  })(),
  requiresAuth: true,
  isSyncing: false,
  error: null,
  sessionHydrated: false,
};

const statusListeners = new Set<(status: CloudSyncStatus) => void>();

function emitStatus(): void {
  const snapshot = { ...currentStatus };
  statusListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // ignore listener errors
    }
  });
}

function resolveAuthReady(active: boolean): void {
  authReadyResolved = true;
  if (authReadyResolvers.length > 0) {
    const callbacks = [...authReadyResolvers];
    authReadyResolvers = [];
    callbacks.forEach((cb) => cb(active));
  }
}

export function registerSilentPortalUpgrade(
  fn: () => Promise<'upgraded' | 'revoked' | 'none'>
): void {
  silentUpgradeCallback = fn;
}

export function getCloudSyncStatus(): CloudSyncStatus {
  return { ...currentStatus };
}

export function updateCloudSyncStatus(partial: Partial<CloudSyncStatus>): void {
  currentStatus = { ...currentStatus, ...partial };
  emitStatus();
}

export function subscribeCloudSyncStatus(
  listener: (status: CloudSyncStatus) => void
): () => void {
  statusListeners.add(listener);
  listener({ ...currentStatus });
  return () => {
    statusListeners.delete(listener);
  };
}

export function setPortalSyncToken(token: string | null, username?: string | null): void {
  portalSyncToken = token && token.trim() ? token.trim() : null;
  portalSyncUsername = portalSyncToken ? (username || portalSyncUsername || 'Portal User') : null;

  const active = Boolean(portalSyncToken);
  resolveAuthReady(active);

  updateCloudSyncStatus({
    signedIn: active,
    email: portalSyncUsername || null,
    requiresAuth: !active,
    error: active ? null : currentStatus.error,
    sessionHydrated: true,
  });
}

export function clearPortalSyncToken(): void {
  portalSyncToken = null;
  portalSyncUsername = null;
  updateCloudSyncStatus({
    signedIn: false,
    email: null,
    requiresAuth: true,
    sessionHydrated: true,
  });
}

export async function hydratePortalSessionFromServer(): Promise<boolean> {
  if (portalSyncToken) {
    if (!currentStatus.sessionHydrated) {
      updateCloudSyncStatus({ sessionHydrated: true, signedIn: true, requiresAuth: false });
    }
    return true;
  }
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    updateCloudSyncStatus({ sessionHydrated: true });
    return false;
  }

  if (!portalHydratePromise) {
    portalHydratePromise = (async () => {
      try {
        const res = await fetch(`/api/auth/portal-session?_t=${Date.now()}`, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'include',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
          },
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.authenticated && typeof data?.token === 'string' && data.token) {
            setPortalSyncToken(data.token, data.username || 'Portal User');
            return true;
          }
        }

        // Seamless zero-popup upgrade for already-logged-in devices (e.g. pre-cookie logins or cleared mobile cookies)
        if (silentUpgradeCallback) {
          const outcome = await silentUpgradeCallback().catch(() => 'none' as const);
          if (outcome === 'upgraded' && portalSyncToken) {
            return true;
          }
          if (outcome === 'revoked') {
            window.dispatchEvent(new CustomEvent('portal_session_revoked'));
          }
        }

        updateCloudSyncStatus({
          signedIn: false,
          requiresAuth: true,
          sessionHydrated: true,
        });
        return false;
      } catch {
        updateCloudSyncStatus({ sessionHydrated: true });
        return false;
      } finally {
        portalHydratePromise = null;
      }
    })();
  }
  return portalHydratePromise;
}

export function initCloudAuthObserver(onSignedIn?: () => void): void {
  if (authInitStarted || typeof window === 'undefined') return;
  authInitStarted = true;

  const tryHydrate = () => {
    hydratePortalSessionFromServer()
      .then((hydrated) => {
        resolveAuthReady(hydrated);
        if (hydrated && onSignedIn) {
          onSignedIn();
        }
      })
      .catch(() => {
        resolveAuthReady(false);
      });
  };

  tryHydrate();

  window.addEventListener('online', () => {
    if (!portalSyncToken) {
      tryHydrate();
    }
  });
}

export function waitForPortalAuthReady(timeoutMs = 3500): Promise<boolean> {
  if (authReadyResolved) return Promise.resolve(Boolean(portalSyncToken));
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (active: boolean) => {
      if (settled) return;
      settled = true;
      resolve(active);
    };
    const timer = window.setTimeout(() => finish(Boolean(portalSyncToken)), timeoutMs);
    authReadyResolvers.push((active) => {
      window.clearTimeout(timer);
      finish(active);
    });
  });
}

export function isCloudAuthSignedIn(): boolean {
  return Boolean(portalSyncToken);
}

/**
 * Returns Authorization + no-cache headers using the in-memory Portal Session token.
 * Automatically attempts cookie hydration or silent credential verification if not yet in memory.
 */
export async function getCloudAuthHeaders(
  extraHeaders?: Record<string, string>
): Promise<Record<string, string> | null> {
  if (!authReadyResolved && typeof window !== 'undefined') {
    await waitForPortalAuthReady(3000);
  }

  if (!portalSyncToken && typeof window !== 'undefined') {
    await hydratePortalSessionFromServer();
  }

  if (!portalSyncToken) {
    updateCloudSyncStatus({ signedIn: false, requiresAuth: true });
    return null;
  }

  return {
    Authorization: `Bearer ${portalSyncToken}`,
    'X-Requested-With': 'XMLHttpRequest',
    'Cache-Control': 'no-cache, no-store, must-revalidate, proxy-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
    'Surrogate-Control': 'no-store',
    ...(extraHeaders || {}),
  };
}

/**
 * Requests a short-lived one-time SSE ticket using the authenticated Portal Bearer token.
 */
export async function fetchAuthenticatedSseTicket(): Promise<string | null> {
  const headers = await getCloudAuthHeaders();
  if (!headers) return null;
  try {
    const res = await fetch(`/api/sync/sse-ticket?_t=${Date.now()}`, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'include',
      headers,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.ticket === 'string' && data.ticket ? data.ticket : null;
  } catch {
    return null;
  }
}

/**
 * Canonical deterministic key matching PostgreSQL `students.student_key`
 */
export function getCanonicalStudentDocId(student: any): string {
  if (!student || typeof student !== 'object') return '';
  const rawScholar = String(
    student.rollNumber || student.scholarNo || student.generatedTcDetails?.scholarNo || ''
  ).trim();
  const cleanSch = rawScholar.replace(/[\s\-_]/g, '').trim();
  if (cleanSch) {
    return `sch_${cleanSch.toLowerCase()}`;
  }
  if (student.id !== undefined && student.id !== null && String(student.id).trim()) {
    return `id_${String(student.id).trim()}`;
  }
  return '';
}
