import { db, extractNumericScholarNo, isGhostOrDummyStudentRecord, normalizeHindiText } from '../db';
import { cleanIdValue } from './idFormatters';

export interface PersistedOcrDraftPayload {
  pages: any[];
  activePageIndex: number;
  activeRecordIndex: number;
  savedAt: number;
  explicitlyCleared?: boolean;
  approvedPageIds?: string[];
  draftHash?: string;
}

export interface OcrDraftMeta {
  savedAt: number;
  pageCount: number;
  pageIds: string[];
  explicitlyCleared: boolean;
  approvedPageIds?: string[];
  draftHash?: string;
  clientId?: string;
}

export const OCR_DRAFT_DB_NAME = 'sms_ocr_draft_store';
export const OCR_DRAFT_STORE_NAME = 'drafts';
export const OCR_DRAFT_KEY = 'active_ocr_review_v1';
const APPROVED_PAGE_IDS_STORAGE_KEY = 'sms_ocr_approved_page_ids_v1';
const OCR_PENDING_PUSH_KEY = 'sms_ocr_pending_local_push_v1';
const MAX_APPROVED_PAGE_IDS = 1000;

const KEEP_SERVER_IMAGE_TOKEN = '__KEEP_SERVER_IMAGE__';
const KEEP_LOCAL_IMAGE_TOKEN = '__KEEP_LOCAL_IMAGE__';

const NO_CACHE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-cache, no-store, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
  'Surrogate-Control': 'no-store'
};

export const SYNC_CLIENT_ID = `ocr_client_${Math.random().toString(36).slice(2, 10)}_${Date.now()}`;

// Fast RAM caches so unchanged multi-megabyte base64 page images are NEVER re-uploaded or re-downloaded
const localImageCache = new Map<string, string>();
const serverKnownImageIds = new Set<string>();
const knownApprovedPageIds = new Set<string>();
let approvedIdsLoadedFromStorage = false;
let lastConfirmedServerSavedAt = 0;
let lastConfirmedServerDraftHash = '';

export const getPendingLocalOcrPushTimestamp = (): number => {
  if (typeof localStorage === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(OCR_PENDING_PUSH_KEY);
    if (!raw) return 0;
    if (raw === 'true') return 1; // Legacy boolean marker
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
};

export const hasPendingLocalOcrPush = (): boolean => {
  return getPendingLocalOcrPushTimestamp() > 0;
};

export const setPendingLocalOcrPush = (pending: boolean): void => {
  if (typeof localStorage === 'undefined') return;
  try {
    if (pending) {
      localStorage.setItem(OCR_PENDING_PUSH_KEY, String(Date.now()));
    } else {
      localStorage.removeItem(OCR_PENDING_PUSH_KEY);
    }
  } catch {
    // Non-blocking storage write
  }
};

const loadApprovedPageIdsFromStorageOnce = () => {
  if (approvedIdsLoadedFromStorage) return;
  approvedIdsLoadedFromStorage = true;
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(APPROVED_PAGE_IDS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        const id = String(item || '').trim();
        if (id) knownApprovedPageIds.add(id);
      }
    }
  } catch {
    // Non-blocking storage read
  }
};

const persistApprovedPageIdsToStorage = () => {
  if (typeof localStorage === 'undefined') return;
  try {
    const arr = Array.from(knownApprovedPageIds);
    const trimmed = arr.length > MAX_APPROVED_PAGE_IDS ? arr.slice(-MAX_APPROVED_PAGE_IDS) : arr;
    if (trimmed.length !== arr.length) {
      knownApprovedPageIds.clear();
      for (const id of trimmed) knownApprovedPageIds.add(id);
    }
    localStorage.setItem(APPROVED_PAGE_IDS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Non-blocking storage write
  }
};

export const getKnownApprovedPageIds = (): string[] => {
  loadApprovedPageIdsFromStorageOnce();
  return Array.from(knownApprovedPageIds);
};

export const rememberApprovedPageIds = (ids: string[] | undefined | null): string[] => {
  loadApprovedPageIdsFromStorageOnce();
  if (Array.isArray(ids) && ids.length > 0) {
    let changed = false;
    for (const item of ids) {
      const id = String(item || '').trim();
      if (id && !knownApprovedPageIds.has(id)) {
        knownApprovedPageIds.add(id);
        localImageCache.delete(id);
        serverKnownImageIds.delete(id);
        changed = true;
      }
    }
    if (changed) {
      persistApprovedPageIdsToStorage();
    }
  }
  return Array.from(knownApprovedPageIds);
};

export const filterOutApprovedPages = <T extends { pageId?: string; isReviewed?: boolean; isApproved?: boolean }>(
  pages: T[] | undefined | null,
  extraApprovedIds?: string[]
): T[] => {
  if (!Array.isArray(pages) || pages.length === 0) return [];
  if (extraApprovedIds && extraApprovedIds.length > 0) {
    rememberApprovedPageIds(extraApprovedIds);
  } else {
    loadApprovedPageIdsFromStorageOnce();
  }
  return pages.filter((pg) => {
    if (!pg || typeof pg !== 'object') return false;
    const pid = String(pg.pageId || '').trim();
    if (pg.isReviewed === true || pg.isApproved === true) {
      if (pid) rememberApprovedPageIds([pid]);
      return false;
    }
    if (pid && knownApprovedPageIds.has(pid)) {
      localImageCache.delete(pid);
      serverKnownImageIds.delete(pid);
      return false;
    }
    return true;
  });
};

export type OcrPageDbMatchStatus = 'none' | 'exact_done' | 'doubt_check';

export interface OcrPageDbMatchDetail {
  recordIndex: number;
  ocrScholarNo: string;
  ocrStudentName: string;
  ocrFatherName: string;
  dbScholarNo: string;
  dbStudentName: string;
  dbFatherName: string;
  matchKind: 'exact' | 'scholar_name_mismatch' | 'name_father_only';
  reason: string;
}

export interface OcrPageDbAuditResult {
  pageId: string;
  pageNum: number;
  status: OcrPageDbMatchStatus;
  matchedCount: number;
  totalValidCount: number;
  details: OcrPageDbMatchDetail[];
  summaryReason: string;
}

const getOcrFieldVal = (f: any): string => {
  if (f === null || f === undefined) return '';
  if (typeof f === 'object' && 'value' in f) return String(f.value || '').trim();
  return String(f || '').trim();
};

const getValidOcrPageRecords = (pg: Record<string, any>): any[] => {
  return (Array.isArray(pg?.records) ? pg.records : []).filter((rec: any) => {
    const rawName = normalizeHindiText(getOcrFieldVal(rec?.studentName));
    const cleanSch = cleanIdValue(getOcrFieldVal(rec?.rollNumber));
    if (
      rawName.toLowerCase().includes('dummy') ||
      rawName.toLowerCase().includes('ghost') ||
      cleanSch === '---' || cleanSch === '--' || cleanSch === '-' ||
      cleanSch === '#---' || cleanSch === '#--' || cleanSch === '#-'
    ) {
      return false;
    }
    return Boolean(rawName || cleanSch);
  });
};

/**
 * Classifies each OCR page against existing active Student Register DB records WITHOUT deleting anything:
 * - 'exact_done': EVERY valid record on the page matches an active DB student on BOTH Scholar No AND Student Name (and Father Name if present on both).
 * - 'doubt_check': Partial match, OR Scholar No matches DB with a different/missing Name or Father Name, OR Name+Father matches DB without matching Scholar No.
 * - 'none': Completely new entries not found in DB (or failed/empty pages).
 */
export const analyzeOcrPagesAgainstStudents = <T extends Record<string, any>>(
  pages: T[] | undefined | null,
  students: any[] | undefined | null
): Map<string, OcrPageDbAuditResult> => {
  const resultMap = new Map<string, OcrPageDbAuditResult>();
  if (!Array.isArray(pages) || pages.length === 0) return resultMap;

  const byScholarExact = new Map<string, any[]>();
  const byScholarNumeric = new Map<number, any[]>();
  const byNameFather = new Map<string, any[]>();

  for (const s of Array.isArray(students) ? students : []) {
    if (!s || s.isDeleted || isGhostOrDummyStudentRecord(s)) continue;
    const sch = cleanIdValue(s.rollNumber || s.scholarNo || s.generatedTcDetails?.scholarNo);
    if (sch) {
      const list = byScholarExact.get(sch) || [];
      list.push(s);
      byScholarExact.set(sch, list);
      const num = extractNumericScholarNo(sch);
      if (num !== null) {
        const nList = byScholarNumeric.get(num) || [];
        nList.push(s);
        byScholarNumeric.set(num, nList);
      }
    }
    const normName = normalizeHindiText(s.studentName || '');
    const normFather = normalizeHindiText(s.fatherName || '');
    if (normName && normFather) {
      const nfKey = `${normName}::${normFather}`;
      const nfList = byNameFather.get(nfKey) || [];
      nfList.push(s);
      byNameFather.set(nfKey, nfList);
    }
  }

  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i];
    const pid = String(pg?.pageId || `page_${pg?.pageNum || i + 1}`).trim();
    const pageNum = Number(pg?.pageNum || i + 1);

    if (!pg || pg.error) {
      resultMap.set(pid, {
        pageId: pid,
        pageNum,
        status: 'none',
        matchedCount: 0,
        totalValidCount: 0,
        details: [],
        summaryReason: ''
      });
      continue;
    }

    const validRecs = getValidOcrPageRecords(pg);
    if (validRecs.length === 0) {
      resultMap.set(pid, {
        pageId: pid,
        pageNum,
        status: 'none',
        matchedCount: 0,
        totalValidCount: 0,
        details: [],
        summaryReason: ''
      });
      continue;
    }

    let exactCount = 0;
    const details: OcrPageDbMatchDetail[] = [];

    for (let rIdx = 0; rIdx < validRecs.length; rIdx++) {
      const rec = validRecs[rIdx];
      const ocrScholar = cleanIdValue(getOcrFieldVal(rec?.rollNumber));
      const ocrNum = ocrScholar ? extractNumericScholarNo(ocrScholar) : null;
      const ocrNameRaw = getOcrFieldVal(rec?.studentName);
      const ocrFatherRaw = getOcrFieldVal(rec?.fatherName);
      const ocrName = normalizeHindiText(ocrNameRaw);
      const ocrFather = normalizeHindiText(ocrFatherRaw);

      const scholarCandidates: any[] = [];
      if (ocrScholar && byScholarExact.has(ocrScholar)) {
        scholarCandidates.push(...(byScholarExact.get(ocrScholar) || []));
      } else if (ocrNum !== null && byScholarNumeric.has(ocrNum)) {
        scholarCandidates.push(...(byScholarNumeric.get(ocrNum) || []));
      }

      if (scholarCandidates.length > 0) {
        const exactMatch = scholarCandidates.find((dbStu) => {
          const dbName = normalizeHindiText(dbStu.studentName || '');
          const dbFather = normalizeHindiText(dbStu.fatherName || '');
          if (!ocrName || !dbName || ocrName !== dbName) return false;
          if (ocrFather && dbFather && ocrFather !== dbFather) return false;
          return true;
        });

        if (exactMatch) {
          exactCount++;
          const dbSch = cleanIdValue(exactMatch.rollNumber || exactMatch.scholarNo || '');
          details.push({
            recordIndex: rIdx,
            ocrScholarNo: ocrScholar,
            ocrStudentName: ocrNameRaw || ocrName,
            ocrFatherName: ocrFatherRaw || ocrFather,
            dbScholarNo: dbSch,
            dbStudentName: exactMatch.studentName || '',
            dbFatherName: exactMatch.fatherName || '',
            matchKind: 'exact',
            reason: `Scholar #${ocrScholar} व नाम "${exactMatch.studentName || ocrNameRaw}" पहले से Database में दर्ज है`
          });
        } else {
          const firstCand = scholarCandidates[0];
          const dbSch = cleanIdValue(firstCand.rollNumber || firstCand.scholarNo || '');
          details.push({
            recordIndex: rIdx,
            ocrScholarNo: ocrScholar,
            ocrStudentName: ocrNameRaw || '(रिक्त)',
            ocrFatherName: ocrFatherRaw || '',
            dbScholarNo: dbSch,
            dbStudentName: firstCand.studentName || '',
            dbFatherName: firstCand.fatherName || '',
            matchKind: 'scholar_name_mismatch',
            reason: `Doubt: Scholar #${ocrScholar} DB में "${firstCand.studentName || 'N/A'}" के नाम से है, जबकि OCR में "${ocrNameRaw || 'रिक्त'}" पढ़ा गया`
          });
        }
        continue;
      }

      if (ocrName && ocrFather) {
        const nfMatches = byNameFather.get(`${ocrName}::${ocrFather}`);
        if (nfMatches && nfMatches.length > 0) {
          const firstNf = nfMatches[0];
          const dbSch = cleanIdValue(firstNf.rollNumber || firstNf.scholarNo || '');
          details.push({
            recordIndex: rIdx,
            ocrScholarNo: ocrScholar || '(रिक्त)',
            ocrStudentName: ocrNameRaw,
            ocrFatherName: ocrFatherRaw,
            dbScholarNo: dbSch || '(रिक्त)',
            dbStudentName: firstNf.studentName || '',
            dbFatherName: firstNf.fatherName || '',
            matchKind: 'name_father_only',
            reason: `Doubt: नाम "${ocrNameRaw}" व पिता "${ocrFatherRaw}" DB में Scholar #${dbSch || 'N/A'} से मेल खाते हैं (Scholar No अलग/रिक्त)`
          });
        }
      }
    }

    let status: OcrPageDbMatchStatus = 'none';
    let summaryReason = '';
    if (exactCount === validRecs.length && details.length === validRecs.length) {
      status = 'exact_done';
      summaryReason = `सभी ${validRecs.length} छात्र पहले से Database में मौजूद हैं (Cross-check कर Clear कर सकते हैं)`;
    } else if (details.length > 0) {
      status = 'doubt_check';
      const hasMismatch = details.some((d) => d.matchKind !== 'exact');
      if (hasMismatch) {
        summaryReason = `Doubt: ${details.length}/${validRecs.length} रिकॉर्ड में Scholar No या नाम आंशिक रूप से DB से मिला — कृपया Manual Cross-Check करें`;
      } else {
        summaryReason = `Partial Match: ${exactCount}/${validRecs.length} छात्र DB में मिले, बाकी नए हैं — कृपया Manual Cross-Check करें`;
      }
    }

    resultMap.set(pid, {
      pageId: pid,
      pageNum,
      status,
      matchedCount: details.length,
      totalValidCount: validRecs.length,
      details,
      summaryReason
    });
  }

  return resultMap;
};

/**
 * STRICT auto-clean policy:
 * 1. Manually approved/cleared pages (isReviewed/isApproved/knownApprovedPageIds) are ALWAYS removed.
 * 2. Freshly uploaded/scanned files (pg.isFreshUpload === true or in protectedPageIds) are NEVER auto-cleaned by assumption —
 *    all pages remain visible (e.g. 99/99) and any DB matches/doubts are surfaced for manual cross-check & single/multi clear.
 * 3. For older restored drafts (not fresh uploads), ONLY pages where EVERY record has a 100% exact multi-field DB match
 *    (Scholar No + Student Name + Father Name) are auto-cleaned. Doubtful / partial / Scholar-only / Name-only matches are NEVER auto-cleaned.
 */
export const pruneAlreadyDoneOcrPages = async <T extends Record<string, any>>(
  pages: T[] | undefined | null,
  options?: { protectedPageIds?: Set<string> }
): Promise<{ remainingPages: T[]; clearedPageIds: string[] }> => {
  if (!Array.isArray(pages) || pages.length === 0) {
    return { remainingPages: [], clearedPageIds: [] };
  }

  const preFiltered = filterOutApprovedPages(pages);
  const clearedPageIds: string[] = [];

  for (const pg of pages) {
    const pid = String(pg?.pageId || '').trim();
    if (pid && !preFiltered.includes(pg)) {
      clearedPageIds.push(pid);
    }
  }

  if (preFiltered.length === 0) {
    if (clearedPageIds.length > 0) rememberApprovedPageIds(clearedPageIds);
    return { remainingPages: [], clearedPageIds };
  }

  const protectedSet = options?.protectedPageIds;

  // Check if any non-fresh, unprotected page even exists before querying DB
  const hasCandidateLegacyPages = preFiltered.some((pg) => {
    const pid = String(pg?.pageId || '').trim();
    if (!pg || pg.error) return false;
    if (pg.isFreshUpload === true) return false;
    if (pid && protectedSet?.has(pid)) return false;
    return true;
  });

  if (!hasCandidateLegacyPages) {
    if (clearedPageIds.length > 0) rememberApprovedPageIds(clearedPageIds);
    return { remainingPages: preFiltered, clearedPageIds };
  }

  try {
    const allLocalStudents = await db.students.toArray().catch(() => []);
    const auditMap = analyzeOcrPagesAgainstStudents(preFiltered, allLocalStudents);
    const remainingPages: T[] = [];

    for (let i = 0; i < preFiltered.length; i++) {
      const pg = preFiltered[i];
      const pid = String(pg?.pageId || `page_${pg?.pageNum || i + 1}`).trim();

      if (!pg || pg.isReviewed === true || pg.isApproved === true) {
        if (pg?.pageId) clearedPageIds.push(String(pg.pageId).trim());
        continue;
      }

      // Never auto-clean newly uploaded/scanned files or protected active-session pages or errored pages
      if (pg.isFreshUpload === true || pg.error || (pg.pageId && protectedSet?.has(String(pg.pageId).trim()))) {
        remainingPages.push(pg);
        continue;
      }

      // For older restored drafts ONLY: auto-clean strictly when 100% exact multi-field DB match (zero doubt)
      const audit = auditMap.get(pid);
      if (audit && audit.status === 'exact_done' && audit.totalValidCount > 0) {
        if (pg.pageId) clearedPageIds.push(String(pg.pageId).trim());
        continue;
      }

      // All doubtful, partial, or new pages stay untouched for manual cross-check
      remainingPages.push(pg);
    }

    if (clearedPageIds.length > 0) {
      rememberApprovedPageIds(clearedPageIds);
    }

    return { remainingPages, clearedPageIds };
  } catch {
    return { remainingPages: preFiltered, clearedPageIds };
  }
};

export const getLastServerDraftSavedAt = (): number => lastConfirmedServerSavedAt;
export const getLastServerDraftHash = (): string => lastConfirmedServerDraftHash;

const cachePageImagesLocally = (pages: any[]) => {
  if (!Array.isArray(pages)) return;
  for (const pg of pages) {
    if (pg && pg.pageId && typeof pg.previewUrl === 'string' && pg.previewUrl.startsWith('data:')) {
      localImageCache.set(String(pg.pageId), pg.previewUrl);
    }
  }
};

const openOcrDraftDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(OCR_DRAFT_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(OCR_DRAFT_STORE_NAME)) {
        idb.createObjectStore(OCR_DRAFT_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export const loadOcrDraftLocal = async (): Promise<PersistedOcrDraftPayload | null> => {
  loadApprovedPageIdsFromStorageOnce();
  try {
    const idb = await openOcrDraftDb();
    const primary = await new Promise<any>((resolve, reject) => {
      const tx = idb.transaction(OCR_DRAFT_STORE_NAME, 'readonly');
      const store = tx.objectStore(OCR_DRAFT_STORE_NAME);
      const req = store.get(OCR_DRAFT_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });

    if (primary && typeof primary === 'object') {
      idb.close();
      if (Array.isArray(primary.approvedPageIds)) {
        rememberApprovedPageIds(primary.approvedPageIds);
      }
      const rawPages = Array.isArray(primary.pages) ? primary.pages : [];
      const filteredPages = filterOutApprovedPages(rawPages);
      const savedAt = typeof primary.savedAt === 'number' && primary.savedAt > 0 ? primary.savedAt : 1;

      if (filteredPages.length > 0) {
        cachePageImagesLocally(filteredPages);
        const safePIdx = Math.min(Math.max(0, typeof primary.activePageIndex === 'number' ? primary.activePageIndex : 0), filteredPages.length - 1);
        const safeRIdx = typeof primary.activeRecordIndex === 'number' ? primary.activeRecordIndex : 0;
        return {
          pages: filteredPages,
          activePageIndex: safePIdx,
          activeRecordIndex: safeRIdx,
          savedAt,
          explicitlyCleared: false,
          approvedPageIds: getKnownApprovedPageIds(),
          draftHash: typeof primary.draftHash === 'string' ? primary.draftHash : undefined
        };
      }

      // Return explicit cleared tombstone so legacy store entries are NEVER resurrected
      if (primary.explicitlyCleared || rawPages.length > 0) {
        return {
          pages: [],
          activePageIndex: 0,
          activeRecordIndex: 0,
          savedAt,
          explicitlyCleared: true,
          approvedPageIds: getKnownApprovedPageIds(),
          draftHash: typeof primary.draftHash === 'string' ? primary.draftHash : undefined
        };
      }
      return null;
    }

    // Legacy fallback: only when primary key does not exist at all
    const allEntries = await new Promise<any[]>((resolve, reject) => {
      const tx = idb.transaction(OCR_DRAFT_STORE_NAME, 'readonly');
      const store = tx.objectStore(OCR_DRAFT_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
    idb.close();

    const legacyMatch = allEntries
      .filter((item) => item && Array.isArray(item.pages) && item.pages.length > 0)
      .sort((a, b) => Number(b.savedAt || 0) - Number(a.savedAt || 0))[0];

    if (legacyMatch) {
      if (Array.isArray(legacyMatch.approvedPageIds)) {
        rememberApprovedPageIds(legacyMatch.approvedPageIds);
      }
      const filteredLegacy = filterOutApprovedPages(legacyMatch.pages);
      if (filteredLegacy.length > 0) {
        cachePageImagesLocally(filteredLegacy);
        return {
          pages: filteredLegacy,
          activePageIndex: Math.min(Math.max(0, typeof legacyMatch.activePageIndex === 'number' ? legacyMatch.activePageIndex : 0), filteredLegacy.length - 1),
          activeRecordIndex: typeof legacyMatch.activeRecordIndex === 'number' ? legacyMatch.activeRecordIndex : 0,
          savedAt: typeof legacyMatch.savedAt === 'number' && legacyMatch.savedAt > 0 ? legacyMatch.savedAt : 1,
          explicitlyCleared: false,
          approvedPageIds: getKnownApprovedPageIds()
        };
      }
    }

    return null;
  } catch {
    return null;
  }
};

export const saveOcrDraftLocal = async (
  pages: any[],
  activePageIndex: number,
  activeRecordIndex: number,
  savedAt: number,
  explicitlyCleared = false,
  approvedPageIds?: string[],
  draftHash?: string
): Promise<void> => {
  if (approvedPageIds && approvedPageIds.length > 0) {
    rememberApprovedPageIds(approvedPageIds);
  }
  const filteredPages = filterOutApprovedPages(pages);
  cachePageImagesLocally(filteredPages);
  const allApprovedIds = getKnownApprovedPageIds();

  try {
    const idb = await openOcrDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(OCR_DRAFT_STORE_NAME, 'readwrite');
      const store = tx.objectStore(OCR_DRAFT_STORE_NAME);
      if (filteredPages.length === 0) {
        // Clear any legacy keys in the store and persist an explicit cleared tombstone
        store.clear();
        store.put(
          {
            pages: [],
            activePageIndex: 0,
            activeRecordIndex: 0,
            savedAt,
            explicitlyCleared: Boolean(explicitlyCleared || allApprovedIds.length > 0 || (Array.isArray(pages) && pages.length === 0)),
            approvedPageIds: allApprovedIds,
            draftHash: draftHash || 'empty'
          },
          OCR_DRAFT_KEY
        );
      } else {
        const safePIdx = Math.min(Math.max(0, activePageIndex), filteredPages.length - 1);
        store.put(
          {
            pages: filteredPages,
            activePageIndex: safePIdx,
            activeRecordIndex,
            savedAt,
            explicitlyCleared: false,
            approvedPageIds: allApprovedIds,
            draftHash: draftHash || ''
          },
          OCR_DRAFT_KEY
        );
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    idb.close();
  } catch {
    // Non-blocking local persistence
  }
};

export const loadOcrDraftMetaFromServer = async (): Promise<OcrDraftMeta | null> => {
  try {
    const res = await fetch(`/api/ocr/draft/meta?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: NO_CACHE_HEADERS
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && typeof data === 'object') {
      const serverApprovedIds = Array.isArray(data.approvedPageIds) ? data.approvedPageIds : [];
      if (serverApprovedIds.length > 0) {
        rememberApprovedPageIds(serverApprovedIds);
      }
      const approvedSet = new Set(getKnownApprovedPageIds());
      const rawPageIds = Array.isArray(data.pageIds) ? data.pageIds : [];
      const filteredPageIds = rawPageIds.filter((id: any) => {
        const pid = String(id || '').trim();
        return pid ? !approvedSet.has(pid) : true;
      });
      return {
        savedAt: Number(data.savedAt || 0),
        pageCount: filteredPageIds.length,
        pageIds: filteredPageIds,
        explicitlyCleared: Boolean(data.explicitlyCleared) || (rawPageIds.length > 0 && filteredPageIds.length === 0),
        approvedPageIds: getKnownApprovedPageIds(),
        draftHash: typeof data.draftHash === 'string' ? data.draftHash : undefined
      };
    }
    return null;
  } catch {
    return null;
  }
};

export const loadOcrDraftFromServer = async (forceFullImages = false): Promise<PersistedOcrDraftPayload | null> => {
  try {
    const knownIds = forceFullImages ? [] : Array.from(localImageCache.keys());
    const params = new URLSearchParams();
    params.set('_t', String(Date.now()));
    if (knownIds.length > 0 && knownIds.length <= 250) {
      params.set('knownImageIds', knownIds.join(','));
    }
    const res = await fetch(`/api/ocr/draft?${params.toString()}`, {
      cache: 'no-store',
      headers: NO_CACHE_HEADERS
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data?.storedImageIds)) {
      serverKnownImageIds.clear();
      for (const id of data.storedImageIds) {
        const cleanId = String(id || '').trim();
        if (cleanId) serverKnownImageIds.add(cleanId);
      }
    }
    if (data && data.draft && typeof data.draft === 'object') {
      const d = data.draft;
      if (Array.isArray(d.approvedPageIds)) {
        rememberApprovedPageIds(d.approvedPageIds);
      }
      const rawPages = Array.isArray(d.pages) ? d.pages : [];
      const unapprovedRawPages = filterOutApprovedPages(rawPages);

      let needsFullRefetch = false;
      const hydratedPages = unapprovedRawPages.map((pg: any) => {
        if (!pg || typeof pg !== 'object') return pg;
        const pid = String(pg.pageId || '').trim();
        if (pg.previewUrl === KEEP_LOCAL_IMAGE_TOKEN) {
          const cached = pid ? localImageCache.get(pid) : undefined;
          if (cached) {
            serverKnownImageIds.add(pid);
            return { ...pg, previewUrl: cached };
          }
          needsFullRefetch = true;
          return pg;
        }
        if (pid && typeof pg.previewUrl === 'string') {
          if (pg.previewUrl.startsWith('data:')) {
            localImageCache.set(pid, pg.previewUrl);
            serverKnownImageIds.add(pid);
          } else if (pg.previewUrl.startsWith('/api/ocr/draft/image/')) {
            serverKnownImageIds.add(pid);
          }
        }
        return pg;
      });

      if (needsFullRefetch && !forceFullImages) {
        return loadOcrDraftFromServer(true);
      }

      // Prune serverKnownImageIds that are no longer on server
      const activeSet = new Set(hydratedPages.map((p: any) => String(p?.pageId || '').trim()).filter(Boolean));
      for (const id of Array.from(serverKnownImageIds)) {
        if (!activeSet.has(id)) {
          serverKnownImageIds.delete(id);
        }
      }

      const hadAllFilteredOut = rawPages.length > 0 && hydratedPages.length === 0;
      const safePIdx = hydratedPages.length > 0
        ? Math.min(Math.max(0, typeof d.activePageIndex === 'number' ? d.activePageIndex : 0), hydratedPages.length - 1)
        : 0;
      const serverSavedAt = typeof d.savedAt === 'number' ? d.savedAt : 0;
      const serverHash = typeof d.draftHash === 'string' ? d.draftHash : '';

      if (serverSavedAt > lastConfirmedServerSavedAt) {
        lastConfirmedServerSavedAt = serverSavedAt;
      }
      if (serverHash) {
        lastConfirmedServerDraftHash = serverHash;
      }

      return {
        pages: hydratedPages,
        activePageIndex: safePIdx,
        activeRecordIndex: hydratedPages.length > 0 && typeof d.activeRecordIndex === 'number' ? d.activeRecordIndex : 0,
        savedAt: serverSavedAt,
        explicitlyCleared: hydratedPages.length === 0 ? (Boolean(d.explicitlyCleared) || hadAllFilteredOut) : false,
        approvedPageIds: getKnownApprovedPageIds(),
        draftHash: serverHash || undefined
      };
    }
    return null;
  } catch {
    return null;
  }
};

const compressPreviewDataUrl = (dataUrl: string, maxDim = 1600, quality = 0.76): Promise<string> =>
  new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      resolve(dataUrl);
      return;
    }
    try {
      const img = new Image();
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    } catch {
      resolve(dataUrl);
    }
  });

/**
 * Chunked OCR Page Image Uploader:
 * Uploads images in safe <= 3MB batches (never hitting Cloud Run's 32MB HTTP request limit even for 99–500 pages!).
 */
export const uploadOcrPageImagesBatch = async (
  items: Array<{ pageId: string; dataUrl: string }>,
  forceReupload = false
): Promise<boolean> => {
  const toUpload = items.filter((item) => {
    const pid = String(item?.pageId || '').trim();
    const url = typeof item?.dataUrl === 'string' ? item.dataUrl : '';
    if (!pid || !url.startsWith('data:')) return false;
    if (!forceReupload && serverKnownImageIds.has(pid)) return false;
    return true;
  });

  if (toUpload.length === 0) return true;

  // Compress any very large images (> 900KB base64) so uploads are super fast on laptop & mobile networks
  const prepared: Array<{ pageId: string; dataUrl: string }> = [];
  for (const item of toUpload) {
    let dataUrl = item.dataUrl;
    if (dataUrl.length > 900_000) {
      dataUrl = await compressPreviewDataUrl(dataUrl, 1600, 0.76);
    }
    prepared.push({ pageId: item.pageId, dataUrl });
  }

  // Split into safe chunks <= 3 MB (max 4 pages per POST)
  const MAX_CHUNK_BYTES = 3_000_000;
  const MAX_CHUNK_ITEMS = 4;
  const chunks: Array<Array<{ pageId: string; dataUrl: string }>> = [];
  let currentChunk: Array<{ pageId: string; dataUrl: string }> = [];
  let currentBytes = 0;

  for (const entry of prepared) {
    const entryBytes = entry.dataUrl.length + entry.pageId.length + 64;
    if (
      currentChunk.length > 0 &&
      (currentChunk.length >= MAX_CHUNK_ITEMS || currentBytes + entryBytes > MAX_CHUNK_BYTES)
    ) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentBytes = 0;
    }
    currentChunk.push(entry);
    currentBytes += entryBytes;
  }
  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  let allOk = true;
  for (const chunk of chunks) {
    let uploaded = false;
    for (let attempt = 0; attempt < 2 && !uploaded; attempt++) {
      try {
        const res = await fetch(`/api/ocr/draft/images?_t=${Date.now()}`, {
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            ...NO_CACHE_HEADERS
          },
          body: JSON.stringify({ images: chunk })
        });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json && Array.isArray(json.uploadedIds)) {
            for (const id of json.uploadedIds) {
              serverKnownImageIds.add(String(id));
            }
          } else {
            for (const entry of chunk) {
              serverKnownImageIds.add(entry.pageId);
            }
          }
          uploaded = true;
        }
      } catch {
        // retry once after short pause
      }
      if (!uploaded && attempt === 0) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
    if (!uploaded) {
      allOk = false;
    }
  }
  return allOk;
};

export const pushOcrDraftToServer = async (
  pages: any[],
  activePageIndex: number,
  activeRecordIndex: number,
  savedAt: number,
  explicitlyCleared = false,
  approvedPageIds?: string[],
  options?: { forceReplace?: boolean }
): Promise<boolean> => {
  if (approvedPageIds && approvedPageIds.length > 0) {
    rememberApprovedPageIds(approvedPageIds);
  }
  const allApprovedIds = getKnownApprovedPageIds();
  const safePages = filterOutApprovedPages(Array.isArray(pages) ? pages : []);
  const hasApprovedDelta = Boolean(approvedPageIds && approvedPageIds.length > 0);
  const effectiveCleared = safePages.length === 0 ? (explicitlyCleared || hasApprovedDelta) : false;

  // Never let a passive empty device overwrite another device's saved draft
  if (safePages.length === 0 && !effectiveCleared) {
    return false;
  }

  cachePageImagesLocally(safePages);
  // Mark local OCR draft as having unpushed changes until server explicitly confirms write
  setPendingLocalOcrPush(true);

  // Step 1: Upload any new page images in safe <=3MB chunks FIRST so POST /api/ocr/draft is always lightweight (<1MB)
  if (safePages.length > 0) {
    const newImageItems: Array<{ pageId: string; dataUrl: string }> = [];
    for (const pg of safePages) {
      const pid = String(pg?.pageId || '').trim();
      const rawUrl = typeof pg?.previewUrl === 'string' ? pg.previewUrl : '';
      if (pid && rawUrl.startsWith('data:') && !serverKnownImageIds.has(pid)) {
        newImageItems.push({ pageId: pid, dataUrl: rawUrl });
      }
    }
    if (newImageItems.length > 0) {
      await uploadOcrPageImagesBatch(newImageItems, false);
    }
  }

  // Step 2: Build ultra-lightweight metadata+records JSON (all server-known images replaced with KEEP_SERVER_IMAGE_TOKEN)
  const buildLightweightPages = () =>
    safePages.map((pg: any) => {
      if (!pg || typeof pg !== 'object') return pg;
      const pid = String(pg.pageId || '').trim();
      const rawUrl = typeof pg.previewUrl === 'string' ? pg.previewUrl : '';
      if (pid && (serverKnownImageIds.has(pid) || rawUrl.startsWith('/api/ocr/draft/image/'))) {
        return { ...pg, previewUrl: KEEP_SERVER_IMAGE_TOKEN };
      }
      return pg;
    });

  const sendPayload = async (pagesToSend: any[]) => {
    return fetch(`/api/ocr/draft?_t=${Date.now()}`, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...NO_CACHE_HEADERS
      },
      body: JSON.stringify({
        pages: pagesToSend,
        activePageIndex,
        activeRecordIndex,
        savedAt,
        explicitlyCleared: effectiveCleared,
        approvedPageIds: allApprovedIds,
        forceReplace: Boolean(options?.forceReplace),
        clientId: SYNC_CLIENT_ID
      })
    });
  };

  try {
    let res = await sendPayload(buildLightweightPages());
    if (res.ok) {
      let result = await res.json().catch(() => null);
      // If an explicit clear/approval was ignored by server due to client clock skew, retry immediately with forceReplace
      if (result?.staleIgnored && (effectiveCleared || hasApprovedDelta) && !options?.forceReplace) {
        const forceRes = await fetch(`/api/ocr/draft?_t=${Date.now()}`, {
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            ...NO_CACHE_HEADERS
          },
          body: JSON.stringify({
            pages: buildLightweightPages(),
            activePageIndex,
            activeRecordIndex,
            savedAt: Math.max(savedAt, Number(result.savedAt || 0) + 1, Date.now()),
            explicitlyCleared: effectiveCleared,
            approvedPageIds: allApprovedIds,
            forceReplace: true,
            clientId: SYNC_CLIENT_ID
          })
        });
        if (forceRes.ok) {
          res = forceRes;
          result = await forceRes.json().catch(() => result);
        }
      }
      if (result && typeof result.savedAt === 'number' && result.savedAt > lastConfirmedServerSavedAt) {
        lastConfirmedServerSavedAt = result.savedAt;
      }
      if (result && typeof result.draftHash === 'string' && result.draftHash) {
        lastConfirmedServerDraftHash = result.draftHash;
      }
      if (result && Array.isArray(result.approvedPageIds)) {
        rememberApprovedPageIds(result.approvedPageIds);
      }
      if (result && Array.isArray(result.storedImageIds)) {
        serverKnownImageIds.clear();
        for (const id of result.storedImageIds) {
          serverKnownImageIds.add(String(id));
        }
      }
      // If server restarted and was missing disk/RAM images for specific pageIds, upload only those missing images via chunked endpoint!
      if (result && Array.isArray(result.missingImageIds) && result.missingImageIds.length > 0) {
        const missingSet = new Set<string>(result.missingImageIds.map((x: any) => String(x)));
        const missingItems: Array<{ pageId: string; dataUrl: string }> = [];
        for (const pg of safePages) {
          const pid = String(pg?.pageId || '').trim();
          if (!pid || !missingSet.has(pid)) continue;
          const candidateUrl =
            (typeof pg.previewUrl === 'string' && pg.previewUrl.startsWith('data:') ? pg.previewUrl : '') ||
            localImageCache.get(pid) ||
            '';
          if (candidateUrl.startsWith('data:')) {
            missingItems.push({ pageId: pid, dataUrl: candidateUrl });
          }
        }
        if (missingItems.length > 0) {
          await uploadOcrPageImagesBatch(missingItems, true);
          const retryMeta = await sendPayload(buildLightweightPages());
          if (retryMeta.ok) {
            const retryJson = await retryMeta.json().catch(() => null);
            if (retryJson && typeof retryJson.savedAt === 'number' && retryJson.savedAt > lastConfirmedServerSavedAt) {
              lastConfirmedServerSavedAt = retryJson.savedAt;
            }
            if (retryJson && typeof retryJson.draftHash === 'string' && retryJson.draftHash) {
              lastConfirmedServerDraftHash = retryJson.draftHash;
            }
            if (retryJson && Array.isArray(retryJson.storedImageIds)) {
              serverKnownImageIds.clear();
              for (const id of retryJson.storedImageIds) {
                serverKnownImageIds.add(String(id));
              }
            }
          }
        }
      }

      // Server confirmed receipt — clear pending local push flag!
      setPendingLocalOcrPush(false);
      return true;
    }

    // Fallback: if payload was still somehow too large, force-upload all remaining images via chunks and retry lightweight POST
    if (res.status === 413 && safePages.length > 0) {
      const remainingItems = safePages
        .map((pg) => ({
          pageId: String(pg?.pageId || '').trim(),
          dataUrl: typeof pg?.previewUrl === 'string' ? pg.previewUrl : (localImageCache.get(String(pg?.pageId || '').trim()) || '')
        }))
        .filter((x) => x.pageId && x.dataUrl.startsWith('data:'));

      if (remainingItems.length > 0) {
        await uploadOcrPageImagesBatch(remainingItems, true);
      }
      const retryRes = await sendPayload(buildLightweightPages());
      if (retryRes.ok) {
        const retryJson = await retryRes.json().catch(() => null);
        if (retryJson && typeof retryJson.savedAt === 'number' && retryJson.savedAt > lastConfirmedServerSavedAt) {
          lastConfirmedServerSavedAt = retryJson.savedAt;
        }
        if (retryJson && typeof retryJson.draftHash === 'string' && retryJson.draftHash) {
          lastConfirmedServerDraftHash = retryJson.draftHash;
        }
        if (retryJson && Array.isArray(retryJson.storedImageIds)) {
          serverKnownImageIds.clear();
          for (const id of retryJson.storedImageIds) {
            serverKnownImageIds.add(String(id));
          }
        }
        setPendingLocalOcrPush(false);
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
};

export const subscribeToOcrDraftUpdates = (onRemoteUpdate: (meta: OcrDraftMeta) => void): (() => void) => {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let closed = false;
  let es: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closed) return;
    try {
      es = new EventSource(`/api/ocr/draft/stream?_t=${Date.now()}`);
      es.addEventListener('draft-update', (event: MessageEvent) => {
        if (closed) return;
        try {
          const meta: OcrDraftMeta = JSON.parse(event.data);
          if (Array.isArray(meta.approvedPageIds) && meta.approvedPageIds.length > 0) {
            rememberApprovedPageIds(meta.approvedPageIds);
          }
          if (meta.clientId && meta.clientId === SYNC_CLIENT_ID) {
            return; // Ignore our own broadcast echo
          }
          onRemoteUpdate(meta);
        } catch {
          // Ignore malformed SSE frame
        }
      });
      es.onerror = () => {
        if (es) {
          es.close();
          es = null;
        }
        if (!closed && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 2500);
        }
      };
    } catch {
      // Fallback polling will still sync seamlessly
    }
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (es) {
      es.close();
      es = null;
    }
  };
};

export const syncAndResolveOcrDraft = async (): Promise<PersistedOcrDraftPayload | null> => {
  // Load local first so localImageCache & knownApprovedPageIds are warm before requesting delta from server!
  const localDraft = await loadOcrDraftLocal();
  const serverDraft = await loadOcrDraftFromServer();

  // Merge approvedPageIds across both local & server so neither side can ever resurrect an approved page
  if (localDraft?.approvedPageIds?.length) rememberApprovedPageIds(localDraft.approvedPageIds);
  if (serverDraft?.approvedPageIds?.length) rememberApprovedPageIds(serverDraft.approvedPageIds);

  // Auto-prune any already-done pages (approved or already saved in Scholar Register DB) from BOTH local & server drafts
  const rawLocalPages = Array.isArray(localDraft?.pages) ? localDraft.pages : [];
  const rawServerPages = Array.isArray(serverDraft?.pages) ? serverDraft.pages : [];

  const [prunedLocal, prunedServer] = await Promise.all([
    pruneAlreadyDoneOcrPages(rawLocalPages),
    pruneAlreadyDoneOcrPages(rawServerPages)
  ]);

  const localPages = prunedLocal.remainingPages;
  const serverPages = prunedServer.remainingPages;
  const localHadDonePruned = prunedLocal.clearedPageIds.length > 0 || localPages.length !== rawLocalPages.length;
  const serverHadDonePruned = prunedServer.clearedPageIds.length > 0 || serverPages.length !== rawServerPages.length;
  const mergedApprovedIds = getKnownApprovedPageIds();

  const localTs = Number(localDraft?.savedAt || 0);
  const serverTs = Number(serverDraft?.savedAt || 0);
  const localHasPages = localPages.length > 0;
  const serverHasPages = serverPages.length > 0;
  const localWasCleared = (Boolean(localDraft?.explicitlyCleared) || localHadDonePruned) && !localHasPages;
  const serverWasCleared = (Boolean(serverDraft?.explicitlyCleared) || serverHadDonePruned) && !serverHasPages;
  const pendingPushTs = getPendingLocalOcrPushTimestamp();
  const localHasUnpushedChanges = pendingPushTs > 0;

  // STALE PENDING-PUSH AUTO-ADOPTION GUARD:
  // If this device had an old failed push flag from earlier, but the server already has a NEWER draft
  // from another device/browser (serverTs > pendingPushTs and serverTs > localTs), automatically discard
  // the stale pending flag and adopt the authoritative server draft!
  const serverIsNewerThanPending =
    localHasUnpushedChanges &&
    Boolean(serverDraft) &&
    serverTs > 0 &&
    serverTs > pendingPushTs &&
    serverTs > localTs;

  if (serverIsNewerThanPending || (!localHasPages && localHadDonePruned)) {
    setPendingLocalOcrPush(false);
  }

  // AUTHORITATIVE SERVER PRECEDENCE (Zero Stale Cache / Zero Clock-Skew Override):
  // If THIS device has NO newer unpushed local scan/edit/clear, the SERVER state ALWAYS wins unconditionally!
  if (!localHasUnpushedChanges || serverIsNewerThanPending || (!localHasPages && localHadDonePruned)) {
    if (serverHasPages && serverDraft) {
      const resolvedTs = serverHadDonePruned ? Math.max(serverTs + 1, Date.now()) : (serverTs || Date.now());
      const safePIdx = Math.min(Math.max(0, serverDraft.activePageIndex || 0), serverPages.length - 1);
      const resolvedDraft: PersistedOcrDraftPayload = {
        pages: serverPages,
        activePageIndex: safePIdx,
        activeRecordIndex: serverDraft.activeRecordIndex || 0,
        savedAt: resolvedTs,
        explicitlyCleared: false,
        approvedPageIds: mergedApprovedIds,
        draftHash: serverHadDonePruned ? undefined : serverDraft.draftHash
      };
      await saveOcrDraftLocal(
        resolvedDraft.pages,
        resolvedDraft.activePageIndex,
        resolvedDraft.activeRecordIndex,
        resolvedTs,
        false,
        mergedApprovedIds,
        resolvedDraft.draftHash
      );
      if (serverHadDonePruned) {
        await pushOcrDraftToServer(
          resolvedDraft.pages,
          resolvedDraft.activePageIndex,
          resolvedDraft.activeRecordIndex,
          resolvedTs,
          false,
          mergedApprovedIds,
          { forceReplace: true }
        );
      }
      return resolvedDraft;
    }

    if (serverWasCleared) {
      const clearTs = Math.max(serverTs, Date.now());
      if (localHasPages || !localDraft?.explicitlyCleared || localHadDonePruned) {
        await saveOcrDraftLocal([], 0, 0, clearTs, true, mergedApprovedIds, 'empty');
      }
      if (serverHadDonePruned) {
        await pushOcrDraftToServer([], 0, 0, clearTs, true, mergedApprovedIds, { forceReplace: true });
      }
      return null;
    }

    // Server returned nothing (e.g. fresh server instance) while this device has genuinely pending (unapproved & unsaved) local pages
    if (localHasPages && !serverDraft && localDraft) {
      const migratedTs = Math.max(localTs, Date.now());
      const safePIdx = Math.min(Math.max(0, localDraft.activePageIndex || 0), localPages.length - 1);
      const migratedDraft: PersistedOcrDraftPayload = {
        pages: localPages,
        activePageIndex: safePIdx,
        activeRecordIndex: localDraft.activeRecordIndex || 0,
        savedAt: migratedTs,
        explicitlyCleared: false,
        approvedPageIds: mergedApprovedIds
      };
      await saveOcrDraftLocal(migratedDraft.pages, migratedDraft.activePageIndex, migratedDraft.activeRecordIndex, migratedTs, false, mergedApprovedIds);
      await pushOcrDraftToServer(migratedDraft.pages, migratedDraft.activePageIndex, migratedDraft.activeRecordIndex, migratedTs, false, mergedApprovedIds);
      return migratedDraft;
    }

    if (localHadDonePruned) {
      const clearTs = Math.max(localTs, Date.now());
      await saveOcrDraftLocal([], 0, 0, clearTs, true, mergedApprovedIds, 'empty');
    }

    return null;
  }

  // Case A: This device explicitly has unpushed local changes (e.g., offline scan/edit/clear on laptop)
  if (localWasCleared) {
    const clearTs = Math.max(localTs, serverTs + 1, Date.now());
    await saveOcrDraftLocal([], 0, 0, clearTs, true, mergedApprovedIds, 'empty');
    await pushOcrDraftToServer([], 0, 0, clearTs, true, mergedApprovedIds, { forceReplace: true });
    return null;
  }

  if (localHasPages && localDraft) {
    const pushTs = Math.max(localTs, serverTs + 1, Date.now());
    const safePIdx = Math.min(Math.max(0, localDraft.activePageIndex || 0), localPages.length - 1);
    const localResolved: PersistedOcrDraftPayload = {
      pages: localPages,
      activePageIndex: safePIdx,
      activeRecordIndex: localDraft.activeRecordIndex || 0,
      savedAt: pushTs,
      explicitlyCleared: false,
      approvedPageIds: mergedApprovedIds
    };
    await saveOcrDraftLocal(localResolved.pages, localResolved.activePageIndex, localResolved.activeRecordIndex, pushTs, false, mergedApprovedIds);
    await pushOcrDraftToServer(localResolved.pages, localResolved.activePageIndex, localResolved.activeRecordIndex, pushTs, false, mergedApprovedIds, { forceReplace: true });
    return localResolved;
  }

  // Fallback: if server still had stale pages filtered out by approvedPageIds/DB check, push the clear
  if (serverDraft && rawServerPages.length > 0 && !serverHasPages) {
    const clearTs = Math.max(localTs, serverTs + 1, Date.now());
    await saveOcrDraftLocal([], 0, 0, clearTs, true, mergedApprovedIds, 'empty');
    await pushOcrDraftToServer([], 0, 0, clearTs, true, mergedApprovedIds, { forceReplace: true });
  }

  setPendingLocalOcrPush(false);
  return null;
};

let bootSyncRegistered = false;

export const syncOcrDraftOnAppBoot = (): void => {
  void syncAndResolveOcrDraft();
  if (!bootSyncRegistered && typeof window !== 'undefined') {
    bootSyncRegistered = true;
    const triggerSync = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      void syncAndResolveOcrDraft();
    };
    window.addEventListener('online', triggerSync);
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) triggerSync();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') triggerSync();
    });
  }
};
