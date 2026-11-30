/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'node:crypto';
import { eq, gt, and, inArray, asc } from 'drizzle-orm';
import { db } from './index.ts';
import {
  students as studentsTable,
  studentRegisters as registersTable,
  portalUsers as portalUsersTable,
  syncState as syncStateTable,
  syncChangeLog as syncChangeLogTable,
} from './schema.ts';

export const DEFAULT_PORTAL_USERS = [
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
    updatedAt: 1700000000000,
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
    updatedAt: 1700000000000,
  },
];

export const DEFAULT_STUDENT_REGISTERS = [
  {
    id: 'reg-1',
    name: 'Register 1',
    registerNumber: 1,
    scholarFrom: 1,
    scholarTo: 266,
    description: 'Scholar Nos. 001 - 266',
    status: 'active',
    createdAt: 1700000000000,
  },
  {
    id: 'reg-2',
    name: 'Register 2',
    registerNumber: 2,
    scholarFrom: 267,
    scholarTo: 550,
    description: 'Scholar Nos. 267 - 550',
    status: 'active',
    createdAt: 1700000000001,
  },
  {
    id: 'reg-3',
    name: 'Register 3',
    registerNumber: 3,
    scholarFrom: 551,
    scholarTo: 1210,
    description: 'Scholar Nos. 551 - 1210',
    status: 'active',
    createdAt: 1700000000002,
  },
  {
    id: 'reg-4',
    name: 'Register 4',
    registerNumber: 4,
    scholarFrom: 1211,
    scholarTo: 1871,
    description: 'Scholar Nos. 1211 - 1871',
    status: 'active',
    createdAt: 1700000000003,
  },
  {
    id: 'reg-5',
    name: 'Register 5',
    registerNumber: 5,
    scholarFrom: 1872,
    scholarTo: 2528,
    description: 'Scholar Nos. 1872 - 2528',
    status: 'active',
    createdAt: 1700000000004,
  },
  {
    id: 'reg-6',
    name: 'Register 6',
    registerNumber: 6,
    scholarFrom: 2529,
    scholarTo: 99999,
    description: 'Scholar Nos. 2529 - Current Running',
    status: 'active',
    createdAt: 1700000000005,
  },
];

function cleanNorm(val: unknown): string {
  return String(val ?? '')
    .replace(/[\s\-_]/g, '')
    .trim();
}

export function getCanonicalStudentKey(s: any): string {
  if (!s || typeof s !== 'object') return '';
  const rawScholar = String(
    s.rollNumber || s.scholarNo || s.generatedTcDetails?.scholarNo || ''
  ).trim();
  const cleanSch = cleanNorm(rawScholar);
  if (cleanSch) {
    return `sch_${cleanSch.toLowerCase()}`;
  }
  if (s.id !== undefined && s.id !== null && String(s.id).trim()) {
    return `id_${String(s.id).trim()}`;
  }
  const fallbackName = String(s.studentName || '').trim().toLowerCase();
  if (fallbackName) {
    return `rec_${fallbackName.slice(0, 48)}_${Number(s.createdAt || Date.now())}`;
  }
  return '';
}

function isDummy1915To1969(s: any): boolean {
  if (!s || typeof s !== 'object') return true;
  const r = parseInt(String(s.rollNumber || s.scholarNo || '').replace(/\D/g, ''), 10);
  const remarks = String(s.remarks || '');
  return (
    remarks.includes('रिकवर्ड रिकॉर्ड (1915-1969)') ||
    remarks.includes('(1915-1969)') ||
    (r >= 1915 &&
      r <= 1969 &&
      ((Number(s.id) >= 20915 && Number(s.id) <= 20969) ||
        (Number(s.createdAt) >= 1700000000000 && Number(s.createdAt) <= 1700000060000)))
  );
}

function computeActiveStudentsHash(
  rows: Array<{ rollNumber: string; scholarNo: string; studentName: string; updatedAt: number; createdAt: number }>,
  revision: number,
  lastUpdated: number
): string {
  // Deterministic order by rollNumber/studentName so hash is identical across devices
  const sorted = [...rows].sort((a, b) => {
    const ka = `${a.rollNumber || a.scholarNo || ''}|${a.studentName || ''}`;
    const kb = `${b.rollNumber || b.scholarNo || ''}|${b.studentName || ''}`;
    return ka.localeCompare(kb);
  });

  let maxUpdatedAt = 0;
  let checksum = 2166136261;
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    const u = Number(s.updatedAt || s.createdAt || 0);
    if (u > maxUpdatedAt) maxUpdatedAt = u;
    const token = `${s.rollNumber || s.scholarNo || ''}|${s.studentName || ''}|${u}`;
    for (let j = 0; j < token.length; j++) {
      checksum ^= token.charCodeAt(j);
      checksum = Math.imul(checksum, 16777619) >>> 0;
    }
  }
  return `sql_${sorted.length}_${revision}_${lastUpdated}_${maxUpdatedAt}_${checksum.toString(36)}`;
}

function mapStudentRowToClient(row: typeof studentsTable.$inferSelect): Record<string, any> {
  const numericLocalId =
    row.localId && /^\d+$/.test(row.localId) ? Number(row.localId) : row.localId || undefined;
  return {
    ...(numericLocalId !== undefined ? { id: numericLocalId } : {}),
    studentKey: row.studentKey,
    studentName: row.studentName,
    fatherName: row.fatherName || '',
    motherName: row.motherName || '',
    admissionDate: row.admissionDate || '',
    className: row.className || '',
    section: row.section || '',
    rollNumber: row.rollNumber || row.scholarNo || '',
    scholarNo: row.scholarNo || row.rollNumber || '',
    dob: row.dob || '',
    gender: row.gender || '',
    mobile: row.mobile || '',
    address: row.address || '',
    tcIssueDate: row.tcIssueDate || '',
    samagraId: row.samagraId || '',
    penNumber: row.penNumber || '',
    apaarId: row.apaarId || '',
    religion: row.religion || '',
    caste: row.caste || '',
    subCaste: row.subCaste || '',
    lastClassStudy: row.lastClassStudy || '',
    lastClassYear: row.lastClassYear || '',
    lastClassResult: row.lastClassResult || '',
    isTcGenerated: Boolean(row.isTcGenerated),
    ...(row.tcGeneratedAt ? { tcGeneratedAt: Number(row.tcGeneratedAt) } : {}),
    ...(row.generatedTcDetails ? { generatedTcDetails: row.generatedTcDetails } : {}),
    ...(row.scholarRegisterPage ? { scholarRegisterPage: row.scholarRegisterPage } : {}),
    remarks: row.remarks || '',
    isDeleted: Boolean(row.isDeleted),
    revision: Number(row.revision || 1),
    createdAt: Number(row.createdAt || 0),
    updatedAt: Number(row.updatedAt || 0),
  };
}

function mapClientStudentToInsertRow(
  s: any,
  studentKey: string,
  revision: number,
  actorUid: string | null,
  fallbackNow: number
): typeof studentsTable.$inferInsert {
  const roll = String(s.rollNumber || s.scholarNo || '').trim();
  const createdAt = Number(s.createdAt) || fallbackNow;
  const updatedAt = Number(s.updatedAt) || createdAt || fallbackNow;
  return {
    studentKey,
    localId: s.id !== undefined && s.id !== null ? String(s.id) : null,
    rollNumber: roll,
    scholarNo: roll,
    studentName: String(s.studentName || '').trim() || 'Unknown',
    fatherName: String(s.fatherName || ''),
    motherName: String(s.motherName || ''),
    admissionDate: String(s.admissionDate || ''),
    className: String(s.className || ''),
    section: String(s.section || ''),
    dob: String(s.dob || ''),
    gender: String(s.gender || ''),
    mobile: String(s.mobile || ''),
    address: String(s.address || ''),
    tcIssueDate: String(s.tcIssueDate || ''),
    samagraId: String(s.samagraId || ''),
    penNumber: String(s.penNumber || ''),
    apaarId: String(s.apaarId || ''),
    religion: String(s.religion || ''),
    caste: String(s.caste || ''),
    subCaste: String(s.subCaste || ''),
    lastClassStudy: String(s.lastClassStudy || ''),
    lastClassYear: String(s.lastClassYear || ''),
    lastClassResult: String(s.lastClassResult || ''),
    isTcGenerated: Boolean(s.isTcGenerated),
    tcGeneratedAt: s.tcGeneratedAt ? Number(s.tcGeneratedAt) : null,
    generatedTcDetails:
      s.generatedTcDetails && typeof s.generatedTcDetails === 'object'
        ? s.generatedTcDetails
        : null,
    scholarRegisterPage:
      s.scholarRegisterPage && typeof s.scholarRegisterPage === 'object'
        ? s.scholarRegisterPage
        : null,
    remarks: String(s.remarks || ''),
    isDeleted: Boolean(s.isDeleted),
    revision,
    updatedByUid: actorUid,
    createdAt,
    updatedAt,
  };
}

function normalizeIncomingRegisters(raw: unknown): Array<Record<string, any>> {
  try {
    const parsed = typeof raw === 'string' ? (raw.trim() ? JSON.parse(raw) : null) : raw;
    if (Array.isArray(parsed)) {
      return parsed.filter((r) => r && typeof r === 'object' && (r.id || r.registerNumber));
    }
  } catch {
    // ignore malformed registers
  }
  return [];
}

async function ensureBaseMetadataInitialized(tx: any = db) {
  const now = Date.now();
  const stateRows = await tx
    .select()
    .from(syncStateTable)
    .where(eq(syncStateTable.id, 'global'))
    .limit(1);

  let state = stateRows[0];
  if (!state) {
    const inserted = await tx
      .insert(syncStateTable)
      .values({
        id: 'global',
        revision: 1,
        lastUpdated: now,
        explicitWipe: false,
        schoolLogo: '',
        tcShowWatermark: true,
        dataHash: 'sql_0_1_0_0_0',
        activeStudentCount: 0,
      })
      .onConflictDoNothing()
      .returning();
    state =
      inserted[0] ||
      (await tx.select().from(syncStateTable).where(eq(syncStateTable.id, 'global')).limit(1))[0];
  }

  const existingRegs = await tx.select().from(registersTable).limit(1);
  if (existingRegs.length === 0) {
    await tx
      .insert(registersTable)
      .values(
        DEFAULT_STUDENT_REGISTERS.map((r) => ({
          id: r.id,
          name: r.name,
          registerNumber: r.registerNumber,
          scholarFrom: r.scholarFrom,
          scholarTo: r.scholarTo,
          description: r.description || '',
          status: r.status || 'active',
          createdAt: r.createdAt,
          updatedAt: now,
        }))
      )
      .onConflictDoNothing();
  }

  const existingUsers = await tx.select().from(portalUsersTable).limit(1);
  if (existingUsers.length === 0) {
    await tx
      .insert(portalUsersTable)
      .values(
        DEFAULT_PORTAL_USERS.map((u) => ({
          id: u.id,
          username: u.username,
          fullName: u.fullName,
          email: null,
          passwordHash: u.passwordHash,
          role: u.role,
          permissions: u.permissions,
          createdAt: u.createdAt,
          updatedAt: u.updatedAt,
        }))
      )
      .onConflictDoNothing();
  }

  return state;
}

export async function getSyncStatus() {
  try {
    const state = await ensureBaseMetadataInitialized();
    return {
      lastUpdated: Number(state.lastUpdated || Date.now()),
      revision: Number(state.revision || 1),
      count: Number(state.activeStudentCount || 0),
      explicitWipe: Boolean(state.explicitWipe),
      dataHash: String(state.dataHash || ''),
      schoolLogo: String(state.schoolLogo || ''),
      tcShowWatermark: state.tcShowWatermark !== false,
    };
  } catch (error) {
    console.error('[CLOUDSQL] getSyncStatus failed:', error);
    throw new Error('Unable to read synchronization status. Please try again.', { cause: error });
  }
}

export async function getFullSyncSnapshot() {
  try {
    const state = await ensureBaseMetadataInitialized();
    const [allStudentRows, regRows, portalUserRows] = await Promise.all([
      db.select().from(studentsTable),
      db.select().from(registersTable).orderBy(asc(registersTable.registerNumber)),
      db.select().from(portalUsersTable),
    ]);

    const mappedStudents = allStudentRows.map(mapStudentRowToClient);
    const activeCount = mappedStudents.filter((s) => !s.isDeleted).length;

    return {
      students: mappedStudents,
      backups: [],
      users: portalUserRows.map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        ...(u.email ? { email: u.email } : {}),
        passwordHash: u.passwordHash,
        role: u.role,
        permissions: u.permissions,
        createdAt: Number(u.createdAt || 0),
        updatedAt: Number(u.updatedAt || 0),
      })),
      schoolLogo: String(state.schoolLogo || ''),
      tcShowWatermark: state.tcShowWatermark !== false,
      studentRegisters:
        regRows.length > 0
          ? regRows.map((r) => ({
              id: r.id,
              name: r.name,
              registerNumber: r.registerNumber,
              scholarFrom: r.scholarFrom,
              scholarTo: r.scholarTo,
              description: r.description,
              status: r.status,
              createdAt: Number(r.createdAt || 0),
            }))
          : DEFAULT_STUDENT_REGISTERS,
      lastUpdated: Number(state.lastUpdated || Date.now()),
      revision: Number(state.revision || 1),
      count: activeCount,
      explicitWipe: Boolean(state.explicitWipe),
      dataHash: String(state.dataHash || ''),
    };
  } catch (error) {
    console.error('[CLOUDSQL] getFullSyncSnapshot failed:', error);
    throw new Error('Unable to load records from database. Please try again.', { cause: error });
  }
}

export async function getDeltaChangesSince(
  sinceRevision: number,
  clientCount?: number,
  clientHash?: string
) {
  try {
    const state = await ensureBaseMetadataInitialized();
    const currentRevision = Number(state.revision || 1);
    const activeCount = Number(state.activeStudentCount || 0);
    const serverHash = String(state.dataHash || '');

    if (!Number.isFinite(sinceRevision) || sinceRevision <= 0) {
      return {
        requiresFullPull: true,
        reason: 'initial_sync',
        revision: currentRevision,
        count: activeCount,
        lastUpdated: Number(state.lastUpdated || Date.now()),
        dataHash: serverHash,
        explicitWipe: Boolean(state.explicitWipe),
      };
    }

    // If client has a higher revision than Cloud SQL (e.g. migrated from legacy Firestore revision numbers),
    // force a full authoritative snapshot pull so missing records are immediately reconciled.
    if (sinceRevision > currentRevision) {
      return {
        requiresFullPull: true,
        reason: 'revision_ahead_of_server',
        revision: currentRevision,
        count: activeCount,
        lastUpdated: Number(state.lastUpdated || Date.now()),
        dataHash: serverHash,
        explicitWipe: Boolean(state.explicitWipe),
      };
    }

    if (sinceRevision === currentRevision) {
      const countMismatch =
        clientCount !== undefined && Number.isFinite(clientCount) && clientCount !== activeCount;
      const hashMismatch = Boolean(clientHash && serverHash && clientHash !== serverHash);

      if (countMismatch || hashMismatch) {
        return {
          requiresFullPull: true,
          reason: countMismatch ? 'count_parity_mismatch' : 'hash_parity_mismatch',
          revision: currentRevision,
          count: activeCount,
          lastUpdated: Number(state.lastUpdated || Date.now()),
          dataHash: serverHash,
          explicitWipe: Boolean(state.explicitWipe),
        };
      }

      return {
        requiresFullPull: false,
        upToDate: true,
        changedStudents: [],
        revision: currentRevision,
        count: activeCount,
        lastUpdated: Number(state.lastUpdated || Date.now()),
        dataHash: serverHash,
        explicitWipe: Boolean(state.explicitWipe),
      };
    }

    // Check whether a full restore or wipe happened since client's revision
    const logs = await db
      .select()
      .from(syncChangeLogTable)
      .where(gt(syncChangeLogTable.toRevision, sinceRevision));

    const hadFullRestore = logs.some((l) => l.action === 'full_restore');
    const hadWipe = logs.some((l) => l.action === 'wipe');
    if (hadFullRestore) {
      return {
        requiresFullPull: true,
        reason: 'full_restore_occurred',
        revision: currentRevision,
        count: Number(state.activeStudentCount || 0),
        lastUpdated: Number(state.lastUpdated || Date.now()),
        dataHash: String(state.dataHash || ''),
        explicitWipe: Boolean(state.explicitWipe),
      };
    }

    const [changedRows, regRows, portalUserRows] = await Promise.all([
      db.select().from(studentsTable).where(gt(studentsTable.revision, sinceRevision)),
      db.select().from(registersTable).orderBy(asc(registersTable.registerNumber)),
      db.select().from(portalUsersTable),
    ]);

    return {
      requiresFullPull: false,
      upToDate: false,
      hadWipe,
      changedStudents: changedRows.map(mapStudentRowToClient),
      users: portalUserRows.map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        ...(u.email ? { email: u.email } : {}),
        passwordHash: u.passwordHash,
        role: u.role,
        permissions: u.permissions,
        createdAt: Number(u.createdAt || 0),
        updatedAt: Number(u.updatedAt || 0),
      })),
      studentRegisters:
        regRows.length > 0
          ? regRows.map((r) => ({
              id: r.id,
              name: r.name,
              registerNumber: r.registerNumber,
              scholarFrom: r.scholarFrom,
              scholarTo: r.scholarTo,
              description: r.description,
              status: r.status,
              createdAt: Number(r.createdAt || 0),
            }))
          : DEFAULT_STUDENT_REGISTERS,
      schoolLogo: String(state.schoolLogo || ''),
      tcShowWatermark: state.tcShowWatermark !== false,
      revision: currentRevision,
      count: Number(state.activeStudentCount || 0),
      lastUpdated: Number(state.lastUpdated || Date.now()),
      dataHash: String(state.dataHash || ''),
      explicitWipe: Boolean(state.explicitWipe),
    };
  } catch (error) {
    console.error('[CLOUDSQL] getDeltaChangesSince failed:', error);
    throw new Error('Unable to load incremental updates. Please try again.', { cause: error });
  }
}

export interface SyncPushPayload {
  students?: any[];
  deletedKeys?: string[];
  deletedUserIds?: string[];
  users?: any[];
  schoolLogo?: string;
  tcShowWatermark?: boolean;
  studentRegisters?: any[];
  isRestore?: boolean;
  source?: string;
}

export async function applySyncPush(payload: SyncPushPayload, actorUid: string | null) {
  try {
    return await db.transaction(async (tx) => {
      const state = await ensureBaseMetadataInitialized(tx);
      const fromRevision = Number(state.revision || 1);
      const nextRevision = fromRevision + 1;
      const now = Date.now();
      const isRestore = Boolean(payload.isRestore);
      const source = typeof payload.source === 'string' ? payload.source.slice(0, 64) : 'client-sync';

      let upsertedCount = 0;
      let deletedCount = 0;
      let metadataChanged = false;

      // Load existing student keys & timestamps for conflict-safe delta detection
      const existingStudents = await tx
        .select({
          studentKey: studentsTable.studentKey,
          localId: studentsTable.localId,
          rollNumber: studentsTable.rollNumber,
          scholarNo: studentsTable.scholarNo,
          studentName: studentsTable.studentName,
          isDeleted: studentsTable.isDeleted,
          updatedAt: studentsTable.updatedAt,
          createdAt: studentsTable.createdAt,
        })
        .from(studentsTable);

      const existingMap = new Map(existingStudents.map((row) => [row.studentKey, row]));
      const activeRevivedKeys = new Set<string>();

      const rowsToUpsert: Array<typeof studentsTable.$inferInsert> = [];

      if (Array.isArray(payload.students)) {
        const dedupedIncoming = new Map<string, any>();
        for (const s of payload.students) {
          if (!s || typeof s !== 'object' || isDummy1915To1969(s)) continue;
          const key = getCanonicalStudentKey(s);
          if (!key) continue;
          const prev = dedupedIncoming.get(key);
          if (!prev || Number(s.updatedAt || 0) >= Number(prev.updatedAt || 0)) {
            dedupedIncoming.set(key, s);
          }
        }

        if (isRestore) {
          // Authoritative full restore: remove old records not in restore set, then upsert all restored records
          const incomingKeys = new Set(dedupedIncoming.keys());
          const keysToRemove: string[] = [];
          for (const existingKey of existingMap.keys()) {
            if (!incomingKeys.has(existingKey)) {
              keysToRemove.push(existingKey);
            }
          }
          for (let i = 0; i < keysToRemove.length; i += 400) {
            const batch = keysToRemove.slice(i, i + 400);
            if (batch.length > 0) {
              await tx.delete(studentsTable).where(inArray(studentsTable.studentKey, batch));
              deletedCount += batch.length;
            }
          }
        }

        for (const [key, incoming] of dedupedIncoming.entries()) {
          const existing = existingMap.get(key);
          const incomingUpdatedAt = Number(incoming.updatedAt || incoming.createdAt || now);
          const existingUpdatedAt = Number(existing?.updatedAt || existing?.createdAt || 0);
          const isActiveRevival = Boolean(existing?.isDeleted && !incoming.isDeleted);
          const incomingIsNewer = !existing || incomingUpdatedAt > existingUpdatedAt;
          const sameTsChanged =
            Boolean(existing) &&
            incomingUpdatedAt === existingUpdatedAt &&
            (Boolean(existing?.isDeleted) !== Boolean(incoming.isDeleted) ||
              existing?.studentName !== String(incoming.studentName || '').trim());

          if (isRestore || incomingIsNewer || isActiveRevival || sameTsChanged) {
            rowsToUpsert.push(
              mapClientStudentToInsertRow(incoming, key, nextRevision, actorUid, now)
            );
            if (!incoming.isDeleted) {
              activeRevivedKeys.add(key);
            }
          }
        }

        // Batch upsert changed students (chunks of 200 rows for fast parameterized inserts)
        for (let i = 0; i < rowsToUpsert.length; i += 200) {
          const chunk = rowsToUpsert.slice(i, i + 200);
          for (const row of chunk) {
            await tx
              .insert(studentsTable)
              .values(row)
              .onConflictDoUpdate({
                target: studentsTable.studentKey,
                set: {
                  localId: row.localId,
                  rollNumber: row.rollNumber,
                  scholarNo: row.scholarNo,
                  studentName: row.studentName,
                  fatherName: row.fatherName,
                  motherName: row.motherName,
                  admissionDate: row.admissionDate,
                  className: row.className,
                  section: row.section,
                  dob: row.dob,
                  gender: row.gender,
                  mobile: row.mobile,
                  address: row.address,
                  tcIssueDate: row.tcIssueDate,
                  samagraId: row.samagraId,
                  penNumber: row.penNumber,
                  apaarId: row.apaarId,
                  religion: row.religion,
                  caste: row.caste,
                  subCaste: row.subCaste,
                  lastClassStudy: row.lastClassStudy,
                  lastClassYear: row.lastClassYear,
                  lastClassResult: row.lastClassResult,
                  isTcGenerated: row.isTcGenerated,
                  tcGeneratedAt: row.tcGeneratedAt,
                  generatedTcDetails: row.generatedTcDetails,
                  scholarRegisterPage: row.scholarRegisterPage,
                  remarks: row.remarks,
                  isDeleted: row.isDeleted,
                  revision: row.revision,
                  updatedByUid: row.updatedByUid,
                  updatedAt: row.updatedAt,
                },
              });
          }
          upsertedCount += chunk.length;
        }
      }

      // Process explicit deletedKeys (tombstones)
      if (!isRestore && Array.isArray(payload.deletedKeys) && payload.deletedKeys.length > 0) {
        const keysToMarkDeleted = new Set<string>();
        for (const rawK of payload.deletedKeys) {
          const k = String(rawK || '').trim();
          if (!k) continue;
          const scholarPrefixMatch = k.match(/^scholar_(.+?)_id_/);
          const extractedScholar = scholarPrefixMatch
            ? cleanNorm(scholarPrefixMatch[1])
            : k.startsWith('sch_')
              ? cleanNorm(k.slice(4))
              : cleanNorm(k);

          for (const [key, existing] of existingMap.entries()) {
            if (activeRevivedKeys.has(key) || existing.isDeleted) continue;
            const matchRoll = String(existing.rollNumber || existing.scholarNo || '').trim();
            const normRoll = cleanNorm(matchRoll);
            const idMatches =
              Boolean(existing.localId) &&
              (existing.localId === k || `id_${existing.localId}` === k);
            const rollMatches =
              Boolean(normRoll) &&
              (normRoll.toLowerCase() === extractedScholar.toLowerCase() ||
                matchRoll === k ||
                key === k ||
                key === k.toLowerCase());
            if (key === k || key === k.toLowerCase() || idMatches || rollMatches) {
              keysToMarkDeleted.add(key);
            }
          }
        }

        const deleteList = Array.from(keysToMarkDeleted);
        for (let i = 0; i < deleteList.length; i += 250) {
          const batch = deleteList.slice(i, i + 250);
          if (batch.length > 0) {
            await tx
              .update(studentsTable)
              .set({
                isDeleted: true,
                revision: nextRevision,
                updatedAt: now,
                updatedByUid: actorUid,
              })
              .where(inArray(studentsTable.studentKey, batch));
            deletedCount += batch.length;
          }
        }
      }

      // Sync studentRegisters if provided
      const incomingRegs = normalizeIncomingRegisters(payload.studentRegisters);
      if (incomingRegs.length > 0) {
        const currentRegs = await tx.select().from(registersTable);
        const currentRegSig = JSON.stringify(
          currentRegs
            .map((r) => ({
              id: r.id,
              name: r.name,
              registerNumber: r.registerNumber,
              scholarFrom: r.scholarFrom,
              scholarTo: r.scholarTo,
              description: r.description,
              status: r.status,
            }))
            .sort((a, b) => a.registerNumber - b.registerNumber)
        );
        const incomingRegSig = JSON.stringify(
          incomingRegs
            .map((r) => ({
              id: String(r.id || `reg-${r.registerNumber}`),
              name: String(r.name || `Register ${r.registerNumber}`),
              registerNumber: Number(r.registerNumber || 1),
              scholarFrom: Number(r.scholarFrom || 1),
              scholarTo: Number(r.scholarTo || 1),
              description: String(r.description || ''),
              status: String(r.status || 'active'),
            }))
            .sort((a, b) => a.registerNumber - b.registerNumber)
        );

        if (currentRegSig !== incomingRegSig) {
          await tx.delete(registersTable);
          await tx.insert(registersTable).values(
            incomingRegs.map((r) => ({
              id: String(r.id || `reg-${r.registerNumber}`),
              name: String(r.name || `Register ${r.registerNumber}`),
              registerNumber: Number(r.registerNumber || 1),
              scholarFrom: Number(r.scholarFrom || 1),
              scholarTo: Number(r.scholarTo || 1),
              description: String(r.description || ''),
              status: String(r.status || 'active'),
              createdAt: Number(r.createdAt || now),
              updatedAt: now,
            }))
          );
          metadataChanged = true;
        }
      }

      // Delete removed portalUsers if deletedUserIds provided (never allow deleting primary admin)
      const deletedUserIdSet = new Set<string>();
      if (Array.isArray(payload.deletedUserIds) && payload.deletedUserIds.length > 0) {
        const toDeleteIds = Array.from(
          new Set(
            payload.deletedUserIds
              .map((id) => String(id || '').trim())
              .filter((id) => id && id.toLowerCase() !== 'admin')
          )
        );
        if (toDeleteIds.length > 0) {
          toDeleteIds.forEach((id) => deletedUserIdSet.add(id));
          const existingToDelete = await tx
            .select({ id: portalUsersTable.id })
            .from(portalUsersTable)
            .where(inArray(portalUsersTable.id, toDeleteIds));
          if (existingToDelete.length > 0) {
            await tx
              .delete(portalUsersTable)
              .where(inArray(portalUsersTable.id, existingToDelete.map((r) => r.id)));
            metadataChanged = true;
          }
        }
      }

      // Sync portalUsers if provided
      if (Array.isArray(payload.users) && payload.users.length > 0) {
        const currentPortalUsers = await tx.select().from(portalUsersTable);
        const currentUserMap = new Map(currentPortalUsers.map((u) => [u.id, u]));

        for (const u of payload.users) {
          if (!u || typeof u !== 'object' || (!u.id && !u.username)) continue;
          const uid = String(u.id || u.username);
          if (deletedUserIdSet.has(uid)) continue;
          const uname = String(u.username || u.id);
          const existingU = currentUserMap.get(uid);
          const incomingUUpdated = Number(u.updatedAt || u.createdAt || now);
          const existingUUpdated = Number(existingU?.updatedAt || existingU?.createdAt || 0);

          if (!existingU || incomingUUpdated > existingUUpdated) {
            await tx
              .insert(portalUsersTable)
              .values({
                id: uid,
                username: uname,
                fullName: String(u.fullName || uname),
                email: u.email ? String(u.email) : null,
                passwordHash: String(u.passwordHash || ''),
                role: String(u.role || 'Operator'),
                permissions:
                  u.permissions && typeof u.permissions === 'object' ? u.permissions : {},
                createdAt: Number(u.createdAt || now),
                updatedAt: incomingUUpdated,
              })
              .onConflictDoUpdate({
                target: portalUsersTable.id,
                set: {
                  username: uname,
                  fullName: String(u.fullName || uname),
                  email: u.email ? String(u.email) : null,
                  passwordHash: String(u.passwordHash || ''),
                  role: String(u.role || 'Operator'),
                  permissions:
                    u.permissions && typeof u.permissions === 'object' ? u.permissions : {},
                  updatedAt: incomingUUpdated,
                },
              });
            metadataChanged = true;
          }
        }
      }

      // Sync school settings
      const nextSchoolLogo =
        typeof payload.schoolLogo === 'string' && payload.schoolLogo !== state.schoolLogo
          ? payload.schoolLogo
          : state.schoolLogo;
      const nextTcWatermark =
        payload.tcShowWatermark !== undefined
          ? Boolean(payload.tcShowWatermark)
          : state.tcShowWatermark;
      if (nextSchoolLogo !== state.schoolLogo || nextTcWatermark !== state.tcShowWatermark) {
        metadataChanged = true;
      }

      const anyChange = upsertedCount > 0 || deletedCount > 0 || metadataChanged || isRestore;
      const finalRevision = anyChange ? nextRevision : fromRevision;
      const finalLastUpdated = anyChange ? now : Number(state.lastUpdated || now);

      // Recompute authoritative active count & deterministic content hash
      const activeRows = await tx
        .select({
          rollNumber: studentsTable.rollNumber,
          scholarNo: studentsTable.scholarNo,
          studentName: studentsTable.studentName,
          updatedAt: studentsTable.updatedAt,
          createdAt: studentsTable.createdAt,
        })
        .from(studentsTable)
        .where(eq(studentsTable.isDeleted, false));

      const activeCount = activeRows.length;
      const nextExplicitWipe =
        activeCount === 0 &&
        (deletedCount > 0 ? true : Boolean(state.explicitWipe));
      const dataHash = computeActiveStudentsHash(activeRows, finalRevision, finalLastUpdated);

      if (anyChange || activeCount !== state.activeStudentCount || dataHash !== state.dataHash) {
        await tx
          .update(syncStateTable)
          .set({
            revision: finalRevision,
            lastUpdated: finalLastUpdated,
            explicitWipe: nextExplicitWipe,
            schoolLogo: nextSchoolLogo,
            tcShowWatermark: nextTcWatermark,
            dataHash,
            activeStudentCount: activeCount,
            updatedByUid: actorUid,
          })
          .where(eq(syncStateTable.id, 'global'));
      }

      if (anyChange) {
        const actionType = isRestore
          ? 'full_restore'
          : upsertedCount > 0 || deletedCount > 0
            ? 'delta'
            : 'settings';
        await tx.insert(syncChangeLogTable).values({
          fromRevision,
          toRevision: finalRevision,
          action: actionType,
          upsertedCount,
          deletedCount,
          source,
          actorUid,
          createdAt: now,
        });
      }

      const [regRows, changedStudentRows] = await Promise.all([
        tx.select().from(registersTable).orderBy(asc(registersTable.registerNumber)),
        anyChange
          ? tx
              .select()
              .from(studentsTable)
              .where(and(eq(studentsTable.revision, finalRevision)))
          : Promise.resolve([]),
      ]);

      return {
        success: true,
        changed: anyChange,
        upsertedCount,
        deletedCount,
        count: activeCount,
        revision: finalRevision,
        lastUpdated: finalLastUpdated,
        dataHash,
        explicitWipe: nextExplicitWipe,
        changedStudents: changedStudentRows.map(mapStudentRowToClient),
        schoolLogo: nextSchoolLogo,
        tcShowWatermark: nextTcWatermark,
        studentRegisters:
          regRows.length > 0
            ? regRows.map((r) => ({
                id: r.id,
                name: r.name,
                registerNumber: r.registerNumber,
                scholarFrom: r.scholarFrom,
                scholarTo: r.scholarTo,
                description: r.description,
                status: r.status,
                createdAt: Number(r.createdAt || 0),
              }))
            : DEFAULT_STUDENT_REGISTERS,
      };
    });
  } catch (error) {
    console.error('[CLOUDSQL] applySyncPush failed:', error);
    throw new Error('Failed to save changes to database. Local cache preserved.', { cause: error });
  }
}

export async function wipeCloudSqlDatabase(actorUid: string | null) {
  try {
    return await db.transaction(async (tx) => {
      const state = await ensureBaseMetadataInitialized(tx);
      const fromRevision = Number(state.revision || 1);
      const nextRevision = fromRevision + 1;
      const now = Date.now();

      const existingCountRows = await tx
        .select({ studentKey: studentsTable.studentKey })
        .from(studentsTable)
        .where(eq(studentsTable.isDeleted, false));

      await tx.delete(studentsTable);

      const dataHash = computeActiveStudentsHash([], nextRevision, now);
      await tx
        .update(syncStateTable)
        .set({
          revision: nextRevision,
          lastUpdated: now,
          explicitWipe: true,
          dataHash,
          activeStudentCount: 0,
          updatedByUid: actorUid,
        })
        .where(eq(syncStateTable.id, 'global'));

      await tx.insert(syncChangeLogTable).values({
        fromRevision,
        toRevision: nextRevision,
        action: 'wipe',
        upsertedCount: 0,
        deletedCount: existingCountRows.length,
        source: 'system-wipe',
        actorUid,
        createdAt: now,
      });

      return {
        success: true,
        count: 0,
        revision: nextRevision,
        lastUpdated: now,
        dataHash,
        explicitWipe: true,
      };
    });
  } catch (error) {
    console.error('[CLOUDSQL] wipeCloudSqlDatabase failed:', error);
    throw new Error('Failed to reset database. Please try again.', { cause: error });
  }
}

function constantTimeComparePassword(plain: string, storedHash: string): boolean {
  const cleanPlain = String(plain ?? '').trim();
  const cleanStored = String(storedHash ?? '').trim();
  if (!cleanPlain || !cleanStored) return false;

  if (cleanStored.startsWith('scrypt:')) {
    const parts = cleanStored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, hexDigest] = parts;
    if (!salt || !hexDigest) return false;
    try {
      const derived = crypto.scryptSync(cleanPlain, salt, 64);
      const expected = Buffer.from(hexDigest, 'hex');
      return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  const plainDigest = crypto.createHash('sha256').update(cleanPlain, 'utf8').digest();
  const storedDigest = crypto.createHash('sha256').update(cleanStored, 'utf8').digest();
  return crypto.timingSafeEqual(plainDigest, storedDigest);
}

export async function verifyPortalCredentials(username: string, password: string) {
  try {
    await ensureBaseMetadataInitialized();
    const normalizedUsername = String(username || '').trim().toLowerCase();
    const cleanPassword = String(password || '').trim();
    if (!normalizedUsername || !cleanPassword) return null;

    const allPortalUsers = await db.select().from(portalUsersTable);
    const matched = allPortalUsers.find(
      (u) =>
        u.username.trim().toLowerCase() === normalizedUsername ||
        u.id.trim().toLowerCase() === normalizedUsername
    );
    if (!matched) return null;

    if (!constantTimeComparePassword(cleanPassword, matched.passwordHash)) {
      return null;
    }

    return {
      id: matched.id,
      username: matched.username,
      fullName: matched.fullName,
      email: matched.email || undefined,
      role: matched.role as 'Admin' | 'Operator',
      permissions: matched.permissions,
      createdAt: Number(matched.createdAt || 0),
      updatedAt: Number(matched.updatedAt || 0),
    };
  } catch (error) {
    console.error('[CLOUDSQL] verifyPortalCredentials failed:', error);
    throw new Error('Authentication verification temporarily unavailable.', { cause: error });
  }
}
