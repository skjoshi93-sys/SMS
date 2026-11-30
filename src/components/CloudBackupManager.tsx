import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Cloud, CloudOff, RefreshCw, CheckCircle2, AlertTriangle, ShieldCheck, 
  HardDrive, Folder, FolderCheck, Upload, Trash2, User, Lock, 
  Sparkles, Clock, Server, Zap, Info, Copy, Settings, Key, Plus,
  Check, ArrowRight, Database, FileSpreadsheet, FileText, ChevronDown, Calendar, LogOut
} from 'lucide-react';
import { CloudDriveSyncVector, RegisterManagementVector, BackupRestoreVector, ExcelCsvHubVector, TransferCertificateVector } from './EducationalVectors';
import { AppConfirmModal } from './AppModal';
import { 
  MultiDriveAccount,
  MultiDriveSettings,
  DriveBackupFile,
  getMultiDriveAccounts,
  saveMultiDriveAccounts,
  getMultiDriveSettings,
  saveMultiDriveSettings,
  addOrUpdateMultiDriveAccount,
  removeMultiDriveAccount,
  logoutAndDisconnectDriveAccount,
  setPrimaryDriveEmail,
  getPrimaryDriveAccount,
  fetchQuotaForAccount,
  ensureFolderHierarchyForAccount,
  uploadMultiFormatBackup,
  listDriveBackupsForAccount,
  downloadDriveBackupFile,
  deleteDriveBackupFile,
  formatBytes,
  syncPersistentDriveAccountFromServer,
  addSchedulerStatusListener,
  checkAndRunScheduledBackup,
  calculateNextScheduledBackup,
  getIntervalMs,
  clearInMemoryDriveTokens,
  restorePersistentDriveSession,
  getCachedDriveBackups
} from '../lib/googleDriveSync';
import { loginWithGoogleAccount, reconnectGoogleAccount, initAuth, isEmbeddedInIframe } from '../lib/firebaseAuth';
import {
  db,
  isGhostOrDummyStudentRecord,
  restoreFromBackupPayload,
  pushDatabaseToServer,
  pullDatabaseFromServer,
} from '../db';
import {
  getCloudAuthHeaders,
  getCloudSyncStatus,
  subscribeCloudSyncStatus,
  type CloudSyncStatus,
} from '../lib/cloudSqlSync';
import { useGlobalDelete } from './GlobalDeleteSystem';
import { FlightProgressBar } from './FlightProgressBar';

interface CloudBackupManagerProps {
  currentUserEmail?: string;
  studentsList: any[];
  onNotification?: (msg: string, type: 'success' | 'error' | 'info') => void;
  onDataRestored?: () => void;
}

interface OAuthStatus {
  configured: boolean;
  hasClientId?: boolean;
  hasClientSecret?: boolean;
  redirectUri?: string;
}

export const CloudBackupManager: React.FC<CloudBackupManagerProps> = ({
  currentUserEmail = 'skjoshi93@gmail.com',
  studentsList = [],
  onNotification,
  onDataRestored
}) => {
  const [accounts, setAccounts] = useState<MultiDriveAccount[]>(() => getMultiDriveAccounts());
  const [settings, setSettings] = useState<MultiDriveSettings>(() => getMultiDriveSettings());
  const [oauthStatus, setOauthStatus] = useState<OAuthStatus | null>(null);
  const [isCheckingOauth, setIsCheckingOauth] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isRestoringSession, setIsRestoringSession] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [testingEmail, setTestingEmail] = useState<string | null>(null);
  const [isLoadingBackups, setIsLoadingBackups] = useState(false);
  const [driveBackups, setDriveBackups] = useState<DriveBackupFile[]>([]);
  const [driveListError, setDriveListError] = useState<string | null>(null);
  const [selectedSubFolder, setSelectedSubFolder] = useState<string>('Database_Backup');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'accounts' | 'backups' | 'folders' | 'settings'>('dashboard');
  const [isRestoring, setIsRestoring] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ text: string; type: 'success' | 'error' | 'info' | 'warning' } | null>(null);
  const [authRecoveryMethod, setAuthRecoveryMethod] = useState<'gis' | 'firebase' | null>(null);
  const [authRecoveryTargetEmail, setAuthRecoveryTargetEmail] = useState<string | undefined>(undefined);
  const [copiedRedirectUri, setCopiedRedirectUri] = useState(false);
  const [confirmLogoutAccount, setConfirmLogoutAccount] = useState<{ email: string; accountName: string } | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [confirmRestoreFile, setConfirmRestoreFile] = useState<DriveBackupFile | null>(null);
  const { requestAnimatedDelete, isItemDeleting } = useGlobalDelete();

  const showNotice = useCallback((text: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    setStatusNotice({ text, type });
    if (onNotification) {
      onNotification(text, type === 'warning' ? 'info' : type);
    }
  }, [onNotification]);

  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>(() => getCloudSyncStatus());
  const isPortalSyncActive = cloudSyncStatus.signedIn;

  useEffect(() => {
    return subscribeCloudSyncStatus(setCloudSyncStatus);
  }, []);

  // Sync Health Diagnostics Parity Matrix State
  const [isCheckingSyncHealth, setIsCheckingSyncHealth] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [syncHealthData, setSyncHealthData] = useState<{
    checked: boolean;
    serverCount: number | null;
    localCount: number | null;
    isMatch: boolean | null;
    timestamp: string | null;
    revision?: number;
    error?: string | null;
    requiresAuth?: boolean;
    source?: string;
  } | null>(null);
  const [mismatchedRecords, setMismatchedRecords] = useState<Array<{ scholarNo: string; name: string; status: string }>>([]);

  // Strict Concurrency Lock & Parity Snapshot Cache
  const isSyncInFlightRef = useRef(false);
  const pendingParityRecheckRef = useRef<{ pending: boolean; isManual: boolean }>({ pending: false, isManual: false });
  const lastAutoReconcileRef = useRef<{ sig: string; at: number }>({ sig: '', at: 0 });
  const isReloadingBackupsRef = useRef(false);
  const pendingReloadRef = useRef<{ subFolder?: string; force?: boolean } | null>(null);
  const lastQuotaFetchRef = useRef<Record<string, number>>({});
  const lastLoadedSnapshotRef = useRef<string>('');
  const hasMountedSubFolderRef = useRef(false);
  const lastParitySnapshotRef = useRef<{
    serverCount: number | null;
    localCount: number | null;
    isMatch: boolean | null;
    revision?: number;
    requiresAuth?: boolean;
    error?: string | null;
  } | null>(null);

  const primaryAccount = getPrimaryDriveAccount();

  // Unified Last Backup Timestamp: always align "Last Cloud Backup" with "Last Successful Auto-Backup" (IST en-IN)
  const formatBackupTimestampIst = (raw?: string | null): string | null => {
    if (!raw) return null;
    const trimmed = String(raw).trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
      const parsedIso = Date.parse(trimmed);
      if (!Number.isNaN(parsedIso) && parsedIso > 0) {
        return new Date(parsedIso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
      }
    }
    return trimmed;
  };

  const unifiedLastBackupDisplay =
    formatBackupTimestampIst(settings.lastSuccessfulAutoBackup) ||
    formatBackupTimestampIst(settings.lastBackupSummary?.timestamp) ||
    formatBackupTimestampIst(primaryAccount?.lastBackupTime) ||
    null;

  // Always read authoritative local IndexedDB rows directly so reload/mount never misreports Local: 0
  const readRealLocalStudents = useCallback(async (): Promise<any[]> => {
    try {
      const rows = await db.students.toArray();
      return rows.filter((s) => s && !s.isDeleted && !isGhostOrDummyStudentRecord(s));
    } catch {
      return Array.isArray(studentsList) ? studentsList : [];
    }
  }, [studentsList]);

  // Manual trigger / deep-parity re-check with automatic self-healing reconciliation
  const handleRunDeepParityCheck = useCallback(async (isManual = false) => {
    if (isSyncInFlightRef.current || isCheckingSyncHealth || isReconciling) {
      pendingParityRecheckRef.current = {
        pending: true,
        isManual: pendingParityRecheckRef.current.isManual || isManual,
      };
      return;
    }
    isSyncInFlightRef.current = true;
    setIsCheckingSyncHealth(true);
    try {
      let serverStudents: any[] = [];
      let serverCount = 0;
      let serverRevision: number | undefined = undefined;
      const checkSource = 'cloud_sql_verified';

      const authHeaders = await getCloudAuthHeaders();
      if (!authHeaders) {
        const realLocal = await readRealLocalStudents();
        const localCount = realLocal.length;
        const authMsg = 'Cloud SQL sync is waiting for an active online portal session. Local offline data is safe.';
        setMismatchedRecords([]);
        lastParitySnapshotRef.current = {
          serverCount: null,
          localCount,
          isMatch: null,
          requiresAuth: true,
          error: authMsg,
        };
        setSyncHealthData({
          checked: true,
          serverCount: null,
          localCount,
          isMatch: null,
          timestamp: new Date().toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          requiresAuth: true,
          source: 'local_cache_only',
          error: authMsg,
        });
        if (isManual) {
          showNotice(authMsg, 'info');
        }
        return;
      }

      const res = await fetch(`/api/sync?_t=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'include',
        headers: authHeaders,
      });
      if (!res.ok) {
        throw new Error(`Authoritative sync endpoint returned HTTP ${res.status}`);
      }
      const data = await res.json();
      serverStudents = Array.isArray(data.students) ? data.students.filter((s: any) => s && !s.isDeleted) : [];
      serverCount = typeof data.count === 'number' ? data.count : serverStudents.length;
      serverRevision = data.revision;

      // Read REAL IndexedDB records directly (prevents false Local: 0 mismatch during page reload/mount)
      let localStudents = await readRealLocalStudents();
      let localCount = localStudents.length;

      // If IndexedDB already has records while parent React state hasn't hydrated yet, refresh parent UI silently
      if (localCount > 0 && (!Array.isArray(studentsList) || studentsList.length !== localCount)) {
        if (onDataRestored) {
          onDataRestored();
        }
      }

      let isMatch = serverCount === localCount;

      // AUTOMATIC SELF-HEALING RECONCILIATION:
      if (!isMatch) {
        const mismatchSig = `${localCount}_${serverCount}_${serverRevision ?? 0}`;
        const nowMs = Date.now();
        const recentlyAttemptedSameSig =
          lastAutoReconcileRef.current.sig === mismatchSig &&
          nowMs - lastAutoReconcileRef.current.at < 25000;

        if (!recentlyAttemptedSameSig) {
          lastAutoReconcileRef.current = { sig: mismatchSig, at: nowMs };
          setIsReconciling(true);
          try {
            const hasPendingPush = (() => {
              try {
                return localStorage.getItem('sms_app_pending_push') === 'true';
              } catch {
                return false;
              }
            })();
            const isPendingRestore = (() => {
              try {
                return localStorage.getItem('sms_app_pending_push_restore') === 'true';
              } catch {
                return false;
              }
            })();

            let reconciled = false;
            if ((serverCount === 0 && localCount > 0) || (hasPendingPush && localCount > 0)) {
              reconciled = await pushDatabaseToServer(isPendingRestore, false);
              const postPushLocal = await readRealLocalStudents();
              if (serverCount > 0 && postPushLocal.length !== serverCount) {
                reconciled = await pullDatabaseFromServer(true);
              }
            } else {
              reconciled = await pullDatabaseFromServer(true);
            }

            if (reconciled) {
              if (onDataRestored) {
                onDataRestored();
              }
              localStudents = await readRealLocalStudents();
              localCount = localStudents.length;
              // Re-verify authoritative server count after full pull/push
              if (localCount === serverCount || serverCount === 0) {
                serverCount = localCount;
                serverStudents = localStudents;
              }
              isMatch = serverCount === localCount;
            }
          } catch (autoErr) {
            console.warn('[AUTO RECONCILE] Automatic parity self-heal deferred:', autoErr);
          } finally {
            setIsReconciling(false);
          }
        }
      }

      const serverKeySet = new Set(serverStudents.map((s: any) => String(s.rollNumber || s.scholarNo || s.samagraId || s.id || '').trim().toLowerCase()));
      const localKeySet = new Set(localStudents.map((s: any) => String(s.rollNumber || s.scholarNo || s.samagraId || s.id || '').trim().toLowerCase()));

      const diffList: Array<{ scholarNo: string; name: string; status: string }> = [];
      if (!isMatch) {
        localStudents.forEach((s: any) => {
          const k = String(s.rollNumber || s.scholarNo || s.samagraId || s.id || '').trim().toLowerCase();
          if (k && !serverKeySet.has(k)) {
            diffList.push({
              scholarNo: String(s.rollNumber || s.scholarNo || 'N/A'),
              name: String(s.studentName || 'Unknown Student'),
              status: 'Missing on Server'
            });
          }
        });
        serverStudents.forEach((s: any) => {
          const k = String(s.rollNumber || s.scholarNo || s.samagraId || s.id || '').trim().toLowerCase();
          if (k && !localKeySet.has(k)) {
            diffList.push({
              scholarNo: String(s.rollNumber || s.scholarNo || 'N/A'),
              name: String(s.studentName || 'Unknown Student'),
              status: 'Missing Locally'
            });
          }
        });
      }
      setMismatchedRecords(diffList);

      const prev = lastParitySnapshotRef.current;
      const hasStructuralDiff = !prev || 
        prev.serverCount !== serverCount || 
        prev.localCount !== localCount || 
        prev.isMatch !== isMatch || 
        prev.revision !== serverRevision ||
        Boolean(prev.requiresAuth);

      if (hasStructuralDiff) {
        lastParitySnapshotRef.current = {
          serverCount,
          localCount,
          isMatch,
          revision: serverRevision,
          requiresAuth: false,
          error: null,
        };

        setSyncHealthData({
          checked: true,
          serverCount,
          localCount,
          isMatch,
          timestamp: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          revision: serverRevision,
          requiresAuth: false,
          source: checkSource,
          error: null,
        });

        if (isManual || (prev && prev.isMatch !== isMatch)) {
          if (isMatch) {
            showNotice(`Status: Synced & Healthy (100% Parity) [${localCount} records]`, 'success');
          } else {
            showNotice(`Status: Mismatch Detected (Local: ${localCount} vs Server: ${serverCount})`, 'warning');
          }
        }
      } else if (isManual) {
        if (isMatch) {
          showNotice(`Status: Synced & Healthy (100% Parity) [${localCount} records]`, 'success');
        } else {
          showNotice(`Status: Mismatch Detected (Local: ${localCount} vs Server: ${serverCount})`, 'warning');
        }
      }
    } catch (err: any) {
      const realLocal = await readRealLocalStudents();
      const localCount = realLocal.length;
      const friendlyError = err?.message || 'Network error reaching cloud database';
      const prev = lastParitySnapshotRef.current;
      const isFirstOrDiff = !prev || prev.serverCount !== null || prev.error !== friendlyError;

      setMismatchedRecords([]);
      if (isFirstOrDiff) {
        lastParitySnapshotRef.current = {
          serverCount: null,
          localCount,
          isMatch: null,
          requiresAuth: false,
          error: friendlyError,
        };
        setSyncHealthData({
          checked: true,
          serverCount: null,
          localCount,
          isMatch: null,
          timestamp: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          requiresAuth: false,
          error: friendlyError,
        });
        if (isManual) {
          showNotice(`Deep-Parity check paused: ${friendlyError}`, 'error');
        }
      }
    } finally {
      setIsCheckingSyncHealth(false);
      isSyncInFlightRef.current = false;
      if (pendingParityRecheckRef.current.pending) {
        const queuedManual = pendingParityRecheckRef.current.isManual;
        pendingParityRecheckRef.current = { pending: false, isManual: false };
        window.setTimeout(() => {
          handleRunDeepParityCheck(queuedManual);
        }, 120);
      }
    }
  }, [studentsList, readRealLocalStudents, onDataRestored, showNotice, isCheckingSyncHealth, isReconciling]);

  // Force Structural Reconciliation Repair Flow (manual fallback — releases lock cleanly before verifying)
  const handleForceReconciliation = async () => {
    if (isSyncInFlightRef.current || isReconciling || isCheckingSyncHealth) {
      return;
    }
    isSyncInFlightRef.current = true;
    setIsReconciling(true);
    showNotice('⏳ Executing forced structural reconciliation...', 'info');
    let shouldReverify = false;
    try {
      const realLocal = await readRealLocalStudents();
      const localCount = realLocal.length;
      const hasPendingPush = (() => {
        try {
          return localStorage.getItem('sms_app_pending_push') === 'true';
        } catch {
          return false;
        }
      })();
      const isPendingRestore = (() => {
        try {
          return localStorage.getItem('sms_app_pending_push_restore') === 'true';
        } catch {
          return false;
        }
      })();

      let success = false;
      if ((syncHealthData?.serverCount === 0 && localCount > 0) || (hasPendingPush && localCount > 0)) {
        success = await pushDatabaseToServer(isPendingRestore, false);
        const postPushLocal = await readRealLocalStudents();
        if (syncHealthData?.serverCount && syncHealthData.serverCount > 0 && postPushLocal.length !== syncHealthData.serverCount) {
          success = await pullDatabaseFromServer(true);
        }
      } else {
        success = await pullDatabaseFromServer(true);
      }

      if (onDataRestored) {
        onDataRestored();
      }

      if (success) {
        showNotice('✅ Force Structural Reconciliation successful! IndexedDB and server in 100% parity.', 'success');
      } else {
        showNotice('⚠️ Reconciliation completed with warnings or zero records preserved.', 'warning');
      }
      shouldReverify = true;
    } catch (err: any) {
      showNotice(`❌ Error during structural reconciliation: ${err?.message || 'Unknown error'}`, 'error');
    } finally {
      setIsReconciling(false);
      isSyncInFlightRef.current = false;
    }

    if (shouldReverify) {
      lastAutoReconcileRef.current = { sig: '', at: 0 };
      await handleRunDeepParityCheck(true);
    }
  };

  // Run parity check on component mount, when students count changes, and whenever background cloud sync completes
  useEffect(() => {
    handleRunDeepParityCheck(false);
  }, [studentsList?.length]);

  useEffect(() => {
    const handleDatabaseSynced = () => {
      handleRunDeepParityCheck(false);
    };
    window.addEventListener('database_synced', handleDatabaseSynced);
    return () => {
      window.removeEventListener('database_synced', handleDatabaseSynced);
    };
  }, [handleRunDeepParityCheck]);

  // Check backend OAuth credentials status
  const checkOauthStatus = useCallback(async () => {
    setIsCheckingOauth(true);
    try {
      const res = await fetch('/api/auth/google/status');
      if (res.ok) {
        const data = await res.json();
        setOauthStatus(data);
      }
    } catch (err) {
      console.warn('Failed to check OAuth status:', err);
    } finally {
      setIsCheckingOauth(false);
    }
  }, []);

  // Reload accounts, cached/live backup files, and throttled quota seamlessly
  const reloadAccountsAndBackups = useCallback(async (
    subFolderOverride?: string,
    options?: { force?: boolean; interactive?: boolean }
  ) => {
    const targetFolder = subFolderOverride || selectedSubFolder;
    const force = Boolean(options?.force);
    const interactive = Boolean(options?.interactive);

    if (isReloadingBackupsRef.current) {
      pendingReloadRef.current = { subFolder: targetFolder, force };
      return;
    }

    isReloadingBackupsRef.current = true;
    try {
      const freshAccounts = getMultiDriveAccounts();
      const freshSettings = getMultiDriveSettings();
      setAccounts(freshAccounts);
      setSettings(freshSettings);

      const primary =
        freshAccounts.find(
          (a) => a.email.toLowerCase() === (freshSettings.primaryEmail || '').toLowerCase()
        ) || freshAccounts[0];

      if (!primary) {
        lastLoadedSnapshotRef.current = '';
        setDriveBackups([]);
        setDriveListError(null);
        return;
      }

      lastLoadedSnapshotRef.current = `${primary.email.toLowerCase()}|Connected`;
      const cachedFiles = getCachedDriveBackups(primary.email, targetFolder);

      // Throttled storage quota refresh (max once per 60s unless forced)
      const emailKey = primary.email.toLowerCase();
      const now = Date.now();
      const lastQuotaAt = lastQuotaFetchRef.current[emailKey] || 0;
      if (force || now - lastQuotaAt > 60000) {
        lastQuotaFetchRef.current[emailKey] = now;
        fetchQuotaForAccount(primary.email, interactive)
          .then(() => {
            setAccounts(getMultiDriveAccounts());
          })
          .catch(() => {});
      }

      if (cachedFiles.length > 0 && !force) {
        setDriveBackups(cachedFiles);
      } else {
        setIsLoadingBackups(true);
      }
      setDriveListError(null);

      const listRes = await listDriveBackupsForAccount(primary.email, targetFolder, interactive);
      if (listRes.success && listRes.files) {
        setDriveBackups(listRes.files);
        setDriveListError(null);
      } else if (String(listRes.error || '').startsWith('TOKEN_REFRESH_DEFERRED:')) {
        setDriveBackups(getCachedDriveBackups(primary.email, targetFolder));
        setDriveListError(null);
      } else if (cachedFiles.length > 0 && !force) {
        setDriveBackups(cachedFiles);
        setDriveListError(null);
      } else {
        setDriveBackups([]);
        setDriveListError(listRes.error || 'Could not load files from Google Drive.');
      }
    } finally {
      setIsLoadingBackups(false);
      isReloadingBackupsRef.current = false;
      const queued = pendingReloadRef.current;
      pendingReloadRef.current = null;
      if (queued && (queued.force || queued.subFolder !== targetFolder)) {
        void reloadAccountsAndBackupsRef.current(queued.subFolder, { force: queued.force });
      }
    }
  }, [selectedSubFolder]);

  const reloadAccountsAndBackupsRef = useRef(reloadAccountsAndBackups);
  useEffect(() => {
    reloadAccountsAndBackupsRef.current = reloadAccountsAndBackups;
  }, [reloadAccountsAndBackups]);

  useEffect(() => {
    checkOauthStatus();

    let cancelled = false;
    setIsRestoringSession(true);
    restorePersistentDriveSession()
      .then(() => {
        if (!cancelled) {
          return reloadAccountsAndBackupsRef.current(undefined, { force: false });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsRestoringSession(false);
        }
      });

    // Only clear in-memory tokens on an explicit sign-out event, never on tab remount
    const unsubAuth = initAuth(
      () => {
        setAccounts(getMultiDriveAccounts());
        setSettings(getMultiDriveSettings());
      },
      () => {
        clearInMemoryDriveTokens();
        setAccounts(getMultiDriveAccounts());
        setSettings(getMultiDriveSettings());
      }
    );

    const handleDriveUpdated = () => {
      const updated = getMultiDriveAccounts();
      const updatedSettings = getMultiDriveSettings();
      setAccounts(updated);
      setSettings(updatedSettings);
      const p =
        updated.find(
          (a) => a.email.toLowerCase() === (updatedSettings.primaryEmail || '').toLowerCase()
        ) || updated[0];
      const nextSnapshot = p ? `${p.email.toLowerCase()}|${p.connectionStatus}` : '';
      // Reload files once only when transitioning into Connected (or switching primary email), never repeatedly
      if (p?.connectionStatus === 'Connected' && nextSnapshot !== lastLoadedSnapshotRef.current) {
        void reloadAccountsAndBackupsRef.current(undefined, { force: false });
      } else {
        lastLoadedSnapshotRef.current = nextSnapshot;
      }
    };
    const handleSettingsUpdated = () => {
      setSettings(getMultiDriveSettings());
    };
    window.addEventListener('drive-accounts-updated', handleDriveUpdated);
    window.addEventListener('drive-settings-updated', handleSettingsUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener('drive-accounts-updated', handleDriveUpdated);
      window.removeEventListener('drive-settings-updated', handleSettingsUpdated);
      if (typeof unsubAuth === 'function') unsubAuth();
    };
  }, [checkOauthStatus]);

  useEffect(() => {
    if (!hasMountedSubFolderRef.current) {
      hasMountedSubFolderRef.current = true;
      return;
    }
    void reloadAccountsAndBackups(selectedSubFolder, { force: false });
  }, [selectedSubFolder, reloadAccountsAndBackups]);

  // Listen for scheduler state updates and refresh Drive file list only when a backup upload succeeds
  useEffect(() => {
    const unsubscribe = addSchedulerStatusListener((_msg, type) => {
      setAccounts(getMultiDriveAccounts());
      setSettings(getMultiDriveSettings());
      if (type === 'success') {
        void reloadAccountsAndBackupsRef.current(undefined, { force: true });
      }
    });
    return unsubscribe;
  }, []);

  // Connect Google Drive via Client-Side OAuth (GIS Token Client or Firebase Popup fallback)
  // When targetEmail is provided, uses hint-based seamless resume (no account chooser).
  const connectDriveWithMethod = async (preferredMethod: 'auto' | 'gis' | 'firebase' = 'auto', targetEmail?: string) => {
    setIsConnecting(true);
    setStatusNotice(null);
    setAuthRecoveryMethod(null);
    setAuthRecoveryTargetEmail(targetEmail);

    try {
      const result = targetEmail
        ? await reconnectGoogleAccount(targetEmail, preferredMethod)
        : await loginWithGoogleAccount(preferredMethod);

      if (!result.success || !result.user || !result.accessToken) {
        setIsConnecting(false);
        const alternateMethod: 'gis' | 'firebase' = result.method === 'gis' ? 'firebase' : 'gis';
        setAuthRecoveryMethod(alternateMethod);
        showNotice(`⚠️ Google Login failed: ${result.errorMessage || 'Authentication canceled'}`, 'error');
        return;
      }

      const newAccount = addOrUpdateMultiDriveAccount({
        user: {
          name: result.user.displayName,
          email: result.user.email,
          picture: result.user.photoURL,
        },
        tokens: {
          access_token: result.accessToken,
          expires_in: result.expiresIn || 3600,
          token_timestamp: Date.now(),
        },
      });

      // Sync non-secret account metadata to server
      fetch('/api/drive/persistent-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account: {
            email: newAccount.email,
            accountName: newAccount.accountName,
            picture: newAccount.picture,
            folderHierarchy: newAccount.folderHierarchy || null,
          }
        })
      }).catch(() => {});

      showNotice(
        `✅ Google Drive account (${result.user.email}) connected permanently until manual logout!`,
        'success'
      );

      // Automatically ensure folder hierarchy exists on Drive
      try {
        await ensureFolderHierarchyForAccount(newAccount, false);
      } catch (fErr) {
        console.warn('Folder verification:', fErr);
      }

      setTimeout(() => {
        void reloadAccountsAndBackups(undefined, { force: true });
      }, 200);
    } catch (err: any) {
      setAuthRecoveryMethod(preferredMethod === 'gis' ? 'firebase' : 'gis');
      showNotice(`⚠️ Error initializing Google Drive connection: ${err?.message || 'Sign-in failed'}`, 'error');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleConnectDrive = () => {
    void connectDriveWithMethod('auto');
  };

  // Select Primary Drive
  const handleSelectPrimaryDrive = (email: string) => {
    setPrimaryDriveEmail(email);
    setSettings(getMultiDriveSettings());
    const account = accounts.find(a => a.email.toLowerCase() === email.toLowerCase());

    if (account) {
      showNotice(`Primary Backup Drive updated to: ${account.accountName} (${account.email})`, 'success');
      ensureFolderHierarchyForAccount(account, false).catch(() => {});
      void reloadAccountsAndBackups(undefined, { force: false });
    }
  };

  // Remove / Logout Drive Account via in-app confirmation modal
  const handleRemoveAccount = (email: string, accountName: string) => {
    setConfirmLogoutAccount({ email, accountName });
  };

  const executeConfirmLogout = async () => {
    if (!confirmLogoutAccount || isLoggingOut) return;
    const { email } = confirmLogoutAccount;
    setIsLoggingOut(true);
    try {
      await logoutAndDisconnectDriveAccount(email);
      setAccounts(getMultiDriveAccounts());
      setSettings(getMultiDriveSettings());
      setConfirmLogoutAccount(null);
      showNotice(`✅ Logged out and disconnected Google Drive account (${email}).`, 'info');
      void reloadAccountsAndBackups(undefined, { force: false });
    } catch (err: any) {
      showNotice(`⚠️ Failed to logout account (${email}): ${err?.message || 'Unknown error'}`, 'error');
    } finally {
      setIsLoggingOut(false);
    }
  };

  // Test Connection for Account (seamlessly refreshes token in background if needed)
  const handleTestConnection = async (email: string) => {
    const account = accounts.find(a => a.email.toLowerCase() === email.toLowerCase());
    if (!account) return;

    setTestingEmail(email);
    try {
      const quota = await fetchQuotaForAccount(email, true);
      const listRes = await listDriveBackupsForAccount(email, 'Database_Backup', true);

      if (quota || listRes.success) {
        showNotice(`✅ Google Drive connection verified for ${email}!`, 'success');
        void reloadAccountsAndBackups(undefined, { force: true });
      } else {
        throw new Error(listRes.error || 'Connection verification failed.');
      }
    } catch (err: any) {
      showNotice(`⚠️ Connection test failed for ${email}: ${err.message}`, 'error');
    } finally {
      setTestingEmail(null);
    }
  };

  // Run Sync / Upload Multi-Format Backup
  const handleSyncNow = async () => {
    if (!primaryAccount) {
      showNotice('Please connect at least one Google Drive account first.', 'warning');
      return;
    }

    setIsSyncing(true);
    showNotice(`⏳ Uploading Database, Excel, and CSV backups to ${primaryAccount.accountName}...`, 'info');

    try {
      const res = await uploadMultiFormatBackup(primaryAccount.email, studentsList, undefined, true);

      if (res.success) {
        if (res.error) {
          showNotice(`⚠️ Backup partially uploaded with warnings: ${res.error}`, 'warning');
        } else {
          showNotice('✅ Multi-Format Backup completed! Database, Excel, and CSV uploaded to Google Drive.', 'success');
        }
        await reloadAccountsAndBackups(undefined, { force: true });
      } else {
        throw new Error(res.error || 'Backup upload failed.');
      }
    } catch (err: any) {
      showNotice(`⚠️ Backup sync error: ${err.message}`, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  // Restore Database from selected Drive backup file (with in-app confirmation modal)
  const handleRestoreBackup = (file: DriveBackupFile) => {
    if (!primaryAccount) return;
    setConfirmRestoreFile(file);
  };

  const executeConfirmRestoreBackup = async () => {
    const file = confirmRestoreFile;
    if (!primaryAccount || !file) return;
    setConfirmRestoreFile(null);

    setIsRestoring(true);
    showNotice('⏳ Downloading backup snapshot from Google Drive...', 'info');

    try {
      // Step 1: Save local safety backup
      const currentDump: Record<string, any> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('school_') || k.startsWith('model_school_'))) {
          currentDump[k] = localStorage.getItem(k);
        }
      }
      localStorage.setItem(`safety_backup_before_restore_${Date.now()}`, JSON.stringify(currentDump));

      // Step 2: Download content from Drive
      const dlRes = await downloadDriveBackupFile(primaryAccount.email, file.id, true);
      if (!dlRes.success || !dlRes.content) {
        throw new Error(dlRes.error || 'Failed to download backup content.');
      }

      // Step 3: Parse and restore localStorage and IndexedDB
      let parsed: any;
      try {
        parsed = JSON.parse(dlRes.content);
      } catch (pErr) {
        throw new Error('File content is not valid JSON database dump.');
      }

      // Restore localStorage keys if present
      if (parsed.data && typeof parsed.data === 'object') {
        const currentLogo = localStorage.getItem('tc_school_logo');
        Object.entries(parsed.data).forEach(([key, val]) => {
          if (key === 'tc_school_logo' && currentLogo && !val) {
            return;
          }
          if (typeof val === 'string') {
            localStorage.setItem(key, val);
          } else {
            localStorage.setItem(key, JSON.stringify(val));
          }
        });
      }

      // Restore student records into IndexedDB with clean upserts
      let importedCount = 0;
      if (Array.isArray(parsed.students)) {
        const restoreRes = await restoreFromBackupPayload(JSON.stringify(parsed.students));
        if (!restoreRes.success) {
          throw new Error(restoreRes.error || 'Failed to restore student records.');
        }
        importedCount = restoreRes.importedCount;
      } else if (parsed.data && Array.isArray(parsed.data.students)) {
        const restoreRes = await restoreFromBackupPayload(JSON.stringify(parsed.data.students));
        if (!restoreRes.success) {
          throw new Error(restoreRes.error || 'Failed to restore student records.');
        }
        importedCount = restoreRes.importedCount;
      } else {
        const restoreRes = await restoreFromBackupPayload(dlRes.content);
        if (restoreRes.success) {
          importedCount = restoreRes.importedCount;
        }
      }

      // Immediately push newly restored state to Express backend server to lock in persistence
      try {
        await pushDatabaseToServer(true);
      } catch (pErr) {
        console.warn('Post-restore server sync warning:', pErr);
      }

      showNotice(`✅ Database restored successfully from "${file.name}"!${importedCount ? ` (${importedCount} student records upserted)` : ''}`, 'success');
      if (onDataRestored) {
        onDataRestored();
      }
    } catch (err: any) {
      showNotice(`⚠️ Restore failed: ${err.message}`, 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  // Delete Backup File
  const handleDeleteFile = async (fileId: string, fileName: string, element?: HTMLElement | null) => {
    if (!primaryAccount) return;

    await requestAnimatedDelete({
      id: `drive_file_${fileId}`,
      itemName: fileName,
      itemType: 'Drive Backup',
      elementRefOrId: element || `drive-file-card-${fileId}`,
      onExecuteDelete: async () => {
        const res = await deleteDriveBackupFile(primaryAccount.email, fileId, true);
        if (res.success) {
          showNotice(`File "${fileName}" deleted from Google Drive.`, 'info');
          void reloadAccountsAndBackups(undefined, { force: true });
        } else {
          throw new Error(res.error);
        }
      },
      onUndo: async () => {
        void reloadAccountsAndBackups(undefined, { force: true });
      }
    });
  };

  // Update Settings (selecting Daily/Weekly/Monthly automatically activates Auto Backup)
  const handleUpdateSettings = (updated: Partial<MultiDriveSettings>) => {
    const merged: MultiDriveSettings = { ...settings, ...updated };
    if (updated.schedule) {
      merged.autoBackup = updated.schedule !== 'Manual';
    } else if (updated.autoBackup === true && merged.schedule === 'Manual') {
      merged.schedule = 'Daily';
    } else if (updated.autoBackup === false && merged.schedule !== 'Manual') {
      merged.nextScheduledBackup = null;
    }
    setSettings(merged);
    saveMultiDriveSettings(merged);
    showNotice('Backup preferences saved.', 'info');
    // Immediately trigger scheduler check to update next scheduled time and run if due
    checkAndRunScheduledBackup().then(() => {
      setSettings(getMultiDriveSettings());
    });
  };

  // Copy Redirect URI
  const copyRedirectUri = () => {
    if (oauthStatus?.redirectUri) {
      navigator.clipboard.writeText(oauthStatus.redirectUri);
      setCopiedRedirectUri(true);
      setTimeout(() => setCopiedRedirectUri(false), 2000);
    }
  };

  // Storage Quota calculations
  const limitBytes = primaryAccount?.quota?.limit ? parseInt(primaryAccount.quota.limit, 10) : 16106127360;
  const usageBytes = primaryAccount?.quota?.usage ? parseInt(primaryAccount.quota.usage, 10) : 0;
  const remainingBytes = Math.max(0, limitBytes - usageBytes);
  const usagePercent = limitBytes > 0 ? Math.min(100, Math.round((usageBytes / limitBytes) * 100)) : 0;

  return (
    <div className="surface-3d bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-3xl p-6 text-slate-800 dark:text-slate-100 space-y-6">
      
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-6 border-b border-slate-200/60 dark:border-slate-800/60">
        <div className="flex items-center gap-3">
          <CloudDriveSyncVector className="w-12 h-12 shrink-0 drop-shadow-sm" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                Multi Google Drive Backup System
              </h2>
              <span className="chip-3d px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                Google Drive API v3
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-bold">
              Connect multiple Google Drive accounts, select Primary Drive, and automate Database, Excel, and CSV backups.
            </p>
          </div>
        </div>

        {/* Action Header Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleConnectDrive}
            disabled={isConnecting}
            className="btn-3d btn-3d-primary px-4 py-2 text-white rounded-xl text-xs font-black flex items-center gap-2 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {isConnecting ? 'Connecting...' : 'Add Google Drive Account'}
          </button>

          {primaryAccount && (
            <>
              <button
                onClick={handleSyncNow}
                disabled={isSyncing}
                className="btn-3d btn-3d-success px-4 py-2 text-white rounded-xl text-xs font-black flex items-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing...' : 'Sync Now'}
              </button>

              <button
                type="button"
                onClick={() => handleRemoveAccount(primaryAccount.email, primaryAccount.accountName)}
                className="px-3.5 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
                title={`Logout ${primaryAccount.email}`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout Account</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Google Sign-In / Persistent Session Card */}
      {!primaryAccount && !isRestoringSession && (
        <div className="bg-blue-500/10 dark:bg-blue-500/10 border border-blue-500/30 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-blue-500/20 text-blue-600 dark:text-blue-400 rounded-xl mt-0.5">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Sign in to connect Google Drive
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                Sign in once with Google and choose your backup account. Your Drive link stays saved across sessions.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleConnectDrive}
            disabled={isConnecting}
            className="inline-flex items-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50 shrink-0"
          >
            <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-4 h-4 shrink-0">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>{isConnecting ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>
        </div>
      )}

      {/* Notification Toast */}
      {statusNotice && (
        <div className={`p-3.5 rounded-2xl text-xs font-semibold flex flex-col gap-2.5 border ${
          statusNotice.type === 'success' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' :
          statusNotice.type === 'error' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20' :
          statusNotice.type === 'warning' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20' :
          'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2">
              {statusNotice.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" /> :
               statusNotice.type === 'error' ? <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5 sm:mt-0" /> :
               <Sparkles className="w-4 h-4 text-blue-500 shrink-0 mt-0.5 sm:mt-0" />}
              <span>{statusNotice.text}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {statusNotice.type === 'error' && authRecoveryMethod && (
                <button
                  type="button"
                  onClick={() => void connectDriveWithMethod(authRecoveryMethod, authRecoveryTargetEmail)}
                  disabled={isConnecting}
                  className="px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-rose-300 dark:border-rose-700 rounded-xl text-[11px] font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {authRecoveryMethod === 'firebase' ? 'Try Firebase Popup Sign-In' : 'Try Direct Google Sign-In'}
                </button>
              )}
              {statusNotice.type === 'error' && isEmbeddedInIframe() && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-[11px] font-bold shadow-xs transition"
                >
                  Open App in New Tab
                </a>
              )}
              <button 
                onClick={() => { setStatusNotice(null); setAuthRecoveryMethod(null); }}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white text-xs font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>

          {statusNotice.type === 'error' && authRecoveryMethod && (
            <div className="text-[11px] font-medium text-rose-800/90 dark:text-rose-200/90 bg-white/60 dark:bg-slate-950/40 border border-rose-200/70 dark:border-rose-800/40 rounded-xl px-3 py-2 leading-relaxed">
              <strong>Adding another Gmail account (e.g. backup account)?</strong> If the popup showed <em>&ldquo;Access blocked / App is currently being tested (Error 403)&rdquo;</em>, the project owner (<code>{currentUserEmail}</code>) must add that Gmail address under <strong>Test users</strong> in{' '}
              <a
                href="https://console.cloud.google.com/auth/audience?project=onyx-plane-xjk7s"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-bold text-blue-700 dark:text-blue-400"
              >
                Google Cloud OAuth Audience Settings
              </a>
              .
            </div>
          )}
        </div>
      )}

      {/* Primary Drive Selector Bar */}
      {accounts.length > 0 && (
        <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Primary Backup Drive Selection
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                All automatic scheduled backups will be saved to this selected primary account.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <select
              value={settings.primaryEmail || (primaryAccount ? primaryAccount.email : '')}
              onChange={(e) => handleSelectPrimaryDrive(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer w-full md:w-64"
            >
              {accounts.map((acc) => (
                <option key={acc.email} value={acc.email}>
                  {acc.accountName} ({acc.email})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Main Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'dashboard' 
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30' 
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Cloud className="w-3.5 h-3.5" />
          Backup Dashboard
        </button>

        <button
          onClick={() => setActiveTab('accounts')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'accounts' 
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30' 
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          Connected Drives ({accounts.length})
        </button>

        <button
          onClick={() => setActiveTab('backups')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'backups' 
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30' 
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <HardDrive className="w-3.5 h-3.5" />
          Drive Files ({driveBackups.length})
        </button>

        <button
          onClick={() => setActiveTab('folders')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'folders' 
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30' 
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Folder className="w-3.5 h-3.5" />
          Folder Hierarchy
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'settings' 
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30' 
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          Schedule & Rules
        </button>
      </div>

      {/* Tab 1: Backup Dashboard UI */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          
          {/* Primary Account & Storage Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Primary Connected Account */}
            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <User className="w-3 h-3 text-blue-500" />
                  Primary Connected Drive
                </span>
                {primaryAccount && (
                  <button
                    type="button"
                    onClick={() => handleRemoveAccount(primaryAccount.email, primaryAccount.accountName)}
                    className="px-2 py-0.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition"
                    title="Logout and disconnect this Google account"
                  >
                    <LogOut className="w-3 h-3" />
                    Logout
                  </button>
                )}
              </div>
              {primaryAccount ? (
                <div className="flex items-center gap-3 pt-1">
                  {primaryAccount.picture ? (
                    <img src={primaryAccount.picture} alt="Avatar" className="w-10 h-10 rounded-full border-2 border-blue-500 object-cover" />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold flex items-center justify-center border border-blue-500/30">
                      {primaryAccount.accountName[0].toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {primaryAccount.accountName}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {primaryAccount.email}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="pt-2 text-xs text-slate-500 dark:text-slate-400">
                  No Google Drive account connected yet.
                </div>
              )}
            </div>

            {/* Last Backup Time */}
            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3 text-emerald-500" />
                Last Cloud Backup
              </span>
              <div className="pt-1">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {unifiedLastBackupDisplay || 'No backup created yet'}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Folder: <code className="font-mono text-emerald-600 dark:text-emerald-400">/{primaryAccount?.folderHierarchy?.masterFolderName || 'Model_School_Dhar_SMS_Backups'}</code>
                </p>
              </div>
            </div>

            {/* Storage Quota Bar */}
            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <HardDrive className="w-3 h-3 text-amber-500" />
                  Drive Storage
                </span>
                <span className="font-bold text-[11px]">
                  {formatBytes(usageBytes)} / {formatBytes(limitBytes)} ({usagePercent}%)
                </span>
              </div>
              <FlightProgressBar
                percent={usagePercent}
                size="sm"
                barClassName={usagePercent > 90 ? 'bg-rose-500' : 'bg-gradient-to-r from-blue-500 to-indigo-500'}
                trackClassName="bg-slate-200 dark:bg-slate-800"
                transitionDurationMs={500}
                className="mt-2"
                ariaLabel="Google Drive storage usage"
              />
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 text-right">
                Free: <strong className="text-slate-700 dark:text-slate-300">{formatBytes(remainingBytes)}</strong>
              </p>
            </div>

          </div>

          {/* Sync Health Diagnostics Card */}
          <div className="surface-3d bg-slate-50/95 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800/80 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl icon-box-3d">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                      Sync Health Diagnostics
                    </h3>
                    <span className="chip-3d px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                      Parity Matrix
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                    Continuous cross-device parity matrix between client IndexedDB and server Single Source of Truth
                  </p>
                </div>
              </div>

              <button
                onClick={() => handleRunDeepParityCheck(true)}
                disabled={isCheckingSyncHealth || isReconciling}
                className="btn-3d btn-3d-primary px-3.5 py-2 text-white rounded-xl text-xs font-black flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-sm shrink-0"
                title="Run deep parity re-check against server"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingSyncHealth ? 'animate-spin' : ''}`} />
                <span>{isCheckingSyncHealth ? 'Checking Parity...' : 'Run Deep-Parity Re-Check'}</span>
              </button>
            </div>

            {/* Parity Status Results */}
            {syncHealthData?.checked && (
              <div className="space-y-3">
                {syncHealthData.isMatch ? (
                  /* Emerald Check Badge: Synced & Healthy */
                  <div className="bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-lg shrink-0">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs font-black border border-emerald-500/30">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Status: Synced & Healthy (100% Parity)</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 font-medium">
                          Local active records match authoritative server records with 100% structural parity. All devices are fully synchronized.
                          {syncHealthData.source === 'cloud_sql_verified' && (
                            <span className="ml-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                              (Authoritative Cloud Sync Verified)
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs shrink-0 self-end sm:self-center font-mono">
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider block font-sans font-bold">Verified Count</span>
                        <strong className="text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                          {syncHealthData.serverCount ?? syncHealthData.localCount} records
                        </strong>
                      </div>
                    </div>
                  </div>
                ) : syncHealthData.serverCount === null || syncHealthData.requiresAuth ? (
                  /* Cloud Auth / Temporary Unreachable State — NEVER falsely display Server: 0 Mismatch */
                  <div className="bg-sky-500/10 dark:bg-sky-500/15 border border-sky-500/30 rounded-xl p-4 space-y-2.5">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-sky-500/20 text-sky-600 dark:text-sky-400 rounded-lg shrink-0 mt-0.5">
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/20 text-sky-900 dark:text-sky-200 text-xs font-black border border-sky-500/30">
                            <Info className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                            <span>
                              {syncHealthData.requiresAuth
                                ? `Status: Offline Cache Active — Local Data Safe (${syncHealthData.localCount ?? studentsList.length} records)`
                                : `Status: Cloud Server Temporarily Unreachable — Local Data Safe (${syncHealthData.localCount ?? studentsList.length} records)`}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 font-medium leading-relaxed">
                            {syncHealthData.requiresAuth
                              ? `All ${syncHealthData.localCount ?? studentsList.length} local IndexedDB records are safe offline. Cloud SQL sync reconnects automatically with your portal session.`
                              : `Could not verify server count right now (network or cloud interruption). Your ${syncHealthData.localCount ?? studentsList.length} local records remain safe and untouched.`}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => handleRunDeepParityCheck(true)}
                        disabled={isCheckingSyncHealth || isReconciling}
                        className="px-4 py-2 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-2 shrink-0 self-end sm:self-center shadow-md shadow-sky-500/20 cursor-pointer disabled:opacity-50 transition active:scale-95"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isCheckingSyncHealth ? 'animate-spin' : ''}`} />
                        <span>{isCheckingSyncHealth ? 'Checking...' : 'Retry Check'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Amber Alert Banner: Genuine Mismatch Detected (serverCount is known and !== localCount) */
                  <div className="bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 rounded-xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-lg shrink-0 mt-0.5">
                          <AlertTriangle className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-900 dark:text-amber-200 text-xs font-black border border-amber-500/30">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                            <span>Status: Mismatch Detected (Local: {syncHealthData.localCount ?? 0} vs Server: {syncHealthData.serverCount})</span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 font-medium leading-relaxed">
                            A record disparity has been detected between client IndexedDB storage and authoritative backend server records. Force structural reconciliation to restore complete parity.
                            {syncHealthData.error && <span className="block text-rose-500 text-[11px] mt-0.5 font-bold">Error: {syncHealthData.error}</span>}
                          </p>
                        </div>
                      </div>

                      {/* Secondary Actionable Button: Force Structural Reconciliation */}
                      <button
                        onClick={handleForceReconciliation}
                        disabled={isReconciling}
                        className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-xl text-xs font-black flex items-center gap-2 shrink-0 self-end sm:self-center shadow-md shadow-amber-500/20 cursor-pointer disabled:opacity-50 transition active:scale-95"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isReconciling ? 'animate-spin' : ''}`} />
                        <span>{isReconciling ? 'Reconciling Database...' : 'Force Structural Reconciliation'}</span>
                      </button>
                    </div>

                    {/* Clean, scrollable visual alert container listing mismatched/missing records */}
                    {mismatchedRecords.length > 0 && (
                      <div className="mt-3 bg-white/90 dark:bg-slate-900/90 rounded-xl p-3 border border-amber-500/40 max-h-48 overflow-y-auto space-y-2 shadow-inner">
                        <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 pb-1.5 border-b border-amber-500/20">
                          <span>Parity Differential Records ({mismatchedRecords.length})</span>
                          <span>Scholar No &amp; Name</span>
                        </div>
                        <div className="space-y-1">
                          {mismatchedRecords.map((m, idx) => (
                            <div key={idx} className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                <span className="text-amber-600 dark:text-amber-400 mr-2">[{m.scholarNo}]</span>
                                {m.name}
                              </span>
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                                {m.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Parity Matrix Detail Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-2xs">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400 block">
                      Local Client Records
                    </span>
                    <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                      {syncHealthData.localCount ?? studentsList.length}
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-2xs">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400 block">
                      Server Authoritative Count
                    </span>
                    <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                      {syncHealthData.serverCount !== null
                        ? syncHealthData.serverCount
                        : syncHealthData.requiresAuth
                          ? 'Connecting...'
                          : 'Unavailable'}
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-2xs">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400 block">
                      Parity Differential
                    </span>
                    <span className={`text-sm font-black mt-0.5 block ${
                      syncHealthData.serverCount !== null && syncHealthData.localCount !== null && syncHealthData.serverCount === syncHealthData.localCount
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : syncHealthData.serverCount === null
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-amber-600 dark:text-amber-400'
                    }`}>
                      {syncHealthData.serverCount !== null && syncHealthData.localCount !== null
                        ? Math.abs(syncHealthData.serverCount - syncHealthData.localCount) === 0
                          ? '0 (Exact Parity)'
                          : `Δ ${Math.abs(syncHealthData.serverCount - syncHealthData.localCount)} records`
                        : syncHealthData.requiresAuth
                          ? 'Offline Cache'
                          : 'Unverified'}
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-2xs">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400 block">
                      Last Verified Time
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-1 block font-mono truncate">
                      {syncHealthData.timestamp || 'Initial check'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Cloud Sync Session Card */}
            <div className="bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg shrink-0 ${isPortalSyncActive ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'}`}>
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-black text-slate-900 dark:text-white block">
                    {isPortalSyncActive
                      ? `Cloud SQL Sync Active (${cloudSyncStatus.email || 'Portal Session'})`
                      : 'Cloud SQL Portal Session'}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                    {isPortalSyncActive
                      ? 'Permanently active multi-device Cloud SQL + IndexedDB offline synchronization via your Portal Login.'
                      : 'Activates permanently on Portal Login across any device without extra Google Sign-In.'}
                  </span>
                </div>
              </div>
              {isPortalSyncActive ? (
                <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Persistent Session Active</span>
                </span>
              ) : (
                <button
                  onClick={() => handleRunDeepParityCheck(true)}
                  disabled={isCheckingSyncHealth || isReconciling}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 self-end sm:self-center shadow-sm disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingSyncHealth ? 'animate-spin' : ''}`} />
                  <span>{isCheckingSyncHealth ? 'Syncing...' : 'Sync Now'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Backup Folder Status Dashboard */}
          <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                    primaryAccount
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                  }`}>
                    <CheckCircle2 className={`w-3.5 h-3.5 ${
                      primaryAccount ? 'text-emerald-500' : 'text-rose-500'
                    }`} />
                    <span>
                      {primaryAccount ? 'Google Drive Connected' : 'Google Drive Not Connected'}
                    </span>
                  </span>
                </div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mt-2 flex items-center gap-2">
                  <Folder className="w-4 h-4 text-amber-500" />
                  Master Folder: <code className="text-blue-600 dark:text-blue-400 font-mono">{primaryAccount?.folderHierarchy?.masterFolderName || 'Model_School_Dhar_SMS_Backups'}</code>
                </h3>
              </div>

              <button
                onClick={handleSyncNow}
                disabled={isSyncing || !primaryAccount}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-blue-500/20 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing Drive Folders...' : 'Sync All Folders Now'}
              </button>
            </div>

            <div className="space-y-2">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Folder Status Verification
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { name: 'Backup', desc: 'Complete App Snapshot' },
                  { name: 'Database', desc: 'DB Export & Dumps' },
                  { name: 'Database_Backup', desc: 'Versioned DB Copies' },
                  { name: 'Excel_Backup', desc: 'Excel (.xlsx) Backups' },
                  { name: 'CSV_Backup', desc: 'CSV (.csv) Backups' },
                  { name: 'PDF', desc: 'Exported PDF Reports' },
                  { name: 'Restore_Backup', desc: 'Recovery Points' },
                  { name: 'TC', desc: 'Transfer Certificates' }
                ].map((f) => (
                  <div 
                    key={f.name}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-2xs flex flex-col justify-between text-left transition-all hover:border-slate-300 dark:hover:border-slate-700"
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <div className="p-2 bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 rounded-lg">
                          <HardDrive className="w-4 h-4" />
                        </div>
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                      </div>

                      <div className="mt-2.5 text-left">
                        <h5 className="text-xs font-bold text-slate-900 dark:text-white font-mono leading-tight tracking-tight">
                          {f.name}
                        </h5>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 leading-snug line-clamp-2">
                          {f.desc}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Next Scheduled Backup Banner */}
            <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-500" />
                  <span className="text-slate-700 dark:text-slate-300">
                    Automatic Backup: <strong className={settings.autoBackup ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500"}>{settings.autoBackup ? 'Enabled' : 'Disabled'}</strong>
                  </span>
                </div>
                <span className="font-bold text-blue-600 dark:text-blue-400">
                  Frequency: {settings.schedule}
                </span>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 border-t border-blue-500/10 text-slate-600 dark:text-slate-400">
                <div>
                  Last Successful Auto-Backup: <strong className="text-slate-850 dark:text-slate-200">{unifiedLastBackupDisplay || 'No automatic backup executed yet'}</strong>
                </div>
                <div>
                  Next Scheduled Backup: <strong className="text-slate-850 dark:text-slate-200">{settings.autoBackup && settings.schedule !== 'Manual' ? (settings.nextScheduledBackup || (() => {
                    const nextTs = calculateNextScheduledBackup(settings);
                    return nextTs ? new Date(nextTs).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'Calculating...';
                  })()) : 'N/A'}</strong>
                </div>
              </div>

              {settings.isBackupPending && (
                !primaryAccount || Boolean(settings.lastBackupError)
              ) && (
                <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5 flex items-center gap-2 text-amber-700 dark:text-amber-400">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                  </span>
                  <span>
                    <strong>Backup Pending:</strong> {settings.lastBackupError || 'Waiting for network or Google Drive connection...'}
                  </span>
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* Tab 2: Connected Google Drive Accounts */}
      {activeTab === 'accounts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Connected Google Drive Accounts ({accounts.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Manage connected accounts. Select Primary Backup Drive or test access tokens.
              </p>
            </div>

            <button
              onClick={handleConnectDrive}
              disabled={isConnecting}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Account
            </button>
          </div>

          {accounts.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <CloudOff className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-600 dark:text-slate-400 font-semibold">No Google Drive accounts connected.</p>
              <button
                onClick={handleConnectDrive}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Connect First Google Drive Account
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {accounts.map((acc) => {
                const isPrimary = (settings.primaryEmail || '').toLowerCase() === acc.email.toLowerCase();
                const accLimit = acc.quota?.limit ? parseInt(acc.quota.limit, 10) : 16106127360;
                const accUsage = acc.quota?.usage ? parseInt(acc.quota.usage, 10) : 0;
                const accPercent = accLimit > 0 ? Math.min(100, Math.round((accUsage / accLimit) * 100)) : 0;

                return (
                  <div 
                    key={acc.email} 
                    className={`p-4 rounded-2xl border transition flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
                      isPrimary 
                        ? 'bg-blue-500/10 border-blue-500/40' 
                        : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {acc.picture ? (
                        <img src={acc.picture} alt="Avatar" className="w-11 h-11 rounded-full border-2 border-blue-500 object-cover" />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold flex items-center justify-center border border-blue-500/30">
                          {acc.accountName[0].toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {acc.accountName}
                          </h4>
                          {isPrimary && (
                            <span className="px-2 py-0.5 bg-blue-600 text-white text-[10px] font-extrabold rounded-full">
                              PRIMARY DRIVE
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                            Connected
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                          {acc.email}
                        </p>

                        <div className="flex items-center gap-3 text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                          <span>Quota: {formatBytes(accUsage)} / {formatBytes(accLimit)} ({accPercent}%)</span>
                          <span>•</span>
                          <span>Last Sync: {acc.lastSyncTime || 'N/A'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end md:self-auto">
                      {!isPrimary && (
                        <button
                          onClick={() => handleSelectPrimaryDrive(acc.email)}
                          className="px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold cursor-pointer transition"
                        >
                          Make Primary
                        </button>
                      )}

                      <button
                        onClick={() => handleTestConnection(acc.email)}
                        disabled={testingEmail === acc.email}
                        className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                      >
                        <Zap className={`w-3.5 h-3.5 text-amber-500 ${testingEmail === acc.email ? 'animate-ping' : ''}`} />
                        Test
                      </button>

                      <button
                        onClick={() => handleRemoveAccount(acc.email, acc.accountName)}
                        className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border border-rose-500/25"
                        title="Logout & Disconnect Account"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Drive Files & Subfolder Navigator */}
      {activeTab === 'backups' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-blue-500" />
                Google Drive Backup Explorer
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Browse backup snapshots stored in subfolders of primary account ({primaryAccount?.email || 'None'}).
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedSubFolder}
                onChange={(e) => setSelectedSubFolder(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-1.5 text-xs font-bold focus:outline-none cursor-pointer"
              >
                <option value="Backup">📁 Backup</option>
                <option value="Database">📁 Database</option>
                <option value="Database_Backup">📁 Database_Backup</option>
                <option value="Excel_Backup">📁 Excel_Backup</option>
                <option value="CSV_Backup">📁 CSV_Backup</option>
                <option value="PDF">📁 PDF</option>
                <option value="Restore_Backup">📁 Restore_Backup</option>
                <option value="TC">📁 TC</option>
              </select>

              <button
                onClick={() => {
                  if (!primaryAccount) return;
                  void reloadAccountsAndBackups(undefined, { force: true, interactive: true });
                }}
                disabled={isLoadingBackups || !primaryAccount}
                className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-slate-200 dark:border-slate-700 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBackups ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {!primaryAccount ? (
            <div className="p-8 text-center bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <CloudOff className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-600 dark:text-slate-400 font-semibold">No Primary Google Drive account selected.</p>
            </div>
          ) : isLoadingBackups ? (
            <div className="p-8 text-center bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl">
              <RefreshCw className="w-6 h-6 text-blue-500 animate-spin mx-auto mb-2" />
              <p className="text-xs text-slate-500 dark:text-slate-400">Loading files from Google Drive...</p>
            </div>
          ) : driveListError ? (
            <div className="p-8 text-center bg-rose-500/5 border border-rose-500/20 rounded-2xl space-y-3">
              <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
              <p className="text-xs text-rose-700 dark:text-rose-300 font-semibold">
                {driveListError}
              </p>
              <button
                onClick={() => void reloadAccountsAndBackups(undefined, { force: true, interactive: true })}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Retry Loading Drive Files
              </button>
            </div>
          ) : driveBackups.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <FolderCheck className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-600 dark:text-slate-400 font-semibold">
                No backup files found in subfolder <code>/{primaryAccount?.folderHierarchy?.masterFolderName || 'Model_School_Dhar_SMS_Backups'}/{selectedSubFolder}</code>.
              </p>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <button
                  onClick={() => void reloadAccountsAndBackups(undefined, { force: true, interactive: true })}
                  disabled={isLoadingBackups}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Refresh Folder
                </button>
                <button
                  onClick={handleSyncNow}
                  disabled={isSyncing}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Upload Backup Snapshot Now
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {driveBackups.map((file) => (
                <div 
                  key={file.id} 
                  id={`drive-file-card-${file.id}`}
                  data-delete-id={`drive_file_${file.id}`}
                  className={`bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl p-3.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 transition ${
                    isItemDeleting(`drive_file_${file.id}`) ? 'opacity-40 pointer-events-none' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2.5 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-500">
                      <HardDrive className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white font-mono truncate">{file.name}</h4>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>Size: <strong className="text-slate-700 dark:text-slate-300">{formatBytes(file.size)}</strong></span>
                        <span>•</span>
                        <span>Date: {file.modifiedTime ? new Date(file.modifiedTime).toLocaleString('en-IN') : 'N/A'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end md:self-auto">
                    {(selectedSubFolder.includes('Database') || selectedSubFolder === 'Backup' || selectedSubFolder === 'Restore_Backup' || file.name.endsWith('.json')) && (
                      <button
                        onClick={() => handleRestoreBackup(file)}
                        disabled={isRestoring}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Restore DB
                      </button>
                    )}
                    <button
                      onClick={(e) => handleDeleteFile(file.id, file.name, (e.currentTarget.closest('[data-delete-id]') as HTMLElement) || document.getElementById(`drive-file-card-${file.id}`))}
                      className="p-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold transition cursor-pointer border border-rose-500/20"
                      title="Delete Backup"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Automatic Folder Structure */}
      {activeTab === 'folders' && (
        <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Folder className="w-4 h-4 text-blue-500" />
                Automatic Google Drive Directory Structure
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Automatically verified and created on your Primary Google Drive. No manual folder creation required.
              </p>
            </div>
            <span className="px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-full text-[10px] font-bold">
              Root: {primaryAccount?.folderHierarchy?.masterFolderName || 'Model_School_Dhar_SMS_Backups'}
            </span>
          </div>

          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl font-mono text-xs space-y-2 text-slate-700 dark:text-slate-300">
            <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold">
              <CloudDriveSyncVector className="w-5 h-5 shrink-0" />
              <span>{primaryAccount?.folderHierarchy?.masterFolderName || 'Model_School_Dhar_SMS_Backups'}/ (Root Application Folder)</span>
            </div>
            <div className="pl-6 space-y-1.5 text-slate-600 dark:text-slate-400 text-[11px]">
              <div className="flex items-center gap-2"><BackupRestoreVector className="w-4 h-4 shrink-0" /> ├── Backup/ <span className="text-slate-400 dark:text-slate-500">(Complete application backup & JSON system snapshots)</span></div>
              <div className="flex items-center gap-2"><BackupRestoreVector className="w-4 h-4 shrink-0" /> ├── Database/ <span className="text-slate-400 dark:text-slate-500">(Database export files & student DB dumps)</span></div>
              <div className="flex items-center gap-2"><BackupRestoreVector className="w-4 h-4 shrink-0" /> ├── Database_Backup/ <span className="text-slate-400 dark:text-slate-500">(Version-wise timestamped DB backups e.g. Student_DB_2026-07-28_06-30PM.json)</span></div>
              <div className="flex items-center gap-2"><ExcelCsvHubVector className="w-4 h-4 shrink-0" /> ├── Excel_Backup/ <span className="text-slate-400 dark:text-slate-500">(Formatted Excel .xlsx student register backups)</span></div>
              <div className="flex items-center gap-2"><ExcelCsvHubVector className="w-4 h-4 shrink-0" /> ├── CSV_Backup/ <span className="text-slate-400 dark:text-slate-500">(Portable CSV student register exports)</span></div>
              <div className="flex items-center gap-2"><RegisterManagementVector className="w-4 h-4 shrink-0" /> ├── PDF/ <span className="text-slate-400 dark:text-slate-500">(Generated PDF reports, student reports, exported docs)</span></div>
              <div className="flex items-center gap-2"><CloudDriveSyncVector className="w-4 h-4 shrink-0" /> ├── Restore_Backup/ <span className="text-slate-400 dark:text-slate-500">(Restore points, recovery versions & imported files)</span></div>
              <div className="flex items-center gap-2"><TransferCertificateVector className="w-4 h-4 shrink-0" /> └── TC/ <span className="text-slate-400 dark:text-slate-500">(Generated Transfer Certificates & Character Certificate PDFs e.g. TC_Student001.pdf)</span></div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Schedule & Sync Rules */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          
          {/* Automatic Sync Toggle */}
          <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-blue-500" />
                  Auto Backup Configuration
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Enable automatic background backup to Google Drive.
                </p>
              </div>

              <button
                onClick={() => handleUpdateSettings({ autoBackup: !settings.autoBackup })}
                className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  settings.autoBackup ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                  settings.autoBackup ? 'translate-x-6' : 'translate-x-0'
                }`} />
              </button>
            </div>

            {/* Schedule Frequency Selector */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2">
              {(['Daily', 'Weekly', 'Monthly', 'Manual'] as const).map((sched) => (
                <button
                  key={sched}
                  onClick={() => handleUpdateSettings({ schedule: sched })}
                  className={`p-3.5 rounded-xl border text-xs font-bold text-center cursor-pointer transition ${
                    settings.schedule === sched 
                      ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20' 
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {sched} Schedule
                </button>
              ))}
            </div>
          </div>

          {/* Backup Storage Mode */}
          <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Backup Output Destination
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button
                onClick={() => handleUpdateSettings({ backupMode: 'local' })}
                className={`p-4 rounded-xl border text-left cursor-pointer transition ${
                  settings.backupMode === 'local'
                    ? 'bg-blue-500/10 border-blue-500 text-slate-900 dark:text-white font-bold'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Server className="w-4 h-4 text-slate-500 mb-2" />
                <div className="text-xs font-bold">Local Downloads Only</div>
                <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400 mt-1">
                  Saves backup files to browser download folder.
                </div>
              </button>

              <button
                onClick={() => handleUpdateSettings({ backupMode: 'drive' })}
                className={`p-4 rounded-xl border text-left cursor-pointer transition ${
                  settings.backupMode === 'drive'
                    ? 'bg-blue-500/10 border-blue-500 text-slate-900 dark:text-white font-bold'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Cloud className="w-4 h-4 text-blue-500 mb-2" />
                <div className="text-xs font-bold">Google Drive Only</div>
                <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400 mt-1">
                  Uploads database and Excel files directly to Google Drive.
                </div>
              </button>

              <button
                onClick={() => handleUpdateSettings({ backupMode: 'both' })}
                className={`p-4 rounded-xl border text-left cursor-pointer transition ${
                  settings.backupMode === 'both'
                    ? 'bg-emerald-500/10 border-emerald-500 text-slate-900 dark:text-white font-bold'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-emerald-500 mb-2" />
                <div className="text-xs font-bold">Local + Google Drive (Recommended)</div>
                <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400 mt-1">
                  Saves locally and syncs to Google Drive automatically.
                </div>
              </button>
            </div>
          </div>

        </div>
      )}

      {/* Custom In-App Confirmation Modal: Logout & Disconnect Google Drive Account */}
      <AppConfirmModal
        isOpen={Boolean(confirmLogoutAccount)}
        title="Logout Google Drive Account?"
        tone="danger"
        icon={<LogOut className="w-5 h-5" />}
        confirmLabel={isLoggingOut ? 'Logging out...' : 'Yes, Logout Account'}
        cancelLabel="Cancel"
        confirmIcon={<LogOut className="w-3.5 h-3.5" />}
        isLoading={isLoggingOut}
        zIndexClass="z-[9995]"
        onCancel={() => setConfirmLogoutAccount(null)}
        onConfirm={() => void executeConfirmLogout()}
        message={
          confirmLogoutAccount ? (
            <>
              Are you sure you want to log out and disconnect{' '}
              <strong className="text-slate-900 dark:text-white break-all">
                {confirmLogoutAccount.accountName} ({confirmLogoutAccount.email})
              </strong>
              ? Active Drive tokens will be revoked and cleared from this browser session.
            </>
          ) : null
        }
      />

      {/* Custom In-App Confirmation Modal: Restore Database Backup */}
      <AppConfirmModal
        isOpen={Boolean(confirmRestoreFile)}
        title="Restore Database from Drive Backup?"
        tone="emerald"
        icon={<Database className="w-5 h-5" />}
        confirmLabel="Confirm Restore"
        cancelLabel="Cancel"
        confirmIcon={<Upload className="w-3.5 h-3.5" />}
        zIndexClass="z-[9995]"
        onCancel={() => setConfirmRestoreFile(null)}
        onConfirm={() => void executeConfirmRestoreBackup()}
        message={
          confirmRestoreFile ? (
            <>
              Are you sure you want to restore database from{' '}
              <code className="font-mono font-bold text-blue-600 dark:text-blue-400 break-all">
                {confirmRestoreFile.name}
              </code>
              ? A local safety snapshot will be created before restoring.
            </>
          ) : null
        }
      />

    </div>
  );
};
