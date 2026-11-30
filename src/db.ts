/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import Dexie, { type Table } from 'dexie';
import { Student, BackupHistoryItem, AppUser, StudentRegister, StudentAuditLog } from './types';
import { createStudentSearchMatcher } from './lib/studentSearch';
import {
  initCloudAuthObserver,
  isCloudAuthSignedIn,
  getCloudAuthHeaders,
  updateCloudSyncStatus,
  getCanonicalStudentDocId,
  waitForPortalAuthReady,
  setPortalSyncToken,
  registerSilentPortalUpgrade,
} from './lib/cloudSqlSync';

export const DEFAULT_STUDENT_REGISTERS: StudentRegister[] = [
  { id: 'reg-1', name: 'Register 1', registerNumber: 1, scholarFrom: 1, scholarTo: 266, description: 'Scholar Nos. 001 - 266', status: 'active', createdAt: 1700000000000 },
  { id: 'reg-2', name: 'Register 2', registerNumber: 2, scholarFrom: 267, scholarTo: 550, description: 'Scholar Nos. 267 - 550', status: 'active', createdAt: 1700000000001 },
  { id: 'reg-3', name: 'Register 3', registerNumber: 3, scholarFrom: 551, scholarTo: 1210, description: 'Scholar Nos. 551 - 1210', status: 'active', createdAt: 1700000000002 },
  { id: 'reg-4', name: 'Register 4', registerNumber: 4, scholarFrom: 1211, scholarTo: 1871, description: 'Scholar Nos. 1211 - 1871', status: 'active', createdAt: 1700000000003 },
  { id: 'reg-5', name: 'Register 5', registerNumber: 5, scholarFrom: 1872, scholarTo: 2528, description: 'Scholar Nos. 1872 - 2528', status: 'active', createdAt: 1700000000004 },
  { id: 'reg-6', name: 'Register 6', registerNumber: 6, scholarFrom: 2529, scholarTo: 99999, description: 'Scholar Nos. 2529 - Current Running', status: 'active', createdAt: 1700000000005 },
];

export function parseValidStudentRegisters(raw: unknown): StudentRegister[] | null {
  try {
    const parsed = typeof raw === 'string' ? (raw.trim() ? JSON.parse(raw) : null) : raw;
    if (Array.isArray(parsed) && parsed.length > 0) {
      const valid = parsed.filter((r: any) => r && typeof r === 'object' && (r.id || r.registerNumber));
      return valid.length > 0 ? valid : null;
    }
  } catch {
    // ignore malformed registers payload
  }
  return null;
}

export class StudentDatabase extends Dexie {
  students!: Table<Student>;
  backups!: Table<{ id?: number; timestamp: number; payload: string; recordCount: number; type: 'auto' | 'manual' }>;
  users!: Table<AppUser>;
  auditLogs!: Table<StudentAuditLog>;

  constructor() {
    super('StudentDatabase');
    this.version(1).stores({
      students: '++id, studentName, className, admissionDate',
      backups: '++id, timestamp, recordCount, type',
      users: 'id, username, role, createdAt'
    });
    this.version(2).stores({
      students: '++id, studentName, className, admissionDate, samagraId, penNumber, apaarId, createdAt, updatedAt',
      backups: '++id, timestamp, recordCount, type',
      users: 'id, username, role, createdAt'
    });
    this.version(4).stores({
      students: '++id, studentName, className, admissionDate, samagraId, penNumber, apaarId, createdAt, updatedAt',
      backups: '++id, timestamp, recordCount, type',
      users: 'id, username, role, createdAt',
      auditLogs: 'id, timestamp, action, module, userId'
    });
    this.version(5).stores({
      students: '++id, studentName, className, admissionDate, samagraId, penNumber, apaarId, rollNumber, createdAt, updatedAt',
      backups: '++id, timestamp, recordCount, type',
      users: 'id, username, role, createdAt',
      auditLogs: 'id, timestamp, action, module, userId'
    }).upgrade(async tx => {
      // Dynamic resilient migration ensuring identifier keys and timestamps exist without data loss
      await tx.table('students').toCollection().modify((student: any) => {
        if (student.samagraId === undefined) student.samagraId = '';
        if (student.penNumber === undefined) student.penNumber = '';
        if (student.apaarId === undefined) student.apaarId = '';
        if (student.rollNumber === undefined) student.rollNumber = student.scholarNo || '';
        if (student.updatedAt === undefined) student.updatedAt = student.createdAt || Date.now();
      });
    });
  }
}

export const db = new StudentDatabase();

export const DEFAULT_USERS: AppUser[] = [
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

export function sanitizeUser<T extends Partial<AppUser>>(u: T): T {
  if (!u) return u;
  let fullName = u.fullName || '';
  if (
    fullName.includes('प्रशासक') ||
    fullName.includes('Administrator') ||
    fullName.includes('(Administrator)') ||
    u.id === 'admin' ||
    u.username === 'admin'
  ) {
    fullName = 'Developer';
  }
  return {
    ...u,
    fullName
  };
}

export async function ensureDefaultUsers(): Promise<AppUser[]> {
  try {
    let localBackupUsers: AppUser[] = [];
    try {
      const saved = localStorage.getItem('sms_app_persisted_users');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) localBackupUsers = parsed;
      }
    } catch (e) {}

    const existingUsers = await db.users.toArray();
    const userMap = new Map<string, AppUser>();

    DEFAULT_USERS.forEach(u => userMap.set(u.id, sanitizeUser(u)));
    localBackupUsers.forEach(u => {
      if (u && (u.id || u.username)) {
        userMap.set(u.id || u.username, sanitizeUser(u));
      }
    });
    existingUsers.forEach(u => {
      if (u && (u.id || u.username)) {
        userMap.set(u.id || u.username, sanitizeUser(u));
      }
    });

    const finalUsers = Array.from(userMap.values()).map(u => sanitizeUser(u));
    if (finalUsers.length > 0) {
      await db.users.bulkPut(finalUsers);
      localStorage.setItem('sms_app_persisted_users', JSON.stringify(finalUsers));
    }

    try {
      const curUserData = localStorage.getItem('sms_current_user_data');
      if (curUserData) {
        const parsed = JSON.parse(curUserData);
        const sanitized = sanitizeUser(parsed);
        localStorage.setItem('sms_current_user_data', JSON.stringify(sanitized));
      }
    } catch (e) {}

    return finalUsers;
  } catch (e) {
    try {
      const saved = localStorage.getItem('sms_app_persisted_users');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(u => sanitizeUser(u));
      }
    } catch (err) {}
    return DEFAULT_USERS.map(u => sanitizeUser(u));
  }
}

// Track local database changes and trigger automatic backup instantly on every data entry
const CHANGE_COUNTER_KEY = 'student_sms_change_counter';

export function getChangeCounter(): number {
  const val = localStorage.getItem(CHANGE_COUNTER_KEY);
  return val ? parseInt(val, 10) : 0;
}

export function resetChangeCounter(): void {
  localStorage.setItem(CHANGE_COUNTER_KEY, '0');
}

// Non-blocking background sync queue manager
let bgSyncTimer: ReturnType<typeof setTimeout> | null = null;
let isSyncingInProgress = false;

export function triggerBackgroundSync(delayMs = 300): void {
  if (bgSyncTimer) clearTimeout(bgSyncTimer);
  bgSyncTimer = setTimeout(async () => {
    if (isSyncingInProgress) return;
    isSyncingInProgress = true;
    try {
      await triggerAutomaticBackup();
      await pushDatabaseToServer();
    } catch (err) {
      console.warn('Background sync deferred:', err);
    } finally {
      isSyncingInProgress = false;
    }
  }, delayMs);
}

export async function incrementChangeCounter(): Promise<boolean> {
  let counter = getChangeCounter() + 1;
  localStorage.setItem(CHANGE_COUNTER_KEY, counter.toString());

  // Non-blocking background sync
  triggerBackgroundSync(100);

  return true;
}

// Single master backup filename used consistently across all exports
export const MASTER_BACKUP_FILENAME = 'Model_School_Dhar.json';

function notifyBackupsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('backups_updated'));
  }
}

// Trigger automatic backup to local IndexedDB (overwrites single master backup snapshot instantly)
export async function triggerAutomaticBackup(): Promise<number> {
  try {
    const rawStudents = await db.students.toArray();
    if (!Array.isArray(rawStudents)) return 0;
    const students = rawStudents.filter(s => s && !s.isDeleted && !isGhostOrDummyStudentRecord(s));
    if (students.length === 0) return 0;

    const nowTs = Date.now();
    const payloadObj = {
      version: 1,
      fileName: MASTER_BACKUP_FILENAME,
      timestamp: nowTs,
      students,
      changeCounter: getChangeCounter()
    };
    const payload = JSON.stringify(payloadObj);

    // Backup Integrity: Ensure payload is non-empty before overwriting existing backup
    if (!payload || payload.length < 10) return 0;

    await db.transaction('rw', db.backups, async () => {
      await db.backups.clear();
      await db.backups.put({
        id: 1,
        timestamp: nowTs,
        payload,
        recordCount: students.length,
        type: 'auto'
      });
    });

    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('sms_manual_backup_deleted');
      }
    } catch {}
    notifyBackupsUpdated();

    return 1;
  } catch (err) {
    console.error('Auto backup failed (previous backup preserved intact):', err);
    return 0;
  }
}

// Perform a manual backup, returning the JSON file content and overwriting the single master backup record
export async function triggerManualBackup(): Promise<{ fileContent: string; fileName: string }> {
  try {
    const rawStudents = await db.students.toArray();
    const students = rawStudents.filter(s => s && !s.isDeleted && !isGhostOrDummyStudentRecord(s));
    const nowTs = Date.now();
    const payloadObj = {
      version: 1,
      fileName: MASTER_BACKUP_FILENAME,
      timestamp: nowTs,
      students,
      changeCounter: getChangeCounter()
    };
    const fileContent = JSON.stringify(payloadObj, null, 2);

    // Backup Integrity: Verify payload before replacing existing single backup file
    if (!fileContent || fileContent.length < 10) {
      throw new Error('Failed to generate valid backup payload.');
    }

    await db.transaction('rw', db.backups, async () => {
      await db.backups.clear();
      await db.backups.put({
        id: 1,
        timestamp: nowTs,
        payload: JSON.stringify(payloadObj),
        recordCount: students.length,
        type: 'manual'
      });
    });

    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('sms_manual_backup_deleted');
      }
    } catch {}
    notifyBackupsUpdated();

    return { fileContent, fileName: MASTER_BACKUP_FILENAME };
  } catch (err) {
    console.error('Manual backup failed (previous backup preserved intact):', err);
    throw err;
  }
}

export function sortStudentsByScholarNo(list: Student[]): Student[] {
  if (!list || list.length <= 1) return list ? [...list] : [];

  // Linear O(N) extraction pipeline via Schwartzian transform to eliminate repeated regex parsing
  const mapped = list.map((item, index) => {
    const sNo = (item.rollNumber || (item as any).scholarNo || item.generatedTcDetails?.scholarNo || '').toString();
    const num = extractNumericScholarNo(sNo);
    return { item, sNo, num, index };
  });

  mapped.sort((a, b) => {
    if (a.num !== null && b.num !== null) {
      if (a.num !== b.num) return a.num - b.num;
    } else if (a.num !== null) {
      return -1;
    } else if (b.num !== null) {
      return 1;
    }
    const cmp = a.sNo.localeCompare(b.sNo, undefined, { numeric: true, sensitivity: 'base' });
    if (cmp !== 0) return cmp;
    return a.index - b.index;
  });

  return mapped.map(m => m.item);
}

export function getStudentUniqueKey(s: any): string {
  if (!s) return '';

  const scholar = (s.rollNumber || s.scholarNo || (s.generatedTcDetails && s.generatedTcDetails.scholarNo) || '').toString().trim();
  if (scholar) {
    return `scholar_${scholar}_id_${s.id ? s.id : 'new_' + Math.random().toString(36).substring(2, 7)}`;
  }
  if (s.id !== undefined && s.id !== null) {
    return `id_${s.id}`;
  }

  return '';
}

/**
 * Identifies blank or dummy placeholders (dashes, N/A, nil, null, Hindi blanks)
 * so unedited/partial inputs never wipe valid existing production data.
 */
export function isPlaceholderOrBlank(val: any): boolean {
  if (val === null || val === undefined) return true;
  const str = String(val).trim();
  if (!str) return true;
  const lower = str.toLowerCase();
  if (
    lower === '-' ||
    lower === '--' ||
    lower === '---' ||
    lower === '----' ||
    lower === '—' ||
    lower === '–' ||
    lower === '/' ||
    lower === '//' ||
    lower === 'nil' ||
    lower === 'null' ||
    lower === 'none' ||
    lower === 'n/a' ||
    lower === 'na' ||
    lower === 'undefined' ||
    lower === 'निरंक' ||
    lower === 'लागू नहीं' ||
    lower === 'शून्य' ||
    lower === 'कोई नहीं' ||
    lower === 'खाली'
  ) {
    return true;
  }
  // Only punctuation / dashes / symbols
  if (/^[.\-_/\\,;:*~`'"\s]+$/.test(str)) {
    return true;
  }
  return false;
}

/**
 * Detects ghost and dummy student records (including 1915-1969 dummy entries, test names, placeholders)
 */
export function isGhostOrDummyStudentRecord(s: any): boolean {
  if (!s || typeof s !== 'object') return true;
  const name = String(s.studentName || '').trim();
  const roll = String(s.rollNumber || (s as any).scholarNo || (s.generatedTcDetails && s.generatedTcDetails.scholarNo) || '').trim();
  const cleanRoll = roll.replace(/^#+/, '').trim();
  const remarks = String(s.remarks || '').trim();
  const rollInt = parseInt(cleanRoll, 10);

  // Match 1915-1969 dummy entries (exact dummy signature: recovered remarks tag or dummy ID/seed timestamp range)
  if (
    remarks.includes('रिकवर्ड रिकॉर्ड (1915-1969)') ||
    remarks.includes('(1915-1969)') ||
    (
      !isNaN(rollInt) &&
      rollInt >= 1915 &&
      rollInt <= 1969 &&
      (
        (Number(s.id) >= 20915 && Number(s.id) <= 20969) ||
        (Number(s.createdAt) >= 1700000000000 && Number(s.createdAt) <= 1700000060000)
      )
    )
  ) {
    return true;
  }

  // Match ghost dummy patterns (e.g. "बिना स्कॉलर छात्र", dummy labels)
  if (
    name.includes('बिना स्कॉलर') ||
    name.includes('बिना स्कालर') ||
    name === 'छात्र' ||
    name === 'विद्यार्थी' ||
    name.toLowerCase().includes('dummy') ||
    name.toLowerCase().includes('ghost')
  ) {
    return true;
  }

  // Match ghost placeholder roll numbers with dummy or missing attributes
  if (
    cleanRoll === '---' ||
    cleanRoll === '--' ||
    cleanRoll === '-' ||
    cleanRoll === '----' ||
    cleanRoll === '###' ||
    cleanRoll === '#---' ||
    cleanRoll === '#--' ||
    cleanRoll === '#-' ||
    cleanRoll === '0'
  ) {
    if (!name || name.includes('बिना स्कॉलर') || name === 'पिता' || isPlaceholderOrBlank(name) || name === 'छात्र') {
      return true;
    }
  }

  // Filter out static hardcoded dummy student fallbacks (specifically Scholar #150/ID 101 Rahul Verma and Scholar #600/ID 102 Anjali Sharma)
  if (
    name.includes('Rahul Verma') ||
    name.includes('Anjali Sharma') ||
    name.includes('राहुल वर्मा') ||
    name.includes('अंजलि शर्मा') ||
    name.includes('अंजली शर्मा') ||
    ((cleanRoll === '150' || s.id === 101 || (s.id as any) === '101') && (name.includes('Rahul') || name.includes('राहुल') || name.includes('Verma') || name.includes('वर्मा'))) ||
    ((cleanRoll === '600' || s.id === 102 || (s.id as any) === '102') && (name.includes('Anjali') || name.includes('अंजलि') || name.includes('अंजली') || name.includes('Sharma') || name.includes('शर्मा'))) ||
    ((cleanRoll === '1001' || cleanRoll === '1002') && (name === 'अभय सिंह' || name === 'विकास शर्मा'))
  ) {
    return true;
  }

  // Structural emptiness check: no valid name and placeholder roll
  if (isPlaceholderOrBlank(name) && (isPlaceholderOrBlank(roll) || cleanRoll === '---' || cleanRoll === '--')) {
    return true;
  }

  return false;
}

/**
 * Bidirectional Clock-Vector Conflict Resolution & Structural Null Guards:
 * - Logical merge matrix based on continuous updatedAt Unix vector tags.
 * - An incoming record containing an older or smaller updatedAt value NEVER overrides newer data.
 * - Immutable Filled-Field Guard: tightly preserves and holds valid filled values from
 *   the older record if the newer record contains blanks or placeholder dashes.
 */
export function mergeStudentRecords(existing: Student, incoming: Student): Student {
  const exScholar = cleanIdValue(existing?.rollNumber || (existing as any)?.scholarNo || existing?.generatedTcDetails?.scholarNo);
  const inScholar = cleanIdValue(incoming?.rollNumber || (incoming as any)?.scholarNo || incoming?.generatedTcDetails?.scholarNo);

  // Strict Guard: If scholar numbers do not match, treat as separate chronological entries for re-admission
  // Immediately stop any field-by-field merge loop or filled-field overwriting, and return records independently
  if (exScholar !== inScholar) {
    const exTime = Number(existing?.updatedAt || existing?.createdAt || 0);
    const inTime = Number(incoming?.updatedAt || incoming?.createdAt || 0);
    return inTime >= exTime ? incoming : existing;
  }

  const exTime = Number(existing.updatedAt || existing.createdAt || 0);
  const inTime = Number(incoming.updatedAt || incoming.createdAt || 0);

  // If incoming record has older timestamp, existing snapshot wins; otherwise incoming wins
  const primary = inTime >= exTime ? incoming : existing;
  const secondary = inTime >= exTime ? existing : incoming;

  const merged: Student = { ...secondary, ...primary };

  const fieldsToPreserve: (keyof Student | 'scholarNo')[] = [
    'studentName', 'fatherName', 'motherName', 'className', 'section', 'rollNumber', 'scholarNo',
    'dob', 'gender', 'mobile', 'address', 'samagraId', 'penNumber', 'apaarId',
    'religion', 'caste', 'subCaste', 'admissionDate', 'tcIssueDate', 'lastClassStudy',
    'lastClassYear', 'lastClassResult', 'remarks'
  ];

  for (const field of fieldsToPreserve) {
    const pVal = (primary as any)[field];
    const sVal = (secondary as any)[field];
    if (isPlaceholderOrBlank(pVal) && !isPlaceholderOrBlank(sVal)) {
      (merged as any)[field] = sVal;
    } else if (!isPlaceholderOrBlank(pVal)) {
      (merged as any)[field] = pVal;
    }
  }

  // Preserve generated TC details if present
  if (existing.generatedTcDetails || incoming.generatedTcDetails) {
    const exTc = existing.generatedTcDetails || {};
    const inTc = incoming.generatedTcDetails || {};
    const primaryTc = inTime >= exTime ? inTc : exTc;
    const secondaryTc = inTime >= exTime ? exTc : inTc;
    const mergedTc = { ...secondaryTc, ...primaryTc };

    for (const k of Object.keys(mergedTc)) {
      if (isPlaceholderOrBlank((primaryTc as any)[k]) && !isPlaceholderOrBlank((secondaryTc as any)[k])) {
        (mergedTc as any)[k] = (secondaryTc as any)[k];
      }
    }
    merged.generatedTcDetails = mergedTc as any;
  }

  // Preserve digital Scholar Register individual page details if present
  if (existing.scholarRegisterPage || incoming.scholarRegisterPage) {
    const exPage = existing.scholarRegisterPage || {};
    const inPage = incoming.scholarRegisterPage || {};
    const exPageTime = Number(exPage.updatedAt || exTime || 0);
    const inPageTime = Number(inPage.updatedAt || inTime || 0);
    const primaryPage = inPageTime >= exPageTime ? inPage : exPage;
    const secondaryPage = inPageTime >= exPageTime ? exPage : inPage;
    const mergedPage: Record<string, any> = { ...secondaryPage, ...primaryPage };

    for (const k of Object.keys(mergedPage)) {
      if (k === 'classRows') {
        const pRows = Array.isArray((primaryPage as any).classRows) ? (primaryPage as any).classRows : [];
        const sRows = Array.isArray((secondaryPage as any).classRows) ? (secondaryPage as any).classRows : [];
        mergedPage.classRows = pRows.length > 0 ? pRows : (sRows.length > 0 ? sRows : undefined);
      } else if (k !== 'updatedAt' && isPlaceholderOrBlank((primaryPage as any)[k]) && !isPlaceholderOrBlank((secondaryPage as any)[k])) {
        mergedPage[k] = (secondaryPage as any)[k];
      }
    }
    mergedPage.updatedAt = Math.max(exPageTime, inPageTime);
    merged.scholarRegisterPage = mergedPage as any;
  }

  if (existing.isTcGenerated && !incoming.isTcGenerated && !isPlaceholderOrBlank(existing.tcIssueDate) && isPlaceholderOrBlank(incoming.tcIssueDate)) {
    merged.isTcGenerated = true;
    merged.tcIssueDate = existing.tcIssueDate;
  }

  // Always keep rollNumber and legacy scholarNo synchronized so stale scholarNo never shadows a student
  if (merged.rollNumber && !isPlaceholderOrBlank(merged.rollNumber)) {
    (merged as any).scholarNo = String(merged.rollNumber).trim();
  } else if ((merged as any).scholarNo && !isPlaceholderOrBlank((merged as any).scholarNo)) {
    merged.rollNumber = String((merged as any).scholarNo).trim();
  }

  merged.updatedAt = Math.max(exTime, inTime);
  return merged;
}

import { formatSamagraId, formatApaarId, formatPenNumber, cleanIdValue, canonicalizeGender } from './lib/idFormatters';
export { canonicalizeGender };

export function deduplicateStudentsList(list: Student[]): Student[] {
  if (!Array.isArray(list) || list.length === 0) return [];

  const scholarMap = new Map<string, Student>();
  const idMap = new Map<number | string, Student>();
  const activeStudentsList: Student[] = [];

  list.forEach(s => {
    if (!s || s.isDeleted || isGhostOrDummyStudentRecord(s)) return;

    const scholar = cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo);
    const sid = s.id;

    if (scholar) {
      const existing = scholarMap.get(scholar);
      if (!existing) {
        const newRecord = { ...s };
        if (newRecord.rollNumber && !isPlaceholderOrBlank(newRecord.rollNumber)) {
          (newRecord as any).scholarNo = String(newRecord.rollNumber).trim();
        }
        scholarMap.set(scholar, newRecord);
        activeStudentsList.push(newRecord);
      } else {
        // Same scholar number duplicate: merge cleanly
        const merged = (s.updatedAt || 0) >= (existing.updatedAt || 0) 
          ? mergeStudentRecords(existing, s) 
          : mergeStudentRecords(s, existing);

        const idx = activeStudentsList.indexOf(existing);
        if (idx >= 0) {
          activeStudentsList[idx] = merged;
        }
        scholarMap.set(scholar, merged);
      }
    } else if (sid !== undefined && sid !== null) {
      const existing = idMap.get(sid);
      if (!existing) {
        const newRecord = { ...s };
        idMap.set(sid, newRecord);
        activeStudentsList.push(newRecord);
      } else {
        const merged = (s.updatedAt || 0) >= (existing.updatedAt || 0) 
          ? mergeStudentRecords(existing, s) 
          : mergeStudentRecords(s, existing);

        const idx = activeStudentsList.indexOf(existing);
        if (idx >= 0) {
          activeStudentsList[idx] = merged;
        }
        idMap.set(sid, merged);
      }
    } else {
      activeStudentsList.push({ ...s });
    }
  });

  // Guarantee unique primary IDs across distinct scholar records so Dexie bulkPut never overwrites a different scholar number
  const usedIds = new Set<number | string>();
  let maxNumericId = 0;
  for (const st of activeStudentsList) {
    if (typeof st.id === 'number' && !isNaN(st.id) && st.id > maxNumericId) {
      maxNumericId = st.id;
    }
  }
  for (const st of activeStudentsList) {
    if (st.id !== undefined && st.id !== null) {
      if (usedIds.has(st.id)) {
        maxNumericId += 1;
        st.id = maxNumericId;
      }
      usedIds.add(st.id);
    }
  }

  return sortStudentsByScholarNo(activeStudentsList);
}

// Restore from a backup payload (stringified JSON) with automatic deduplication
export async function restoreFromBackupPayload(jsonString: string): Promise<{ success: boolean; importedCount: number; error?: string }> {
  try {
    const data = JSON.parse(jsonString);
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid backup file structure.');
    }
    
    // Support either direct list of students or wrapped database payload
    let studentsToImport: Student[] = [];
    if (Array.isArray(data)) {
      studentsToImport = data;
    } else if (Array.isArray(data.students)) {
      studentsToImport = data.students;
    } else {
      throw new Error('No student records found in the backup file.');
    }

    // Validate students format
    for (const s of studentsToImport) {
      if (!s.studentName || !s.className) {
        throw new Error('Backup contains invalid student records (missing studentName or className).');
      }
    }

    // Deduplicate students inside the backup file itself before saving
    const studentMap = new Map<string, Student>();
    studentsToImport.forEach(s => {
      const { id, ...rest } = s;
      const key = getStudentUniqueKey(s);
      const normStudent: Student = {
        ...rest,
        studentName: normalizeHindiText(s.studentName),
        fatherName: normalizeHindiText(s.fatherName),
        motherName: normalizeHindiText(s.motherName),
        className: normalizeClassName(s.className),
        lastClassStudy: normalizeClassName(s.lastClassStudy),
        remarks: normalizeHindiText(s.remarks),
        religion: normalizeHindiText(s.religion),
        caste: normalizeHindiText(s.caste),
        subCaste: normalizeHindiText(s.subCaste),
        createdAt: s.createdAt || Date.now(),
        updatedAt: s.updatedAt || Date.now()
      };
      const existing = studentMap.get(key);
      if (!existing || (normStudent.updatedAt || 0) >= (existing.updatedAt || 0)) {
        studentMap.set(key, normStudent);
      }
    });

    const deduplicatedStudents = sortStudentsByScholarNo(Array.from(studentMap.values()));

    await db.transaction('rw', db.students, db.backups, async () => {
      await db.students.clear();
      await db.students.bulkAdd(deduplicatedStudents);

      const finalStudents = await db.students.toArray();
      await db.backups.clear();
      await db.backups.put({
        id: 1,
        timestamp: Date.now(),
        payload: JSON.stringify({ version: 1, timestamp: Date.now(), students: finalStudents, changeCounter: 0 }),
        recordCount: finalStudents.length,
        type: 'manual'
      });
    });

    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('sms_manual_backup_deleted');
      }
    } catch {}
    notifyBackupsUpdated();

    resetChangeCounter();
    localStorage.setItem('sms_app_pending_push', 'true');
    localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
    localStorage.setItem('sms_app_pending_push_restore', 'true');
    await pushDatabaseToServer(true);
    
    await addAuditLog({
      action: 'Restore',
      module: 'Backup & Recovery',
      source: 'Backup File Payload',
      details: `Restored ${deduplicatedStudents.length} student records from backup file.`
    });

    return { success: true, importedCount: deduplicatedStudents.length };
  } catch (err: any) {
    return { success: false, importedCount: 0, error: err.message || 'Unknown parsing error' };
  }
}

// Delete single backup snapshot item
export async function deleteBackupItem(id: number): Promise<boolean> {
  try {
    await db.backups.delete(id);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('sms_manual_backup_deleted', 'true');
      }
    } catch {}
    notifyBackupsUpdated();
    await pushDatabaseToServer();
    return true;
  } catch (err) {
    console.error('Failed to delete backup:', err);
    return false;
  }
}

// Add audit log entry
export async function addAuditLog(entry: Partial<StudentAuditLog>): Promise<void> {
  try {
    const log: StudentAuditLog = {
      id: entry.id || `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: entry.timestamp || Date.now(),
      dateStr: entry.dateStr || new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      userId: entry.userId || 'admin',
      userName: entry.userName || 'Developer',
      device: entry.device || (typeof navigator !== 'undefined' ? navigator.userAgent : 'Server/App'),
      browser: entry.browser || (typeof navigator !== 'undefined' ? (navigator.vendor || 'Standard Browser') : 'Browser'),
      module: entry.module || 'System',
      source: entry.source || 'App Interface',
      action: entry.action || 'Sync',
      studentId: entry.studentId,
      studentName: entry.studentName,
      scholarNo: entry.scholarNo,
      details: entry.details || 'System action completed.'
    };
    await db.auditLogs.put(log);
  } catch (err) {
    console.warn('Failed to save audit log entry:', err);
  }
}

// Get all audit logs
export async function getAuditLogs(): Promise<StudentAuditLog[]> {
  try {
    const logs = await db.auditLogs.toArray();
    return logs.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  } catch (err) {
    return [];
  }
}

// Clear audit logs
export async function clearAuditLogs(): Promise<void> {
  try {
    await db.auditLogs.clear();
  } catch (err) {
    console.warn('Failed to clear audit logs:', err);
  }
}

// Global async mutex lock so startup pulls, pushes, migrations, and integrity checks
// NEVER race or overwrite each other in IndexedDB.
let dbSyncLockChain: Promise<void> = Promise.resolve();

export function withDbSyncLock<T>(task: () => Promise<T>): Promise<T> {
  const previous = dbSyncLockChain;
  let releaseLock!: () => void;
  dbSyncLockChain = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });

  return previous
    .catch(() => {})
    .then(async () => {
      try {
        return await task();
      } finally {
        releaseLock();
      }
    });
}

// Verify student database integrity, enforce unique constraints, and remove invalid duplicates
export async function verifyDatabaseIntegrity(): Promise<{ verifiedCount: number; duplicatesRemoved: number; repairsCount: number }> {
  return withDbSyncLock(async () => {
    try {
      const allStudents = await db.students.toArray();
      let duplicatesRemoved = 0;
      let repairsCount = 0;

      const activeList: Student[] = [];
      const scholarMap = new Map<string, Student>();
      const idMap = new Map<number | string, Student>();
      const repairedConjunctItems: DevanagariConjunctFixItem[] = [];
      const activeRegisters =
        parseValidStudentRegisters(
          typeof localStorage !== 'undefined' ? localStorage.getItem('student_registers') : null
        ) || DEFAULT_STUDENT_REGISTERS;

      for (const s of allStudents) {
        if (!s || !s.studentName || s.isDeleted) {
          duplicatesRemoved++;
          continue;
        }

        let repaired = false;
        const normName = normalizeHindiText(s.studentName);
        const normFather = normalizeHindiText(s.fatherName);
        const normMother = normalizeHindiText(s.motherName);
        const normAddress = normalizeHindiText(s.address);
        const normReligion = normalizeHindiText(s.religion);
        const normCaste = normalizeHindiText(s.caste);
        const normSubCaste = normalizeHindiText(s.subCaste);
        const normRemarks = normalizeHindiText(s.remarks);
        const normClass = normalizeClassName(s.className);

        const conjunctFieldChanges: DevanagariConjunctFieldChange[] = [];
        const checkAndCollect = (fieldKey: string, fieldLabel: string, rawVal: string | undefined, normVal: string) => {
          const prev = String(rawVal || '');
          if (prev && normVal !== prev) {
            const patterns = detectDevanagariConjunctPatterns(prev);
            if (patterns.length > 0) {
              conjunctFieldChanges.push({
                fieldKey,
                fieldLabel,
                before: prev,
                after: normVal,
                matchedPatterns: patterns,
              });
            }
          }
        };
        checkAndCollect('studentName', 'छात्र का नाम', s.studentName, normName);
        checkAndCollect('fatherName', 'पिता का नाम', s.fatherName, normFather);
        checkAndCollect('motherName', 'माता का नाम', s.motherName, normMother);
        checkAndCollect('subCaste', 'उपजाति', s.subCaste, normSubCaste);
        checkAndCollect('caste', 'जाति', s.caste, normCaste);
        checkAndCollect('religion', 'धर्म', s.religion, normReligion);
        checkAndCollect('address', 'पता', s.address, normAddress);
        checkAndCollect('remarks', 'रिमार्क्स', s.remarks, normRemarks);

        if (
          normName !== (s.studentName || '') ||
          normFather !== (s.fatherName || '') ||
          normMother !== (s.motherName || '') ||
          normAddress !== (s.address || '') ||
          normReligion !== (s.religion || '') ||
          normCaste !== (s.caste || '') ||
          normSubCaste !== (s.subCaste || '') ||
          normRemarks !== (s.remarks || '') ||
          normClass !== (s.className || '')
        ) {
          s.studentName = normName;
          s.fatherName = normFather;
          s.motherName = normMother;
          s.address = normAddress;
          s.religion = normReligion;
          s.caste = normCaste;
          s.subCaste = normSubCaste;
          s.remarks = normRemarks;
          s.className = normClass;
          // Preserve existing timestamp so local normalization never appears "newer" than authoritative server edits
          s.updatedAt = s.updatedAt || s.createdAt || 0;
          repaired = true;
          repairsCount++;
        }

        if (conjunctFieldChanges.length > 0) {
          const schVal = String(s.rollNumber || (s as any).scholarNo || '').trim();
          repairedConjunctItems.push({
            studentId: s.id,
            scholarNo: schVal || 'N/A',
            studentName: s.studentName || '',
            fatherName: s.fatherName || '',
            className: s.className || '',
            registerName: getStudentRegister(schVal, activeRegisters)?.name || 'Unassigned',
            changes: conjunctFieldChanges,
          });
        }

        if (s.rollNumber && !isPlaceholderOrBlank(s.rollNumber)) {
          const cleanRollStr = String(s.rollNumber).trim();
          if ((s as any).scholarNo !== cleanRollStr) {
            (s as any).scholarNo = cleanRollStr;
            repaired = true;
            repairsCount++;
          }
        }

        const scholar = cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo);
        const sid = s.id;

        let existing: Student | undefined = undefined;

        // Unique constraint enforcement: ONLY check matching scholar number (or row id when no scholar)
        // Never check or merge across distinct scholar numbers based on identical student profile fields
        if (scholar) {
          if (scholarMap.has(scholar)) {
            existing = scholarMap.get(scholar);
          }
        } else if (sid !== undefined && sid !== null) {
          if (idMap.has(sid)) {
            existing = idMap.get(sid);
          }
        }

        if (!existing) {
          activeList.push(s);
          if (scholar) scholarMap.set(scholar, s);
          if (sid !== undefined && sid !== null) idMap.set(sid, s);
        } else {
          duplicatesRemoved++;
          const merged = (s.updatedAt || 0) >= (existing.updatedAt || 0) ? mergeStudentRecords(existing, s) : mergeStudentRecords(s, existing);
          const idx = activeList.indexOf(existing);
          if (idx >= 0) {
            activeList[idx] = merged;
          }
          if (scholar) scholarMap.set(scholar, merged);
          if (sid !== undefined && sid !== null) idMap.set(sid, merged);
        }
      }

      const sorted = sortStudentsByScholarNo(activeList);
      const usedIds = new Set<number | string>();
      let maxNumericId = 0;
      for (const st of sorted) {
        if (typeof st.id === 'number' && !isNaN(st.id) && st.id > maxNumericId) {
          maxNumericId = st.id;
        }
      }
      let idRepaired = false;
      for (const st of sorted) {
        if (st.id !== undefined && st.id !== null) {
          if (usedIds.has(st.id)) {
            maxNumericId += 1;
            st.id = maxNumericId;
            idRepaired = true;
          }
          usedIds.add(st.id);
        }
      }

      // Only rewrite IndexedDB if actual repairs/deduplication occurred
      if (duplicatesRemoved > 0 || repairsCount > 0 || idRepaired) {
        await db.transaction('rw', db.students, async () => {
          await db.students.clear();
          if (sorted.length > 0) {
            await db.students.bulkPut(sorted);
          }
        });
      }

      if (repairedConjunctItems.length > 0) {
        saveDevanagariConjunctFixReport({
          timestamp: Date.now(),
          totalScanned: sorted.length,
          totalFixedStudents: repairedConjunctItems.length,
          totalFixedFields: repairedConjunctItems.reduce((acc, item) => acc + item.changes.length, 0),
          items: repairedConjunctItems,
        });
      }

      return {
        verifiedCount: sorted.length,
        duplicatesRemoved,
        repairsCount
      };
    } catch (err) {
      console.error('Database integrity verification error:', err);
      return { verifiedCount: 0, duplicatesRemoved: 0, repairsCount: 0 };
    }
  });
}

/**
 * Permanent Data Loss Guard
 * Validates whether an operation that clears or reduces student count is safe.
 * If local count > 0 and new count === 0, blocks the operation unless explicitAdminAction is true.
 */
export async function assertDataLossProtection(
  newStudentsCount: number,
  operationName: string,
  explicitAdminAction = false
): Promise<boolean> {
  try {
    const rawList = await db.students.toArray();
    // Proactively purge any dummy/ghost records
    const dummyRecords = rawList.filter(s => isGhostOrDummyStudentRecord(s));
    if (dummyRecords.length > 0) {
      await db.students.bulkDelete(dummyRecords.map(s => s.id!).filter(Boolean));
    }
    const realStudents = rawList.filter(s => s && !isGhostOrDummyStudentRecord(s));
    const currentCount = realStudents.length;
    
    // Complete wipe protection
    if (currentCount > 0 && newStudentsCount === 0 && !explicitAdminAction) {
      const errorDetails = `[DATA LOSS PROTECTION BLOCKED] Operation "${operationName}" attempted to reduce student count from ${currentCount} to 0 without explicit administrator authorization.`;
      console.error(errorDetails);
      try {
        await addAuditLog({
          action: 'Sync',
          module: 'Database Protection System',
          source: operationName,
          details: errorDetails
        });
      } catch (e) {}
      return false; // Block operation!
    }

    // Abrupt reduction protection
    const reduction = currentCount - newStudentsCount;
    if (currentCount > 0 && reduction > 0 && !explicitAdminAction) {
      const percentDrop = (reduction / currentCount) * 100;
      // Block if more than 10% drop and reduction is more than 5 students
      if (percentDrop > 10 && reduction > 5) {
        const errorDetails = `[DATA LOSS PROTECTION BLOCKED] Operation "${operationName}" attempted a high-risk database reduction from ${currentCount} to ${newStudentsCount} students (dropped by ${percentDrop.toFixed(1)}%). Sync blocked.`;
        console.error(errorDetails);
        try {
          await addAuditLog({
            action: 'Sync',
            module: 'Database Protection System',
            source: operationName,
            details: errorDetails
          });
        } catch (e) {}
        return false; // Block operation!
      }
    }
  } catch (e) {
    console.error('Error checking Data Loss Protection:', e);
  }
  return true; // Safe to proceed
}

// Wipe entire database locally and on server
export async function wipeEntireDatabase(explicitAdminAction = false): Promise<boolean> {
  try {
    const safe = await assertDataLossProtection(0, 'wipeEntireDatabase', explicitAdminAction);
    if (!safe) return false;

    await db.transaction('rw', db.students, db.backups, db.auditLogs, async () => {
      await db.students.clear();
      await db.backups.clear();
      await db.auditLogs.clear();
    });

    clearPendingDeletedKeys();
    resetChangeCounter();

    localStorage.removeItem('sms_app_last_server_sync_timestamp');
    localStorage.removeItem('sms_app_local_db_revision');
    localStorage.removeItem('sms_app_local_db_hash');
    localStorage.removeItem('sms_app_pending_push');
    localStorage.removeItem('sms_app_pending_push_at');
    localStorage.removeItem('sms_app_pending_push_restore');

    // Wipe authoritative Cloud SQL database globally when authenticated
    const authHeaders = await getCloudAuthHeaders();
    if (authHeaders) {
      await fetch(`/api/sync/wipe?_t=${Date.now()}`, {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: authHeaders,
      }).catch(() => {});
    }

    // Save audit log for database wipe action
    await addAuditLog({
      action: 'Wipe',
      module: 'Database Administration',
      source: 'System Reset',
      details: 'Entire student database was permanently reset and cleared.'
    });

    return true;
  } catch (err) {
    console.error("Failed to wipe database completely:", err);
    return false;
  }
}

export const DEVANAGARI_CONJUNCT_FIX_REPORT_KEY = 'sms_devanagari_conjunct_fix_report_v1';

export interface DevanagariConjunctFieldChange {
  fieldKey: string;
  fieldLabel: string;
  before: string;
  after: string;
  matchedPatterns: string[];
}

export interface DevanagariConjunctFixItem {
  studentId?: number | string;
  scholarNo: string;
  studentName: string;
  fatherName: string;
  className: string;
  registerName: string;
  changes: DevanagariConjunctFieldChange[];
}

export interface DevanagariConjunctFixReport {
  timestamp: number;
  totalScanned: number;
  totalFixedStudents: number;
  totalFixedFields: number;
  items: DevanagariConjunctFixItem[];
}

interface DevanagariConjunctRule {
  id: string;
  label: string;
  rawRegex: RegExp;
  anyRegex: RegExp;
  replaceRegex: RegExp;
  replacement: string;
}

/**
 * Standard Modern Hindi Half-Form Conjunct Rules (using Unicode ZWJ U+200D after Virama):
 * Keeps khadi-pai half-forms cleanly distinct side-by-side (e.g. अश्विन -> अश्‍विन, विश्वनाथ -> विश्‍वनाथ,
 * पश्चिम -> पश्‍चिम, शक्ति -> शक्‍ति, उत्तम -> उत्‍तम, पल्लवी -> पल्‍लवी) while preserving
 * core Devanagari aksharas (क्ष, त्र, ज्ञ, श्र, rakar, reph) and keeping 'ि' matra ordering 100% intact.
 */
const DEVANAGARI_CONJUNCT_RULES: DevanagariConjunctRule[] = [
  {
    id: 'shva',
    label: 'श्व → श्‍व',
    rawRegex: /\u0936\u094D\u0935/,
    anyRegex: /\u0936\u094D\u200D?\u0935/,
    replaceRegex: /\u0936\u094D\u200D?\u0935/g,
    replacement: '\u0936\u094D\u200D\u0935',
  },
  {
    id: 'shcha',
    label: 'श्च → श्‍च',
    rawRegex: /\u0936\u094D\u091A/,
    anyRegex: /\u0936\u094D\u200D?\u091A/,
    replaceRegex: /\u0936\u094D\u200D?\u091A/g,
    replacement: '\u0936\u094D\u200D\u091A',
  },
  {
    id: 'shna',
    label: 'श्न → श्‍न',
    rawRegex: /\u0936\u094D\u0928/,
    anyRegex: /\u0936\u094D\u200D?\u0928/,
    replaceRegex: /\u0936\u094D\u200D?\u0928/g,
    replacement: '\u0936\u094D\u200D\u0928',
  },
  {
    id: 'shla',
    label: 'श्ल → श्‍ल',
    rawRegex: /\u0936\u094D\u0932/,
    anyRegex: /\u0936\u094D\u200D?\u0932/,
    replaceRegex: /\u0936\u094D\u200D?\u0932/g,
    replacement: '\u0936\u094D\u200D\u0932',
  },
  {
    id: 'shchha',
    label: 'श्छ → श्‍छ',
    rawRegex: /\u0936\u094D\u091B/,
    anyRegex: /\u0936\u094D\u200D?\u091B/,
    replaceRegex: /\u0936\u094D\u200D?\u091B/g,
    replacement: '\u0936\u094D\u200D\u091B',
  },
  {
    id: 'shma',
    label: 'श्म → श्‍म',
    rawRegex: /\u0936\u094D\u092E/,
    anyRegex: /\u0936\u094D\u200D?\u092E/,
    replaceRegex: /\u0936\u094D\u200D?\u092E/g,
    replacement: '\u0936\u094D\u200D\u092E',
  },
  {
    id: 'kta',
    label: 'क्त → क्‍त',
    rawRegex: /\u0915\u094D\u0924/,
    anyRegex: /\u0915\u094D\u200D?\u0924/,
    replaceRegex: /\u0915\u094D\u200D?\u0924/g,
    replacement: '\u0915\u094D\u200D\u0924',
  },
  {
    id: 'kka',
    label: 'क्क → क्‍क',
    rawRegex: /\u0915\u094D\u0915/,
    anyRegex: /\u0915\u094D\u200D?\u0915/,
    replaceRegex: /\u0915\u094D\u200D?\u0915/g,
    replacement: '\u0915\u094D\u200D\u0915',
  },
  {
    id: 'tta',
    label: 'त्त → त्‍त',
    rawRegex: /\u0924\u094D\u0924/,
    anyRegex: /\u0924\u094D\u200D?\u0924/,
    replaceRegex: /\u0924\u094D\u200D?\u0924/g,
    replacement: '\u0924\u094D\u200D\u0924',
  },
  {
    id: 'lla',
    label: 'ल्ल → ल्‍ल',
    rawRegex: /\u0932\u094D\u0932/,
    anyRegex: /\u0932\u094D\u200D?\u0932/,
    replaceRegex: /\u0932\u094D\u200D?\u0932/g,
    replacement: '\u0932\u094D\u200D\u0932',
  },
];

const HINDI_CONJUNCT_STUDENT_FIELDS: Array<{ key: keyof Student; label: string }> = [
  { key: 'studentName', label: 'छात्र का नाम' },
  { key: 'fatherName', label: 'पिता का नाम' },
  { key: 'motherName', label: 'माता का नाम' },
  { key: 'subCaste', label: 'उपजाति' },
  { key: 'caste', label: 'जाति' },
  { key: 'religion', label: 'धर्म' },
  { key: 'address', label: 'पता' },
  { key: 'remarks', label: 'रिमार्क्स' },
];

export function detectDevanagariConjunctPatterns(val: string | undefined | null, includeAlreadyFormatted = false): string[] {
  if (!val) return [];
  const str = val.toString().normalize('NFC');
  const matched: string[] = [];
  for (const rule of DEVANAGARI_CONJUNCT_RULES) {
    const rx = includeAlreadyFormatted ? rule.anyRegex : rule.rawRegex;
    if (rx.test(str)) {
      matched.push(rule.label);
    }
  }
  return matched;
}

/**
 * Formats Devanagari text so traditional fused conjuncts (श्व, श्च, श्न, श्ल, श्छ, श्म, क्त, क्क, त्त, ल्ल)
 * render with crisp, distinct half-forms side-by-side (e.g. अश्विन -> अश्‍विन) via Unicode ZWJ (U+200D),
 * without altering spaces or cursor-safe typing boundaries.
 */
export function formatCleanDevanagariConjuncts(val: string | undefined | null): string {
  if (!val) return '';
  let out = val
    .toString()
    .normalize('NFC')
    // Remove junk invisible chars & stray ZWNJ/ZWJ first, then re-apply exact clean ZWJ rules
    .replace(/[\u200B\u200C\u200D\uFEFF\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, '');

  if (!out.includes('\u094D')) {
    return out;
  }

  for (const rule of DEVANAGARI_CONJUNCT_RULES) {
    out = out.replace(rule.replaceRegex, rule.replacement);
  }
  return out;
}

export function saveDevanagariConjunctFixReport(report: DevanagariConjunctFixReport): void {
  try {
    localStorage.setItem(DEVANAGARI_CONJUNCT_FIX_REPORT_KEY, JSON.stringify(report));
  } catch {
    // ignore storage quota errors
  }
}

export function getSavedDevanagariConjunctFixReport(): DevanagariConjunctFixReport | null {
  try {
    const raw = localStorage.getItem(DEVANAGARI_CONJUNCT_FIX_REPORT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.items)) {
      return parsed as DevanagariConjunctFixReport;
    }
  } catch {
    // ignore corrupted cache
  }
  return null;
}

/**
 * Scans any student array (live IndexedDB list) to return EVERY student whose Hindi fields
 * contain (or need) the clean half-form conjunct rule — enabling instant manual verification.
 */
export function scanDevanagariConjunctStudents(
  students: Student[],
  registers?: StudentRegister[]
): {
  affectedStudents: DevanagariConjunctFixItem[];
  pendingFixCount: number;
  alreadyAppliedCount: number;
} {
  const affectedStudents: DevanagariConjunctFixItem[] = [];
  let pendingFixCount = 0;
  let alreadyAppliedCount = 0;
  const activeRegisters =
    registers && registers.length > 0
      ? registers
      : parseValidStudentRegisters(
          typeof localStorage !== 'undefined' ? localStorage.getItem('student_registers') : null
        ) || DEFAULT_STUDENT_REGISTERS;

  for (const s of students) {
    if (!s || s.isDeleted) continue;
    const changes: DevanagariConjunctFieldChange[] = [];
    let studentHasPending = false;

    for (const f of HINDI_CONJUNCT_STUDENT_FIELDS) {
      const rawVal = String((s as any)[f.key] || '');
      if (!rawVal) continue;
      const allPatterns = detectDevanagariConjunctPatterns(rawVal, true);
      if (allPatterns.length === 0) continue;

      const rawUnfixed = rawVal.replace(/\u200D/g, '');
      const cleanFormatted = formatCleanDevanagariConjuncts(rawVal);
      if (cleanFormatted !== rawVal) {
        studentHasPending = true;
      }
      changes.push({
        fieldKey: String(f.key),
        fieldLabel: f.label,
        before: rawUnfixed,
        after: cleanFormatted,
        matchedPatterns: allPatterns,
      });
    }

    if (changes.length > 0) {
      if (studentHasPending) pendingFixCount++;
      else alreadyAppliedCount++;
      const schVal = String(s.rollNumber || (s as any).scholarNo || '').trim();
      affectedStudents.push({
        studentId: s.id,
        scholarNo: schVal || 'N/A',
        studentName: s.studentName || '',
        fatherName: s.fatherName || '',
        className: s.className || '',
        registerName: getStudentRegister(schVal, activeRegisters)?.name || 'Unassigned',
        changes,
      });
    }
  }

  return { affectedStudents, pendingFixCount, alreadyAppliedCount };
}

/**
 * Scans the entire IndexedDB students table, repairs any remaining fused Devanagari conjuncts
 * across all Hindi text fields, saves the per-student audit report, and triggers delta cloud push
 * ONLY for the modified student records.
 */
export async function repairDevanagariConjunctsInDatabase(
  registers?: StudentRegister[]
): Promise<DevanagariConjunctFixReport> {
  const report = await withDbSyncLock(async () => {
    const allStudents = await db.students.toArray();
    const fixedItems: DevanagariConjunctFixItem[] = [];
    const studentsToUpdate: Student[] = [];
    const now = Date.now();
    const activeRegisters =
      registers && registers.length > 0
        ? registers
        : parseValidStudentRegisters(
            typeof localStorage !== 'undefined' ? localStorage.getItem('student_registers') : null
          ) || DEFAULT_STUDENT_REGISTERS;

    for (const s of allStudents) {
      if (!s || s.isDeleted) continue;
      const changes: DevanagariConjunctFieldChange[] = [];
      let modified = false;
      const updatedStudent: Student = { ...s };

      for (const f of HINDI_CONJUNCT_STUDENT_FIELDS) {
        const rawVal = String((s as any)[f.key] || '');
        if (!rawVal) continue;
        const cleanVal = normalizeHindiText(rawVal);
        if (cleanVal !== rawVal) {
          const patterns = detectDevanagariConjunctPatterns(rawVal, true);
          (updatedStudent as any)[f.key] = cleanVal;
          modified = true;
          if (patterns.length > 0) {
            changes.push({
              fieldKey: String(f.key),
              fieldLabel: f.label,
              before: rawVal.replace(/\u200D/g, ''),
              after: cleanVal,
              matchedPatterns: patterns,
            });
          }
        }
      }

      if (modified) {
        updatedStudent.updatedAt = now;
        studentsToUpdate.push(updatedStudent);
        if (changes.length > 0) {
          const schVal = String(updatedStudent.rollNumber || (updatedStudent as any).scholarNo || '').trim();
          fixedItems.push({
            studentId: updatedStudent.id,
            scholarNo: schVal || 'N/A',
            studentName: updatedStudent.studentName || '',
            fatherName: updatedStudent.fatherName || '',
            className: updatedStudent.className || '',
            registerName: getStudentRegister(schVal, activeRegisters)?.name || 'Unassigned',
            changes,
          });
        }
      }
    }

    if (studentsToUpdate.length > 0) {
      await db.transaction('rw', db.students, async () => {
        await db.students.bulkPut(studentsToUpdate);
      });
    }

    const result: DevanagariConjunctFixReport = {
      timestamp: now,
      totalScanned: allStudents.filter((st) => st && !st.isDeleted).length,
      totalFixedStudents: fixedItems.length,
      totalFixedFields: fixedItems.reduce((acc, item) => acc + item.changes.length, 0),
      items: fixedItems,
    };

    if (fixedItems.length > 0) {
      saveDevanagariConjunctFixReport(result);
    }

    return { result, updatedCount: studentsToUpdate.length };
  });

  if (report.updatedCount > 0) {
    // Delta-only sync: pushes ONLY the few repaired student docs to Cloud Firestore / server
    pushDatabaseToServer().catch(() => {});
  }

  return report.result;
}

/**
 * Normalizes Devanagari / Hindi Unicode strings:
 * 1. NFC Canonical Composition + clean modern half-form ZWJ for fused conjuncts (श्व -> श्‍व, etc.)
 * 2. Strips junk zero-width/non-breaking spaces
 * 3. Collapses spaces
 */
export function normalizeHindiText(val: string | undefined | null): string {
  if (!val) return '';
  return formatCleanDevanagariConjuncts(val.toString())
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes Hindi / Devanagari strings for search comparisons:
 * Strips ZWJ/ZWNJ, removes nuktas, and unifies anusvara/chandrabindu so searching "अश्विन"
 * matches "अश्‍विन" seamlessly.
 */
export function normalizeHindiForSearch(val: string | undefined | null): string {
  if (!val) return '';
  return normalizeHindiText(val)
    .toLowerCase()
    .replace(/[\u200C\u200D]/g, '') // strip ZWJ/ZWNJ for seamless matching
    .replace(/\u093C/g, '') // remove nukta
    .replace(/[\u0900\u0901\u0902]/g, '\u0902') // unify short anusvara, chandrabindu and anusvara
    .replace(/\u0903/g, '') // remove visarga
    .replace(/\u094D/g, '') // strip halant for seamless character matching
    .trim();
}

export function normalizeHinglishToHindi(text: string): string {
  if (!text) return '';
  let lower = text.toLowerCase().trim();
  // Phonetic rule mapping for common English/Hinglish keys to Devanagari sounds
  lower = lower.replace(/sh/g, 'श').replace(/ch/g, 'च');
  lower = lower.replace(/aa/g, 'ा').replace(/ee/g, 'ी').replace(/oo/g, 'ू');
  lower = lower.replace(/r/g, 'र').replace(/m/g, 'म').replace(/n/g, 'न');
  lower = lower.replace(/s/g, 'स').replace(/v/g, 'व').replace(/w/g, 'व');
  lower = lower.replace(/k/g, 'क').replace(/g/g, 'ग').replace(/j/g, 'ज');
  lower = lower.replace(/t/g, 'त').replace(/d/g, 'द').replace(/p/g, 'प');
  lower = lower.replace(/b/g, 'ब').replace(/h/g, 'ह').replace(/y/g, 'य');
  return lower;
}

/**
 * Normalizes className and lastClassStudy strictly to standard Devanagari Hindi notation:
 * '6 वी', '7 वी', '8 वी', '9 वी', '10 वी', '11 वी', '12 वी' (or using '6 टी' if explicitly written with 'टी').
 * Strictly ensures a space exists between the class integer number and the Devanagari suffix text token.
 */
export function normalizeClassName(val: string | undefined | null): string {
  if (!val) return '';
  let str = val.toString().trim();
  if (!str) return '';

  // Convert Hindi numerals (०-९) to English digits
  const hindiDigits: Record<string, string> = {
    '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
    '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
  };
  str = str.replace(/[०-९]/g, d => hindiDigits[d] || d);

  // Strip school names, institution keywords, and "कक्षा" / "class" prefixes
  str = str.replace(/(?:govt\.?|government|model|school|विद्यालय|संस्था|शा\.?मा\.?वि\.?|शा\.?उ\.?मा\.?वि\.?|शा\.?प्रा\.?वि\.?|शासकीय|माध्यमिक|प्राथमिक|उच्चतर)/gi, ' ');
  str = str.replace(/(?:कक्षा|class|cls\.?|std\.?)/gi, ' ').trim();

  const lower = str.toLowerCase();

  // Check Roman Numerals first with word boundary
  if (/\b(xii)\b/i.test(lower)) return '12 वी';
  if (/\b(xi)\b/i.test(lower)) return '11 वी';
  if (/\b(ix)\b/i.test(lower)) return '9 वी';
  if (/\b(x)\b/i.test(lower)) return '10 वी';
  if (/\b(viii)\b/i.test(lower)) return '8 वी';
  if (/\b(vii)\b/i.test(lower)) return '7 वी';
  if (/\b(vi)\b/i.test(lower)) {
    if (/टी|\bt\b/i.test(str)) return '6 टी';
    return '6 वी';
  }

  // Check Class numbers (10, 11, 12 before 1)
  if (/\b12\b/.test(lower) || /12\s*(?:वी|th|v)?/i.test(str)) return '12 वी';
  if (/\b11\b/.test(lower) || /11\s*(?:वी|th|v)?/i.test(str)) return '11 वी';
  if (/\b10\b/.test(lower) || /10\s*(?:वी|th|v)?/i.test(str)) return '10 वी';
  if (/\b9\b/.test(lower) || /9\s*(?:वी|th|v)?/i.test(str)) return '9 वी';
  if (/\b8\b/.test(lower) || /8\s*(?:वी|th|v)?/i.test(str)) return '8 वी';
  if (/\b7\b/.test(lower) || /7\s*(?:वी|th|v)?/i.test(str)) return '7 वी';
  if (/\b6\b/.test(lower) || /6\s*(?:वी|टी|th|t|v)?/i.test(str)) {
    if (/टी|\bt\b/i.test(str)) return '6 टी';
    return '6 वी';
  }

  // Ensure a space exists between class integer number and Devanagari suffix token if any other class format
  const generalMatch = str.match(/(\d+)\s*[-_]?\s*(वी|टी)/);
  if (generalMatch) {
    return `${generalMatch[1]} ${generalMatch[2]}`;
  }

  return str;
}

/**
 * Auto-recovers any missing student records from local IndexedDB backups,
 * normalizes all Devanagari text and class names, and pushes the consolidated dataset to the server.
 */
export async function migrateAndRecoverData(): Promise<number> {
  return withDbSyncLock(async () => {
    try {
      const currentStudents = await db.students.toArray();

      const studentMap = new Map<string, Student>();

      const addOrMergeStudent = (s: Student) => {
        if (!s || !s.studentName) return;
        const key = getStudentUniqueKey(s);
        const existing = studentMap.get(key);

        const normStudent: Student = {
          ...s,
          studentName: normalizeHindiText(s.studentName),
          fatherName: normalizeHindiText(s.fatherName),
          motherName: normalizeHindiText(s.motherName),
          className: normalizeClassName(s.className),
          lastClassStudy: normalizeClassName(s.lastClassStudy),
          remarks: normalizeHindiText(s.remarks),
          religion: normalizeHindiText(s.religion),
          caste: normalizeHindiText(s.caste),
          subCaste: normalizeHindiText(s.subCaste),
          updatedAt: s.updatedAt || s.createdAt || 0
        };

        if (!existing) {
          studentMap.set(key, normStudent);
        } else {
          if ((normStudent.updatedAt || 0) >= (existing.updatedAt || 0)) {
            studentMap.set(key, mergeStudentRecords(existing, normStudent));
          } else {
            studentMap.set(key, mergeStudentRecords(normStudent, existing));
          }
        }
      };

      // Process current DB students only (never pull from historical backups)
      currentStudents.forEach(addOrMergeStudent);

      const mergedStudents = deduplicateStudentsList(Array.from(studentMap.values()));

      const safe = await assertDataLossProtection(mergedStudents.length, 'migrateAndRecoverData');
      if (!safe) return currentStudents.length;

      await db.transaction('rw', db.students, async () => {
        await db.students.clear();
        if (mergedStudents.length > 0) {
          await db.students.bulkPut(mergedStudents);
        }
      });

      return mergedStudents.length;
    } catch (err) {
      console.error('Data migration error:', err);
      return await db.students.count();
    }
  });
}

// Fast search function - handles query on multiple fields in-memory or using simple queries
export async function searchStudents(
  query: string,
  className: string,
  section: string,
  gender: string,
  sortBy: string = 'rollNumber',
  sortOrder: 'asc' | 'desc' = 'asc',
  religion: string = '',
  caste: string = '',
  subCaste: string = '',
  missingField: string = ''
): Promise<Student[]> {
  let collection = db.students.toCollection();

  // Load all active records and filter in memory to allow full text contains search on multiple fields.
  let results = (await collection.toArray()).filter(s => s && !s.isDeleted && !isGhostOrDummyStudentRecord(s));

  if (query) {
    const matcher = createStudentSearchMatcher(query);
    results = results.filter(matcher);
  }

  // Filter by Class (exact)
  if (className) {
    results = results.filter(s => s.className === className);
  }

  // Filter by Section (exact)
  if (section) {
    results = results.filter(s => s.section === section);
  }

  // Filter by Gender (exact)
  if (gender) {
    results = results.filter(s => s.gender === gender);
  }

  // Filter by Religion
  if (religion) {
    results = results.filter(s => (s.religion || '').trim() === religion.trim());
  }

  // Filter by Caste
  if (caste) {
    results = results.filter(s => (s.caste || '').trim() === caste.trim());
  }

  // Filter by SubCaste
  if (subCaste) {
    results = results.filter(s => (s.subCaste || '').trim() === subCaste.trim());
  }

  // Filter by Missing Fields (for finding incomplete student records)
  if (missingField) {
    results = results.filter(s => {
      if (missingField === 'caste') return !s.caste || !s.caste.trim();
      if (missingField === 'subCaste') return !s.subCaste || !s.subCaste.trim();
      if (missingField === 'religion') return !s.religion || !s.religion.trim();
      if (missingField === 'samagraId') return !s.samagraId || !s.samagraId.trim();
      if (missingField === 'penNumber') return !s.penNumber || !s.penNumber.trim();
      if (missingField === 'apaarId') return !s.apaarId || !s.apaarId.trim();
      if (missingField === 'dob') return !s.dob || !s.dob.trim();
      if (missingField === 'mobile') return !s.mobile || !s.mobile.trim();
      if (missingField === 'rollNumber') return !s.rollNumber || !s.rollNumber.trim();
      if (missingField === 'any') {
        return (
          !s.caste?.trim() ||
          !s.subCaste?.trim() ||
          !s.religion?.trim() ||
          !s.samagraId?.trim() ||
          !s.penNumber?.trim() ||
          !s.apaarId?.trim() ||
          !s.dob?.trim() ||
          !s.mobile?.trim() ||
          !s.rollNumber?.trim()
        );
      }
      return true;
    });
  }

  // Sorting
  results.sort((a, b) => {
    let valA = (a[sortBy as keyof Student] || '').toString().toLowerCase();
    let valB = (b[sortBy as keyof Student] || '').toString().toLowerCase();

    // If numerical sorting by Scholar Number / Roll Number
    if (sortBy === 'rollNumber') {
      const sNoA = a.rollNumber || a.generatedTcDetails?.scholarNo || '';
      const sNoB = b.rollNumber || b.generatedTcDetails?.scholarNo || '';
      const numA = extractNumericScholarNo(sNoA);
      const numB = extractNumericScholarNo(sNoB);
      if (numA !== null && numB !== null) {
        if (numA !== numB) {
          return sortOrder === 'asc' ? numA - numB : numB - numA;
        }
      } else if (numA !== null) {
        return sortOrder === 'asc' ? -1 : 1;
      } else if (numB !== null) {
        return sortOrder === 'asc' ? 1 : -1;
      }
    }

    if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
    if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
    return 0;
  });

  return results;
}

// Local pending deletion key management for reliable sync
export function getPendingDeletedKeys(): string[] {
  try {
    const raw = localStorage.getItem('sms_app_pending_deleted_keys');
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return [];
}

export function addPendingDeletedKey(key: string) {
  if (!key) return;
  const list = getPendingDeletedKeys();
  if (!list.includes(key)) {
    list.push(key);
    localStorage.setItem('sms_app_pending_deleted_keys', JSON.stringify(list));
    localStorage.setItem('sms_app_pending_push', 'true');
    localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
  }
}

export function clearPendingDeletedKeys() {
  localStorage.removeItem('sms_app_pending_deleted_keys');
}

export function recordStudentDeletionKeys(student: Partial<Student> | null | undefined): string[] {
  if (!student) return [];
  const keys: string[] = [];
  const uniqueK = getStudentUniqueKey(student);
  if (uniqueK) keys.push(uniqueK);
  const canonicalDocId = getCanonicalStudentDocId(student);
  if (canonicalDocId) keys.push(canonicalDocId);
  const cleanScholar = cleanIdValue(
    student.rollNumber || (student as any).scholarNo || student.generatedTcDetails?.scholarNo || ''
  );
  if (cleanScholar) keys.push(cleanScholar);
  if (student.id !== undefined && student.id !== null) {
    keys.push(`id_${student.id}`);
    keys.push(String(student.id));
  }
  const deduped = Array.from(new Set(keys.filter(Boolean)));
  deduped.forEach((k) => addPendingDeletedKey(k));
  return deduped;
}

export function removePendingDeletedKeysForScholar(scholarNo: string, rowId?: number | string) {
  const cleanSch = cleanIdValue(scholarNo);
  const list = getPendingDeletedKeys();
  if (list.length === 0) return;
  const filtered = list.filter(k => {
    if (!k) return false;
    if (rowId !== undefined && rowId !== null && (k === String(rowId) || k === `id_${rowId}`)) return false;
    if (cleanSch && (cleanIdValue(k) === cleanSch || k.startsWith(`scholar_${cleanSch}_`) || k.startsWith(`scholar_${scholarNo.trim()}_`))) return false;
    return true;
  });
  if (filtered.length === 0) {
    localStorage.removeItem('sms_app_pending_deleted_keys');
  } else if (filtered.length !== list.length) {
    localStorage.setItem('sms_app_pending_deleted_keys', JSON.stringify(filtered));
  }
}

export function getPendingDeletedUserIds(): string[] {
  try {
    const raw = localStorage.getItem('sms_app_pending_deleted_user_ids');
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : [];
    }
  } catch {}
  return [];
}

export function addPendingDeletedUserId(userId: string): void {
  const cleanId = String(userId || '').trim();
  if (!cleanId || cleanId.toLowerCase() === 'admin') return;
  const list = getPendingDeletedUserIds();
  if (!list.includes(cleanId)) {
    list.push(cleanId);
    try {
      localStorage.setItem('sms_app_pending_deleted_user_ids', JSON.stringify(list));
      localStorage.setItem('sms_app_pending_push', 'true');
      localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
    } catch {}
  }
}

export function removePendingDeletedUserId(userId: string): void {
  const cleanId = String(userId || '').trim();
  if (!cleanId) return;
  const list = getPendingDeletedUserIds().filter((id) => id !== cleanId);
  try {
    if (list.length === 0) {
      localStorage.removeItem('sms_app_pending_deleted_user_ids');
    } else {
      localStorage.setItem('sms_app_pending_deleted_user_ids', JSON.stringify(list));
    }
  } catch {}
}

export function clearPendingDeletedUserIds(): void {
  try {
    localStorage.removeItem('sms_app_pending_deleted_user_ids');
  } catch {}
}

// Internal unlocked implementation of pushDatabaseToServer (must be called under withDbSyncLock)
async function _pushDatabaseToServerUnlocked(isRestore = false, isManualApproval = false): Promise<boolean> {
  try {
    const authHeaders = await getCloudAuthHeaders({ 'Content-Type': 'application/json' });
    if (!authHeaders) {
      localStorage.setItem('sms_app_pending_push', 'true');
      localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
      if (isRestore) {
        localStorage.setItem('sms_app_pending_push_restore', 'true');
      }
      updateCloudSyncStatus({ requiresAuth: true, isSyncing: false });
      return false;
    }

    updateCloudSyncStatus({ isSyncing: true, error: null });

    const rawStudents = await db.students.toArray();
    // Proactively purge any dummy records from local storage
    const dummyRecords = rawStudents.filter(s => isGhostOrDummyStudentRecord(s));
    if (dummyRecords.length > 0) {
      await db.students.bulkDelete(dummyRecords.map(s => s.id!).filter(Boolean));
    }
    const students = rawStudents.filter(s => s && !isGhostOrDummyStudentRecord(s));
    const deletedUserIds = getPendingDeletedUserIds();
    const deletedUserSet = new Set(deletedUserIds);
    const users = (await db.users.toArray()).filter(u => u && !deletedUserSet.has(String(u.id || '').trim()));
    const schoolLogo = localStorage.getItem('tc_school_logo') || '';
    const tcShowWatermark = localStorage.getItem('tc_show_watermark') !== 'false';
    const rawRegisters = localStorage.getItem('student_registers') || '';
    const studentRegisters = parseValidStudentRegisters(rawRegisters) || DEFAULT_STUDENT_REGISTERS;
    const deletedKeys = getPendingDeletedKeys();

    const localRevisionStr = localStorage.getItem('sms_app_local_db_revision');
    const localRevision = localRevisionStr ? parseInt(localRevisionStr, 10) : 0;

    const requestHeaders: Record<string, string> = {
      ...authHeaders,
    };

    if (isManualApproval) {
      requestHeaders['x-source'] = 'ocr-approval';
      requestHeaders['x-manual-approval'] = 'true';
    }

    const res = await fetch(`/api/sync?_t=${Date.now()}`, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'include',
      headers: requestHeaders,
      body: JSON.stringify({
        students,
        deletedKeys,
        deletedUserIds,
        users,
        schoolLogo,
        tcShowWatermark,
        studentRegisters,
        isRestore,
        isManualApproval,
        source: isManualApproval ? 'ocr-approval' : (isRestore ? 'manual-restore' : 'client-sync'),
        clientRevision: localRevision,
        clientCount: students.length,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const hadDeletions = deletedKeys.length > 0;
      clearPendingDeletedKeys();
      clearPendingDeletedUserIds();

      if (Array.isArray(data.students)) {
        const sortedStudents = deduplicateStudentsList(data.students.filter((s: any) => s && !s.isDeleted));
        const localCount = students.length;
        if (localCount > 0 && sortedStudents.length === 0 && !isRestore && !hadDeletions) {
          console.warn('[PUSH PROTECTION] Server returned 0 students after push while local count was > 0. Preserving local DB.');
        } else {
          const safe = await assertDataLossProtection(sortedStudents.length, 'pushDatabaseToServer', isRestore || hadDeletions);
          if (safe) {
            await db.transaction('rw', db.students, async () => {
              await db.students.clear();
              if (sortedStudents.length > 0) {
                await db.students.bulkPut(sortedStudents);
              }
            });
          }
        }
      }

      const postPushCount = await db.students.count();
      if (data.count !== undefined && typeof data.count === 'number' && data.count > 0 && postPushCount === 0) {
        console.error('[PUSH POST-VERIFY FAILED] Local database unexpectedly empty after push write.');
        updateCloudSyncStatus({ isSyncing: false });
        return false;
      }

      if (typeof data.schoolLogo === 'string' && data.schoolLogo) {
        localStorage.setItem('tc_school_logo', data.schoolLogo);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('school_logo_updated', { detail: data.schoolLogo }));
        }
      }

      if (data.tcShowWatermark !== undefined) {
        localStorage.setItem('tc_show_watermark', String(data.tcShowWatermark));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('tc_watermark_updated', { detail: Boolean(data.tcShowWatermark) }));
        }
      }

      const validRegs = parseValidStudentRegisters(data.studentRegisters);
      if (validRegs) {
        const regStr = JSON.stringify(validRegs);
        localStorage.setItem('student_registers', regStr);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('student_registers_updated', { detail: regStr }));
        }
      }

      const syncTs = Number(data.lastUpdated || Date.now());
      localStorage.removeItem('sms_app_pending_push');
      localStorage.removeItem('sms_app_pending_push_at');
      localStorage.removeItem('sms_app_pending_push_restore');

      // If Cloud SQL holds additional records from other devices (e.g. server count !== local count),
      // immediately pull the authoritative full snapshot so local IndexedDB is 100% in parity right now!
      if (typeof data.count === 'number' && data.count > 0 && postPushCount !== data.count) {
        console.info(
          `[SYNC POST-PUSH PARITY] Local count (${postPushCount}) differs from Cloud SQL (${data.count}). Auto-pulling full snapshot for 100% parity...`
        );
        await _pullDatabaseFromServerUnlocked(true);
        return true;
      }

      localStorage.setItem('sms_app_last_server_sync_timestamp', syncTs.toString());
      localStorage.setItem('sms_app_local_db_revision', (data.revision || 1).toString());
      if (typeof data.dataHash === 'string' && data.dataHash) {
        localStorage.setItem('sms_app_local_db_hash', data.dataHash);
      }

      updateCloudSyncStatus({
        signedIn: true,
        requiresAuth: false,
        lastSyncedAt: syncTs,
        revision: Number(data.revision || 1),
        isSyncing: false,
        error: null,
      });

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('database_synced', {
            detail: { count: postPushCount, revision: data.revision, lastUpdated: data.lastUpdated, dataHash: data.dataHash },
          })
        );
      }

      return true;
    } else {
      const errData = await res.json().catch(() => ({}));
      const msg = errData.error || `Server rejected sync request (HTTP ${res.status})`;
      if (res.status === 401) {
        updateCloudSyncStatus({ requiresAuth: true, isSyncing: false, error: null });
      } else {
        console.error(`[SYNC FAILURE] ${msg}`);
        updateCloudSyncStatus({ isSyncing: false, error: msg });
        window.dispatchEvent(new CustomEvent('sync_error_notification', { detail: msg }));
      }
      localStorage.setItem('sms_app_pending_push', 'true');
      localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
    }
  } catch (err: any) {
    console.warn('Failed to push to Cloud SQL server (possibly offline):', err);
    localStorage.setItem('sms_app_pending_push', 'true');
    localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
    updateCloudSyncStatus({ isSyncing: false, error: err?.message || 'Offline' });
    window.dispatchEvent(new CustomEvent('sync_error_notification', { detail: err?.message || 'Server connection failed or offline.' }));
  }
  return false;
}

// Push local IndexedDB cache to Cloud SQL (Primary)
export async function pushDatabaseToServer(isRestore = false, isManualApproval = false): Promise<boolean> {
  try {
    localStorage.setItem('sms_app_pending_push', 'true');
    localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
    if (isRestore) {
      localStorage.setItem('sms_app_pending_push_restore', 'true');
    }
  } catch {}
  return withDbSyncLock(() => _pushDatabaseToServerUnlocked(isRestore, isManualApproval));
}

function normalizeServerStudent(s: any): Student {
  return {
    ...s,
    scholarNo: s.rollNumber ? String(s.rollNumber).trim() : (s.scholarNo || ''),
    studentName: normalizeHindiText(s.studentName),
    fatherName: normalizeHindiText(s.fatherName),
    motherName: normalizeHindiText(s.motherName),
    className: normalizeClassName(s.className),
    lastClassStudy: normalizeClassName(s.lastClassStudy),
    remarks: normalizeHindiText(s.remarks),
    religion: normalizeHindiText(s.religion),
    caste: normalizeHindiText(s.caste),
    subCaste: normalizeHindiText(s.subCaste),
    updatedAt: s.updatedAt || s.createdAt || 0,
  } as Student;
}

function ensureUniqueDexieIds(students: Student[]): Student[] {
  let maxId = 0;
  for (const st of students) {
    const rawId = Number((st as any)?.id);
    if (Number.isInteger(rawId) && rawId > maxId) {
      maxId = rawId;
    }
  }
  const usedIds = new Set<number>();
  return students.map((st) => {
    const rawId = Number((st as any)?.id);
    if (Number.isInteger(rawId) && rawId > 0 && !usedIds.has(rawId)) {
      usedIds.add(rawId);
      return st.id === rawId ? st : ({ ...st, id: rawId } as Student);
    }
    maxId += 1;
    usedIds.add(maxId);
    return { ...st, id: maxId } as Student;
  });
}

async function applyPulledMetadataAndFinish(data: any, postWriteCount: number): Promise<void> {
  if (typeof data.schoolLogo === 'string') {
    localStorage.setItem('tc_school_logo', data.schoolLogo);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('school_logo_updated', { detail: data.schoolLogo }));
    }
  }

  if (data.tcShowWatermark !== undefined) {
    localStorage.setItem('tc_show_watermark', String(data.tcShowWatermark));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tc_watermark_updated', { detail: Boolean(data.tcShowWatermark) }));
    }
  }

  const validPulledRegs = parseValidStudentRegisters(data.studentRegisters);
  const localValidRegs = parseValidStudentRegisters(localStorage.getItem('student_registers'));
  const effectiveRegs = validPulledRegs || localValidRegs || DEFAULT_STUDENT_REGISTERS;
  const regStr = JSON.stringify(effectiveRegs);
  localStorage.setItem('student_registers', regStr);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('student_registers_updated', { detail: regStr }));
  }

  const syncTs = Number(data.lastUpdated || Date.now());
  localStorage.setItem('sms_app_last_server_sync_timestamp', syncTs.toString());
  localStorage.setItem('sms_app_local_db_revision', (data.revision || 1).toString());
  if (typeof data.dataHash === 'string' && data.dataHash) {
    localStorage.setItem('sms_app_local_db_hash', data.dataHash);
  }

  updateCloudSyncStatus({
    signedIn: true,
    requiresAuth: false,
    lastSyncedAt: syncTs,
    revision: Number(data.revision || 1),
    isSyncing: false,
    error: null,
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('database_synced', {
        detail: { count: postWriteCount, revision: data.revision, lastUpdated: data.lastUpdated, dataHash: data.dataHash },
      })
    );
  }
}

async function mergeServerUsersIntoLocal(serverUsers: AppUser[]): Promise<AppUser[]> {
  const localUsers = await db.users.toArray();
  const pendingDeletedSet = new Set(getPendingDeletedUserIds());
  const hasPendingPush = (() => {
    try {
      return localStorage.getItem('sms_app_pending_push') === 'true';
    } catch {
      return false;
    }
  })();

  const serverKeys = new Set(
    serverUsers
      .filter((su) => su && (su.id || su.username))
      .map((su) => (su.id || su.username).toString().trim().toLowerCase())
  );

  const userMap = new Map<string, AppUser>();
  localUsers.forEach(u => {
    if (u && (u.id || u.username)) {
      const key = (u.id || u.username).toString().trim().toLowerCase();
      if (pendingDeletedSet.has(String(u.id || '').trim())) return;
      // When server list is authoritative and there are no pending offline user changes,
      // drop users that were deleted on another device.
      if (serverKeys.size > 0 && !hasPendingPush && !serverKeys.has(key) && key !== 'admin') {
        return;
      }
      userMap.set(key, u);
    }
  });

  serverUsers.forEach(su => {
    if (!su || (!su.id && !su.username)) return;
    if (pendingDeletedSet.has(String(su.id || '').trim())) return;
    const key = (su.id || su.username).toString().trim().toLowerCase();
    const existing = userMap.get(key);
    if (!existing) {
      userMap.set(key, su);
    } else {
      const isExDefaultPass = (key === 'admin' && existing.passwordHash === 'admin123') || (key === 'operator' && (existing.passwordHash === 'user123' || existing.passwordHash === 'CF8952'));
      const isSuDefaultPass = (key === 'admin' && su.passwordHash === 'admin123') || (key === 'operator' && (su.passwordHash === 'user123' || su.passwordHash === 'CF8952'));

      if (!isExDefaultPass && isSuDefaultPass) {
        userMap.set(key, { ...su, passwordHash: existing.passwordHash, updatedAt: Math.max(su.updatedAt || 0, existing.updatedAt || 0) });
      } else {
        const suTime = su.updatedAt || su.createdAt || 0;
        const exTime = existing.updatedAt || existing.createdAt || 0;
        if (suTime >= exTime) {
          userMap.set(key, su);
        }
      }
    }
  });

  const finalUsers = Array.from(userMap.values());
  if (finalUsers.length > 0) {
    try {
      localStorage.setItem('sms_app_persisted_users', JSON.stringify(finalUsers));
    } catch {}
  }
  return finalUsers;
}

// Internal unlocked implementation of pullDatabaseFromServer (must be called under withDbSyncLock)
async function _pullDatabaseFromServerUnlocked(forceFullPull = false): Promise<boolean> {
  try {
    const authHeaders = await getCloudAuthHeaders();
    if (!authHeaders) {
      updateCloudSyncStatus({ requiresAuth: true, isSyncing: false });
      return false;
    }

    updateCloudSyncStatus({ isSyncing: true, error: null });

    const localRevision = Number(localStorage.getItem('sms_app_local_db_revision') || 0);
    const localDataHash = localStorage.getItem('sms_app_local_db_hash') || '';
    const localCountBefore = await db.students.count().catch(() => 0);

    // 1. Try lightweight incremental delta pull when client already has a baseline revision & local cache
    if (!forceFullPull && localRevision > 0 && localCountBefore > 0) {
      try {
        const deltaUrl = `/api/sync/changes?sinceRevision=${localRevision}&clientCount=${localCountBefore}&clientHash=${encodeURIComponent(localDataHash)}&_t=${Date.now()}`;
        const deltaRes = await fetch(deltaUrl, {
          cache: 'no-store',
          credentials: 'include',
          headers: authHeaders,
        });
        if (deltaRes.ok) {
          const deltaData = await deltaRes.json();
          if (deltaData && !deltaData.requiresFullPull) {
            const serverCountReported =
              typeof deltaData.count === 'number' ? deltaData.count : localCountBefore;
            const serverHashReported =
              typeof deltaData.dataHash === 'string' ? deltaData.dataHash : '';
            const countMatchesServer = serverCountReported === localCountBefore;
            const hashMatchesServer =
              !serverHashReported || !localDataHash || serverHashReported === localDataHash;

            if (deltaData.upToDate) {
              if (countMatchesServer && hashMatchesServer) {
                await applyPulledMetadataAndFinish(deltaData, localCountBefore);
                return true;
              }
              // Count or hash differs despite matching revision -> fall through to full authoritative snapshot pull!
              console.info(
                `[CLOUDSQL PARITY] Local (${localCountBefore}) differs from Cloud SQL (${serverCountReported}) at rev ${deltaData.revision}. Performing full snapshot reconciliation...`
              );
            } else if (Array.isArray(deltaData.changedStudents)) {
              const currentLocal = await db.students.toArray();
              const localMap = new Map<string, Student>();
              currentLocal.forEach(st => {
                if (!st || st.isDeleted || isGhostOrDummyStudentRecord(st)) return;
                const k = getCanonicalStudentDocId(st);
                if (k) localMap.set(k, st);
              });

              if (deltaData.hadWipe && deltaData.count === 0) {
                localMap.clear();
              }

              for (const rawChanged of deltaData.changedStudents) {
                if (!rawChanged || isGhostOrDummyStudentRecord(rawChanged)) continue;
                const key = getCanonicalStudentDocId(rawChanged);
                if (!key) continue;
                if (rawChanged.isDeleted) {
                  localMap.delete(key);
                } else {
                  const norm = normalizeServerStudent(rawChanged);
                  const existing = localMap.get(key);
                  localMap.set(key, existing ? mergeServerRowSafe(existing, norm) : norm);
                }
              }

              const finalDeltaMerged = deduplicateStudentsList(Array.from(localMap.values()));
              const activeServerCount = Number(deltaData.count ?? finalDeltaMerged.length);
              const safe = await assertDataLossProtection(
                finalDeltaMerged.length,
                'pullDeltaChanges',
                Boolean(deltaData.explicitWipe || deltaData.hadWipe)
              );

              if (safe) {
                const finalUsers = Array.isArray(deltaData.users)
                  ? await mergeServerUsersIntoLocal(deltaData.users)
                  : [];
                const safeDeltaRows = ensureUniqueDexieIds(finalDeltaMerged);
                await db.transaction('rw', db.students, db.users, async () => {
                  await db.students.clear();
                  if (safeDeltaRows.length > 0) {
                    await db.students.bulkPut(safeDeltaRows);
                  }
                  if (finalUsers.length > 0) {
                    await db.users.clear();
                    await db.users.bulkPut(finalUsers);
                  }
                });
                const postDeltaCount = await db.students.count();
                if (activeServerCount === 0 || postDeltaCount === activeServerCount) {
                  clearPendingDeletedKeys();
                  localStorage.removeItem('sms_app_pending_push');
                  localStorage.removeItem('sms_app_pending_push_at');
                  await applyPulledMetadataAndFinish(deltaData, postDeltaCount);
                  return true;
                }
                // Count mismatch after delta? Fall through to full authoritative pull!
              }
            }
          }
        }
      } catch (deltaErr) {
        console.warn('[CLOUDSQL DELTA] Falling back to full snapshot pull:', deltaErr);
      }
    }

    // 2. Full authoritative snapshot pull from Cloud SQL
    const res = await fetch(`/api/sync?_t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'include',
      headers: authHeaders,
    });
    if (!res.ok) {
      if (res.status === 401) {
        updateCloudSyncStatus({ requiresAuth: true, isSyncing: false });
      } else {
        updateCloudSyncStatus({ isSyncing: false });
      }
      console.warn(`[SYNC PULL] Server responded with status ${res.status}. Aborting pull without altering local database.`);
      return false;
    }

    const data = await res.json();
    if (!data || typeof data !== 'object' || !Array.isArray(data.students)) {
      console.error('[SYNC PULL] Malformed or invalid server response received. Local database preserved.');
      updateCloudSyncStatus({ isSyncing: false });
      return false;
    }

    const serverStudents: Student[] = (Array.isArray(data.students) ? data.students : []).filter(s => s && !isGhostOrDummyStudentRecord(s));
    const rawLocalStudents = await db.students.toArray();
    const dummyLocalRecords = rawLocalStudents.filter(s => isGhostOrDummyStudentRecord(s));
    if (dummyLocalRecords.length > 0) {
      await db.students.bulkDelete(dummyLocalRecords.map(s => s.id!).filter(Boolean));
    }
    const localStudents = rawLocalStudents.filter(s => s && !isGhostOrDummyStudentRecord(s));
    const localCount = localStudents.length;
    const activeServerStudents = serverStudents.filter(s => s && !s.isDeleted);
    const activeServerCount = activeServerStudents.length;
    const isExplicitAuthoritativeEmpty = Boolean(data.explicitWipe) || (
      Array.isArray(data.students) && data.students.some((s: any) => s && s.isDeleted)
    );

    if (localCount > 0 && activeServerCount === 0 && !isExplicitAuthoritativeEmpty) {
      console.warn(`[SYNC ZERO-DATA PROTECTION] Server returned 0 students while local database has ${localCount} active records. Preserving local records.`);
      await addAuditLog({
        action: 'Sync',
        module: 'Database Synchronization',
        source: 'pullDatabaseFromServer',
        details: `Blocked 0-record server response from overwriting active local database (${localCount} records). Local dataset preserved.`,
      });
      updateCloudSyncStatus({ isSyncing: false });
      return false;
    }

    const studentMap = new Map<string, Student>();
    serverStudents.forEach(s => {
      if (!s || s.isDeleted) return;
      const normStudent = normalizeServerStudent(s);
      const key = getStudentUniqueKey(normStudent);
      const existingInServer = studentMap.get(key);
      if (!existingInServer) {
        studentMap.set(key, normStudent);
      } else {
        studentMap.set(key, mergeStudentRecords(existingInServer, normStudent));
      }
    });

    const finalMerged = ensureUniqueDexieIds(
      sortStudentsByScholarNo(deduplicateStudentsList(Array.from(studentMap.values())))
    );
    const finalUsers = await mergeServerUsersIntoLocal(Array.isArray(data.users) ? data.users : []);

    await db.transaction('rw', db.students, db.backups, db.users, async () => {
      await db.students.clear();
      if (finalMerged.length > 0) {
        await db.students.bulkPut(finalMerged);
      }

      if (Array.isArray(data.backups) && data.backups.length > 0) {
        const existingBackups = await db.backups.toArray();
        const allBackups = [...existingBackups, ...data.backups].filter(b => b && b.payload);
        if (allBackups.length > 0) {
          const latest = allBackups.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))[0];
          await db.backups.clear();
          await db.backups.put({
            id: 1,
            timestamp: latest.timestamp || Date.now(),
            payload: latest.payload,
            recordCount: latest.recordCount || 0,
            type: latest.type || 'auto',
          });
        }
      }

      if (finalUsers.length > 0) {
        await db.users.clear();
        await db.users.bulkPut(finalUsers);
      } else {
        await ensureDefaultUsers();
      }
    });

    const postWriteCount = await db.students.count();
    if (activeServerCount > 0 && postWriteCount === 0) {
      console.error('[SYNC POST-VERIFICATION FAILED] Local database has 0 records after pull write.');
      updateCloudSyncStatus({ isSyncing: false });
      return false;
    }

    clearPendingDeletedKeys();
    localStorage.removeItem('sms_app_pending_push');
    localStorage.removeItem('sms_app_pending_push_at');
    localStorage.removeItem('sms_app_pending_push_restore');

    await applyPulledMetadataAndFinish(data, postWriteCount);
    console.info(`[SYNC SUCCESS] Synchronized with Cloud SQL. Verified count: ${postWriteCount}, Revision: ${data.revision}`);
    return true;
  } catch (err) {
    console.warn('Failed to pull from Cloud SQL server (possibly offline):', err);
    updateCloudSyncStatus({ isSyncing: false });
    return false;
  }
}

function mergeServerRowSafe(existing: Student, serverRow: Student): Student {
  const exTime = Number(existing?.updatedAt || existing?.createdAt || 0);
  const srvTime = Number(serverRow?.updatedAt || serverRow?.createdAt || 0);
  if (srvTime >= exTime) {
    return { ...serverRow, id: existing.id ?? serverRow.id };
  }
  return existing;
}

// Pull authoritative data from Cloud SQL Primary
export async function pullDatabaseFromServer(forceFullPull = false): Promise<boolean> {
  return withDbSyncLock(() => _pullDatabaseFromServerUnlocked(forceFullPull));
}

// Compare Cloud SQL server revision/hash to local IndexedDB cache and synchronize incrementally
export async function checkAndSyncWithServer(options?: { forcePull?: boolean }): Promise<{ updated: boolean; count?: number }> {
  return withDbSyncLock(async () => {
    try {
      let localCount = 0;
      try {
        const rawLocalForCheck = await db.students.toArray();
        const dummyLocalForCheck = rawLocalForCheck.filter(s => isGhostOrDummyStudentRecord(s));
        if (dummyLocalForCheck.length > 0) {
          await db.students.bulkDelete(dummyLocalForCheck.map(s => s.id!).filter(Boolean));
        }
        localCount = await db.students.count();
      } catch (idbErr) {
        console.warn('[SYNC SAFARI-IDB] Local IndexedDB read warning, recovering from Cloud SQL:', idbErr);
        try {
          if (!db.isOpen()) await db.open();
        } catch {}
        const recovered = await _pullDatabaseFromServerUnlocked(true);
        const recoveredCount = await db.students.count().catch(() => 0);
        return { updated: recovered, count: recoveredCount };
      }

      const authHeaders = await getCloudAuthHeaders();
      if (!authHeaders) {
        updateCloudSyncStatus({ requiresAuth: true });
        return { updated: false, count: localCount };
      }

      const statusRes = await fetch(`/api/sync/status?_t=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'include',
        headers: authHeaders,
      });

      if (!statusRes.ok) {
        if (statusRes.status === 401) {
          updateCloudSyncStatus({ requiresAuth: true });
        }
        console.warn(`[SYNC STATUS] Server status returned HTTP ${statusRes.status}. Preserving local database (${localCount} records).`);
        return { updated: false, count: localCount };
      }

      const statusData = await statusRes.json();
      const serverCount = typeof statusData.count === 'number' ? statusData.count : 0;
      const serverRevisionNum = Number(statusData.revision || 1);
      const serverRevision = String(serverRevisionNum);
      const serverLastUpdatedNum = Number(statusData.lastUpdated || 0);
      const serverLastUpdated = serverLastUpdatedNum ? String(serverLastUpdatedNum) : '';
      const serverDataHash = typeof statusData.dataHash === 'string' ? statusData.dataHash : '';

      const localRevision = localStorage.getItem('sms_app_local_db_revision');
      const localRevisionNum = Number(localRevision || 0);
      const localLastUpdated = localStorage.getItem('sms_app_last_server_sync_timestamp');
      const localDataHash = localStorage.getItem('sms_app_local_db_hash');

      // 0. Pending local offline changes? Push safely to Cloud SQL first!
      const hasPendingPush = localStorage.getItem('sms_app_pending_push') === 'true';
      const isPendingRestore = localStorage.getItem('sms_app_pending_push_restore') === 'true';
      if (hasPendingPush && localCount > 0) {
        console.info(`[SYNC PENDING PUSH] Pushing ${localCount} local records/edits to Cloud SQL...`);
        const pushed = await _pushDatabaseToServerUnlocked(isPendingRestore, false);
        if (pushed) {
          // If server was already ahead with edits from other devices, also pull delta changes now
          if (serverRevisionNum > localRevisionNum && !isPendingRestore) {
            await _pullDatabaseFromServerUnlocked(false);
          }
          const verifiedCount = await db.students.count();
          return { updated: true, count: verifiedCount };
        }
        return { updated: false, count: localCount };
      } else if (hasPendingPush && localCount === 0 && serverCount > 0) {
        localStorage.removeItem('sms_app_pending_push');
        localStorage.removeItem('sms_app_pending_push_at');
        localStorage.removeItem('sms_app_pending_push_restore');
      }

      // 1. Initial Cloud SQL Seed: Cloud SQL is empty (0) while local IndexedDB has records (e.g. 2,345 records)
      if (serverCount === 0 && localCount > 0 && !statusData.explicitWipe) {
        console.info(`[SYNC AUTO-SEED] Cloud SQL is empty while local IndexedDB has ${localCount} records. Pushing baseline to Cloud SQL...`);
        const pushed = await _pushDatabaseToServerUnlocked(false, false);
        const verifiedCount = await db.students.count();
        return { updated: pushed, count: verifiedCount };
      }

      // 2. Consistent State Check (Count + Revision + Timestamp + Content Hash)
      const countMatches = localCount === serverCount;
      const revMatches = Boolean(localRevision && localRevision === serverRevision);
      const tsMatches = !serverLastUpdated || (Boolean(localLastUpdated) && localLastUpdated === serverLastUpdated);
      const hashMatches = !serverDataHash || (Boolean(localDataHash) && localDataHash === serverDataHash);

      if (!options?.forcePull && countMatches && revMatches && tsMatches && hashMatches) {
        updateCloudSyncStatus({
          signedIn: true,
          requiresAuth: false,
          lastSyncedAt: serverLastUpdatedNum || Date.now(),
          revision: serverRevisionNum,
        });
        return { updated: false, count: localCount };
      }

      // 3. Delta or Full Pull from Cloud SQL
      // Force full authoritative pull whenever revision is ahead/missing or counts differ at same revision
      const needsFullAuthoritativePull =
        Boolean(options?.forcePull) ||
        localCount === 0 ||
        localRevisionNum <= 0 ||
        localRevisionNum >= serverRevisionNum;
      console.info(
        `[SYNC DECISION] ${needsFullAuthoritativePull ? 'Full authoritative pull' : 'Incremental delta pull'}: Local [count:${localCount}, rev:${localRevision}] vs Cloud SQL [count:${serverCount}, rev:${serverRevision}]. Syncing...`
      );
      const pulled = await _pullDatabaseFromServerUnlocked(needsFullAuthoritativePull);
      const verifiedCount = await db.students.count();
      return { updated: pulled, count: verifiedCount };
    } catch (err) {
      console.warn('Sync status check skipped or delayed (offline/server starting):', err);
    }
    return { updated: false };
  });
}

// Helpers for Class Density & Category Breakdown
export function getStudentSession(s: Student): string {
  if (s.lastClassYear && s.lastClassYear.trim()) {
    const yr = s.lastClassYear.trim();
    if (yr.includes('-')) return yr;
    if (/^\d{4}$/.test(yr)) {
      const num = parseInt(yr, 10);
      return `${num}-${(num + 1).toString().slice(-2)}`;
    }
    return yr;
  }
  if (s.admissionDate && s.admissionDate.trim()) {
    const match = s.admissionDate.match(/\d{4}/);
    if (match) {
      const num = parseInt(match[0], 10);
      return `${num}-${(num + 1).toString().slice(-2)}`;
    }
  }
  if (s.createdAt) {
    const yr = new Date(s.createdAt).getFullYear();
    return `${yr}-${(yr + 1).toString().slice(-2)}`;
  }
  return '2025-26';
}

export function getStudentGender(s: Student): 'Male' | 'Female' | 'Other' {
  const g = canonicalizeGender(s.gender || (s as any).sex);
  if (g === 'Male' || g === 'Female') return g;
  return 'Other';
}

import { getStudentCategoryHindi, normalizeCategoryToHindi, formatCategoryHindi, StandardHindiCategory, HINDI_CATEGORIES } from './lib/categoryStandardizer';

export function getStudentCategory(s: Student): StandardHindiCategory {
  return getStudentCategoryHindi(s);
}

export { normalizeCategoryToHindi, formatCategoryHindi, getStudentCategoryHindi, HINDI_CATEGORIES };


/**
 * Extracts pure numeric integer scholar number from any scholar/roll number or session string.
 * Strictly parses and returns a positive integer or null.
 */
export function extractNumericScholarNo(val: any): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') {
    return isNaN(val) || val <= 0 ? null : Math.floor(val);
  }
  let str = String(val).trim();
  if (!str) return null;

  // 1. Strip Register prefixes like "Register 1 -", "Reg. 2 /", "रजिस्टर 1 -"
  let cleaned = str.replace(/^(?:register|रजिस्टर|reg|r)\.?\s*\d+\s*[-/:\s]*/gi, '');

  // 2. Remove session year ranges like 2023-24, 2023-2024, 2022/23, 2022/2023
  cleaned = cleaned.replace(/\b(19|20)\d{2}\s*[-/]\s*(\d{2}|\d{4})\b/gi, ' ');

  // 3. Find all numeric digits sequences
  let matches = cleaned.match(/\d+/g);
  if (!matches || matches.length === 0) return null;

  let numbers = matches.map(m => parseInt(m, 10)).filter(n => !isNaN(n) && n > 0);
  if (numbers.length === 0) return null;

  // If there are multiple numbers and one is a 4-digit session year (1900-2099), prefer non-session-year numbers
  if (numbers.length > 1) {
    const nonYears = numbers.filter(n => n < 1900 || n > 2099);
    if (nonYears.length > 0) {
      numbers = nonYears;
    }
  }

  const firstNum = numbers[0];
  return isNaN(firstNum) || firstNum <= 0 ? null : firstNum;
}

/**
 * Finds the matching active register for a given scholar number strictly based on numerical ranges.
 */
export function getStudentRegister(scholarNoVal: any, registersList: StudentRegister[]): StudentRegister | null {
  const num = extractNumericScholarNo(scholarNoVal);
  if (num === null || num <= 0) return null;

  const match = registersList.find(
    r => r.status === 'active' && r.scholarFrom > 0 && r.scholarTo >= r.scholarFrom && num >= r.scholarFrom && num <= r.scholarTo
  );
  return match || null;
}

/**
 * Gets students assigned to a specific register, sorted strictly and mathematically by numerical scholar number.
 */
export function getStudentsForRegister(r: StudentRegister, students: Student[]): Student[] {
  if (!r || r.status !== 'active' || r.scholarFrom <= 0 || r.scholarTo < r.scholarFrom) return [];

  const matched = students.filter(s => {
    if (!s || s.isDeleted || isGhostOrDummyStudentRecord(s)) return false;
    const sNo = s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo || '';
    const num = extractNumericScholarNo(sNo);
    return num !== null && num >= r.scholarFrom && num <= r.scholarTo;
  });

  // Sort matched students strictly by numerical scholar number ascending
  return matched.sort((a, b) => {
    const numA = extractNumericScholarNo(a.rollNumber || a.generatedTcDetails?.scholarNo || '') || 0;
    const numB = extractNumericScholarNo(b.rollNumber || b.generatedTcDetails?.scholarNo || '') || 0;
    return numA - numB;
  });
}

export { createStudentSearchMatcher };

// Safe Startup Hydration & Pull-First Pattern, Resilient Background Polling & Visibility Change Handler
let clientSyncInitialized = false;

// Silent server-verified portal session upgrade for devices that already logged into the Portal
// (avoids any extra per-device popup/banner when upgrading from pre-cookie offline login or cleared mobile cookies)
registerSilentPortalUpgrade(async () => {
  try {
    if (typeof window === 'undefined' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return 'none';
    }
    const savedUserId = localStorage.getItem('sms_current_user_id');
    if (!savedUserId) return 'none';

    const localUsers = await ensureDefaultUsers();
    const matched = localUsers.find(
      (u) =>
        u &&
        (u.id === savedUserId ||
          u.username.trim().toLowerCase() === savedUserId.trim().toLowerCase())
    );
    if (!matched || !matched.username || !matched.passwordHash?.trim()) {
      return 'none';
    }

    const res = await fetch('/api/auth/portal-login', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        username: matched.username.trim(),
        password: matched.passwordHash.trim(),
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.ok && typeof data?.token === 'string' && data.token) {
        setPortalSyncToken(data.token, data.user?.username || matched.username);
        return 'upgraded';
      }
    } else if (res.status === 401) {
      // Admin changed or revoked this user's password on another device
      return 'revoked';
    }
  } catch {
    // Offline or transient network error — keep local offline session active
  }
  return 'none';
});

export async function initializeClientSync(): Promise<void> {
  if (clientSyncInitialized) return;
  clientSyncInitialized = true;

  // Observe Portal Session so Cloud SQL sync runs automatically across devices without Google OAuth
  initCloudAuthObserver(() => {
    checkAndSyncWithServer().catch((err) => {
      console.warn('[CLOUDSQL SYNC] Post-auth sync warning:', err);
    });
  });

  try {
    await waitForPortalAuthReady(3500);
    if (isCloudAuthSignedIn()) {
      await checkAndSyncWithServer();
    }
  } catch (err) {
    console.warn('[CLOUDSQL SYNC] Startup hydration warning:', err);
  }

  if (typeof window !== 'undefined') {
    // Lightweight background revision polling interval (every 30 seconds)
    setInterval(async () => {
      try {
        if (document.visibilityState === 'visible' && isCloudAuthSignedIn()) {
          await checkAndSyncWithServer();
        }
      } catch (e) {
        console.warn('[CLOUDSQL SYNC] Background polling check failed:', e);
      }
    }, 30000);

    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState === 'visible' && isCloudAuthSignedIn()) {
        try {
          await checkAndSyncWithServer();
        } catch (e) {
          console.warn('[CLOUDSQL SYNC] Visibility change sync check failed:', e);
        }
      }
    });

    window.addEventListener('pageshow', async (event: PageTransitionEvent) => {
      if (event.persisted && isCloudAuthSignedIn()) {
        try {
          await checkAndSyncWithServer();
        } catch (e) {
          console.warn('[CLOUDSQL SYNC] BFCache pageshow sync failed:', e);
        }
      }
    });
  }
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'complete') {
    initializeClientSync();
  } else {
    window.addEventListener('load', () => {
      initializeClientSync();
    });
  }
}



