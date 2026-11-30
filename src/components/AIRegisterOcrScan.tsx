/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { 
  Scan, Upload, FileText, CheckCircle2, AlertTriangle, HelpCircle, 
  Trash2, Plus, Edit3, ArrowRight, RefreshCw, Eye, Sparkles, ShieldAlert,
  UserCheck, Check, X, ChevronRight, ChevronLeft, Image as ImageIcon, Camera,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import * as pdfjsLib from 'pdfjs-dist';
import { Student } from '../types';
import { 
  db, getStudentUniqueKey, mergeStudentRecords, normalizeHindiText, 
  normalizeClassName, incrementChangeCounter, getChangeCounter, pushDatabaseToServer, addAuditLog,
  extractNumericScholarNo, isGhostOrDummyStudentRecord, removePendingDeletedKeysForScholar
} from '../db';
import { formatSamagraId, formatApaarId, formatPenNumber, cleanIdValue, canonicalizeGender } from '../lib/idFormatters';
import HindiTranslitInput from './HindiTranslitInput';
import OcrScanImageViewer from './OcrScanImageViewer';
import InlineOcrImageViewer from './InlineOcrImageViewer';
import { ModelSelector, FALLBACK_OPERATIONAL_MODELS } from './ModelSelector';
import { AIRegisterOcrVector } from './EducationalVectors';
import { FlightProgressBar } from './FlightProgressBar';
import { AppConfirmModal } from './AppModal';
import {
  saveOcrDraftLocal,
  pushOcrDraftToServer,
  uploadOcrPageImagesBatch,
  syncAndResolveOcrDraft,
  loadOcrDraftFromServer,
  loadOcrDraftMetaFromServer,
  subscribeToOcrDraftUpdates,
  filterOutApprovedPages,
  pruneAlreadyDoneOcrPages,
  analyzeOcrPagesAgainstStudents,
  OcrPageDbAuditResult,
  rememberApprovedPageIds,
  getKnownApprovedPageIds,
  getLastServerDraftSavedAt,
  getLastServerDraftHash,
  hasPendingLocalOcrPush,
  setPendingLocalOcrPush
} from '../lib/ocrDraftSync';

// Configure pdf.js worker
if (typeof window !== 'undefined' && pdfjsLib) {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version || '4.10.38'}/pdf.worker.min.mjs`;
  } catch (e) {
    console.warn('pdfjs worker configuration warning:', e);
  }
}

export interface ExtractedField {
  value: string;
  confidence: 'High' | 'Medium' | 'Low' | 'Derived';
  notes?: string;
  box_2d?: [number, number, number, number] | null;
}

// Micro-particles Physics Confetti Blast for Page Approval Status Indicator
interface ConfettiParticle {
  id: number;
  originX: string;
  originY: string;
  scatterX: number;
  scatterY: number;
  rotation: number;
  color: string;
  size: number;
  shape: 'circle' | 'diamond' | 'bar';
}

const CONFETTI_PARTICLES: ConfettiParticle[] = [
  // Top border particles (radiating outwards and floating upward)
  { id: 1, originX: '12%', originY: '0%', scatterX: -36, scatterY: -65, rotation: -160, color: '#10b981', size: 5, shape: 'circle' },
  { id: 2, originX: '28%', originY: '0%', scatterX: -18, scatterY: -85, rotation: 180, color: '#f59e0b', size: 6, shape: 'diamond' },
  { id: 3, originX: '48%', originY: '0%', scatterX: -6, scatterY: -95, rotation: -90, color: '#059669', size: 5, shape: 'circle' },
  { id: 4, originX: '68%', originY: '0%', scatterX: 20, scatterY: -88, rotation: 220, color: '#fbbf24', size: 6, shape: 'diamond' },
  { id: 5, originX: '88%', originY: '0%', scatterX: 38, scatterY: -70, rotation: -130, color: '#34d399', size: 5, shape: 'bar' },
  
  // Left border particles (radiating left and floating upward)
  { id: 6, originX: '0%', originY: '25%', scatterX: -60, scatterY: -50, rotation: -240, color: '#f59e0b', size: 6, shape: 'circle' },
  { id: 7, originX: '0%', originY: '75%', scatterX: -48, scatterY: -35, rotation: 120, color: '#10b981', size: 5, shape: 'diamond' },
  
  // Right border particles (radiating right and floating upward)
  { id: 8, originX: '100%', originY: '25%', scatterX: 58, scatterY: -52, rotation: 240, color: '#eab308', size: 6, shape: 'diamond' },
  { id: 9, originX: '100%', originY: '75%', scatterX: 46, scatterY: -38, rotation: -150, color: '#047857', size: 5, shape: 'circle' },
  
  // Bottom border particles (radiating outward and floating upward)
  { id: 10, originX: '20%', originY: '100%', scatterX: -32, scatterY: -45, rotation: -200, color: '#fbbf24', size: 5, shape: 'bar' },
  { id: 11, originX: '42%', originY: '100%', scatterX: -12, scatterY: -68, rotation: 140, color: '#10b981', size: 6, shape: 'circle' },
  { id: 12, originX: '62%', originY: '100%', scatterX: 14, scatterY: -72, rotation: -110, color: '#d97706', size: 5, shape: 'diamond' },
  { id: 13, originX: '82%', originY: '100%', scatterX: 34, scatterY: -48, rotation: 190, color: '#34d399', size: 6, shape: 'circle' },
  
  // Center-burst sparkle
  { id: 14, originX: '50%', originY: '0%', scatterX: 2, scatterY: -105, rotation: 270, color: '#f59e0b', size: 6, shape: 'bar' }
];

export const PhysicsConfettiBlast: React.FC = () => {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-visible z-30" aria-hidden="true">
      {CONFETTI_PARTICLES.map((p) => (
        <motion.span
          key={p.id}
          className="absolute block pointer-events-none"
          style={{
            left: p.originX,
            top: p.originY,
            width: p.shape === 'bar' ? `${p.size * 0.75}px` : `${p.size}px`,
            height: p.shape === 'bar' ? `${p.size * 1.5}px` : `${p.size}px`,
            backgroundColor: p.color,
            borderRadius: p.shape === 'circle' ? '9999px' : p.shape === 'bar' ? '2px' : '1px',
            transformOrigin: 'center center',
            boxShadow: `0 0 6px ${p.color}88`
          }}
          initial={{
            x: 0,
            y: 0,
            scale: 0,
            opacity: 0,
            rotate: 0
          }}
          animate={{
            x: [0, p.scatterX * 0.35, p.scatterX * 0.8, p.scatterX],
            y: [0, p.scatterY * 0.45, p.scatterY * 0.85, p.scatterY],
            scale: [0, 1.35, 0.85, 0],
            opacity: [0, 1, 0.85, 0],
            rotate: [0, p.rotation * 0.5, p.rotation]
          }}
          transition={{
            duration: 1.5,
            times: [0, 0.18, 0.65, 1],
            ease: [0.34, 1.56, 0.64, 1]
          }}
        />
      ))}
    </div>
  );
};

export interface OCRPageItem {
  id: string;
  fileName: string;
  pageNum: number;
  totalPages: number;
  previewUrl: string;
  base64: string;
  mimeType: string;
  selected: boolean;
}

import { normalizeCategoryToHindi, formatCategoryHindi, CASTE_CATEGORY_OPTIONS as STANDARDIZED_CASTE_OPTIONS, HINDI_CATEGORIES } from '../lib/categoryStandardizer';

export const PORTAL_CASTE_CATEGORIES = {
  ST: 'अनुसूचित जनजाति',
  SC: 'अनुसूचित जाति',
  OBC: 'अन्य पिछड़ा वर्ग',
  GENERAL: 'सामान्य'
} as const;

export function normalizeCategoryValue(val: string): string {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';

  const clean = str.replace(/[\s\.\u200B-\u200D\uFEFF\u00A0]/g, '').toLowerCase();

  // 1. Scheduled Tribe (ST)
  if (
    clean === 'अनुसूचितजनजाति(st)' ||
    clean === 'अनुसूचितजनजाति' ||
    clean === 'अजजा' ||
    clean === 'अज' ||
    clean === 'अ.ज.जा.' ||
    clean === 'अ.ज.' ||
    clean === 'st' ||
    clean === 'एसटी' ||
    clean === 'एस.टी.' ||
    clean.includes('जनजाति') ||
    /\bst\b/i.test(str)
  ) {
    return 'अनुसूचित जनजाति';
  }

  // 2. Scheduled Caste (SC)
  if (
    clean === 'अनुसूचितजाति(sc)' ||
    clean === 'अनुसूचितजाति' ||
    clean === 'अजा' ||
    clean === 'अ.जा.' ||
    clean === 'sc' ||
    clean === 'एससी' ||
    clean === 'एस.सी.' ||
    clean.includes('अनुसूचितजाति') ||
    /\bsc\b/i.test(str)
  ) {
    return 'अनुसूचित जाति';
  }

  // 3. Other Backward Class (OBC)
  if (
    clean === 'अन्यपिछड़ावर्ग(obc)' ||
    clean === 'अन्यपिछड़ावर्ग(obc)' ||
    clean === 'अन्यपिछड़ावर्ग' ||
    clean === 'अन्यपिछड़ावर्ग' ||
    clean === 'पिछड़ावर्ग' ||
    clean === 'पिछड़ावर्ग' ||
    clean === 'पिछड़ा' ||
    clean === 'पिछड़ा' ||
    clean === 'पि.वर्ग' ||
    clean === 'पिवर्ग' ||
    clean === 'पि.व.' ||
    clean === 'पिव' ||
    clean === 'अपिव' ||
    clean === 'obc' ||
    clean === 'ओबीसी' ||
    clean === 'ओ.बी.सी.' ||
    /\bobc\b/i.test(str)
  ) {
    return 'अन्य पिछड़ा वर्ग';
  }

  // 4. General
  if (
    clean === 'सामान्य(general)' ||
    clean === 'सामान्य' ||
    clean === 'general' ||
    clean === 'gen' ||
    clean === 'अनारक्षित' ||
    clean === 'ur' ||
    /\b(gen|general|ur)\b/i.test(str)
  ) {
    return 'सामान्य';
  }

  return cleanBlankOrDummy(str);
}

// Helper to identify and strip blank/dummy placeholders (dashes, nil, null, etc.) so empty fields stay empty
export function cleanBlankOrDummy(val: any): string {
  if (val === null || val === undefined) return '';
  const str = String(val).trim();
  if (!str) return '';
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
    return '';
  }
  // Only punctuation / dashes / symbols
  if (/^[.\-_/\\,;:*~`'"\s]+$/.test(str)) {
    return '';
  }
  return str;
}

// Helper for 2-digit year normalization to 4-digit year
export function normalizeOcrDate(val: any): string {
  if (!val) return '';
  const trimmed = String(val).trim();
  if (!trimmed) return '';
  
  if (cleanBlankOrDummy(trimmed) === '') return '';

  // Support common register formats such as: 18-07-18, 18/07/18, 18.07.18
  const match = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (match) {
    const dayStr = match[1];
    const monthStr = match[2];
    const yearStr = match[3];
    
    const day = parseInt(dayStr, 10);
    const month = parseInt(monthStr, 10);
    if (!isNaN(day) && !isNaN(month) && day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      if (yearStr.length === 2) {
        const yearNum = parseInt(yearStr, 10);
        if (!isNaN(yearNum)) {
          let fullYear = '';
          if (yearNum >= 1 && yearNum <= 26) {
            fullYear = (2000 + yearNum).toString();
          } else if (yearNum >= 93 && yearNum <= 99) {
            fullYear = (1900 + yearNum).toString();
          } else {
            // 27 through 92 -> preserve with hyphen separator
            const paddedDay = dayStr.padStart(2, '0');
            const paddedMonth = monthStr.padStart(2, '0');
            return `${paddedDay}-${paddedMonth}-${yearStr}`;
          }
          
          const delimiter = '-';
          
          const paddedDay = dayStr.padStart(2, '0');
          const paddedMonth = monthStr.padStart(2, '0');
          return `${paddedDay}${delimiter}${paddedMonth}${delimiter}${fullYear}`;
        }
      } else if (yearStr.length === 4) {
        const delimiter = '-';
        const paddedDay = dayStr.padStart(2, '0');
        const paddedMonth = monthStr.padStart(2, '0');
        return `${paddedDay}${delimiter}${paddedMonth}${delimiter}${yearStr}`;
      }
    }
  }

  // Support ISO format: YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    if (y >= 1950 && y <= 2099 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${isoMatch[3].padStart(2, '0')}-${isoMatch[2].padStart(2, '0')}-${y}`;
    }
  }

  // Support dates with dots or slashes e.g. 15.08.2015 -> 15-08-2015
  if (/^\d{1,2}[./]\d{1,2}[./]\d{2,4}$/.test(trimmed)) {
    return trimmed.replace(/[./]/g, '-');
  }

  // If not a recognized date pattern, return empty so non-date text does not populate date fields
  return '';
}

const HINDI_DIGITS_MAP: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

export function toAsciiDigits(val: string): string {
  return val.replace(/[०-९]/g, d => HINDI_DIGITS_MAP[d] || d);
}

// Helper for Last Class Year Normalization (Extracts session or derives YYYY-YYYY from date dd-mm-yyxx, standalone year, or short session)
export function normalizeLastClassYear(val: any): string {
  if (!val) return '';
  const trimmed = toAsciiDigits(String(val).trim());
  if (!trimmed) return '';
  if (cleanBlankOrDummy(trimmed) === '') return '';

  // 1. Full session: e.g. "2021-2022", "2025-2026", "2021/2022", "2021 - 2022", "2021–2022"
  const fullSessionMatch = trimmed.match(/\b(19\d{2}|20\d{2})\s*[-/–—]\s*(19\d{2}|20\d{2})\b/);
  if (fullSessionMatch) {
    const y1 = parseInt(fullSessionMatch[1], 10);
    const y2 = parseInt(fullSessionMatch[2], 10);
    if (y1 >= 1950 && y1 <= 2099 && y2 >= 1950 && y2 <= 2099) {
      return `${y1}-${y2}`;
    }
  }

  // 2. Short session with 4-digit start: e.g. "2022-23", "2021-22", "2024-25"
  const shortSessionMatch = trimmed.match(/\b(19\d{2}|20\d{2})\s*[-/–—]\s*(\d{2})\b/);
  if (shortSessionMatch) {
    const y1 = parseInt(shortSessionMatch[1], 10);
    const y2Suffix = parseInt(shortSessionMatch[2], 10);
    if (y1 >= 1950 && y1 <= 2099) {
      const century = Math.floor(y1 / 100) * 100;
      let y2 = century + y2Suffix;
      if (y2 < y1) y2 += 100;
      return `${y1}-${y2}`;
    }
  }

  // 3. Date format: e.g. "15-04-2025", "31/03/2025", "15.04.2025", "15-04-25", "20/03/24"
  const dateMatch = trimmed.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (dateMatch) {
    const day = parseInt(dateMatch[1], 10);
    const month = parseInt(dateMatch[2], 10);
    const yearStr = dateMatch[3];

    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      let y: number | null = null;
      if (yearStr.length === 4) {
        y = parseInt(yearStr, 10);
      } else if (yearStr.length === 2) {
        const yNum = parseInt(yearStr, 10);
        if (yNum >= 0 && yNum <= 40) {
          y = 2000 + yNum;
        } else if (yNum >= 50 && yNum <= 99) {
          y = 1900 + yNum;
        }
      }

      if (y && y >= 1950 && y <= 2099) {
        return month <= 7 ? `${y - 1}-${y}` : `${y}-${y + 1}`;
      }
    }
  }

  // 4. Reverse date format: YYYY-MM-DD or YYYY/MM/DD
  const reverseDateMatch = trimmed.match(/\b(19\d{2}|20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (reverseDateMatch) {
    const y = parseInt(reverseDateMatch[1], 10);
    const month = parseInt(reverseDateMatch[2], 10);
    const day = parseInt(reverseDateMatch[3], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && y >= 1950 && y <= 2099) {
      return month <= 7 ? `${y - 1}-${y}` : `${y}-${y + 1}`;
    }
  }

  // 5. Compact 2-digit short session: e.g. "23-24", "24-25", "22/23"
  const twoDigitSessionMatch = trimmed.match(/\b(\d{2})\s*[-/–—]\s*(\d{2})\b/);
  if (twoDigitSessionMatch) {
    const y1Short = parseInt(twoDigitSessionMatch[1], 10);
    const y2Short = parseInt(twoDigitSessionMatch[2], 10);
    if ((y1Short + 1) % 100 === y2Short) {
      const y1 = y1Short >= 50 ? 1900 + y1Short : 2000 + y1Short;
      return `${y1}-${y1 + 1}`;
    }
  }

  // 6. Standalone lone 4-digit year or embedded 4-digit token: e.g. "2022", "2020", "2025"
  const singleYearMatch = trimmed.match(/^\b(19\d{2}|20\d{2})\b$/) || trimmed.match(/\b(19\d{2}|20\d{2})\b/);
  if (singleYearMatch) {
    const y = parseInt(singleYearMatch[1], 10);
    if (y >= 1950 && y <= 2099) {
      return `${y}-${y + 1}`;
    }
  }

  return '';
}

// Helper for Last Class Year Derivation
export function deriveLastClassYear(tcDate: string): string {
  if (!tcDate) return '';
  const normalized = normalizeOcrDate(tcDate);
  const match = normalized.match(/(\d{4})$/); // matches 4 digit year at end
  if (match) {
    const y = parseInt(match[1], 10);
    if (y > 1900 && y < 2100) {
      const mMatch = normalized.match(/[-/.](\d{1,2})[-/.]/);
      const m = mMatch ? parseInt(mMatch[1], 10) : 6;
      if (m <= 7) {
        return `${y - 1}-${y}`;
      } else {
        return `${y}-${y + 1}`;
      }
    }
  }
  return '';
}

export function normalizeCasteValue(val: string): string {
  return normalizeCategoryValue(val);
}

export function normalizeSubCasteValue(caste: string, subCaste: string): string {
  const normalizedCaste = normalizeCategoryValue(caste) || caste.trim();
  const trimmedSub = subCaste.trim();
  if (!trimmedSub) return '';

  if (normalizedCaste.includes('ST') || normalizedCaste.includes('जनजाति') || normalizedCaste === 'अ.ज.जा.') {
    if (/भिलाला|भिलाल|भीलाला/i.test(trimmedSub)) {
      return 'भिलाला';
    }
    if (/भील|भिल/i.test(trimmedSub)) {
      return 'भील';
    }
    if (/पटेलिया|पटेलीया|पटेल्या/i.test(trimmedSub)) {
      return 'पटेलिया';
    }
  } else if (normalizedCaste.includes('SC') || normalizedCaste.includes('जाति') || normalizedCaste === 'अ.जा.' || normalizedCaste === 'अ.ज.') {
    if (/बलाई|बलई|बलायी/i.test(trimmedSub)) {
      return 'बलाई';
    }
  }
  return trimmedSub;
}

const VALID_CASTE_CATEGORIES = [
  'अनुसूचित जनजाति (ST)',
  'अनुसूचित जाति (SC)',
  'अन्य पिछड़ा वर्ग (OBC)',
  'सामान्य (GENERAL)',
  'अन्य पिछड़ा वर्ग',
  'अनुसूचित जाति',
  'अनुसूचित जनजाति',
  'सामान्य',
  'पिछड़ा वर्ग',
  'पिछड़ा वर्ग',
  'पि.वर्ग',
  'पि वर्ग',
  'OBC',
  'SC',
  'ST',
  'GENERAL',
  'अ.ज.जा.',
  'अ.ज.',
  'अजजा',
  'अज',
  'अ.जा.',
  'अजा'
];

// Helper to validate and clean Caste / Subcaste fields under strict column mapping
export function validateAndCleanCasteFields(casteVal: string, subCasteVal: string): { caste: string, subCaste: string, casteConf?: 'High'|'Medium'|'Low', subCasteConf?: 'High'|'Medium'|'Low' } {
  let finalCaste = casteVal.trim();
  let finalSubCaste = subCasteVal.trim();
  let casteConf: 'High'|'Medium'|'Low' | undefined;
  let subCasteConf: 'High'|'Medium'|'Low' | undefined;

  const normalizedCasteCategory = normalizeCategoryValue(finalCaste);

  const isCasteValidCategory = VALID_CASTE_CATEGORIES.some(cat => 
    finalCaste.includes(cat) || cat.includes(finalCaste)
  ) && finalCaste.length > 1;

  const isSubCasteACategory = VALID_CASTE_CATEGORIES.some(cat => 
    finalSubCaste.includes(cat) || cat.includes(finalSubCaste)
  ) && finalSubCaste.length > 1;

  // Strict rule: Do NOT automatically swap caste and subCaste.
  // If caste has a subcaste-like value, or subcaste has a category, we clear and mark for manual review.
  if (finalCaste && (!isCasteValidCategory || !normalizedCasteCategory)) {
    finalCaste = '';
    casteConf = 'Low';
  } else if (normalizedCasteCategory) {
    finalCaste = normalizedCasteCategory;
  }

  const isSubCasteReligionOrDigits =
    /^(?:हिन्दू|हिंदू|हिन्दु|हिंदु|मुस्लिम|इस्लाम|जैन|सिख|ईसाई|बौद्ध|hindu|muslim|islam|jain|sikh|christian|buddhist)$/i.test(finalSubCaste) ||
    /\d/.test(finalSubCaste);

  if (finalSubCaste && (isSubCasteACategory || isSubCasteReligionOrDigits || finalSubCaste.length < 2)) {
    finalSubCaste = '';
    subCasteConf = 'Low';
  }

  if (finalCaste && finalSubCaste) {
    finalSubCaste = normalizeSubCasteValue(finalCaste, finalSubCaste);
  }

  return {
    caste: finalCaste,
    subCaste: finalSubCaste,
    casteConf,
    subCasteConf
  };
}

// Helper to enforce Ink Strike-Through Overwrite Hierarchy for Vintage Registers:
// Drops dominant pre-printed template Roman numerals ("IX", "X", "XI", "XII") if defaced/struck-through,
// shifting 100% priority to adjacent handwritten Arabic/vernacular classes (e.g., "6th", "6 वीं", "7 वीं", "6", "7").
export function resolveHandwrittenClassOverwrite(rawClass: any): string {
  if (!rawClass) return '';
  let str = toAsciiDigits(String(rawClass).trim());
  if (!str) return '';

  // Remove full dates (e.g. 15-07-2023, 6/7/23) before matching class digits
  str = str.replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g, ' ');
  // Remove 4-digit years and session ranges (e.g. 2016, 2023-24) so digits inside years never match class numbers
  str = str.replace(/\b(?:19|20)\d{2}\s*[-/–—]\s*(?:\d{2}|\d{4})\b/g, ' ');
  str = str.replace(/\b(?:19|20)\d{2}\b/g, ' ');

  // Strip school names, institution keywords, and "कक्षा" / "class" prefixes
  str = str.replace(/(?:govt\.?|government|model|school|विद्यालय|संस्था|शा\.?मा\.?वि\.?|शा\.?उ\.?मा\.?वि\.?|शा\.?प्रा\.?वि\.?|शासकीय|माध्यमिक|प्राथमिक|उच्चतर)/gi, ' ');
  str = str.replace(/(?:कक्षा|class|cls\.?|std\.?)/gi, ' ').trim();
  if (!str) return '';

  const lower = str.toLowerCase();

  // Check Hindi / English ordinal words
  if (/बारहवीं|बारहवी|बारह|द्वादश|\btwelfth\b/i.test(str)) return '12 वी';
  if (/ग्यारहवीं|ग्यारहवी|ग्यारह|एकादश|\beleventh\b/i.test(str)) return '11 वी';
  if (/दसवीं|दसवी|दशम|\btenth\b/i.test(str)) return '10 वी';
  if (/नौवीं|नौवी|नवीं|नवी|नवमी|नवम|\bninth\b/i.test(str)) return '9 वी';
  if (/आठवीं|आठवी|अष्टम|\beighth\b/i.test(str)) return '8 वी';
  if (/सातवीं|सातवी|सप्तम|\bseventh\b/i.test(str)) return '7 वी';
  if (/छठी|छठवीं|छठवी|छटी|षष्ठम|\bsixth\b/i.test(str)) {
    if (/छटी|टी|\bt\b/i.test(str)) return '6 टी';
    return '6 वी';
  }
  if (/पांचवीं|पाँचवीं|पांचवी|पाँचवी|पंचम|\bfifth\b/i.test(str)) return '5 वी';
  if (/चौथी|चतुर्थ|\bfourth\b/i.test(str)) return '4 वी';
  if (/तीसरी|तृतीय|\bthird\b/i.test(str)) return '3 वी';
  if (/दूसरी|द्वितीय|\bsecond\b/i.test(str)) return '2 वी';
  if (/पहली|प्रथम|\bfirst\b/i.test(str)) return '1 वी';

  // INK STRIKE-THROUGH OVERWRITE HIERARCHY with strict non-digit boundaries:
  // Arabic digit handwritten numbers (1-12) have 100% priority over printed Roman numerals.
  if (/(?<!\d)12(?:\s*(?:वीं|वी|th|v))?(?!\d)/i.test(str)) return '12 वी';
  if (/(?<!\d)11(?:\s*(?:वीं|वी|th|v))?(?!\d)/i.test(str)) return '11 वी';
  if (/(?<!\d)10(?:\s*(?:वीं|वी|th|v))?(?!\d)/i.test(str)) return '10 वी';

  // Prioritize handwritten 5, 6, 7, 8 to prevent cancelled pre-printed 'IX' dominance
  if (/(?<!\d)6(?:\s*(?:वीं|वी|टी|th|t|v))?(?!\d)/i.test(str)) {
    if (/टी|\bt\b/i.test(str)) return '6 टी';
    return '6 वी';
  }
  if (/(?<!\d)7(?:\s*(?:वीं|वी|th|v))?(?!\d)/i.test(str)) return '7 वी';
  if (/(?<!\d)8(?:\s*(?:वीं|वी|th|v))?(?!\d)/i.test(str)) return '8 वी';
  if (/(?<!\d)5(?:\s*(?:वीं|वी|th|v))?(?!\d)/i.test(str)) return '5 वी';
  if (/(?<!\d)9(?:\s*(?:वीं|वी|th|v))?(?!\d)/i.test(str)) return '9 वी';
  if (/(?<!\d)4(?:\s*(?:वीं|वी|th|v))?(?!\d)/i.test(str)) return '4 वी';
  if (/(?<!\d)3(?:\s*(?:वीं|वी|rd|v))?(?!\d)/i.test(str)) return '3 वी';
  if (/(?<!\d)2(?:\s*(?:वीं|वी|nd|v))?(?!\d)/i.test(str)) return '2 वी';
  if (/(?<!\d)1(?:\s*(?:वीं|वी|st|v))?(?!\d)/i.test(str)) return '1 वी';

  // Check general numeric match like "6 वी", "7 वी"
  const generalMatch = str.match(/(?<!\d)(\d{1,2})\s*[-_]?\s*(वीं|वी|टी)/);
  if (generalMatch) {
    const suffix = generalMatch[2] === 'टी' ? 'टी' : 'वी';
    return `${generalMatch[1]} ${suffix}`;
  }

  // Only if NO Arabic digits are present, evaluate Roman Numerals (provided not struck out/defaced)
  const isCancelled = /(?:defaced|cancelled|cut|struck|strike|crossed|cancel|overwritten|line-through)/i.test(str) ||
    /[-~_—–]{2,}/.test(str);

  if (!isCancelled) {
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
    if (/\b(v)\b/i.test(lower)) return '5 वी';
    if (/\b(iv)\b/i.test(lower)) return '4 वी';
    if (/^iii$/i.test(lower.trim())) return '3 वी';
    if (/^ii$/i.test(lower.trim())) return '2 वी';
    if (/^i$/i.test(lower.trim())) return '1 वी';
  }

  return '';
}

// Helper for Last Class Studied: strips school names and extracts ONLY class indicator
export function cleanLastClassStudy(val: any): string {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';

  const norm = resolveHandwrittenClassOverwrite(str);
  const validClasses = ['1 वी', '2 वी', '3 वी', '4 वी', '5 वी', '6 टी', '6 वी', '7 वी', '8 वी', '9 वी', '10 वी', '11 वी', '12 वी'];
  if (validClasses.includes(norm)) {
    return norm;
  }
  if (/^\d+\s+(?:वी|टी)$/.test(norm)) {
    return norm;
  }
  return '';
}

export function isDittoMarker(val: any): boolean {
  if (!val) return false;
  const s = String(val).trim().toLowerCase();
  if (!s) return false;
  return /^["'“”„`,\.]+$/.test(s) || /^(?:do|ditto|same|यथोपरि|वही|उक्त|ऐज|as\s*above)$/i.test(s);
}

export function getLastEntrySession(students: Student[]): string {
  if (!Array.isArray(students) || students.length === 0) return '';
  const active = students.filter(s => s && !s.isDeleted && !isGhostOrDummyStudentRecord(s));
  if (active.length === 0) return '';

  const sorted = [...active].sort((a, b) => {
    const numA = extractNumericScholarNo(a.rollNumber || (a as any).scholarNo || a.generatedTcDetails?.scholarNo) ?? -1;
    const numB = extractNumericScholarNo(b.rollNumber || (b as any).scholarNo || b.generatedTcDetails?.scholarNo) ?? -1;
    if (numA !== numB) return numB - numA;
    return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
  });

  for (const s of sorted) {
    if (s.lastClassYear && String(s.lastClassYear).trim()) {
      const norm = normalizeLastClassYear(s.lastClassYear);
      if (norm) return norm;
    }
  }
  return '';
}

// Helper to clean Hindi person names (strips honorifics/prefixes/digits without altering genuine Hindi spelling)
export function cleanOcrPersonName(val: any): string {
  if (!val) return '';
  let s = String(val).replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/^(?:(?:कु\.?|कुमारी|सुश्री|श्री\.?|श्रीमती|श्रीमति|स्व\.?|स्वर्गीय|मास्टर|मा\.?|छात्र|छात्रा|नाम|विद्यार्थी|पिता(?:\s*का\s*नाम)?|माता(?:\s*का\s*नाम)?|पुत्र|पुत्री|आत्मज|आत्मजा|mr\.?|mrs\.?|ms\.?|miss|smt\.?|shri|km\.?|kumari|late|s\/o|d\/o|c\/o)[:\s\-.]*)+/i, '').trim();
  s = s.replace(/[0-9०-९]{2,}/g, ' ').replace(/[|@#$%^&*_=+<>{}[\]\\~`]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || s.length < 2 || /^[.\-–—/\s]+$/.test(s)) return '';
  return s;
}

// Helper to tightly isolate Scholar Number / Roll Number from Enrollment Numbers or Samagra IDs
export function isolateScholarAndEnrollment(
  rawScholar: any,
  rawSamagra: any
): { rollNumber: string; samagraId: string } {
  let scholarStr = toAsciiDigits(String(rawScholar || '').trim());
  let samagraStr = toAsciiDigits(String(rawSamagra || '').trim());

  // If scholar contains a 9-digit Samagra ID:
  const samagraMatch = scholarStr.match(/\b(\d{9})\b/);
  if (samagraMatch) {
    const extracted = samagraMatch[1];
    if (!samagraStr) {
      samagraStr = extracted;
    }
    scholarStr = scholarStr.replace(samagraMatch[0], '').replace(/[/,\-–—()]+/g, ' ').trim();
  }

  // Remove long external enrollment formats (7+ digits or enr/नामांकन tokens)
  const longEnrMatch = scholarStr.match(/\b(?:\d{7,}|enr[a-z0-9_-]+|नामांकन[a-z0-9_-]+)\b/i);
  if (longEnrMatch) {
    scholarStr = scholarStr.replace(longEnrMatch[0], '').replace(/[/,\-–—()]+/g, ' ').trim();
  }

  // Strip common scholar prefixes
  scholarStr = scholarStr.replace(/^(?:दा\.?\s*खा\.?\s*नं\.?|स्कॉलर\s*क्र(?:मांक|\.)?|स्कॉलर\s*नं\.?|roll\s*no\.?|sch(?:olar)?\s*no\.?|s\.?\s*no\.?|sr\.?\s*no\.?|#)[:\s-]*/i, '').trim();

  if (/^\d{7,}$/.test(scholarStr)) {
    if (!samagraStr && scholarStr.length === 9) {
      samagraStr = scholarStr;
    }
    scholarStr = '';
  }

  return {
    rollNumber: scholarStr,
    samagraId: samagraStr
  };
}

// Helper for Religion canonical normalization (rejects caste/category/digits)
export function normalizeReligion(val: any): string {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';
  const lower = str.toLowerCase();
  if (lower.includes('hindu') || str.includes('हिन्दू') || str.includes('हिंदू') || str.includes('हिन्दु') || str.includes('हिंदु')) return 'हिन्दू';
  if (lower.includes('muslim') || lower.includes('islam') || str.includes('मुस्लिम') || str.includes('इस्लाम') || str.includes('मुसलमान')) return 'मुस्लिम';
  if (lower.includes('sikh') || str.includes('सिख') || str.includes('सीख')) return 'सिख';
  if (lower.includes('christian') || str.includes('ईसाई') || str.includes('ईसायी') || str.includes('इसाई')) return 'ईसाई';
  if (lower.includes('jain') || str.includes('जैन')) return 'जैन';
  if (lower.includes('buddh') || str.includes('बौद्ध') || str.includes('बौध')) return 'बौद्ध';
  if (/\d|^(?:sc|st|obc|gen|general|ur)$/i.test(str) || /(?:जनजाति|पिछड़ा|पिछड़ा|सामान्य|अनुसूचित|भील|भिलाला|पाटीदार|ब्राह्मण|राजपूत|बलाई|माली)/i.test(str)) {
    return '';
  }
  return str;
}

// Helper for Last Class Result normalization: strictly "उत्तीर्ण (Passed)" or "अनुत्तीर्ण (Failed)" or "पूरक (Supplementary)"
export function normalizeLastClassResult(val: any): string {
  if (!val) return '';
  const str = String(val).trim().toLowerCase();
  if (str.includes('अनुत्तीर्ण') || str.includes('fail') || str.includes('फेल')) {
    return 'अनुत्तीर्ण (Failed)';
  }
  if (str.includes('उत्तीर्ण') || str.includes('pass') || str.includes('पास') || str.includes('प्रोन्नत')) {
    return 'उत्तीर्ण (Passed)';
  }
  if (str.includes('पूरक') || str.includes('supp')) {
    return 'पूरक (Supplementary)';
  }
  return '';
}

// Helper for Gender normalization: maps "छात्र", "Boy", "M" strictly to "Male" and "छात्रा", "Girl", "F" strictly to "Female"
export function normalizeGender(val: any): string {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';
  const lower = str.toLowerCase();
  // Check female first because "छात्रा" contains "छात्र"
  if (
    str.includes('छात्रा') ||
    lower.includes('girl') ||
    lower.includes('female') ||
    str.includes('बालिका') ||
    str.includes('कन्या') ||
    str.includes('स्त्री') ||
    str.includes('पुत्री') ||
    str.includes('आत्मजा') ||
    str.includes('कुमारी') ||
    lower === 'f' ||
    str === '2'
  ) {
    return 'Female';
  }
  if (
    str.includes('छात्र') ||
    lower.includes('boy') ||
    lower.includes('male') ||
    str.includes('बालक') ||
    str.includes('पुल्लिंग') ||
    str.includes('पुत्र') ||
    str.includes('आत्मज') ||
    lower === 'm' ||
    str === '1'
  ) {
    return 'Male';
  }
  return '';
}

export function normalizeAndValidateExtractedStudent(tempStudent: ExtractedStudent): void {
  // Clean all fields from unwanted dummy placeholders (dashes, nil, null, etc.)
  const allFieldKeys: (keyof ExtractedStudent)[] = [
    'rollNumber', 'samagraId', 'apaarId', 'penNumber',
    'studentName', 'dob', 'gender', 'religion', 'caste', 'subCaste',
    'fatherName', 'motherName', 'mobile', 'admissionDate',
    'tcIssueDate', 'className', 'section', 'lastClassStudy', 'lastClassYear',
    'lastClassResult', 'remarks'
  ];
  for (const k of allFieldKeys) {
    const f = tempStudent[k] as ExtractedField | undefined;
    if (f && f.value) {
      f.value = cleanBlankOrDummy(f.value);
    }
  }

  // Safety rule 1: Scholar / Roll Number vs Enrollment / Samagra isolation
  const rawScholar = tempStudent.rollNumber ? tempStudent.rollNumber.value : '';
  const rawSamagra = tempStudent.samagraId ? tempStudent.samagraId.value : '';
  const isolated = isolateScholarAndEnrollment(rawScholar, rawSamagra);
  if (tempStudent.rollNumber) {
    tempStudent.rollNumber.value = isolated.rollNumber;
    if (!isolated.rollNumber) tempStudent.rollNumber.box_2d = null;
  }
  if (tempStudent.samagraId) {
    tempStudent.samagraId.value = isolated.samagraId;
    if (!isolated.samagraId) tempStudent.samagraId.box_2d = null;
  }

  // Strict Person Name Cleanup (strip honorifics/prefixes/digits) + raw prefix gender hint
  const rawStudentNameBeforeStrip = tempStudent.studentName?.value ? String(tempStudent.studentName.value).trim() : '';
  if (tempStudent.studentName && tempStudent.studentName.value) {
    tempStudent.studentName.value = cleanOcrPersonName(tempStudent.studentName.value);
    if (!tempStudent.studentName.value) tempStudent.studentName.box_2d = null;
  }
  if (tempStudent.fatherName && tempStudent.fatherName.value) {
    tempStudent.fatherName.value = cleanOcrPersonName(tempStudent.fatherName.value);
    if (!tempStudent.fatherName.value) tempStudent.fatherName.box_2d = null;
  }
  if (tempStudent.motherName && tempStudent.motherName.value) {
    tempStudent.motherName.value = cleanOcrPersonName(tempStudent.motherName.value);
    if (!tempStudent.motherName.value) tempStudent.motherName.box_2d = null;
  }

  // Client-side date year normalization + strict chronological sanity check
  if (tempStudent.admissionDate && tempStudent.admissionDate.value) {
    tempStudent.admissionDate.value = normalizeOcrDate(tempStudent.admissionDate.value);
    if (!tempStudent.admissionDate.value) tempStudent.admissionDate.box_2d = null;
  }
  if (tempStudent.tcIssueDate && tempStudent.tcIssueDate.value) {
    tempStudent.tcIssueDate.value = normalizeOcrDate(tempStudent.tcIssueDate.value);
    if (!tempStudent.tcIssueDate.value) tempStudent.tcIssueDate.box_2d = null;
  }
  if (tempStudent.dob && tempStudent.dob.value) {
    tempStudent.dob.value = normalizeOcrDate(tempStudent.dob.value);
    if (!tempStudent.dob.value) tempStudent.dob.box_2d = null;
  }

  // Chronological guard: DOB must precede admissionDate (>= 3 yrs); TC date must be >= admissionDate and > DOB
  const parseDdMmYyyyTs = (dateStr: string): number => {
    const m = toAsciiDigits(dateStr).match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (!m) return NaN;
    return Date.UTC(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10));
  };
  const dobTs = tempStudent.dob?.value ? parseDdMmYyyyTs(tempStudent.dob.value) : NaN;
  const admTs = tempStudent.admissionDate?.value ? parseDdMmYyyyTs(tempStudent.admissionDate.value) : NaN;
  const tcTs = tempStudent.tcIssueDate?.value ? parseDdMmYyyyTs(tempStudent.tcIssueDate.value) : NaN;
  if (!Number.isNaN(dobTs) && !Number.isNaN(admTs)) {
    const ageAtAdmissionYears = (admTs - dobTs) / (365.25 * 24 * 60 * 60 * 1000);
    if (ageAtAdmissionYears < 3 && tempStudent.dob) {
      tempStudent.dob.value = '';
      tempStudent.dob.box_2d = null;
      tempStudent.dob.confidence = 'Low';
    }
  }
  if (!Number.isNaN(tcTs) && tempStudent.tcIssueDate) {
    if ((!Number.isNaN(admTs) && tcTs < admTs) || (!Number.isNaN(dobTs) && tcTs <= dobTs)) {
      tempStudent.tcIssueDate.value = '';
      tempStudent.tcIssueDate.box_2d = null;
      tempStudent.tcIssueDate.confidence = 'Low';
    }
  }

  // Normalize extracted Last Class Year strictly into YYYY-YYYY format (e.g. 2025 -> 2025-2026, 15-04-2025 -> 2025-2026)
  if (tempStudent.lastClassYear && tempStudent.lastClassYear.value) {
    tempStudent.lastClassYear.value = normalizeLastClassYear(tempStudent.lastClassYear.value);
    if (!tempStudent.lastClassYear.value) tempStudent.lastClassYear.box_2d = null;
  }

  // Hardened Class Isolation & Ink Strike-Through Overwrite Hierarchy
  // First column default is printed Class 9 ('9 वी') if no handwritten class is found
  if (tempStudent.className) {
    const resolvedClass = tempStudent.className.value
      ? resolveHandwrittenClassOverwrite(tempStudent.className.value)
      : '';
    if (resolvedClass) {
      tempStudent.className.value = resolvedClass;
    } else {
      tempStudent.className.value = '9 वी';
      tempStudent.className.confidence = 'Derived';
      tempStudent.className.box_2d = null;
    }
  } else {
    tempStudent.className = { value: '9 वी', confidence: 'Derived', box_2d: null };
  }

  // Last Class Studied - completely strip school names and extract only class indicator
  if (tempStudent.lastClassStudy && tempStudent.lastClassStudy.value) {
    if (!isDittoMarker(tempStudent.lastClassStudy.value)) {
      tempStudent.lastClassStudy.value = cleanLastClassStudy(tempStudent.lastClassStudy.value);
      if (!tempStudent.lastClassStudy.value) tempStudent.lastClassStudy.box_2d = null;
    }
  }

  // Gender normalization (with safe fallback from explicit feminine prefix like कु./कुमारी on raw studentName)
  if (tempStudent.gender) {
    if (tempStudent.gender.value) {
      tempStudent.gender.value = normalizeGender(tempStudent.gender.value);
    }
    if (!tempStudent.gender.value && /^(?:कु\.?|कुमारी|सुश्री|छात्रा|पुत्री|आत्मजा|km\.?|kumari|miss)\b/i.test(rawStudentNameBeforeStrip)) {
      tempStudent.gender.value = 'Female';
      tempStudent.gender.confidence = 'Derived';
    }
    if (!tempStudent.gender.value) tempStudent.gender.box_2d = null;
  }

  // Religion canonical normalization
  if (tempStudent.religion && tempStudent.religion.value) {
    tempStudent.religion.value = normalizeReligion(tempStudent.religion.value);
    if (!tempStudent.religion.value) tempStudent.religion.box_2d = null;
  }

  // Samagra ID: must be exact 9 digits if present
  if (tempStudent.samagraId && tempStudent.samagraId.value) {
    const raw = tempStudent.samagraId.value.replace(/\D/g, '');
    if (raw.length === 9) {
      tempStudent.samagraId.value = formatSamagraId(raw);
    } else {
      tempStudent.samagraId.value = '';
      tempStudent.samagraId.box_2d = null;
    }
  }

  // TASK 5: Hardened Cross-Field Semantic Validator Shield to Prevent Aadhaar Overlap into APAAR ID
  if (tempStudent.apaarId && tempStudent.apaarId.value) {
    const rawApaar = toAsciiDigits(String(tempStudent.apaarId.value)).trim();
    const digitsOnly = rawApaar.replace(/\D/g, '');
    const aadhaarPattern = /(?:आधार|aadhaar|aadhar|uidai|\buid\b|adhar)/i;
    const extractedAadhaarDigits = toAsciiDigits(
      String(
        (tempStudent as any).aadhaarNumber ||
        (tempStudent as any).aadharNumber ||
        (tempStudent as any).Aadhaar ||
        (tempStudent as any).Aadhar ||
        (tempStudent as any)['आधार'] ||
        (tempStudent as any).aadhaar ||
        (tempStudent as any).aadhar ||
        (tempStudent as any).uid ||
        ''
      )
    ).replace(/\D/g, '');

    let isAadhaarOverlap = false;

    // 1. Direct match against extracted Aadhaar number (strictly blocks Aadhaar -> APAAR leakage)
    if (digitsOnly && extractedAadhaarDigits && digitsOnly === extractedAadhaarDigits) {
      isAadhaarOverlap = true;
    }

    // 2. Block School DISE prefix (23250...) from ever entering APAAR ID
    if (/^23250/.test(digitsOnly)) {
      isAadhaarOverlap = true;
    }

    // 3. Direct check on value, notes, rawContext, and adjacent fields
    const contextSources = [
      rawApaar,
      tempStudent.apaarId.notes,
      (tempStudent.apaarId as any).rawContext,
      (tempStudent as any).Aadhaar,
      (tempStudent as any).Aadhar,
      (tempStudent as any)['आधार'],
      (tempStudent as any).UID,
      (tempStudent as any).UIDAI,
      (tempStudent as any).Adhar,
      (tempStudent as any).aadhaar,
      (tempStudent as any).aadhar,
      (tempStudent as any).uid,
      (tempStudent as any).uidai,
      tempStudent.remarks?.value
    ];

    if (!isAadhaarOverlap) {
      for (const src of contextSources) {
        if (src && aadhaarPattern.test(String(src))) {
          isAadhaarOverlap = true;
          break;
        }
      }
    }

    // Radial 15-char boundary check around the candidate 12-digit sequence in notes / raw text
    if (!isAadhaarOverlap && digitsOnly.length === 12) {
      for (const src of contextSources) {
        if (!src) continue;
        const str = toAsciiDigits(String(src));
        let searchIdx = 0;
        while ((searchIdx = str.indexOf(digitsOnly, searchIdx)) !== -1) {
          const radialStart = Math.max(0, searchIdx - 15);
          const radialEnd = Math.min(str.length, searchIdx + digitsOnly.length + 15);
          const radialSlice = str.substring(radialStart, radialEnd);
          if (aadhaarPattern.test(radialSlice)) {
            isAadhaarOverlap = true;
            break;
          }
          searchIdx += digitsOnly.length;
        }
        if (isAadhaarOverlap) break;
      }
    }

    if (isAadhaarOverlap || digitsOnly.length !== 12) {
      tempStudent.apaarId.value = '';
      tempStudent.apaarId.box_2d = null;
      tempStudent.apaarId.confidence = 'Low';
    } else {
      // Pure, standalone 12-digit sequence completely free of Aadhaar signatures
      tempStudent.apaarId.value = formatApaarId(digitsOnly);
    }
  }

  // PEN Number Normalization & Validation (strictly blocks 23250... School DISE/UDISE codes)
  if (!tempStudent.penNumber) {
    tempStudent.penNumber = { value: '', confidence: 'Low', box_2d: null };
  }
  {
    const rawOriginal = toAsciiDigits(String(tempStudent.penNumber.value || '').trim());
    let cleanAlphanumeric = rawOriginal.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const diseValueBlockPattern = /(?:dise|udise|school|shala|code|header|govt|vidyalaya|sankul|kendra|block|dist|secondary|scholar|serial|sr\.?|page|आधार|aadhaar|aadhar|uidai|समग्र|samagra|apaar|अपार)/i;
    const diseNotesBlockPattern = /(?:udise|dise|school\s*code|shala\s*code|शाला\s*कोड|डाइस\s*कोड|header\s*code|आधार|aadhaar|aadhar|uidai)/i;
    const isDiseCodeValue = (val: string) => /^23250/.test(val);

    // Immediately reject if primary value starts with 23250 (School DISE code)
    if (isDiseCodeValue(cleanAlphanumeric)) {
      cleanAlphanumeric = '';
    }

    const penContextSources = [
      rawOriginal,
      tempStudent.penNumber.notes,
      (tempStudent.penNumber as any).rawContext
    ];

    // If cleanAlphanumeric is not 11 chars (or empty), look for an explicit PEN token in value/notes (never 23250 DISE)
    if (cleanAlphanumeric.length !== 11) {
      for (const src of penContextSources) {
        if (!src) continue;
        const str = toAsciiDigits(String(src));
        const matchForward = str.match(/(?:PEN\b|पेन|पैन|Permanent\s+Education\s+Number|स्थायी\s+शिक्षा\s+नंबर|Edu\s+No|REG\s+PEN|PEN\s*NO)[:\s\-–—]*([A-Za-z0-9\s\-]{11,15})/i);
        if (matchForward) {
          const candidate = matchForward[1].replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 11);
          if (candidate.length === 11 && !isDiseCodeValue(candidate) && !diseNotesBlockPattern.test(matchForward[0])) {
            cleanAlphanumeric = candidate;
            break;
          }
        }
        const matchBackward = str.match(/\b([A-Za-z0-9]{11})[:\s\-–—]*(?:PEN\b|पेन|पैन)/i);
        if (matchBackward) {
          const candidate = matchBackward[1].toUpperCase();
          if (!isDiseCodeValue(candidate) && !diseNotesBlockPattern.test(matchBackward[0])) {
            cleanAlphanumeric = candidate;
            break;
          }
        }
      }
    }

    const hasDiseConflict =
      isDiseCodeValue(cleanAlphanumeric) ||
      diseValueBlockPattern.test(rawOriginal) ||
      Boolean(tempStudent.penNumber.notes && diseNotesBlockPattern.test(String(tempStudent.penNumber.notes))) ||
      Boolean((tempStudent.penNumber as any).rawContext && diseNotesBlockPattern.test(String((tempStudent.penNumber as any).rawContext)));

    const digitCount = (cleanAlphanumeric.match(/\d/g) || []).length;
    const samagraRaw = tempStudent.samagraId?.value ? tempStudent.samagraId.value.replace(/\D/g, '') : '';
    const apaarRaw = tempStudent.apaarId?.value ? tempStudent.apaarId.value.replace(/\D/g, '') : '';
    const isDuplicateOtherId = Boolean(
      (samagraRaw && cleanAlphanumeric === samagraRaw) ||
      (apaarRaw && cleanAlphanumeric === apaarRaw)
    );

    if (!hasDiseConflict && !isDuplicateOtherId && cleanAlphanumeric.length === 11 && digitCount >= 6) {
      tempStudent.penNumber.value = formatPenNumber(cleanAlphanumeric);
    } else {
      tempStudent.penNumber.value = '';
      tempStudent.penNumber.box_2d = null;
      tempStudent.penNumber.confidence = 'Low';
    }
  }

  // Remarks (टिप्पणी) Strict Validation: keep ONLY "पृथक होने का कारण" text, strip pure IDs / DISE / Aadhaar / phone noise
  if (tempStudent.remarks && tempStudent.remarks.value) {
    const rawRem = String(tempStudent.remarks.value).trim();
    const remAscii = toAsciiDigits(rawRem);
    const cleanedRemCheck = remAscii
      .replace(/(?:आधार|aadhaar|aadhar|uidai|समग्र|samagra|apaar|अपार|pen|पेन|dise|udise|डाइस|mob|mobile|मो\.?|मोबाइल)[:\s\-–—]*[0-9A-Za-z\s\-]{8,16}/gi, '')
      .replace(/\b23250\d{6}\b/g, '')
      .replace(/\b\d{9,12}\b/g, '')
      .replace(/[\s,;|\/\-–—:.]+/g, '')
      .trim();
    if (!cleanedRemCheck) {
      tempStudent.remarks.value = '';
      tempStudent.remarks.box_2d = null;
    }
  }

  // Mobile: strictly 10 ASCII digits starting with 6-9 (strip +91/91 or leading 0, zero ID collision)
  if (tempStudent.mobile && tempStudent.mobile.value) {
    let rawMob = toAsciiDigits(tempStudent.mobile.value).replace(/\D/g, '');
    if (rawMob.length === 12 && rawMob.startsWith('91') && /^[6-9]/.test(rawMob.slice(2))) {
      rawMob = rawMob.slice(2);
    } else if (rawMob.length === 11 && rawMob.startsWith('0') && /^[6-9]/.test(rawMob.slice(1))) {
      rawMob = rawMob.slice(1);
    }
    const samagraDigitsOnly = tempStudent.samagraId?.value ? tempStudent.samagraId.value.replace(/\D/g, '') : '';
    const penDigitsOnly = tempStudent.penNumber?.value ? tempStudent.penNumber.value.replace(/\D/g, '') : '';
    const apaarDigitsOnly = tempStudent.apaarId?.value ? tempStudent.apaarId.value.replace(/\D/g, '') : '';
    const isCollisionWithId = Boolean(
      (samagraDigitsOnly && rawMob === samagraDigitsOnly) ||
      (penDigitsOnly && penDigitsOnly.includes(rawMob)) ||
      (apaarDigitsOnly && apaarDigitsOnly.includes(rawMob))
    );
    if (!isCollisionWithId && rawMob.length === 10 && /^[6-9]\d{9}$/.test(rawMob)) {
      tempStudent.mobile.value = rawMob;
    } else {
      tempStudent.mobile.value = '';
      tempStudent.mobile.box_2d = null;
    }
  }

  // Last Class Result normalization strictly "उत्तीर्ण (Passed)" or "अनुत्तीर्ण (Failed)"
  if (tempStudent.lastClassResult && tempStudent.lastClassResult.value) {
    tempStudent.lastClassResult.value = normalizeLastClassResult(tempStudent.lastClassResult.value);
    if (!tempStudent.lastClassResult.value) tempStudent.lastClassResult.box_2d = null;
  }

  // Validate and clean caste / subcaste fields
  const rawCaste = tempStudent.caste ? tempStudent.caste.value : '';
  const rawSubCaste = tempStudent.subCaste ? tempStudent.subCaste.value : '';
  const cleanedCaste = validateAndCleanCasteFields(rawCaste, rawSubCaste);
  
  if (tempStudent.caste) {
    tempStudent.caste.value = normalizeCategoryValue(cleanedCaste.caste);
    if (cleanedCaste.casteConf) {
      tempStudent.caste.confidence = cleanedCaste.casteConf;
    }
    if (!tempStudent.caste.value) tempStudent.caste.box_2d = null;
  }
  if (tempStudent.subCaste) {
    tempStudent.subCaste.value = cleanedCaste.subCaste;
    if (cleanedCaste.subCasteConf) {
      tempStudent.subCaste.confidence = cleanedCaste.subCasteConf;
    }
    if (!tempStudent.subCaste.value) tempStudent.subCaste.box_2d = null;
  }

  // Blank section rule: Section must be completely empty with null bounding box
  if (!tempStudent.section) {
    tempStudent.section = { value: '', confidence: 'Low', box_2d: null };
  } else {
    tempStudent.section.value = '';
    tempStudent.section.box_2d = null;
  }

  // Strict zero-hallucination rule: If any field is empty or unwritten, clear value and box_2d
  for (const k of allFieldKeys) {
    const f = tempStudent[k] as ExtractedField | undefined;
    if (f) {
      if (!f.value || String(f.value).trim() === '') {
        f.value = '';
        f.box_2d = null;
      }
    }
  }
}

/**
 * Strict False Data Auto-Creation Shield:
 * Boundary condition verifier that blocks malformed, corrupted, or structurally invalid
 * incoming parsed records from being committed or instantiated in the database.
 */
export function isStructurallyValidRecord(rec: ExtractedStudent | Partial<Student> | null | undefined): boolean {
  if (!rec || typeof rec !== 'object') return false;

  const getVal = (field: any): string => {
    if (!field) return '';
    if (typeof field === 'object' && 'value' in field) return String(field.value || '').trim();
    return String(field || '').trim();
  };

  const studentName = getVal((rec as any).studentName);
  const rollNumber = getVal((rec as any).rollNumber || (rec as any).scholarNo);
  const fatherName = getVal((rec as any).fatherName);
  const samagraId = getVal((rec as any).samagraId);
  const apaarId = getVal((rec as any).apaarId);
  const penNumber = getVal((rec as any).penNumber);

  // Clean pure noise or punctuation
  const cleanName = studentName.replace(/^[-–—_\s\.\?\/\\:;!@#$%^&*()+=]+$/, '');
  const cleanRoll = rollNumber.replace(/^[-–—_\s\.\?\/\\:;!@#$%^&*()+=]+$/, '');

  // Task 17: Eradicate empty payload corruption & ghost data ingestion
  if (
    cleanName.includes('बिना स्कॉलर') ||
    cleanName.includes('बिना स्कालर') ||
    cleanName === 'छात्र' ||
    cleanName === 'विद्यार्थी' ||
    cleanName === 'पिता' ||
    cleanRoll === '---' ||
    cleanRoll === '--' ||
    cleanRoll === '-' ||
    cleanRoll === '----' ||
    cleanRoll === '###' ||
    cleanRoll === '#---' ||
    cleanRoll === '#--' ||
    cleanRoll === '#-' ||
    cleanRoll.startsWith('#---') ||
    cleanRoll.startsWith('---')
  ) {
    return false;
  }

  const dummyRegex = /^(null|undefined|nan|nil|na|n\/a|none|unknown|test|dummy|-+|#+|-+#*|#+-+)$/i;

  const hasRealName = Boolean(cleanName && cleanName.length >= 2 && !dummyRegex.test(cleanName));
  const hasRealRoll = Boolean(cleanRoll && !dummyRegex.test(cleanRoll));
  const hasRealFather = Boolean(fatherName && fatherName.length >= 2 && !dummyRegex.test(fatherName));
  const hasValidIdentifier = Boolean(
    (samagraId && samagraId.replace(/\D/g, '').length === 9) ||
    (apaarId && apaarId.replace(/\D/g, '').length === 12) ||
    (penNumber && penNumber.replace(/[^a-zA-Z0-9]/g, '').length === 11)
  );

  // Structural boundary verification:
  // Must possess a valid student name AND (valid roll number OR father name OR valid state identifier)
  // OR a valid roll number AND at least another meaningful personal detail
  if (hasRealName && (hasRealRoll || hasRealFather || hasValidIdentifier)) {
    return true;
  }
  if (hasRealRoll && (hasRealName || hasRealFather || hasValidIdentifier)) {
    return true;
  }

  return false;
}

export interface ExtractedStudent {
  id: string;
  pageId?: string;
  pageNum?: number;
  rollNumber: ExtractedField;
  samagraId: ExtractedField;
  apaarId: ExtractedField;
  penNumber: ExtractedField;
  studentName: ExtractedField;
  dob: ExtractedField;
  gender?: ExtractedField;
  religion: ExtractedField;
  caste: ExtractedField;
  subCaste: ExtractedField;
  fatherName: ExtractedField;
  motherName: ExtractedField;
  mobile: ExtractedField;
  admissionDate: ExtractedField;
  tcIssueDate: ExtractedField;
  className: ExtractedField;
  section?: ExtractedField;
  lastClassStudy: ExtractedField;
  lastClassYear: ExtractedField;
  lastClassResult: ExtractedField;
  remarks: ExtractedField;
  duplicateMatch?: any;
}

export type ExtractedStudentRecord = ExtractedStudent;

export interface OCRPageResult {
  pageId: string;
  pageNum: number;
  totalPages: number;
  fileName: string;
  previewUrl: string;
  mimeType?: string;
  isReviewed: boolean;
  isFreshUpload?: boolean;
  records: ExtractedStudent[];
  usedModel?: string;
  failoverLog?: string[];
  error?: string;
}

interface AIRegisterOcrScanProps {
  existingStudents?: Student[];
  onSuccess: (importedStudents: Student[]) => void;
  onCancel?: () => void;
  colorPreset?: any;
  colorScheme?: any;
  triggerNotification?: (title: string, message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const AIRegisterOcrScan: React.FC<AIRegisterOcrScanProps> = ({
  existingStudents = [],
  onSuccess,
  onCancel,
  colorPreset,
  colorScheme,
  triggerNotification
}) => {
  const c = colorPreset || colorScheme || {
    gradient: 'from-indigo-600 to-blue-600',
    text: 'text-indigo-600',
    bg: 'bg-indigo-600',
    hoverBg: 'hover:bg-indigo-700',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800'
  };

  // Maintain live in-memory baseline array of existing students
  const [currentExistingStudents, setCurrentExistingStudents] = useState<Student[]>(existingStudents);

  // TASK 1: O(1) Real-Time Keystroke Duplicate Shield: High-speed synchronous in-memory Key-Value Lookup Map
  const scholarIndexRef = useRef<{ 
    set: Set<string>; 
    names: Map<string, string>; 
    tokens: Set<string>;
    numMap: Map<number, string>;
    nameSet: Set<string>;
  }>({
    set: new Set(),
    names: new Map(),
    tokens: new Set(),
    numMap: new Map(),
    nameSet: new Set()
  });

  useEffect(() => {
    const activeExisting = Array.isArray(existingStudents)
      ? existingStudents.filter(s => s && !s.isDeleted && !isGhostOrDummyStudentRecord(s))
      : [];
    if (activeExisting.length > 0) {
      setCurrentExistingStudents(activeExisting);
    }
    const sSet = new Set<string>();
    const sNames = new Map<string, string>();
    const sTokens = new Set<string>();
    const sNumMap = new Map<number, string>();
    const sNameSet = new Set<string>();

    for (let i = 0; i < activeExisting.length; i++) {
      const s = activeExisting[i];
      const sch = cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo);
      if (sch) {
        sSet.add(sch);
        const token = `scholar_${sch}_id_${s.id ? s.id : 'new_' + Math.random().toString(36).substring(2, 7)}`;
        sTokens.add(token);
        if (s.studentName && !sNames.has(sch)) {
          sNames.set(sch, s.studentName);
        }
        const num = extractNumericScholarNo(sch);
        if (num !== null && !sNumMap.has(num)) {
          sNumMap.set(num, s.studentName || sch);
        }
      }
      if (s.studentName) {
        sNameSet.add(s.studentName.trim().toLowerCase());
      }
    }
    scholarIndexRef.current = { set: sSet, names: sNames, tokens: sTokens, numMap: sNumMap, nameSet: sNameSet };
  }, [existingStudents]);

  // Automatic Data Structure Adapter Wrapper: dynamically converts Plain Database Student Strings into ExtractedField Objects
  const adaptDatabaseStudentToExtractedFields = (dbStudent: Student): Partial<ExtractedStudent> => {
    const adaptField = (val: any): ExtractedField => ({
      value: val !== undefined && val !== null ? String(val) : '',
      confidence: 'High',
      box_2d: null
    });

    const rawCaste = dbStudent.caste || '';
    const normCaste = rawCaste ? (formatCategoryHindi(normalizeCategoryToHindi(rawCaste)) || rawCaste) : '';
    const normReligion = dbStudent.religion ? normalizeReligion(dbStudent.religion) : '';

    return {
      studentName: adaptField(dbStudent.studentName),
      fatherName: adaptField(dbStudent.fatherName),
      motherName: adaptField(dbStudent.motherName),
      rollNumber: adaptField(dbStudent.rollNumber || (dbStudent as any).scholarNo),
      dob: adaptField(dbStudent.dob),
      gender: adaptField(normalizeGender(dbStudent.gender) || 'Male'),
      religion: adaptField(normReligion),
      caste: adaptField(normCaste),
      subCaste: adaptField(dbStudent.subCaste),
      mobile: adaptField(dbStudent.mobile),
      admissionDate: adaptField(dbStudent.admissionDate),
      tcIssueDate: adaptField(dbStudent.tcIssueDate),
      className: adaptField(dbStudent.className),
      section: adaptField(dbStudent.section || 'A'),
      lastClassStudy: adaptField(dbStudent.lastClassStudy),
      lastClassYear: adaptField(dbStudent.lastClassYear),
      lastClassResult: adaptField(dbStudent.lastClassResult || 'उत्तीर्ण (Passed)'),
      remarks: adaptField(dbStudent.remarks),
      samagraId: adaptField(dbStudent.samagraId),
      penNumber: adaptField(dbStudent.penNumber),
      apaarId: adaptField(dbStudent.apaarId)
    };
  };

  // Dynamic Subcaste list extracted from existing production student records
  const dynamicSubCastes = useMemo(() => {
    if (!currentExistingStudents) return [];
    const set = new Set(currentExistingStudents.map(s => (s.subCaste || '').trim()).filter(Boolean));
    return Array.from(set).sort();
  }, [currentExistingStudents]);

  // File & Page Selection States
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [pageItems, setPageItems] = useState<OCRPageItem[]>([]);
  const pageItemsMap = useMemo(() => new Map(pageItems.map(p => [p.id, p])), [pageItems]);
  const [isExtractingPages, setIsExtractingPages] = useState<boolean>(false);
  const [extractingStatus, setExtractingStatus] = useState<string>('');
  const [modalPreviewImage, setModalPreviewImage] = useState<OCRPageItem | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Scanning & Processing States
  const [isScanning, setIsScanning] = useState(false);
  const isScanningRef = useRef<boolean>(false);
  useEffect(() => {
    isScanningRef.current = isScanning;
  }, [isScanning]);
  const [scanProgress, setScanProgress] = useState<{ step: string; percent: number }>({ step: '', percent: 0 });
  const [scanError, setScanError] = useState<string | null>(null);

  // Extracted Data Per-Page Review State
  const [extractedPages, setExtractedPages] = useState<OCRPageResult[]>([]);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [activeRecordIndex, setActiveRecordIndex] = useState<number>(0);
  const latestExtractedPagesRef = useRef<OCRPageResult[]>([]);
  const allApprovedStudentsRef = useRef<Student[]>([]);

  useEffect(() => {
    latestExtractedPagesRef.current = extractedPages;
  }, [extractedPages]);

  // Dual-layer real-time OCR draft persistence: IndexedDB + Chunked Server Sync + SSE push so approvals & edits reflect immediately across PC & Mobile
  const isDraftHydratedRef = useRef<boolean>(false);
  const hadNonEmptyDraftRef = useRef<boolean>(false);
  const lastSyncedTimestampRef = useRef<number>(0);
  const lastSyncedDraftHashRef = useRef<string>('');
  const lastPageSignatureRef = useRef<string>('');
  const suppressNextPushRef = useRef<boolean>(false);
  const isSavingRef = useRef<boolean>(false);
  const isPushingDraftRef = useRef<boolean>(false);
  const freshlyScannedPageIdsRef = useRef<Set<string>>(new Set());
  const serverSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Serialized non-blocking background queues for instant Approve Page Review (<1s) with zero data loss
  const draftPushInFlightRef = useRef<boolean>(false);
  const latestQueuedDraftPushRef = useRef<{
    pages: OCRPageResult[];
    pIdx: number;
    rIdx: number;
    savedAt: number;
    explicitlyCleared: boolean;
    approvedPageIds: string[];
    forceReplace: boolean;
  } | null>(null);
  const dbPushInFlightRef = useRef<boolean>(false);
  const dbPushGenerationRef = useRef<number>(0);
  const unconfirmedApprovedStudentsRef = useRef<Map<string, Student>>(new Map());

  const flushBackgroundDraftPush = () => {
    if (draftPushInFlightRef.current) return;
    const nextPayload = latestQueuedDraftPushRef.current;
    if (!nextPayload) {
      isPushingDraftRef.current = false;
      return;
    }
    latestQueuedDraftPushRef.current = null;
    draftPushInFlightRef.current = true;
    isPushingDraftRef.current = true;

    void pushOcrDraftToServer(
      nextPayload.pages,
      nextPayload.pIdx,
      nextPayload.rIdx,
      nextPayload.savedAt,
      nextPayload.explicitlyCleared,
      nextPayload.approvedPageIds,
      { forceReplace: nextPayload.forceReplace }
    )
      .then(() => {
        const confirmedServerTs = getLastServerDraftSavedAt();
        if (confirmedServerTs > lastSyncedTimestampRef.current) {
          lastSyncedTimestampRef.current = confirmedServerTs;
        }
        const confirmedHash = getLastServerDraftHash();
        if (confirmedHash) {
          lastSyncedDraftHashRef.current = confirmedHash;
        }
      })
      .catch((err) => {
        console.warn('[OCR Draft Sync] Background server draft push deferred:', err);
      })
      .finally(() => {
        draftPushInFlightRef.current = false;
        if (latestQueuedDraftPushRef.current) {
          flushBackgroundDraftPush();
        } else {
          isPushingDraftRef.current = false;
        }
      });
  };

  const flushBackgroundDatabasePush = () => {
    if (dbPushInFlightRef.current) return;
    dbPushInFlightRef.current = true;
    const startGen = dbPushGenerationRef.current;

    void (async () => {
      try {
        const pushed = await pushDatabaseToServer(false, true);
        const hadNewApprovalsDuringPush = dbPushGenerationRef.current !== startGen;

        if (hadNewApprovalsDuringPush) {
          // Ensure records approved while the previous background push was in flight are preserved in local IndexedDB
          const pendingRecords = Array.from(unconfirmedApprovedStudentsRef.current.values());
          if (pendingRecords.length > 0) {
            await db.transaction('rw', db.students, async () => {
              const existing = await db.students.toArray();
              const byScholar = new Map<string, Student>();
              for (const row of existing) {
                if (!row || row.isDeleted) continue;
                const sch = cleanIdValue(row.rollNumber || (row as any).scholarNo || row.generatedTcDetails?.scholarNo);
                if (sch && !byScholar.has(sch)) byScholar.set(sch, row);
              }
              const toUpsert: Student[] = [];
              for (const rec of pendingRecords) {
                const sch = cleanIdValue(rec.rollNumber || (rec as any).scholarNo);
                const match = sch ? byScholar.get(sch) : undefined;
                if (!match || (rec.updatedAt || 0) > (match.updatedAt || 0)) {
                  const nextRec: Student = match
                    ? { ...match, ...rec, id: match.id, isDeleted: false }
                    : { ...rec, isDeleted: false };
                  if (nextRec.id === undefined) {
                    delete (nextRec as any).id;
                  }
                  toUpsert.push(nextRec);
                }
              }
              if (toUpsert.length > 0) {
                await db.students.bulkPut(toUpsert);
              }
            });
          }
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('sms_app_pending_push', 'true');
            localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
          }
        } else if (pushed) {
          unconfirmedApprovedStudentsRef.current.clear();
        }
      } catch (syncErr) {
        console.warn('[Sync Warning] Server sync request queued locally for automatic retry:', syncErr);
      } finally {
        dbPushInFlightRef.current = false;
        if (dbPushGenerationRef.current !== startGen) {
          flushBackgroundDatabasePush();
        }
      }
    })();
  };

  const saveOcrDraft = async (
    pages: OCRPageResult[],
    pIdx: number,
    rIdx: number,
    options?: {
      forceImmediate?: boolean;
      approvedPageIds?: string[];
      explicitlyClearedOverride?: boolean;
      forceReplace?: boolean;
      backgroundServerPush?: boolean;
    }
  ) => {
    const extraApproved = options?.approvedPageIds || [];
    if (extraApproved.length > 0) {
      rememberApprovedPageIds(extraApproved);
    }
    const cleanPages = filterOutApprovedPages(pages, extraApproved);
    const hasPages = cleanPages.length > 0;

    // Never overwrite another device's draft if this device never had pages loaded and is not explicitly clearing/approving
    const isExplicitClearAction = Boolean(options?.explicitlyClearedOverride || extraApproved.length > 0);
    if (!hasPages && !hadNonEmptyDraftRef.current && !isExplicitClearAction) {
      return;
    }
    const explicitlyCleared = !hasPages && (hadNonEmptyDraftRef.current || isExplicitClearAction);
    if (hasPages) {
      hadNonEmptyDraftRef.current = true;
    } else if (explicitlyCleared) {
      hadNonEmptyDraftRef.current = false;
    }

    const currentSignature = hasPages ? cleanPages.map((p) => String(p.pageId || p.pageNum)).join('|') : '';
    const isStructuralChange = Boolean(options?.forceImmediate || options?.forceReplace) || explicitlyCleared || extraApproved.length > 0 || currentSignature !== lastPageSignatureRef.current;
    lastPageSignatureRef.current = currentSignature;

    const savedAt = Math.max(Date.now(), lastSyncedTimestampRef.current + 1);
    lastSyncedTimestampRef.current = savedAt;

    if (serverSyncTimerRef.current) {
      clearTimeout(serverSyncTimerRef.current);
      serverSyncTimerRef.current = null;
    }

    const allApprovedIds = getKnownApprovedPageIds();

    // Fast path for Approve Page Review: persist local IndexedDB immediately (<20ms) and push server draft in serialized background queue
    if (isStructuralChange && options?.backgroundServerPush) {
      setPendingLocalOcrPush(true);
      isPushingDraftRef.current = true;
      await saveOcrDraftLocal(cleanPages, pIdx, rIdx, savedAt, explicitlyCleared, allApprovedIds);
      latestQueuedDraftPushRef.current = {
        pages: cleanPages,
        pIdx,
        rIdx,
        savedAt,
        explicitlyCleared,
        approvedPageIds: allApprovedIds,
        forceReplace: Boolean(options?.forceReplace)
      };
      flushBackgroundDraftPush();
      return;
    }

    // Push structural updates (Remove Page, New Scan, Clear) IMMEDIATELY and await completion when needed
    if (isStructuralChange) {
      isPushingDraftRef.current = true;
      try {
        await Promise.all([
          saveOcrDraftLocal(cleanPages, pIdx, rIdx, savedAt, explicitlyCleared, allApprovedIds),
          pushOcrDraftToServer(cleanPages, pIdx, rIdx, savedAt, explicitlyCleared, allApprovedIds, { forceReplace: Boolean(options?.forceReplace) })
        ]);
        const confirmedServerTs = getLastServerDraftSavedAt();
        if (confirmedServerTs > lastSyncedTimestampRef.current) {
          lastSyncedTimestampRef.current = confirmedServerTs;
        }
        const confirmedHash = getLastServerDraftHash();
        if (confirmedHash) {
          lastSyncedDraftHashRef.current = confirmedHash;
        }
      } finally {
        isPushingDraftRef.current = false;
      }
    } else {
      void saveOcrDraftLocal(cleanPages, pIdx, rIdx, savedAt, false, allApprovedIds);
      serverSyncTimerRef.current = setTimeout(() => {
        serverSyncTimerRef.current = null;
        isPushingDraftRef.current = true;
        void pushOcrDraftToServer(cleanPages, pIdx, rIdx, savedAt, false, getKnownApprovedPageIds())
          .then(() => {
            const confirmedServerTs = getLastServerDraftSavedAt();
            if (confirmedServerTs > lastSyncedTimestampRef.current) {
              lastSyncedTimestampRef.current = confirmedServerTs;
            }
            const confirmedHash = getLastServerDraftHash();
            if (confirmedHash) {
              lastSyncedDraftHashRef.current = confirmedHash;
            }
          })
          .finally(() => {
            isPushingDraftRef.current = false;
          });
      }, 220);
    }
  };

  // Post-processing pass across page records for ditto resolution, printed Class 9 default, and last-entry session fallback
  const applyPageClassAndSessionFallbacks = React.useCallback((records: ExtractedStudent[], existingList: Student[]) => {
    const lastDbSession = getLastEntrySession(existingList);
    const firstPageSession = records
      .map(r => normalizeLastClassYear(r.lastClassYear?.value))
      .find(Boolean) || '';

    let runningClassStudy = '';
    let runningSession = lastDbSession || firstPageSession || '';

    for (const rec of records) {
      // 1. Default printed Class 9 for first column if unwritten
      if (!rec.className || !rec.className.value || !rec.className.value.trim()) {
        rec.className = { value: '9 वी', confidence: 'Derived', box_2d: null };
      }

      // 2. Ditto resolution for lastClassStudy
      if (rec.lastClassStudy) {
        const rawLastStudy = (rec.lastClassStudy.value || '').trim();
        if (rawLastStudy && isDittoMarker(rawLastStudy)) {
          if (runningClassStudy) {
            rec.lastClassStudy.value = runningClassStudy;
            rec.lastClassStudy.confidence = 'Derived';
          } else {
            rec.lastClassStudy.value = '';
          }
        } else if (rawLastStudy) {
          const cleaned = cleanLastClassStudy(rawLastStudy);
          if (cleaned) {
            rec.lastClassStudy.value = cleaned;
            runningClassStudy = cleaned;
          }
        }
      }

      // 3. Last Class Year: keep extracted session or fallback to last entry's session
      const rawYear = (rec.lastClassYear?.value || '').trim();
      if (rawYear && !isDittoMarker(rawYear)) {
        const normYear = normalizeLastClassYear(rawYear);
        if (normYear) {
          rec.lastClassYear = { ...(rec.lastClassYear || { confidence: 'Medium' }), value: normYear };
          runningSession = normYear;
        }
      } else {
        const fallbackSession = runningSession || (rec.tcIssueDate?.value ? deriveLastClassYear(rec.tcIssueDate.value) : '');
        if (fallbackSession) {
          rec.lastClassYear = {
            ...(rec.lastClassYear || {}),
            value: fallbackSession,
            confidence: 'Derived',
            box_2d: null
          };
        } else if (rec.lastClassYear && isDittoMarker(rawYear)) {
          rec.lastClassYear.value = '';
        }
      }
    }
    return records;
  }, []);

  const applyResolvedDraftToState = React.useCallback((draft: { pages: OCRPageResult[]; activePageIndex: number; activeRecordIndex: number; savedAt?: number; approvedPageIds?: string[]; draftHash?: string }) => {
    if (Array.isArray(draft.approvedPageIds) && draft.approvedPageIds.length > 0) {
      rememberApprovedPageIds(draft.approvedPageIds);
    }
    const unapprovedPages = filterOutApprovedPages(draft.pages || [], draft.approvedPageIds);
    const approvedSet = new Set(getKnownApprovedPageIds());
    if (approvedSet.size > 0) {
      setPageItems(prev => prev.filter(item => !approvedSet.has(String(item.id || ''))));
    }

    const hydratedPages = unapprovedPages.map((pg) => ({
      ...pg,
      records: applyPageClassAndSessionFallbacks([...(pg.records || [])], existingStudents)
    }));

    if (hydratedPages.length === 0) {
      hadNonEmptyDraftRef.current = false;
      lastPageSignatureRef.current = '';
      if (draft.savedAt) {
        lastSyncedTimestampRef.current = Number(draft.savedAt);
      }
      if (draft.draftHash) {
        lastSyncedDraftHashRef.current = draft.draftHash;
      }
      suppressNextPushRef.current = true;
      latestExtractedPagesRef.current = [];
      setExtractedPages([]);
      setActivePageIndex(0);
      setActiveRecordIndex(0);
      return;
    }

    const safePIdx = Math.min(Math.max(0, draft.activePageIndex || 0), Math.max(0, hydratedPages.length - 1));
    const safeRIdx = Math.min(
      Math.max(0, draft.activeRecordIndex || 0),
      Math.max(0, (hydratedPages[safePIdx]?.records?.length || 1) - 1)
    );
    hadNonEmptyDraftRef.current = true;
    lastPageSignatureRef.current = hydratedPages.map((p) => String(p.pageId || p.pageNum)).join('|');
    if (draft.savedAt) {
      lastSyncedTimestampRef.current = Number(draft.savedAt);
    }
    if (draft.draftHash) {
      lastSyncedDraftHashRef.current = draft.draftHash;
    }
    suppressNextPushRef.current = true;
    latestExtractedPagesRef.current = hydratedPages;
    setExtractedPages(hydratedPages);
    setActivePageIndex(safePIdx);
    setActiveRecordIndex(safeRIdx);
  }, [applyPageClassAndSessionFallbacks, existingStudents]);

  // Auto-clear any already-done (approved or already saved in Scholar Register DB) OCR draft pages
  const pruneAlreadyApprovedHydratedPages = React.useCallback(async (pages: OCRPageResult[]): Promise<{ remainingPages: OCRPageResult[]; clearedPageIds: string[] }> => {
    if (!Array.isArray(pages) || pages.length === 0) {
      return { remainingPages: [], clearedPageIds: [] };
    }
    return pruneAlreadyDoneOcrPages(pages, {
      protectedPageIds: freshlyScannedPageIdsRef.current
    });
  }, []);

  // Hydrate persisted OCR draft on mount (automatically clears already-done pages and shows ONLY pending pages)
  useEffect(() => {
    let mounted = true;
    syncAndResolveOcrDraft().then(async (draft) => {
      if (!mounted) return;
      isDraftHydratedRef.current = true;
      if (draft && Array.isArray(draft.pages) && draft.pages.length > 0) {
        const preFiltered = filterOutApprovedPages(draft.pages as OCRPageResult[], draft.approvedPageIds);
        const { remainingPages, clearedPageIds } = await pruneAlreadyApprovedHydratedPages(preFiltered);
        if (!mounted) return;

        if (clearedPageIds.length > 0 || remainingPages.length !== draft.pages.length) {
          rememberApprovedPageIds(clearedPageIds);
          const nextSafePIdx = remainingPages.length > 0
            ? Math.min(Math.max(0, draft.activePageIndex || 0), remainingPages.length - 1)
            : 0;
          const cleanupTs = Math.max(Date.now(), Number(draft.savedAt || 0) + 1);
          const allApproved = getKnownApprovedPageIds();

          applyResolvedDraftToState({
            pages: remainingPages,
            activePageIndex: nextSafePIdx,
            activeRecordIndex: remainingPages.length > 0 ? (draft.activeRecordIndex || 0) : 0,
            savedAt: cleanupTs,
            approvedPageIds: allApproved
          });

          await Promise.all([
            saveOcrDraftLocal(remainingPages, nextSafePIdx, 0, cleanupTs, remainingPages.length === 0, allApproved),
            pushOcrDraftToServer(remainingPages, nextSafePIdx, 0, cleanupTs, remainingPages.length === 0, allApproved, { forceReplace: true })
          ]);
          const confirmedTs = getLastServerDraftSavedAt();
          if (confirmedTs > lastSyncedTimestampRef.current) {
            lastSyncedTimestampRef.current = confirmedTs;
          }
          const confirmedHash = getLastServerDraftHash();
          if (confirmedHash) {
            lastSyncedDraftHashRef.current = confirmedHash;
          }
        } else {
          applyResolvedDraftToState(draft as any);
        }
      } else {
        // Ensure clean state when all pages are already done / cleared
        applyResolvedDraftToState({
          pages: [],
          activePageIndex: 0,
          activeRecordIndex: 0,
          savedAt: Date.now()
        });
      }
    });
    return () => {
      mounted = false;
      if (serverSyncTimerRef.current) {
        clearTimeout(serverSyncTimerRef.current);
      }
    };
  }, []);

  // Re-verify hydrated draft pages whenever Student DB finishes syncing after reload so already-done pages auto-clear immediately
  useEffect(() => {
    let cancelled = false;
    const runDeferredDoneCleanup = async () => {
      if (
        cancelled ||
        !isDraftHydratedRef.current ||
        isScanningRef.current ||
        isSavingRef.current ||
        isPushingDraftRef.current
      ) {
        return;
      }
      const currentPages = latestExtractedPagesRef.current;
      if (!currentPages || currentPages.length === 0) return;

      const { remainingPages, clearedPageIds } = await pruneAlreadyApprovedHydratedPages(currentPages);
      if (
        cancelled ||
        isScanningRef.current ||
        isSavingRef.current ||
        isPushingDraftRef.current
      ) {
        return;
      }

      if (clearedPageIds.length > 0 || remainingPages.length !== currentPages.length) {
        rememberApprovedPageIds(clearedPageIds);
        const nextIdx = remainingPages.length === 0 ? 0 : Math.min(activePageIndexRef.current, remainingPages.length - 1);
        const cleanupTs = Math.max(Date.now(), lastSyncedTimestampRef.current + 1);
        const allApproved = getKnownApprovedPageIds();

        applyResolvedDraftToState({
          pages: remainingPages,
          activePageIndex: nextIdx,
          activeRecordIndex: 0,
          savedAt: cleanupTs,
          approvedPageIds: allApproved
        });

        if (remainingPages.length === 0) {
          setPageItems([]);
          setSelectedFiles([]);
        }

        await Promise.all([
          saveOcrDraftLocal(remainingPages, nextIdx, 0, cleanupTs, remainingPages.length === 0, allApproved),
          pushOcrDraftToServer(remainingPages, nextIdx, 0, cleanupTs, remainingPages.length === 0, allApproved, { forceReplace: true })
        ]);
        const confirmedTs = getLastServerDraftSavedAt();
        if (confirmedTs > lastSyncedTimestampRef.current) {
          lastSyncedTimestampRef.current = confirmedTs;
        }
        const confirmedHash = getLastServerDraftHash();
        if (confirmedHash) {
          lastSyncedDraftHashRef.current = confirmedHash;
        }
      }
    };

    void runDeferredDoneCleanup();

    const handleDbSynced = () => {
      void runDeferredDoneCleanup();
    };
    window.addEventListener('database_synced', handleDbSynced);
    return () => {
      cancelled = true;
      window.removeEventListener('database_synced', handleDbSynced);
    };
  }, [existingStudents.length, pruneAlreadyApprovedHydratedPages, applyResolvedDraftToState]);

  // Real-time SSE + lightweight /meta fallback sync so page approvals & edits reflect IMMEDIATELY on PC & Mobile without stale overwrites
  useEffect(() => {
    let cancelled = false;
    let isPulling = false;

    const pruneLocallyByApprovedIds = (incomingApprovedIds?: string[]): boolean => {
      if (!Array.isArray(incomingApprovedIds) || incomingApprovedIds.length === 0) return false;
      rememberApprovedPageIds(incomingApprovedIds);
      const currentPages = latestExtractedPagesRef.current;
      const filtered = filterOutApprovedPages(currentPages, incomingApprovedIds);
      if (filtered.length === currentPages.length) return false;

      const approvedSet = new Set(getKnownApprovedPageIds());
      setPageItems(prev => prev.filter(item => !approvedSet.has(String(item.id || ''))));

      const nextIdx = filtered.length === 0 ? 0 : Math.min(activePageIndexRef.current, filtered.length - 1);
      hadNonEmptyDraftRef.current = filtered.length > 0;
      lastPageSignatureRef.current = filtered.map((p) => String(p.pageId || p.pageNum)).join('|');
      suppressNextPushRef.current = true;
      latestExtractedPagesRef.current = filtered;
      setExtractedPages(filtered);
      setActivePageIndex(nextIdx);
      setActiveRecordIndex(0);
      return true;
    };

    const pullRemoteDelta = async (knownRemoteTs?: number, knownRemoteHash?: string) => {
      if (!isDraftHydratedRef.current || isSavingRef.current || isScanningRef.current || isPushingDraftRef.current || cancelled || isPulling) return;
      // If this device has no unpushed changes, ANY hash or timestamp difference from server must trigger a fresh pull (clock-skew immune)
      const pendingLocal = hasPendingLocalOcrPush();
      if (pendingLocal) {
        if (knownRemoteTs && knownRemoteTs <= lastSyncedTimestampRef.current) return;
      } else {
        const sameTs = knownRemoteTs !== undefined && knownRemoteTs === lastSyncedTimestampRef.current;
        const sameHash = !knownRemoteHash || (Boolean(lastSyncedDraftHashRef.current) && knownRemoteHash === lastSyncedDraftHashRef.current);
        if (sameTs && sameHash) return;
      }

      isPulling = true;
      try {
        const remote = await loadOcrDraftFromServer();
        if (!remote || cancelled) return;
        if (isSavingRef.current || isScanningRef.current || isPushingDraftRef.current) return;

        if (Array.isArray(remote.approvedPageIds) && remote.approvedPageIds.length > 0) {
          pruneLocallyByApprovedIds(remote.approvedPageIds);
        }

        const remoteTs = Number(remote.savedAt || 0);
        const remoteHash = remote.draftHash || '';
        const isPendingNow = hasPendingLocalOcrPush();
        if (isPendingNow && remoteTs <= lastSyncedTimestampRef.current) return;
        if (
          !isPendingNow &&
          remoteTs === lastSyncedTimestampRef.current &&
          remoteHash &&
          remoteHash === lastSyncedDraftHashRef.current
        ) {
          return;
        }

        const preFilteredRemote = filterOutApprovedPages(remote.pages || [], remote.approvedPageIds) as OCRPageResult[];
        const { remainingPages: filteredRemotePages, clearedPageIds: remoteDoneIds } = await pruneAlreadyApprovedHydratedPages(preFilteredRemote);
        if (cancelled || isSavingRef.current || isScanningRef.current || isPushingDraftRef.current) return;

        const remoteHadDonePruned = remoteDoneIds.length > 0 || filteredRemotePages.length !== (remote.pages || []).length;
        const remoteHasPages = filteredRemotePages.length > 0;
        const localCount = latestExtractedPagesRef.current.length;

        if (remoteHasPages) {
          const effectiveTs = remoteHadDonePruned ? Math.max(remoteTs + 1, Date.now()) : remoteTs;
          const cleanRemote = {
            ...remote,
            pages: filteredRemotePages,
            savedAt: effectiveTs,
            activePageIndex: Math.min(Math.max(0, remote.activePageIndex || 0), filteredRemotePages.length - 1)
          };
          await saveOcrDraftLocal(
            cleanRemote.pages,
            cleanRemote.activePageIndex,
            cleanRemote.activeRecordIndex || 0,
            effectiveTs,
            false,
            getKnownApprovedPageIds(),
            remoteHadDonePruned ? undefined : remoteHash
          );
          if (remoteHadDonePruned) {
            await pushOcrDraftToServer(
              cleanRemote.pages,
              cleanRemote.activePageIndex,
              cleanRemote.activeRecordIndex || 0,
              effectiveTs,
              false,
              getKnownApprovedPageIds(),
              { forceReplace: true }
            );
          }
          if (!cancelled && !isSavingRef.current && !isPushingDraftRef.current) {
            applyResolvedDraftToState(cleanRemote as any);
          }
        } else if (remote.explicitlyCleared || remoteHadDonePruned || localCount > 0) {
          const clearTs = Math.max(remoteTs, Date.now());
          hadNonEmptyDraftRef.current = false;
          lastPageSignatureRef.current = '';
          lastSyncedTimestampRef.current = clearTs;
          lastSyncedDraftHashRef.current = remoteHadDonePruned ? 'empty' : (remoteHash || 'empty');
          suppressNextPushRef.current = true;
          await saveOcrDraftLocal([], 0, 0, clearTs, true, getKnownApprovedPageIds(), 'empty');
          if (remoteHadDonePruned) {
            await pushOcrDraftToServer([], 0, 0, clearTs, true, getKnownApprovedPageIds(), { forceReplace: true });
          }
          if (!cancelled && !isSavingRef.current && !isPushingDraftRef.current) {
            latestExtractedPagesRef.current = [];
            setExtractedPages([]);
            setPageItems([]);
            setSelectedFiles([]);
            setActivePageIndex(0);
            setActiveRecordIndex(0);
          }
        }
      } finally {
        isPulling = false;
      }
    };

    const checkMetaAndPull = async () => {
      if (!isDraftHydratedRef.current || isSavingRef.current || isScanningRef.current || isPushingDraftRef.current || cancelled) return;
      const meta = await loadOcrDraftMetaFromServer();
      if (!meta || cancelled) return;
      if (Array.isArray(meta.approvedPageIds) && meta.approvedPageIds.length > 0) {
        pruneLocallyByApprovedIds(meta.approvedPageIds);
      }
      const pendingLocal = hasPendingLocalOcrPush();
      const hashChanged = Boolean(meta.draftHash && meta.draftHash !== lastSyncedDraftHashRef.current);
      const tsChanged = meta.savedAt !== lastSyncedTimestampRef.current;
      const countChanged = meta.pageCount !== latestExtractedPagesRef.current.length;

      if (pendingLocal) {
        if (meta.savedAt <= lastSyncedTimestampRef.current) return;
      } else if (!hashChanged && !tsChanged && !countChanged) {
        return;
      }

      const localCount = latestExtractedPagesRef.current.length;
      if (
        meta.pageCount > 0 ||
        (meta.pageCount === 0 && meta.explicitlyCleared && localCount > 0)
      ) {
        await pullRemoteDelta(meta.savedAt, meta.draftHash);
      }
    };

    // 1. Instant real-time SSE listener (< 100ms reflection when another device uploads/approves/updates a page!)
    const unsubscribeSse = subscribeToOcrDraftUpdates((meta) => {
      if (cancelled) return;
      if (Array.isArray(meta.approvedPageIds) && meta.approvedPageIds.length > 0) {
        pruneLocallyByApprovedIds(meta.approvedPageIds);
      }
      const changed =
        (meta.draftHash && meta.draftHash !== lastSyncedDraftHashRef.current) ||
        meta.savedAt !== lastSyncedTimestampRef.current ||
        meta.pageCount !== latestExtractedPagesRef.current.length;
      if (changed) {
        void pullRemoteDelta(meta.savedAt, meta.draftHash);
      }
    });

    // 2. Immediate check on tab focus / visibility return / mobile BFCache wake-up
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void checkMetaAndPull();
      }
    };
    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        void checkMetaAndPull();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    // 3. Lightweight /meta fallback check every 3s (never overrides newer local approvals)
    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkMetaAndPull();
      }
    }, 3000);

    return () => {
      cancelled = true;
      unsubscribeSse();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearInterval(pollInterval);
    };
  }, [applyResolvedDraftToState]);

  // Persist OCR draft whenever pages or active indices change (after initial hydration)
  useEffect(() => {
    if (!isDraftHydratedRef.current) return;
    if (suppressNextPushRef.current) {
      suppressNextPushRef.current = false;
      return;
    }
    void saveOcrDraft(extractedPages, activePageIndex, activeRecordIndex);
  }, [extractedPages, activePageIndex, activeRecordIndex]);

  // Status Summary
  const [isSaving, setIsSaving] = useState(false);
  useEffect(() => {
    isSavingRef.current = isSaving;
  }, [isSaving]);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  // Fixed inline page approval status with strict dynamic page tracking
  const [isPageApproved, setIsPageApproved] = useState<boolean>(false);
  const [approvedPageState, setApprovedPageState] = useState<{
    pageNum: number;
    actionId: string;
    timestamp: number;
  } | null>(null);

  // Standalone Top-Right Floating Toast Notification state & auto-close timer (3 seconds)
  const [internalToast, setInternalToast] = useState<{ id: number; message: string; type: 'info' | 'success' | 'error' } | null>(null);
  const internalToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (internalToastTimerRef.current) {
        clearTimeout(internalToastTimerRef.current);
      }
    };
  }, []);

  const notifyUser = (title: string, message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    // If external triggerNotification is provided, pass through
    if (triggerNotification) {
      triggerNotification(title, message, type);
    } else {
      // Local floating toast fallback with strict 3-second auto-close
      if (internalToastTimerRef.current) {
        clearTimeout(internalToastTimerRef.current);
        internalToastTimerRef.current = null;
      }
      setInternalToast({ id: Date.now(), message, type: type === 'warning' ? 'info' : type });
      internalToastTimerRef.current = setTimeout(() => {
        setInternalToast(null);
        internalToastTimerRef.current = null;
      }, 3000);
    }
  };

  // Centralized Gemini Model Selection & Dynamic Discovery
  const [processingMode, setProcessingMode] = useState<'AUTO' | 'MANUAL'>('AUTO');
  const [selectedModel, setSelectedModel] = useState<string>('gemini-4-neon');
  const [availableModels, setAvailableModels] = useState<Array<{ label: string; id: string; version?: number; family?: string; priority?: number }>>(
    FALLBACK_OPERATIONAL_MODELS
  );
  const [modelLogs, setModelLogs] = useState<{ pageNum: number; model: string; logs: string[] }[]>([]);



  // Dynamically load active registered Gemini models from live /api/models endpoint with Fallback Safe-Array Shield
  useEffect(() => {
    let isMounted = true;
    const fetchRegisteredModels = async () => {
      try {
        const res = await fetch('/api/models');
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : (Array.isArray(data.models) ? data.models : []);
          if (isMounted && list.length > 0) {
            setAvailableModels(list);
            setSelectedModel(prev => {
              const stillValid = list.some((m: any) => m.id === prev);
              if (stillValid) return prev;
              if (data.preferredModelId && list.some((m: any) => m.id === data.preferredModelId)) {
                return data.preferredModelId;
              }
              return list[0].id;
            });
          }
        } else {
          const altRes = await fetch('/api/gemini/models');
          if (altRes.ok) {
            const altData = await altRes.json();
            const altList = altData.activeModels || altData.models || [];
            if (isMounted && Array.isArray(altList) && altList.length > 0) {
              setAvailableModels(altList);
              setSelectedModel(prev => altList.some((m: any) => m.id === prev) ? prev : altList[0].id);
            }
          }
        }
      } catch (err) {
        console.warn('[AIRegisterOcrScan] Model sync failed, engaging Fallback Safe-Array Shield:', err);
        if (isMounted) {
          setAvailableModels(FALLBACK_OPERATIONAL_MODELS);
        }
      }
    };

    fetchRegisteredModels();

    const handleModelsUpdated = () => {
      fetchRegisteredModels();
    };

    window.addEventListener('gemini-models-updated', handleModelsUpdated);
    return () => {
      isMounted = false;
      window.removeEventListener('gemini-models-updated', handleModelsUpdated);
    };
  }, []);

  // Contextual 3-second auto-reset for bottom bar page approval status
  useEffect(() => {
    if (isPageApproved && approvedPageState && extractedPages.length > 0) {
      const timer = setTimeout(() => {
        setIsPageApproved(false);
        setApprovedPageState(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [isPageApproved, approvedPageState?.actionId, extractedPages.length]);

  // Compress and downscale uploaded camera/scanner images to ensure crisp OCR without massive payload sizes
  const compressAndPrepareImage = async (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const rawDataUrl = e.target?.result as string;
        if (!rawDataUrl) {
          resolve('');
          return;
        }

        const img = new Image();
        img.onload = () => {
          try {
            // Capping max dimension at 2200px retains full Hindi/English text sharpness
            // while compressing 15MB-25MB camera photos down to ~600KB-1.2MB JPEG
            const MAX_DIM = 2200;
            let width = img.width;
            let height = img.height;
            if (width > MAX_DIM || height > MAX_DIM) {
              if (width > height) {
                height = Math.round((height * MAX_DIM) / width);
                width = MAX_DIM;
              } else {
                width = Math.round((width * MAX_DIM) / height);
                height = MAX_DIM;
              }
            }

            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(img, 0, 0, width, height);
              const compressed = canvas.toDataURL('image/jpeg', 0.88);
              resolve(compressed);
              return;
            }
          } catch (err) {
            console.warn('Image canvas compression fallback:', err);
          }
          resolve(rawDataUrl);
        };
        img.onerror = () => resolve(rawDataUrl);
        img.src = rawDataUrl;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  // Resilient OCR API caller with Jittered Failover Shield (interceptor for HTTP 503/429/UNAVAILABLE, exponential backoff, model chain hot-swap)
  const callOcrScanApi = async (params: {
    image: string;
    mimeType: string;
    selectedModel: string;
    processingMode: string;
  }): Promise<any> => {
    // Dynamic model chain from live working AI Studio chat models
    const dynamicChain = (availableModels && availableModels.length > 0
      ? availableModels.map(m => m.id)
      : FALLBACK_OPERATIONAL_MODELS.map(m => m.id)
    ).filter(Boolean);

    const cleanRequestedModel = (params.selectedModel || dynamicChain[0] || 'gemini-4-neon')
      .replace(/^models\//i, '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-');

    const targetModelChain: string[] = [];
    if (params.processingMode === 'MANUAL' && cleanRequestedModel) {
      targetModelChain.push(cleanRequestedModel);
    } else if (cleanRequestedModel && dynamicChain.includes(cleanRequestedModel)) {
      targetModelChain.push(cleanRequestedModel);
      for (const m of dynamicChain) {
        if (!targetModelChain.includes(m)) targetModelChain.push(m);
      }
    } else if (cleanRequestedModel) {
      targetModelChain.push(cleanRequestedModel, ...dynamicChain);
    } else {
      targetModelChain.push(...dynamicChain);
    }

    let lastError: any = null;
    const failoverLogs: string[] = [];

    for (let modelIndex = 0; modelIndex < targetModelChain.length; modelIndex++) {
      const activeModelId = targetModelChain[modelIndex];
      const maxRetriesPerModel = 3;

      for (let retry = 0; retry < maxRetriesPerModel; retry++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 120000); // 120-second client timeout

        try {
          const response = await fetch('/api/ocr/scan-register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...params,
              selectedModel: activeModelId
            }),
            signal: controller.signal
          });
          clearTimeout(timeoutId);

          const data = await response.json().catch(() => ({}));
          const errMsg = String(data?.error || '');
          const isModelRetired = Boolean(data?.isModelRetired) || response.status === 404;

          if (isModelRetired) {
            console.warn(`[OCR Model Sync] Model ${activeModelId} is no longer working in AI Studio. Removing & switching...`);
            window.dispatchEvent(new Event('gemini-models-updated'));
            const msg = errMsg || `Model ${activeModelId} is no longer available`;
            failoverLogs.push(`${activeModelId}: ${msg}`);
            lastError = new Error(msg);
            break;
          }

          const isQuotaExhausted =
            response.status === 429 ||
            errMsg.includes('429') ||
            errMsg.includes('RESOURCE_EXHAUSTED') ||
            errMsg.includes('Quota exceeded') ||
            errMsg.includes('quota') ||
            errMsg.includes('Rate Limits') ||
            errMsg.includes('rate limit');

          const isTransientThreshold =
            isQuotaExhausted ||
            response.status === 503 ||
            errMsg.includes('503') ||
            errMsg.includes('UNAVAILABLE') ||
            errMsg.includes('Service Unavailable');

          if (!response.ok || isTransientThreshold || Boolean(errMsg)) {
            // Immediate hot-swap to next model on quota exhaustion
            if (isQuotaExhausted) {
              const nextModel = targetModelChain[modelIndex + 1];
              console.warn(
                `[OCR Failover Shield] Model ${activeModelId} quota exhausted (429 RESOURCE_EXHAUSTED). Hot-swapping immediately to next model in chain: ${nextModel || 'exhausted'}`
              );
              const msg = errMsg || `HTTP 429 Quota Exceeded on ${activeModelId}`;
              failoverLogs.push(`${activeModelId}: ${msg}`);
              lastError = new Error(msg);
              break; // Break retry loop on this exhausted model and test next model immediately
            }

            const baseDelay = retry === 0 ? 1500 : (retry === 1 ? 3000 : 4500);
            const jitter = (Math.random() * 0.4 - 0.2) * baseDelay;
            const delayMs = Math.max(800, Math.round(baseDelay + jitter));

            console.warn(
              `[OCR Network Interceptor] Dropped on ${activeModelId} (HTTP ${response.status} / Threshold). Executing Exponential Backoff with Jitter (${delayMs}ms) retry ${retry + 1}/${maxRetriesPerModel}...`
            );

            if (retry < maxRetriesPerModel - 1) {
              await new Promise(r => setTimeout(r, delayMs));
              continue;
            } else {
              const nextModel = targetModelChain[modelIndex + 1];
              console.warn(
                `[OCR Failover Shield] Retries exhausted on ${activeModelId}. Seamlessly hot-swapping to alternate model in chain: ${nextModel || 'exhausted'}`
              );
              const msg = errMsg || `HTTP ${response.status} on ${activeModelId}`;
              failoverLogs.push(`${activeModelId}: ${msg}`);
              lastError = new Error(msg);
              break;
            }
          }

          // Successful response
          if (failoverLogs.length > 0) {
            data.failoverLog = [...(Array.isArray(data.failoverLog) ? data.failoverLog : []), ...failoverLogs];
          }
          return data;
        } catch (err: any) {
          clearTimeout(timeoutId);
          lastError = err;

          const errStr = String(err.message || err);
          const isQuota =
            errStr.includes('429') ||
            errStr.includes('RESOURCE_EXHAUSTED') ||
            errStr.includes('quota') ||
            errStr.includes('rate limit');

          if (isQuota) {
            const nextModel = targetModelChain[modelIndex + 1];
            console.warn(
              `[OCR Failover Shield] Rate limit caught on ${activeModelId}. Hot-swapping immediately to: ${nextModel || 'exhausted'}`
            );
            failoverLogs.push(`${activeModelId}: ${errStr}`);
            break;
          }

          const baseDelay = retry === 0 ? 1500 : (retry === 1 ? 3000 : 4500);
          const jitter = (Math.random() * 0.4 - 0.2) * baseDelay;
          const delayMs = Math.max(800, Math.round(baseDelay + jitter));

          console.warn(
            `[OCR Failover Shield] Network error on ${activeModelId} (${errStr.slice(0, 80)}). Retrying with jitter (${delayMs}ms)...`
          );

          if (retry < maxRetriesPerModel - 1) {
            await new Promise(r => setTimeout(r, delayMs));
            continue;
          } else {
            const nextModel = targetModelChain[modelIndex + 1];
            console.warn(
              `[OCR Failover Shield] Retries exhausted on ${activeModelId} after drops. Hot-swapping to alternate model: ${nextModel || 'exhausted'}`
            );
            failoverLogs.push(`${activeModelId}: ${errStr}`);
            break;
          }
        }
      }
    }

    // Surface page-level failure cleanly so the failed page displays its Retry controls while other pages continue
    const finalErrorMessage = lastError?.message || 'AI analysis failed across available models. Please retry this page.';
    const finalErr: any = new Error(finalErrorMessage);
    finalErr.usedModelId = targetModelChain[targetModelChain.length - 1] || params.selectedModel;
    finalErr.failoverLog = failoverLogs.length > 0
      ? failoverLogs
      : [`Failover exhausted across chain (${targetModelChain.join(' -> ')}): ${finalErrorMessage}`];
    throw finalErr;
  };

  // Process uploaded files into page items
  const processUploadedFile = async (file: File): Promise<OCRPageItem[]> => {
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
        const pdf = await loadingTask.promise;
        const totalPages = pdf.numPages;
        const pages: OCRPageItem[] = [];

        for (let p = 1; p <= totalPages; p++) {
          setExtractingStatus(`Preparing page ${p}/${totalPages} of PDF "${file.name}"...`);
          const page = await pdf.getPage(p);
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          canvas.height = viewport.height;
          canvas.width = viewport.width;

          if (context) {
            await page.render({ canvasContext: context, viewport } as any).promise;
            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            pages.push({
              id: `pdf_${Date.now()}_${p}_${Math.random().toString(36).substring(2, 6)}`,
              fileName: file.name,
              pageNum: p,
              totalPages,
              previewUrl: dataUrl,
              base64: dataUrl,
              mimeType: 'image/jpeg',
              selected: true
            });
          }
        }
        return pages;
      } catch (err) {
        console.error('PDF rendering failed via pdfjs:', err);
        const base64 = await compressAndPrepareImage(file);
        return [{
          id: `file_${Date.now()}_1_${Math.random().toString(36).substring(2, 6)}`,
          fileName: file.name,
          pageNum: 1,
          totalPages: 1,
          previewUrl: base64,
          base64,
          mimeType: file.type || 'application/pdf',
          selected: true
        }];
      }
    } else {
      const base64 = await compressAndPrepareImage(file);
      return [{
        id: `img_${Date.now()}_1_${Math.random().toString(36).substring(2, 6)}`,
        fileName: file.name,
        pageNum: 1,
        totalPages: 1,
        previewUrl: base64,
        base64,
        mimeType: 'image/jpeg',
        selected: true
      }];
    }
  };

  // Handle File Selection (uploading a new file replaces any old uploaded files so only the new file is shown)
  const handleFileSelect = async (files: FileList | File[]) => {
    const validFiles = Array.from(files).filter(f => 
      f.type.startsWith('image/') || f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (validFiles.length === 0) {
      setScanError('Please upload a clear image (JPEG, PNG, WebP) or PDF file.');
      return;
    }

    setScanError(null);
    setSaveSuccessMessage(null);
    setIsPageApproved(false);
    setApprovedPageState(null);
    setModelLogs([]);
    setIsExtractingPages(true);
    setExtractingStatus('Analyzing file...');

    try {
      const newPageItems: OCRPageItem[] = [];
      for (const file of validFiles) {
        const pages = await processUploadedFile(file);
        newPageItems.push(...pages);
      }
      // Replace previous selection with ONLY the newly uploaded file(s) so old files never mix in
      setSelectedFiles(validFiles);
      setPageItems(newPageItems);
    } catch (err: any) {
      console.error('Page extraction failed:', err);
      setScanError('An error occurred while loading pages.');
    } finally {
      setIsExtractingPages(false);
      setExtractingStatus('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemovePage = (id: string) => {
    setPageItems(prev => prev.filter(p => p.id !== id));
  };

  const handleTogglePageSelect = (id: string) => {
    setPageItems(prev => prev.map(p => p.id === id ? { ...p, selected: !p.selected } : p));
  };

  const handleSelectAllPages = () => {
    setPageItems(prev => prev.map(p => ({ ...p, selected: true })));
  };

  const handleDeselectAllPages = () => {
    setPageItems(prev => prev.map(p => ({ ...p, selected: false })));
  };

  // Perform Single-Page "Analysis-Before-Extraction" AI OCR Scan with deep layout evaluation & validation
  const handleStartOCRScan = async () => {
    const selectedPages = pageItems.filter(p => p.selected);
    if (selectedPages.length === 0) {
      setScanError('Please select at least one page to scan.');
      return;
    }

    if (serverSyncTimerRef.current) {
      clearTimeout(serverSyncTimerRef.current);
      serverSyncTimerRef.current = null;
    }
    isScanningRef.current = true;
    setIsScanning(true);
    setScanError(null);
    suppressNextPushRef.current = true;
    latestExtractedPagesRef.current = [];
    setExtractedPages([]);
    setIsPageApproved(false);
    setApprovedPageState(null);
    allApprovedStudentsRef.current = [];
    setModelLogs([]);
    setActivePageIndex(0);
    setActiveRecordIndex(0);

    const results: OCRPageResult[] = [];
    const totalSelected = selectedPages.length;

    try {
      for (let i = 0; i < totalSelected; i++) {
        const pageObj = selectedPages[i];
        const pageNumDisplay = pageObj.pageNum || (i + 1);

        // Stage 1: Holistic visual and structural layout evaluation ("Analysis Stage")
        setScanProgress({
          step: `Analysis Stage: Performing deep layout evaluation & bounding box validation on Page ${pageNumDisplay} of ${totalSelected} (${pageObj.fileName})...`,
          percent: Math.round(((i * 2 + 1) / (totalSelected * 2)) * 100)
        });

        // Stage 2: High-fidelity character parsing & student record extraction upon validation ("Extraction Stage")
        setScanProgress({
          step: `Extraction Stage: High-fidelity character parsing & student record extraction on Page ${pageNumDisplay} of ${totalSelected}...`,
          percent: Math.round(((i * 2 + 2) / (totalSelected * 2)) * 100)
        });

        try {
          const data = await callOcrScanApi({
            image: pageObj.base64,
            mimeType: pageObj.mimeType,
            selectedModel,
            processingMode
          });

          if (data && data.usedModelId) {
            setModelLogs(prev => [
              ...prev.filter(l => l.pageNum !== pageObj.pageNum),
              {
                pageNum: pageObj.pageNum,
                model: data.usedModelId,
                logs: data.failoverLog || []
              }
            ]);
          }

          const pageStudentRecords: ExtractedStudent[] = [];
          if (data && Array.isArray(data.students)) {
            data.students.forEach((s: any, idx: number) => {
              if (!s || typeof s !== 'object') return;
              const rawLastYear = s.lastClassYear || s['Last Class Year'] || s['Year'] || s['Session'] || s['वर्ष'] || s['सत्र'] || '';
              const tempStudent: ExtractedStudent = {
                id: `ocr_${Date.now()}_p${pageObj.pageNum}_r${idx}_${Math.random().toString(36).substring(2, 6)}`,
                pageId: pageObj.id,
                pageNum: pageObj.pageNum,
                rollNumber: sanitizeField(s.rollNumber, 'Medium'),
                samagraId: sanitizeField(s.samagraId, 'Medium'),
                apaarId: sanitizeField(s.apaarId, 'Medium'),
                penNumber: sanitizeField(s.penNumber || s.penNo || s['PEN'] || s['PEN Number'] || s['PEN No'] || s['पेन'] || s['पेन नंबर'] || '', 'Medium'),
                studentName: sanitizeField(s.studentName, 'Medium'),
                dob: sanitizeField(s.dob, 'Medium'),
                gender: sanitizeField(s.gender, 'Medium'),
                religion: sanitizeField(s.religion, 'Medium'),
                caste: sanitizeField(s.caste, 'Medium'),
                subCaste: sanitizeField(s.subCaste, 'Medium'),
                fatherName: sanitizeField(s.fatherName, 'Medium'),
                motherName: sanitizeField(s.motherName, 'Medium'),
                mobile: sanitizeField(s.mobile, 'Medium'),
                admissionDate: sanitizeField(s.admissionDate, 'Medium'),
                tcIssueDate: sanitizeField(s.tcIssueDate, 'Medium'),
                className: sanitizeField(s.className || s['Class'] || s['कक्षा'] || '', 'Medium'),
                section: sanitizeField(s.section || s['Section'] || s['वर्ग'] || '', 'Medium'),
                lastClassStudy: sanitizeField(s.lastClassStudy || s['Last Class Studied'] || s['Last Class'] || s['पूर्व कक्षा'] || s['अंतिम कक्षा'] || s['अंतिम अध्ययनरत कक्षा'] || s['पूर्व अध्ययनरत कक्षा'] || '', 'Medium'),
                lastClassYear: isDittoMarker(rawLastYear) ? { value: String(rawLastYear).trim(), confidence: 'Low' } : sanitizeField(rawLastYear, 'Medium'),
                lastClassResult: sanitizeField(s.lastClassResult, 'Medium'),
                remarks: sanitizeField(s.remarks, 'Low')
              };
              // Pass isolated Aadhaar number solely as anti-contamination shield for APAAR ID validation
              if (s.aadhaarNumber || s.aadharNumber || s.aadhaar || s.aadhar || s.uid) {
                (tempStudent as any).aadhaarNumber = s.aadhaarNumber || s.aadharNumber || s.aadhaar || s.aadhar || s.uid;
              }

              normalizeAndValidateExtractedStudent(tempStudent);
              delete (tempStudent as any).aadhaarNumber;
              if (isStructurallyValidRecord(tempStudent)) {
                pageStudentRecords.push(tempStudent);
              }
            });
            applyPageClassAndSessionFallbacks(pageStudentRecords, currentExistingStudents);
          }

          results.push({
            pageId: pageObj.id,
            pageNum: pageObj.pageNum,
            totalPages: pageObj.totalPages,
            fileName: pageObj.fileName,
            previewUrl: pageObj.previewUrl,
            mimeType: pageObj.mimeType,
            isReviewed: false,
            isFreshUpload: true,
            records: pageStudentRecords,
            usedModel: data?.usedModelId || selectedModel,
            failoverLog: data?.failoverLog || []
          });
          // Pre-upload each scanned page image to server in background so even 99+ page scans sync instantaneously without payload limits!
          if (pageObj.id && pageObj.previewUrl && pageObj.previewUrl.startsWith('data:')) {
            void uploadOcrPageImagesBatch([{ pageId: pageObj.id, dataUrl: pageObj.previewUrl }]);
          }
        } catch (pageErr: any) {
          console.error(`Page ${pageObj.pageNum} scan failed:`, pageErr);
          results.push({
            pageId: pageObj.id,
            pageNum: pageObj.pageNum,
            totalPages: pageObj.totalPages,
            fileName: pageObj.fileName,
            previewUrl: pageObj.previewUrl,
            mimeType: pageObj.mimeType,
            isReviewed: false,
            isFreshUpload: true,
            records: [],
            error: pageErr.message || 'AI analysis failed for this page. You may retry.',
            usedModel: pageErr.usedModelId || selectedModel,
            failoverLog: Array.isArray(pageErr.failoverLog) && pageErr.failoverLog.length > 0
              ? pageErr.failoverLog
              : [pageErr.message || 'Unknown processing error']
          });
          if (pageObj.id && pageObj.previewUrl && pageObj.previewUrl.startsWith('data:')) {
            void uploadOcrPageImagesBatch([{ pageId: pageObj.id, dataUrl: pageObj.previewUrl }]);
          }
        }
      }

      const totalExtractedCount = results.reduce((acc, p) => acc + p.records.length, 0);
      const totalFailedCount = results.filter(p => p.error).length;

      if (totalExtractedCount === 0 && totalFailedCount === 0 && results.length === 0) {
        setScanError('No student records could be extracted from the selected pages. Please ensure pages are clear.');
      } else {
        // Protect freshly scanned pages in this active session so ONLY this newly uploaded file shows until approved
        freshlyScannedPageIdsRef.current = new Set(
          results.map(r => String(r.pageId || '').trim()).filter(Boolean)
        );
        // Keep only the newly scanned pages in pageItems (discard any old unselected items)
        setPageItems(selectedPages);
        latestExtractedPagesRef.current = results;
        suppressNextPushRef.current = true;
        setExtractedPages(results);
        setActivePageIndex(0);
        setActiveRecordIndex(0);
        // Immediately persist & force-sync entire scanned batch (chunked images + lightweight JSON) to server for instant Phone/Tablet visibility
        await saveOcrDraft(results, 0, 0, { forceImmediate: true, forceReplace: true });
      }
    } catch (err: any) {
      console.error('OCR scan failed:', err);
      setScanError(err.message || 'Error occurred during AI Register OCR scan. Please retry.');
    } finally {
      isScanningRef.current = false;
      setIsScanning(false);
    }
  };

  // Perform targeted retry for a single page with multi-stage Analysis-Before-Extraction sequence
  const handleRetrySinglePage = async (pageIdx: number) => {
    const pageObjResult = latestExtractedPagesRef.current[pageIdx] || extractedPages[pageIdx];
    if (!pageObjResult) return;

    // Find the original page item via O(1) in-memory key-value map, or match by pageNum/fileName,
    // or seamlessly reconstruct directly from persisted previewUrl after page reload/draft hydration
    const originalPageItem =
      pageItemsMap.get(pageObjResult.pageId) ||
      pageItems.find(p => p.id === pageObjResult.pageId) ||
      pageItems.find(p => p.pageNum === pageObjResult.pageNum && p.fileName === pageObjResult.fileName);

    let retryImage = originalPageItem?.base64 || originalPageItem?.previewUrl || pageObjResult.previewUrl || '';
    let retryMimeType = originalPageItem?.mimeType || pageObjResult.mimeType || 'image/jpeg';

    if (retryImage && retryImage.startsWith('data:')) {
      const mimeMatch = retryImage.match(/^data:([^;]+);base64,/i);
      if (mimeMatch && mimeMatch[1]) {
        retryMimeType = mimeMatch[1];
      }
    } else if (retryImage && (retryImage.startsWith('blob:') || retryImage.startsWith('http') || retryImage.startsWith('/'))) {
      try {
        const blobRes = await fetch(retryImage, { cache: 'no-store' });
        const blob = await blobRes.blob();
        if (blob.type) retryMimeType = blob.type;
        retryImage = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(blob);
        });
      } catch {
        retryImage = '';
      }
    }

    if (!retryImage) {
      notifyUser('Error', 'Original page details not found.', 'error');
      return;
    }

    const resolvedPageId = originalPageItem?.id || pageObjResult.pageId || `page_${pageObjResult.pageNum || pageIdx + 1}`;
    const resolvedPageNum = originalPageItem?.pageNum || pageObjResult.pageNum || pageIdx + 1;
    const resolvedFileName = originalPageItem?.fileName || pageObjResult.fileName || `Page ${resolvedPageNum}`;

    setIsScanning(true);
    setScanProgress({
      step: `Analysis Stage: Performing deep layout evaluation & bounding box validation on Page ${resolvedPageNum} (${resolvedFileName})...`,
      percent: 35
    });

    try {
      setScanProgress({
        step: `Extraction Stage: High-fidelity character parsing & handwritten isolation on Page ${resolvedPageNum}...`,
        percent: 75
      });

      const data = await callOcrScanApi({
        image: retryImage,
        mimeType: retryMimeType,
        selectedModel,
        processingMode
      });

      // Track model logs internally for visualization & troubleshooting
      if (data && data.usedModelId) {
        // Remove old logs for this page and append new one
        setModelLogs(prev => [
          ...prev.filter(l => l.pageNum !== resolvedPageNum),
          {
            pageNum: resolvedPageNum,
            model: data.usedModelId,
            logs: data.failoverLog || []
          }
        ]);
      }

      const pageStudentRecords: ExtractedStudent[] = [];

      if (data && Array.isArray(data.students)) {
        data.students.forEach((s: any, idx: number) => {
          if (!s || typeof s !== 'object') return;
          const rawLastYear = s.lastClassYear || s['Last Class Year'] || s['Year'] || s['Session'] || s['वर्ष'] || s['सत्र'] || '';
          const tempStudent: ExtractedStudent = {
            id: `ocr_${Date.now()}_retry_${idx}_${Math.random().toString(36).substring(2, 6)}`,
            pageId: resolvedPageId,
            pageNum: resolvedPageNum,
            rollNumber: sanitizeField(s.rollNumber, 'Medium'),
            samagraId: sanitizeField(s.samagraId, 'Medium'),
            apaarId: sanitizeField(s.apaarId, 'Medium'),
            penNumber: sanitizeField(s.penNumber || s.penNo || s['PEN'] || s['PEN Number'] || s['PEN No'] || s['पेन'] || s['पेन नंबर'] || '', 'Medium'),
            studentName: sanitizeField(s.studentName, 'Medium'),
            dob: sanitizeField(s.dob, 'Medium'),
            gender: sanitizeField(s.gender, 'Medium'),
            religion: sanitizeField(s.religion, 'Medium'),
            caste: sanitizeField(s.caste, 'Medium'),
            subCaste: sanitizeField(s.subCaste, 'Medium'),
            fatherName: sanitizeField(s.fatherName, 'Medium'),
            motherName: sanitizeField(s.motherName, 'Medium'),
            mobile: sanitizeField(s.mobile, 'Medium'),
            admissionDate: sanitizeField(s.admissionDate, 'Medium'),
            tcIssueDate: sanitizeField(s.tcIssueDate, 'Medium'),
            className: sanitizeField(s.className || s['Class'] || s['कक्षा'] || '', 'Medium'),
            section: sanitizeField(s.section || s['Section'] || s['वर्ग'] || '', 'Medium'),
            lastClassStudy: sanitizeField(s.lastClassStudy || s['Last Class Studied'] || s['Last Class'] || s['पूर्व कक्षा'] || s['अंतिम कक्षा'] || s['अंतिम अध्ययनरत कक्षा'] || s['पूर्व अध्ययनरत कक्षा'] || '', 'Medium'),
            lastClassYear: isDittoMarker(rawLastYear) ? { value: String(rawLastYear).trim(), confidence: 'Low' } : sanitizeField(rawLastYear, 'Medium'),
            lastClassResult: sanitizeField(s.lastClassResult, 'Medium'),
            remarks: sanitizeField(s.remarks, 'Low')
          };
          if (s.aadhaarNumber || s.aadharNumber || s.aadhaar || s.aadhar || s.uid) {
            (tempStudent as any).aadhaarNumber = s.aadhaarNumber || s.aadharNumber || s.aadhaar || s.aadhar || s.uid;
          }

          normalizeAndValidateExtractedStudent(tempStudent);
          delete (tempStudent as any).aadhaarNumber;
          if (isStructurallyValidRecord(tempStudent)) {
            pageStudentRecords.push(tempStudent);
          }
        });
        applyPageClassAndSessionFallbacks(pageStudentRecords, currentExistingStudents);
      }

      // Update extractedPages state for only this index
      setExtractedPages(prev => {
        const copy = [...prev];
        copy[pageIdx] = {
          ...copy[pageIdx],
          isReviewed: false,
          error: undefined, // Clear the error
          records: pageStudentRecords,
          usedModel: data?.usedModelId,
          failoverLog: data?.failoverLog
        };
        return copy;
      });
      setActiveRecordIndex(0);

      notifyUser('Success', `Page ${pageObjResult.pageNum} re-analyzed successfully!`, 'info');
    } catch (err: any) {
      console.error('Retry single page failed:', err);
      
      // Update the page results to record the retry failure
      setExtractedPages(prev => {
        const copy = [...prev];
        copy[pageIdx] = {
          ...copy[pageIdx],
          isReviewed: false,
          error: err.message || 'Retry failed.',
          records: [],
          usedModel: err.usedModelId || selectedModel,
          failoverLog: Array.isArray(err.failoverLog) && err.failoverLog.length > 0
            ? err.failoverLog
            : [err.message || 'Exception during retry']
        };
        return copy;
      });

      notifyUser('Error', err.message || 'Retry failed.', 'error');
    } finally {
      setIsScanning(false);
    }
  };

  const sanitizeField = (raw: any, defaultConf: 'High' | 'Medium' | 'Low' | 'Derived'): ExtractedField => {
    if (!raw) return { value: '', confidence: 'Low' };
    let val = '';
    let conf = defaultConf;
    let notes = '';

    if (typeof raw === 'string') {
      val = raw.trim();
    } else if (typeof raw === 'object') {
      val = (raw.value || '').toString().trim();
      if (raw.confidence) conf = raw.confidence;
      if (raw.notes) notes = raw.notes;
    }

    // Strip out blank/dummy placeholders (dashes, nil, null, etc.)
    val = cleanBlankOrDummy(val);

    return { value: val, confidence: conf, notes };
  };

  // Direct atomic field update handler (eliminates double-debounce & RAF cancellation race conditions)
  const activePageIndexRef = useRef<number>(activePageIndex);
  activePageIndexRef.current = activePageIndex;
  const activeRecordIndexRef = useRef<number>(activeRecordIndex);
  activeRecordIndexRef.current = activeRecordIndex;

  const handleUpdateFieldValue = React.useCallback((fieldKey: keyof ExtractedStudent, newValue: string, targetRecordId?: string) => {
    let formattedVal = newValue;
    if (fieldKey === 'samagraId') {
      formattedVal = formatSamagraId(newValue);
    } else if (fieldKey === 'apaarId') {
      formattedVal = formatApaarId(newValue);
    } else if (fieldKey === 'penNumber') {
      formattedVal = formatPenNumber(newValue);
    } else if (fieldKey === 'gender') {
      formattedVal = canonicalizeGender(newValue) || newValue;
    }

    const applyToPages = (prev: OCRPageResult[]): OCRPageResult[] => {
      const updatedPages = [...prev];
      let pIdx = activePageIndexRef.current;
      let rIdx = activeRecordIndexRef.current;

      if (targetRecordId) {
        let found = false;
        for (let pi = 0; pi < updatedPages.length; pi++) {
          const recs = updatedPages[pi]?.records || [];
          const ri = recs.findIndex(r => r.id === targetRecordId);
          if (ri !== -1) {
            pIdx = pi;
            rIdx = ri;
            found = true;
            break;
          }
        }
        if (!found) return prev;
      }

      if (!updatedPages[pIdx]) return prev;
      const currentPage = { ...updatedPages[pIdx] };
      const updatedRecords = [...currentPage.records];
      if (!updatedRecords[rIdx]) return prev;

      const rec = { ...updatedRecords[rIdx] };
      const currentField = rec[fieldKey] as ExtractedField;
      (rec as any)[fieldKey] = {
        ...(currentField && typeof currentField === 'object' ? currentField : {}),
        value: formattedVal,
        confidence: 'High'
      };

      updatedRecords[rIdx] = rec;
      currentPage.records = updatedRecords;
      updatedPages[pIdx] = currentPage;
      return updatedPages;
    };

    // Update synchronous ref immediately so blur+click approvals never read stale state
    const nextPages = applyToPages(latestExtractedPagesRef.current);
    latestExtractedPagesRef.current = nextPages;
    setExtractedPages(nextPages);
  }, []);

  // Approve current page review: saves this page's student records directly to Scholar Register,
  // permanently clears it from pending review, upload selection, local IndexedDB & server draft,
  // and loads the next available pending page.
  const handleApproveCurrentPage = async () => {
    if (isSaving || isSavingRef.current) return;
    const pageToApprove = latestExtractedPagesRef.current[activePageIndex] || extractedPages[activePageIndex];
    if (!pageToApprove) return;

    isSavingRef.current = true;
    setIsSaving(true);
    setScanError(null);

    if (serverSyncTimerRef.current) {
      clearTimeout(serverSyncTimerRef.current);
      serverSyncTimerRef.current = null;
    }

    try {
      const recordsToProcess = pageToApprove.records || [];
      const getVal = (f: any): string => {
        if (f === null || f === undefined) return '';
        if (typeof f === 'object' && 'value' in f) return String(f.value || '').trim();
        return String(f || '').trim();
      };

      const validatedRecords: { studentData: Student; cleanScholar: string; numScholar: number | null }[] = [];
      const fallbackSession = getLastEntrySession(currentExistingStudents);
      const nowTs = Date.now();

      for (const rec of recordsToProcess) {
        const rawStudentName = normalizeHindiText(getVal(rec.studentName));
        const cleanScholar = cleanIdValue(getVal(rec.rollNumber));

        if (
          rawStudentName.toLowerCase().includes("dummy") ||
          rawStudentName.toLowerCase().includes("ghost") ||
          cleanScholar === '---' ||
          cleanScholar === '--' ||
          cleanScholar === '-' ||
          cleanScholar === '#---' ||
          cleanScholar === '#--' ||
          cleanScholar === '#-'
        ) {
          continue;
        }

        if (!rawStudentName && !cleanScholar) {
          continue;
        }

        const numScholar = extractNumericScholarNo(cleanScholar);
        const normAdmissionDate = normalizeOcrDate(getVal(rec.admissionDate));
        const normTcIssueDate = normalizeOcrDate(getVal(rec.tcIssueDate));
        const normDob = normalizeOcrDate(getVal(rec.dob));
        const finalLastClassYear = normalizeLastClassYear(getVal(rec.lastClassYear)) || fallbackSession || (normTcIssueDate ? deriveLastClassYear(normTcIssueDate) : '');
        const cleanedCasteObj = validateAndCleanCasteFields(getVal(rec.caste), getVal(rec.subCaste));

        const rollVal = (cleanScholar || getVal(rec.rollNumber)).trim();
        const resolvedClassVal = resolveHandwrittenClassOverwrite(getVal(rec.className)) || normalizeClassName(getVal(rec.className));
        const studentData: Student = {
          studentName: rawStudentName || (cleanScholar ? ("\u091B\u093E\u0924\u094D\u0930 (Scholar " + cleanScholar + ")") : "\u091B\u093E\u0924\u094D\u0930"),
          fatherName: normalizeHindiText(getVal(rec.fatherName)),
          motherName: normalizeHindiText(getVal(rec.motherName)),
          admissionDate: normAdmissionDate,
          className: resolvedClassVal || "9 \u0935\u0940",
          section: getVal(rec.section) ? getVal(rec.section).toUpperCase() : 'A',
          rollNumber: rollVal,
          scholarNo: rollVal,
          dob: normDob,
          gender: normalizeGender(getVal(rec.gender)) || 'Male',
          mobile: getVal(rec.mobile),
          address: '',
          tcIssueDate: normTcIssueDate,
          samagraId: cleanIdValue(getVal(rec.samagraId)),
          penNumber: cleanIdValue(getVal(rec.penNumber)),
          apaarId: cleanIdValue(getVal(rec.apaarId)),
          religion: normalizeReligion(getVal(rec.religion)),
          caste: normalizeCategoryValue(cleanedCasteObj.caste),
          subCaste: normalizeHindiText(cleanedCasteObj.subCaste || ''),
          lastClassStudy: cleanLastClassStudy(getVal(rec.lastClassStudy)),
          lastClassYear: finalLastClassYear,
          lastClassResult: normalizeLastClassResult(getVal(rec.lastClassResult)) || "\u0909\u0924\u094D\u0924\u0940\u0930\u094D\u0923 (Passed)",
          remarks: normalizeHindiText(getVal(rec.remarks)),
          isDeleted: false,
          createdAt: nowTs,
          updatedAt: nowTs
        } as Student;

        validatedRecords.push({ studentData, cleanScholar, numScholar });
      }

      // Zero-record shield: Prevent false green success if no students exist to approve
      if (validatedRecords.length === 0) {
        isSavingRef.current = false;
        setIsSaving(false);
        notifyUser("Warning", "Page " + (pageToApprove.pageNum || (activePageIndex + 1)) + ": No valid student records found to approve on this page.", "warning");
        return;
      }

      const savedStudentsList: Student[] = [];

      // Fast batched local atomic IndexedDB transaction to commit current page within milliseconds
      await db.transaction('rw', db.students, async () => {
        const allLocal = await db.students.toArray();
        const activeByScholar = new Map<string, Student>();
        const staleRowsByScholar = new Map<string, number[]>();

        for (const row of allLocal) {
          if (!row) continue;
          const rowScholar = cleanIdValue(row.rollNumber || (row as any).scholarNo || row.generatedTcDetails?.scholarNo);
          if (!rowScholar) continue;
          if (row.isDeleted || isGhostOrDummyStudentRecord(row)) {
            if (row.id !== undefined) {
              const arr = staleRowsByScholar.get(rowScholar) || [];
              arr.push(row.id as number);
              staleRowsByScholar.set(rowScholar, arr);
            }
            continue;
          }
          if (!activeByScholar.has(rowScholar)) {
            activeByScholar.set(rowScholar, row);
          }
        }

        const allStaleIdsToDelete: number[] = [];
        const studentsToUpdateMap = new Map<number, Student>();
        const studentsToAdd: Array<{ studentData: Student; cleanScholar: string }> = [];
        const pendingAddByScholar = new Map<string, number>();

        const mergeKeepExistingNonEmpty = (base: Student, incoming: Student): Student => {
          const merged: Student = {
            ...base,
            ...incoming,
            isDeleted: false,
            createdAt: base.createdAt || incoming.createdAt,
            updatedAt: nowTs
          };
          if (base.id !== undefined) {
            merged.id = base.id;
          } else {
            delete (merged as any).id;
          }
          for (const key of Object.keys(incoming) as (keyof Student)[]) {
            const val = incoming[key];
            const oldVal = (base as any)[key];
            if ((val === '' || val === undefined || val === null) && oldVal !== '' && oldVal !== undefined && oldVal !== null) {
              (merged as any)[key] = oldVal;
            }
          }
          merged.isDeleted = false;
          (merged as any).scholarNo = merged.rollNumber;
          return merged;
        };

        for (const item of validatedRecords) {
          const { studentData, cleanScholar, numScholar } = item;

          // Collect any stale soft-deleted / ghost rows for this scholar number so re-entry stays active & visible
          if (cleanScholar) {
            removePendingDeletedKeysForScholar(cleanScholar);
            const staleIds = staleRowsByScholar.get(cleanScholar);
            if (staleIds && staleIds.length > 0) {
              allStaleIdsToDelete.push(...staleIds);
              staleRowsByScholar.delete(cleanScholar);
            }
          }

          // Duplicate check strictly by active effective Scholar No. ONLY (never by Samagra ID, Student Name, or stale fields)
          const existingStudent = cleanScholar ? activeByScholar.get(cleanScholar) : undefined;

          if (existingStudent) {
            const updatedStudent = mergeKeepExistingNonEmpty(existingStudent, studentData);
            if (cleanScholar) activeByScholar.set(cleanScholar, updatedStudent);
            if (updatedStudent.id !== undefined) {
              studentsToUpdateMap.set(Number(updatedStudent.id), updatedStudent);
            }
          } else if (cleanScholar && pendingAddByScholar.has(cleanScholar)) {
            const addIdx = pendingAddByScholar.get(cleanScholar)!;
            studentsToAdd[addIdx].studentData = mergeKeepExistingNonEmpty(studentsToAdd[addIdx].studentData, studentData);
          } else {
            const addIdx = studentsToAdd.length;
            studentsToAdd.push({ studentData, cleanScholar });
            if (cleanScholar) pendingAddByScholar.set(cleanScholar, addIdx);
          }

          if (cleanScholar) {
            scholarIndexRef.current.set.add(cleanScholar);
            const token = `scholar_${cleanScholar}_id_${existingStudent?.id || studentData.id || 'new_' + Math.random().toString(36).substring(2, 7)}`;
            scholarIndexRef.current.tokens.add(token);
            if (studentData.studentName) {
              scholarIndexRef.current.names.set(cleanScholar, studentData.studentName);
            }
            if (numScholar !== null) {
              scholarIndexRef.current.numMap.set(numScholar, studentData.studentName || cleanScholar);
            }
          }
        }

        if (allStaleIdsToDelete.length > 0) {
          await db.students.bulkDelete(allStaleIdsToDelete);
        }
        const studentsToUpdate = Array.from(studentsToUpdateMap.values());
        if (studentsToUpdate.length > 0) {
          await db.students.bulkPut(studentsToUpdate);
          savedStudentsList.push(...studentsToUpdate);
        }
        if (studentsToAdd.length > 0) {
          const newIds = await db.students.bulkAdd(
            studentsToAdd.map(entry => entry.studentData),
            { allKeys: true }
          );
          for (let i = 0; i < studentsToAdd.length; i++) {
            const savedNewStudent: Student = {
              ...studentsToAdd[i].studentData,
              id: Number(newIds[i]),
              isDeleted: false
            };
            savedStudentsList.push(savedNewStudent);
          }
        }
      });

      const approvedPageNum = pageToApprove.pageNum || (activePageIndex + 1);
      const approvedPageId = String(pageToApprove.pageId || '').trim();

      // Mark pending push BEFORE firing non-blocking cloud/server sync so data is 100% protected even on network drop or rapid approvals
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('sms_app_pending_push', 'true');
        localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
      }
      for (const savedStu of savedStudentsList) {
        const key = cleanIdValue(savedStu.rollNumber || (savedStu as any).scholarNo) || `id_${savedStu.id}`;
        unconfirmedApprovedStudentsRef.current.set(key, savedStu);
      }
      dbPushGenerationRef.current += 1;
      flushBackgroundDatabasePush();

      // Permanently record approved pageId and remove it from BOTH review queue & Step 1 upload selection
      if (approvedPageId) {
        freshlyScannedPageIdsRef.current.delete(approvedPageId);
        rememberApprovedPageIds([approvedPageId]);
      }

      const currentPagesSnapshot = latestExtractedPagesRef.current.length > 0
        ? latestExtractedPagesRef.current
        : extractedPages;
      const nextPages = filterOutApprovedPages(
        currentPagesSnapshot.filter((pg, idx) => {
          if (approvedPageId && pg.pageId) {
            return String(pg.pageId) !== approvedPageId;
          }
          return idx !== activePageIndex;
        }),
        approvedPageId ? [approvedPageId] : []
      );
      const nextPageIdx = nextPages.length === 0
        ? 0
        : (activePageIndex >= nextPages.length ? nextPages.length - 1 : activePageIndex);

      latestExtractedPagesRef.current = nextPages;
      suppressNextPushRef.current = true;
      setExtractedPages(nextPages);
      setActivePageIndex(nextPageIdx);
      setActiveRecordIndex(0);

      // Also clear the approved page from Step 1 pageItems (and clear all upload state once 0 pages remain)
      if (nextPages.length === 0) {
        freshlyScannedPageIdsRef.current.clear();
        setPageItems([]);
        setSelectedFiles([]);
      } else {
        setPageItems(prev => prev.filter(item => {
          if (approvedPageId && item.id === approvedPageId) return false;
          if (item.fileName === pageToApprove.fileName && item.pageNum === pageToApprove.pageNum) return false;
          return true;
        }));
      }

      // Persist local IndexedDB draft immediately (<20ms) and sync OCR draft to server in serialized background queue
      // (isPushingDraftRef stays true during background push so SSE/polling cannot restore the approved page)
      await saveOcrDraft(nextPages, nextPageIdx, 0, {
        forceImmediate: true,
        forceReplace: true,
        backgroundServerPush: true,
        approvedPageIds: approvedPageId ? [approvedPageId] : [],
        explicitlyClearedOverride: nextPages.length === 0
      });

      const uniqueActionId = `page-action-${approvedPageNum}-${Date.now()}`;
      setApprovedPageState({
        pageNum: approvedPageNum,
        actionId: uniqueActionId,
        timestamp: Date.now()
      });
      setIsPageApproved(true);

      allApprovedStudentsRef.current.push(...savedStudentsList);
      setCurrentExistingStudents(prev => [...prev, ...savedStudentsList]);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('database_synced', { detail: { count: savedStudentsList.length } }));
      }

      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      if (window.getSelection) {
        try {
          window.getSelection()?.removeAllRanges();
        } catch (e) {}
      }

      notifyUser('Success', `Page ${approvedPageNum} approved & permanently saved to database (${savedStudentsList.length} records saved).`, 'success');

      if (nextPages.length === 0) {
        setSaveSuccessMessage(`All pages successfully approved and saved to Scholar Register! (Total ${allApprovedStudentsRef.current.length} records saved).`);
        const finalStudents = [...allApprovedStudentsRef.current];
        setTimeout(() => {
          onSuccess(finalStudents);
        }, 400);
      }

      if (savedStudentsList.length > 0) {
        const curCounter = getChangeCounter() + 1;
        localStorage.setItem('student_sms_change_counter', curCounter.toString());

        addAuditLog({
          action: 'Import',
          module: 'AI Register OCR Scan',
          source: 'Register Image Scan',
          details: `Approved & saved page ${approvedPageNum} (${pageToApprove.fileName}): Saved ${savedStudentsList.length} student record(s) directly to Scholar Register.`
        }).catch(err => console.warn('[Audit Log] Non-blocking warning:', err));
      }
    } catch (err: any) {
      console.error('Failed to approve and save OCR page:', err);
      setScanError(err.message || 'Error occurred while saving page records.');
      notifyUser('Error', err.message || 'Failed to approve and save page.', 'error');
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };
  // Manual Cross-Check (Doubt / Already Done in DB) & Single/Multiple Page Clear Controls
  const [selectedClearPageIds, setSelectedClearPageIds] = useState<string[]>([]);
  const [isMultiClearMode, setIsMultiClearMode] = useState<boolean>(false);
  const [showCrossCheckPanel, setShowCrossCheckPanel] = useState<boolean>(true);
  const [confirmClearTarget, setConfirmClearTarget] = useState<{ pageIds: string[]; label: string } | null>(null);

  const getPageAuditKey = (pg: OCRPageResult, fallbackIdx: number): string =>
    String(pg?.pageId || `page_${pg?.pageNum || fallbackIdx + 1}`).trim();

  const pageDbAuditMap = useMemo<Map<string, OcrPageDbAuditResult>>(() => {
    return analyzeOcrPagesAgainstStudents(extractedPages, currentExistingStudents);
  }, [extractedPages, currentExistingStudents]);

  const flaggedCrossCheckPages = useMemo(() => {
    const items: Array<{ page: OCRPageResult; pageIndex: number; pageKey: string; audit: OcrPageDbAuditResult }> = [];
    for (let i = 0; i < extractedPages.length; i++) {
      const pg = extractedPages[i];
      const pageKey = getPageAuditKey(pg, i);
      const audit = pageDbAuditMap.get(pageKey);
      if (audit && (audit.status === 'doubt_check' || audit.status === 'exact_done')) {
        items.push({ page: pg, pageIndex: i, pageKey, audit });
      }
    }
    return items;
  }, [extractedPages, pageDbAuditMap]);

  // Keep selectedClearPageIds pruned to only currently existing pages
  useEffect(() => {
    const validKeys = new Set(extractedPages.map((pg, idx) => getPageAuditKey(pg, idx)));
    setSelectedClearPageIds((prev) => {
      const next = prev.filter((id) => validKeys.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [extractedPages]);

  const toggleClearPageSelection = (pageKey: string) => {
    setSelectedClearPageIds((prev) =>
      prev.includes(pageKey) ? prev.filter((id) => id !== pageKey) : [...prev, pageKey]
    );
  };

  const handleClearSpecificPages = async (targetPageIds: string[]) => {
    const cleanTargetSet = new Set(targetPageIds.map((id) => String(id || '').trim()).filter(Boolean));
    if (cleanTargetSet.size === 0) return;

    if (serverSyncTimerRef.current) {
      clearTimeout(serverSyncTimerRef.current);
      serverSyncTimerRef.current = null;
    }

    const currentSnapshot = latestExtractedPagesRef.current.length > 0
      ? latestExtractedPagesRef.current
      : extractedPages;

    const removedPages: OCRPageResult[] = [];
    const remainingPages: OCRPageResult[] = [];
    const realRemovedIds: string[] = [];

    currentSnapshot.forEach((pg, idx) => {
      const key = getPageAuditKey(pg, idx);
      const pid = String(pg.pageId || '').trim();
      if (cleanTargetSet.has(key) || (pid && cleanTargetSet.has(pid))) {
        removedPages.push(pg);
        if (pid) {
          realRemovedIds.push(pid);
          freshlyScannedPageIdsRef.current.delete(pid);
        }
      } else {
        remainingPages.push(pg);
      }
    });

    if (removedPages.length === 0) {
      setConfirmClearTarget(null);
      return;
    }

    if (realRemovedIds.length > 0) {
      rememberApprovedPageIds(realRemovedIds);
    }

    const nextPageIdx = remainingPages.length === 0
      ? 0
      : Math.min(activePageIndexRef.current, remainingPages.length - 1);

    setIsPageApproved(false);
    setApprovedPageState(null);
    latestExtractedPagesRef.current = remainingPages;
    suppressNextPushRef.current = true;
    setExtractedPages(remainingPages);
    setActivePageIndex(nextPageIdx);
    setActiveRecordIndex(0);
    setSelectedClearPageIds((prev) => prev.filter((id) => !cleanTargetSet.has(id)));
    setConfirmClearTarget(null);

    if (remainingPages.length === 0) {
      freshlyScannedPageIdsRef.current.clear();
      setIsMultiClearMode(false);
      setPageItems([]);
      setSelectedFiles([]);
    } else {
      const removedFilePageKeys = new Set(removedPages.map((rp) => `${rp.fileName}::${rp.pageNum}`));
      setPageItems((prev) =>
        prev.filter((item) => {
          if (item.id && cleanTargetSet.has(String(item.id).trim())) return false;
          if (removedFilePageKeys.has(`${item.fileName}::${item.pageNum}`)) return false;
          return true;
        })
      );
    }

    await saveOcrDraft(remainingPages, nextPageIdx, 0, {
      forceImmediate: true,
      forceReplace: true,
      backgroundServerPush: true,
      approvedPageIds: realRemovedIds,
      explicitlyClearedOverride: remainingPages.length === 0
    });

    const clearedPageNums = removedPages.map((p) => p.pageNum).filter(Boolean);
    const labelStr =
      removedPages.length === 1
        ? `Page ${clearedPageNums[0] || ''} cleared from OCR review queue.`
        : `${removedPages.length} pages cleared from OCR review queue.`;
    notifyUser('Pages Cleared', labelStr, 'info');
  };

  const selectedCount = pageItems.filter(p => p.selected).length;
  const currentPageResult = extractedPages[activePageIndex];
  const currentRecord = currentPageResult?.records[activeRecordIndex];
  const currentPageKey = currentPageResult ? getPageAuditKey(currentPageResult, activePageIndex) : '';
  const currentPageAudit = currentPageKey ? pageDbAuditMap.get(currentPageKey) : undefined;

  return (
    <div className="w-full max-w-7xl mx-auto space-y-4 sm:space-y-5">
      {/* Top Banner Header */}
      <div className={`p-4 sm:p-5 rounded-2xl bg-gradient-to-r ${c.gradient} text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-3`}>
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <AIRegisterOcrVector className="w-10 h-10 shrink-0 drop-shadow-md" />
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">AI Register OCR Scan</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-bold uppercase tracking-wider backdrop-blur-md">
              Smart Register Scan
            </span>
          </div>
          <p className="text-xs sm:text-sm opacity-90 leading-relaxed max-w-3xl">
            Upload scholar register photos or multi-page PDFs. Select specific pages to scan and review extracted student records with AI assistance.
          </p>
        </div>

        {onCancel && (
          <button
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-all border border-white/20 flex items-center justify-center gap-1.5 self-start md:self-auto cursor-pointer"
          >
            <X className="w-4 h-4" /> Close
          </button>
        )}
      </div>

      {/* Success Banner */}
      {saveSuccessMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-center gap-3 animate-fade-in shadow-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-bold text-xs sm:text-sm">{saveSuccessMessage}</span>
        </div>
      )}

      {/* Error Message */}
      {scanError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-start gap-3 shadow-sm">
          <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm font-medium">
            <span className="font-bold block mb-0.5">Scan Error:</span>
            {scanError}
          </div>
        </div>
      )}

      {/* STEP 1: Upload Register Pages & Manual Page Selection */}
      {extractedPages.length === 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Upload Dropzone and Page Review Grid */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Upload className={`w-4 h-4 ${c.text}`} />
                Upload Register Pages (PDF / Image)
              </h3>
              <span className="text-xs text-slate-500 font-medium">Supported: JPG, PNG, PDF</span>
            </div>

            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                if (e.dataTransfer.files) handleFileSelect(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-all ${
                isDragOver 
                  ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30' 
                  : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 bg-slate-50/50 dark:bg-slate-800/30'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => e.target.files && handleFileSelect(e.target.files)}
              />

              <AIRegisterOcrVector className="w-14 h-14 mx-auto mb-2.5 drop-shadow-sm" />

              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                Drag and drop register page files here or click to browse
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                PDF pages are automatically extracted individually so you can choose which pages to scan.
              </p>
            </div>

            {/* Page Extraction Loader */}
            {isExtractingPages && (
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200 flex items-center justify-center gap-3">
                <RefreshCw className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-bold">{extractingStatus || 'Extracting pages...'}</span>
              </div>
            )}

            {/* Selected Pages Review Grid */}
            {pageItems.length > 0 && (
              <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div>
                    <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider block">
                      Page Selection:
                    </span>
                    <span className="text-xs text-slate-500 font-medium">
                      {selectedCount} of {pageItems.length} pages selected. Checked pages will be processed by AI.
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAllPages}
                      className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 dark:hover:bg-blue-900 text-xs font-bold transition-all border border-blue-200 dark:border-blue-800"
                    >
                      ✓ Select All
                    </button>
                    <button
                      type="button"
                      onClick={handleDeselectAllPages}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 text-xs font-bold transition-all border border-slate-300 dark:border-slate-700"
                    >
                      ✕ Deselect All
                    </button>
                    <button
                      type="button"
                      onClick={() => { setPageItems([]); setSelectedFiles([]); }}
                      className="px-2.5 py-1.5 rounded-lg text-rose-600 hover:text-rose-700 dark:text-rose-400 text-xs font-bold transition-all"
                      title="Clear all pages"
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                {/* Page Items Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 max-h-[420px] overflow-y-auto p-1 thin-glowing-scrollbar">
                  {pageItems.map((item) => (
                    <div
                      key={item.id}
                      className={`relative group rounded-xl overflow-hidden border-2 transition-all bg-white dark:bg-slate-800 shadow-sm flex flex-col ${
                        item.selected 
                          ? 'border-blue-600 dark:border-blue-500 ring-2 ring-blue-500/20' 
                          : 'border-slate-200 dark:border-slate-700 opacity-60 hover:opacity-100'
                      }`}
                    >
                      {/* Card Header Checkbox */}
                      <div className="p-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                        <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={() => handleTogglePageSelect(item.id)}
                            className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <span>
                            {item.totalPages > 1 ? `Page ${item.pageNum}/${item.totalPages}` : `Page ${item.pageNum}`}
                          </span>
                        </label>

                        <button
                          type="button"
                          onClick={() => handleRemovePage(item.id)}
                          className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors"
                          title="Remove Page"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Thumbnail Preview */}
                      <div
                        onClick={() => handleTogglePageSelect(item.id)}
                        className="relative h-32 bg-slate-100 dark:bg-slate-950 flex items-center justify-center cursor-pointer overflow-hidden group/img"
                      >
                        {item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={`${item.fileName} page ${item.pageNum}`}
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <FileText className="w-10 h-10 text-slate-400" />
                        )}

                        {/* Hover Zoom Preview Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setModalPreviewImage(item);
                          }}
                          className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-slate-900/80 text-white hover:bg-slate-900 transition-opacity opacity-0 group-hover/img:opacity-100 shadow-md"
                          title="View Enlarged"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Footer Details */}
                      <div className="p-1 text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate text-center bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800">
                        {item.fileName}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Gemini Model & Processing Mode Selection */}
            {pageItems.length > 0 && (
              <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500 animate-pulse" />
                    AI Model Settings (Gemini)
                  </span>
                  {processingMode === 'AUTO' && (
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                      Auto Dynamic Routing Active
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Processing Mode */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                      Processing Mode
                    </label>
                    <select
                      id="processing-mode-select"
                      value={processingMode}
                      onChange={(e) => setProcessingMode(e.target.value as 'AUTO' | 'MANUAL')}
                      disabled={isScanning}
                      className="w-full text-xs font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg py-2 px-3 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <option value="AUTO">AUTO (Automatic Failover)</option>
                      <option value="MANUAL">MANUAL (Manual Selection)</option>
                    </select>
                  </div>

                  {/* Gemini Model */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                      AI Model
                    </label>
                    {processingMode === 'AUTO' ? (
                      <div className="w-full text-xs font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg py-2 px-3 text-slate-500 flex items-center justify-between cursor-not-allowed select-none">
                        <span>[ Dynamic Auto Routing ]</span>
                        <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded font-extrabold">AUTO</span>
                      </div>
                    ) : (
                      <ModelSelector
                        id="gemini-model-select"
                        value={selectedModel}
                        onChange={(val) => setSelectedModel(val)}
                        disabled={isScanning}
                        className="w-full text-xs font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg py-2 px-3 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50"
                      />
                    )}
                  </div>
                </div>

                {/* Info Text */}
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {processingMode === 'AUTO' 
                    ? "In AUTO mode, if an AI quota limit (429) or server error occurs, the system automatically fails over to the next best available model without interrupting your scan."
                    : "In MANUAL mode, only your selected model is used. If an error occurs, you will receive details to switch models and retry."}
                </p>

                {/* Display Dynamic Failover Log inside Step 1 scanning stage */}
                {modelLogs.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 space-y-1.5 text-[10px]">
                    <span className="font-bold text-slate-700 dark:text-slate-300 block">Model Processing & Failover Logs:</span>
                    <div className="space-y-1 max-h-[85px] overflow-y-auto font-mono thin-glowing-scrollbar">
                      {modelLogs.map((log, idx) => (
                        <div key={idx} className="flex flex-col border-b border-slate-100 dark:border-slate-800 pb-1 last:border-0 last:pb-0">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-600 dark:text-slate-400">Page {log.pageNum}:</span>
                            <span className="font-bold text-indigo-600 dark:text-indigo-400">{log.model}</span>
                          </div>
                          {log.logs.length > 0 && (
                            <div className="text-[9px] text-rose-500 dark:text-rose-400 mt-0.5 pl-2">
                              {log.logs.map((l, lIdx) => (
                                <div key={lIdx}>⚠️ {l}</div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Scan Action Button */}
            <div className="pt-2">
              <button
                onClick={handleStartOCRScan}
                disabled={selectedCount === 0 || isScanning || isExtractingPages}
                className={`w-full py-3.5 rounded-xl text-white font-bold text-base flex items-center justify-center gap-2 shadow-lg transition-all ${
                  selectedCount === 0 || isScanning || isExtractingPages
                    ? 'bg-slate-300 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
                    : `${c.bg} ${c.hoverBg} hover:scale-[1.01] active:scale-[0.99]`
                }`}
              >
                {isScanning ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    AI Scan in progress ({scanProgress.percent}%)...
                  </>
                ) : pageItems.length === 1 ? (
                  <>
                    <Sparkles className="w-5 h-5 text-yellow-300" />
                    Start AI Scan for Page
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5 text-yellow-300" />
                    Start AI Scan ({selectedCount} Selected Pages)
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Guidelines Sidebar */}
          <div className="bg-slate-50 dark:bg-slate-900/60 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 uppercase tracking-wider">
              <HelpCircle className="w-4 h-4 text-blue-500" />
              OCR Accuracy Guidelines
            </h4>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="font-bold text-slate-800 dark:text-slate-200 block">
                  1. Canonical Field Mappings:
                </span>
                <p>
                  • Student Name & Father/Mother Name<br />
                  • Admission Date & TC Issue Date<br />
                  • Religion & Caste / Category<br />
                  • Scholar / Roll No & Samagra ID
                </p>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 space-y-1">
                <span className="font-bold block flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="w-4 h-4 shrink-0" /> 2. Aadhaar ≠ APAAR:
                </span>
                <p>
                  12-digit Aadhaar numbers written in register notes are never treated as APAAR ID unless explicitly designated.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="font-bold text-slate-800 dark:text-slate-200 block">
                  3. Individual Page Review:
                </span>
                <p>
                  Each extracted page must be individually reviewed and approved before final saving to the student register.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal for full page image preview during selection */}
      {modalPreviewImage && (
        <OcrScanImageViewer
          src={modalPreviewImage.previewUrl}
          title={`${modalPreviewImage.fileName} - ${modalPreviewImage.totalPages > 1 ? `Page ${modalPreviewImage.pageNum}/${modalPreviewImage.totalPages}` : `Page ${modalPreviewImage.pageNum}`}`}
          onClose={() => setModalPreviewImage(null)}
          footerAction={
            <label className="flex items-center gap-2 text-sm font-bold text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={modalPreviewImage.selected}
                onChange={() => {
                  handleTogglePageSelect(modalPreviewImage.id);
                  setModalPreviewImage(prev => prev ? { ...prev, selected: !prev.selected } : null);
                }}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span>Select this page for OCR scan</span>
            </label>
          }
        />
      )}

      {/* STEP 2: Scanning Progress Overlay */}
      {isScanning && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-4 my-6">
          <div className="relative w-20 h-20 mx-auto">
            <div className="absolute inset-0 rounded-full border-4 border-blue-200 dark:border-blue-900 border-t-blue-600 animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Sparkles className="w-8 h-8 text-blue-600 dark:text-blue-400" />
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl font-black text-slate-900 dark:text-slate-100">
              AI Analysis of Register Pages in Progress...
            </h3>
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
              {scanProgress.step}
            </p>
          </div>

          <div className="w-full max-w-md mx-auto">
            <FlightProgressBar
              percent={scanProgress.percent}
              size="lg"
              barClassName="bg-gradient-to-r from-blue-600 to-indigo-600"
              trackClassName="bg-slate-100 dark:bg-slate-800"
              transitionDurationMs={300}
              ariaLabel="AI register page analysis progress"
            />
          </div>
        </div>
      )}

      {/* STEP 3: OCR Review & Correction Screen (MANDATORY PER-PAGE REVIEW BEFORE SAVING) */}
      {extractedPages.length > 0 && currentPageResult && (
        <div className="space-y-6">
          {/* Top Page Review Navigation Bar & Overall Review Progress */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center font-black text-lg shadow-inner">
                  {activePageIndex + 1}/{extractedPages.length}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                      <span>Scan Result Review — Page {activePageIndex + 1} / {extractedPages.length}</span>
                    </h3>
                    {currentPageResult.isReviewed ? (
                      <span className="px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-xs font-bold border border-emerald-300 flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Reviewed
                      </span>
                    ) : (
                      <span className="px-3 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-xs font-bold border border-amber-300 flex items-center gap-1">
                        ○ Pending Review
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5 flex flex-wrap items-center gap-2">
                    <span>File: {currentPageResult.fileName} (Page {currentPageResult.pageNum}) | {currentPageResult.records.length} student records found on this page</span>
                    {currentPageResult.usedModel && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800 text-[10px] font-black">
                        <Sparkles className="w-3 h-3 text-yellow-500 animate-pulse" />
                        Used Model: {currentPageResult.usedModel}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {/* Progress pill, Standalone Retry Page Scan & Page Prev/Next Navigation */}
              <div className="flex items-center gap-3 self-end md:self-center">
                <div className="text-right hidden sm:block">
                  <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300 block">
                    Review Progress: {extractedPages.length} {extractedPages.length === 1 ? 'Page' : 'Pages'} Remaining
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {extractedPages.length > 0 ? `Please review remaining ${extractedPages.length} ${extractedPages.length === 1 ? 'page' : 'pages'}` : '✓ All pages reviewed and saved'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  {/* Clear only this particular page from review queue */}
                  <button
                    type="button"
                    id="toolbar-clear-current-page-button"
                    onClick={() => {
                      if (!currentPageResult) return;
                      setConfirmClearTarget({
                        pageIds: [currentPageKey],
                        label: `Page ${currentPageResult.pageNum || activePageIndex + 1}`
                      });
                    }}
                    disabled={isScanning || isSaving || !currentPageResult}
                    className="p-2 sm:px-3 sm:py-2 rounded-xl border border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/30 disabled:opacity-30 hover:bg-rose-100 dark:hover:bg-rose-900/50 font-bold text-xs flex items-center gap-1.5 text-rose-700 dark:text-rose-300 cursor-pointer transition-all shadow-sm"
                    title="Clear this particular page without saving to database"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Clear Page</span>
                  </button>

                  {/* Standalone manual Retry Page Scan button with immediate local feedback */}
                  <button
                    type="button"
                    id="toolbar-retry-page-scan-button"
                    onClick={() => handleRetrySinglePage(activePageIndex)}
                    disabled={isScanning}
                    className="p-2 sm:px-3 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs flex items-center gap-1.5 text-slate-700 dark:text-slate-200 cursor-pointer transition-all shadow-sm"
                    title="Retry Page Scan"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">Retry Page Scan</span>
                  </button>

                  <button
                    onClick={() => {
                      if (activePageIndex > 0) {
                        setIsPageApproved(false);
                        setApprovedPageState(null);
                        setActivePageIndex(activePageIndex - 1);
                        setActiveRecordIndex(0);
                      }
                    }}
                    disabled={activePageIndex === 0}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs flex items-center gap-1"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span className="hidden sm:inline">Previous</span>
                  </button>

                  <button
                    onClick={() => {
                      if (activePageIndex < extractedPages.length - 1) {
                        setIsPageApproved(false);
                        setApprovedPageState(null);
                        setActivePageIndex(activePageIndex + 1);
                        setActiveRecordIndex(0);
                      }
                    }}
                    disabled={activePageIndex === extractedPages.length - 1}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs flex items-center gap-1"
                    title="Next Page"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Page Navigation Tabs / Selector Strip + Multi-Page Clear Toolbar */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-500">Page List ({extractedPages.length} Pages):</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMultiClearMode((prev) => {
                        if (prev) setSelectedClearPageIds([]);
                        return !prev;
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                      isMultiClearMode
                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{isMultiClearMode ? 'Exit Multi-Clear Mode' : 'Select Multiple Pages to Clear'}</span>
                  </button>
                </div>

                {isMultiClearMode && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold text-rose-700 dark:text-rose-300">
                      Selected: {selectedClearPageIds.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedClearPageIds(extractedPages.map((pg, idx) => getPageAuditKey(pg, idx)))}
                      className="px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      Select All
                    </button>
                    {selectedClearPageIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedClearPageIds([])}
                        className="px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        Clear Selection
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={selectedClearPageIds.length === 0 || isSaving}
                      onClick={() =>
                        setConfirmClearTarget({
                          pageIds: [...selectedClearPageIds],
                          label: `${selectedClearPageIds.length} Selected ${selectedClearPageIds.length === 1 ? 'Page' : 'Pages'}`
                        })
                      }
                      className="px-3 py-1 rounded-lg text-[11px] font-extrabold bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white flex items-center gap-1 shadow-sm cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear Selected ({selectedClearPageIds.length})</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto py-1 thin-glowing-scrollbar">
                {extractedPages.map((pg, idx) => {
                  const pKey = getPageAuditKey(pg, idx);
                  const pgAudit = pageDbAuditMap.get(pKey);
                  const isCheckedForClear = selectedClearPageIds.includes(pKey);

                  return (
                    <button
                      key={pg.pageId || idx}
                      onClick={() => {
                        if (isMultiClearMode) {
                          toggleClearPageSelection(pKey);
                          return;
                        }
                        setIsPageApproved(false);
                        setApprovedPageState(null);
                        setActivePageIndex(idx);
                        setActiveRecordIndex(0);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border shrink-0 cursor-pointer ${
                        isMultiClearMode && isCheckedForClear
                          ? 'bg-rose-600 text-white border-rose-600 shadow-md'
                          : idx === activePageIndex
                          ? `${c.bg} text-white shadow-md border-transparent`
                          : pg.error
                          ? 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                          : pgAudit?.status === 'doubt_check'
                          ? 'bg-amber-50 text-amber-900 border-amber-400 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700'
                          : pgAudit?.status === 'exact_done'
                          ? 'bg-teal-50 text-teal-900 border-teal-400 dark:bg-teal-950/50 dark:text-teal-200 dark:border-teal-700'
                          : pg.isReviewed
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {isMultiClearMode && (
                        <span className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                          isCheckedForClear
                            ? 'bg-white text-rose-600 border-white'
                            : 'border-current opacity-60'
                        }`}>
                          {isCheckedForClear && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                      )}
                      {pg.error ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 animate-pulse" />
                      ) : pg.isReviewed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : pgAudit?.status === 'doubt_check' ? (
                        <AlertCircle className={`w-3.5 h-3.5 shrink-0 ${idx === activePageIndex || (isMultiClearMode && isCheckedForClear) ? 'text-amber-200' : 'text-amber-600 dark:text-amber-400'}`} />
                      ) : pgAudit?.status === 'exact_done' ? (
                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${idx === activePageIndex || (isMultiClearMode && isCheckedForClear) ? 'text-teal-200' : 'text-teal-600 dark:text-teal-400'}`} />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                      )}
                      <span>Page {pg.pageNum || idx + 1} ({pg.error ? 'Error' : `${pg.records.length} Students`})</span>
                      {pgAudit?.status === 'doubt_check' && (
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                          idx === activePageIndex || (isMultiClearMode && isCheckedForClear)
                            ? 'bg-white/20 text-white'
                            : 'bg-amber-200/80 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200'
                        }`}>
                          Cross-Check
                        </span>
                      )}
                      {pgAudit?.status === 'exact_done' && (
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                          idx === activePageIndex || (isMultiClearMode && isCheckedForClear)
                            ? 'bg-white/20 text-white'
                            : 'bg-teal-200/80 text-teal-900 dark:bg-teal-900/70 dark:text-teal-200'
                        }`}>
                          In DB?
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Dedicated Manual Cross-Check / Doubt & Already-Done-in-DB Panel (Non-Destructive, Single & Multi-Page Clear) */}
          {flaggedCrossCheckPages.length > 0 && (() => {
            const flaggedKeys = flaggedCrossCheckPages.map((f) => f.pageKey);
            const selectedFlaggedKeys = flaggedKeys.filter((k) => selectedClearPageIds.includes(k));
            const doubtCount = flaggedCrossCheckPages.filter((f) => f.audit.status === 'doubt_check').length;
            const exactCount = flaggedCrossCheckPages.filter((f) => f.audit.status === 'exact_done').length;

            return (
              <div className="bg-amber-50/90 dark:bg-amber-950/30 border-2 border-amber-300 dark:border-amber-700/80 rounded-2xl p-4 shadow-md space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="p-2 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5">
                      <ShieldAlert className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-black text-amber-950 dark:text-amber-100">
                          Manual Cross-Check Alert ({flaggedCrossCheckPages.length} {flaggedCrossCheckPages.length === 1 ? 'Page' : 'Pages'})
                        </h4>
                        {doubtCount > 0 && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-200/90 text-amber-900 dark:bg-amber-900/80 dark:text-amber-200">
                            {doubtCount} Doubt / Mismatch
                          </span>
                        )}
                        {exactCount > 0 && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-teal-200/90 text-teal-900 dark:bg-teal-900/80 dark:text-teal-200">
                            {exactCount} Already in DB (Verify)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-amber-900/90 dark:text-amber-200/90 font-medium mt-0.5 leading-relaxed">
                        नए अपलोड किए गए पेज Auto-Clean नहीं किए गए हैं। नीचे दिए गए पेजों को Manual Cross-Check कर लें — यदि Entry पहले से Database में हो चुकी है, तो आप Particular Page या Multiple Pages को यहाँ से Clear कर सकते हैं।
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedFlaggedKeys.length === flaggedKeys.length) {
                          setSelectedClearPageIds((prev) => prev.filter((id) => !flaggedKeys.includes(id)));
                        } else {
                          setSelectedClearPageIds((prev) => Array.from(new Set([...prev, ...flaggedKeys])));
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                    >
                      {selectedFlaggedKeys.length === flaggedKeys.length ? 'Deselect All' : 'Select All Flagged'}
                    </button>

                    <button
                      type="button"
                      disabled={selectedFlaggedKeys.length === 0 || isSaving}
                      onClick={() =>
                        setConfirmClearTarget({
                          pageIds: selectedFlaggedKeys,
                          label: `${selectedFlaggedKeys.length} Flagged ${selectedFlaggedKeys.length === 1 ? 'Page' : 'Pages'}`
                        })
                      }
                      className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Selected ({selectedFlaggedKeys.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowCrossCheckPanel((prev) => !prev)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-200/50 dark:hover:bg-amber-900/40 cursor-pointer"
                    >
                      {showCrossCheckPanel ? 'Hide List' : 'Show List'}
                    </button>
                  </div>
                </div>

                {showCrossCheckPanel && (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1 thin-glowing-scrollbar">
                    {flaggedCrossCheckPages.map(({ page, pageIndex, pageKey, audit }) => {
                      const isChecked = selectedClearPageIds.includes(pageKey);
                      const isDoubt = audit.status === 'doubt_check';

                      return (
                        <div
                          key={pageKey}
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                            isChecked
                              ? 'bg-rose-50/90 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700'
                              : 'bg-white/95 dark:bg-slate-900/90 border-amber-200 dark:border-amber-800/70'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleClearPageSelection(pageKey)}
                              className="mt-1 w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer shrink-0"
                              aria-label={`Select Page ${page.pageNum} for clear`}
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-black">
                                  Page {page.pageNum || pageIndex + 1}
                                </span>
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                                  isDoubt
                                    ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/60 dark:text-amber-200 dark:border-amber-700'
                                    : 'bg-teal-100 text-teal-900 border-teal-300 dark:bg-teal-900/60 dark:text-teal-200 dark:border-teal-700'
                                }`}>
                                  {isDoubt ? 'Doubt — Manual Cross-Check' : 'Already in DB — Verify & Clear'}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                  {audit.summaryReason}
                                </span>
                              </div>

                              <div className="space-y-0.5">
                                {audit.details.slice(0, 3).map((d, dIdx) => (
                                  <div key={dIdx} className="text-[11px] text-slate-700 dark:text-slate-300 leading-snug">
                                    • <span className="font-bold">{d.reason}</span>
                                    <span className="text-slate-500 dark:text-slate-400 ml-1">
                                      (OCR: #{d.ocrScholarNo || '—'} {d.ocrStudentName} | DB: #{d.dbScholarNo || '—'} {d.dbStudentName})
                                    </span>
                                  </div>
                                ))}
                                {audit.details.length > 3 && (
                                  <div className="text-[10px] text-slate-500 font-semibold">
                                    + {audit.details.length - 3} more matched record(s) on this page
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => {
                                setIsMultiClearMode(false);
                                setIsPageApproved(false);
                                setApprovedPageState(null);
                                setActivePageIndex(pageIndex);
                                setActiveRecordIndex(0);
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Cross-Check</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setConfirmClearTarget({
                                  pageIds: [pageKey],
                                  label: `Page ${page.pageNum || pageIndex + 1}`
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/60 flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Clear Page</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Contextual Alert on Active Page if this specific page is flagged */}
          {currentPageAudit && currentPageAudit.status !== 'none' && (
            <div className={`rounded-2xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              currentPageAudit.status === 'doubt_check'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100'
                : 'bg-teal-50 dark:bg-teal-950/40 border-teal-300 dark:border-teal-700 text-teal-950 dark:text-teal-100'
            }`}>
              <div className="flex items-start gap-2.5 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-black block">
                    {currentPageAudit.status === 'doubt_check'
                      ? `Page ${currentPageResult.pageNum} — Manual Cross-Check (Doubt)`
                      : `Page ${currentPageResult.pageNum} — Entry Already Found in Database`}
                  </span>
                  <span className="font-medium opacity-90">{currentPageAudit.summaryReason}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setConfirmClearTarget({
                    pageIds: [currentPageKey],
                    label: `Page ${currentPageResult.pageNum || activePageIndex + 1}`
                  })
                }
                className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5 shrink-0 self-end sm:self-center shadow-sm cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear This Page</span>
              </button>
            </div>
          )}

          {/* Safe In-App Confirmation Modal for Single / Multiple Page Clear */}
          <AppConfirmModal
            isOpen={Boolean(confirmClearTarget)}
            title={confirmClearTarget ? `Confirm Clear — ${confirmClearTarget.label}` : ''}
            tone="danger"
            icon={<Trash2 className="w-5 h-5" />}
            confirmLabel={
              confirmClearTarget
                ? `Yes, Clear ${confirmClearTarget.pageIds.length > 1 ? `(${confirmClearTarget.pageIds.length} Pages)` : 'Page'}`
                : 'Yes, Clear'
            }
            cancelLabel="Cancel"
            confirmIcon={<Trash2 className="w-3.5 h-3.5" />}
            zIndexClass="z-[10000]"
            onCancel={() => setConfirmClearTarget(null)}
            onConfirm={() => {
              if (confirmClearTarget) {
                void handleClearSpecificPages(confirmClearTarget.pageIds);
              }
            }}
            message={
              confirmClearTarget ? (
                <>
                  क्या आप वाकई <strong>{confirmClearTarget.label}</strong> को OCR Review Queue से Clear करना चाहते हैं? इससे Database में पहले से मौजूद रिकॉर्ड सुरक्षित रहेंगे और कोई नई entry सेव नहीं होगी।
                </>
              ) : null
            }
          />

          {/* Main Review Section: Left Page Image Preview & Right Extracted Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Scanned Page Image Preview Thumbnail */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col lg:h-[750px] space-y-4 overflow-hidden">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <span className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5 uppercase">
                  <ImageIcon className="w-4 h-4 text-blue-500" />
                  Page Image Preview
                </span>
                <span className="text-[11px] font-extrabold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-900/50">
                  Interactive Viewer
                </span>
              </div>

              {currentPageResult.previewUrl ? (
                <InlineOcrImageViewer
                  src={currentPageResult.previewUrl}
                  alt={`Scanned Register Page ${currentPageResult.pageNum}`}
                  className="flex-1 min-h-0 h-full"
                />
              ) : (
                <div className="relative flex-1 min-h-0 min-w-0 w-full bg-slate-950/5 dark:bg-slate-950 rounded-xl border-[3px] border-slate-900 dark:border-slate-100 shadow-md flex items-center justify-center p-2">
                  <FileText className="w-12 h-12 text-slate-500 my-16" />
                </div>
              )}
            </div>

            {/* Right Column: Editable Records Form for Current Page */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col lg:h-[750px] overflow-hidden">
              {currentPageResult.error ? (
                <div className="flex-1 min-h-0 overflow-y-auto p-8 border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 rounded-2xl text-center space-y-5 animate-fade-in thin-glowing-scrollbar">
                  <div className="w-12 h-12 bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 rounded-full flex items-center justify-center mx-auto shadow-inner">
                    <AlertTriangle className="w-6 h-6 animate-pulse" />
                  </div>
                  <div className="space-y-2">
                    <h4 className="text-base font-black text-rose-800 dark:text-rose-300">
                      AI Page Analysis Failed
                    </h4>
                    <p className="text-xs text-rose-700 dark:text-rose-400 max-w-lg mx-auto leading-relaxed font-semibold">
                      {currentPageResult.error}
                    </p>
                  </div>
                  
                  {/* Diagnostic Data Block for ERR_SERVICE_ACCOUNT_FAILURE & GEMINI_API_KEY_NEW */}
                  {(currentPageResult.error.includes('service account') || currentPageResult.error.includes('ERR_SERVICE_ACCOUNT_FAILURE') || currentPageResult.failoverLog?.some(l => l.includes('service account') || l.includes('ERR_SERVICE_ACCOUNT_FAILURE'))) && (
                    <div className="bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 p-4 rounded-xl max-w-lg mx-auto text-left space-y-2 shadow-sm">
                      <div className="flex items-center gap-2 text-xs font-black text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Diagnostic Code: ERR_SERVICE_ACCOUNT_FAILURE Reconciliation</span>
                      </div>
                      <ul className="list-disc list-inside text-[11px] text-amber-800 dark:text-amber-300 space-y-1 font-medium">
                        <li>Add a new token entry named precisely &quot;GEMINI_API_KEY_NEW&quot; inside the workspace configuration dashboard / Secrets panel.</li>
                        <li>In Google AI Studio (aistudio.google.com/app/apikey), choose &quot;Create API key in existing project&quot;.</li>
                        <li>Ensures flawless synchronization across frontend validation warnings and backend API gateway layers.</li>
                      </ul>
                    </div>
                  )}

                  {/* Model Routing Details */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl max-w-lg mx-auto text-left space-y-2 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                      <span>Used Model:</span>
                      <span className="font-mono text-rose-600 dark:text-rose-400">{currentPageResult.usedModel || 'Unknown'}</span>
                    </div>
                    {currentPageResult.failoverLog && currentPageResult.failoverLog.length > 0 && (
                      <div className="text-[10px] font-mono text-slate-500 max-h-[100px] overflow-y-auto border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1 thin-glowing-scrollbar">
                        <span className="font-bold text-slate-600 dark:text-slate-400 block">Error Log:</span>
                        {currentPageResult.failoverLog.map((log, idx) => (
                          <div key={idx} className="text-rose-500/90">• {log}</div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Retry Controls */}
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                    {/* Model Dropdown specifically for retrying this page */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Select Model:</span>
                      <ModelSelector
                        id="retry-model-select"
                        value={selectedModel}
                        onChange={(val) => setSelectedModel(val)}
                        disabled={isScanning}
                        className="text-xs font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg py-1.5 px-2 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRetrySinglePage(activePageIndex)}
                      disabled={isScanning}
                      className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 w-full sm:w-auto"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                      Retry Page
                    </button>
                  </div>
                </div>
              ) : currentPageResult.records.length > 0 ? (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 shrink-0">
                    <div>
                      <h4 className="text-base font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <Edit3 className={`w-5 h-5 ${c.text}`} />
                        Student Record #{activeRecordIndex + 1} Details (From Page {activePageIndex + 1})
                      </h4>
                      <p className="text-xs text-slate-500">
                        Total {currentPageResult.records.length} students found on this page
                      </p>
                    </div>

                    {/* Tabs for multiple students on single page */}
                    {currentPageResult.records.length > 1 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto py-1 thin-glowing-scrollbar">
                        <span className="text-xs font-bold text-slate-500">Students:</span>
                        {currentPageResult.records.map((rec, rIdx) => (
                          <button
                            key={rec.id}
                            onClick={() => setActiveRecordIndex(rIdx)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                              rIdx === activeRecordIndex
                                ? `${c.bg} text-white`
                                : rec.duplicateMatch
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            #{rIdx + 1} {rec.studentName.value ? rec.studentName.value.substring(0, 10) : 'Unknown'}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Scrollable Form Content Area with Render Shield */}
                  <div className="flex-1 min-h-0 overflow-y-auto pt-2 pr-1 space-y-2 thin-glowing-scrollbar">
                    {currentRecord && (
                      <StudentRecordCard
                        key={currentRecord.id}
                        currentRecord={currentRecord}
                        onUpdateFieldValue={(fieldKey, val) => handleUpdateFieldValue(fieldKey, val, currentRecord.id)}
                        scholarIndex={scholarIndexRef.current}
                        dynamicSubCastes={dynamicSubCastes}
                      />
                    )}
                  </div>
                </>
              ) : (
                <div className="p-8 text-center space-y-4">
                  <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
                  <h4 className="text-base font-bold">No student records found on this page</h4>
                  <p className="text-xs text-slate-500">
                    You can retry AI analysis for this page or verify and proceed to the next page.
                  </p>
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Select Model:</span>
                      <ModelSelector
                        id="empty-retry-model-select"
                        value={selectedModel}
                        onChange={(val) => setSelectedModel(val)}
                        disabled={isScanning}
                        className="text-xs font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg py-1.5 px-2 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRetrySinglePage(activePageIndex)}
                      disabled={isScanning}
                      className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 w-full sm:w-auto cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                      Retry Page
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Action Bar: Contextual state switch with rigid height constraint */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4 min-h-[76px]">
            <div className="text-xs text-slate-600 dark:text-slate-400 font-medium space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 dark:text-slate-100">Review Status:</span>
                <span 
                  id="ocr-page-queue-counter"
                  data-queue-count={extractedPages.length}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-extrabold text-[11px] shadow-sm transition-all duration-200 border ${
                    extractedPages.length > 1
                      ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-700/60'
                      : extractedPages.length === 1
                      ? 'bg-blue-100 text-blue-900 border-blue-300 dark:bg-blue-950/80 dark:text-blue-200 dark:border-blue-700/60'
                      : 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-700/60'
                  }`}
                >
                  {extractedPages.length > 1 ? (
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                    </span>
                  ) : extractedPages.length === 1 ? (
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
                    </span>
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}

                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={extractedPages.length}
                      initial={{ scale: 0.82, opacity: 0, y: -2 }}
                      animate={{ scale: 1, opacity: 1, y: 0 }}
                      exit={{ scale: 0.82, opacity: 0, y: 2 }}
                      transition={{ duration: 0.22, ease: [0.34, 1.56, 0.64, 1] }}
                      className="inline-block"
                    >
                      {extractedPages.length > 1
                        ? `${extractedPages.length} Pages Remaining`
                        : extractedPages.length === 1
                        ? '1 Page Remaining (Final Page)'
                        : '0 Pages Remaining (Completed)'}
                    </motion.span>
                  </AnimatePresence>
                </span>
              </div>
              {extractedPages.length > 0 ? (
                <p className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold flex items-center gap-1">
                  <span>⚠️</span>
                  <span>Approving a page saves it directly to Scholar Register and updates pending pages.</span>
                </p>
              ) : (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <span>✓</span>
                  <span>All pages reviewed and saved to Scholar Register.</span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-end min-h-[44px]">
              <button
                type="button"
                onClick={() => {
                  freshlyScannedPageIdsRef.current.clear();
                  setIsPageApproved(false);
                  setApprovedPageState(null);
                  setPageItems([]);
                  setSelectedFiles([]);
                  if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                  }
                  latestExtractedPagesRef.current = [];
                  suppressNextPushRef.current = true;
                  setExtractedPages([]);
                  setActivePageIndex(0);
                  setActiveRecordIndex(0);
                  void saveOcrDraft([], 0, 0, { forceImmediate: true, explicitlyClearedOverride: true, forceReplace: true });
                }}
                className="h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center"
              >
                Scan Again
              </button>



              {/* Contextual State Switch: Action Button <-> Page Approved Status Indicator */}
              <div className="relative h-[44px] flex items-center justify-end shrink-0">
                <AnimatePresence mode="wait" initial={false}>
                  {isPageApproved && approvedPageState ? (
                    <motion.div
                      key={`approved-${approvedPageState.actionId}`}
                      initial={{ scale: 0.85, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.85, opacity: 0 }}
                      transition={{
                        duration: 0.35,
                        ease: [0.34, 1.56, 0.64, 1]
                      }}
                      id="page-approved-status-box"
                      role="status"
                      aria-live="polite"
                      className="relative h-[44px] px-4 sm:px-5 py-2 rounded-xl status-box-fluid-gradient border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 font-bold text-sm flex items-center justify-center gap-2 shadow-sm shadow-emerald-500/10 dark:shadow-emerald-950/40 whitespace-nowrap shrink-0 overflow-visible select-none"
                    >
                      <PhysicsConfettiBlast key={approvedPageState.actionId} />
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 stroke-[2.5]" />
                      <span className="font-extrabold tracking-tight text-emerald-900 dark:text-emerald-100">
                        ✓ Page {approvedPageState.pageNum} Approved & Saved Successfully!
                      </span>
                      <div className="absolute bottom-0 left-2 right-2 pointer-events-none">
                        <FlightProgressBar
                          percent={isPageApproved ? 100 : 0}
                          size="xs"
                          compact
                          barClassName="bg-emerald-500 dark:bg-emerald-400"
                          trackClassName="bg-emerald-200/50 dark:bg-emerald-800/40"
                          transitionDurationMs={9000}
                          transitionTimingFunction="cubic-bezier(0.1, 0.85, 0.25, 1)"
                          ariaLabel={`Page ${approvedPageState.pageNum} approval timer`}
                        />
                      </div>
                    </motion.div>
                  ) : (
                    <motion.button
                      key="approve-page-review-button"
                      initial={{ scale: 0.95, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.95, opacity: 0 }}
                      transition={{
                        duration: 0.25,
                        ease: 'easeInOut'
                      }}
                      type="button"
                      id="approve-page-review-button"
                      onClick={handleApproveCurrentPage}
                      disabled={
                        isSaving || 
                        !currentPageResult || 
                        Boolean(currentPageResult.error)
                      }
                      className={`h-[44px] px-5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 ${c.bg} ${c.hoverBg} text-white`}
                    >
                      {isSaving ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                          <span>Saving & Approving Page...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Approve Page Review</span>
                        </>
                      )}
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* Standalone Top-Right Floating Toast Notification (when not provided externally) */}
      {!triggerNotification && (
        <div 
          id="ocr-scan-local-toast-container"
          className="fixed top-5 right-5 z-[99999] pointer-events-none flex flex-col items-end gap-2 max-w-sm sm:max-w-md w-full px-4 sm:px-0"
        >
          <AnimatePresence mode="wait">
            {internalToast && (
              <motion.div
                key={internalToast.id}
                initial={{ opacity: 0, x: 80, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 80, scale: 0.95, transition: { duration: 0.25, ease: 'easeIn' } }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                role="alert"
                aria-live="assertive"
                className="pointer-events-auto modal-3d flex items-center gap-3 px-4 py-3 rounded-2xl backdrop-blur-2xl border shadow-xl bg-blue-500/20 dark:bg-blue-950/95 text-blue-900 dark:text-blue-100 border-blue-500/40 shadow-blue-500/20"
              >
                <div className="p-2 rounded-xl shrink-0 btn-3d bg-blue-500 text-white shadow-blue-500/30">
                  <AlertCircle className="w-4 h-4" />
                </div>
                <p className="text-xs font-black tracking-wide leading-relaxed pr-2 flex-1 select-text">
                  {internalToast.message}
                </p>
                <button
                  type="button"
                  id="ocr-scan-local-toast-close"
                  onClick={() => {
                    if (internalToastTimerRef.current) {
                      clearTimeout(internalToastTimerRef.current);
                      internalToastTimerRef.current = null;
                    }
                    setInternalToast(null);
                  }}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  title="Close notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

// Dropdown options contracts
export const RELIGION_DROPDOWN_OPTIONS = [
  'हिन्दू',
  'मुस्लिम',
  'सिख',
  'ईसाई',
  'जैन',
  'बौद्ध'
] as const;

export const CASTE_CATEGORY_OPTIONS = [
  'अनुसूचित जनजाति',
  'अनुसूचित जाति',
  'अन्य पिछड़ा वर्ग',
  'सामान्य'
] as const;

export const COMMON_SUBCASTES = [
  'भील', 'भिलाला', 'पटेल', 'शर्मा', 'वर्मा', 'गुप्ता', 'चौहान', 'राठौड़', 'मिश्रा', 'पांडे', 'तिवारी', 'दुबे'
] as const;

export const LAST_CLASS_RESULT_OPTIONS = [
  'उत्तीर्ण (Passed)',
  'अनुत्तीर्ण (Failed)',
  'पूरक (Supplementary)'
] as const;

export const CLASS_DROPDOWN_OPTIONS = [
  '6 वीं', '7 वीं', '8 वीं', '9 वीं', '10 वीं', '11 वीं', '12 वीं'
] as const;

export const SECTION_DROPDOWN_OPTIONS = [
  'A', 'B', 'C', 'D'
] as const;

export const GENDER_DROPDOWN_OPTIONS = [
  'Male', 'Female'
] as const;

export const maskDateInput = (value: string, previousValue: string = ''): string => {
  const clean = value.replace(/[^\d]/g, '');
  if (value.length < previousValue.length) {
    if (previousValue.endsWith('-') && !value.endsWith('-')) {
      return value.slice(0, -1);
    }
    return value;
  }
  const len = clean.length;
  if (len <= 2) {
    if (len === 2) return `${clean}-`;
    return clean;
  }
  if (len <= 4) {
    if (len === 4) return `${clean.slice(0, 2)}-${clean.slice(2, 4)}-`;
    return `${clean.slice(0, 2)}-${clean.slice(2)}`;
  }
  return `${clean.slice(0, 2)}-${clean.slice(2, 4)}-${clean.slice(4, 8)}`;
};

// Unified Helper Field Input Component with Segregated Confidence Badge & Decoupled Fast State
export interface RenderFieldInputProps {
  label: string;
  field: ExtractedField | { value: string; confidence?: 'High' | 'Medium' | 'Low' | 'Derived' };
  onChange: (val: string) => void;
  isHindi?: boolean;
  placeholder?: string;
  type?: 'text' | 'select' | 'autocomplete';
  options?: readonly string[] | string[];
  dynamicOptions?: string[];
  maxLength?: number;
  duplicateAlert?: string;
  showConfidenceBadge?: boolean; // Segregated Badge Visibility Rule: true on OCR Batch Review, strictly false on Manual Form
  error?: string;
  id?: string;
  dataGuide?: string;
}

// React.memo token matrix comparison to prevent full-form cascading re-renders
const areRenderFieldInputPropsEqual = (
  prevProps: RenderFieldInputProps,
  nextProps: RenderFieldInputProps
): boolean => {
  if (prevProps.label !== nextProps.label) return false;
  if (prevProps.error !== nextProps.error) return false;
  if (prevProps.duplicateAlert !== nextProps.duplicateAlert) return false;
  if (prevProps.showConfidenceBadge !== nextProps.showConfidenceBadge) return false;
  if (prevProps.isHindi !== nextProps.isHindi) return false;
  if (prevProps.type !== nextProps.type) return false;
  if (prevProps.placeholder !== nextProps.placeholder) return false;
  if (prevProps.maxLength !== nextProps.maxLength) return false;
  if (prevProps.id !== nextProps.id) return false;
  if (prevProps.dataGuide !== nextProps.dataGuide) return false;

  const prevField = prevProps.field || { value: '', confidence: 'Low' };
  const nextField = nextProps.field || { value: '', confidence: 'Low' };
  if (prevField.value !== nextField.value) return false;
  if (prevField.confidence !== nextField.confidence) return false;

  if (prevProps.options !== nextProps.options) {
    const prevLen = prevProps.options?.length ?? 0;
    const nextLen = nextProps.options?.length ?? 0;
    if (prevLen !== nextLen) return false;
    for (let i = 0; i < prevLen; i++) {
      if (prevProps.options![i] !== nextProps.options![i]) return false;
    }
  }

  if (prevProps.dynamicOptions !== nextProps.dynamicOptions) {
    const prevLen = prevProps.dynamicOptions?.length ?? 0;
    const nextLen = nextProps.dynamicOptions?.length ?? 0;
    if (prevLen !== nextLen) return false;
    for (let i = 0; i < prevLen; i++) {
      if (prevProps.dynamicOptions![i] !== nextProps.dynamicOptions![i]) return false;
    }
  }

  return true;
};

const computeFormattedCursorPos = (
  formatted: string,
  alnumCountBefore: number,
  isCountedChar: (ch: string) => boolean
): number => {
  if (alnumCountBefore <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (isCountedChar(formatted[i])) {
      seen++;
      if (seen >= alnumCountBefore) {
        return i + 1;
      }
    }
  }
  return formatted.length;
};

const RenderFieldInputBase: React.FC<RenderFieldInputProps> = ({
  label,
  field,
  onChange,
  isHindi = false,
  placeholder = '',
  type = 'text',
  options = [],
  dynamicOptions = [],
  maxLength,
  duplicateAlert,
  showConfidenceBadge = true,
  error,
  id,
  dataGuide
}) => {
  const safeField = field || { value: '', confidence: 'Low' as const };
  const [localVal, setLocalVal] = useState<string>(safeField.value || '');

  // TASK 3: Segregated Badge Visibility Rule: true on OCR Batch Review, strictly false on Manual Form
  const isOCR = showConfidenceBadge === true;
  const showBadge = isOCR && Boolean(safeField.confidence);

  const getBadgeStyle = (conf?: 'High' | 'Medium' | 'Low' | 'Derived') => {
    switch (conf) {
      case 'High':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300';
      case 'Medium':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300';
      case 'Derived':
        return 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border-purple-300';
      case 'Low':
      default:
        return 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-300';
    }
  };

  const isLowOrBlank = safeField.confidence === 'Low' || !safeField.value || safeField.value.trim() === '';

  // Intelligent Field Detection & Automated Parameter Feeding
  const lowerLabel = label.toLowerCase();
  const isApaar = lowerLabel.includes('apaar') || label.includes('अपार') || id === 'apaarId' || (id && id.toLowerCase().includes('apaar'));
  const isSamagra = lowerLabel.includes('samagra') || label.includes('समग्र');
  const isPen = lowerLabel.includes('pen') || label.includes('पेन');
  const isDate = lowerLabel.includes('date') || lowerLabel.includes('dob') || label.includes('दिनांक') || label.includes('तिथि') || label.includes('जन्म');
  const isLastClassYear = lowerLabel.includes('last class year') || label.includes('पूर्व वर्ष') || label.includes('पिछली कक्षा का वर्ष');
  const isGender = lowerLabel.includes('gender') || label.includes('लिंग');

  // For Samagra/APAAR/PEN, formatters strictly cap digit/character count so raw HTML maxLength won't clip pasted whitespace
  const computedMaxLength = (isApaar || isSamagra || isPen) ? undefined : maxLength;
  const computedPlaceholder = placeholder || (
    isApaar ? '0000 0000 0000' :
    isSamagra ? '000 000 000' :
    isPen ? '0000 0000 000' :
    isDate ? 'DD-MM-YYYY' :
    isLastClassYear ? 'जैसे 2024-2025' : ''
  );

  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;
  const latestValRef = React.useRef<string>(safeField.value || '');
  const debounceTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = React.useRef<boolean>(true);
  const isFocusedRef = React.useRef<boolean>(false);
  const recentSentValuesRef = React.useRef<Set<string>>(new Set());
  const inputDomRef = React.useRef<HTMLInputElement | null>(null);
  const pendingCursorRef = React.useRef<number | null>(null);

  // Sync external prop updates ONLY when not actively editing or receiving our own delayed echo
  useEffect(() => {
    const incoming = safeField.value || '';
    if (debounceTimerRef.current !== null) {
      return;
    }
    if (isFocusedRef.current && (incoming === latestValRef.current || recentSentValuesRef.current.has(incoming))) {
      recentSentValuesRef.current.delete(incoming);
      return;
    }
    if (incoming !== latestValRef.current) {
      latestValRef.current = incoming;
      setLocalVal(incoming);
    }
  }, [safeField.value]);

  // Flush any uncommitted pending edit on unmount so rapid navigation never drops keystrokes
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
        onChangeRef.current(latestValRef.current);
      }
    };
  }, []);

  // Synchronously restore cursor position right after formatted value renders
  useLayoutEffect(() => {
    if (pendingCursorRef.current !== null && inputDomRef.current && document.activeElement === inputDomRef.current) {
      const pos = Math.min(pendingCursorRef.current, localVal.length);
      try {
        inputDomRef.current.setSelectionRange(pos, pos);
      } catch {}
    }
    pendingCursorRef.current = null;
  }, [localVal]);

  const dispatchChange = (val: string) => {
    recentSentValuesRef.current.add(val);
    if (recentSentValuesRef.current.size > 15) {
      const first = recentSentValuesRef.current.values().next().value;
      if (first !== undefined) recentSentValuesRef.current.delete(first);
    }
    onChangeRef.current(val);
  };

  const handleTextChange = (val: string, rawSelectionStart?: number | null) => {
    let nextVal = val;
    if (isApaar) {
      nextVal = formatApaarId(val);
      if (typeof rawSelectionStart === 'number') {
        const digitsBefore = val.slice(0, rawSelectionStart).replace(/\D/g, '').length;
        pendingCursorRef.current = computeFormattedCursorPos(nextVal, digitsBefore, ch => /\d/.test(ch));
      }
    } else if (isSamagra) {
      nextVal = formatSamagraId(val);
      if (typeof rawSelectionStart === 'number') {
        const digitsBefore = val.slice(0, rawSelectionStart).replace(/\D/g, '').length;
        pendingCursorRef.current = computeFormattedCursorPos(nextVal, digitsBefore, ch => /\d/.test(ch));
      }
    } else if (isPen) {
      nextVal = formatPenNumber(val);
      if (typeof rawSelectionStart === 'number') {
        const alnumBefore = val.slice(0, rawSelectionStart).replace(/[\s\-_]/g, '').length;
        pendingCursorRef.current = computeFormattedCursorPos(nextVal, alnumBefore, ch => !/[\s\-_]/.test(ch));
      }
    } else if (isDate) {
      nextVal = maskDateInput(val, latestValRef.current);
      if (typeof rawSelectionStart === 'number' && nextVal !== val && rawSelectionStart < val.length) {
        const digitsBefore = val.slice(0, rawSelectionStart).replace(/\D/g, '').length;
        pendingCursorRef.current = computeFormattedCursorPos(nextVal, digitsBefore, ch => /\d/.test(ch));
      }
    }

    latestValRef.current = nextVal;
    setLocalVal(nextVal);

    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      if (isMountedRef.current) {
        dispatchChange(latestValRef.current);
      }
    }, 80);
  };

  const handleFocus = () => {
    isFocusedRef.current = true;
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    const hadPending = debounceTimerRef.current !== null;
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    let finalVal = latestValRef.current;
    if (isLastClassYear && finalVal) {
      const norm = normalizeLastClassYear(finalVal);
      if (norm && norm !== finalVal) {
        finalVal = norm;
        latestValRef.current = norm;
        setLocalVal(norm);
      }
    }
    if (isMountedRef.current && (hadPending || finalVal !== (safeField.value || ''))) {
      dispatchChange(finalVal);
    }
    recentSentValuesRef.current.clear();
  };

  const containerClass = `p-2 mb-2 rounded-xl border transition-all ${
    error
      ? 'border-red-400 dark:border-red-700 bg-red-50/20 dark:bg-red-950/10'
      : isOCR && isLowOrBlank
        ? 'border-amber-300 dark:border-amber-800 bg-amber-50/30 dark:bg-amber-950/20'
        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
  }`;

  // Render Select Dropdown
  if (type === 'select') {
    const rawVal = (safeField.value || '').trim();
    let selectedVal = rawVal;

    // Hindi numeral digits map
    const hindiDigitsMap: Record<string, string> = {
      '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
      '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
    };

    const cleanStr = (s: string) =>
      s
        .normalize('NFKD')
        .replace(/[०-९]/g, d => hindiDigitsMap[d] || d)
        .replace(/[\u0901\u0902\u093C\u200B-\u200D\uFEFF\u00A0]/g, '')
        .replace(/[.,;:\-_/\\()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    // 1. Direct match or Unicode/whitespace/diacritic-tolerant matching against options
    let matchedOption = options.find(opt => opt === rawVal);

    if (!matchedOption && rawVal) {
      const cleanRaw = cleanStr(rawVal);
      const cleanRawCompact = cleanRaw.replace(/\s+/g, '');

      matchedOption = options.find(opt => {
        const cOpt = cleanStr(opt);
        return cOpt === cleanRaw || cOpt.replace(/\s+/g, '') === cleanRawCompact;
      });
    }

    // 2. Class standardization check
    if (!matchedOption && rawVal) {
      const normClass = normalizeClassName(rawVal);
      if (normClass) {
        const cleanNorm = cleanStr(normClass);
        const cleanNormCompact = cleanNorm.replace(/\s+/g, '');

        matchedOption = options.find(opt => {
          const cOpt = cleanStr(opt);
          return cOpt === cleanNorm || cOpt.replace(/\s+/g, '') === cleanNormCompact;
        });

        if (!matchedOption) {
          const classNumMatch = cleanNorm.match(/\b(6|7|8|9|10|11|12)\b/) || cleanStr(rawVal).match(/\b(6|7|8|9|10|11|12)\b/);
          if (classNumMatch) {
            const num = classNumMatch[1];
            matchedOption = options.find(opt => 
              opt === `${num} वीं` || 
              opt.startsWith(`${num} `) || 
              opt.startsWith(`${num}वीं`) ||
              opt.startsWith(`${num}वी`)
            );
          }
        }
      }
    }

    // 3. Category / Caste normalization
    if (!matchedOption && rawVal) {
      const normalizedCat = normalizeCategoryValue(rawVal);
      if (normalizedCat) {
        const cleanCat = cleanStr(normalizedCat);
        matchedOption = options.find(opt => 
          opt === normalizedCat || 
          cleanStr(opt) === cleanCat ||
          cleanStr(opt).includes(cleanCat) ||
          cleanCat.includes(cleanStr(opt))
        );
      }
    }

    // 4. Result normalization
    if (!matchedOption && rawVal) {
      const lowerRaw = rawVal.toLowerCase();
      if (rawVal.includes('अनुत्तीर्ण') || rawVal.includes('फेल') || lowerRaw.includes('fail')) {
        matchedOption = options.find(o => o.includes('अनुत्तीर्ण')) || 'अनुत्तीर्ण (Failed)';
      } else if (rawVal.includes('उत्तीर्ण') || lowerRaw.includes('pass')) {
        matchedOption = options.find(o => o.includes('उत्तीर्ण'));
      } else if (rawVal.includes('पूरक') || lowerRaw.includes('supp')) {
        matchedOption = options.find(o => o.includes('पूरक'));
      }
    }

    // 5. Religion normalization
    if (!matchedOption && rawVal) {
      const normRel = normalizeReligion(rawVal);
      if (normRel) {
        matchedOption = options.find(o => o === normRel || cleanStr(o) === cleanStr(normRel));
      }
      if (!matchedOption) {
        if (rawVal === 'हिन्दु' || rawVal.includes('हिन्दू') || rawVal.includes('हिन्दु')) {
          matchedOption = options.find(o => o === 'हिन्दू');
        } else if (rawVal === 'इस्लाम' || rawVal.includes('मुस्लिम')) {
          matchedOption = options.find(o => o === 'मुस्लिम');
        } else if (rawVal === 'सीख' || rawVal.includes('सिख')) {
          matchedOption = options.find(o => o === 'सिख');
        }
      }
    }

    // 6. Gender normalization
    if (!matchedOption && rawVal) {
      const canonical = canonicalizeGender(rawVal);
      if (canonical) {
        matchedOption = options.find(o => o.toLowerCase() === canonical.toLowerCase());
      }
    }

    if (matchedOption) {
      selectedVal = matchedOption;
    }

    const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
      const val = e.target.value;
      let finalVal = val;
      if (isGender) {
        finalVal = canonicalizeGender(val) || val;
      }
      onChange(finalVal);
    };

    return (
      <div className={containerClass} data-guide={dataGuide}>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate" htmlFor={id}>
            {label}
          </label>
          {showBadge && (
            <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border ${getBadgeStyle(safeField.confidence)}`}>
              {safeField.confidence === 'Low' ? 'Needs Review' : safeField.confidence}
            </span>
          )}
        </div>

        <select
          id={id}
          value={selectedVal}
          onChange={handleSelectChange}
          className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg border bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${
            error
              ? 'border-red-400 dark:border-red-700'
              : isOCR && isLowOrBlank
                ? 'border-amber-400 dark:border-amber-700'
                : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          <option value="">-- {label.replace(/^\d+\.\s*/, '')} चुनें --</option>
          {selectedVal && !options.includes(selectedVal) && (
            <option value={selectedVal}>{selectedVal}</option>
          )}
          {options.map(opt => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        {error && (
          <span className="text-[10px] text-red-500 font-bold mt-1 block">{error}</span>
        )}
      </div>
    );
  }

  // Render Subcaste with Autocomplete & Dropdown
  if (type === 'autocomplete') {
    const datalistId = `subcaste-list-${label.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}`;
    const allOptions = Array.from(new Set([...dynamicOptions.map(o => o.trim()), ...options.map(o => o.trim()), ...COMMON_SUBCASTES])).filter(Boolean).sort();

    return (
      <div className={containerClass} data-guide={dataGuide}>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate" htmlFor={id}>
            {label}
          </label>
          {showBadge && (
            <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border ${getBadgeStyle(safeField.confidence)}`}>
              {safeField.confidence === 'Low' ? 'Needs Review' : safeField.confidence}
            </span>
          )}
        </div>

        <div className="space-y-1">
          <div className="relative">
            <HindiTranslitInput
              id={id}
              inputRef={inputDomRef}
              value={localVal}
              onChange={(val) => handleTextChange(val)}
              onFocus={handleFocus}
              onBlur={handleBlur}
              list={datalistId}
              placeholder={computedPlaceholder || 'उपजाति दर्ज करें (e.g. Bhil -> भील)'}
              className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg border bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                error
                  ? 'border-red-400 dark:border-red-700'
                  : isOCR && isLowOrBlank
                    ? 'border-amber-400 dark:border-amber-700'
                    : 'border-slate-300 dark:border-slate-700'
              }`}
              error={!!error}
            />
            <datalist id={datalistId}>
              {allOptions.map(opt => (
                <option key={opt} value={opt} />
              ))}
            </datalist>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-slate-400 shrink-0 font-medium">सुझाव:</span>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  handleTextChange(e.target.value);
                }
              }}
              className="text-[11px] py-1 px-2 border rounded-md border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 w-full focus:outline-none cursor-pointer"
            >
              <option value="">-- प्रमुख उपजातियां (Subcastes) --</option>
              {allOptions.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>
        </div>
        {error && (
          <span className="text-[10px] text-red-500 font-bold mt-1 block">{error}</span>
        )}
      </div>
    );
  }

  return (
    <div className={containerClass} data-guide={dataGuide}>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate" htmlFor={id}>
          {label}
        </label>
        {showBadge && (
          <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border ${getBadgeStyle(safeField.confidence)}`}>
            {safeField.confidence === 'Low' ? 'Needs Review' : safeField.confidence}
          </span>
        )}
      </div>

      {isHindi ? (
        <HindiTranslitInput
          id={id}
          inputRef={inputDomRef}
          value={localVal}
          onChange={(val) => handleTextChange(val)}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={computedPlaceholder}
          maxLength={computedMaxLength}
          className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg border bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            error
              ? 'border-red-400 dark:border-red-700'
              : isOCR && isLowOrBlank
                ? 'border-amber-400 dark:border-amber-700'
                : 'border-slate-300 dark:border-slate-700'
          }`}
          error={!!error}
        />
      ) : (
        <input
          ref={inputDomRef}
          id={id}
          type="text"
          value={localVal}
          onChange={(e) => handleTextChange(e.target.value, e.target.selectionStart)}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={computedPlaceholder}
          maxLength={computedMaxLength}
          className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg border bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            error
              ? 'border-red-400 dark:border-red-700'
              : isOCR && isLowOrBlank
                ? 'border-amber-400 dark:border-amber-700'
                : 'border-slate-300 dark:border-slate-700'
          }`}
        />
      )}

      {error && (
        <span className="text-[10px] text-red-500 font-bold mt-1 block">{error}</span>
      )}

      {duplicateAlert && (
        <div className="mt-1.5 p-1.5 rounded-lg bg-red-500/10 dark:bg-red-950/30 border border-red-500/30 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-1.5 shadow-sm">
          <svg className="w-4 h-4 shrink-0 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>{duplicateAlert}</span>
        </div>
      )}
    </div>
  );
};

export const RenderFieldInput = React.memo<RenderFieldInputProps>(
  RenderFieldInputBase,
  areRenderFieldInputPropsEqual
);

// Render Shield for Text Entry: Memoized Student Data Card Component
interface StudentRecordCardProps {
  currentRecord: ExtractedStudent;
  onUpdateFieldValue: (fieldKey: keyof ExtractedStudent, val: string) => void;
  scholarIndex: { 
    set: Set<string>; 
    names: Map<string, string>;
    tokens?: Set<string>;
    numMap?: Map<number, string>;
    nameSet?: Set<string>;
  };
  dynamicSubCastes: string[];
}

const DEFAULT_EXTRACTED_FIELD: ExtractedField = { value: '', confidence: 'Low' };

const StudentRecordCard = React.memo<StudentRecordCardProps>(({
  currentRecord,
  onUpdateFieldValue,
  scholarIndex,
  dynamicSubCastes
}) => {
  // Absolute structural fallback guards across all 21 chronological fields
  const safeRollNumber = currentRecord?.rollNumber || DEFAULT_EXTRACTED_FIELD;
  const safeSamagraId = currentRecord?.samagraId || DEFAULT_EXTRACTED_FIELD;
  const safeStudentName = currentRecord?.studentName || DEFAULT_EXTRACTED_FIELD;
  const safeDob = currentRecord?.dob || DEFAULT_EXTRACTED_FIELD;
  const safeGender = currentRecord?.gender || DEFAULT_EXTRACTED_FIELD;
  const safeReligion = currentRecord?.religion || DEFAULT_EXTRACTED_FIELD;
  const safeCaste = currentRecord?.caste || DEFAULT_EXTRACTED_FIELD;
  const safeSubCaste = currentRecord?.subCaste || DEFAULT_EXTRACTED_FIELD;
  const safeFatherName = currentRecord?.fatherName || DEFAULT_EXTRACTED_FIELD;
  const safeMotherName = currentRecord?.motherName || DEFAULT_EXTRACTED_FIELD;
  const safeMobile = currentRecord?.mobile || DEFAULT_EXTRACTED_FIELD;
  const safeAdmissionDate = currentRecord?.admissionDate || DEFAULT_EXTRACTED_FIELD;
  const safeTcIssueDate = currentRecord?.tcIssueDate || DEFAULT_EXTRACTED_FIELD;
  const safeApaarId = currentRecord?.apaarId || DEFAULT_EXTRACTED_FIELD;
  const safePenNumber = currentRecord?.penNumber || DEFAULT_EXTRACTED_FIELD;
  const safeClassName = currentRecord?.className || DEFAULT_EXTRACTED_FIELD;
  const safeSection = currentRecord?.section || DEFAULT_EXTRACTED_FIELD;
  const safeLastClassStudy = currentRecord?.lastClassStudy || DEFAULT_EXTRACTED_FIELD;
  const safeLastClassYear = currentRecord?.lastClassYear || DEFAULT_EXTRACTED_FIELD;
  const safeLastClassResult = currentRecord?.lastClassResult || DEFAULT_EXTRACTED_FIELD;
  const safeRemarks = currentRecord?.remarks || DEFAULT_EXTRACTED_FIELD;

  const rawScholar = ((currentRecord?.rollNumber || { value: '', confidence: 'Low' }).value || '').trim();
  const cleanScholar = cleanIdValue(rawScholar);
  const numScholar = extractNumericScholarNo(cleanScholar);
  const isDuplicateScholar = cleanScholar ? (
    scholarIndex.set.has(cleanScholar) || 
    (numScholar !== null && Boolean(scholarIndex.numMap?.has(numScholar)))
  ) : false;
  const existingName = isDuplicateScholar ? (
    scholarIndex.names.get(cleanScholar) || 
    (numScholar !== null ? scholarIndex.numMap?.get(numScholar) : undefined)
  ) : undefined;

  return (
    <div className="space-y-2">
      {/* Static Duplicate Warning Only - No interactive action panels */}
      {isDuplicateScholar && (
        <div className="p-2 mb-2 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center gap-2 text-amber-600 dark:text-amber-400 text-xs font-bold">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
          <span>
            Warning: Scholar / Roll No duplicate ({existingName || 'Student Name'})
          </span>
        </div>
      )}

      {/* Grid of the 21 Chronological Fields with Absolute Structural Fallback Guards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <RenderFieldInput
          key="rollNumber"
          label="1. Scholar / Roll No (दाखिल खारिज क्रमांक)"
          field={safeRollNumber}
          onChange={(val) => onUpdateFieldValue('rollNumber', val)}
          placeholder="e.g. 1024"
        />

        <RenderFieldInput
          key="samagraId"
          label="2. Samagra ID (समग्र आईडी)"
          field={safeSamagraId}
          onChange={(val) => onUpdateFieldValue('samagraId', val)}
          placeholder="000 000 000"
          maxLength={11}
        />

        <RenderFieldInput
          key="studentName"
          label="3. Student Name (विद्यार्थी का नाम)"
          field={safeStudentName}
          onChange={(val) => onUpdateFieldValue('studentName', val)}
          isHindi={true}
          placeholder="हिंदी में नाम"
        />

        <RenderFieldInput
          key="dob"
          label="4. Date of Birth (जन्म तिथि)"
          field={safeDob}
          onChange={(val) => onUpdateFieldValue('dob', val)}
          placeholder="DD-MM-YYYY"
        />

        <RenderFieldInput
          key="gender"
          label="5. Gender (लिंग)"
          field={safeGender}
          onChange={(val) => onUpdateFieldValue('gender', val)}
          type="select"
          options={GENDER_DROPDOWN_OPTIONS}
        />

        <RenderFieldInput
          key="religion"
          label="6. Religion (धर्म)"
          field={safeReligion}
          onChange={(val) => onUpdateFieldValue('religion', val)}
          type="select"
          options={RELIGION_DROPDOWN_OPTIONS}
        />

        <RenderFieldInput
          key="caste"
          label="7. Caste (जाति वर्ग)"
          field={safeCaste}
          onChange={(val) => onUpdateFieldValue('caste', val)}
          type="select"
          options={CASTE_CATEGORY_OPTIONS}
        />

        <RenderFieldInput
          key="subCaste"
          label="8. Sub-Caste (उप-जाति)"
          field={safeSubCaste}
          onChange={(val) => onUpdateFieldValue('subCaste', val)}
          type="autocomplete"
          dynamicOptions={dynamicSubCastes}
          isHindi={true}
          placeholder="उप-जाति"
        />

        <RenderFieldInput
          key="fatherName"
          label="9. Father Name (पिता का नाम)"
          field={safeFatherName}
          onChange={(val) => onUpdateFieldValue('fatherName', val)}
          isHindi={true}
          placeholder="पिता का नाम"
        />

        <RenderFieldInput
          key="motherName"
          label="10. Mother Name (माता का नाम)"
          field={safeMotherName}
          onChange={(val) => onUpdateFieldValue('motherName', val)}
          isHindi={true}
          placeholder="माता का नाम"
        />

        <RenderFieldInput
          key="mobile"
          label="11. Mobile (मोबाइल नंबर)"
          field={safeMobile}
          onChange={(val) => onUpdateFieldValue('mobile', val)}
          placeholder="10-digit Mobile"
          maxLength={10}
        />

        <RenderFieldInput
          key="admissionDate"
          label="12. Admission Date (प्रवेश दिनांक)"
          field={safeAdmissionDate}
          onChange={(val) => onUpdateFieldValue('admissionDate', val)}
          placeholder="DD-MM-YYYY"
        />

        <RenderFieldInput
          key="tcIssueDate"
          label="13. TC Issue Date (टीसी जारी दिनांक)"
          field={safeTcIssueDate}
          onChange={(val) => {
            onUpdateFieldValue('tcIssueDate', val);
            if (val && (!safeLastClassYear.value || safeLastClassYear.value.trim() === '')) {
              const derived = deriveLastClassYear(val);
              if (derived) onUpdateFieldValue('lastClassYear', derived);
            }
          }}
          placeholder="DD-MM-YYYY"
        />

        <RenderFieldInput
          key="apaarId"
          label="14. APAAR ID (अपार आईडी)"
          field={safeApaarId}
          onChange={(val) => onUpdateFieldValue('apaarId', val)}
          placeholder="0000 0000 0000"
          maxLength={14}
        />

        <RenderFieldInput
          key="penNumber"
          label="15. PEN Number (पेन नंबर)"
          field={safePenNumber}
          onChange={(val) => onUpdateFieldValue('penNumber', val)}
          placeholder="0000 0000 000"
          maxLength={13}
        />

        <RenderFieldInput
          key="className"
          label="16. Class (कक्षा)"
          field={safeClassName}
          onChange={(val) => onUpdateFieldValue('className', val)}
          type="select"
          options={CLASS_DROPDOWN_OPTIONS}
        />

        <RenderFieldInput
          key="section"
          label="17. Section (वर्ग / सेक्शन)"
          field={safeSection}
          onChange={(val) => onUpdateFieldValue('section', val)}
          placeholder="e.g. A, B"
        />

        <RenderFieldInput
          key="lastClassStudy"
          label="18. Last Class Studied (पूर्व कक्षा)"
          field={safeLastClassStudy}
          onChange={(val) => onUpdateFieldValue('lastClassStudy', val)}
          type="select"
          options={CLASS_DROPDOWN_OPTIONS}
        />

        <RenderFieldInput
          key="lastClassYear"
          label="19. Last Class Year (पूर्व वर्ष)"
          field={safeLastClassYear}
          onChange={(val) => onUpdateFieldValue('lastClassYear', val)}
          placeholder="e.g. 2024-2025"
        />

        <RenderFieldInput
          key="lastClassResult"
          label="20. Last Class Result (पूर्व कक्षा परिणाम)"
          field={safeLastClassResult}
          onChange={(val) => onUpdateFieldValue('lastClassResult', val)}
          type="select"
          options={LAST_CLASS_RESULT_OPTIONS}
        />

        <RenderFieldInput
          key="remarks"
          label="21. Remarks (टिप्पणी — पृथक होने का कारण)"
          field={safeRemarks}
          onChange={(val) => onUpdateFieldValue('remarks', val)}
          isHindi={true}
          placeholder="पृथक होने का कारण"
        />
      </div>
    </div>
  );
});

export default AIRegisterOcrScan;
