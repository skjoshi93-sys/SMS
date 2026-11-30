import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  Layers,
  Clock,
  Copy,
  CheckCircle,
  Server,
  CheckCircle2,
  X,
  AlertTriangle
} from 'lucide-react';
import { Student, StudentRegister } from '../types';
import { listDriveBackupsForAccount, getPrimaryDriveAccount } from '../lib/googleDriveSync';
import { getStudentUniqueKey } from '../db';
import {
  DatabaseHealthShieldVector,
  TotalStudentsAvatarVector,
  BackupRestoreVector,
  RegisterManagementVector,
  CloudDriveSyncVector,
  EmptyLedgerMagnifierVector,
} from './EducationalVectors';
import { AppModal } from './AppModal';

interface DatabaseHealthPanelProps {
  allStudents: Student[];
  registers: StudentRegister[];
  backups: any[];
  currentUserEmail?: string;
  lastSyncTimestamp?: number | string | null;
  integrityStatus?: { verified: boolean; verifiedCount: number; duplicatesRemoved: number; repairsCount: number } | null;
  onRunIntegrityCheck?: () => Promise<void>;
  onRefresh?: () => Promise<void>;
}

export const DatabaseHealthPanel: React.FC<DatabaseHealthPanelProps> = ({
  allStudents = [],
  registers = [],
  backups = [],
  currentUserEmail,
  lastSyncTimestamp,
  integrityStatus,
  onRunIntegrityCheck,
  onRefresh
}) => {
  const [driveCount, setDriveCount] = useState<number>(0);
  const [isLoadingDrive, setIsLoadingDrive] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [showDuplicateModal, setShowDuplicateModal] = useState<boolean>(false);

  // Fetch drive count dynamically
  const fetchDriveCount = async () => {
    try {
      setIsLoadingDrive(true);
      const primaryEmail = getPrimaryDriveAccount()?.email || currentUserEmail;
      if (!primaryEmail) {
        setDriveCount(0);
        return;
      }
      const res = await listDriveBackupsForAccount(primaryEmail);
      if (res.success && Array.isArray(res.files)) {
        setDriveCount(res.files.length);
      } else {
        setDriveCount(0);
      }
    } catch {
      setDriveCount(0);
    } finally {
      setIsLoadingDrive(false);
    }
  };

  useEffect(() => {
    fetchDriveCount();
  }, [allStudents.length, backups.length, currentUserEmail]);

  // Compute metrics in real-time
  const totalStudents = allStudents ? allStudents.length : 0;

  const duplicateStudents = useMemo(() => {
    if (!allStudents || allStudents.length === 0) return 0;
    const seenKeys = new Set<string>();
    let dups = 0;

    for (const s of allStudents) {
      if (!s || s.isDeleted) continue;
      const key = getStudentUniqueKey(s);
      if (!key || key.startsWith('id_')) continue;

      if (seenKeys.has(key)) {
        dups++;
      } else {
        seenKeys.add(key);
      }
    }
    return dups;
  }, [allStudents]);

  interface DuplicateCluster {
    key: string;
    vectorLabel: string;
    vectorValue: string;
    students: Student[];
  }

  const duplicateClusters = useMemo<DuplicateCluster[]>(() => {
    if (!allStudents || allStudents.length === 0) return [];

    // Group students by standard getStudentUniqueKey evaluation
    const keyMap = new Map<string, Student[]>();
    for (const s of allStudents) {
      if (!s || s.isDeleted) continue;
      const key = getStudentUniqueKey(s);
      if (!key || key.startsWith('id_')) continue;
      if (!keyMap.has(key)) {
        keyMap.set(key, []);
      }
      keyMap.get(key)!.push(s);
    }

    const clusters: DuplicateCluster[] = [];
    keyMap.forEach((students, key) => {
      if (students.length > 1) {
        let vectorLabel = 'Duplicate Profile';
        let vectorValue = '';
        if (key.startsWith('scholar_')) {
          vectorLabel = 'Duplicate Scholar No';
          vectorValue = key.replace('scholar_', '');
        } else if (key.startsWith('person_')) {
          vectorLabel = 'Duplicate Profile (Name + Father + DOB)';
          const parts = key.split('_');
          vectorValue = parts.slice(1).join(' • ');
        }

        clusters.push({
          key,
          vectorLabel,
          vectorValue,
          students
        });
      }
    });

    // Also check secondary vector: duplicate scholar numbers if not already clustered
    const scholarMap = new Map<string, Student[]>();
    for (const s of allStudents) {
      if (!s || s.isDeleted) continue;
      const sch = String(s.rollNumber || (s as any).scholarNo || '').trim().toLowerCase();
      if (!sch) continue;
      if (!scholarMap.has(sch)) scholarMap.set(sch, []);
      scholarMap.get(sch)!.push(s);
    }
    scholarMap.forEach((students, sch) => {
      if (students.length > 1) {
        const alreadyInCluster = clusters.some(c => 
          c.vectorLabel === 'Duplicate Scholar No' && c.vectorValue.toLowerCase() === sch
        );
        if (!alreadyInCluster) {
          clusters.push({
            key: `scholar_${sch}`,
            vectorLabel: 'Duplicate Scholar No',
            vectorValue: students[0].rollNumber || (students[0] as any).scholarNo || sch,
            students
          });
        }
      }
    });

    return clusters;
  }, [allStudents]);

  const dashboardCount = useMemo(() => {
    if (!allStudents || allStudents.length === 0) return 0;
    return allStudents.filter(s => !s.isDeleted).length;
  }, [allStudents]);

  const registerCount = registers ? registers.length : 0;
  const backupCount = backups ? backups.length : 0;

  const searchIndex = totalStudents === 0 ? 'Empty' : 'Active';
  const cacheStatus = totalStudents === 0 ? 'Empty' : 'Active';

  const integrityText = useMemo(() => {
    if (totalStudents === 0) return 'Not Verified';
    if (!integrityStatus || !integrityStatus.verified) return 'Not Verified';
    if (integrityStatus.duplicatesRemoved === 0 && integrityStatus.repairsCount === 0) return 'Verified';
    return `Verified (${integrityStatus.duplicatesRemoved} Dups, ${integrityStatus.repairsCount} Repaired)`;
  }, [totalStudents, integrityStatus]);

  const lastSyncText = useMemo(() => {
    if (totalStudents === 0) return 'Never';
    const rawTs = lastSyncTimestamp || localStorage.getItem('sms_app_last_server_sync_timestamp');
    if (!rawTs || rawTs === 'never') return 'Never';
    const num = Number(rawTs);
    if (isNaN(num) || num <= 0) return 'Never';
    return new Date(num).toLocaleString('en-IN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }, [totalStudents, lastSyncTimestamp]);

  const lastBackupText = useMemo(() => {
    if (!backups || backups.length === 0) return 'Never';
    const latest = backups[0];
    const ts = latest.timestamp || latest.createdAt || latest.time;
    if (!ts) return 'Never';
    return new Date(ts).toLocaleString('en-IN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }, [backups]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    if (onRefresh) await onRefresh();
    await fetchDriveCount();
    setIsRefreshing(false);
  };

  return (
    <div className="surface-3d bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-3xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 dark:border-slate-800/60 pb-4">
        <div className="flex items-center gap-3">
          <DatabaseHealthShieldVector className="w-11 h-11 shrink-0 drop-shadow-sm" />
          <div>
            <h4 className="text-sm font-black uppercase tracking-widest text-slate-900 dark:text-white flex items-center gap-2">
              <span>Database Health Status</span>
            </h4>
            <p className="text-xs text-slate-500 leading-relaxed mt-0.5 font-bold">
              Live real-time diagnostics and status counters for active local database and server index.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onRunIntegrityCheck && (
            <button
              onClick={onRunIntegrityCheck}
              className="btn-3d btn-3d-success px-3.5 py-1.5 text-white text-xs font-black rounded-xl flex items-center gap-1.5"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Verify Integrity</span>
            </button>
          )}
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="btn-3d btn-3d-secondary p-2 rounded-xl text-slate-600 dark:text-slate-300"
            title="Refresh Health Indicators"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Grid of 11 Health Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {/* Total Students */}
        <div className="surface-3d-interactive p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Students</span>
            <TotalStudentsAvatarVector className="w-6 h-6 shrink-0" />
          </div>
          <span className="text-lg font-black text-slate-900 dark:text-white font-mono">{totalStudents}</span>
        </div>

        {/* Duplicate Students */}
        <div className="surface-3d-interactive p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Duplicate Students</span>
            <DatabaseHealthShieldVector className="w-6 h-6 shrink-0" />
          </div>
          <div>
            <span className={`text-lg font-black font-mono ${duplicateStudents > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`}>
              {duplicateStudents}
            </span>
            <button
              type="button"
              onClick={() => setShowDuplicateModal(true)}
              className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 underline underline-offset-2 mt-1 block cursor-pointer transition-colors"
            >
              View Details
            </button>
          </div>
        </div>

        {/* Dashboard Count */}
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Dashboard Count</span>
            <BackupRestoreVector className="w-6 h-6 shrink-0" />
          </div>
          <span className="text-lg font-black text-slate-900 dark:text-white font-mono">{dashboardCount}</span>
        </div>

        {/* Register Count */}
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Register Count</span>
            <RegisterManagementVector className="w-6 h-6 shrink-0" />
          </div>
          <span className="text-lg font-black text-slate-900 dark:text-white font-mono">{registerCount}</span>
        </div>

        {/* Drive Count */}
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Drive Count</span>
            <CloudDriveSyncVector className="w-6 h-6 shrink-0" />
          </div>
          <span className="text-lg font-black text-slate-900 dark:text-white font-mono">
            {isLoadingDrive ? '...' : driveCount}
          </span>
        </div>

        {/* Backup Count */}
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Backup Count</span>
            <BackupRestoreVector className="w-6 h-6 shrink-0" />
          </div>
          <span className="text-lg font-black text-slate-900 dark:text-white font-mono">{backupCount}</span>
        </div>

        {/* Search Index */}
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Search Index</span>
            <EmptyLedgerMagnifierVector className="w-6 h-6 shrink-0" />
          </div>
          <span className={`text-sm font-black ${searchIndex === 'Empty' ? 'text-slate-400' : 'text-teal-600 dark:text-teal-400'}`}>
            {searchIndex}
          </span>
        </div>

        {/* Cache */}
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Cache</span>
            <Layers className="w-4 h-4 text-cyan-500" />
          </div>
          <span className={`text-sm font-black ${cacheStatus === 'Empty' ? 'text-slate-400' : 'text-cyan-600 dark:text-cyan-400'}`}>
            {cacheStatus}
          </span>
        </div>

        {/* Integrity */}
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Integrity</span>
            <ShieldCheck className={`w-4 h-4 ${integrityText.startsWith('Verified') ? 'text-emerald-500' : 'text-slate-400'}`} />
          </div>
          <span className={`text-xs font-extrabold ${integrityText === 'Not Verified' ? 'text-slate-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {integrityText}
          </span>
        </div>

        {/* Last Sync */}
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between col-span-2 sm:col-span-1 md:col-span-2">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Last Sync</span>
            <Server className="w-4 h-4 text-blue-500" />
          </div>
          <span className={`text-xs font-bold font-mono ${lastSyncText === 'Never' ? 'text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>
            {lastSyncText}
          </span>
        </div>

        {/* Last Backup */}
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between col-span-2 sm:col-span-1 md:col-span-2">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Last Backup</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <span className={`text-xs font-bold font-mono ${lastBackupText === 'Never' ? 'text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>
            {lastBackupText}
          </span>
        </div>
      </div>

      {/* Duplicate Students Inspection Visual Tool Panel / Modal */}
      <AppModal
        isOpen={showDuplicateModal}
        onClose={() => setShowDuplicateModal(false)}
        zIndexClass="z-[9999]"
        maxWidthClass="max-w-4xl"
        plateClassName="max-h-[85vh] flex flex-col overflow-hidden"
      >
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  <Copy className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Duplicate Student Records Analysis</span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                      {duplicateClusters.length} {duplicateClusters.length === 1 ? 'Cluster' : 'Clusters'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Clustered duplicate student profiles evaluated via standard database unique keys and matching vectors.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDuplicateModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content Area */}
            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {duplicateClusters.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    No Duplicate Students Found
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    All student profiles in the database have unique identifiers (Samagra ID, Scholar Number, PEN, APAAR ID).
                  </p>
                </div>
              ) : (
                duplicateClusters.map((cluster, idx) => (
                  <div 
                    key={cluster.key || idx} 
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 overflow-hidden shadow-sm"
                  >
                    {/* Cluster Header with Indicator Vector */}
                    <div className="px-4 py-3 bg-slate-100/70 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-amber-500 text-white font-black text-xs flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300 dark:border-amber-800 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>{cluster.vectorLabel}</span>
                          {cluster.vectorValue && (
                            <span className="font-mono underline font-extrabold">: {cluster.vectorValue}</span>
                          )}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {cluster.students.length} Conflicting Profiles
                      </span>
                    </div>

                    {/* Profiles Grid / Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            <th className="py-2.5 px-3">#</th>
                            <th className="py-2.5 px-3">Full Name (नाम)</th>
                            <th className="py-2.5 px-3">Father's Name (पिता)</th>
                            <th className="py-2.5 px-3">Class (कक्षा)</th>
                            <th className="py-2.5 px-3">Scholar No (स्कॉलर नं)</th>
                            <th className="py-2.5 px-3">Samagra ID (समग्र)</th>
                            <th className="py-2.5 px-3">PEN / APAAR</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {cluster.students.map((st, sIdx) => {
                            const isScholarMatch = cluster.vectorLabel.includes('Scholar');
                            const isSamagraMatch = cluster.vectorLabel.includes('Samagra');

                            return (
                              <tr 
                                key={st.id || sIdx}
                                className="hover:bg-slate-100/60 dark:hover:bg-slate-800/60 transition-colors"
                              >
                                <td className="py-2.5 px-3 font-mono text-slate-400 font-bold">{sIdx + 1}</td>
                                <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                                  {st.studentName || '-'}
                                </td>
                                <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                                  {st.fatherName || '-'}
                                </td>
                                <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                                  {st.className || '-'}
                                </td>
                                <td className={`py-2.5 px-3 font-mono font-bold ${
                                  isScholarMatch 
                                    ? 'text-amber-700 dark:text-amber-300 bg-amber-100/60 dark:bg-amber-950/60 px-2 rounded' 
                                    : 'text-slate-700 dark:text-slate-300'
                                }`}>
                                  {st.rollNumber || (st as any).scholarNo || '-'}
                                </td>
                                <td className={`py-2.5 px-3 font-mono font-bold ${
                                  isSamagraMatch 
                                    ? 'text-amber-700 dark:text-amber-300 bg-amber-100/60 dark:bg-amber-950/60 px-2 rounded' 
                                    : 'text-slate-700 dark:text-slate-300'
                                }`}>
                                  {st.samagraId || '-'}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 text-[11px]">
                                  {st.penNumber || st.apaarId || '-'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                Tip: Run "Verify Integrity" from the health bar to automatically repair duplicate records.
              </span>
              <button
                type="button"
                onClick={() => setShowDuplicateModal(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Close Window
              </button>
            </div>
      </AppModal>
    </div>
  );
};

export default DatabaseHealthPanel;
