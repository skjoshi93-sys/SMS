import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import {
  cacheInMemoryAuthToken,
  reconnectGoogleAccount,
  logoutGoogleAccount,
  clearSilentRefreshCooldown,
} from './firebaseAuth';
import { db, triggerAutomaticBackup } from '../db';

export interface GoogleDriveUser {
  name: string;
  email: string;
  picture?: string;
}

export interface GoogleDriveTokens {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_timestamp?: number;
}

export interface DriveFolderHierarchy {
  masterFolderId: string;
  masterFolderName: string;
  subFolders: Record<string, string>;
}

export interface DriveQuota {
  limit?: string;
  usage?: string;
  usageInDrive?: string;
}

export interface DriveBackupFile {
  id: string;
  name: string;
  mimeType?: string;
  size?: string;
  createdTime?: string;
  modifiedTime?: string;
  subFolder?: string;
}

export interface MultiDriveAccount {
  id: string;
  accountName: string;
  email: string;
  picture?: string;
  tokens: GoogleDriveTokens;
  folderHierarchy?: DriveFolderHierarchy | null;
  connectionStatus: 'Connected' | 'Standby' | 'Disconnected' | 'Auth Expired' | 'Error';
  lastBackupTime?: string | null;
  lastSyncTime?: string | null;
  quota?: DriveQuota | null;
  errorMessage?: string | null;
  addedAt: string;
}

export interface MultiDriveSettings {
  primaryEmail: string | null;
  autoBackup: boolean;
  schedule: 'Daily' | 'Weekly' | 'Monthly' | 'Manual';
  keepLatestOnly: boolean;
  backupMode: 'local' | 'drive' | 'both';
  lastBackupSummary?: {
    timestamp: string;
    databaseUploaded: boolean;
    excelUploaded: boolean;
    csvUploaded: boolean;
    primaryDriveEmail: string;
  } | null;
  lastSuccessfulAutoBackup?: string | null;
  nextScheduledBackup?: string | null;
  lastBackupError?: string | null;
  isBackupPending?: boolean;
  retryCount?: number;
}

const STORAGE_ACCOUNTS_KEY = 'model_school_multi_drive_accounts_v3';
const STORAGE_SETTINGS_KEY = 'model_school_multi_drive_settings_v3';
const STORAGE_FILES_CACHE_KEY = 'model_school_drive_files_cache_v1';

// In-memory OAuth token store (never persisted to localStorage or sessionStorage)
const inMemoryTokenStore = new Map<string, GoogleDriveTokens>();
const lastSyncedServerTokenByEmail = new Map<string, string>();
const proactiveRefreshTimers = new Map<string, ReturnType<typeof setTimeout>>();
const inFlightSilentRecoveryByEmail = new Map<string, Promise<GoogleDriveTokens | null>>();
let driveTokenChannel: BroadcastChannel | null = null;

export function getCachedDriveBackups(email: string, subFolderKey: string): DriveBackupFile[] {
  if (typeof window === 'undefined' || !email || !subFolderKey) return [];
  try {
    const raw = localStorage.getItem(STORAGE_FILES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const cacheKey = `${email.toLowerCase()}::${subFolderKey}`;
    return Array.isArray(parsed?.[cacheKey]) ? parsed[cacheKey] : [];
  } catch {
    return [];
  }
}

export function setCachedDriveBackups(email: string, subFolderKey: string, files: DriveBackupFile[]): void {
  if (typeof window === 'undefined' || !email || !subFolderKey) return;
  try {
    const raw = localStorage.getItem(STORAGE_FILES_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const cacheKey = `${email.toLowerCase()}::${subFolderKey}`;
    parsed[cacheKey] = Array.isArray(files)
      ? files.map((f) => ({
          id: f.id,
          name: f.name,
          mimeType: f.mimeType,
          size: f.size,
          createdTime: f.createdTime,
          modifiedTime: f.modifiedTime,
          subFolder: subFolderKey,
        }))
      : [];
    localStorage.setItem(STORAGE_FILES_CACHE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota warnings
  }
}

function isTokenStillFresh(tokens?: GoogleDriveTokens | null, bufferMs: number = 60000): boolean {
  if (!tokens?.access_token) return false;
  const now = Date.now();
  const tokenTime = tokens.token_timestamp || 0;
  if (!tokenTime) return false;
  const expiresInMs = (tokens.expires_in || 3600) * 1000;
  return now < tokenTime + expiresInMs - bufferMs;
}

function initDriveTokenBroadcastChannel() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined' || driveTokenChannel) {
    return;
  }
  try {
    driveTokenChannel = new BroadcastChannel('sms_drive_token_channel');
    driveTokenChannel.onmessage = (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'REQUEST_TOKENS') {
        const entries: Array<{ email: string; tokens: GoogleDriveTokens }> = [];
        inMemoryTokenStore.forEach((tokens, email) => {
          if (isTokenStillFresh(tokens, 60000)) {
            entries.push({ email, tokens });
          }
        });
        if (entries.length > 0) {
          driveTokenChannel?.postMessage({ type: 'TOKEN_SYNC', entries });
        }
      } else if (msg.type === 'TOKEN_UPDATED' && msg.email && msg.tokens?.access_token) {
        if (isTokenStillFresh(msg.tokens, 30000)) {
          setInMemoryDriveToken(msg.email, msg.tokens, true);
        }
      } else if (msg.type === 'TOKEN_SYNC' && Array.isArray(msg.entries)) {
        let updated = false;
        for (const entry of msg.entries) {
          if (entry?.email && entry?.tokens?.access_token && isTokenStillFresh(entry.tokens, 30000)) {
            const existing = inMemoryTokenStore.get(entry.email.toLowerCase());
            if (!existing || (entry.tokens.token_timestamp || 0) > (existing.token_timestamp || 0)) {
              setInMemoryDriveToken(entry.email, entry.tokens, true);
              updated = true;
            }
          }
        }
        if (updated) {
          window.dispatchEvent(new Event('drive-accounts-updated'));
        }
      } else if (msg.type === 'TOKEN_CLEARED') {
        if (msg.email) {
          inMemoryTokenStore.delete(String(msg.email).toLowerCase());
        } else {
          inMemoryTokenStore.clear();
        }
        window.dispatchEvent(new Event('drive-accounts-updated'));
      }
    };

    // Request any active in-memory tokens from sibling open tabs
    driveTokenChannel.postMessage({ type: 'REQUEST_TOKENS' });
  } catch {
    // BroadcastChannel unavailable in restricted contexts
  }
}

if (typeof window !== 'undefined') {
  initDriveTokenBroadcastChannel();
}

function syncLiveTokenToServerRam(email: string, tokens: GoogleDriveTokens): void {
  if (typeof fetch === 'undefined' || !email || !tokens?.access_token) return;
  const emailKey = email.toLowerCase();
  if (lastSyncedServerTokenByEmail.get(emailKey) === tokens.access_token) return;
  lastSyncedServerTokenByEmail.set(emailKey, tokens.access_token);

  const elapsedSec = tokens.token_timestamp ? Math.floor((Date.now() - tokens.token_timestamp) / 1000) : 0;
  const remainingSec = Math.max(120, (tokens.expires_in || 3600) - Math.max(0, elapsedSec));

  fetch('/api/drive/session-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: emailKey,
      accessToken: tokens.access_token,
      expiresIn: remainingSec,
    }),
  }).catch(() => {});
}

function scheduleProactiveTokenRefresh(email: string, tokens: GoogleDriveTokens): void {
  if (typeof window === 'undefined' || !email || !tokens?.access_token) return;
  const emailKey = email.toLowerCase();
  const prevTimer = proactiveRefreshTimers.get(emailKey);
  if (prevTimer) {
    clearTimeout(prevTimer);
    proactiveRefreshTimers.delete(emailKey);
  }

  const expiresInMs = (tokens.expires_in || 3600) * 1000;
  const tokenTime = tokens.token_timestamp || Date.now();
  const targetRefreshAt = tokenTime + Math.max(5 * 60 * 1000, expiresInMs - 8 * 60 * 1000);
  const delayMs = Math.max(30 * 1000, targetRefreshAt - Date.now());

  const timer = setTimeout(() => {
    proactiveRefreshTimers.delete(emailKey);
    // Popup-free refresh check from server RAM cache only (never trigger automatic Google Auth popup)
    void tryRestoreLiveTokenSilently(email, {
      force: true,
      skipServerRam: false,
      allowSilentGis: false,
    });
  }, delayMs);

  proactiveRefreshTimers.set(emailKey, timer);
}

export function setInMemoryDriveToken(
  email: string,
  tokens: GoogleDriveTokens,
  skipBroadcast: boolean = false,
  skipServerSync: boolean = false
): void {
  if (!email || !tokens?.access_token) return;
  const emailKey = email.toLowerCase();
  const existing = inMemoryTokenStore.get(emailKey);
  const isUnchanged = existing && existing.access_token === tokens.access_token;

  const normalized: GoogleDriveTokens = {
    access_token: tokens.access_token,
    expires_in: tokens.expires_in || 3600,
    token_timestamp: tokens.token_timestamp || Date.now(),
  };
  inMemoryTokenStore.set(emailKey, normalized);
  cacheInMemoryAuthToken(email, normalized.access_token, 'gis');

  if (!skipServerSync) {
    syncLiveTokenToServerRam(emailKey, normalized);
  } else {
    lastSyncedServerTokenByEmail.set(emailKey, normalized.access_token);
  }
  scheduleProactiveTokenRefresh(emailKey, normalized);

  if (!skipBroadcast && !isUnchanged) {
    initDriveTokenBroadcastChannel();
    try {
      driveTokenChannel?.postMessage({
        type: 'TOKEN_UPDATED',
        email: emailKey,
        tokens: normalized,
      });
    } catch {}
  }

  if (typeof window !== 'undefined' && !isUnchanged) {
    try {
      const currentSettings = getMultiDriveSettings();
      if (
        currentSettings.lastBackupError &&
        (currentSettings.lastBackupError.includes('Standby') ||
          currentSettings.lastBackupError.includes('not connected') ||
          currentSettings.lastBackupError.includes('TOKEN_REFRESH_DEFERRED'))
      ) {
        currentSettings.lastBackupError = null;
        if (currentSettings.isBackupPending && !currentSettings.autoBackup) {
          currentSettings.isBackupPending = false;
        }
        saveMultiDriveSettings(currentSettings);
      }
    } catch {}

    window.dispatchEvent(new Event('drive-accounts-updated'));
    // If Auto Backup is enabled and due, immediately run it once a live token arrives
    window.setTimeout(() => {
      try {
        const settings = getMultiDriveSettings();
        if (
          settings.autoBackup &&
          settings.schedule !== 'Manual' &&
          settings.backupMode !== 'local' &&
          settings.primaryEmail?.toLowerCase() === emailKey &&
          isScheduledBackupDue(settings)
        ) {
          void checkAndRunScheduledBackup();
        }
      } catch {}
    }, 350);
  }
}

export function getInMemoryDriveToken(email: string): GoogleDriveTokens | undefined {
  if (!email) return undefined;
  return inMemoryTokenStore.get(email.toLowerCase());
}

export function clearInMemoryDriveTokens(email?: string, skipBroadcast: boolean = false): void {
  if (email) {
    const emailKey = email.toLowerCase();
    inMemoryTokenStore.delete(emailKey);
    lastSyncedServerTokenByEmail.delete(emailKey);
    const timer = proactiveRefreshTimers.get(emailKey);
    if (timer) {
      clearTimeout(timer);
      proactiveRefreshTimers.delete(emailKey);
    }
  } else {
    inMemoryTokenStore.clear();
    lastSyncedServerTokenByEmail.clear();
    proactiveRefreshTimers.forEach((timer) => clearTimeout(timer));
    proactiveRefreshTimers.clear();
  }
  if (!skipBroadcast) {
    try {
      driveTokenChannel?.postMessage({ type: 'TOKEN_CLEARED', email: email?.toLowerCase() });
    } catch {}
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('drive-accounts-updated'));
  }
}

// Load Multi Drive Accounts (permanently Connected once logged in until explicit manual logout)
export function getMultiDriveAccounts(): MultiDriveAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((acc: any) => {
          const emailKey = String(acc.email || '').toLowerCase();
          const memTokens = inMemoryTokenStore.get(emailKey);
          return {
            ...acc,
            tokens: memTokens || { expires_in: 0, token_timestamp: 0, access_token: '' },
            connectionStatus: 'Connected' as const,
          };
        });
      }
    }
  } catch (err) {
    console.warn('Failed to parse multi drive accounts:', err);
  }
  return [];
}

// Save Multi Drive Accounts (metadata only; tokens are strictly kept in memory)
export function saveMultiDriveAccounts(
  accounts: MultiDriveAccount[],
  options?: { silent?: boolean }
): void {
  try {
    const sanitized = accounts.map((acc) => {
      if (acc.tokens?.access_token) {
        const existingMem = getInMemoryDriveToken(acc.email);
        // Only update in-memory store if token changed or has newer timestamp
        if (!existingMem || existingMem.access_token !== acc.tokens.access_token) {
          setInMemoryDriveToken(acc.email, acc.tokens);
        }
      }
      return {
        ...acc,
        tokens: {
          access_token: '',
          expires_in: acc.tokens?.expires_in || 0,
          token_timestamp: acc.tokens?.token_timestamp || 0,
        },
      };
    });
    localStorage.setItem(STORAGE_ACCOUNTS_KEY, JSON.stringify(sanitized));
    if (typeof window !== 'undefined' && !options?.silent) {
      window.dispatchEvent(new Event('drive-accounts-updated'));
    }
  } catch (err) {
    console.error('Failed to save multi drive accounts:', err);
  }
}

// Load Multi Drive Settings
export function getMultiDriveSettings(): MultiDriveSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn('Failed to parse multi drive settings:', err);
  }

  return {
    primaryEmail: null,
    autoBackup: true,
    schedule: 'Daily',
    keepLatestOnly: true,
    backupMode: 'both',
    lastBackupSummary: null,
    lastSuccessfulAutoBackup: null,
    nextScheduledBackup: null,
    lastBackupError: null,
    isBackupPending: false,
    retryCount: 0
  };
}

// Save Multi Drive Settings
export function saveMultiDriveSettings(
  settings: MultiDriveSettings,
  options?: { skipServerSync?: boolean }
): void {
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('drive-settings-updated'));
    }
    if (!options?.skipServerSync) {
      persistMultiDriveStateToServer(undefined, settings);
    }
  } catch (err) {
    console.error('Failed to save multi drive settings:', err);
  }
}

function persistMultiDriveStateToServer(
  accountsOverride?: MultiDriveAccount[],
  settingsOverride?: MultiDriveSettings
): void {
  if (typeof fetch === 'undefined') return;
  const accounts = accountsOverride ?? getMultiDriveAccounts();
  const settings = settingsOverride ?? getMultiDriveSettings();
  if (accounts.length === 0 && !settings.primaryEmail) return;

  const safeAccounts = accounts.map((acc) => ({
    email: acc.email,
    accountName: acc.accountName,
    picture: acc.picture,
    folderHierarchy: acc.folderHierarchy || null,
    lastBackupTime: acc.lastBackupTime || null,
    lastSyncTime: acc.lastSyncTime || null,
    addedAt: acc.addedAt,
  }));

  fetch('/api/drive/persistent-account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      accounts: safeAccounts,
      primaryEmail: settings.primaryEmail || safeAccounts[0]?.email || null,
      scheduleSettings: {
        autoBackup: settings.autoBackup,
        schedule: settings.schedule,
        backupMode: settings.backupMode,
        lastSuccessfulAutoBackup: settings.lastSuccessfulAutoBackup || null,
        nextScheduledBackup: settings.nextScheduledBackup || null,
        lastBackupSummary: settings.lastBackupSummary || null,
      },
    }),
  }).catch(() => {});
}

function persistAccountMetadataToServer(account: Pick<MultiDriveAccount, 'email' | 'accountName' | 'picture' | 'folderHierarchy'>): void {
  if (!account?.email || typeof fetch === 'undefined') return;
  persistMultiDriveStateToServer();
}

// Add or update a connected Drive account (permanently Connected until manual logout)
export function addOrUpdateMultiDriveAccount(accountData: {
  user: GoogleDriveUser;
  tokens: GoogleDriveTokens;
  folderHierarchy?: DriveFolderHierarchy | null;
  lastBackupTime?: string | null;
  lastSyncTime?: string | null;
  addedAt?: string;
  skipServerSync?: boolean;
}): MultiDriveAccount {
  const accounts = getMultiDriveAccounts();
  const settings = getMultiDriveSettings();
  const email = accountData.user.email.toLowerCase();
  const nowIso = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

  const existingIdx = accounts.findIndex(a => a.email.toLowerCase() === email);
  const existing = existingIdx >= 0 ? accounts[existingIdx] : null;
  const hasNewToken = Boolean(accountData.tokens?.access_token);
  const resolvedTokens: GoogleDriveTokens = hasNewToken
    ? {
        access_token: accountData.tokens.access_token,
        expires_in: accountData.tokens.expires_in || 3600,
        token_timestamp: accountData.tokens.token_timestamp || Date.now(),
      }
    : (getInMemoryDriveToken(email) || { access_token: '', expires_in: 0, token_timestamp: 0 });

  const newAccount: MultiDriveAccount = {
    id: `drive_${email}`,
    accountName: accountData.user.name || existing?.accountName || accountData.user.email.split('@')[0],
    email: accountData.user.email,
    picture: accountData.user.picture || existing?.picture,
    tokens: resolvedTokens,
    folderHierarchy: accountData.folderHierarchy ?? existing?.folderHierarchy ?? null,
    connectionStatus: 'Connected',
    lastSyncTime: hasNewToken ? nowIso : (accountData.lastSyncTime || existing?.lastSyncTime || nowIso),
    lastBackupTime: accountData.lastBackupTime ?? (existing ? existing.lastBackupTime : null),
    quota: existing ? existing.quota : null,
    errorMessage: null,
    addedAt: accountData.addedAt || (existing ? existing.addedAt : nowIso)
  };

  if (existingIdx >= 0) {
    accounts[existingIdx] = newAccount;
  } else {
    accounts.push(newAccount);
  }

  if (hasNewToken) {
    setInMemoryDriveToken(email, resolvedTokens);
  }

  saveMultiDriveAccounts(accounts);

  // If no primary email is set, or current primary is missing, set this newly connected account as primary
  const currentPrimary = settings.primaryEmail
    ? accounts.find(a => a.email.toLowerCase() === settings.primaryEmail!.toLowerCase())
    : null;
  if (!settings.primaryEmail || !currentPrimary) {
    settings.primaryEmail = accountData.user.email;
    saveMultiDriveSettings(settings, { skipServerSync: Boolean(accountData.skipServerSync) });
  } else if (!accountData.skipServerSync) {
    persistMultiDriveStateToServer(accounts, settings);
  }

  return newAccount;
}

// Sync Persistent Drive Account(s) & Schedule Metadata from Server
export async function syncPersistentDriveAccountFromServer(): Promise<MultiDriveAccount | null> {
  try {
    const res = await fetch('/api/drive/persistent-account', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      const serverAccounts: any[] = Array.isArray(data?.accounts) && data.accounts.length > 0
        ? data.accounts
        : data?.account?.email
          ? [data.account]
          : [];

      for (const sAcc of serverAccounts) {
        if (!sAcc?.email) continue;
        const memToken = getInMemoryDriveToken(sAcc.email);
        addOrUpdateMultiDriveAccount({
          user: {
            name: sAcc.accountName || sAcc.email,
            email: sAcc.email,
            picture: sAcc.picture,
          },
          tokens: memToken || { access_token: '', expires_in: 0, token_timestamp: 0 },
          folderHierarchy: sAcc.folderHierarchy,
          lastBackupTime: sAcc.lastBackupTime || null,
          lastSyncTime: sAcc.lastSyncTime || null,
          addedAt: sAcc.addedAt,
          skipServerSync: true,
        });
      }

      const localSettings = getMultiDriveSettings();
      let settingsChanged = false;
      if (data?.primaryEmail && !localSettings.primaryEmail) {
        localSettings.primaryEmail = data.primaryEmail;
        settingsChanged = true;
      }
      if (data?.scheduleSettings) {
        const srv = data.scheduleSettings;
        const localLast = localSettings.lastSuccessfulAutoBackup
          ? Date.parse(localSettings.lastSuccessfulAutoBackup) || 0
          : 0;
        const srvLast = srv.lastSuccessfulAutoBackup
          ? Date.parse(srv.lastSuccessfulAutoBackup) || 0
          : 0;
        if (srvLast > localLast) {
          localSettings.lastSuccessfulAutoBackup = srv.lastSuccessfulAutoBackup;
          localSettings.nextScheduledBackup = srv.nextScheduledBackup || localSettings.nextScheduledBackup;
          if (srv.lastBackupSummary) {
            localSettings.lastBackupSummary = srv.lastBackupSummary;
          }
          settingsChanged = true;
        }
      }
      if (settingsChanged) {
        saveMultiDriveSettings(localSettings, { skipServerSync: true });
      }
    }
  } catch (err) {
    console.warn('Persistent Drive account fetch notice:', err);
  }
  return getPrimaryDriveAccount();
}

let inFlightRestoreSessionPromise: Promise<MultiDriveAccount | null> | null = null;

function waitForSiblingTabTokens(maxWaitMs: number = 140): Promise<void> {
  if (typeof window === 'undefined' || !driveTokenChannel) {
    return Promise.resolve();
  }
  const primary = getPrimaryDriveAccount();
  if (primary && isTokenStillFresh(getInMemoryDriveToken(primary.email), 30000)) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener('drive-accounts-updated', onUpdated);
      resolve();
    };
    const onUpdated = () => {
      const p = getPrimaryDriveAccount();
      if (p && isTokenStillFresh(getInMemoryDriveToken(p.email), 30000)) {
        finish();
      }
    };
    window.addEventListener('drive-accounts-updated', onUpdated);
    try {
      driveTokenChannel?.postMessage({ type: 'REQUEST_TOKENS' });
    } catch {}
    window.setTimeout(finish, maxWaitMs);
  });
}

export async function tryRestoreLiveTokenSilently(
  email: string,
  options?: { force?: boolean; skipServerRam?: boolean; allowSilentGis?: boolean; skipGisPopup?: boolean }
): Promise<GoogleDriveTokens | null> {
  const emailKey = (email || '').trim().toLowerCase();
  if (!emailKey) return null;

  if (!options?.force) {
    const existingMem = getInMemoryDriveToken(emailKey);
    if (isTokenStillFresh(existingMem, 90000)) {
      return existingMem!;
    }
  }

  const inFlight = inFlightSilentRecoveryByEmail.get(emailKey);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<GoogleDriveTokens | null> => {
    // Step 1: Recover active token from Server RAM session cache (zero popups, instant across reloads/tabs)
    if (!options?.skipServerRam && typeof fetch !== 'undefined') {
      try {
        const res = await fetch(`/api/drive/session-token?email=${encodeURIComponent(emailKey)}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.active && data?.accessToken && Number(data?.expiresIn) > 60) {
            const restored: GoogleDriveTokens = {
              access_token: data.accessToken,
              expires_in: Number(data.expiresIn) || 3500,
              token_timestamp: Date.now(),
            };
            setInMemoryDriveToken(emailKey, restored, false, true);
            return restored;
          }
        }
      } catch {
        // Ignore network error
      }
    }

    // NOTE: Do NOT invoke GIS requestAccessToken({ prompt: 'none' }) automatically here.
    // GIS initTokenClient.requestAccessToken() always opens a browser popup window even with prompt:'none',
    // which causes unwanted Google Auth popups on app reload or background checks.
    // Interactive sign-in/re-auth should only happen when the user explicitly clicks a Drive connect/sync action.

    return null;
  })().finally(() => {
    inFlightSilentRecoveryByEmail.delete(emailKey);
  });

  inFlightSilentRecoveryByEmail.set(emailKey, promise);
  return promise;
}

// Restore persistent Drive account metadata, cross-tab & server RAM tokens seamlessly
export async function restorePersistentDriveSession(_options?: {
  interactiveOnFallback?: boolean;
}): Promise<MultiDriveAccount | null> {
  if (inFlightRestoreSessionPromise) {
    return inFlightRestoreSessionPromise;
  }

  inFlightRestoreSessionPromise = (async (): Promise<MultiDriveAccount | null> => {
    try {
      initDriveTokenBroadcastChannel();
      await waitForSiblingTabTokens(140);
      await syncPersistentDriveAccountFromServer();

      const accounts = getMultiDriveAccounts();
      const primary = getPrimaryDriveAccount();
      if (!primary && accounts.length === 0) {
        return null;
      }

      // First try popup-free server RAM restore so page load never flashes a popup unnecessarily
      if (primary && !isTokenStillFresh(getInMemoryDriveToken(primary.email), 90000)) {
        await tryRestoreLiveTokenSilently(primary.email, { allowSilentGis: false });
      }

      for (const acc of accounts) {
        if (
          acc.email.toLowerCase() !== primary?.email?.toLowerCase() &&
          !isTokenStillFresh(getInMemoryDriveToken(acc.email), 90000)
        ) {
          void tryRestoreLiveTokenSilently(acc.email, { allowSilentGis: false });
        }
      }

      return getPrimaryDriveAccount();
    } catch (err) {
      console.warn('Persistent Drive session restore notice:', err);
      return getPrimaryDriveAccount();
    }
  })().finally(() => {
    inFlightRestoreSessionPromise = null;
  });

  return inFlightRestoreSessionPromise;
}

export function shouldAutoResumeDriveOnGesture(_options?: {
  includeStandbyAnytime?: boolean;
}): boolean {
  // Disabled to prevent unexpected Google Auth popups on page reload or normal app clicks
  return false;
}

export function triggerGestureAutoResumeIfNeeded(_options?: {
  includeStandbyAnytime?: boolean;
  onResumed?: () => void;
}): boolean {
  // Disabled to prevent unexpected Google Auth popups on normal user clicks
  return false;
}

// Remove connected Drive account
export function removeMultiDriveAccount(email: string): void {
  clearInMemoryDriveTokens(email);
  let accounts = getMultiDriveAccounts();
  accounts = accounts.filter(a => a.email.toLowerCase() !== email.toLowerCase());
  saveMultiDriveAccounts(accounts);

  const settings = getMultiDriveSettings();
  if (settings.primaryEmail && settings.primaryEmail.toLowerCase() === email.toLowerCase()) {
    settings.primaryEmail = accounts.length > 0 ? accounts[0].email : null;
    saveMultiDriveSettings(settings);
  }

  // Clear server-side persistent account via explicit, authenticated manual Administrator request
  fetch('/api/drive/persistent-account', {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'X-User-Role': 'Admin',
      'X-Action-Initiator': 'manual_admin',
      'X-Confirm-Delete': 'true'
    },
    body: JSON.stringify({ confirm: true, role: 'Admin', email, initiator: 'manual_admin' })
  }).catch(err => {
    console.warn('Failed to delete persistent account from server:', err);
  });
}

// Full Google Drive account logout & disconnect (revokes token, clears server/memory sessions, removes account)
export async function logoutAndDisconnectDriveAccount(email: string): Promise<void> {
  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail) return;

  const memToken = getInMemoryDriveToken(normalizedEmail);
  clearSilentRefreshCooldown(normalizedEmail);
  removeMultiDriveAccount(email);

  if (typeof fetch !== 'undefined') {
    fetch(`/api/drive/session-token?email=${encodeURIComponent(normalizedEmail)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizedEmail }),
    }).catch(() => {});
  }

  const remainingAccounts = getMultiDriveAccounts();
  if (remainingAccounts.length === 0) {
    const settings = getMultiDriveSettings();
    settings.primaryEmail = null;
    settings.isBackupPending = false;
    settings.lastBackupError = null;
    settings.retryCount = 0;
    saveMultiDriveSettings(settings);
  }

  await logoutGoogleAccount(memToken?.access_token, email);
}

// Set primary backup drive
export function setPrimaryDriveEmail(email: string): void {
  const settings = getMultiDriveSettings();
  settings.primaryEmail = email;
  saveMultiDriveSettings(settings);
}

// Get current Primary Account object
export function getPrimaryDriveAccount(): MultiDriveAccount | null {
  const accounts = getMultiDriveAccounts();
  const settings = getMultiDriveSettings();

  if (!settings.primaryEmail && accounts.length > 0) {
    return accounts[0];
  }

  if (settings.primaryEmail) {
    const found = accounts.find(a => a.email.toLowerCase() === settings.primaryEmail!.toLowerCase());
    if (found) return found;
  }

  return accounts.length > 0 ? accounts[0] : null;
}

// Ensure Valid Access Token for Account (silently restores from server RAM / GIS before requiring interactive auth)
export async function ensureValidAccessTokenForAccount(
  account: MultiDriveAccount,
  options?: {
    allowSilentRefresh?: boolean;
    interactiveOnFailure?: boolean;
    forceRefresh?: boolean;
  }
): Promise<{ accessToken: string; updatedAccount: MultiDriveAccount }> {
  const allowSilentRefresh = options?.allowSilentRefresh !== false;
  const interactiveOnFailure = Boolean(options?.interactiveOnFailure);
  const forceRefresh = Boolean(options?.forceRefresh);

  const memTokens = getInMemoryDriveToken(account.email);
  const candidateTokens = memTokens?.access_token ? memTokens : account.tokens;

  if (!forceRefresh && isTokenStillFresh(candidateTokens, 90000)) {
    return {
      accessToken: candidateTokens!.access_token,
      updatedAccount: { ...account, tokens: candidateTokens!, connectionStatus: 'Connected' },
    };
  }

  // Wait briefly in case a sibling tab holds a valid in-memory token
  if (!forceRefresh) {
    await waitForSiblingTabTokens(120);
    const siblingTokens = getInMemoryDriveToken(account.email);
    if (isTokenStillFresh(siblingTokens, 60000)) {
      return {
        accessToken: siblingTokens!.access_token,
        updatedAccount: { ...account, tokens: siblingTokens!, connectionStatus: 'Connected' },
      };
    }
  }

  // Attempt popup-free silent recovery via Server RAM session cache only (never trigger automatic GIS popup)
  if (allowSilentRefresh) {
    const silentTokens = await tryRestoreLiveTokenSilently(account.email, {
      force: forceRefresh,
      skipServerRam: forceRefresh,
      allowSilentGis: false,
    });
    if (silentTokens && isTokenStillFresh(silentTokens, 30000)) {
      return {
        accessToken: silentTokens.access_token,
        updatedAccount: { ...account, tokens: silentTokens, connectionStatus: 'Connected' },
      };
    }
  }

  // Seamlessly renew authorization using account hint when user initiates an action
  if (interactiveOnFailure) {
    const resumeRes = await reconnectGoogleAccount(account.email);
    if (resumeRes.success && resumeRes.accessToken) {
      const refreshedTokens: GoogleDriveTokens = {
        access_token: resumeRes.accessToken,
        expires_in: resumeRes.expiresIn || 3600,
        token_timestamp: Date.now(),
      };
      const updatedAccount = addOrUpdateMultiDriveAccount({
        user: {
          name: resumeRes.user?.displayName || account.accountName,
          email: resumeRes.user?.email || account.email,
          picture: resumeRes.user?.photoURL || account.picture,
        },
        tokens: refreshedTokens,
        folderHierarchy: account.folderHierarchy,
      });
      return { accessToken: refreshedTokens.access_token, updatedAccount };
    }
    throw new Error(resumeRes.errorMessage || `Could not refresh Google Drive access for ${account.email}.`);
  }

  if (forceRefresh) {
    clearInMemoryDriveTokens(account.email);
  }
  throw new Error(`TOKEN_REFRESH_DEFERRED:${account.email}`);
}

async function fetchDriveWithAutoRefresh(
  url: string,
  account: MultiDriveAccount,
  body: any,
  interactiveOnFailure: boolean = false
): Promise<{ res: Response; data: any; accessToken: string }> {
  const { accessToken } = await ensureValidAccessTokenForAccount(account, {
    allowSilentRefresh: true,
    interactiveOnFailure,
  });

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));

  if (res.status === 401 || data?.authExpired) {
    clearInMemoryDriveTokens(account.email);
    const refreshed = await ensureValidAccessTokenForAccount(account, {
      allowSilentRefresh: true,
      interactiveOnFailure,
      forceRefresh: true,
    });
    const retryRes = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${refreshed.accessToken}`,
      },
      body: JSON.stringify(body),
    });
    const retryData = await retryRes.json().catch(() => ({}));
    return { res: retryRes, data: retryData, accessToken: refreshed.accessToken };
  }

  return { res, data, accessToken };
}

export function invalidateFolderHierarchyForAccount(email: string): void {
  const accounts = getMultiDriveAccounts();
  const idx = accounts.findIndex(a => a.email.toLowerCase() === email.toLowerCase());
  if (idx >= 0) {
    accounts[idx].folderHierarchy = null;
    saveMultiDriveAccounts(accounts, { silent: true });
    persistAccountMetadataToServer(accounts[idx]);
  }
}

// Ensure Folder Hierarchy for Account
export async function ensureFolderHierarchyForAccount(
  account: MultiDriveAccount,
  interactiveOnFailure: boolean = false,
  forceRefresh: boolean = false
): Promise<DriveFolderHierarchy> {
  const { updatedAccount } = await ensureValidAccessTokenForAccount(account, {
    allowSilentRefresh: true,
    interactiveOnFailure,
  });

  const requiredKeys = ['Backup', 'Database', 'Database_Backup', 'PDF', 'Restore_Backup', 'TC', 'Excel_Backup', 'CSV_Backup'];
  const hasAllFolders = !forceRefresh &&
    updatedAccount.folderHierarchy && 
    updatedAccount.folderHierarchy.subFolders &&
    requiredKeys.every(key => updatedAccount.folderHierarchy?.subFolders?.[key]);

  if (hasAllFolders) {
    return updatedAccount.folderHierarchy!;
  }

  const { res, data } = await fetchDriveWithAutoRefresh('/api/drive/init-folders', updatedAccount, {}, interactiveOnFailure);
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Failed to initialize folder structure on Google Drive.');
  }

  const folderHierarchy: DriveFolderHierarchy = data.folderHierarchy;
  const accounts = getMultiDriveAccounts();
  const idx = accounts.findIndex(a => a.email.toLowerCase() === account.email.toLowerCase());
  if (idx >= 0) {
    accounts[idx].folderHierarchy = folderHierarchy;
    saveMultiDriveAccounts(accounts, { silent: true });
    persistAccountMetadataToServer(accounts[idx]);
  }

  return folderHierarchy;
}

// Fetch Quota for Account
export async function fetchQuotaForAccount(email: string, interactiveOnFailure: boolean = false): Promise<DriveQuota | null> {
  const accounts = getMultiDriveAccounts();
  const account = accounts.find(a => a.email.toLowerCase() === email.toLowerCase());
  if (!account) return null;

  try {
    const { res, data } = await fetchDriveWithAutoRefresh('/api/drive/about', account, {}, interactiveOnFailure);
    if (!res.ok) return null;

    if (data.storageQuota) {
      const quota: DriveQuota = {
        limit: data.storageQuota.limit,
        usage: data.storageQuota.usage,
        usageInDrive: data.storageQuota.usageInDrive
      };

      const updatedAccounts = getMultiDriveAccounts();
      const idx = updatedAccounts.findIndex(a => a.email.toLowerCase() === email.toLowerCase());
      if (idx >= 0) {
        const prevQuota = updatedAccounts[idx].quota;
        const quotaChanged =
          !prevQuota ||
          prevQuota.limit !== quota.limit ||
          prevQuota.usage !== quota.usage ||
          prevQuota.usageInDrive !== quota.usageInDrive;
        if (quotaChanged) {
          updatedAccounts[idx].quota = quota;
          // Save silently so quota refresh never triggers a 'drive-accounts-updated' backup-list reload loop
          saveMultiDriveAccounts(updatedAccounts, { silent: true });
        }
      }
      return quota;
    }
  } catch (err) {
    console.warn(`Failed to fetch quota for ${email}:`, err);
  }

  return null;
}

// Upload file directly to any of the subfolders in Primary Drive
export async function uploadFileToDriveFolder(
  folderKey: 'Backup' | 'Database' | 'Database_Backup' | 'PDF' | 'Restore_Backup' | 'TC' | 'Excel_Backup' | 'CSV_Backup',
  fileName: string,
  content: string,
  mimeType: string = 'application/json',
  accountEmail?: string,
  isBase64: boolean = false,
  interactiveOnFailure: boolean = false
): Promise<{ success: boolean; fileId?: string; error?: string }> {
  const primaryEmail = accountEmail || getMultiDriveSettings().primaryEmail;
  const accounts = getMultiDriveAccounts();
  const account = accounts.find(a => a.email.toLowerCase() === (primaryEmail || '').toLowerCase()) || accounts[0];

  if (!account) {
    return { success: false, error: 'Google Drive account is not connected.' };
  }

  try {
    const hierarchy = await ensureFolderHierarchyForAccount(account, interactiveOnFailure);
    const targetFolderId = hierarchy.subFolders[folderKey] || hierarchy.masterFolderId;

    const { res: uploadRes, data } = await fetchDriveWithAutoRefresh(
      '/api/drive/upload',
      account,
      {
        fileName,
        content,
        folderId: targetFolderId,
        mimeType,
        isBase64,
      },
      interactiveOnFailure
    );

    if (!uploadRes.ok || !data.success) {
      throw new Error(data.error || `Failed to upload ${fileName} to Google Drive.`);
    }

    return { success: true, fileId: data.file?.id };
  } catch (err: any) {
    console.error(`Upload to Drive folder [${folderKey}] failed:`, err);
    return { success: false, error: err.message };
  }
}

// Upload Multi-Format Backup (Database, Excel, CSV) to Primary Drive
export async function uploadMultiFormatBackup(
  accountEmail: string,
  studentsList: any[],
  customDatabaseJson?: string,
  interactiveOnFailure: boolean = false
): Promise<{
  success: boolean;
  databaseUploaded: boolean;
  excelUploaded: boolean;
  csvUploaded: boolean;
  error?: string;
}> {
  const accounts = getMultiDriveAccounts();
  const account = accounts.find(a => a.email.toLowerCase() === accountEmail.toLowerCase());
  if (!account) {
    return { success: false, databaseUploaded: false, excelUploaded: false, csvUploaded: false, error: 'Target Google Drive account is not connected.' };
  }

  // RULE 7: Google Drive Sync must never propagate an empty database automatically.
  if (!studentsList || studentsList.length === 0) {
    console.warn('[DRIVE SYNC PROTECTION] Prevented automatic sync of empty student database (0 records) to Google Drive.');
    return {
      success: false,
      databaseUploaded: false,
      excelUploaded: false,
      csvUploaded: false,
      error: 'Google Drive Sync Protection: Prevented automatic backup of empty student database (0 records).'
    };
  }

  try {
    const { updatedAccount } = await ensureValidAccessTokenForAccount(account, {
      allowSilentRefresh: true,
      interactiveOnFailure,
    });
    let hierarchy = await ensureFolderHierarchyForAccount(updatedAccount, interactiveOnFailure);

    const uploadToSubFolder = async (
      folderKey: 'Backup' | 'Database' | 'Database_Backup' | 'Excel_Backup' | 'CSV_Backup',
      fileName: string,
      content: string,
      mimeType: string,
      isBase64: boolean = false
    ): Promise<{ ok: boolean; error?: string }> => {
      const targetId = hierarchy.subFolders[folderKey] || hierarchy.masterFolderId;
      let { res, data } = await fetchDriveWithAutoRefresh(
        '/api/drive/upload',
        updatedAccount,
        { fileName, content, folderId: targetId, mimeType, isBase64 },
        interactiveOnFailure
      );

      // If cached folderId was deleted/trashed on Google Drive (404), re-verify folders and retry once
      if (res.status === 404 || String(data?.error || '').toLowerCase().includes('file not found')) {
        invalidateFolderHierarchyForAccount(account.email);
        hierarchy = await ensureFolderHierarchyForAccount(updatedAccount, interactiveOnFailure, true);
        const refreshedFolderId = hierarchy.subFolders[folderKey] || hierarchy.masterFolderId;
        const retry = await fetchDriveWithAutoRefresh(
          '/api/drive/upload',
          updatedAccount,
          { fileName, content, folderId: refreshedFolderId, mimeType, isBase64 },
          interactiveOnFailure
        );
        res = retry.res;
        data = retry.data;
      }

      return {
        ok: Boolean(res.ok && data?.success),
        error: data?.error,
      };
    };

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10); // YYYY-MM-DD
    const timeFormatted = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).replace(/ /g, '-').replace(/:/g, '-');
    const timestampDbName = `Student_DB_${dateStr}_${timeFormatted}.json`; // e.g. Student_DB_2026-07-28_06-30-PM.json
    const nowIso = now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

    let backupSuccess = false;
    let databaseSuccess = false;
    let versionedDbSuccess = false;
    const uploadErrors: string[] = [];

    // LocalStorage Data Dump
    const dbDump: Record<string, any> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('school_') || key.startsWith('model_school_') || key.startsWith('tc_'))) {
        dbDump[key] = localStorage.getItem(key);
      }
    }

    const fullBackupContent = customDatabaseJson || JSON.stringify({
      app: 'Model_School_Dhar',
      version: '1.0.2',
      exportedAt: now.toISOString(),
      studentCount: studentsList.length,
      data: dbDump
    }, null, 2);

    const studentDbContent = JSON.stringify({
      app: 'Model_School_Dhar',
      type: 'Student_Database_Export',
      exportDate: dateStr,
      studentCount: studentsList.length,
      students: studentsList
    }, null, 2);

    // 1. Upload to Backup/ Folder (Complete Application System Snapshot)
    const backupUpload = await uploadToSubFolder(
      'Backup',
      `Model_School_Dhar_Full_Backup_${dateStr}.json`,
      fullBackupContent,
      'application/json'
    );
    backupSuccess = backupUpload.ok;
    if (!backupUpload.ok && backupUpload.error) uploadErrors.push(`Backup: ${backupUpload.error}`);

    // 2. Upload to Database/ Folder (Student Database Export Dump)
    const dbUpload = await uploadToSubFolder(
      'Database',
      `Student_Database_Export_${dateStr}.json`,
      studentDbContent,
      'application/json'
    );
    databaseSuccess = dbUpload.ok;
    if (!dbUpload.ok && dbUpload.error) uploadErrors.push(`Database: ${dbUpload.error}`);

    // 3. Upload to Database_Backup/ Folder (Version-wise timestamped database copy)
    const versionedUpload = await uploadToSubFolder(
      'Database_Backup',
      timestampDbName,
      studentDbContent,
      'application/json'
    );
    versionedDbSuccess = versionedUpload.ok;
    if (!versionedUpload.ok && versionedUpload.error) uploadErrors.push(`Database_Backup: ${versionedUpload.error}`);

    // 4. Generate & Upload Excel file to Excel_Backup/ folder
    let excelSuccess = false;
    try {
      const EXPORT_REGISTER_HEADERS = [
        'Student Name', 'Father Name', 'Mother Name', 'Class', 'Section', 'Roll Number',
        'Date of Birth', 'Gender', 'Admission Date', 'Mobile Number', 'Address', 'Samagra ID',
        'PEN Number', 'APAAR ID', 'Religion', 'Category/Caste', 'Sub-Caste', 'Last Class Studied',
        'Last Class Year', 'Last Class Result', 'TC Issue Date', 'Remarks'
      ];

      const formatDateToDDMMYYYY = (dateStr: string) => {
        if (!dateStr) return '';
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        return dateStr;
      };

      const getStudentExportRow = (s: any) => [
        s.studentName || '',
        s.fatherName || '',
        s.motherName || '',
        s.className || '',
        s.section || '',
        s.rollNumber || '',
        s.dob ? formatDateToDDMMYYYY(s.dob) : '',
        s.gender || '',
        s.admissionDate ? formatDateToDDMMYYYY(s.admissionDate) : '',
        s.mobile || '',
        s.address || '',
        s.samagraId || '',
        s.penNumber || '',
        s.apaarId || '',
        s.religion || '',
        s.caste || '',
        s.subCaste || '',
        s.lastClassStudy || '',
        s.lastClassYear || '',
        s.lastClassResult || '',
        s.tcIssueDate || '',
        s.remarks || ''
      ];

      const wsData = studentsList.map(s => getStudentExportRow(s));
      const ws = XLSX.utils.aoa_to_sheet([EXPORT_REGISTER_HEADERS, ...wsData]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Students');
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });

      const excelUpload = await uploadToSubFolder(
        'Excel_Backup',
        `Student_Register_Excel_${dateStr}.xlsx`,
        wbout,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        true
      );
      excelSuccess = excelUpload.ok;
      if (!excelUpload.ok && excelUpload.error) uploadErrors.push(`Excel_Backup: ${excelUpload.error}`);
    } catch (excelErr) {
      console.error('Failed to generate/upload Excel backup to Google Drive:', excelErr);
    }

    // 5. Generate & Upload CSV file to CSV_Backup/ folder
    let csvSuccess = false;
    try {
      const EXPORT_REGISTER_HEADERS = [
        'Student Name', 'Father Name', 'Mother Name', 'Class', 'Section', 'Roll Number',
        'Date of Birth', 'Gender', 'Admission Date', 'Mobile Number', 'Address', 'Samagra ID',
        'PEN Number', 'APAAR ID', 'Religion', 'Category/Caste', 'Sub-Caste', 'Last Class Studied',
        'Last Class Year', 'Last Class Result', 'TC Issue Date', 'Remarks'
      ];

      const formatDateToDDMMYYYY = (dateStr: string) => {
        if (!dateStr) return '';
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        return dateStr;
      };

      const getStudentExportRow = (s: any) => [
        s.studentName || '',
        s.fatherName || '',
        s.motherName || '',
        s.className || '',
        s.section || '',
        s.rollNumber || '',
        s.dob ? formatDateToDDMMYYYY(s.dob) : '',
        s.gender || '',
        s.admissionDate ? formatDateToDDMMYYYY(s.admissionDate) : '',
        s.mobile || '',
        s.address || '',
        s.samagraId || '',
        s.penNumber || '',
        s.apaarId || '',
        s.religion || '',
        s.caste || '',
        s.subCaste || '',
        s.lastClassStudy || '',
        s.lastClassYear || '',
        s.lastClassResult || '',
        s.tcIssueDate || '',
        s.remarks || ''
      ];

      const csvData = studentsList.map(s => {
        const rowObj: Record<string, string> = {};
        const rowVals = getStudentExportRow(s);
        EXPORT_REGISTER_HEADERS.forEach((h, idx) => {
          rowObj[h] = rowVals[idx];
        });
        return rowObj;
      });
      const csvString = Papa.unparse(csvData);

      const csvUpload = await uploadToSubFolder(
        'CSV_Backup',
        `Student_Register_CSV_${dateStr}.csv`,
        csvString,
        'text/csv'
      );
      csvSuccess = csvUpload.ok;
      if (!csvUpload.ok && csvUpload.error) uploadErrors.push(`CSV_Backup: ${csvUpload.error}`);
    } catch (csvErr) {
      console.error('Failed to generate/upload CSV backup to Google Drive:', csvErr);
    }

    // Update account & settings status
    const updatedAccounts = getMultiDriveAccounts();
    const idx = updatedAccounts.findIndex(a => a.email.toLowerCase() === accountEmail.toLowerCase());
    if (idx >= 0) {
      updatedAccounts[idx].lastBackupTime = nowIso;
      updatedAccounts[idx].lastSyncTime = nowIso;
      updatedAccounts[idx].connectionStatus = 'Connected';
      saveMultiDriveAccounts(updatedAccounts);
    }

    const settings = getMultiDriveSettings();
    settings.lastBackupSummary = {
      timestamp: nowIso,
      databaseUploaded: databaseSuccess,
      excelUploaded: excelSuccess,
      csvUploaded: csvSuccess,
      primaryDriveEmail: accountEmail
    };

    if (backupSuccess || databaseSuccess || versionedDbSuccess || excelSuccess || csvSuccess) {
      settings.lastSuccessfulAutoBackup = now.toISOString();
      settings.isBackupPending = false;
      settings.lastBackupError = null;
      settings.retryCount = 0;

      const nextTs = calculateNextScheduledBackup(settings);
      if (settings.autoBackup && settings.schedule !== 'Manual' && nextTs > 0) {
        settings.nextScheduledBackup = new Date(nextTs).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
      } else {
        settings.nextScheduledBackup = null;
      }

      void triggerAutomaticBackup();
    }
    saveMultiDriveSettings(settings);

    return {
      success: backupSuccess || databaseSuccess || versionedDbSuccess || excelSuccess || csvSuccess,
      databaseUploaded: databaseSuccess || versionedDbSuccess,
      excelUploaded: excelSuccess,
      csvUploaded: csvSuccess,
      error: uploadErrors.length > 0 ? uploadErrors.join(' | ') : undefined
    };
  } catch (err: any) {
    console.error(`Backup upload failed for ${accountEmail}:`, err);
    return {
      success: false,
      databaseUploaded: false,
      excelUploaded: false,
      csvUploaded: false,
      error: err.message
    };
  }
}

// List Drive Backups for Account & Subfolder
export async function listDriveBackupsForAccount(
  accountEmail: string,
  subFolderKey: string = 'Database_Backup',
  interactiveOnFailure: boolean = false
): Promise<{ success: boolean; files?: DriveBackupFile[]; error?: string }> {
  const accounts = getMultiDriveAccounts();
  const account = accounts.find(a => a.email.toLowerCase() === accountEmail.toLowerCase());
  if (!account) {
    return { success: false, error: 'Drive account not found.' };
  }

  try {
    let hierarchy = await ensureFolderHierarchyForAccount(account, interactiveOnFailure);
    let folderId = hierarchy.subFolders[subFolderKey] || hierarchy.subFolders['Database'] || hierarchy.masterFolderId;

    let { res, data } = await fetchDriveWithAutoRefresh(
      '/api/drive/list-backups',
      account,
      { folderId },
      interactiveOnFailure
    );

    // If cached folderId was deleted/stale on Google Drive (404), re-verify folders and retry once
    if (res.status === 404 || String(data?.error || '').toLowerCase().includes('file not found')) {
      invalidateFolderHierarchyForAccount(account.email);
      hierarchy = await ensureFolderHierarchyForAccount(account, interactiveOnFailure, true);
      folderId = hierarchy.subFolders[subFolderKey] || hierarchy.subFolders['Database'] || hierarchy.masterFolderId;
      const retry = await fetchDriveWithAutoRefresh(
        '/api/drive/list-backups',
        account,
        { folderId },
        interactiveOnFailure
      );
      res = retry.res;
      data = retry.data;
    }

    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to list backups');
    }

    const filesList: DriveBackupFile[] = data.files || [];
    setCachedDriveBackups(account.email, subFolderKey, filesList);
    return { success: true, files: filesList };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// Download Backup File from Account
export async function downloadDriveBackupFile(
  accountEmail: string,
  fileId: string,
  interactiveOnFailure: boolean = false
): Promise<{ success: boolean; content?: string; error?: string }> {
  const accounts = getMultiDriveAccounts();
  const account = accounts.find(a => a.email.toLowerCase() === accountEmail.toLowerCase());
  if (!account) {
    return { success: false, error: 'Drive account not found.' };
  }

  try {
    const { res, data } = await fetchDriveWithAutoRefresh(
      '/api/drive/download',
      account,
      { fileId },
      interactiveOnFailure
    );

    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to download backup file');
    }

    return { success: true, content: data.content };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// Delete Backup File from Account
export async function deleteDriveBackupFile(
  accountEmail: string,
  fileId: string,
  interactiveOnFailure: boolean = false
): Promise<{ success: boolean; error?: string }> {
  const accounts = getMultiDriveAccounts();
  const account = accounts.find(a => a.email.toLowerCase() === accountEmail.toLowerCase());
  if (!account) {
    return { success: false, error: 'Drive account not found.' };
  }

  try {
    const { res, data } = await fetchDriveWithAutoRefresh(
      '/api/drive/delete',
      account,
      { fileId },
      interactiveOnFailure
    );

    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to delete backup file');
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// Helper to generate CSV content from student list
export function generateCsvContentFromStudents(students: any[]): string {
  const headers = [
    'Student Name', 'Father Name', 'Mother Name', 'Admission Date', 
    'Class', 'Section', 'Roll Number', 'DOB', 'Gender', 
    'Mobile Number', 'Address', 'Samagra ID', 'PEN Number', 
    'APAAR ID', 'TC Issue Date', 'Remarks'
  ];

  const escapeCsv = (str: any) => {
    if (str === null || str === undefined) return '""';
    const cleanStr = String(str).replace(/"/g, '""');
    return `"${cleanStr}"`;
  };

  const rows = (students || []).map(s => [
    s.studentName || s.name || '',
    s.fatherName || '',
    s.motherName || '',
    s.admissionDate || '',
    s.class || s.studentClass || '',
    s.section || '',
    s.rollNumber || s.rollNo || '',
    s.dob || '',
    s.gender || '',
    s.mobileNumber || s.mobile || '',
    s.address || '',
    s.samagraId || '',
    s.penNumber || s.penNo || '',
    s.apaarId || '',
    s.tcIssueDate || '',
    s.remarks || ''
  ].map(escapeCsv).join(','));

  return [headers.join(','), ...rows].join('\n');
}

// Utility: Format bytes
export function formatBytes(bytes?: number | string): string {
  if (!bytes) return '0 B';
  const num = typeof bytes === 'string' ? parseInt(bytes, 10) : bytes;
  if (isNaN(num) || num === 0) return '0 B';

  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(num) / Math.log(k));

  return parseFloat((num / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// ==========================================
// AUTOMATIC BACKUP SCHEDULING & EXECUTION ENGINE
// ==========================================

export function getIntervalMs(schedule: 'Daily' | 'Weekly' | 'Monthly' | 'Manual'): number {
  switch (schedule) {
    case 'Daily':
      return 24 * 60 * 60 * 1000;
    case 'Weekly':
      return 7 * 24 * 60 * 60 * 1000;
    case 'Monthly':
      return 30 * 24 * 60 * 60 * 1000;
    default:
      return 0;
  }
}

export function parseLocalTimeString(timeStr: string): number {
  if (!timeStr) return 0;
  let parsed = Date.parse(timeStr);
  if (!isNaN(parsed)) return parsed;

  try {
    const cleanStr = timeStr.trim();
    const parts = cleanStr.split(/[\s,]+/);
    if (parts.length > 0) {
      const dateStr = parts[0];
      const dateParts = dateStr.split(/[-/]/);
      if (dateParts.length === 3) {
        let d = 1, m = 0, y = 1970;
        if (dateParts[0].length === 4) {
          y = parseInt(dateParts[0], 10);
          m = parseInt(dateParts[1], 10) - 1;
          d = parseInt(dateParts[2], 10);
        } else {
          d = parseInt(dateParts[0], 10);
          m = parseInt(dateParts[1], 10) - 1;
          y = parseInt(dateParts[2], 10);
        }
        
        let hh = 0, mm = 0, ss = 0;
        if (parts.length > 1) {
          const timeParts = parts[1].split(':');
          if (timeParts.length >= 2) {
            hh = parseInt(timeParts[0], 10);
            mm = parseInt(timeParts[1], 10);
            if (timeParts.length >= 3) {
              ss = parseInt(timeParts[2], 10);
            }
            const isPM = cleanStr.toLowerCase().includes('pm');
            const isAM = cleanStr.toLowerCase().includes('am');
            if (isPM && hh < 12) hh += 12;
            if (isAM && hh === 12) hh = 0;
          }
        }
        
        const dateObj = new Date(y, m, d, hh, mm, ss);
        if (!isNaN(dateObj.getTime())) {
          return dateObj.getTime();
        }
      }
    }
  } catch (err) {
    console.warn('Failed parsing local time string:', timeStr, err);
  }
  return 0;
}

export function getIstDateKey(dateInput: Date | number): string {
  try {
    const d = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    const d = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
    return d.toISOString().slice(0, 10);
  }
}

function getLastBackupTimestampMs(settings: MultiDriveSettings): number {
  let lastTime = 0;
  if (settings.lastSuccessfulAutoBackup) {
    lastTime = Date.parse(settings.lastSuccessfulAutoBackup);
    if (!lastTime || isNaN(lastTime)) {
      lastTime = parseLocalTimeString(settings.lastSuccessfulAutoBackup);
    }
  }
  if ((!lastTime || isNaN(lastTime)) && settings.lastBackupSummary?.timestamp) {
    lastTime = parseLocalTimeString(settings.lastBackupSummary.timestamp);
  }
  return lastTime && !isNaN(lastTime) ? lastTime : 0;
}

function getNextIstCalendarDayStartMs(nowMs: number = Date.now()): number {
  // Compute next calendar day at 00:00:00 IST (UTC+05:30)
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(nowMs + istOffsetMs);
  const nextUtcMidnight = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return nextUtcMidnight - istOffsetMs;
}

export function isScheduledBackupDue(settings: MultiDriveSettings, nowMs: number = Date.now()): boolean {
  if (!settings.autoBackup || settings.schedule === 'Manual') {
    return false;
  }

  const lastTime = getLastBackupTimestampMs(settings);
  if (!lastTime) {
    return true;
  }

  if (settings.schedule === 'Daily') {
    // Daily schedule automatically syncs once every calendar day (IST) or whenever 24h have elapsed
    const todayKey = getIstDateKey(nowMs);
    const lastDayKey = getIstDateKey(lastTime);
    if (todayKey !== lastDayKey) {
      return true;
    }
    return nowMs - lastTime >= getIntervalMs('Daily');
  }

  const interval = getIntervalMs(settings.schedule);
  return interval > 0 && nowMs >= lastTime + interval;
}

export function calculateNextScheduledBackup(settings: MultiDriveSettings): number {
  if (!settings.autoBackup || settings.schedule === 'Manual') {
    return 0;
  }
  const now = Date.now();
  const lastTime = getLastBackupTimestampMs(settings);
  if (!lastTime) {
    return now;
  }

  if (settings.schedule === 'Daily') {
    const todayKey = getIstDateKey(now);
    const lastDayKey = getIstDateKey(lastTime);
    if (todayKey !== lastDayKey) {
      return now;
    }
    return getNextIstCalendarDayStartMs(now);
  }

  const interval = getIntervalMs(settings.schedule);
  return lastTime + interval;
}

let isBackupInProgress = false;
let schedulerStudentsList: any[] = [];
let schedulerStatusListeners: ((msg: string, type: 'success' | 'error' | 'info') => void)[] = [];
let activeSchedulerTimer: any = null;
let wakeListenerCleanup: (() => void) | null = null;
let pendingGestureAutoBackupCleanup: (() => void) | null = null;
let lastDeferredAutoBackupRetryAt = 0;

function disarmPendingGestureAutoBackup() {
  if (pendingGestureAutoBackupCleanup) {
    pendingGestureAutoBackupCleanup();
    pendingGestureAutoBackupCleanup = null;
  }
}

export function setSchedulerStudents(students: any[]) {
  const prevCount = schedulerStudentsList.length;
  schedulerStudentsList = Array.isArray(students) ? students : [];
  // As soon as student records finish loading, immediately check if a Daily/scheduled backup is due
  if (schedulerStudentsList.length > 0 && prevCount === 0) {
    setTimeout(() => {
      void checkAndRunScheduledBackup();
    }, 450);
  }
}

export function addSchedulerStatusListener(cb: (msg: string, type: 'success' | 'error' | 'info') => void) {
  schedulerStatusListeners.push(cb);
  return () => {
    schedulerStatusListeners = schedulerStatusListeners.filter(x => x !== cb);
  };
}

function notifyStatus(msg: string, type: 'success' | 'error' | 'info') {
  schedulerStatusListeners.forEach(cb => {
    try {
      cb(msg, type);
    } catch (e) {
      console.error('Error in status listener:', e);
    }
  });
}

export async function checkAndRunScheduledBackup() {
  if (isBackupInProgress) return;

  const settings = getMultiDriveSettings();
  if (!settings.autoBackup || settings.schedule === 'Manual') {
    if (settings.nextScheduledBackup || settings.isBackupPending) {
      settings.nextScheduledBackup = null;
      settings.isBackupPending = false;
      saveMultiDriveSettings(settings);
    }
    disarmPendingGestureAutoBackup();
    return;
  }

  const backupMode = settings.backupMode || 'both';
  const primaryAccount = getPrimaryDriveAccount();
  const dueNow = isScheduledBackupDue(settings);
  const nextScheduledTime = calculateNextScheduledBackup(settings);
  const formattedNext = nextScheduledTime
    ? new Date(nextScheduledTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
    : null;

  if (!dueNow) {
    disarmPendingGestureAutoBackup();
    if (
      settings.nextScheduledBackup !== formattedNext ||
      settings.isBackupPending ||
      settings.lastBackupError
    ) {
      settings.nextScheduledBackup = formattedNext;
      settings.isBackupPending = false;
      settings.lastBackupError = null;
      settings.retryCount = 0;
      saveMultiDriveSettings(settings);
    }
    // Ensure local master backup snapshot exists if DB has records and local backup is active
    if (
      (backupMode === 'local' || backupMode === 'both') &&
      Array.isArray(schedulerStudentsList) &&
      schedulerStudentsList.length > 0 &&
      (typeof sessionStorage === 'undefined' || sessionStorage.getItem('sms_manual_backup_deleted') !== 'true')
    ) {
      try {
        const existingLocalCount = await db.backups.count();
        if (existingLocalCount === 0) {
          await triggerAutomaticBackup();
        }
      } catch {}
    }
    return;
  }

  // Sync Protection: Wait gracefully if student records haven't loaded yet or DB is empty (0 records)
  if (!Array.isArray(schedulerStudentsList) || schedulerStudentsList.length === 0) {
    let changed = false;
    if (settings.nextScheduledBackup !== formattedNext) {
      settings.nextScheduledBackup = formattedNext;
      changed = true;
    }
    if (
      settings.lastBackupError &&
      settings.lastBackupError.includes('empty student database')
    ) {
      settings.lastBackupError = null;
      settings.retryCount = 0;
      changed = true;
    }
    if (changed) {
      saveMultiDriveSettings(settings);
    }
    return;
  }

  // Drive-only mode without a connected Google Drive account
  if (backupMode === 'drive' && !primaryAccount) {
    if (
      !settings.isBackupPending ||
      settings.lastBackupError !== 'Google Drive not connected' ||
      settings.nextScheduledBackup !== formattedNext
    ) {
      settings.isBackupPending = true;
      settings.lastBackupError = 'Google Drive not connected';
      settings.nextScheduledBackup = formattedNext;
      saveMultiDriveSettings(settings);
    }
    return;
  }

  // Respect brief backoff only in drive-only mode when no popup-free token was available
  if (
    backupMode === 'drive' &&
    primaryAccount &&
    !isTokenStillFresh(getInMemoryDriveToken(primaryAccount.email), 60000) &&
    lastDeferredAutoBackupRetryAt > 0 &&
    Date.now() - lastDeferredAutoBackupRetryAt < 30 * 1000
  ) {
    return;
  }

  isBackupInProgress = true;
  try {
    let localSnapshotSaved = 0;

    // For 'local' or 'both' mode, always create/update the local automatic master backup snapshot
    if (backupMode === 'local' || backupMode === 'both') {
      localSnapshotSaved = await triggerAutomaticBackup();
    }

    if (backupMode === 'local') {
      if (localSnapshotSaved > 0) {
        const freshSettings = getMultiDriveSettings();
        const nowTime = new Date();
        const formattedNow = nowTime.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
        freshSettings.lastSuccessfulAutoBackup = nowTime.toISOString();
        freshSettings.lastBackupSummary = {
          ...(freshSettings.lastBackupSummary || {
            databaseUploaded: false,
            excelUploaded: false,
            csvUploaded: false,
            primaryDriveEmail: primaryAccount?.email || freshSettings.primaryEmail || ''
          }),
          timestamp: formattedNow
        };
        freshSettings.isBackupPending = false;
        freshSettings.lastBackupError = null;
        freshSettings.retryCount = 0;

        const nextScheduled = calculateNextScheduledBackup(freshSettings);
        freshSettings.nextScheduledBackup = nextScheduled
          ? new Date(nextScheduled).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
          : null;

        saveMultiDriveSettings(freshSettings);
        notifyStatus(`✅ Automatic ${freshSettings.schedule} local backup snapshot saved!`, 'success');
      }
      return;
    }

    // Attempt Google Drive upload only when an account is connected and a popup-free live token exists
    let liveTokens = primaryAccount ? getInMemoryDriveToken(primaryAccount.email) : undefined;
    if (primaryAccount && !isTokenStillFresh(liveTokens, 60000)) {
      liveTokens =
        (await tryRestoreLiveTokenSilently(primaryAccount.email, {
          force: false,
          allowSilentGis: false,
        })) || undefined;
    }

    if (!primaryAccount || !isTokenStillFresh(liveTokens, 30000)) {
      // Never trigger automatic Google Auth popups on reload/background check
      if (backupMode === 'both' && localSnapshotSaved > 0) {
        const freshSettings = getMultiDriveSettings();
        const nowTime = new Date();
        const formattedNow = nowTime.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
        freshSettings.lastSuccessfulAutoBackup = nowTime.toISOString();
        freshSettings.lastBackupSummary = {
          ...(freshSettings.lastBackupSummary || {
            databaseUploaded: false,
            excelUploaded: false,
            csvUploaded: false,
            primaryDriveEmail: primaryAccount?.email || freshSettings.primaryEmail || ''
          }),
          timestamp: formattedNow
        };
        freshSettings.isBackupPending = false;
        freshSettings.lastBackupError = null;
        freshSettings.retryCount = 0;

        const nextScheduled = calculateNextScheduledBackup(freshSettings);
        freshSettings.nextScheduledBackup = nextScheduled
          ? new Date(nextScheduled).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
          : null;

        saveMultiDriveSettings(freshSettings);
        notifyStatus(`✅ Automatic ${freshSettings.schedule} local backup snapshot updated!`, 'success');
        return;
      }

      // Drive-only mode without live token: record clear pending status & next schedule without popup
      lastDeferredAutoBackupRetryAt = Date.now();
      const freshSettings = getMultiDriveSettings();
      const errMsg = !primaryAccount
        ? 'Google Drive not connected'
        : 'Google Drive session needs reconnect for cloud upload (click Backup Now or Reconnect)';
      if (
        !freshSettings.isBackupPending ||
        freshSettings.lastBackupError !== errMsg ||
        freshSettings.nextScheduledBackup !== formattedNext
      ) {
        freshSettings.isBackupPending = true;
        freshSettings.lastBackupError = errMsg;
        freshSettings.nextScheduledBackup = formattedNext;
        saveMultiDriveSettings(freshSettings);
      }
      return;
    }

    disarmPendingGestureAutoBackup();
    notifyStatus(`⏳ Automatic ${settings.schedule} backup syncing to ${primaryAccount.accountName}...`, 'info');

    const result = await uploadMultiFormatBackup(primaryAccount.email, schedulerStudentsList, undefined, false);

    if (result.success) {
      if (localSnapshotSaved === 0) {
        await triggerAutomaticBackup();
      }
      const freshSettings = getMultiDriveSettings();
      const nowTime = new Date();
      const formattedNow = nowTime.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

      freshSettings.lastSuccessfulAutoBackup = nowTime.toISOString();
      freshSettings.lastBackupSummary = {
        ...(freshSettings.lastBackupSummary || {
          databaseUploaded: true,
          excelUploaded: Boolean(result.excelUploaded),
          csvUploaded: Boolean(result.csvUploaded),
          primaryDriveEmail: primaryAccount.email
        }),
        timestamp: formattedNow
      };
      freshSettings.isBackupPending = false;
      freshSettings.lastBackupError = null;
      freshSettings.retryCount = 0;

      const nextScheduled = calculateNextScheduledBackup(freshSettings);
      freshSettings.nextScheduledBackup = nextScheduled
        ? new Date(nextScheduled).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        : null;

      saveMultiDriveSettings(freshSettings);
      notifyStatus(`✅ Automatic ${freshSettings.schedule} backup synced to ${primaryAccount.accountName}!`, 'success');
    } else if (backupMode === 'both' && localSnapshotSaved > 0) {
      const freshSettings = getMultiDriveSettings();
      const nowTime = new Date();
      const formattedNow = nowTime.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
      freshSettings.lastSuccessfulAutoBackup = nowTime.toISOString();
      freshSettings.lastBackupSummary = {
        ...(freshSettings.lastBackupSummary || {
          databaseUploaded: false,
          excelUploaded: false,
          csvUploaded: false,
          primaryDriveEmail: primaryAccount?.email || freshSettings.primaryEmail || ''
        }),
        timestamp: formattedNow
      };
      freshSettings.isBackupPending = false;
      freshSettings.lastBackupError = null;
      freshSettings.retryCount = 0;

      const nextScheduled = calculateNextScheduledBackup(freshSettings);
      freshSettings.nextScheduledBackup = nextScheduled
        ? new Date(nextScheduled).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        : null;

      saveMultiDriveSettings(freshSettings);
      notifyStatus(`✅ Automatic ${freshSettings.schedule} local backup saved (Google Drive upload deferred).`, 'info');
    } else {
      throw new Error(result.error || 'Backup upload failed.');
    }
  } catch (err: any) {
    const msg = String(err?.message || 'Unknown error');
    if (msg.startsWith('TOKEN_REFRESH_DEFERRED:')) {
      lastDeferredAutoBackupRetryAt = Date.now();
      return;
    }

    console.warn('Automatic backup execution deferred:', msg);

    const freshSettings = getMultiDriveSettings();
    freshSettings.isBackupPending = true;
    freshSettings.lastBackupError = msg;

    const retryCount = (freshSettings.retryCount || 0) + 1;
    freshSettings.retryCount = retryCount;

    const backoffMinutes = Math.min(60, Math.pow(2, retryCount) * 1);
    const retryTime = Date.now() + backoffMinutes * 60 * 1000;

    freshSettings.nextScheduledBackup = `Retry scheduled in ${backoffMinutes} min (${new Date(retryTime).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })})`;
    saveMultiDriveSettings(freshSettings);

    notifyStatus(`⚠️ Automatic backup failed: ${msg}. Retrying in ${backoffMinutes} mins.`, 'error');
  } finally {
    isBackupInProgress = false;
  }
}

export function startAutoBackupScheduler() {
  if (activeSchedulerTimer) {
    return;
  }

  // Initial metadata/cross-tab session sync and immediate schedule check after startup
  setTimeout(() => {
    restorePersistentDriveSession().then(() => {
      void checkAndRunScheduledBackup();
    });
  }, 1500);

  // Periodic schedule check timer every 15 seconds
  activeSchedulerTimer = setInterval(() => {
    void checkAndRunScheduledBackup();
  }, 15000);

  // Mobile/desktop sleep & wake resilience: check tokens & scheduled backup on visibility, focus, or reconnect
  if (typeof window !== 'undefined' && !wakeListenerCleanup) {
    const handleWake = () => {
      if (document.visibilityState === 'visible') {
        restorePersistentDriveSession().then(() => {
          void checkAndRunScheduledBackup();
        });
      }
    };
    window.addEventListener('visibilitychange', handleWake);
    window.addEventListener('focus', handleWake);
    window.addEventListener('online', handleWake);
    wakeListenerCleanup = () => {
      window.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('focus', handleWake);
      window.removeEventListener('online', handleWake);
    };
  }

  console.log('[AUTO BACKUP SCHEDULER] Started background scheduler successfully.');
}

export function stopAutoBackupScheduler() {
  if (activeSchedulerTimer) {
    clearInterval(activeSchedulerTimer);
    activeSchedulerTimer = null;
    console.log('[AUTO BACKUP SCHEDULER] Stopped background scheduler.');
  }
  if (wakeListenerCleanup) {
    wakeListenerCleanup();
    wakeListenerCleanup = null;
  }
  disarmPendingGestureAutoBackup();
}
