/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Users, UserPlus, FileUp, Database, Settings, Info, BookOpen,
  Search, Grid, List, ArrowUpDown, ChevronLeft, ChevronRight, ChevronDown, User, Laptop,
  Trash2, Edit3, Share2, Printer, CheckCircle, 
  Download, Upload, AlertCircle, RefreshCw, Moon, Sun, Monitor,
  Plus, X, HelpCircle, FileSpreadsheet, Check, Eye, EyeOff, Sparkles, FileText, Sliders, Maximize2, Copy,
  Key, ShieldCheck, LogOut, Lock, UserCheck, Image, Wifi, WifiOff, Filter, Home, Menu, Minimize2
} from 'lucide-react';
import { APP_CONFIG, CURRENT_VERSION, DYNAMIC_BUILD_NUMBER } from './config/version';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';
import { db, getChangeCounter, incrementChangeCounter, resetChangeCounter, triggerAutomaticBackup, triggerManualBackup, restoreFromBackupPayload, deleteBackupItem, wipeEntireDatabase, searchStudents, pushDatabaseToServer, pullDatabaseFromServer, checkAndSyncWithServer, ensureDefaultUsers, sanitizeUser, normalizeHindiText, normalizeHindiForSearch, normalizeClassName, migrateAndRecoverData, getStudentUniqueKey, getStudentSession, getStudentGender, getStudentCategory, addPendingDeletedKey, clearPendingDeletedKeys, recordStudentDeletionKeys, removePendingDeletedKeysForScholar, addPendingDeletedUserId, removePendingDeletedUserId, deduplicateStudentsList, extractNumericScholarNo, getStudentRegister as getStudentRegisterDB, getStudentsForRegister as getStudentsForRegisterDB, sortStudentsByScholarNo, verifyDatabaseIntegrity, addAuditLog, getAuditLogs, clearAuditLogs, isGhostOrDummyStudentRecord, DEFAULT_STUDENT_REGISTERS, parseValidStudentRegisters, withDbSyncLock } from './db';
import {
  subscribeCloudSyncStatus,
  fetchAuthenticatedSseTicket,
  hydratePortalSessionFromServer,
  isCloudAuthSignedIn,
  setPortalSyncToken,
  clearPortalSyncToken,
} from './lib/cloudSqlSync';
import { Student, ViewMode, SearchFilters, ImportSummary, AppUser, UserPermissions, StudentRegister, StudentAuditLog } from './types';
import { createStudentSearchMatcher, useDebouncedValue } from './lib/studentSearch';
import { motion, AnimatePresence } from 'motion/react';
import HindiTranslitInput, { transliterateTextToHindi } from './components/HindiTranslitInput';
import NeonBackground from './components/NeonBackground';
import { CleanTimeDateWidget, CleanTimeWidget, CleanDateWidget } from './components/CleanTimeDateWidget';
import RegisterConfigModal from './components/RegisterConfigModal';
import { CloudBackupManager } from './components/CloudBackupManager';
import DatabaseHealthPanel from './components/DatabaseHealthPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppModal, AppConfirmModal } from './components/AppModal';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { 
  getPrimaryDriveAccount, 
  syncPersistentDriveAccountFromServer,
  restorePersistentDriveSession,
  startAutoBackupScheduler,
  stopAutoBackupScheduler,
  setSchedulerStudents,
  addSchedulerStatusListener
} from './lib/googleDriveSync';
import { preloadGoogleIdentityServices } from './lib/firebaseAuth';
import { syncOcrDraftOnAppBoot } from './lib/ocrDraftSync';
import { 
  EducationHeroVector, CertificateBadgeVector, DirectoryEmptyVector,
  RegisterStudentVector, StudentRegistryVector, ExcelCsvHubVector, BackupRestoreVector,
  TransferCertificateVector, IdCardPhotoVector, SettingsConfigVector, ReportsAnalyticsVector,
  UserPermissionsVector, PrintRegisterVector, OfflineDatabaseVector, SearchStudentVector,
  StudentDetailsVector, CharacterCertificateVector, PassportPhotoMakerVector, ImportExcelVector,
  ExportExcelVector, ImportCsvVector, ExportCsvVector, IndexRegisterVector, NotificationsVector,
  AboutPortalVector, HelpSupportVector, BackupVector, RestoreVector,
  RegisterManagementVector, StudentStatsVector, CategoryStatsVector, AIRegisterOcrVector,
  ExcelStreamingDatabaseVector, SchoolboyAvatarVector, SchoolgirlAvatarVector, TotalStudentsAvatarVector,
  EmptyLedgerMagnifierVector, FiveStarCharacterMedalVector, SecurityShieldKeysVector,
  DeveloperCrownVector, OperatorClerkVector, EnrollmentGrowthRocketVector, SchoolBuildingFacadeVector,
  CloudDriveSyncVector, DatabaseHealthShieldVector, IncomeTaxApaVector
} from './components/EducationalVectors';
import { IncomeTaxModule } from './components/IncomeTaxModule';
import AIRegisterOcrScan, {
  COMMON_SUBCASTES,
  RELIGION_DROPDOWN_OPTIONS,
  CLASS_DROPDOWN_OPTIONS,
  SECTION_DROPDOWN_OPTIONS,
  GENDER_DROPDOWN_OPTIONS,
  RenderFieldInput,
  deriveLastClassYear
} from './components/AIRegisterOcrScan';

export const LAST_CLASS_RESULT_OPTIONS = [
  'उत्तीर्ण (Passed)',
  'अनुत्तीर्ण (Failed)',
  'पूरक (Supplementary)'
];

export const CASTE_CATEGORY_OPTIONS = [
  'अनुसूचित जनजाति',
  'अनुसूचित जाति',
  'अन्य पिछड़ा वर्ग',
  'सामान्य'
];
import { 
  normalizeCategoryToHindi, 
  formatCategoryHindi, 
  StandardHindiCategory, 
  HINDI_CATEGORIES 
} from './lib/categoryStandardizer';
import { GlobalAiModelProvisioningCard } from './components/GlobalAiModelProvisioningCard';
import { AnimatedSearchBox } from './components/AnimatedSearchBox';
import { NumericCaptcha, generateRandomNumericCaptcha } from './components/NumericCaptcha';
import { useGlobalDelete } from './components/GlobalDeleteSystem';
import { TiltCard } from './components/TiltCard';
import { LedgerBookCard } from './components/LedgerBookCard';
import { formatSamagraId, formatApaarId, formatPenNumber, cleanIdValue, canonicalizeGender } from './lib/idFormatters';
import { HudStatCard } from './components/HudStatCard';
import { HudActionTile } from './components/HudActionTile';
import { PortalModulesCircleDiagram } from './components/PortalModulesCircleDiagram';
import { OdometerNumber } from './components/OdometerNumber';
import { FlightProgressBar } from './components/FlightProgressBar';
import { ScholarRegisterPage } from './components/ScholarRegisterPage';


// Male & Female User vector icons matching modern UI standards
const MaleUserIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const FemaleUserIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
    <path d="M9 11.5c.83 1.5 2.17 2.5 3 2.5s2.17-1 3-2.5" />
  </svg>
);

const DEFAULT_SCHOOL_EMBLEM_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400"><circle cx="200" cy="200" r="176" fill="none" stroke="%232563eb" stroke-width="8"/><circle cx="200" cy="200" r="142" fill="none" stroke="%233b82f6" stroke-width="4"/><path id="textCircle" fill="none" d="M 200,356 A 156,156 0 1,1 200,44 A 156,156 0 1,1 200,356" /><text font-family="'Poppins', 'Noto Sans Devanagari', sans-serif" font-size="17" font-weight="900" fill="%232563eb" text-anchor="middle"><textPath href="%23textCircle" startOffset="50%">★ शासकीय मॉडल उ.मा.वि. जिला धार (म.प्र.) ★</textPath></text><circle cx="200" cy="200" r="102" fill="none" stroke="%232563eb" stroke-width="4"/><path d="M200 135 L218 175 L260 175 L226 200 L239 240 L200 216 L161 240 L174 200 L140 175 L182 175 Z" fill="%23eab308"/><text x="200" y="274" font-family="'Poppins', 'Noto Sans Devanagari', sans-serif" font-size="19" font-weight="900" fill="%232563eb" text-anchor="middle">मध्य प्रदेश शासन</text></svg>`;

// Helper to convert any date string from import to YYYY-MM-DD format for storage
const parseDateToYYYYMMDD = (dateVal: any): string => {
  if (!dateVal) return '';
  const str = dateVal.toString().trim();
  if (!str) return '';

  // Check if it's an Excel serial date number
  if (/^\d{5}$/.test(str)) {
    const serial = parseInt(str, 10);
    const utcDays = serial - 25569;
    const date = new Date(utcDays * 86400 * 1000);
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Check DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    return `${y}-${m}-${d}`;
  }

  // Check YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymdMatch) {
    const y = ymdMatch[1];
    const m = ymdMatch[2].padStart(2, '0');
    const d = ymdMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Fallback to standard JS Date parsing if possible
  try {
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  } catch (e) {}

  return str; // Return as-is if unrecognized
};

// Helper to convert YYYY-MM-DD format or ISO date strings to DD-MM-YYYY for display/export
const formatDateToDDMMYYYY = (dateVal: any): string => {
  if (!dateVal) return '';
  let str = dateVal.toString().trim();
  if (!str) return '';

  if (str.includes('T')) {
    str = str.split('T')[0];
  }

  // If it's already DD-MM-YYYY
  if (/^\d{2}-\d{2}-\d{4}$/.test(str)) {
    return str;
  }

  // If it is YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymdMatch) {
    const y = ymdMatch[1];
    const m = ymdMatch[2].padStart(2, '0');
    const d = ymdMatch[3].padStart(2, '0');
    return `${d}-${m}-${y}`;
  }

  // If it's DD/MM/YYYY
  const dmySlashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmySlashMatch) {
    const d = dmySlashMatch[1].padStart(2, '0');
    const m = dmySlashMatch[2].padStart(2, '0');
    const y = dmySlashMatch[3];
    return `${d}-${m}-${y}`;
  }

  // If numeric timestamp
  if (!isNaN(Number(str)) && Number(str) > 1000000000) {
    const dObj = new Date(Number(str));
    if (!isNaN(dObj.getTime())) {
      const y = dObj.getFullYear();
      const m = String(dObj.getMonth() + 1).padStart(2, '0');
      const d = String(dObj.getDate()).padStart(2, '0');
      return `${d}-${m}-${y}`;
    }
  }

  return str;
};

const HINDI_NUMBERS: Record<number, string> = {
  1: 'एक', 2: 'दो', 3: 'तीन', 4: 'चार', 5: 'पाँच', 6: 'छह', 7: 'सात', 8: 'आठ', 9: 'नौ', 10: 'दस',
  11: 'ग्यारह', 12: 'बारह', 13: 'तेरह', 14: 'चौदह', 15: 'पंद्रह', 16: 'सोलह', 17: 'सत्रह', 18: 'अठारह', 19: 'उन्नीस', 20: 'बीस',
  21: 'इक्कीस', 22: 'बाईस', 23: 'तेईस', 24: 'चौबीस', 25: 'पच्चीस', 26: 'छब्बीस', 27: 'सत्ताईस', 28: 'अट्ठाईस', 29: 'उनतीस', 30: 'तीस',
  31: 'इकतीस', 32: 'बत्तीस', 33: 'तैंतीस', 34: 'चौंतीस', 35: 'पैंतीस', 36: 'छत्तीस', 37: 'सैंतीस', 38: 'अड़तीस', 39: 'उनतालीस', 40: 'चालीस',
  41: 'इकतालीस', 42: 'बयालीस', 43: 'तैंतालीस', 44: 'चतुर्मास', 45: 'पैंतालीस', 46: 'छियालीस', 47: 'सैंतालीस', 48: 'अड़तालीस', 49: 'उनचास', 50: 'पचास',
  51: 'इक्यावन', 52: 'बावन', 53: 'तिरेपन', 54: 'चौवन', 55: 'पचपन', 56: 'छप्पन', 57: 'सत्तावन', 58: 'अट्ठावन', 59: 'उनसठ', 60: 'साठ',
  61: 'इकसठ', 62: 'बासठ', 63: 'तिरसठ', 64: 'चौंसठ', 65: 'पैंसठ', 66: 'छियासठ', 67: 'सरसठ', 68: 'अड़सठ', 69: 'उनहत्तर', 70: 'सत्तर',
  71: 'इकहत्तर', 72: 'बहत्तर', 73: 'तिहत्तर', 74: 'चौहत्तर', 75: 'पचहत्तर', 76: 'छहत्तर', 77: 'सतहत्तर', 78: 'अठहत्तर', 79: 'उन्यासी', 80: 'अस्सी',
  81: 'इक्यासी', 82: 'बयासी', 83: 'तिरासी', 84: 'चौरासी', 85: 'पचासी', 86: 'छियासी', 87: 'सत्तासी', 88: 'अठासी', 89: 'नवासी', 90: 'नब्बे',
  91: 'इक्यानवे', 92: 'बानवे', 93: 'तिरानवे', 94: 'चौरानवे', 95: 'पंचानवे', 96: 'छियानवे', 97: 'सत्तानवे', 98: 'अट्ठानवे', 99: 'निन्यानवे'
};

const HINDI_MONTHS: Record<number, string> = {
  1: 'जनवरी', 2: 'फरवरी', 3: 'मार्च', 4: 'अप्रैल', 5: 'मई', 6: 'जून',
  7: 'जुलाई', 8: 'अगस्त', 9: 'सितंबर', 10: 'अक्टूबर', 11: 'नवंबर', 12: 'दिसंबर'
};

const convertYearToHindi = (year: number): string => {
  if (year >= 2000 && year < 2100) {
    const remainder = year - 2000;
    if (remainder === 0) return 'दो हजार';
    return `दो हजार ${HINDI_NUMBERS[remainder] || remainder}`;
  }
  if (year >= 1900 && year < 2000) {
    const remainder = year - 1900;
    return `उन्नीस सौ ${HINDI_NUMBERS[remainder] || remainder}`;
  }
  return year.toString();
};

const cleanDobInWords = (str: string | undefined | null): string => {
  if (!str) return '';
  return str.replace(/\s*सन्\s*/g, ' ').replace(/\s+/g, ' ').trim();
};

const convertDateToHindiWords = (dateStr: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split(/[-/]/);
  if (parts.length !== 3) return '';
  
  let day = 0;
  let month = 0;
  let year = 0;
  
  if (parts[0].length === 4) {
    year = parseInt(parts[0], 10);
    month = parseInt(parts[1], 10);
    day = parseInt(parts[2], 10);
  } else {
    day = parseInt(parts[0], 10);
    month = parseInt(parts[1], 10);
    year = parseInt(parts[2], 10);
  }
  
  if (isNaN(day) || isNaN(month) || isNaN(year)) return '';
  
  const dayWord = HINDI_NUMBERS[day] || day.toString();
  const monthWord = HINDI_MONTHS[month] || month.toString();
  const yearWord = convertYearToHindi(year);
  
  return cleanDobInWords(`${dayWord} ${monthWord} ${yearWord}`);
};

const generateRandomCaptcha = (): string => {
  return generateRandomNumericCaptcha();
};

const maskDateInput = (value: string, previousValue: string = ''): string => {
  // Remove anything that is not a digit
  const clean = value.replace(/[^\d]/g, '');
  
  // If user is deleting (previous length is greater), just let them delete
  if (value.length < previousValue.length) {
    // If we just deleted a hyphen, delete the preceding character as well
    if (previousValue.endsWith('-') && !value.endsWith('-')) {
      return value.slice(0, -1);
    }
    return value;
  }
  
  const len = clean.length;
  if (len <= 2) {
    if (len === 2) return `${clean}-`;
    return clean;
  } else if (len <= 4) {
    if (len === 4) return `${clean.slice(0, 2)}-${clean.slice(2, 4)}-`;
    return `${clean.slice(0, 2)}-${clean.slice(2)}`;
  } else {
    return `${clean.slice(0, 2)}-${clean.slice(2, 4)}-${clean.slice(4, 8)}`;
  }
};

let poppinsRegularBase64: string | null = null;
let poppinsBoldBase64: string | null = null;

const loadPoppinsFonts = async () => {
  if (poppinsRegularBase64 && poppinsBoldBase64) return { reg: poppinsRegularBase64, bold: poppinsBoldBase64 };
  
  try {
    const regularUrl = 'https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Regular.ttf';
    const boldUrl = 'https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Bold.ttf';
    
    const fetchWithTimeout = async (url: string, timeoutMs = 3500) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.arrayBuffer();
      } catch (e) {
        clearTimeout(timer);
        throw e;
      }
    };

    const [regRes, boldRes] = await Promise.all([
      fetchWithTimeout(regularUrl),
      fetchWithTimeout(boldUrl)
    ]);
    
    const arrayBufferToBase64 = (buffer: ArrayBuffer) => {
      let binary = '';
      const bytes = new Uint8Array(buffer);
      const chunkSize = 8192;
      for (let i = 0; i < bytes.byteLength; i += chunkSize) {
        const sub = bytes.subarray(i, i + chunkSize);
        binary += String.fromCharCode.apply(null, sub as any);
      }
      return window.btoa(binary);
    };
    
    poppinsRegularBase64 = arrayBufferToBase64(regRes);
    poppinsBoldBase64 = arrayBufferToBase64(boldRes);
    
    return { reg: poppinsRegularBase64, bold: poppinsBoldBase64 };
  } catch (err) {
    console.warn('Failed to load Poppins font from GitHub CDN. Falling back to default typography.', err);
    return null;
  }
};

const applyDocFont = async (doc: any) => {
  const fonts = await loadPoppinsFonts();
  if (fonts) {
    doc.addFileToVFS('Poppins-Regular.ttf', fonts.reg);
    doc.addFont('Poppins-Regular.ttf', 'Poppins', 'normal');
    doc.addFileToVFS('Poppins-Bold.ttf', fonts.bold);
    doc.addFont('Poppins-Bold.ttf', 'Poppins', 'bold');
    doc.setFont('Poppins', 'normal');
    return 'Poppins';
  } else {
    doc.setFont('Helvetica', 'normal');
    return 'Helvetica';
  }
};

const colorPresets = {
  blue: {
    primary: 'blue',
    name: 'Classic Blue',
    colorCode: '#2563eb',
    bg: 'bg-blue-600',
    hoverBg: 'hover:bg-blue-700',
    text: 'text-blue-600 dark:text-blue-400',
    lightBg: 'bg-blue-50 dark:bg-blue-950/20',
    border: 'border-blue-600 dark:border-blue-400',
    ring: 'focus:ring-blue-500',
    focusRing: 'focus:ring-blue-500 focus:border-blue-500',
    gradient: 'from-blue-600 to-indigo-600',
    badge: 'bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50',
    accentText: 'text-blue-700 dark:text-blue-300',
    accentHover: 'hover:text-blue-800 dark:hover:text-blue-200',
    btnGhost: 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30',
    bgLightBorder: 'border-blue-100 dark:border-blue-900/60',
  },
  violet: {
    primary: 'violet',
    name: 'Royal Purple',
    colorCode: '#7c3aed',
    bg: 'bg-violet-600',
    hoverBg: 'hover:bg-violet-700',
    text: 'text-violet-600 dark:text-violet-400',
    lightBg: 'bg-violet-50 dark:bg-violet-950/20',
    border: 'border-violet-600 dark:border-violet-400',
    ring: 'focus:ring-violet-500',
    focusRing: 'focus:ring-violet-500 focus:border-violet-500',
    gradient: 'from-violet-600 to-fuchsia-600',
    badge: 'bg-violet-50 dark:bg-violet-950/30 text-violet-600 dark:text-violet-400 border-violet-100 dark:border-violet-900/50',
    accentText: 'text-violet-700 dark:text-violet-300',
    accentHover: 'hover:text-violet-800 dark:hover:text-violet-200',
    btnGhost: 'text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/30',
    bgLightBorder: 'border-violet-100 dark:border-violet-900/60',
  },
  emerald: {
    primary: 'emerald',
    name: 'Emerald Green',
    colorCode: '#059669',
    bg: 'bg-emerald-600',
    hoverBg: 'hover:bg-emerald-700',
    text: 'text-emerald-600 dark:text-emerald-400',
    lightBg: 'bg-emerald-50 dark:bg-emerald-950/20',
    border: 'border-emerald-600 dark:border-emerald-400',
    ring: 'focus:ring-emerald-500',
    focusRing: 'focus:ring-emerald-500 focus:border-emerald-500',
    gradient: 'from-emerald-600 to-teal-600',
    badge: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/50',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    accentHover: 'hover:text-emerald-800 dark:hover:text-emerald-200',
    btnGhost: 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30',
    bgLightBorder: 'border-emerald-100 dark:border-emerald-900/60',
  },
  amber: {
    primary: 'amber',
    name: 'Sunset Amber',
    colorCode: '#d97706',
    bg: 'bg-amber-600',
    hoverBg: 'hover:bg-amber-700',
    text: 'text-amber-600 dark:text-amber-400',
    lightBg: 'bg-amber-50 dark:bg-amber-950/20',
    border: 'border-amber-600 dark:border-amber-400',
    ring: 'focus:ring-amber-500',
    focusRing: 'focus:ring-amber-500 focus:border-amber-500',
    gradient: 'from-amber-500 to-orange-600',
    badge: 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-900/50',
    accentText: 'text-amber-700 dark:text-amber-300',
    accentHover: 'hover:text-amber-800 dark:hover:text-amber-200',
    btnGhost: 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30',
    bgLightBorder: 'border-amber-100 dark:border-amber-900/60',
  },
  rose: {
    primary: 'rose',
    name: 'Elegant Rose',
    colorCode: '#e11d48',
    bg: 'bg-rose-600',
    hoverBg: 'hover:bg-rose-700',
    text: 'text-rose-600 dark:text-rose-400',
    lightBg: 'bg-rose-50 dark:bg-rose-950/20',
    border: 'border-rose-600 dark:border-rose-400',
    ring: 'focus:ring-rose-500',
    focusRing: 'focus:ring-rose-500 focus:border-rose-500',
    gradient: 'from-rose-600 to-pink-600',
    badge: 'bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/50',
    accentText: 'text-rose-700 dark:text-rose-300',
    accentHover: 'hover:text-rose-800 dark:hover:text-rose-200',
    btnGhost: 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30',
    bgLightBorder: 'border-rose-100 dark:border-rose-900/60',
  },
  indigo: {
    primary: 'indigo',
    name: 'Cosmic Indigo',
    colorCode: '#4f46e5',
    bg: 'bg-indigo-600',
    hoverBg: 'hover:bg-indigo-700',
    text: 'text-indigo-600 dark:text-indigo-400',
    lightBg: 'bg-indigo-50 dark:bg-indigo-950/20',
    border: 'border-indigo-600 dark:border-indigo-400',
    ring: 'focus:ring-indigo-500',
    focusRing: 'focus:ring-indigo-500 focus:border-indigo-500',
    gradient: 'from-indigo-600 to-violet-600',
    badge: 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border-indigo-100 dark:border-indigo-900/50',
    accentText: 'text-indigo-700 dark:text-indigo-300',
    accentHover: 'hover:text-indigo-800 dark:hover:text-indigo-200',
    btnGhost: 'text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30',
    bgLightBorder: 'border-indigo-100 dark:border-indigo-900/60',
  },
  cyan: {
    primary: 'cyan',
    name: 'Ocean Cyan',
    colorCode: '#0891b2',
    bg: 'bg-cyan-600',
    hoverBg: 'hover:bg-cyan-700',
    text: 'text-cyan-600 dark:text-cyan-400',
    lightBg: 'bg-cyan-50 dark:bg-cyan-950/20',
    border: 'border-cyan-600 dark:border-cyan-400',
    ring: 'focus:ring-cyan-500',
    focusRing: 'focus:ring-cyan-500 focus:border-cyan-500',
    gradient: 'from-cyan-600 to-blue-600',
    badge: 'bg-cyan-50 dark:bg-cyan-950/30 text-cyan-600 dark:text-cyan-400 border-cyan-100 dark:border-cyan-900/50',
    accentText: 'text-cyan-700 dark:text-cyan-300',
    accentHover: 'hover:text-cyan-800 dark:hover:text-cyan-200',
    btnGhost: 'text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/30',
    bgLightBorder: 'border-cyan-100 dark:border-cyan-900/60',
  }
};

const TransparentLogoImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ src, alt, className, style }) => {
  const [processedSrc, setProcessedSrc] = useState<string>(src);

  useEffect(() => {
    if (!src) return;
    setProcessedSrc(src);
    let isMounted = true;

    try {
      const img = new window.Image();
      if (src.startsWith('http://') || src.startsWith('https://')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        try {
          const maxDim = 500;
          let w = img.width || 300;
          let h = img.height || 300;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;

          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          ctx.drawImage(img, 0, 0, w, h);
          const imgData = ctx.getImageData(0, 0, w, h);
          const data = imgData.data;

          // Single fast pass to turn white/near-white background transparent
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            if (r > 200 && g > 200 && b > 200) {
              data[i + 3] = 0; // Alpha = 0
            }
          }

          ctx.putImageData(imgData, 0, 0);
          const res = canvas.toDataURL('image/png');
          if (isMounted && res) {
            setProcessedSrc(res);
          }
        } catch (err) {
          console.warn("Background removal notice:", err);
          if (isMounted) setProcessedSrc(src);
        }
      };
      img.onerror = () => {
        if (isMounted) setProcessedSrc(src);
      };

      img.src = src;
    } catch (e) {
      if (isMounted) setProcessedSrc(src);
    }

    return () => {
      isMounted = false;
    };
  }, [src]);

  return (
    <img
      src={processedSrc || src}
      alt={alt}
      className={className}
      style={style}
      onError={(e) => {
        (e.target as HTMLImageElement).src = src;
      }}
    />
  );
};

export type TabId = 'dashboard' | 'tc' | 'directory' | 'add' | 'import' | 'backup' | 'settings' | 'users' | 'about' | 'student-stats' | 'category-stats' | 'registers' | 'ocr' | 'income-tax';

export interface DeepLinkParams {
  tab?: TabId | string;
  viewStudentId?: string | number;
  studentId?: string | number;
  editStudentId?: string | number;
  tcStudentId?: string | number;
  registerId?: string;
  categoryClass?: string;
  categoryGender?: string;
  categoryName?: string;
  categorySession?: string;
}

export const createDeepLinkUrl = (params: DeepLinkParams) => {
  try {
    const url = new URL(window.location.origin + window.location.pathname);
    if (params.tab && params.tab !== 'dashboard') {
      url.searchParams.set('tab', params.tab);
    }
    if (params.viewStudentId) url.searchParams.set('viewStudentId', String(params.viewStudentId));
    if (params.studentId) url.searchParams.set('studentId', String(params.studentId));
    if (params.editStudentId) url.searchParams.set('editStudentId', String(params.editStudentId));
    if (params.tcStudentId) url.searchParams.set('tcStudentId', String(params.tcStudentId));
    if (params.registerId) url.searchParams.set('registerId', params.registerId);
    if (params.categoryClass) url.searchParams.set('categoryClass', params.categoryClass);
    if (params.categoryGender) url.searchParams.set('categoryGender', params.categoryGender);
    if (params.categoryName) url.searchParams.set('categoryName', params.categoryName);
    if (params.categorySession) url.searchParams.set('categorySession', params.categorySession);
    return url.toString();
  } catch (e) {
    return window.location.href;
  }
};

export const openAppInNewTab = (params: DeepLinkParams) => {
  const url = createDeepLinkUrl(params);
  window.open(url, '_blank');
};

const getInitialTabFromUrl = (): TabId => {
  try {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as TabId;
    const validTabs: TabId[] = [
      'dashboard', 'tc', 'directory', 'add', 'import', 'backup', 
      'settings', 'users', 'about', 'student-stats', 'category-stats', 
      'registers', 'ocr', 'income-tax'
    ];
    if (tabParam && validTabs.includes(tabParam)) {
      return tabParam;
    }
    if (params.get('viewStudentId') || params.get('studentId')) return 'directory';
    if (params.get('editStudentId')) return 'add';
    if (params.get('tcStudentId')) return 'tc';
    if (params.get('registerId')) return 'registers';
    if (params.get('categoryClass') || params.get('categoryGender')) return 'category-stats';
  } catch (e) {}
  return 'dashboard';
};

export default function App() {
  // Navigation & UI States
  const [activeTab, setActiveTab] = useState<TabId>(getInitialTabFromUrl);
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    try {
      return (localStorage.getItem('sms_app_theme') as 'light' | 'dark' | 'system') || 'light';
    } catch (e) {
      return 'light';
    }
  });

  // Google Drive Connection State
  const [isDriveConnected, setIsDriveConnected] = useState<boolean>(() => {
    const acc = getPrimaryDriveAccount();
    return Boolean(acc);
  });

  useEffect(() => {
    const refreshDriveConnection = () => {
      const acc = getPrimaryDriveAccount();
      setIsDriveConnected(Boolean(acc));
    };

    preloadGoogleIdentityServices().catch(() => {});
    restorePersistentDriveSession().then(acc => {
      setIsDriveConnected(Boolean(acc));
    });

    window.addEventListener('drive-accounts-updated', refreshDriveConnection);
    return () => {
      window.removeEventListener('drive-accounts-updated', refreshDriveConnection);
    };
  }, []);
  

  
  // Scholar Register Management State (6 Preconfigured Registers)
  const [registers, setRegisters] = useState<StudentRegister[]>(() => {
    try {
      const saved = localStorage.getItem('student_registers');
      const parsed = parseValidStudentRegisters(saved);
      if (parsed) {
        // If old default unconfigured data exists (e.g. reg-2 scholarFrom is 0), replace with the 6 preconfigured defaults
        const isOldUnconfigured = parsed.some((r: any) => r.id === 'reg-2' && r.scholarFrom === 0);
        if (!isOldUnconfigured) return parsed;
      }
    } catch (e) {}
    return DEFAULT_STUDENT_REGISTERS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('student_registers', JSON.stringify(registers));
    } catch (e) {}
  }, [registers]);

  // Register Detail View Modal State
  const [viewingRegister, setViewingRegister] = useState<StudentRegister | null>(null);
  const [registerSearchQuery, setRegisterSearchQuery] = useState<string>('');
  const [registerPage, setRegisterPage] = useState<number>(1);
  const [registerPageSize, setRegisterPageSize] = useState<number>(20);

  // Settings Register Edit Modal State
  const [editingRegister, setEditingRegister] = useState<StudentRegister | null>(null);
  const [showRegisterModal, setShowRegisterModal] = useState<boolean>(false);
  const [targetRegisterForConfig, setTargetRegisterForConfig] = useState<string | null>(null);
  const [targetRegisterForDelete, setTargetRegisterForDelete] = useState<string | null>(null);
  const [registerAddNew, setRegisterAddNew] = useState<boolean>(false);
  const [registerFormError, setRegisterFormError] = useState<string>('');

  // Helper function: Find register for a student based on Scholar / Roll Number strictly mathematically
  const getStudentRegister = (scholarNoVal: any, registersList: StudentRegister[] = registers): StudentRegister | null => {
    return getStudentRegisterDB(scholarNoVal, registersList);
  };

  // Helper function: Get students assigned to a specific register, sorted strictly and mathematically by scholar number
  const getStudentsForRegister = (r: StudentRegister, students: Student[] = allStudents): Student[] => {
    return getStudentsForRegisterDB(r, students);
  };


  // Auth & User Management States
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    try {
      const savedUserId = localStorage.getItem('sms_current_user_id');
      const savedUserData = localStorage.getItem('sms_current_user_data');
      if (savedUserId && savedUserData) {
        const parsed = JSON.parse(savedUserData);
        if (parsed && (parsed.id || parsed.username)) {
          const sanitized = sanitizeUser(parsed);
          const perms: UserPermissions = {
            canAddStudent: Boolean(sanitized.permissions?.canAddStudent),
            canEditStudent: Boolean(sanitized.permissions?.canEditStudent),
            canDeleteStudent: Boolean(sanitized.permissions?.canDeleteStudent),
            canGenerateTC: Boolean(sanitized.permissions?.canGenerateTC),
            canManageUsers: Boolean(sanitized.permissions?.canManageUsers),
            canBackupRestore: Boolean(sanitized.permissions?.canBackupRestore),
            canAccessDashboard: sanitized.permissions?.canAccessDashboard !== undefined ? sanitized.permissions.canAccessDashboard : true,
            canAccessDirectory: sanitized.permissions?.canAccessDirectory !== undefined ? sanitized.permissions.canAccessDirectory : true,
            canAccessAddStudent: sanitized.permissions?.canAccessAddStudent !== undefined ? sanitized.permissions.canAccessAddStudent : true,
            canAccessOcr: sanitized.permissions?.canAccessOcr !== undefined ? sanitized.permissions.canAccessOcr : true,
            canAccessRegisters: sanitized.permissions?.canAccessRegisters !== undefined ? sanitized.permissions.canAccessRegisters : true,
            canAccessTc: sanitized.permissions?.canAccessTc !== undefined ? sanitized.permissions.canAccessTc : true,
            canAccessUsers: sanitized.permissions?.canAccessUsers !== undefined ? sanitized.permissions.canAccessUsers : (sanitized.role === 'Admin'),
            canAccessBackup: sanitized.permissions?.canAccessBackup !== undefined ? sanitized.permissions.canAccessBackup : (sanitized.role === 'Admin'),
            canAccessSettings: sanitized.permissions?.canAccessSettings !== undefined ? sanitized.permissions.canAccessSettings : (sanitized.role === 'Admin'),
            ...sanitized.permissions
          };
          return { ...sanitized, permissions: perms };
        }
      }
    } catch (e) {}
    return null;
  });
  const [usersList, setUsersList] = useState<AppUser[]>([]);
  const [auditLogsList, setAuditLogsList] = useState<StudentAuditLog[]>([]);
  const [showAuditLogModal, setShowAuditLogModal] = useState<boolean>(false);
  const [isAdminDropdownOpen, setIsAdminDropdownOpen] = useState<boolean>(false);
  const [showAboutModal, setShowAboutModal] = useState<boolean>(false);
  const [showMyProfileModal, setShowMyProfileModal] = useState<boolean>(false);
  const [appConfirmDialog, setAppConfirmDialog] = useState<{
    title: string;
    message: React.ReactNode;
    tone: 'danger' | 'warning' | 'emerald' | 'info';
    confirmLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [isAppConfirmRunning, setIsAppConfirmRunning] = useState<boolean>(false);
  const adminDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (adminDropdownRef.current && !adminDropdownRef.current.contains(event.target as Node)) {
        setIsAdminDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveHorizontalDropdown(null);
        setIsAdminDropdownOpen(false);
        setShowAboutModal(false);
        setShowMyProfileModal(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (currentUser) {
      const sanitized = sanitizeUser(currentUser);
      if (sanitized.fullName !== currentUser.fullName) {
        setCurrentUser(sanitized);
        localStorage.setItem('sms_current_user_data', JSON.stringify(sanitized));
      }
    }
  }, [currentUser]);
  const [integrityStatus, setIntegrityStatus] = useState<{ verified: boolean; verifiedCount: number; duplicatesRemoved: number; repairsCount: number } | null>(null);
  const [lastSyncTimestamp, setLastSyncTimestamp] = useState<number | null>(() => {
    const raw = localStorage.getItem('sms_app_last_server_sync_timestamp');
    return raw ? Number(raw) : null;
  });
  const [cloudAuthActive, setCloudAuthActive] = useState<boolean>(() => isCloudAuthSignedIn());

  useEffect(() => {
    return subscribeCloudSyncStatus((nextStatus) => {
      setCloudAuthActive(Boolean(nextStatus.signedIn));
      if (nextStatus.lastSyncedAt) {
        setLastSyncTimestamp(nextStatus.lastSyncedAt);
      }
    });
  }, []);

  useEffect(() => {
    const handlePortalSessionRevoked = () => {
      clearPortalSyncToken();
      localStorage.removeItem('sms_current_user_id');
      localStorage.removeItem('sms_current_user_data');
      setCurrentUser(null);
      triggerNotification('info', 'Your portal password was updated on another device. Please sign in once.');
    };
    window.addEventListener('portal_session_revoked', handlePortalSessionRevoked);
    return () => {
      window.removeEventListener('portal_session_revoked', handlePortalSessionRevoked);
    };
  }, []);
  const [loginInput, setLoginInput] = useState({ username: 'admin', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const isAuthenticatingRef = useRef(false);
  const [captchaCode, setCaptchaCode] = useState<string>(() => generateRandomCaptcha());
  const [captchaInput, setCaptchaInput] = useState<string>('');

  const handleRefreshCaptcha = () => {
    setCaptchaCode(generateRandomCaptcha());
    setCaptchaInput('');
  };

  // User Form State (Admin creating/editing user)
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [userForm, setUserForm] = useState<{
    id: string;
    username: string;
    fullName: string;
    passwordHash: string;
    role: 'Admin' | 'Operator';
    permissions: UserPermissions;
  }>({
    id: '',
    username: '',
    fullName: '',
    passwordHash: '',
    role: 'Operator',
    permissions: {
      canAddStudent: true,
      canEditStudent: true,
      canDeleteStudent: false,
      canGenerateTC: true,
      canManageUsers: false,
      canBackupRestore: false,
      canAccessDashboard: true,
      canAccessDirectory: true,
      canAccessAddStudent: true,
      canAccessOcr: true,
      canAccessRegisters: true,
      canAccessTc: true,
      canAccessUsers: false,
      canAccessBackup: false,
      canAccessSettings: false,
    }
  });

  const { requestAnimatedDelete, isItemDeleting } = useGlobalDelete();
  const colorTheme = 'blue' as const;
  const c = colorPresets.blue;
  const [showNotification, setShowNotification] = useState<{ id?: number; type: 'success' | 'info' | 'error'; message: string } | null>(null);
  const notificationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);

  // Sidebar dual-state workspace & responsive mobile drawer states
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem('sms_sidebar_collapsed') || localStorage.getItem('sidebar_collapsed');
    if (saved !== null) {
      return saved === 'true';
    }
    // On mobile / smaller screens, default to collapsed so responsive top menu ribbon row is active
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return true;
    }
    return false;
  });
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  const toggleSidebar = () => {
    const next = !isSidebarCollapsed;
    setIsSidebarCollapsed(next);
    localStorage.setItem('sms_sidebar_collapsed', String(next));
    localStorage.setItem('sidebar_collapsed', String(next));
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsMobileDrawerOpen(!next);
    }
  };

  const handleHamburgerClick = () => {
    toggleSidebar();
  };

  // Fullscreen support matching Image 9 [⛶]
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
      }
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Automatically sync any pre-existing local IndexedDB OCR draft with the shared server on app boot
  useEffect(() => {
    syncOcrDraftOnAppBoot();
  }, []);

  // Horizontal Navigation dropdown active state & click outside listener (Image 9)
  const [activeHorizontalDropdown, setActiveHorizontalDropdown] = useState<string | null>(null);
  const horizontalNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!activeHorizontalDropdown) return;
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      // Safely check if the click target is inside the active dropdown wrapper or trigger button
      if (activeHorizontalDropdown && !target.closest(`[data-dropdown-id="${activeHorizontalDropdown}"]`) && !target.closest(`[data-dropdown-toggle="${activeHorizontalDropdown}"]`)) {
        setActiveHorizontalDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [activeHorizontalDropdown]);

  // Native touch & mouse drag swipe scrolling for horizontal navigation bar
  const isDraggingNav = useRef(false);
  const startXNav = useRef(0);
  const scrollLeftNav = useRef(0);
  const hasDraggedNav = useRef(false);

  const handleNavMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-dropdown-id]')) return;
    if (target.closest('[data-dropdown-toggle]')) return;
    if (!horizontalNavRef.current) return;
    isDraggingNav.current = true;
    startXNav.current = e.pageX - (horizontalNavRef.current.offsetLeft || 0);
    scrollLeftNav.current = horizontalNavRef.current.scrollLeft || 0;
    hasDraggedNav.current = false;
  };

  const handleNavMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!isDraggingNav.current || !horizontalNavRef.current) return;
    const x = e.pageX - (horizontalNavRef.current.offsetLeft || 0);
    const walk = x - startXNav.current;
    if (Math.abs(walk) > 5) {
      hasDraggedNav.current = true;
      if (horizontalNavRef.current) {
        horizontalNavRef.current.scrollLeft = scrollLeftNav.current - walk;
      }
    }
  };

  const handleNavMouseUp = () => {
    isDraggingNav.current = false;
    setTimeout(() => {
      hasDraggedNav.current = false;
    }, 100);
  };

  const handleNavMouseLeave = () => {
    isDraggingNav.current = false;
  };

  const handleNavTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-dropdown-id]')) return;
    if (target.closest('[data-dropdown-toggle]')) return;
    if (!horizontalNavRef.current || !e.touches[0]) return;
    isDraggingNav.current = true;
    startXNav.current = e.touches[0].pageX - (horizontalNavRef.current.offsetLeft || 0);
    scrollLeftNav.current = horizontalNavRef.current.scrollLeft || 0;
    hasDraggedNav.current = false;
  };

  const handleNavTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (!isDraggingNav.current || !horizontalNavRef.current || !e.touches[0]) return;
    const x = e.touches[0].pageX - (horizontalNavRef.current.offsetLeft || 0);
    const walk = x - startXNav.current;
    if (Math.abs(walk) > 5) {
      hasDraggedNav.current = true;
      if (horizontalNavRef.current) {
        horizontalNavRef.current.scrollLeft = scrollLeftNav.current - walk;
      }
    }
  };

  const handleNavTouchEnd = () => {
    isDraggingNav.current = false;
    setTimeout(() => {
      hasDraggedNav.current = false;
    }, 100);
  };

  const getTabLabel = (tabId: string): string => {
    switch (tabId) {
      case 'dashboard': return 'Dashboard';
      case 'directory': return 'Student Registry';
      case 'add': return 'Register Student';
      case 'ocr': return 'AI Register OCR Scan';
      case 'registers': return 'Scholar Register';
      case 'tc': return 'Transfer Certificate (TC)';
      case 'student-stats': return 'Student Statistics';
      case 'category-stats': return 'Category Statistics';
      case 'import': return 'Excel & CSV Hub';
      case 'backup': return 'Cloud Backup & Sync';
      case 'users': return 'Users & Permissions';
      case 'settings': return 'System Settings';
      case 'about': return 'About App';
      default: return 'Dashboard';
    }
  };

  // Database states
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [isDbHydrated, setIsDbHydrated] = useState<boolean>(false);
  const scholarNumericLookupMapRef = useRef<Map<Student | number | string, number | null>>(new Map());
  const [indexMapRevision, setIndexMapRevision] = useState<number>(0);
  const hydrationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [totalStudentsCount, setTotalStudentsCount] = useState<number>(0);
  const [classDistribution, setClassDistribution] = useState<Record<string, number>>({});
  const [indexedClassesCount, setIndexedClassesCount] = useState<number>(0);
  const [progressFill, setProgressFill] = useState<boolean>(false);
  const [changesCount, setChangesCount] = useState<number>(0);
  const [backups, setBackups] = useState<any[]>([]);

  // Synchronize progress bar and odometer number animations
  useEffect(() => {
    setProgressFill(false);
    const timer = setTimeout(() => {
      setProgressFill(true);
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  // Search, Pagination & Listing States
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [searchFilters, setSearchFilters] = useState<SearchFilters>({
    query: '',
    className: '',
    section: '',
    gender: '',
    sortBy: 'rollNumber',
    sortOrder: 'asc'
  });
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [selectedStudents, setSelectedStudents] = useState<Set<string>>(() => new Set<string>());

  // Infinite-Scale Hybrid Operational String Token Schema (scholar_${scholar}_id_${id})
  const getStudentSelectionToken = (studentOrRoll: Partial<Student> | number | string, fallbackId?: number): string => {
    if (typeof studentOrRoll === 'object' && studentOrRoll !== null) {
      const scholar = (studentOrRoll.rollNumber ?? (studentOrRoll as any).scholarNo ?? '').toString().trim();
      const id = studentOrRoll.id !== undefined ? studentOrRoll.id : '';
      return `scholar_${scholar}_id_${id}`;
    }
    if (typeof studentOrRoll === 'number') {
      const found = allStudents.find(s => s.id === studentOrRoll);
      const scholar = found ? (found.rollNumber ?? (found as any).scholarNo ?? '').toString().trim() : '';
      return `scholar_${scholar}_id_${studentOrRoll}`;
    }
    return `scholar_${studentOrRoll}_id_${fallbackId ?? ''}`;
  };

  const [densitySession, setDensitySession] = useState<string>('ALL');
  const [selectedDensityClass, setSelectedDensityClass] = useState<string>('6 टी');
  const [categoryModalFilter, setCategoryModalFilter] = useState<{
    className: string;
    category: string;
    gender: 'Male' | 'Female';
    session?: string;
  } | null>(null);
  const [categoryModalSearch, setCategoryModalSearch] = useState<string>('');

  // Filtered students for Class Density & Category Breakdown
  const densityFilteredStudents = useMemo(() => {
    return allStudents.filter(s => {
      if (densitySession === 'ALL') return true;
      return getStudentSession(s) === densitySession;
    });
  }, [allStudents, densitySession]);

  // 🌟 Dashboard Quick Scholar Search & Jump Box state, debounced hook & real-time search
  const [dashboardSearchQuery, setDashboardSearchQuery] = useState<string>('');
  const debouncedDashboardSearchQuery = useDebouncedValue(dashboardSearchQuery, 200);

  // Preference for Hindi transliteration in Dashboard Search synced with localStorage
  const [isDashboardHindiTranslit, setIsDashboardHindiTranslit] = useState<boolean>(() => {
    return localStorage.getItem('sms_app_hindi_translit_enabled') === 'true';
  });

  const toggleDashboardHindiTranslit = () => {
    const next = !isDashboardHindiTranslit;
    setIsDashboardHindiTranslit(next);
    localStorage.setItem('sms_app_hindi_translit_enabled', String(next));
  };

  // Lazy-load hydration race condition shield: explicitly query IndexedDB if allStudents is empty
  const handleDashboardSearchChange = async (val: string) => {
    setDashboardSearchQuery(val);
    if ((!allStudents || allStudents.length === 0) && val.trim()) {
      try {
        const loadedStudents = (await db.students.toArray()).filter(s => s && !s.isDeleted && !isGhostOrDummyStudentRecord(s));
        if (loadedStudents && loadedStudents.length > 0) {
          setAllStudents(sortStudentsByScholarNo(loadedStudents));
        }
      } catch (err) {
        console.error('Failed to hydrate students in dashboard search:', err);
      }
    }
  };

  // Real-time multi-field search matcher mirroring Student Registry logic + sliced viewport (first 15 active scholars)
  const dashboardSearchResults = useMemo(() => {
    const activeStudents = (allStudents || []).filter(s => !s.isDeleted);
    if (!debouncedDashboardSearchQuery.trim()) {
      return sortStudentsByScholarNo(activeStudents).slice(0, 15);
    }
    const matcher = createStudentSearchMatcher(debouncedDashboardSearchQuery);
    const matched = activeStudents.filter(matcher);
    return sortStudentsByScholarNo(matched).slice(0, 15);
  }, [allStudents, debouncedDashboardSearchQuery]);

  // TC Tab Pagination States
  const [tcGeneratePage, setTcGeneratePage] = useState<number>(1);
  const [tcGeneratePageSize, setTcGeneratePageSize] = useState<number>(20);
  const [tcIssuedPage, setTcIssuedPage] = useState<number>(1);
  const [tcIssuedPageSize, setTcIssuedPageSize] = useState<number>(20);

  // Active Student Profile view
  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [profileViewMode, setProfileViewMode] = useState<'scholar-page' | 'profile'>('scholar-page');
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  
  // Transfer Certificate Generator states & Global Logo Management
  const [schoolLogo, setSchoolLogo] = useState<string>(() => localStorage.getItem('tc_school_logo') || '');
  const [tcShowWatermark, setTcShowWatermark] = useState<boolean>(() => localStorage.getItem('tc_show_watermark') !== 'false');

  const handleUpdateGlobalLogo = (logoDataUrl: string) => {
    const applyLogo = (finalLogoUrl: string) => {
      setSchoolLogo(finalLogoUrl);
      if (finalLogoUrl) {
        localStorage.setItem('tc_school_logo', finalLogoUrl);
      } else {
        localStorage.removeItem('tc_school_logo');
      }
      setTcForm(prev => ({ ...prev, schoolLogo: finalLogoUrl }));
      pushDatabaseToServer().catch(console.error);
    };

    // Guard against Firestore 500k string limit truncating/cutting large uploaded logo files
    if (logoDataUrl && logoDataUrl.startsWith('data:image/') && !logoDataUrl.startsWith('data:image/svg') && logoDataUrl.length > 420000) {
      const img = new window.Image();
      img.onload = () => {
        try {
          const maxDim = 640;
          const natW = img.naturalWidth || 512;
          const natH = img.naturalHeight || 512;
          const scale = Math.min(1, maxDim / Math.max(natW, natH));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(natW * scale));
          canvas.height = Math.max(1, Math.round(natH * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            applyLogo(logoDataUrl);
            return;
          }
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          let optimized = canvas.toDataURL('image/png');
          if (optimized.length > 440000) {
            optimized = canvas.toDataURL('image/webp', 0.92);
          }
          applyLogo(optimized.length <= 480000 ? optimized : canvas.toDataURL('image/webp', 0.8));
        } catch {
          applyLogo(logoDataUrl);
        }
      };
      img.onerror = () => applyLogo(logoDataUrl);
      img.src = logoDataUrl;
      return;
    }

    applyLogo(logoDataUrl);
  };
  const [tcStudent, setTcStudent] = useState<Student | null>(null);
  const tcStudentRef = useRef<Student | null>(null);
  const tcFormRef = useRef<Record<string, any>>({});
  const tcLastSavedSnapshotRef = useRef<string>('');
  const tcAutoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tcServerPushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tcSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const tcSkipNextAutoSaveRef = useRef<boolean>(false);
  const [tcPrintScale, setTcPrintScale] = useState<number>(95);
  const [tcPreviewScale, setTcPreviewScale] = useState<number>(0.72);
  const [tcModalViewMode, setTcModalViewMode] = useState<'split' | 'form' | 'preview'>('split');
  const tcPreviewPaneRef = useRef<HTMLDivElement | null>(null);

  // Dynamically scale the true 210mm x 297mm A4 TC preview sheets to fit the preview panel cleanly without clipping
  useEffect(() => {
    if (!tcStudent) return;
    const A4_PX_WIDTH = 794; // 210mm at 96dpi
    const updatePreviewScale = () => {
      const pane = tcPreviewPaneRef.current;
      if (!pane) return;
      const availableWidth = pane.clientWidth - 28;
      if (availableWidth > 80) {
        const nextScale = Math.min(1, Math.max(0.32, availableWidth / A4_PX_WIDTH));
        setTcPreviewScale(Number(nextScale.toFixed(4)));
      }
    };

    updatePreviewScale();
    const rafId = requestAnimationFrame(updatePreviewScale);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && tcPreviewPaneRef.current) {
      observer = new ResizeObserver(() => {
        updatePreviewScale();
      });
      observer.observe(tcPreviewPaneRef.current);
    }
    window.addEventListener('resize', updatePreviewScale);

    return () => {
      cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', updatePreviewScale);
    };
  }, [tcStudent, tcModalViewMode]);

  const [registerPrintList, setRegisterPrintList] = useState<Student[] | null>(null);
  const [registerPreviewModalData, setRegisterPreviewModalData] = useState<{
    list: Student[];
    title: string;
  } | null>(null);

  useEffect(() => {
    if (registerPreviewModalData) {
      document.body.classList.add('print-landscape-mode');
    } else {
      document.body.classList.remove('print-landscape-mode');
    }
    return () => {
      document.body.classList.remove('print-landscape-mode');
    };
  }, [registerPreviewModalData]);

  const [isDownloadingRegisterPdf, setIsDownloadingRegisterPdf] = useState<boolean>(false);
  const [registerItemsPerPage, setRegisterItemsPerPage] = useState<number>(20);
  const [tcSearchQuery, setTcSearchQuery] = useState('');

  // Instant 200ms debounced search values with Hindi transliteration support
  const debouncedMainSearchQuery = useDebouncedValue(searchFilters.query, 200);
  const debouncedTcSearchQuery = useDebouncedValue(tcSearchQuery, 200);
  const debouncedRegisterSearchQuery = useDebouncedValue(registerSearchQuery, 200);
  const debouncedCategorySearchQuery = useDebouncedValue(categoryModalSearch, 200);
  const [tcSubTab, setTcSubTab] = useState<'generate' | 'issued'>('generate');
  const [tcCopyOption, setTcCopyOption] = useState<'both' | 'student' | 'school'>('student');
  const [tcForm, setTcForm] = useState<Record<string, any>>({
    schoolLogo: localStorage.getItem('tc_school_logo') || '',
    showWatermark: localStorage.getItem('tc_show_watermark') !== 'false',
    outwardNo: '',
    scholarNo: '',
    salutation: 'श्री',
    studentName: '',
    fatherName: '',
    motherName: '',
    religion: 'हिन्दू',
    caste: '',
    subCaste: '',
    admissionClass: '',
    admissionMedium: 'हिन्दी',
    admissionDate: '',
    admissionRegNo: '',
    dob: '',
    dobInWords: '',
    lastClass: '',
    lastMedium: 'हिन्दी',
    lastYear: '2026',
    examClass: '',
    examResult: 'उत्तीर्ण',
    tcIssueDate: '',
    behavior: 'उत्तम',
    place: 'धार, जिला-धार (म.प्र.)',
    issueDate: '',
    penNumber: '',
    apaarId: '',
    registerNo: '',
    bookNo: '',
    samagraId: ''
  });

  // Strict Module Visibility & Permissions Enforcement (Task 4 & Task 5)
  const isTabAllowedForUser = (tabId: string): boolean => {
    if (!currentUser) return false;
    const perms = currentUser.permissions;
    if (!perms) return false;

    switch (tabId) {
      case 'dashboard':
        return Boolean(perms.canAccessDashboard);
      case 'directory':
        return Boolean(perms.canAccessDirectory);
      case 'add':
        return Boolean(perms.canAccessAddStudent);
      case 'ocr':
        return Boolean(perms.canAccessOcr);
      case 'registers':
        return Boolean(perms.canAccessRegisters);
      case 'tc':
        return Boolean(perms.canAccessTc);
      case 'users':
        return Boolean(perms.canAccessUsers || perms.canManageUsers);
      case 'backup':
        return Boolean(perms.canAccessBackup || perms.canBackupRestore);
      case 'settings':
        return Boolean(perms.canAccessSettings);
      case 'income-tax':
        return String(currentUser.role || '').trim().toLowerCase() === 'admin';
      case 'student-stats':
      case 'category-stats':
        return Boolean(perms.canAccessDashboard || perms.canAccessDirectory);
      case 'import':
        return Boolean(perms.canAccessDirectory || perms.canAddStudent);
      case 'about':
        return true;
      default:
        return false;
    }
  };

  useEffect(() => {
    if (currentUser && !isTabAllowedForUser(activeTab)) {
      const candidateTabs: TabId[] = [
        'dashboard', 'directory', 'add', 'ocr', 'registers', 'tc',
        'student-stats', 'category-stats', 'import', 'backup', 'settings', 'users', 'about'
      ];
      const firstAllowed = candidateTabs.find(t => isTabAllowedForUser(t));
      if (firstAllowed && firstAllowed !== activeTab) {
        setActiveTab(firstAllowed);
      }
    }
  }, [currentUser, activeTab]);

  const [settingsSubTab, setSettingsSubTab] = useState<'branding' | 'ai' | 'registers' | 'database'>('branding');
  const [backupSubTab, setBackupSubTab] = useState<'cloud' | 'local' | 'diagnostics'>('cloud');
  const [tableScrollTop, setTableScrollTop] = useState(0);
  useEffect(() => {
    if (
      showAboutModal ||
      showMyProfileModal ||
      showAuditLogModal ||
      showUserModal ||
      showRegisterModal ||
      viewingStudent ||
      editingStudent ||
      tcStudent ||
      categoryModalFilter ||
      registerPreviewModalData
    ) {
      setIsAdminDropdownOpen(false);
    }
  }, [
    showAboutModal,
    showMyProfileModal,
    showAuditLogModal,
    showUserModal,
    showRegisterModal,
    viewingStudent,
    editingStudent,
    tcStudent,
    categoryModalFilter,
    registerPreviewModalData,
    activeTab
  ]);

  // Global Application-Wide Scroll Reset Manager
  // Ensures all pages, modals, popups, views, previews, and drawers always open cleanly from the top (scrollTop = 0)
  useEffect(() => {
    const resetGlobalScrolls = () => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;

      // Reset all scrollable containers in the DOM
      const scrollables = document.querySelectorAll<HTMLElement>(
        '#tc-modal-overlay, #tc-modal-container, .tc-modal-left-pane, .tc-modal-right-pane, #tc-print-area, ' +
        '#student-profile-modal, #register-print-modal, #category-stats-modal, #user-modal, #register-modal, ' +
        '[class*="overflow-y-auto"], [class*="overflow-auto"], [class*="overflow-scroll"], ' +
        'main, section, .fixed'
      );
      scrollables.forEach(el => {
        if (el) {
          el.scrollTop = 0;
          el.scrollLeft = 0;
        }
      });
    };

    resetGlobalScrolls();
  }, [
    activeTab,
    tcStudent,
    viewingStudent,
    editingStudent,
    categoryModalFilter,
    viewingRegister,
    registerPrintList,
    showUserModal,
    showRegisterModal,
    showMyProfileModal,
    showAboutModal,
    showAuditLogModal,
    registerPreviewModalData,
    tcSubTab,
    tcGeneratePage,
    tcIssuedPage
  ]);

  // Helper to determine if a student is classified as "TC Issued"
  const isStudentTcIssued = (s: Student): boolean => {
    if (!s) return false;
    if (Boolean(s.isTcGenerated)) return true;
    if (Boolean(s.tcIssueDate && s.tcIssueDate.trim() !== '')) return true;
    if (Boolean(s.generatedTcDetails?.tcIssueDate && s.generatedTcDetails.tcIssueDate.trim() !== '')) return true;
    return false;
  };

  const isNativeLinkModifier = (e?: React.MouseEvent | React.KeyboardEvent | MouseEvent) => {
    if (!e) return false;
    const mouseEvt = e as MouseEvent;
    return Boolean(
      ('ctrlKey' in e && e.ctrlKey) ||
      ('metaKey' in e && e.metaKey) ||
      ('shiftKey' in e && e.shiftKey) ||
      ('altKey' in e && e.altKey) ||
      ('button' in e && typeof mouseEvt.button === 'number' && mouseEvt.button !== 0)
    );
  };

  // Central Navigation & Popup Reset Handler - instantly closes all open modals/popups/views
  const handleTabChange = (tabId: TabId, e?: React.MouseEvent | React.KeyboardEvent | MouseEvent) => {
    const isAnchorClick = Boolean(e && (e.currentTarget as HTMLElement | null)?.tagName === 'A');
    if (!isTabAllowedForUser(tabId)) {
      if (isAnchorClick && e) e.preventDefault();
      triggerNotification('error', 'You do not have permission to access this module.');
      return;
    }
    if (isNativeLinkModifier(e)) {
      // Native <a href> handles Ctrl/Cmd/Shift/Alt/Middle-click directly without double-opening
      if (isAnchorClick) return;
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      openAppInNewTab({ tab: tabId });
      return;
    }
    if (isAnchorClick && e) {
      e.preventDefault();
    }
    setIsMobileDrawerOpen(false);
    setIsAdminDropdownOpen(false);
    setActiveHorizontalDropdown(null);
    setShowAboutModal(false);
    setShowMyProfileModal(false);
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const mainWorkspace = document.querySelector('main');
    if (mainWorkspace) {
      mainWorkspace.scrollTop = 0;
    }
    setViewingStudent(null);
    setCategoryModalFilter(null);
    setRegisterPrintList(null);
    setRegisterPreviewModalData(null);
    setViewingRegister(null);
    if (tcStudentRef.current) {
      void flushTcAutoSave(true);
      tcStudentRef.current = null;
    }
    setTcStudent(null);
    setShowUserModal(false);
    setEditingUser(null);
    setShowRegisterModal(false);
    setTargetRegisterForConfig(null);
    setTargetRegisterForDelete(null);
    setRegisterAddNew(false);
    setEditingRegister(null);
    if (tabId !== 'add') {
      setEditingStudent(null);
    }
    if (tabId === 'ocr') {
      setIsSidebarCollapsed(true);
    }
    setActiveTab(tabId);
  };

  // Form states
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formFields, setFormFields] = useState<Partial<Student>>({
    studentName: '',
    fatherName: '',
    motherName: '',
    admissionDate: '',
    className: '6 टी',
    section: 'A',
    rollNumber: '',
    dob: '',
    gender: 'Male',
    mobile: '',
    address: '',
    tcIssueDate: '',
    samagraId: '',
    penNumber: '',
    apaarId: '',
    remarks: '',
    religion: '',
    caste: '',
    subCaste: '',
    lastClassStudy: '',
    lastClassYear: '',
    lastClassResult: 'उत्तीर्ण'
  });

  // Duplicate Check Form Warnings (Real-time checks)
  const [duplicateWarnings, setDuplicateWarnings] = useState<Record<string, boolean>>({});

  // Import Processing States
  const [importFile, setImportFile] = useState<File | null>(null);
  const [fileHeaders, setFileHeaders] = useState<string[]>([]);
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [columnMappings, setColumnMappings] = useState<Record<string, string>>({});
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importProgress, setImportProgress] = useState<number>(0);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  // References
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Classes list
  const classes = ['6 टी', '7 वी', '8 वी', '9 वी', '10 वी', '11 वी', '12 वी'];
  const sections = ['A', 'B', 'C', 'D'];
  const genders = ['Male', 'Female', 'Other'];

  const studentFieldsList: { key: keyof Student; label: string; required: boolean }[] = [
    { key: 'studentName', label: 'Student Name', required: true },
    { key: 'fatherName', label: 'Father\'s Name', required: true },
    { key: 'className', label: 'Class', required: true },
    { key: 'motherName', label: 'Mother\'s Name', required: true },
    { key: 'section', label: 'Section', required: false },
    { key: 'rollNumber', label: 'Scholar Number', required: false },
    { key: 'dob', label: 'Date of Birth', required: false },
    { key: 'gender', label: 'Gender', required: false },
    { key: 'admissionDate', label: 'Admission Date', required: false },
    { key: 'mobile', label: 'Mobile Number', required: false },
    { key: 'address', label: 'Address', required: false },
    { key: 'samagraId', label: 'Samagra ID', required: false },
    { key: 'penNumber', label: 'PEN Number', required: false },
    { key: 'apaarId', label: 'APAAR ID', required: false },
    { key: 'religion', label: 'Religion', required: false },
    { key: 'caste', label: 'Category/Caste', required: false },
    { key: 'subCaste', label: 'Sub-Caste', required: false },
    { key: 'lastClassStudy', label: 'Last Class Studied', required: false },
    { key: 'lastClassYear', label: 'Last Class Year', required: false },
    { key: 'lastClassResult', label: 'Last Class Result', required: false },
    { key: 'tcIssueDate', label: 'TC Issue Date', required: false },
    { key: 'remarks', label: 'Remarks', required: false },
  ];

  const loadUsers = async () => {
    try {
      const users = await ensureDefaultUsers();
      const sanitizedUsers = users.map(u => {
        const sanitized = sanitizeUser(u);
        const perms: UserPermissions = {
          canAddStudent: Boolean(sanitized.permissions?.canAddStudent),
          canEditStudent: Boolean(sanitized.permissions?.canEditStudent),
          canDeleteStudent: Boolean(sanitized.permissions?.canDeleteStudent),
          canGenerateTC: Boolean(sanitized.permissions?.canGenerateTC),
          canManageUsers: Boolean(sanitized.permissions?.canManageUsers),
          canBackupRestore: Boolean(sanitized.permissions?.canBackupRestore),
          canAccessDashboard: sanitized.permissions?.canAccessDashboard !== undefined ? sanitized.permissions.canAccessDashboard : true,
          canAccessDirectory: sanitized.permissions?.canAccessDirectory !== undefined ? sanitized.permissions.canAccessDirectory : true,
          canAccessAddStudent: sanitized.permissions?.canAccessAddStudent !== undefined ? sanitized.permissions.canAccessAddStudent : true,
          canAccessOcr: sanitized.permissions?.canAccessOcr !== undefined ? sanitized.permissions.canAccessOcr : true,
          canAccessRegisters: sanitized.permissions?.canAccessRegisters !== undefined ? sanitized.permissions.canAccessRegisters : true,
          canAccessTc: sanitized.permissions?.canAccessTc !== undefined ? sanitized.permissions.canAccessTc : true,
          canAccessUsers: sanitized.permissions?.canAccessUsers !== undefined ? sanitized.permissions.canAccessUsers : (sanitized.role === 'Admin'),
          canAccessBackup: sanitized.permissions?.canAccessBackup !== undefined ? sanitized.permissions.canAccessBackup : (sanitized.role === 'Admin'),
          canAccessSettings: sanitized.permissions?.canAccessSettings !== undefined ? sanitized.permissions.canAccessSettings : (sanitized.role === 'Admin'),
          ...sanitized.permissions
        };
        return {
          ...sanitized,
          permissions: perms
        };
      });
      setUsersList(sanitizedUsers);

      // Restore active logged-in user session if saved in localStorage
      const savedUserId = localStorage.getItem('sms_current_user_id');
      const savedUserData = localStorage.getItem('sms_current_user_data');

      if (savedUserId) {
        let matched = sanitizedUsers.find(
          u => u.id === savedUserId || u.username.trim().toLowerCase() === savedUserId.trim().toLowerCase()
        );
        if (!matched && savedUserData) {
          try {
            matched = JSON.parse(savedUserData);
          } catch (e) {}
        }
        if (matched) {
          matched = sanitizeUser(matched);
          const perms: UserPermissions = {
            canAddStudent: Boolean(matched.permissions?.canAddStudent),
            canEditStudent: Boolean(matched.permissions?.canEditStudent),
            canDeleteStudent: Boolean(matched.permissions?.canDeleteStudent),
            canGenerateTC: Boolean(matched.permissions?.canGenerateTC),
            canManageUsers: Boolean(matched.permissions?.canManageUsers),
            canBackupRestore: Boolean(matched.permissions?.canBackupRestore),
            canAccessDashboard: matched.permissions?.canAccessDashboard !== undefined ? matched.permissions.canAccessDashboard : true,
            canAccessDirectory: matched.permissions?.canAccessDirectory !== undefined ? matched.permissions.canAccessDirectory : true,
            canAccessAddStudent: matched.permissions?.canAccessAddStudent !== undefined ? matched.permissions.canAccessAddStudent : true,
            canAccessOcr: matched.permissions?.canAccessOcr !== undefined ? matched.permissions.canAccessOcr : true,
            canAccessRegisters: matched.permissions?.canAccessRegisters !== undefined ? matched.permissions.canAccessRegisters : true,
            canAccessTc: matched.permissions?.canAccessTc !== undefined ? matched.permissions.canAccessTc : true,
            canAccessUsers: matched.permissions?.canAccessUsers !== undefined ? matched.permissions.canAccessUsers : (matched.role === 'Admin'),
            canAccessBackup: matched.permissions?.canAccessBackup !== undefined ? matched.permissions.canAccessBackup : (matched.role === 'Admin'),
            canAccessSettings: matched.permissions?.canAccessSettings !== undefined ? matched.permissions.canAccessSettings : (matched.role === 'Admin'),
            ...matched.permissions
          };
          const normalizedMatched = { ...matched, permissions: perms };
          setCurrentUser(normalizedMatched);
          localStorage.setItem('sms_current_user_data', JSON.stringify(normalizedMatched));
        }
      }
    } catch (err) {
      console.error("Failed loading users:", err);
    }
  };

  const handleManualSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    triggerNotification('info', '🔄 Database sync and data recovery started...');
    try {
      // 1. Perform authoritative server synchronization FIRST (never let stale local DB overwrite server)
      const syncResult = await checkAndSyncWithServer({ forcePull: true });

      // 2. Run local integrity verification safely after authoritative sync
      await verifyDatabaseIntegrity();

      // 3. Force reload student database and users into UI state
      await loadDatabase();
      await loadUsers();
      syncLocalSettings();

      if (syncResult.updated) {
        triggerNotification('success', '🌐 Database synced and updated successfully! All records match.');
      } else {
        triggerNotification('info', 'Database is already up-to-date and synced with server.');
      }
    } catch (err) {
      console.error("Manual sync failed:", err);
      triggerNotification('error', 'Sync error occurred. Local database is safe.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleForceStructuralReconciliation = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    triggerNotification('info', '🔄 Executing safe structural reconciliation from cloud database...');
    try {
      if (!isCloudAuthSignedIn()) {
        await hydratePortalSessionFromServer();
      }
      if (!isCloudAuthSignedIn()) {
        triggerNotification(
          'info',
          'Cloud SQL server is currently unreachable. Your local offline records remain safely preserved.'
        );
        return;
      }

      const pulled = await pullDatabaseFromServer(true);
      const refreshedStudents = (await db.students.toArray()).filter(s => s && !s.isDeleted && !isGhostOrDummyStudentRecord(s));
      const sortedRefreshed = sortStudentsByScholarNo(refreshedStudents);
      setAllStudents(sortedRefreshed);
      setTotalStudentsCount(sortedRefreshed.length);
      await loadDatabase();
      await loadUsers();
      syncLocalSettings();

      if (pulled) {
        triggerNotification('success', `✅ Structural reconciliation successful! Hydrated ${sortedRefreshed.length} records.`);
      } else {
        triggerNotification('info', `Local ${sortedRefreshed.length} records verified and preserved.`);
      }
    } catch (err: any) {
      console.error("Structural reconciliation failed:", err);
      triggerNotification('error', `Reconciliation failed: ${err.message || 'Unknown error'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAutomaticLogin = async (verifiedCaptchaCode?: string, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isAuthenticatingRef.current || isLoggingIn) return; // Prevent double submit
    isAuthenticatingRef.current = true;
    setIsLoggingIn(true);
    setLoginError('');

    const cleanInput = (verifiedCaptchaCode || captchaInput || '').trim().replace(/\D/g, '');
    if (cleanInput.length !== 4 || cleanInput !== captchaCode) {
      setLoginError('Invalid 4-digit verification code! Please enter the exact digits shown.');
      setIsLoggingIn(false);
      isAuthenticatingRef.current = false;
      handleRefreshCaptcha();
      return;
    }

    const username = loginInput.username.trim().toLowerCase();
    const password = loginInput.password.trim();

    if (!username || !password) {
      setLoginError('Please enter both Username and Password to access the portal.');
      setIsLoggingIn(false);
      isAuthenticatingRef.current = false;
      handleRefreshCaptcha();
      return;
    }

    try {
      // Query latest users list from IndexedDB for offline fallback & local user cache
      const freshUsers = await ensureDefaultUsers();
      setUsersList(freshUsers);

      let authenticatedUser: AppUser | null = null;
      let serverAuthRejected = false;
      let serverErrorMessage = '';

      if (typeof navigator === 'undefined' || navigator.onLine) {
        try {
          const authRes = await fetch('/api/auth/portal-login', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ username: loginInput.username.trim(), password }),
          });
          if (authRes.ok) {
            const authData = await authRes.json();
            if (authData?.ok && authData?.token && authData?.user) {
              setPortalSyncToken(authData.token, authData.user.username || username);
              authenticatedUser = {
                ...authData.user,
                passwordHash: '',
              } as AppUser;
              // Keep local IndexedDB user cache aligned with verified credentials for seamless offline login & silent session recovery
              try {
                await db.users.put({
                  ...authData.user,
                  passwordHash: password,
                  updatedAt: Date.now(),
                } as AppUser);
              } catch {}
            }
          } else if (authRes.status === 401 || authRes.status === 400) {
            const errData = await authRes.json().catch(() => ({}));
            serverAuthRejected = true;
            serverErrorMessage = errData?.error || 'Invalid Username or Password. Please try again.';
          }
        } catch {
          // Network/server unreachable: allow offline IndexedDB credential fallback below
        }
      }

      if (!authenticatedUser) {
        const hasPendingOfflineChanges = (() => {
          try {
            return localStorage.getItem('sms_app_pending_push') === 'true';
          } catch {
            return false;
          }
        })();

        if (!serverAuthRejected || hasPendingOfflineChanges) {
          const matched = freshUsers.find(
            u => (
              u.username.trim().toLowerCase() === username ||
              u.id.trim().toLowerCase() === username
            ) && u.passwordHash.trim() === password
          );
          if (matched) {
            authenticatedUser = matched;
          }
        }
      }

      if (authenticatedUser) {
        const sanitized = sanitizeUser({ ...authenticatedUser, passwordHash: '' });
        setCurrentUser(sanitized);
        localStorage.setItem('sms_current_user_id', sanitized.id);
        localStorage.setItem('sms_current_user_data', JSON.stringify(sanitized));
        triggerNotification('success', `Logged in successfully: ${sanitized.fullName}`);

        // Immediately hydrate authoritative Cloud SQL snapshot after portal login so every device reaches 100% parity automatically
        if (isCloudAuthSignedIn()) {
          void (async () => {
            try {
              const syncResult = await checkAndSyncWithServer({ forcePull: true });
              if (syncResult.updated) {
                await loadDatabase();
                await loadUsers();
                syncLocalSettings();
              }
            } catch {}
          })();
        }
      } else {
        setLoginError(serverErrorMessage || 'Invalid Username or Password. Please try again.');
        handleRefreshCaptcha();
      }
    } catch (err) {
      console.error("Login verification failed:", err);
      setLoginError('An error occurred during login. Please try again.');
      handleRefreshCaptcha();
    } finally {
      setIsLoggingIn(false);
      isAuthenticatingRef.current = false;
    }
  };

  const handleLogout = () => {
    setIsAdminDropdownOpen(false);
    setShowAboutModal(false);
    setShowMyProfileModal(false);
    setShowAuditLogModal(false);
    setShowUserModal(false);
    setShowRegisterModal(false);
    clearPortalSyncToken();
    if (typeof window !== 'undefined') {
      fetch('/api/auth/portal-logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      }).catch(() => {});
    }
    setCurrentUser(null);
    localStorage.removeItem('sms_current_user_id');
    localStorage.removeItem('sms_current_user_data');
    triggerNotification('info', 'Logged out successfully.');
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = userForm.username.trim();
    const cleanPassword = userForm.passwordHash.trim();

    if (!cleanUsername || !cleanPassword) {
      triggerNotification('error', 'User ID and password are required.');
      return;
    }

    // Check if username is already taken by another user
    const duplicate = usersList.find(
      u => u.username.trim().toLowerCase() === cleanUsername.toLowerCase() && u.id !== userForm.id
    );
    if (duplicate) {
      triggerNotification('error', 'Username already exists!');
      return;
    }

    const userId = userForm.id || 'usr_' + Date.now();
    const newUserObj: AppUser = {
      id: userId,
      username: cleanUsername,
      fullName: userForm.fullName.trim() || cleanUsername,
      passwordHash: cleanPassword,
      role: userForm.role,
      permissions: { ...userForm.permissions },
      createdAt: editingUser ? editingUser.createdAt : Date.now(),
      updatedAt: Date.now()
    };

    try {
      // 1. Instantly apply updated fields in React state to eliminate UI lag
      setUsersList(prev => {
        const filtered = prev.filter(u => u.id !== userId && (editingUser ? u.id !== editingUser.id : true));
        return [...filtered, newUserObj];
      });

      // Update current logged-in user session if self edited instantly
      if (currentUser && (currentUser.id === userId || currentUser.id === editingUser?.id)) {
        setCurrentUser(newUserObj);
        localStorage.setItem('sms_current_user_id', newUserObj.id);
        localStorage.setItem('sms_current_user_data', JSON.stringify(newUserObj));
      }

      // 2. Explicitly await Dexie db.users.put before pushDatabaseToServer
      await db.users.put(newUserObj);

      // If username/id changed and was an existing record with a different ID
      if (editingUser && editingUser.id && editingUser.id !== userId) {
        addPendingDeletedUserId(editingUser.id);
        await db.users.delete(editingUser.id);
      }

      // 3. Tightly pack current schoolLogo, tcShowWatermark, and studentRegisters into outgoing sync payload to satisfy the server-side Absolute Meta-Configuration Shield instantly
      const currentLogo = schoolLogo || localStorage.getItem('tc_school_logo') || '';
      const currentWatermark = tcShowWatermark !== undefined ? tcShowWatermark : (localStorage.getItem('tc_show_watermark') !== 'false');
      const currentRegisters = localStorage.getItem('student_registers') || '';
      if (currentLogo) localStorage.setItem('tc_school_logo', currentLogo);
      localStorage.setItem('tc_show_watermark', String(currentWatermark));
      if (currentRegisters) localStorage.setItem('student_registers', currentRegisters);

      await pushDatabaseToServer();
      await loadUsers();

      setShowUserModal(false);
      setEditingUser(null);
      setUserForm({
        id: '',
        username: '',
        fullName: '',
        passwordHash: '',
        role: 'Operator',
        permissions: {
          canAddStudent: true,
          canEditStudent: true,
          canDeleteStudent: false,
          canGenerateTC: true,
          canManageUsers: false,
          canBackupRestore: false,
          canAccessDashboard: true,
          canAccessDirectory: true,
          canAccessAddStudent: true,
          canAccessOcr: true,
          canAccessRegisters: true,
          canAccessTc: true,
          canAccessUsers: false,
          canAccessBackup: false,
          canAccessSettings: false,
        }
      });
      triggerNotification('success', `User "${newUserObj.username}" saved successfully.`);
    } catch (err) {
      triggerNotification('error', 'Error saving user.');
    }
  };

  const handleDeleteUser = async (userToDelete: AppUser, targetElOrId?: HTMLElement | string) => {
    if (currentUser && userToDelete.id === currentUser.id) {
      triggerNotification('error', 'Cannot delete currently logged-in user account!');
      return;
    }

    await requestAnimatedDelete({
      id: `user_${userToDelete.id}`,
      itemName: `User "${userToDelete.username}"`,
      itemType: 'User',
      elementRefOrId: targetElOrId || `user-row-${userToDelete.id}`,
      onExecuteDelete: async () => {
        addPendingDeletedUserId(userToDelete.id);
        await db.users.delete(userToDelete.id);
        setUsersList(prev => prev.filter(u => u.id !== userToDelete.id));
      },
      onUndo: async () => {
        removePendingDeletedUserId(userToDelete.id);
        await db.users.put(userToDelete);
        setUsersList(prev => [...prev.filter(u => u.id !== userToDelete.id), userToDelete]);
        triggerNotification('success', `User account "${userToDelete.username}" restored successfully.`);
      },
      onPermanentCommit: async () => {
        await pushDatabaseToServer();
        await loadUsers();
      }
    });
  };

  const syncLocalSettings = () => {
    setSchoolLogo(localStorage.getItem('tc_school_logo') || '');
    setTcShowWatermark(localStorage.getItem('tc_show_watermark') !== 'false');
    const validRegs = parseValidStudentRegisters(localStorage.getItem('student_registers'));
    if (validRegs) {
      setRegisters(validRegs);
    } else {
      setRegisters(DEFAULT_STUDENT_REGISTERS);
    }
  };

  // 1. Initial State Loading & Theme Handling
  useEffect(() => {
    syncLocalSettings();
    loadUsers();
    // Sync theme
    const savedTheme = (localStorage.getItem('sms_app_theme') as 'light' | 'dark' | 'system') || 'light';
    setTheme(savedTheme);
    applyTheme(savedTheme);

    // 1. Immediately trigger fast native database load to populate HUD cards and Donut chart within 100-200ms
    loadDatabase();

    // 2. Background synchronization FIRST (Server SSOT), then integrity verification and UI refresh
    const initSync = async () => {
      try {
        // Strictly sync with server FIRST so stale local IndexedDB can never race or overwrite freshly pulled records
        const syncResult = await checkAndSyncWithServer({ forcePull: true });
        const res = await verifyDatabaseIntegrity();
        if (res) setIntegrityStatus({ verified: true, ...res });
        await loadDatabase();
        await loadUsers();
        syncLocalSettings();
        if (syncResult.updated) {
          triggerNotification('success', 'Synced with online database successfully.');
          const serverTs = Number(localStorage.getItem('sms_app_last_server_sync_timestamp') || Date.now());
          setLastSyncTimestamp(serverTs);
        }
      } catch (err) {
        console.error("Initial database sync failed:", err);
      }
    };
    initSync();
  }, []);

  // Listen for custom database synchronization and protection error notifications & real-time metadata events
  useEffect(() => {
    const handleSyncError = (event: Event) => {
      const errorMsg = (event as CustomEvent).detail;
      if (errorMsg) {
        triggerNotification('error', errorMsg);
      }
    };

    const handleLogoUpdate = (event: Event) => {
      const newLogo = (event as CustomEvent).detail || '';
      setSchoolLogo(newLogo);
      setTcForm(prev => {
        if (prev.schoolLogo === newLogo) return prev;
        const next = { ...prev, schoolLogo: newLogo };
        tcSkipNextAutoSaveRef.current = true;
        tcLastSavedSnapshotRef.current = JSON.stringify(next);
        return next;
      });
    };

    const handleWatermarkUpdate = (event: Event) => {
      const watermarkVal = Boolean((event as CustomEvent).detail);
      setTcShowWatermark(watermarkVal);
      setTcForm(prev => {
        if (prev.showWatermark === watermarkVal) return prev;
        const next = { ...prev, showWatermark: watermarkVal };
        tcSkipNextAutoSaveRef.current = true;
        tcLastSavedSnapshotRef.current = JSON.stringify(next);
        return next;
      });
    };

    const handleRegistersUpdate = (event: Event) => {
      try {
        const validRegs = parseValidStudentRegisters((event as CustomEvent).detail);
        if (validRegs) {
          setRegisters(validRegs);
        }
      } catch (err) {
        console.warn('Reactive register update parse failed:', err);
      }
    };

    let dbSyncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    const handleDatabaseSynced = () => {
      if (dbSyncDebounceTimer) {
        clearTimeout(dbSyncDebounceTimer);
      }
      dbSyncDebounceTimer = setTimeout(async () => {
        await loadDatabase();
        await loadUsers();
        syncLocalSettings();
      }, 350);
    };

    const handleBackupsUpdated = async () => {
      try {
        const freshBackups = await db.backups.toArray();
        freshBackups.sort((a, b) => b.timestamp - a.timestamp);
        setBackups(freshBackups);
      } catch (err) {
        console.warn('Failed to refresh backups state:', err);
      }
    };

    window.addEventListener('sync_error_notification', handleSyncError);
    window.addEventListener('school_logo_updated', handleLogoUpdate);
    window.addEventListener('tc_watermark_updated', handleWatermarkUpdate);
    window.addEventListener('student_registers_updated', handleRegistersUpdate);
    window.addEventListener('database_synced', handleDatabaseSynced);
    window.addEventListener('backups_updated', handleBackupsUpdated);

    return () => {
      if (dbSyncDebounceTimer) {
        clearTimeout(dbSyncDebounceTimer);
      }
      window.removeEventListener('sync_error_notification', handleSyncError);
      window.removeEventListener('school_logo_updated', handleLogoUpdate);
      window.removeEventListener('tc_watermark_updated', handleWatermarkUpdate);
      window.removeEventListener('student_registers_updated', handleRegistersUpdate);
      window.removeEventListener('database_synced', handleDatabaseSynced);
      window.removeEventListener('backups_updated', handleBackupsUpdated);
    };
  }, []);

  // 1b. Network Online/Offline listeners for automatic synchronization
  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      triggerNotification('success', '🌐 Internet reconnected - Syncing data from cloud...');
      try {
        const result = await checkAndSyncWithServer();
        if (result.updated) {
          await loadDatabase();
          syncLocalSettings();
        }
      } catch (err) {
        console.error("Online re-sync error:", err);
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      triggerNotification('info', '📡 Operating seamlessly in offline mode.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 1d. Automatic Google Drive Backup Scheduler Integration
  useEffect(() => {
    // Start background backup scheduler
    startAutoBackupScheduler();
    
    // Listen to scheduler status notifications
    const unsubscribe = addSchedulerStatusListener((msg, type) => {
      triggerNotification(type, msg);
    });

    return () => {
      stopAutoBackupScheduler();
      unsubscribe();
    };
  }, []);


  // Keep scheduler's student database reference updated whenever allStudents changes
  useEffect(() => {
    setSchedulerStudents(allStudents);
  }, [allStudents]);

  // 1c. Continuous Server-Sent Events (SSE) Fabric with resilient lifecycle monitor & instant pull
  useEffect(() => {
    let eventSource: EventSource | null = null;
    let sseRetryTimer: any = null;
    let isPullingActive = false;
    let isDisposed = false;

    // Direct un-throttled high-priority synchronization pass (respects pending local pushes first, then pulls updates)
    const executeHighPriorityPull = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (!isCloudAuthSignedIn()) return;
      if (isPullingActive) return;
      isPullingActive = true;
      try {
        const result = await checkAndSyncWithServer({ forcePull: true });
        if (result.updated) {
          await loadDatabase();
          await loadUsers();
          syncLocalSettings();
          const serverTs = Number(localStorage.getItem('sms_app_last_server_sync_timestamp') || Date.now());
          setLastSyncTimestamp(serverTs);
        }
      } catch (err) {
        console.warn("[SSE FABRIC] High-priority pull deferred to local cache:", err);
      } finally {
        isPullingActive = false;
      }
    };

    const handleRoutineCheck = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (!isCloudAuthSignedIn()) return;
      if (isPullingActive) return;
      isPullingActive = true;
      try {
        const result = await checkAndSyncWithServer();
        if (result.updated) {
          await loadDatabase();
          await loadUsers();
          syncLocalSettings();
          const now = Date.now();
          setLastSyncTimestamp(now);
        }
      } catch (err) {
        console.warn("Routine sync check deferred to local cache:", err);
      } finally {
        isPullingActive = false;
      }
    };

    const closeExistingSSE = () => {
      if (eventSource) {
        try {
          eventSource.close();
        } catch (e) {}
        eventSource = null;
      }
      if (sseRetryTimer) {
        clearTimeout(sseRetryTimer);
        sseRetryTimer = null;
      }
    };

    const connectSSE = async () => {
      if (isDisposed) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (!isCloudAuthSignedIn()) return;
      closeExistingSSE();
      try {
        const ticket = await fetchAuthenticatedSseTicket();
        if (!ticket || isDisposed) {
          if (!isDisposed && !sseRetryTimer && isCloudAuthSignedIn()) {
            sseRetryTimer = setTimeout(() => {
              sseRetryTimer = null;
              connectSSE();
            }, 15000);
          }
          return;
        }

        const sseUrl = `/api/sync/events?ticket=${encodeURIComponent(ticket)}&_t=${Date.now()}`;
        eventSource = new EventSource(sseUrl);

        // Continuous Server-Sent Events (SSE) Fabric listener
        eventSource.onmessage = async (event) => {
          try {
            if (!event.data || event.data.startsWith(':')) return; // Ignore heartbeat pings
            const data = JSON.parse(event.data);
            if (data.type === 'sync_update') {
              console.info(`[SSE FABRIC] Instant sync_update broadcast captured (Revision: ${data.revision}, Count: ${data.count}).`);

              if (typeof data.schoolLogo === 'string') {
                setSchoolLogo(data.schoolLogo);
                localStorage.setItem('tc_school_logo', data.schoolLogo);
                setTcForm(prev => ({ ...prev, schoolLogo: data.schoolLogo }));
              }
              if (data.tcShowWatermark !== undefined) {
                setTcShowWatermark(Boolean(data.tcShowWatermark));
                localStorage.setItem('tc_show_watermark', String(data.tcShowWatermark));
                setTcForm(prev => ({ ...prev, showWatermark: Boolean(data.tcShowWatermark) }));
              }
              const validSseRegs = parseValidStudentRegisters(data.studentRegisters);
              if (validSseRegs) {
                setRegisters(validSseRegs);
                try {
                  localStorage.setItem('student_registers', JSON.stringify(validSseRegs));
                } catch (e) {}
              }

              await executeHighPriorityPull();
            }
          } catch (e) {
            console.warn("[SSE FABRIC] Error processing SSE payload:", e);
          }
        };

        eventSource.onerror = () => {
          closeExistingSSE();
          if (isDisposed) return;
          if (typeof navigator !== 'undefined' && !navigator.onLine) return;
          if (!isCloudAuthSignedIn()) return;
          if (!sseRetryTimer) {
            sseRetryTimer = setTimeout(() => {
              sseRetryTimer = null;
              if (!isDisposed && typeof navigator !== 'undefined' && navigator.onLine && isCloudAuthSignedIn()) {
                connectSSE();
              }
            }, 15000);
          }
        };
      } catch (e) {
        console.warn("SSE connection error, falling back to routine check:", e);
      }
    };

    if (cloudAuthActive || isCloudAuthSignedIn()) {
      connectSSE();
      executeHighPriorityPull();
    }

    // Fallback polling safety interval every 20 seconds
    const syncInterval = setInterval(handleRoutineCheck, 20000);

    let lastWakeupTime = 0;
    const handleForegroundWakeup = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastWakeupTime > 5000) {
          lastWakeupTime = now;
          if (isCloudAuthSignedIn()) {
            connectSSE();
            executeHighPriorityPull();
          }
        }
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted && isCloudAuthSignedIn()) {
        lastWakeupTime = Date.now();
        connectSSE();
        executeHighPriorityPull();
      }
    };

    window.addEventListener('focus', handleForegroundWakeup);
    document.addEventListener('visibilitychange', handleForegroundWakeup);
    window.addEventListener('pageshow', handlePageShow);

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'SW_ACTIVATED_CACHE_PURGED') {
        console.info('[SERVICE WORKER] Stale cache dropped on worker activation. Forcefully reloading live server state.');
        executeHighPriorityPull();
      }
    };
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    const verifyClientBundleVersion = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const res = await fetch(`/api/version?_t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate', 'Pragma': 'no-cache' }
        });
        if (!res.ok) return;
        const data = await res.json();
        const serverSig = `${data?.version || ''}_${data?.buildNumber || ''}`;
        const bundleSig = `${CURRENT_VERSION}_${DYNAMIC_BUILD_NUMBER}`;
        if (data?.version && data?.buildNumber && serverSig !== bundleSig) {
          const guardRaw = sessionStorage.getItem('sms_bundle_reload_guard');
          if (guardRaw) {
            const guard = JSON.parse(guardRaw);
            if (guard?.sig === serverSig && Date.now() - guard.ts < 30000) return;
          }
          sessionStorage.setItem('sms_bundle_reload_guard', JSON.stringify({ sig: serverSig, ts: Date.now() }));
          if (typeof caches !== 'undefined' && caches.keys) {
            const names = await caches.keys();
            await Promise.all(names.map((n) => caches.delete(n)));
          }
          try {
            const nextUrl = new URL(window.location.href);
            nextUrl.searchParams.set('_v', String(Date.now()));
            window.location.replace(nextUrl.toString());
          } catch {
            window.location.reload();
          }
        }
      } catch {
        // Ignore version check failure when offline or transitioning
      }
    };
    verifyClientBundleVersion();

    const handleOnline = async () => {
      console.info('[OFFLINE FAULT GATE] Network connection restored. Resuming synchronization.');
      if (!isCloudAuthSignedIn()) {
        await hydratePortalSessionFromServer();
      }
      if (isCloudAuthSignedIn()) {
        connectSSE();
        executeHighPriorityPull();
      }
    };

    const handleOffline = () => {
      console.info('[OFFLINE FAULT GATE] Network offline detected. Intercepting threads instantly; proceeding seamlessly on pure local Dexie.js storage.');
      closeExistingSSE();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      isDisposed = true;
      closeExistingSSE();
      clearInterval(syncInterval);
      window.removeEventListener('focus', handleForegroundWakeup);
      document.removeEventListener('visibilitychange', handleForegroundWakeup);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, [cloudAuthActive]);

  // 1e. URL synchronization with active tab state
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (activeTab === 'dashboard') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', activeTab);
      }
      window.history.replaceState({}, '', url.toString());
    } catch (e) {}
  }, [activeTab]);

  // 1f. Deep-link parameter initializer for new tab instances
  const deepLinkProcessedRef = useRef(false);
  useEffect(() => {
    if (deepLinkProcessedRef.current) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const viewId = params.get('viewStudentId') || params.get('studentId');
      const editId = params.get('editStudentId');
      const tcId = params.get('tcStudentId');
      const regId = params.get('registerId');
      const catClass = params.get('categoryClass');
      const catGender = params.get('categoryGender') as 'Male' | 'Female' | null;
      const catName = params.get('categoryName');
      const catSession = params.get('categorySession');

      let matched = false;

      if (allStudents && allStudents.length > 0) {
        if (viewId) {
          const found = allStudents.find(s => String(s.id) === String(viewId) || s.rollNumber === viewId || s.samagraId === viewId);
          if (found) {
            setViewingStudent(found);
            setActiveTab('directory');
            matched = true;
          }
        } else if (editId) {
          const found = allStudents.find(s => String(s.id) === String(editId) || s.rollNumber === editId || s.samagraId === editId);
          if (found) {
            handleEditStudent(found);
            matched = true;
          }
        } else if (tcId) {
          const found = allStudents.find(s => String(s.id) === String(tcId) || s.rollNumber === tcId || s.samagraId === tcId);
          if (found) {
            handleOpenTcModal(found);
            matched = true;
          }
        }
      }

      if (regId && registers && registers.length > 0) {
        const foundReg = registers.find(r => r.id === regId || String(r.registerNumber) === regId);
        if (foundReg) {
          setViewingRegister(foundReg);
          setActiveTab('registers');
          matched = true;
        }
      }

      if (catClass && catGender) {
        setCategoryModalFilter({
          className: catClass,
          gender: catGender,
          category: catName || 'ALL',
          session: catSession || 'ALL'
        });
        setActiveTab('category-stats');
        matched = true;
      }

      if (matched || (allStudents.length > 0 && registers.length > 0)) {
        deepLinkProcessedRef.current = true;
      }
    } catch (e) {
      console.warn("Deep link parameter parsing warning:", e);
    }
  }, [allStudents, registers]);

  // 1g. Application-Wide Global Ctrl+Click / Cmd+Click / Middle-Click Event Interceptor
  useEffect(() => {
    const handleGlobalCtrlClick = (e: MouseEvent) => {
      // Check if Ctrl or Command (Mac) is held, or if middle mouse button (button === 1) was clicked
      const isCtrlOrCmd = e.ctrlKey || e.metaKey || e.button === 1;
      if (!isCtrlOrCmd) return;

      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Native <a href="..."> elements handle Ctrl/Cmd/Middle-click directly without duplicate tabs
      if (target.closest('a[href]')) return;

      // Find closest interactive element or deep-link target
      const deepLinkEl = target.closest<HTMLElement>(
        '[data-tab], [data-view-student-id], [data-student-id], [data-edit-student-id], [data-tc-student-id], [data-register-id], [data-category-class], [data-guide], a, button, tr, [role="button"]'
      );

      if (!deepLinkEl) return;

      // 1. Explicit data-tab
      const dataTab = deepLinkEl.getAttribute('data-tab');
      if (dataTab) {
        e.preventDefault();
        e.stopPropagation();
        openAppInNewTab({ tab: dataTab });
        return;
      }

      // 2. View student profile
      const viewStudentId = deepLinkEl.getAttribute('data-view-student-id');
      if (viewStudentId) {
        e.preventDefault();
        e.stopPropagation();
        openAppInNewTab({ tab: 'directory', viewStudentId });
        return;
      }

      // 3. Edit student
      const editStudentId = deepLinkEl.getAttribute('data-edit-student-id');
      if (editStudentId) {
        e.preventDefault();
        e.stopPropagation();
        openAppInNewTab({ tab: 'add', editStudentId });
        return;
      }

      // 4. Generate TC for student
      const tcStudentId = deepLinkEl.getAttribute('data-tc-student-id');
      if (tcStudentId) {
        e.preventDefault();
        e.stopPropagation();
        openAppInNewTab({ tab: 'tc', tcStudentId });
        return;
      }

      // 5. Register view
      const registerId = deepLinkEl.getAttribute('data-register-id');
      if (registerId) {
        e.preventDefault();
        e.stopPropagation();
        openAppInNewTab({ tab: 'registers', registerId });
        return;
      }

      // 6. Navigation guide attribute
      const dataGuide = deepLinkEl.getAttribute('data-guide');
      if (dataGuide && dataGuide.startsWith('nav-tab-')) {
        const tabName = dataGuide.replace('nav-tab-', '');
        e.preventDefault();
        e.stopPropagation();
        openAppInNewTab({ tab: tabName });
        return;
      }

      // 7. Category and class density statistics
      const catClass = deepLinkEl.getAttribute('data-category-class');
      const catGender = deepLinkEl.getAttribute('data-category-gender') as 'Male' | 'Female' | null;
      const catName = deepLinkEl.getAttribute('data-category-name');
      const catSession = deepLinkEl.getAttribute('data-category-session');
      if (catClass && catGender) {
        e.preventDefault();
        e.stopPropagation();
        openAppInNewTab({
          tab: 'category-stats',
          categoryClass: catClass,
          categoryGender: catGender,
          categoryName: catName || 'ALL',
          categorySession: catSession || 'ALL'
        });
        return;
      }

      // 8. General student row click
      const genericStudentId = deepLinkEl.getAttribute('data-student-id');
      if (genericStudentId) {
        e.preventDefault();
        e.stopPropagation();
        openAppInNewTab({ tab: 'directory', viewStudentId: genericStudentId });
        return;
      }

      // 9. Semantic label / title matching on buttons, links, or chips
      const label = (deepLinkEl.innerText || deepLinkEl.textContent || deepLinkEl.getAttribute('title') || deepLinkEl.getAttribute('aria-label') || '').trim();
      if (/Dashboard|डैशबोर्ड/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'dashboard' });
      } else if (/Register Student|New Student|नया विद्यार्थी|Register First Student/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'add' });
      } else if (/AI Register OCR|OCR Scan|ओसीआर/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'ocr' });
      } else if (/Student Registry|विद्यार्थी निर्देशिका|Registry/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'directory' });
      } else if (/Student Registers|रजिस्टर|Admission Ledgers|View All Registers/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'registers' });
      } else if (/Transfer Certificate|\bTC\b|स्थानांतरण/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'tc' });
      } else if (/Student Statistics|छात्र सांख्यिकी/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'student-stats' });
      } else if (/Category Statistics|जाति सांख्यिकी/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'category-stats' });
      } else if (/Excel & CSV|Excel|CSV Hub|आयात|निर्यात/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'import' });
      } else if (/Backup & Restore|बैकअप/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'backup' });
      } else if (/System Settings|सेटिंग्स/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'settings' });
      } else if (/Users & Permissions|उपयोगकर्ता/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'users' });
      } else if (/About App|About System|अबाउट/i.test(label)) {
        e.preventDefault(); e.stopPropagation(); openAppInNewTab({ tab: 'about' });
      }
    };

    window.addEventListener('click', handleGlobalCtrlClick, { capture: true });
    window.addEventListener('auxclick', handleGlobalCtrlClick, { capture: true });

    return () => {
      window.removeEventListener('click', handleGlobalCtrlClick, { capture: true });
      window.removeEventListener('auxclick', handleGlobalCtrlClick, { capture: true });
    };
  }, []);

  const applyTheme = (t: 'light' | 'dark' | 'system') => {
    const root = window.document.documentElement;
    const body = window.document.body;
    root.classList.remove('light', 'dark');
    body.classList.remove('light', 'dark');
    
    if (t === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      root.classList.add(systemTheme);
      body.classList.add(systemTheme);
    } else {
      root.classList.add(t);
      body.classList.add(t);
    }
  };

  const handleThemeChange = (newTheme: 'light' | 'dark' | 'system') => {
    setTheme(newTheme);
    localStorage.setItem('sms_app_theme', newTheme);
    applyTheme(newTheme);
    triggerNotification('success', `Theme switched to ${newTheme} mode.`);
  };

  const triggerNotification = (
    param1: string,
    param2?: string,
    param3?: string
  ) => {
    // Clear any previous active timer to ensure fresh 3-second window
    if (notificationTimeoutRef.current) {
      clearTimeout(notificationTimeoutRef.current);
      notificationTimeoutRef.current = null;
    }

    let message = '';
    let type: 'success' | 'info' | 'error' = 'info';

    if (param3) {
      // Form: triggerNotification(title, message, type)
      message = param2 || param1;
      const lower = param3.toLowerCase();
      type = lower === 'success' ? 'success' : lower === 'error' ? 'error' : 'info';
    } else if (param2) {
      const lowerP1 = param1.toLowerCase();
      const lowerP2 = param2.toLowerCase();
      if (['success', 'error', 'info', 'warning'].includes(lowerP1)) {
        type = lowerP1 === 'success' ? 'success' : lowerP1 === 'error' ? 'error' : 'info';
        message = param2;
      } else if (['success', 'error', 'info', 'warning'].includes(lowerP2)) {
        type = lowerP2 === 'success' ? 'success' : lowerP2 === 'error' ? 'error' : 'info';
        message = param1;
      } else {
        message = param2;
        type = 'info';
      }
    } else {
      message = param1;
      type = 'info';
    }

    // STRICT USER REQUIREMENT: Ensure re-analyzed notifications use the blue theme with info icon
    if (message.toLowerCase().includes('re-analyz')) {
      type = 'info';
    }

    const notificationId = Date.now();
    setShowNotification({ id: notificationId, type, message });

    // STRICT AUTO-CLOSE RULE: Automatically close, fade out, and disappear after exactly 3 seconds (3000ms)
    notificationTimeoutRef.current = setTimeout(() => {
      setShowNotification(null);
      notificationTimeoutRef.current = null;
    }, 3000);
  };

  // 2. Load DB records, stats and backups with lightning-fast native counts & decoupled async hydration
  const loadDatabase = async () => {
    // Asynchronous Promise Debounce Gateway: Gate the reactive re-hydration stream with an atomic sequential unlock barrier
    const currentTask = hydrationQueueRef.current.then(async () => {
      try {
        // Universal Fresh-Device Auto-Pull Interceptor Hook:
        // When the app initializes, check if db.students.count() === 0.
        // If the count is exactly 0, instantly dispatch an un-throttled high-priority request to /api/sync?_t=${Date.now()}
        // to fetch the authoritative master sharded backup. Write the complete payload locally using db.students.bulkPut()
        // and broadcast globally via window.dispatchEvent(new CustomEvent('database_synced')) to mirror the entire database within 1 second on fresh login.
        const existingLocal = await db.students.toArray();
        const staleOrDummyLocal = existingLocal.filter(s => !s || s.isDeleted || isGhostOrDummyStudentRecord(s));
        if (staleOrDummyLocal.length > 0) {
          await db.students.bulkDelete(staleOrDummyLocal.map(s => s.id!).filter(Boolean));
        }
        let totalCount = await db.students.count();

        if (totalCount === 0 && isCloudAuthSignedIn()) {
          try {
            console.info('[UNIVERSAL AUTO-HYDRATION] Fresh device detected (db.students.count() === 0). Pulling authoritative dataset...');
            const pulled = await pullDatabaseFromServer(true);
            if (pulled) {
              totalCount = await db.students.count();
              syncLocalSettings();
            }
          } catch (autoPullErr) {
            console.warn('[UNIVERSAL AUTO-HYDRATION] Fresh-device auto-pull warning:', autoPullErr);
          }
        }

        // 1. Instant native count queries - executes in milliseconds
        setTotalStudentsCount(totalCount);
        setChangesCount(getChangeCounter());

        // Fast snapshot backups load (auto-create master snapshot if students exist and no backup snapshot is present)
        let backupList = await db.backups.toArray();
        const manuallyDeletedInSession =
          typeof window !== 'undefined' && sessionStorage.getItem('sms_manual_backup_deleted') === 'true';
        if (backupList.length === 0 && totalCount > 0 && !manuallyDeletedInSession) {
          await triggerAutomaticBackup();
          backupList = await db.backups.toArray();
        }
        backupList.sort((a, b) => b.timestamp - a.timestamp);
        setBackups(backupList);

        // 2. Fast native counts / indexed lookups for class distribution
        // This populates the Donut chart and "Indexed Classes" card within 100-200ms without loading all 10,000+ objects
        const gradePatterns: { gradeNum: number; primaryKey: string; aliases: string[] }[] = [
          { gradeNum: 6, primaryKey: '6 टी', aliases: ['6 टी', '6 वी', '6th', 'Class 6', 'कक्षा 6', '6'] },
          { gradeNum: 7, primaryKey: '7 वी', aliases: ['7 वी', '7th', 'Class 7', 'कक्षा 7', '7'] },
          { gradeNum: 8, primaryKey: '8 वी', aliases: ['8 वी', '8th', 'Class 8', 'कक्षा 8', '8'] },
          { gradeNum: 9, primaryKey: '9 वी', aliases: ['9 वी', '9th', 'Class 9', 'कक्षा 9', '9'] },
          { gradeNum: 10, primaryKey: '10 वी', aliases: ['10 वी', '10th', 'Class 10', 'कक्षा 10', '10'] },
          { gradeNum: 11, primaryKey: '11 वी', aliases: ['11 वी', '11th', 'Class 11', 'कक्षा 11', '11'] },
          { gradeNum: 12, primaryKey: '12 वी', aliases: ['12 वी', '12th', 'Class 12', 'कक्षा 12', '12'] },
        ];

        const fastDist: Record<string, number> = {};
        classes.forEach(c => { fastDist[c] = 0; });

        await Promise.all(
          gradePatterns.map(async ({ gradeNum, primaryKey, aliases }) => {
            try {
              const count = await db.students.where('className').anyOf(aliases).count();
              fastDist[primaryKey] = count;
              fastDist[String(gradeNum)] = count;
            } catch {
              fastDist[primaryKey] = 0;
            }
          })
        );
        setClassDistribution({ ...fastDist });

        // High-performance native aggregation count check directly from local database layer
        const activeClassesCount = gradePatterns.filter(g => (fastDist[g.primaryKey] || 0) > 0).length;
        setIndexedClassesCount(activeClassesCount);

        // Trigger synchronized animations
        setProgressFill(false);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setProgressFill(true);
          });
        });

        // 3. Collection fetch & high-performance indexing (active visible students only)
        const studentsAll = (await db.students.toArray()).filter(s => s && !s.isDeleted && !isGhostOrDummyStudentRecord(s));

        // TASK 4: Retroactive Batch Gender Cleansing Routine
        let genderUpdated = false;
        const genderFixes: Student[] = [];
        for (let i = 0; i < studentsAll.length; i++) {
          const s = studentsAll[i];
          if (!s || s.isDeleted) continue;
          const canonical = canonicalizeGender(s.gender);
          if (canonical && s.gender !== canonical) {
            s.gender = canonical;
            genderFixes.push(s);
            genderUpdated = true;
          }
        }
        if (genderUpdated && genderFixes.length > 0) {
          await db.transaction('rw', db.students, async () => {
            for (const u of genderFixes) {
              await db.students.put(u);
            }
          });
        }

        // Strict LocalStorage Fallback Hydrator:
        // Secure index map initialization against blank configurations or cleared browser state tokens
        let safeRegisters = registers;
        if (!safeRegisters || !Array.isArray(safeRegisters) || safeRegisters.length === 0) {
          try {
            const savedRegs = localStorage.getItem('student_registers');
            if (savedRegs) {
              const parsed = JSON.parse(savedRegs);
              if (Array.isArray(parsed) && parsed.length > 0) {
                safeRegisters = parsed;
              }
            }
          } catch (e) {}
        }
        if (!safeRegisters || !Array.isArray(safeRegisters) || safeRegisters.length === 0) {
          const defaultSchemaList: StudentRegister[] = [
            { id: 'reg-1', name: 'Register 1', registerNumber: 1, scholarFrom: 1, scholarTo: 266, description: 'Scholar Nos. 001 - 266', status: 'active', createdAt: 1700000000000 },
            { id: 'reg-2', name: 'Register 2', registerNumber: 2, scholarFrom: 267, scholarTo: 550, description: 'Scholar Nos. 267 - 550', status: 'active', createdAt: 1700000000001 },
            { id: 'reg-3', name: 'Register 3', registerNumber: 3, scholarFrom: 551, scholarTo: 1210, description: 'Scholar Nos. 551 - 1210', status: 'active', createdAt: 1700000000002 },
            { id: 'reg-4', name: 'Register 4', registerNumber: 4, scholarFrom: 1211, scholarTo: 1871, description: 'Scholar Nos. 1211 - 1871', status: 'active', createdAt: 1700000000003 },
            { id: 'reg-5', name: 'Register 5', registerNumber: 5, scholarFrom: 1872, scholarTo: 2528, description: 'Scholar Nos. 1872 - 2528', status: 'active', createdAt: 1700000000004 },
            { id: 'reg-6', name: 'Register 6', registerNumber: 6, scholarFrom: 2529, scholarTo: 99999, description: 'Scholar Nos. 2529 - Current Running', status: 'active', createdAt: 1700000000005 },
          ];
          safeRegisters = defaultSchemaList;
          setRegisters(defaultSchemaList);
        }

        // Cache numerical equivalents computed by extractNumericScholarNo into an efficient runtime Key-Value pointer lookup map
        const newLookupMap = new Map<Student | number | string, number | null>();
        for (let i = 0; i < studentsAll.length; i++) {
          const s = studentsAll[i];
          if (!s) continue;
          const sNo = s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo || '';
          const num = extractNumericScholarNo(sNo);
          newLookupMap.set(s, num);
          if (s.id !== undefined && s.id !== null) {
            newLookupMap.set(s.id, num);
          }
        }
        scholarNumericLookupMapRef.current = newLookupMap;

        // Sort students using cached map and Strict Null/NaN Guard Comparator
        studentsAll.sort((a, b) => {
          let numA = newLookupMap.get(a);
          if (numA === undefined && a.id !== undefined) numA = newLookupMap.get(a.id);
          let numB = newLookupMap.get(b);
          if (numB === undefined && b.id !== undefined) numB = newLookupMap.get(b.id);

          const isNumAValid = typeof numA === 'number' && !isNaN(numA);
          const isNumBValid = typeof numB === 'number' && !isNaN(numB);

          if (isNumAValid && isNumBValid) {
            if (numA !== numB) return numA! - numB!;
          } else if (isNumAValid) {
            return -1;
          } else if (isNumBValid) {
            return 1;
          }
          // Fallback safe alphanumeric comparator for null/NaN/empty cases
          const sNoA = (a.rollNumber || (a as any).scholarNo || a.generatedTcDetails?.scholarNo || '').toString().trim();
          const sNoB = (b.rollNumber || (b as any).scholarNo || b.generatedTcDetails?.scholarNo || '').toString().trim();
          return sNoA.localeCompare(sNoB, undefined, { numeric: true, sensitivity: 'base' });
        });

        setAllStudents(studentsAll);
        setIndexMapRevision(prev => prev + 1);

        const detailedDist: Record<string, number> = {};
        classes.forEach(c => { detailedDist[c] = 0; });
        studentsAll.forEach(s => {
          if (s.className) {
            const norm = normalizeClassName(s.className);
            detailedDist[norm] = (detailedDist[norm] || 0) + 1;
          }
        });
        setClassDistribution(prev => ({ ...prev, ...detailedDist }));

        // Enforce Atomic Reactive Hydration Promise Gate
        setIsDbHydrated(true);
      } catch (err) {
        console.error("Database load and hydration failed:", err);
      }
    });

    hydrationQueueRef.current = currentTask.catch(() => {});
    return currentTask;
  };

  // Manage print landscape mode dynamically when register preview modal is open
  useEffect(() => {
    if (registerPreviewModalData) {
      document.body.classList.add('print-landscape-mode');
      let styleEl = document.getElementById('register-landscape-print-style');
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'register-landscape-print-style';
        styleEl.innerHTML = `@media print { @page { size: A4 landscape !important; margin: 0mm !important; } }`;
        document.head.appendChild(styleEl);
      }
    } else {
      document.body.classList.remove('print-landscape-mode');
      const styleEl = document.getElementById('register-landscape-print-style');
      if (styleEl) styleEl.remove();
    }
  }, [registerPreviewModalData]);

  // Real-time Warning Duplication Checks (strictly by active effective Scholar No.)
  useEffect(() => {
    const checkFormDuplicates = async () => {
      const warnings: Record<string, boolean> = {};

      const cleanScholar = cleanIdValue(formFields.rollNumber);
      if (cleanScholar) {
        const dup = (allStudents || []).some(s => 
          s &&
          !s.isDeleted && 
          !isGhostOrDummyStudentRecord(s) &&
          s.id !== editingStudent?.id && 
          cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo) === cleanScholar
        );
        if (dup) {
          warnings['rollNumber'] = true;
        } else {
          const count = await db.students
            .filter(s => {
              if (!s || s.isDeleted || isGhostOrDummyStudentRecord(s)) return false;
              if (editingStudent?.id !== undefined && s.id === editingStudent.id) return false;
              const effectiveScholar = cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo);
              return effectiveScholar === cleanScholar;
            })
            .count();
          if (count > 0) warnings['rollNumber'] = true;
        }
      }

      setDuplicateWarnings(warnings);
    };

    checkFormDuplicates();
  }, [formFields.rollNumber, editingStudent, allStudents]);

  // 3. Database operations
  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Clear previous errors
    const errors: Record<string, string> = {};
    if (!formFields.studentName?.trim()) errors.studentName = 'Student Name is required.';
    if (!formFields.className) errors.className = 'Class is required.';
    if (!formFields.fatherName?.trim()) errors.fatherName = 'Father Name is required.';
    if (!formFields.motherName?.trim()) errors.motherName = 'Mother Name is required.';

    // Validate typed date formats if provided (supporting DD-MM-YYYY, DD/MM/YYYY, or standard formats)
    const isValidDateInput = (val: string | undefined): boolean => {
      if (!val) return true;
      const str = val.trim();
      if (!str) return true;
      // DD-MM-YYYY or DD/MM/YYYY
      if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(str)) return true;
      // YYYY-MM-DD or YYYY/MM/DD
      if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(str)) return true;
      return false;
    };

    if (formFields.admissionDate && !isValidDateInput(formFields.admissionDate)) {
      errors.admissionDate = 'Admission Date must be in DD-MM-YYYY or DD/MM/YYYY format.';
    }
    if (formFields.dob && !isValidDateInput(formFields.dob)) {
      errors.dob = 'Date of Birth must be in DD-MM-YYYY or DD/MM/YYYY format.';
    }
    if (formFields.tcIssueDate && !isValidDateInput(formFields.tcIssueDate)) {
      errors.tcIssueDate = 'TC Issue Date must be in DD-MM-YYYY or DD/MM/YYYY format.';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      triggerNotification('error', 'Please resolve form errors before registering.');
      return;
    }

    try {
      const targetEditId = editingStudent?.id;

      // 1. Check Scholar Number / Roll Number (strictly active visible records, using effective scholar number)
      const cleanScholar = cleanIdValue(formFields.rollNumber);
      if (cleanScholar) {
        const matchedScholarStudent = await db.students
          .filter(s => {
            if (!s || s.isDeleted || isGhostOrDummyStudentRecord(s)) return false;
            if (targetEditId !== undefined && s.id === targetEditId) return false;
            const effectiveScholar = cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo);
            return effectiveScholar === cleanScholar;
          })
          .first();

        if (matchedScholarStudent) {
          if (targetEditId !== undefined && matchedScholarStudent.id === targetEditId) {
            // Authorized mutation override: skip duplicate block rule
          } else {
            const existingName = matchedScholarStudent.studentName || '';
            triggerNotification('error', `स्कॉलर नंबर "${cleanScholar}" पहले से ${existingName} पर मौजूद है! (Duplicate Scholar Number)`);
            return;
          }
        }
      }

      const timestamp = Date.now();
      const tcDateParsed = parseDateToYYYYMMDD(formFields.tcIssueDate);
      const payload: Student = {
        studentName: normalizeHindiText(formFields.studentName),
        fatherName: normalizeHindiText(formFields.fatherName),
        motherName: normalizeHindiText(formFields.motherName),
        admissionDate: parseDateToYYYYMMDD(formFields.admissionDate),
        className: normalizeClassName(formFields.className),
        section: formFields.section || '',
        rollNumber: formFields.rollNumber?.trim() || '',
        dob: parseDateToYYYYMMDD(formFields.dob),
        gender: canonicalizeGender(formFields.gender) || formFields.gender || '',
        mobile: formFields.mobile?.trim() || '',
        address: editingStudent?.address || '',
        tcIssueDate: tcDateParsed,
        isTcGenerated: Boolean(tcDateParsed && tcDateParsed.trim() !== '') || Boolean(editingStudent?.isTcGenerated),
        tcGeneratedAt: editingStudent?.tcGeneratedAt,
        generatedTcDetails: editingStudent?.generatedTcDetails,
        scholarRegisterPage: editingStudent?.scholarRegisterPage,
        samagraId: cleanIdValue(formFields.samagraId),
        penNumber: cleanIdValue(formFields.penNumber),
        apaarId: cleanIdValue(formFields.apaarId),
        remarks: normalizeHindiText(formFields.remarks),
        religion: normalizeHindiText(formFields.religion),
        caste: normalizeHindiText(formFields.caste),
        subCaste: normalizeHindiText(formFields.subCaste),
        lastClassStudy: normalizeClassName(formFields.lastClassStudy),
        lastClassYear: formFields.lastClassYear?.trim() || '',
        isDeleted: false,
        createdAt: editingStudent ? editingStudent.createdAt : timestamp,
        updatedAt: timestamp + 50
      };

      // Harmonize rollNumber and scholarNo simultaneously
      (payload as any).scholarNo = payload.rollNumber;

      // 1. Save Transaction (Atomic IndexedDB Commit with mutation force-override)
      let opType: string = 'create';
      await db.transaction('rw', db.students, async () => {
        if (cleanScholar) {
          removePendingDeletedKeysForScholar(cleanScholar, targetEditId);
          // Purge any stale soft-deleted / ghost rows for this scholar number so re-entry stays active & visible
          const staleRows = await db.students
            .filter(s => {
              if (!s || (targetEditId !== undefined && s.id === targetEditId)) return false;
              if (!s.isDeleted && !isGhostOrDummyStudentRecord(s)) return false;
              const effectiveScholar = cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo);
              return effectiveScholar === cleanScholar;
            })
            .toArray();
          const staleIds = staleRows.map(r => r.id).filter((id): id is number => id !== undefined && id !== null);
          if (staleIds.length > 0) {
            await db.students.bulkDelete(staleIds);
          }
        }

        if (editingStudent) {
          payload.id = editingStudent.id;
          await db.students.put(payload);
          opType = 'edit';

          // TOMBSTONE PURGE UNLOCK: Evict old historical keys from local client deletedKeys array
          clearPendingDeletedKeys();
        } else {
          // New registration entry: insert new independent row using db.students.add() without executing auto-merges, upserts, or overwrites
          const newId = await db.students.add(payload) as number;
          payload.id = newId;
          opType = 'create';
        }
      });

      // 2. Database Commit Successful -> Refresh UI
      if (opType === 'edit') {
        setAllStudents(prev => {
          const idx = prev.findIndex(s => s.id === payload.id);
          if (idx === -1) return sortStudentsByScholarNo([payload, ...prev]);
          const oldScholar = (prev[idx].rollNumber || (prev[idx] as any).scholarNo || '').toString().trim();
          const newScholar = (payload.rollNumber || (payload as any).scholarNo || '').toString().trim();
          const copy = [...prev];
          copy[idx] = payload;
          if (oldScholar === newScholar) return copy;
          return sortStudentsByScholarNo(copy);
        });
        triggerNotification('success', `Student "${payload.studentName}" updated successfully.`);
      } else {
        setAllStudents(prev => sortStudentsByScholarNo([payload, ...prev]));
        setTotalStudentsCount(prev => prev + 1);
        triggerNotification('success', `Student "${payload.studentName}" registered successfully.`);
      }

      resetFormForNewEntry();

      // 3. Create Audit Log (Only after DB commit succeeded)
      await addAuditLog({
        action: opType === 'create' ? 'Create' : 'Edit',
        module: opType === 'create' ? 'Student Registration' : 'Student Form',
        source: opType === 'create' ? 'Manual Registration' : (opType === 'upsert' ? 'Manual Form UPSERT' : 'Manual Form'),
        studentId: payload.id,
        studentName: payload.studentName,
        scholarNo: payload.rollNumber,
        userId: currentUser?.id || 'admin',
        userName: currentUser?.fullName || 'Developer',
        details: opType === 'create'
          ? `Registered new student ${payload.studentName} (Class: ${payload.className}, Scholar: ${payload.rollNumber || 'N/A'})`
          : `Updated profile details for student ${payload.studentName}`
      });

      // 4. Asynchronous Background Sync
      await incrementChangeCounter();
      localStorage.setItem('sms_app_pending_push', 'true');
      localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
      pushDatabaseToServer().then(() => loadDatabase()).catch(console.error);
    } catch (err: any) {
      console.error(err);
      triggerNotification('error', 'Failed to register student: ' + err.message);
    }
  };

  const handleDeleteStudent = async (id: number | string, name: string, targetElOrId?: HTMLElement | string | null) => {
    try {
      let studentToDelete = allStudents.find(s => s.id === id);
      if (!studentToDelete) {
        studentToDelete = await db.students.get(id as any);
      }
      if (!studentToDelete) return;

      const targetStudent = studentToDelete;

      await requestAnimatedDelete({
        id: `student_${id}`,
        itemName: `"${name}"`,
        itemType: 'Student',
        elementRefOrId: targetElOrId || `student-card-${id}` || `student-row-${id}`,
        onExecuteDelete: async () => {
          // 1. Atomic IndexedDB Delete & UI soft-removal
          await db.students.delete(id as any);
          setAllStudents(prev => prev.filter(s => s.id !== id));
          setTotalStudentsCount(prev => Math.max(0, prev - 1));
          if (viewingStudent?.id === id) setViewingStudent(null);
        },
        onUndo: async () => {
          // 2. Exact Restore on Undo
          await db.students.put(targetStudent);
          setAllStudents(prev => sortStudentsByScholarNo([...prev.filter(s => s.id !== id), targetStudent]));
          setTotalStudentsCount(prev => prev + 1);
          triggerNotification('success', `विद्यार्थी "${name}" का रिकॉर्ड पुनः रिस्टोर कर दिया गया।`);
          await addAuditLog({
            action: 'Restore',
            module: 'Student Directory',
            source: 'Undo Delete',
            studentId: id,
            studentName: name,
            scholarNo: targetStudent.rollNumber,
            userId: currentUser?.id || 'admin',
            userName: currentUser?.fullName || 'Developer',
            details: `Restored deleted student record "${name}" (ID: ${id})`
          });
        },
        onPermanentCommit: async () => {
          // 3. Finalize Deletion, Audit, and Sync with Cloud Firestore & Server
          recordStudentDeletionKeys(targetStudent);

          await addAuditLog({
            action: 'Delete',
            module: 'Student Directory',
            source: 'Manual Delete',
            studentId: id,
            studentName: name,
            scholarNo: targetStudent.rollNumber,
            userId: currentUser?.id || 'admin',
            userName: currentUser?.fullName || 'Developer',
            details: `Deleted student record "${name}" (ID: ${id})`
          });

          await incrementChangeCounter();
          localStorage.setItem('sms_app_pending_push', 'true');
          localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
          pushDatabaseToServer().then(() => loadDatabase()).catch(console.error);
        }
      });
    } catch (err: any) {
      console.error('Failed to delete student:', err);
      triggerNotification('error', 'Failed to delete student: ' + err.message);
      await loadDatabase();
    }
  };

  const handleViewStudent = (student: Student, e?: React.MouseEvent) => {
    const isAnchorClick = Boolean(e && (e.currentTarget as HTMLElement | null)?.tagName === 'A');
    if (isNativeLinkModifier(e)) {
      if (isAnchorClick) return;
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      openAppInNewTab({ tab: 'directory', viewStudentId: student.id });
      return;
    }
    if (isAnchorClick && e) e.preventDefault();
    setProfileViewMode('scholar-page');
    setViewingStudent(student);
  };

  const handleSaveScholarRegisterPage = async (updatedStudent: Student) => {
    try {
      const cleanScholar = cleanIdValue(updatedStudent.rollNumber || updatedStudent.scholarNo);
      if (cleanScholar) {
        const duplicate = allStudents.find((s) => {
          if (!s || s.isDeleted) return false;
          if (updatedStudent.id !== undefined && String(s.id) === String(updatedStudent.id)) return false;
          const eff = cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo);
          return eff === cleanScholar;
        });
        if (duplicate) {
          triggerNotification('error', `स्कालर क्रमांक "${cleanScholar}" पहले से विद्यार्थी "${duplicate.studentName}" पर दर्ज है।`);
          return;
        }
      }

      const payload: Student = {
        ...updatedStudent,
        rollNumber: updatedStudent.rollNumber?.trim() || '',
        scholarNo: updatedStudent.rollNumber?.trim() || '',
        studentName: normalizeHindiText(updatedStudent.studentName),
        fatherName: normalizeHindiText(updatedStudent.fatherName),
        motherName: normalizeHindiText(updatedStudent.motherName),
        address: normalizeHindiText(updatedStudent.address),
        updatedAt: Date.now() + 50,
      };

      await db.students.put(payload);

      setAllStudents((prev) => {
        const idx = prev.findIndex((s) => String(s.id) === String(payload.id));
        if (idx === -1) return sortStudentsByScholarNo([payload, ...prev]);
        const copy = [...prev];
        copy[idx] = payload;
        return sortStudentsByScholarNo(copy);
      });
      setViewingStudent(payload);

      await addAuditLog({
        action: 'Edit',
        module: 'Scholar Register Page',
        source: 'Digital Scholar Page',
        studentId: payload.id,
        studentName: payload.studentName,
        scholarNo: payload.rollNumber,
        userId: currentUser?.id || 'admin',
        userName: currentUser?.fullName || 'Developer',
        details: `स्कॉलर रजिस्टर पृष्ठ अपडेट किया गया: ${payload.studentName} (स्कालर क्र. ${payload.rollNumber || '-'})`
      });

      await incrementChangeCounter();
      localStorage.setItem('sms_app_pending_push', 'true');
      localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
      pushDatabaseToServer().catch(console.error);
      triggerNotification('success', `विद्यार्थी "${payload.studentName}" का स्कॉलर रजिस्टर पृष्ठ सफलतापूर्वक सहेजा गया।`);
    } catch (err: any) {
      console.error('Failed to save Scholar Register page:', err);
      triggerNotification('error', 'स्कॉलर रजिस्टर पृष्ठ सहेजने में त्रुटि: ' + (err?.message || 'अज्ञात त्रुटि'));
    }
  };

  const handleResetScholarRegisterPage = async (student: Student) => {
    try {
      const resetRecord: Student = {
        ...student,
        scholarRegisterPage: undefined,
        updatedAt: Date.now() + 50,
      };
      await db.students.put(resetRecord);
      setAllStudents((prev) =>
        prev.map((s) => (String(s.id) === String(resetRecord.id) ? resetRecord : s))
      );
      setViewingStudent(resetRecord);

      await addAuditLog({
        action: 'Edit',
        module: 'Scholar Register Page',
        source: 'Reset Scholar Page',
        studentId: resetRecord.id,
        studentName: resetRecord.studentName,
        scholarNo: resetRecord.rollNumber,
        userId: currentUser?.id || 'admin',
        userName: currentUser?.fullName || 'Developer',
        details: `स्कॉलर रजिस्टर पृष्ठ के अतिरिक्त विवरण साफ़ किए गए: ${resetRecord.studentName}`
      });

      await incrementChangeCounter();
      localStorage.setItem('sms_app_pending_push', 'true');
      localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
      pushDatabaseToServer().catch(console.error);
      triggerNotification('success', `विद्यार्थी "${student.studentName}" के पृष्ठ के अतिरिक्त विवरण हटा दिए गए।`);
    } catch (err: any) {
      console.error('Failed to reset Scholar Register page:', err);
      triggerNotification('error', 'पृष्ठ रीसेट करने में त्रुटि हुई।');
    }
  };

  const handleEditStudent = (student: Student, e?: React.MouseEvent) => {
    const isAnchorClick = Boolean(e && (e.currentTarget as HTMLElement | null)?.tagName === 'A');
    if (isNativeLinkModifier(e)) {
      if (isAnchorClick) return;
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      openAppInNewTab({ tab: 'add', editStudentId: student.id });
      return;
    }
    if (isAnchorClick && e) e.preventDefault();
    setEditingStudent(student);
    setFormFields({ 
      ...student,
      samagraId: formatSamagraId(student.samagraId),
      apaarId: formatApaarId(student.apaarId),
      penNumber: formatPenNumber(student.penNumber),
      dob: formatDateToDDMMYYYY(student.dob),
      admissionDate: formatDateToDDMMYYYY(student.admissionDate),
      tcIssueDate: formatDateToDDMMYYYY(student.tcIssueDate)
    });
    setFormErrors({});
    setActiveTab('add');
    setViewingStudent(null);
    setViewingRegister(null);
  };

  const handleEditStudentWithFocus = (student: Student, focusFieldName?: string) => {
    handleEditStudent(student);
    if (focusFieldName) {
      setTimeout(() => {
        const el = document.getElementById(focusFieldName);
        if (el) {
          el.focus();
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 250);
    }
  };

  const handleOpenTcModal = (student: Student, e?: React.MouseEvent) => {
    const isAnchorClick = Boolean(e && (e.currentTarget as HTMLElement | null)?.tagName === 'A');
    if (isNativeLinkModifier(e)) {
      if (isAnchorClick) return;
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      openAppInNewTab({ tab: 'tc', tcStudentId: student.id });
      return;
    }
    if (isAnchorClick && e) e.preventDefault();
    const salutation = student.gender === 'Female' ? 'कुमारी' : 'श्री';
    const formattedDob = formatDateToDDMMYYYY(student.dob);
    const dobWords = convertDateToHindiWords(formattedDob);
    const formattedAdmDate = formatDateToDDMMYYYY(student.admissionDate);
    
    // Strict TC Issue Date: Do NOT auto-fill with current date if student.tcIssueDate is missing/blank.
    const formattedTcDate = student.tcIssueDate ? formatDateToDDMMYYYY(student.tcIssueDate) : '';

    const lastClassVal = normalizeClassName(student.lastClassStudy || student.className || '');
    const admissionClassVal = normalizeClassName(student.className || '');

    const logoVal = student.generatedTcDetails?.schoolLogo !== undefined 
      ? student.generatedTcDetails.schoolLogo 
      : (schoolLogo || '');

    const savedWatermark = localStorage.getItem('tc_show_watermark') !== 'false';
    setTcShowWatermark(savedWatermark);

    const scholarNoVal = student.rollNumber || student.generatedTcDetails?.scholarNo || '';
    const matchedReg = getStudentRegister(scholarNoVal, registers);
    const rawRegNo = student.generatedTcDetails?.registerNo
      ? String(student.generatedTcDetails.registerNo)
      : (matchedReg ? (matchedReg.registerNumber ? String(matchedReg.registerNumber) : matchedReg.name) : (student.generatedTcDetails?.bookNo || '1'));
    const registerNoVal = rawRegNo.replace(/^(Register|रजिस्टर)\s*/i, '');
    const admissionRegNoVal = student.generatedTcDetails?.admissionRegNo || scholarNoVal;

    // Rule 1: PEN, APAAR ID & Samagra ID must remain strictly blank unless explicitly entered and saved within the student's profile.
    const studentPen = (student.penNumber && student.penNumber.trim()) ? student.penNumber.trim() : '';
    const studentApaar = (student.apaarId && student.apaarId.trim()) ? student.apaarId.trim() : '';
    const studentSamagra = (student.samagraId && student.samagraId.trim()) ? student.samagraId.trim() : '';

    let initialTcForm: Record<string, any>;
    if (student.generatedTcDetails) {
      const existingTcIssueDate = formattedTcDate || (student.generatedTcDetails.tcIssueDate ? formatDateToDDMMYYYY(student.generatedTcDetails.tcIssueDate) : '');
      const effectiveDob = formattedDob || formatDateToDDMMYYYY(student.generatedTcDetails.dob);
      const effectiveAdmDate = formattedAdmDate || formatDateToDDMMYYYY(student.generatedTcDetails.admissionDate);
      initialTcForm = {
        ...student.generatedTcDetails,
        admissionClass: normalizeClassName(student.className || student.generatedTcDetails.admissionClass),
        lastClass: student.lastClassStudy
          ? normalizeClassName(student.lastClassStudy)
          : (student.generatedTcDetails.lastClass !== undefined
            ? normalizeClassName(student.generatedTcDetails.lastClass)
            : lastClassVal),
        lastYear: student.lastClassYear || student.generatedTcDetails.lastYear || new Date().getFullYear().toString(),
        examClass: normalizeClassName(student.generatedTcDetails.examClass || lastClassVal),
        examResult: student.lastClassResult || student.generatedTcDetails.examResult || 'उत्तीर्ण',
        registerNo: registerNoVal,
        scholarNo: scholarNoVal,
        admissionRegNo: admissionRegNoVal,
        salutation: student.generatedTcDetails.salutation || salutation,
        dob: effectiveDob,
        dobInWords: cleanDobInWords(student.generatedTcDetails.dobInWords || convertDateToHindiWords(effectiveDob)),
        admissionDate: effectiveAdmDate,
        religion: student.religion || student.generatedTcDetails.religion || 'हिन्दू',
        caste: student.caste || student.generatedTcDetails.caste || '',
        subCaste: student.subCaste || student.generatedTcDetails.subCaste || '',
        schoolLogo: logoVal,
        showWatermark: savedWatermark,
        studentName: student.studentName || student.generatedTcDetails.studentName,
        fatherName: student.fatherName || student.generatedTcDetails.fatherName,
        motherName: student.motherName || student.generatedTcDetails.motherName,
        tcIssueDate: existingTcIssueDate,
        issueDate: existingTcIssueDate,
        penNumber: formatPenNumber(studentPen),
        apaarId: formatApaarId(studentApaar),
        samagraId: formatSamagraId(studentSamagra)
      };
    } else {
      initialTcForm = {
        schoolLogo: logoVal,
        showWatermark: savedWatermark,
        outwardNo: '',
        registerNo: registerNoVal,
        scholarNo: scholarNoVal,
        salutation,
        studentName: student.studentName || '',
        fatherName: student.fatherName || '',
        motherName: student.motherName || '',
        religion: student.religion || 'हिन्दू',
        caste: student.caste || '',
        subCaste: student.subCaste || '',
        admissionClass: admissionClassVal,
        admissionMedium: 'हिन्दी',
        admissionDate: formattedAdmDate,
        admissionRegNo: scholarNoVal,
        dob: formattedDob,
        dobInWords: dobWords,
        lastClass: lastClassVal,
        lastMedium: 'हिन्दी',
        lastYear: student.lastClassYear || new Date().getFullYear().toString(),
        examClass: lastClassVal,
        examResult: student.lastClassResult || 'उत्तीर्ण',
        tcIssueDate: formattedTcDate,
        behavior: 'उत्तम',
        place: 'धार, जिला-धार (म.प्र.)',
        issueDate: formattedTcDate,
        penNumber: formatPenNumber(studentPen),
        apaarId: formatApaarId(studentApaar),
        samagraId: formatSamagraId(studentSamagra)
      };
    }

    tcSkipNextAutoSaveRef.current = true;
    tcStudentRef.current = student;
    tcFormRef.current = initialTcForm;
    tcLastSavedSnapshotRef.current = JSON.stringify(initialTcForm);
    setTcForm(initialTcForm);
    setTcStudent(student);
  };

  const isCompleteTcDate = (val: string): boolean => {
    const trimmed = val.trim();
    return /^\d{2}-\d{2}-\d{4}$/.test(trimmed) || /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  };

  const resolveTcDateForStudentDb = (rawVal: unknown, fallbackVal: string): string => {
    const trimmed = String(rawVal ?? '').trim();
    if (!trimmed) return '';
    if (isCompleteTcDate(trimmed)) {
      return parseDateToYYYYMMDD(trimmed);
    }
    return fallbackVal || '';
  };

  const persistTcChangesToDatabase = (
    targetStudent: Student | null,
    formSnapshot: Record<string, any>,
    immediateServerPush = false
  ): Promise<void> => {
    if (!targetStudent || targetStudent.id === undefined || targetStudent.id === null) {
      return Promise.resolve();
    }

    const serialized = JSON.stringify(formSnapshot);
    if (serialized === tcLastSavedSnapshotRef.current) {
      if (immediateServerPush && tcServerPushTimerRef.current) {
        clearTimeout(tcServerPushTimerRef.current);
        tcServerPushTimerRef.current = null;
        return pushDatabaseToServer().then(() => {}).catch(console.error);
      }
      return Promise.resolve();
    }

    tcLastSavedSnapshotRef.current = serialized;
    const studentId = targetStudent.id;

    const runSave = async () => {
      try {
        const latestBase: Student =
          (tcStudentRef.current && String(tcStudentRef.current.id) === String(studentId)
            ? tcStudentRef.current
            : (await db.students.get(studentId as any)) || targetStudent);

        const rawScholar = String(formSnapshot.scholarNo ?? '').trim();
        const cleanNewScholar = cleanIdValue(rawScholar);
        const oldScholarStr = String(latestBase.rollNumber || (latestBase as any).scholarNo || '').trim();
        const cleanOldScholar = cleanIdValue(oldScholarStr);

        let effectiveScholar = oldScholarStr;
        let scholarChangedCleanly = false;
        if (rawScholar && cleanNewScholar) {
          if (cleanNewScholar !== cleanOldScholar) {
            const collidingStudent = await db.students
              .filter(s => {
                if (!s || s.isDeleted || isGhostOrDummyStudentRecord(s)) return false;
                if (String(s.id) === String(studentId)) return false;
                const eff = cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo);
                return eff === cleanNewScholar;
              })
              .first();
            if (collidingStudent) {
              triggerNotification(
                'error',
                `स्कॉलर नंबर "${rawScholar}" पहले से ${collidingStudent.studentName || 'किसी अन्य विद्यार्थी'} पर दर्ज है।`
              );
            } else {
              effectiveScholar = rawScholar;
              scholarChangedCleanly = true;
            }
          } else {
            effectiveScholar = rawScholar;
          }
        }

        const rawIssueDate = String(formSnapshot.tcIssueDate ?? '').trim();
        const hasValidCompleteIssueDate = isCompleteTcDate(rawIssueDate);
        const dbTcIssueDate = resolveTcDateForStudentDb(rawIssueDate, latestBase.tcIssueDate || '');
        const safeDetailsIssueDate = !rawIssueDate
          ? ''
          : hasValidCompleteIssueDate
            ? rawIssueDate
            : (latestBase.generatedTcDetails?.tcIssueDate || (latestBase.tcIssueDate ? formatDateToDDMMYYYY(latestBase.tcIssueDate) : ''));
        const wasAlreadyIssued = Boolean(latestBase.isTcGenerated);
        const nextIsTcGenerated = hasValidCompleteIssueDate || wasAlreadyIssued;
        const nextTcGeneratedAt = nextIsTcGenerated
          ? (latestBase.tcGeneratedAt || Date.now())
          : latestBase.tcGeneratedAt;

        const nextStudentName = String(formSnapshot.studentName ?? '').trim()
          ? normalizeHindiText(formSnapshot.studentName)
          : latestBase.studentName;
        const nextAdmissionClass = String(formSnapshot.admissionClass ?? '').trim()
          ? normalizeClassName(formSnapshot.admissionClass)
          : latestBase.className;

        let nextGender = latestBase.gender || '';
        const canonicalExistingGender = canonicalizeGender(latestBase.gender);
        if (formSnapshot.salutation === 'कुमारी' && canonicalExistingGender !== 'Female') {
          nextGender = 'Female';
        } else if (formSnapshot.salutation === 'श्री' && canonicalExistingGender === 'Female') {
          nextGender = 'Male';
        }

        const nowTs = Math.max(Date.now() + 50, Number(latestBase.updatedAt || 0) + 1);
        const updatedRecord: Student = {
          ...latestBase,
          studentName: nextStudentName,
          fatherName: normalizeHindiText(formSnapshot.fatherName ?? latestBase.fatherName ?? ''),
          motherName: normalizeHindiText(formSnapshot.motherName ?? latestBase.motherName ?? ''),
          gender: nextGender,
          religion: normalizeHindiText(formSnapshot.religion ?? latestBase.religion ?? ''),
          caste: normalizeHindiText(formSnapshot.caste ?? latestBase.caste ?? ''),
          subCaste: normalizeHindiText(formSnapshot.subCaste ?? latestBase.subCaste ?? ''),
          className: nextAdmissionClass,
          admissionDate: resolveTcDateForStudentDb(formSnapshot.admissionDate, latestBase.admissionDate || ''),
          dob: resolveTcDateForStudentDb(formSnapshot.dob, latestBase.dob || ''),
          lastClassStudy: normalizeClassName(formSnapshot.lastClass ?? ''),
          lastClassYear: String(formSnapshot.lastYear ?? '').trim(),
          lastClassResult: String(formSnapshot.examResult ?? '').trim(),
          penNumber: cleanIdValue(formSnapshot.penNumber),
          apaarId: cleanIdValue(formSnapshot.apaarId),
          samagraId: cleanIdValue(formSnapshot.samagraId),
          rollNumber: effectiveScholar,
          scholarNo: effectiveScholar,
          tcIssueDate: dbTcIssueDate,
          isTcGenerated: nextIsTcGenerated,
          tcGeneratedAt: nextTcGeneratedAt,
          generatedTcDetails: {
            ...formSnapshot,
            scholarNo: effectiveScholar,
            tcIssueDate: safeDetailsIssueDate,
            issueDate: safeDetailsIssueDate,
          },
          updatedAt: nowTs,
        };

        await withDbSyncLock(async () => {
          await db.students.put(updatedRecord);
        });

        if (scholarChangedCleanly && cleanOldScholar && cleanNewScholar && cleanOldScholar !== cleanNewScholar) {
          addPendingDeletedKey(`sch_${cleanOldScholar.toLowerCase()}`);
          removePendingDeletedKeysForScholar(cleanNewScholar, studentId);
        }

        if (tcStudentRef.current && String(tcStudentRef.current.id) === String(studentId)) {
          tcStudentRef.current = updatedRecord;
        }

        setAllStudents(prev => {
          const idx = prev.findIndex(s => String(s.id) === String(studentId));
          if (idx === -1) return sortStudentsByScholarNo([updatedRecord, ...prev]);
          const prevScholar = String(prev[idx].rollNumber || (prev[idx] as any).scholarNo || '').trim();
          const copy = [...prev];
          copy[idx] = updatedRecord;
          if (prevScholar === effectiveScholar) return copy;
          return sortStudentsByScholarNo(copy);
        });

        setViewingStudent(prev => (prev && String(prev.id) === String(studentId) ? updatedRecord : prev));

        try {
          localStorage.setItem('sms_app_pending_push', 'true');
          localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
          const nextCounter = getChangeCounter() + 1;
          localStorage.setItem('student_sms_change_counter', String(nextCounter));
          setChangesCount(nextCounter);
        } catch {}

        if (tcServerPushTimerRef.current) {
          clearTimeout(tcServerPushTimerRef.current);
          tcServerPushTimerRef.current = null;
        }

        if (immediateServerPush) {
          await triggerAutomaticBackup().catch(() => {});
          await pushDatabaseToServer().catch(console.error);
        } else {
          tcServerPushTimerRef.current = setTimeout(async () => {
            tcServerPushTimerRef.current = null;
            try {
              await triggerAutomaticBackup();
              await pushDatabaseToServer();
            } catch (syncErr) {
              console.warn('TC auto-sync deferred:', syncErr);
            }
          }, 850);
        }
      } catch (err) {
        console.error('TC auto-save failed:', err);
      }
    };

    tcSaveQueueRef.current = tcSaveQueueRef.current.then(runSave, runSave);
    return tcSaveQueueRef.current;
  };

  const flushTcAutoSave = (immediateServerPush = true): Promise<void> => {
    if (tcAutoSaveTimerRef.current) {
      clearTimeout(tcAutoSaveTimerRef.current);
      tcAutoSaveTimerRef.current = null;
    }
    const activeStudent = tcStudentRef.current;
    const latestForm = { ...tcFormRef.current };
    return persistTcChangesToDatabase(activeStudent, latestForm, immediateServerPush);
  };

  const handleCloseTcModal = () => {
    void flushTcAutoSave(true);
    tcStudentRef.current = null;
    setTcStudent(null);
  };

  // Automatic real-time apply & auto-save for both Already Generated TC and New Generate TC
  useEffect(() => {
    tcFormRef.current = tcForm;
    if (!tcStudent || !tcStudentRef.current) return;
    if (tcSkipNextAutoSaveRef.current) {
      tcSkipNextAutoSaveRef.current = false;
      return;
    }
    const serialized = JSON.stringify(tcForm);
    if (serialized === tcLastSavedSnapshotRef.current) return;

    if (tcAutoSaveTimerRef.current) {
      clearTimeout(tcAutoSaveTimerRef.current);
    }
    const studentSnapshot = tcStudentRef.current;
    const formSnapshot = { ...tcForm };
    tcAutoSaveTimerRef.current = setTimeout(() => {
      tcAutoSaveTimerRef.current = null;
      void persistTcChangesToDatabase(studentSnapshot, formSnapshot, false);
    }, 450);
  }, [tcForm, tcStudent]);

  useEffect(() => {
    return () => {
      if (tcAutoSaveTimerRef.current) {
        clearTimeout(tcAutoSaveTimerRef.current);
        tcAutoSaveTimerRef.current = null;
      }
      if (tcServerPushTimerRef.current) {
        clearTimeout(tcServerPushTimerRef.current);
        tcServerPushTimerRef.current = null;
      }
    };
  }, []);

  const handlePrintTC = () => {
    if (!tcForm.tcIssueDate || !tcForm.tcIssueDate.trim()) {
      triggerNotification('error', 'स्थानांतरण प्रमाण पत्र (TC) प्रिंट/जारी करने के लिए "टीसी जारी दिनांक" (TC Issue Date) दर्ज करना अनिवार्य है।');
      return;
    }

    // Flush any pending TC edits to local DB and Cloud SQL without blocking the synchronous window.print() gesture
    void flushTcAutoSave(true);

    // Ensure TC always prints in A4 Portrait (clear any leftover landscape register print style)
    document.body.classList.remove('print-landscape-mode');
    const staleLandscapeStyle = document.getElementById('register-landscape-print-style');
    if (staleLandscapeStyle && staleLandscapeStyle.parentNode) {
      staleLandscapeStyle.parentNode.removeChild(staleLandscapeStyle);
    }

    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    const printStart = Date.now();
    let printThrew = false;
    try {
      window.print();
    } catch (err) {
      console.warn('Direct window.print() failed:', err);
      printThrew = true;
    }
    window.removeEventListener('beforeprint', onBeforePrint);
    const elapsed = Date.now() - printStart;

    // Inform cleanly only if an embedded sandboxed preview iframe (like AI Studio Preview) blocks window.print()
    if (printThrew || (!beforePrintFired && elapsed < 120)) {
      triggerNotification(
        'info',
        'AI Studio प्रीव्यू मोड में ब्राउज़र प्रिंट डायलॉग ब्लॉक रहता है। सीधे प्रिंट करने के लिए ऐप को फुल ब्राउज़र टैब (New Tab) में खोलें।'
      );
    }
  };

  const handleDownloadPdfTC = async () => {
    if (!tcForm.tcIssueDate || !tcForm.tcIssueDate.trim()) {
      triggerNotification('error', 'स्थानांतरण प्रमाण पत्र (TC) PDF बनाने के लिए "टीसी जारी दिनांक" (TC Issue Date) दर्ज करना अनिवार्य है।');
      return;
    }
    await flushTcAutoSave(true);

    try {
      setIsGeneratingPdf(true);
      triggerNotification('info', 'स्थानांतरण प्रमाण पत्र (TC) की PDF तैयार की जा रही है...');

      const printArea = document.getElementById('tc-print-area');
      if (!printArea) {
        throw new Error('TC print area container not found');
      }

      const sheets = Array.from(printArea.querySelectorAll('.tc-single-sheet')) as HTMLElement[];
      if (sheets.length === 0) {
        throw new Error('No TC sheet elements found in print area');
      }

      // Helper to convert modern CSS Color Level 4 values (oklch/oklab/color-mix) to html2canvas-safe rgba strings
      const colorConvCanvas = document.createElement('canvas');
      colorConvCanvas.width = 1;
      colorConvCanvas.height = 1;
      const colorConvCtx = colorConvCanvas.getContext('2d', { willReadFrequently: true });
      const resolveToSafeRgba = (cssColor: string, fallback: string): string => {
        if (!cssColor || cssColor === 'transparent' || cssColor === 'none') return cssColor;
        if (!/oklch|oklab|color-mix|lab\(|lch\(|color\(/i.test(cssColor)) return cssColor;
        try {
          if (!colorConvCtx) return fallback;
          colorConvCtx.clearRect(0, 0, 1, 1);
          colorConvCtx.fillStyle = fallback;
          colorConvCtx.fillStyle = cssColor;
          colorConvCtx.fillRect(0, 0, 1, 1);
          const data = colorConvCtx.getImageData(0, 0, 1, 1).data;
          return `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${(data[3] / 255).toFixed(3)})`;
        } catch {
          return fallback;
        }
      };

      const pdf = new jsPDF({
        unit: 'mm',
        format: 'a4',
        orientation: 'portrait',
      });

      for (let i = 0; i < sheets.length; i++) {
        const sheet = sheets[i];

        // Clone sheet to an offscreen container to isolate from preview scale transform and parent styles
        const clone = sheet.cloneNode(true) as HTMLElement;
        const cloneId = `tc-pdf-export-sheet-${i}`;
        clone.id = cloneId;
        clone.style.position = 'fixed';
        clone.style.left = '-9999px';
        clone.style.top = '0';
        clone.style.width = '210mm';
        clone.style.minWidth = '210mm';
        clone.style.maxWidth = '210mm';
        clone.style.height = '297mm';
        clone.style.minHeight = '297mm';
        clone.style.maxHeight = '297mm';
        clone.style.margin = '0';
        clone.style.padding = '12mm';
        clone.style.boxSizing = 'border-box';
        clone.style.backgroundColor = '#ffffff';
        clone.style.color = '#000000';
        clone.style.boxShadow = 'none';
        clone.style.transform = 'none';

        document.body.appendChild(clone);

        const canvas = await html2canvas(clone, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0,
          windowWidth: 1200,
          onclone: (clonedDoc) => {
            // Normalize Tailwind v4 oklch() / oklab() colors in cloned DOM so html2canvas@1.4.1 never fails
            clonedDoc.documentElement.style.backgroundColor = '#ffffff';
            clonedDoc.documentElement.style.color = '#000000';
            clonedDoc.body.style.backgroundColor = '#ffffff';
            clonedDoc.body.style.color = '#000000';

            const safeStyle = clonedDoc.createElement('style');
            safeStyle.textContent = `
              :root, html, body {
                --color-white: #ffffff !important;
                --color-black: #000000 !important;
                --color-slate-50: #f8fafc !important;
                --color-slate-100: #f1f5f9 !important;
                --color-slate-200: #e2e8f0 !important;
                --color-slate-300: #cbd5e1 !important;
                --color-slate-700: #334155 !important;
                --color-slate-800: #1e293b !important;
                --color-slate-900: #0f172a !important;
                --color-slate-950: #020617 !important;
                --tw-shadow: 0 0 #0000 !important;
                --tw-shadow-color: transparent !important;
                --tw-ring-shadow: 0 0 #0000 !important;
                background-color: #ffffff !important;
                color: #000000 !important;
              }
              #${cloneId}, #${cloneId} * {
                box-shadow: none !important;
                text-shadow: none !important;
                outline-color: transparent !important;
              }
            `;
            clonedDoc.head.appendChild(safeStyle);

            const clonedSheet = clonedDoc.getElementById(cloneId);
            const win = clonedDoc.defaultView;
            if (clonedSheet && win) {
              const allEls = [clonedSheet, ...Array.from(clonedSheet.querySelectorAll<HTMLElement>('*'))];
              for (const el of allEls) {
                const cs = win.getComputedStyle(el);
                if (/oklch|oklab|color-mix|lab\(|lch\(|color\(/i.test(cs.color)) {
                  el.style.color = resolveToSafeRgba(cs.color, '#020617');
                }
                if (/oklch|oklab|color-mix|lab\(|lch\(|color\(/i.test(cs.backgroundColor)) {
                  el.style.backgroundColor = resolveToSafeRgba(cs.backgroundColor, 'transparent');
                }
                if (/oklch|oklab|color-mix|lab\(|lch\(|color\(/i.test(cs.borderTopColor)) {
                  el.style.borderTopColor = resolveToSafeRgba(cs.borderTopColor, '#000000');
                }
                if (/oklch|oklab|color-mix|lab\(|lch\(|color\(/i.test(cs.borderRightColor)) {
                  el.style.borderRightColor = resolveToSafeRgba(cs.borderRightColor, '#000000');
                }
                if (/oklch|oklab|color-mix|lab\(|lch\(|color\(/i.test(cs.borderBottomColor)) {
                  el.style.borderBottomColor = resolveToSafeRgba(cs.borderBottomColor, '#000000');
                }
                if (/oklch|oklab|color-mix|lab\(|lch\(|color\(/i.test(cs.borderLeftColor)) {
                  el.style.borderLeftColor = resolveToSafeRgba(cs.borderLeftColor, '#000000');
                }
              }
            }
          }
        });

        if (clone.parentNode) {
          clone.parentNode.removeChild(clone);
        }

        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        if (i > 0) {
          pdf.addPage('a4', 'portrait');
        }
        pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      }

      const rawName = tcForm.studentName || (tcStudent ? tcStudent.studentName : '') || 'Student';
      const safeName = rawName.replace(/[^a-zA-Z0-9_\u0900-\u097F]/g, '_');
      const rawScholar = tcForm.scholarNo || (tcStudent ? tcStudent.scholarNo : '') || '0';
      const safeScholar = rawScholar.replace(/[^a-zA-Z0-9_]/g, '_');
      const fileName = `Transfer_Certificate_${safeName}_${safeScholar}.pdf`;

      pdf.save(fileName);
      triggerNotification('success', `TC की PDF फाइल (${fileName}) डाउनलोड हो गई है!`);
    } catch (err) {
      console.error('Failed to generate TC PDF:', err);
      triggerNotification('error', 'TC की PDF फाइल बनाने में समस्या आई। कृपया पुनः प्रयास करें।');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleRevokeTc = async (student: Student, targetElOrId?: HTMLElement | string) => {
    if (!student.id) return;
    const prevTcDetails = {
      isTcGenerated: student.isTcGenerated,
      tcIssueDate: student.tcIssueDate,
      tcGeneratedAt: student.tcGeneratedAt,
      generatedTcDetails: student.generatedTcDetails
    };

    await requestAnimatedDelete({
      id: `tc_${student.id}`,
      itemName: `TC of "${student.studentName}"`,
      itemType: 'Transfer Certificate',
      elementRefOrId: targetElOrId || `tc-row-${student.id}`,
      onExecuteDelete: async () => {
        const revokeTs = Date.now() + 50;
        await db.students.update(student.id!, {
          isTcGenerated: false,
          tcIssueDate: '',
          tcGeneratedAt: undefined,
          generatedTcDetails: undefined,
          updatedAt: revokeTs,
        });
        setAllStudents(prev => prev.map(s => s.id === student.id ? {
          ...s,
          isTcGenerated: false,
          tcIssueDate: '',
          tcGeneratedAt: undefined,
          generatedTcDetails: undefined,
          updatedAt: revokeTs,
        } : s));
      },
      onUndo: async () => {
        const undoTs = Date.now() + 50;
        await db.students.update(student.id!, { ...prevTcDetails, updatedAt: undoTs });
        setAllStudents(prev => prev.map(s => s.id === student.id ? { ...s, ...prevTcDetails, updatedAt: undoTs } : s));
        triggerNotification('success', `"${student.studentName}" का TC रिकॉर्ड पुनः रिस्टोर कर दिया गया।`);
      },
      onPermanentCommit: async () => {
        await incrementChangeCounter();
        await loadDatabase();
        await pushDatabaseToServer();
      }
    });
  };

  const resetFormForNewEntry = () => {
    setEditingStudent(null);
    setFormFields({
      studentName: '',
      fatherName: '',
      motherName: '',
      admissionDate: '',
      className: '6 टी',
      section: 'A',
      rollNumber: '',
      dob: '',
      gender: 'Male',
      mobile: '',
      address: '',
      tcIssueDate: '',
      samagraId: '',
      penNumber: '',
      apaarId: '',
      remarks: '',
      religion: '',
      caste: '',
      subCaste: '',
      lastClassStudy: '',
      lastClassYear: '',
      lastClassResult: 'उत्तीर्ण'
    });
    setFormErrors({});
    setActiveTab('add');
  };

  const handleCancelForm = () => {
    setEditingStudent(null);
    setFormFields({
      studentName: '',
      fatherName: '',
      motherName: '',
      admissionDate: '',
      className: '6 टी',
      section: 'A',
      rollNumber: '',
      dob: '',
      gender: 'Male',
      mobile: '',
      address: '',
      tcIssueDate: '',
      samagraId: '',
      penNumber: '',
      apaarId: '',
      remarks: '',
      religion: '',
      caste: '',
      subCaste: '',
      lastClassStudy: '',
      lastClassYear: '',
      lastClassResult: 'उत्तीर्ण'
    });
    setFormErrors({});
    setActiveTab('directory');
  };

  const handleResetDatabase = () => {
    setAppConfirmDialog({
      title: 'Format & Wipe Entire Database?',
      tone: 'danger',
      confirmLabel: 'Yes, Wipe Entire Database',
      message: (
        <>
          ⚠️ चेतावनी (WARNING): क्या आप वाकई स्थानीय और सर्वर दोनों जगह से पूरा डेटाबेस खाली करना चाहते हैं?
          <span className="block mt-1 text-slate-500 dark:text-slate-400">
            This will permanently wipe/format ALL student records and backups locally &amp; on server.
          </span>
        </>
      ),
      onConfirm: async () => {
        try {
          const wiped = await wipeEntireDatabase(true);
          if (wiped) {
            setAllStudents([]);
            setTotalStudentsCount(0);
            setViewingStudent(null);
            setSelectedStudents(new Set());
            setIntegrityStatus(null);
            setLastSyncTimestamp(null);
            await loadDatabase();
            triggerNotification('success', 'डेटाबेस पूरी तरह से वाइप/फॉर्मेट कर दिया गया है। (Database formatted & wiped successfully)');
          }
        } catch (err) {
          console.error('Failed to reset database:', err);
          triggerNotification('error', 'Failed to reset database.');
          await loadDatabase();
        }
      },
    });
  };

  const handleRunIntegrityVerification = async () => {
    try {
      triggerNotification('info', '🔍 Checking student database integrity & unique constraints...');
      const res = await verifyDatabaseIntegrity();
      setIntegrityStatus({ verified: true, ...res });
      await loadDatabase();
      triggerNotification(
        'success',
        `✅ Verified ${res.verifiedCount} student records. Removed ${res.duplicatesRemoved} duplicates and repaired ${res.repairsCount} entries.`
      );
      await addAuditLog({
        action: 'Sync',
        module: 'Database Integrity',
        source: 'Manual Verification',
        userId: currentUser?.id || 'admin',
        userName: currentUser?.fullName || 'Developer',
        details: `Integrity check completed: Verified ${res.verifiedCount}, Removed ${res.duplicatesRemoved} duplicates, Repaired ${res.repairsCount}.`
      });
    } catch (err: any) {
      triggerNotification('error', 'Integrity check failed: ' + err.message);
    }
  };

  const handleOpenAuditLogModal = async () => {
    setIsAdminDropdownOpen(false);
    try {
      const logs = await getAuditLogs();
      setAuditLogsList(logs);
      setShowAuditLogModal(true);
    } catch (err: any) {
      triggerNotification('error', 'Failed to load audit logs.');
    }
  };

  const handleClearAuditLogs = async () => {
    const previousLogs = [...auditLogsList];
    await requestAnimatedDelete({
      id: 'audit_logs_all',
      itemName: 'All Audit Logs',
      itemType: 'Audit Log',
      onExecuteDelete: async () => {
        await clearAuditLogs();
        setAuditLogsList([]);
      },
      onUndo: async () => {
        for (const log of previousLogs) {
          await addAuditLog(log);
        }
        setAuditLogsList(previousLogs);
        triggerNotification('success', 'ऑडिट लॉग पुनः रिस्टोर कर दिए गए।');
      }
    });
  };

  const handleDeleteBackup = async (id: number, targetElOrId?: HTMLElement | string) => {
    const backupItem = await db.backups.get(id);
    await requestAnimatedDelete({
      id: `backup_${id}`,
      itemName: `Backup Snapshot #${id}`,
      itemType: 'Backup',
      elementRefOrId: targetElOrId || `backup-card-${id}`,
      onExecuteDelete: async () => {
        await deleteBackupItem(id);
        await loadDatabase();
      },
      onUndo: async () => {
        if (backupItem) {
          await db.backups.put(backupItem);
          await loadDatabase();
          triggerNotification('success', `बैकअप #${id} पुनः रिस्टोर कर दिया गया।`);
        }
      }
    });
  };

  // 4. File Imports & Mapping
  const handleImportFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFile(file);
    const reader = new FileReader();
    
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        let headers: string[] = [];
        let rows: any[] = [];

        if (file.name.endsWith('.csv')) {
          const parsed = Papa.parse(data as string, { header: false, skipEmptyLines: true });
          if (parsed.data.length > 0) {
            headers = (parsed.data[0] as string[]).map(h => h.trim());
            rows = parsed.data.slice(1);
          }
        } else {
          // Excel sheets
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[firstSheetName];
          const jsonRows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
          if (jsonRows.length > 0) {
            headers = (jsonRows[0] as string[]).map(h => h?.toString().trim() || '');
            rows = jsonRows.slice(1);
          }
        }

        setFileHeaders(headers);
        setParsedRows(rows);

        // Auto mapping
        const initialMapping: Record<string, string> = {};
        studentFieldsList.forEach(f => {
          const matched = headers.find(h => 
            h.toLowerCase() === f.key.toLowerCase() || 
            h.toLowerCase().replace(/[^a-z0-9]/g, '') === f.key.toLowerCase()
          );
          if (matched) initialMapping[f.key] = matched;
        });
        setColumnMappings(initialMapping);
      } catch (err) {
        triggerNotification('error', 'Failed to parse file structure.');
      }
    };

    if (file.name.endsWith('.csv')) {
      reader.readAsText(file, 'UTF-8');
    } else {
      reader.readAsArrayBuffer(file);
    }
  };

  const EXPORT_REGISTER_HEADERS = [
    'Student Name',
    'Father Name',
    'Mother Name',
    'Class',
    'Section',
    'Scholar Number',
    'Date of Birth',
    'Gender',
    'Admission Date',
    'Mobile Number',
    'Address',
    'Samagra ID',
    'PEN Number',
    'APAAR ID',
    'Religion',
    'Category/Caste',
    'Sub-Caste',
    'Last Class Studied',
    'Last Class Year',
    'Last Class Result',
    'TC Issue Date',
    'Remarks'
  ];

  const getStudentExportRow = (s: Student) => [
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
    formatCategoryHindi(s.caste) || '',
    s.subCaste || '',
    s.lastClassStudy || '',
    s.lastClassYear || '',
    s.lastClassResult || '',
    s.tcIssueDate ? formatDateToDDMMYYYY(s.tcIssueDate) : '',
    s.remarks || ''
  ];

  const handleDownloadTemplate = () => {
    try {
      const ws = XLSX.utils.aoa_to_sheet([EXPORT_REGISTER_HEADERS]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Student_Register_Template');
      XLSX.writeFile(wb, 'Student_Register_Import_Template.xlsx');
      triggerNotification('success', 'Downloaded Excel Import Template containing all Student Register fields.');
    } catch (err: any) {
      triggerNotification('error', 'Failed to generate Excel template: ' + err.message);
    }
  };

  const exportDatabaseRegisterPDF = (listToExport: Student[], customTitle?: string) => {
    if (!listToExport || listToExport.length === 0) {
      triggerNotification('info', 'प्रिंट अथवा पीडीएफ के लिए कोई विद्यार्थी रिकॉर्ड उपलब्ध नहीं है।');
      return;
    }
    const sortedList = sortStudentsByScholarNo(listToExport);
    const reportTitle = customTitle || 'STUDENT DATABASE REGISTER • छात्र निर्देशिका पंजी';
    setRegisterPreviewModalData({
      list: sortedList,
      title: reportTitle
    });
    triggerNotification('info', `अवलोकन हेतु ${reportTitle} पंजी खोली जा रही है...`);
  };

  const handleDownloadRegisterPdfFromModal = async () => {
    if (!registerPreviewModalData || isDownloadingRegisterPdf) return;
    setIsDownloadingRegisterPdf(true);
    triggerNotification('info', 'देवनागरी फॉन्ट के साथ रजिस्टर पीडीएफ तैयार हो रही है...');

    try {
      await new Promise(r => setTimeout(r, 100));

      const container = document.getElementById('register-preview-sheets-container');
      if (!container) {
        throw new Error('Register preview container element not found');
      }

      const sheets = Array.from(container.querySelectorAll('.register-preview-page-sheet')) as HTMLElement[];
      if (sheets.length === 0) {
        throw new Error('No register preview sheets found');
      }

      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
        compress: true
      });

      for (let i = 0; i < sheets.length; i++) {
        const sheet = sheets[i];

        // Clone sheet to an offscreen container to isolate from scroll position and parent styles
        const clone = sheet.cloneNode(true) as HTMLElement;
        clone.style.position = 'fixed';
        clone.style.left = '-9999px';
        clone.style.top = '0';
        clone.style.width = '297mm';
        clone.style.minWidth = '297mm';
        clone.style.maxWidth = '297mm';
        clone.style.height = '210mm';
        clone.style.minHeight = '210mm';
        clone.style.maxHeight = '210mm';
        clone.style.margin = '0';
        clone.style.padding = '6mm 10mm';
        clone.style.boxSizing = 'border-box';
        clone.style.backgroundColor = '#ffffff';
        clone.style.transform = 'none';

        document.body.appendChild(clone);

        const canvas = await html2canvas(clone, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0,
          windowWidth: 1600
        });

        if (clone.parentNode) {
          clone.parentNode.removeChild(clone);
        }

        if (i > 0) {
          doc.addPage('a4', 'landscape');
        }

        const imgData = canvas.toDataURL('image/jpeg', 0.92);
        doc.addImage(imgData, 'JPEG', 0, 0, 297, 210);
      }

      const rawTitle = registerPreviewModalData.title || 'Register';
      const safeTitle = rawTitle.replace(/[^a-zA-Z0-9_\u0900-\u097F]/g, '_').slice(0, 30);
      const timestamp = new Date().toISOString().slice(0, 10);
      const fileName = `${safeTitle}_${timestamp}.pdf`;

      doc.save(fileName);
      triggerNotification('success', `रजिस्टर पीडीएफ (${fileName}) सफलतापूर्वक डाउनलोड हुई (${registerPreviewModalData.list.length} रिकॉर्ड्स)।`);
    } catch (err: any) {
      console.error('PDF download error:', err);
      triggerNotification('error', 'पीडीएफ पंजी डाउनलोड करने में समस्या आई: ' + (err.message || 'Error occurred'));
    } finally {
      setIsDownloadingRegisterPdf(false);
    }
  };

  const printHtmlContent = (htmlContent: string) => {
    try {
      let iframe = document.getElementById('app_printable_iframe') as HTMLIFrameElement;
      if (!iframe) {
        iframe = document.createElement('iframe');
        iframe.id = 'app_printable_iframe';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.style.opacity = '0';
        iframe.style.pointerEvents = 'none';
        document.body.appendChild(iframe);
      }
      const doc = iframe.contentWindow?.document || iframe.contentDocument;
      if (doc) {
        doc.open();
        doc.write(htmlContent);
        doc.close();
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } catch (e) {
            console.warn('Iframe print trigger error:', e);
          }
        }, 300);
      }
    } catch (err) {
      console.error('Print HTML execution failed:', err);
    }
  };

  const printDatabaseRegister = (listToExport: Student[], customTitle?: string) => {
    const reportTitle = customTitle || 'STUDENT DATABASE REGISTER • छात्र निर्देशिका पंजी';
    
    if (!listToExport || listToExport.length === 0) {
      triggerNotification('error', 'No student records available to print.');
      return;
    }

    try {
      const sortedList = sortStudentsByScholarNo(listToExport);

      const logoUrl = localStorage.getItem('tc_school_logo') || '';
      const now = new Date();
      const dateStr = now.toLocaleDateString('hi-IN', { year: 'numeric', month: 'long', day: 'numeric' });
      const timeStr = now.toLocaleTimeString('hi-IN', { hour: '2-digit', minute: '2-digit' });

      const rowsHtml = sortedList.map((s, idx) => `
        <tr>
          <td style="text-align: center; font-weight: bold;">${idx + 1}</td>
          <td style="text-align: center; font-weight: bold; white-space: nowrap;">${s.rollNumber || '-'}</td>
          <td style="text-align: center; white-space: nowrap;">${s.samagraId || '-'}</td>
          <td style="text-align: center; white-space: nowrap;">${s.apaarId || '-'}</td>
          <td style="text-align: center; white-space: nowrap;">${s.penNumber || '-'}</td>
          <td style="text-align: left; font-weight: bold;">${s.studentName || '-'}</td>
          <td style="text-align: center; white-space: nowrap;">${s.dob ? formatDateToDDMMYYYY(s.dob) : '-'}</td>
          <td style="text-align: center;">${s.religion || '-'}</td>
          <td style="text-align: center;">${formatCategoryHindi(s.caste) || '-'}</td>
          <td style="text-align: center;">${s.subCaste || '-'}</td>
          <td style="text-align: left;">${s.fatherName || '-'}</td>
          <td style="text-align: left;">${s.motherName || '-'}</td>
          <td style="text-align: center; white-space: nowrap;">${s.mobile || '-'}</td>
          <td style="text-align: center; font-weight: 600; white-space: nowrap;">${s.className || '-'}${s.section ? ` (${s.section})` : ''}</td>
          <td style="text-align: center; white-space: nowrap;">${s.admissionDate ? formatDateToDDMMYYYY(s.admissionDate) : '-'}</td>
          <td style="text-align: center; white-space: nowrap;">${s.tcIssueDate ? formatDateToDDMMYYYY(s.tcIssueDate) : '-'}</td>
        </tr>
      `).join('');

      const html = `
        <!DOCTYPE html>
        <html lang="hi">
        <head>
          <meta charset="UTF-8">
          <title>${reportTitle}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Tiro+Devanagari+Hindi&family=Noto+Sans+Devanagari:wght@400;600;700&display=swap');
            @page {
              size: A4 landscape;
              margin: 6mm 5mm 6mm 5mm;
            }
            * {
              box-sizing: border-box;
            }
            body {
              font-family: 'Poppins', 'Noto Sans Devanagari', sans-serif;
              margin: 0;
              padding: 4px;
              color: #000;
              background: #fff;
              font-size: 8px;
              hyphens: none;
              -webkit-hyphens: none;
            }
            .header-box {
              text-align: center;
              border: 1.5px solid #000;
              padding: 6px;
              margin-bottom: 8px;
              position: relative;
              background-color: #fafafa;
            }
            .logo {
              position: absolute;
              left: 8px;
              top: 6px;
              max-height: 40px;
              width: auto;
            }
            .title {
              font-size: 14px;
              font-weight: 900;
              text-transform: uppercase;
              margin: 0;
            }
            .sub-title {
              font-size: 11px;
              font-weight: 700;
              margin-top: 2px;
              color: #1e293b;
            }
            .meta-line {
              display: flex;
              justify-content: space-between;
              font-size: 8.5px;
              font-weight: 700;
              margin-top: 4px;
              padding-top: 3px;
              border-top: 1px dashed #64748b;
            }
            table {
              width: 100%;
              table-layout: auto;
              border-collapse: collapse;
              font-size: 8px;
              hyphens: none;
              -webkit-hyphens: none;
            }
            thead {
              display: table-header-group;
            }
            tr {
              page-break-inside: avoid;
            }
            th, td {
              border: 1px solid #000;
              padding: 2.5px 3px;
              line-height: 1.2;
              word-break: normal;
              overflow-wrap: break-word;
              hyphens: none;
              -webkit-hyphens: none;
            }
            th {
              background-color: #f1f5f9;
              font-weight: 800;
              text-align: center;
              white-space: nowrap;
            }
            .sig-box {
              margin-top: 20px;
              display: flex;
              justify-content: space-between;
              font-weight: 700;
              font-size: 9px;
              page-break-inside: avoid;
            }
          </style>
        </head>
        <body>
          <div class="header-box">
            ${logoUrl ? `<img src="${logoUrl}" class="logo" alt="Logo" />` : ''}
            <h1 class="title">शासकीय मॉडल उच्चतर माध्यमिक विद्यालय ब्लॉक - धार (जिला - धार) म.प्र.</h1>
            <div class="sub-title">${reportTitle}</div>
            <div class="meta-line">
              <span>यू-डाइस कोड: 23250412427</span>
              <span>कुल विद्यार्थी संख्या: ${listToExport.length}</span>
              <span>रिपोर्ट तिथि: ${dateStr} (${timeStr})</span>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 22px;">क्र.</th>
                <th>स्कॉलर नं.</th>
                <th>समग्र ID</th>
                <th>APAAR ID</th>
                <th>PEN नं.</th>
                <th>विद्यार्थी का नाम</th>
                <th>जन्म तिथि</th>
                <th>धर्म</th>
                <th>जाति / वर्ग</th>
                <th>उपजाति</th>
                <th>पिता का नाम</th>
                <th>माता का नाम</th>
                <th>मोबाइल</th>
                <th>कक्षा</th>
                <th>प्रवेश तिथि</th>
                <th>टी.सी. दिनांक</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="sig-box">
            <div>तैयारकर्ता</div>
            <div>स्कॉलर प्रभारी</div>
            <div style="text-align: right;">
              <div>प्राचार्य</div>
              <div style="font-size: 8px; font-weight: 600;">शासकीय मॉडल उ.मा. विद्यालय धार (म.प्र.)</div>
            </div>
          </div>
        </body>
        </html>
      `;

      printHtmlContent(html);
    } catch (e: any) {
      console.warn('Print failed:', e);
      triggerNotification('error', 'Print execution failed.');
    }
  };

  const handleExecuteImport = async () => {
    // Validate mapping
    if (!columnMappings.studentName || !columnMappings.className || !columnMappings.fatherName) {
      triggerNotification('error', 'Name, Father Name, and Class column mappings are mandatory.');
      return;
    }

    setIsImporting(true);
    setProcessLabel('Processing spreadsheet rows...');
    setImportProgress(0);
    localStorage.setItem('sms_app_pending_push', 'true');
    localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
    if (importMode === 'replace') {
      localStorage.setItem('sms_app_pending_push_restore', 'true');
    }

    try {
      const timestamp = Date.now();
      let imported = 0;
      let skipped = 0;
      const skippedNames: string[] = [];

      const existingStudents = importMode === 'replace'
        ? []
        : (await db.students.toArray()).filter(s => s && !s.isDeleted && !isGhostOrDummyStudentRecord(s));
      if (importMode === 'replace') {
        await db.students.clear();
        clearPendingDeletedKeys();
      }
      const existingScholarSet = new Set<string>();
      existingStudents.forEach(s => {
        const sch = cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo);
        if (sch) existingScholarSet.add(sch);
      });

      const studentsToAdd: Student[] = [];

      for (let i = 0; i < parsedRows.length; i++) {
        const row = parsedRows[i];

        // Skip completely empty rows
        const isRowEmpty = !row || row.every(cell => !cell || cell.toString().trim() === '');
        if (isRowEmpty) {
          continue;
        }

        const getMappedValue = (fieldKey: string): string => {
          const mappedHeader = columnMappings[fieldKey];
          if (!mappedHeader) return '';
          const idx = fileHeaders.indexOf(mappedHeader);
          if (idx === -1) return '';
          return row[idx]?.toString().trim() || '';
        };

        const studentName = normalizeHindiText(getMappedValue('studentName'));
        const className = normalizeClassName(getMappedValue('className'));
        const fatherName = normalizeHindiText(getMappedValue('fatherName'));
        const motherName = normalizeHindiText(getMappedValue('motherName'));

        if (!studentName || !className || !fatherName) {
          skipped++;
          skippedNames.push(`Row ${i + 2}: ${!studentName ? 'Student Name' : !fatherName ? 'Father Name' : 'Class'} missing`);
          continue;
        }

        const candidate: Student = {
          studentName,
          fatherName,
          motherName,
          admissionDate: parseDateToYYYYMMDD(getMappedValue('admissionDate')),
          className,
          section: getMappedValue('section'),
          rollNumber: getMappedValue('rollNumber'),
          dob: parseDateToYYYYMMDD(getMappedValue('dob')),
          gender: getMappedValue('gender'),
          mobile: getMappedValue('mobile'),
          address: getMappedValue('address'),
          tcIssueDate: parseDateToYYYYMMDD(getMappedValue('tcIssueDate')),
          samagraId: getMappedValue('samagraId'),
          penNumber: getMappedValue('penNumber'),
          apaarId: getMappedValue('apaarId'),
          remarks: normalizeHindiText(getMappedValue('remarks')),
          religion: normalizeHindiText(getMappedValue('religion')),
          caste: normalizeHindiText(getMappedValue('caste')),
          subCaste: normalizeHindiText(getMappedValue('subCaste')),
          lastClassStudy: normalizeClassName(getMappedValue('lastClassStudy')),
          lastClassYear: getMappedValue('lastClassYear'),
          lastClassResult: getMappedValue('lastClassResult'),
          createdAt: timestamp,
          updatedAt: timestamp
        };

        const candidateScholar = cleanIdValue(candidate.rollNumber);

        // If duplicate scholar exists and skipDuplicates is enabled, skip it
        if (candidateScholar && existingScholarSet.has(candidateScholar) && skipDuplicates) {
          skipped++;
          skippedNames.push(`${studentName} (${className}) - Scholar ${candidateScholar} already exists`);
          continue;
        }

        // Strictly insert new independent rows using bulkAdd without auto-merging, upserts, or overwriting
        candidate.isDeleted = false;
        (candidate as any).scholarNo = candidate.rollNumber;
        if (candidateScholar) {
          removePendingDeletedKeysForScholar(candidateScholar);
        }
        studentsToAdd.push(candidate);
        if (candidateScholar) {
          existingScholarSet.add(candidateScholar);
        }
        imported++;

        if (i % 50 === 0) {
          setImportProgress((i + 1) / parsedRows.length);
        }
      }

      // 1. Save Transaction (Atomic IndexedDB Bulk Operations: bulkAdd only)
      await db.transaction('rw', db.students, async () => {
        if (studentsToAdd.length > 0) {
          await db.students.bulkAdd(studentsToAdd);
        }
      });

      // 2. Increment Change Counter & Mark Pending Push
      if (studentsToAdd.length > 0) {
        await incrementChangeCounter();
        localStorage.setItem('sms_app_pending_push', 'true');
        localStorage.setItem('sms_app_pending_push_at', String(Date.now()));
        if (importMode === 'replace') {
          localStorage.setItem('sms_app_pending_push_restore', 'true');
        }
      }

      // 3. Immediately Push to Server & Await Completion
      const pushSuccess = await pushDatabaseToServer(importMode === 'replace');

      // 4. Refresh Local State from DB
      await loadDatabase();

      // 5. Create Audit Log (Only after DB commit succeeded)
      await addAuditLog({
        action: 'Import',
        module: 'Excel / CSV Import',
        source: importFile?.name || 'File Upload',
        userId: currentUser?.id || 'admin',
        userName: currentUser?.fullName || 'Developer',
        details: `Imported ${imported} student records, skipped ${skipped} records from ${importFile?.name || 'File'}`
      });

      // 6. Display Import Summary and Success Notification ONLY after server push completes
      setImportSummary({
        fileName: importFile?.name || 'Uploaded File',
        totalParsed: parsedRows.length,
        totalImported: imported,
        totalSkipped: skipped,
        skippedDuplicates: skippedNames.slice(0, 5)
      });

      if (pushSuccess) {
        triggerNotification('success', `Import complete. Imported ${imported} student records and synchronized to server.`);
      } else {
        triggerNotification('info', `Import complete. Imported ${imported} student records locally. Sync queued for server retry.`);
      }
    } catch (err: any) {
      triggerNotification('error', 'Import processing failed: ' + err.message);
    } finally {
      setIsImporting(false);
    }
  };

  const handleResetImportState = () => {
    setImportFile(null);
    setFileHeaders([]);
    setParsedRows([]);
    setColumnMappings({});
    setImportSummary(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // 5. PDF, Excel & CSV Exports
  const handleExportData = async (format: 'xlsx' | 'csv' | 'pdf', filterType: 'all' | 'class' | 'selected', selectedClassFilter?: string) => {
    let listToExport = sortStudentsByScholarNo([...allStudents]);

    if (filterType === 'class' && selectedClassFilter) {
      listToExport = sortStudentsByScholarNo(allStudents.filter(s => s.className === selectedClassFilter));
    } else if (filterType === 'selected') {
      listToExport = sortStudentsByScholarNo(allStudents.filter(s => selectedStudents.has(getStudentSelectionToken(s))));
    }

    if (listToExport.length === 0) {
      triggerNotification('error', 'No student records selected for export.');
      return;
    }

    try {
      if (format === 'csv') {
        const csvData = listToExport.map(s => {
          const rowObj: Record<string, string> = {};
          const rowVals = getStudentExportRow(s);
          EXPORT_REGISTER_HEADERS.forEach((h, idx) => {
            rowObj[h] = rowVals[idx];
          });
          return rowObj;
        });

        const csvString = Papa.unparse(csvData);
        const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.setAttribute('download', `sms_export_${Date.now()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        triggerNotification('success', `Successfully exported ${listToExport.length} student records to CSV.`);
      } else if (format === 'xlsx') {
        const wsData = listToExport.map(s => getStudentExportRow(s));

        const ws = XLSX.utils.aoa_to_sheet([EXPORT_REGISTER_HEADERS, ...wsData]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Students');
        XLSX.writeFile(wb, `sms_export_${Date.now()}.xlsx`);
        triggerNotification('success', `Successfully exported ${listToExport.length} student records to Excel.`);
      } else if (format === 'pdf') {
        await exportDatabaseRegisterPDF(listToExport);
      }
    } catch (err: any) {
      triggerNotification('error', 'Export failed: ' + err.message);
    }
  };

  const handleSavePdfStudentProfile = async (student: Student) => {
    if (!student) return;
    triggerNotification('info', `${student.studentName || 'विद्यार्थी'} की प्रोफाइल PDF तैयार की जा रही है...`);

    try {
      let tempEl = document.createElement('div');
      tempEl.style.position = 'fixed';
      tempEl.style.left = '-9999px';
      tempEl.style.top = '-9999px';
      tempEl.style.width = '190mm';
      tempEl.style.padding = '15px';
      tempEl.style.backgroundColor = '#ffffff';
      tempEl.style.color = '#0f172a';
      tempEl.style.fontFamily = "'Poppins', 'Noto Sans Devanagari', sans-serif";

      tempEl.innerHTML = `
        <div style="border: 2px solid #1e3a8a; padding: 20px; border-radius: 12px; background: #ffffff;">
          <div style="background: #1e3a8a; color: #ffffff; padding: 14px; border-radius: 8px; text-align: center; margin-bottom: 20px;">
            <h2 style="margin: 0; font-size: 18px; font-weight: 800; text-transform: uppercase;">GOVT. MODEL HIGHER SECONDARY SCHOOL, DHAR (M.P.)</h2>
            <h3 style="margin: 6px 0 0 0; font-size: 14px; font-weight: 700; opacity: 0.95;">OFFICIAL STUDENT PROFILE REPORT • विद्यार्थी प्रोफाइल पत्रक</h3>
          </div>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #0f172a;">
            <tbody>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; width: 40%; background-color: #f8fafc;">विद्यार्थी का नाम (Student Name):</td><td style="padding: 9px; font-weight: 800; color: #1e3a8a;">${student.studentName || '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">पिता का नाम (Father's Name):</td><td style="padding: 9px; font-weight: 700;">${student.fatherName || '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">माता का नाम (Mother's Name):</td><td style="padding: 9px; font-weight: 700;">${student.motherName || '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">कक्षा एवं सेक्शन (Class & Section):</td><td style="padding: 9px; font-weight: 800;">${student.className || ''} ${student.section ? '(' + student.section + ')' : ''}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">स्कॉलर / रोल नंबर (Scholar No):</td><td style="padding: 9px; font-weight: 800;">${student.rollNumber || '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">जन्म तिथि (Date of Birth):</td><td style="padding: 9px; font-weight: 700;">${student.dob ? formatDateToDDMMYYYY(student.dob) : '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">प्रवेश तिथि (Admission Date):</td><td style="padding: 9px; font-weight: 700;">${student.admissionDate ? formatDateToDDMMYYYY(student.admissionDate) : '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">लिंग (Gender):</td><td style="padding: 9px; font-weight: 700;">${student.gender || '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">मोबाइल नंबर (Mobile):</td><td style="padding: 9px; font-weight: 700;">${student.mobile || '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">समग्र आईडी (Samagra ID):</td><td style="padding: 9px; font-weight: 700;">${student.samagraId || '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">पेन नंबर (PEN Number):</td><td style="padding: 9px; font-weight: 700;">${student.penNumber || '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">अपार आईडी (APAAR ID):</td><td style="padding: 9px; font-weight: 700;">${student.apaarId || '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">वर्ग / जाति (Category):</td><td style="padding: 9px; font-weight: 700;">${formatCategoryHindi(student.caste) || '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">TC जारी तिथि (TC Issue Date):</td><td style="padding: 9px; font-weight: 700;">${student.tcIssueDate ? formatDateToDDMMYYYY(student.tcIssueDate) : '-'}</td></tr>
              <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 9px; font-weight: bold; background-color: #f8fafc;">रिमार्क / टिप्पणी (Remarks):</td><td style="padding: 9px; font-weight: 700;">${student.remarks || '-'}</td></tr>
            </tbody>
          </table>
          <div style="margin-top: 50px; display: flex; justify-content: space-between; font-size: 12px; font-weight: bold; color: #1e293b;">
            <div>Authorized Signature</div>
            <div>Scholar Incharge</div>
            <div>Principal Stamp & Signature</div>
          </div>
        </div>
      `;
      document.body.appendChild(tempEl);

      const canvas = await html2canvas(tempEl, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        scrollX: 0,
        scrollY: 0
      });

      if (tempEl.parentNode) {
        tempEl.parentNode.removeChild(tempEl);
      }

      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const imgHeight = (canvas.height * 190) / canvas.width;
      doc.addImage(imgData, 'JPEG', 10, 10, 190, Math.min(imgHeight, 277));

      const rawName = student.studentName || 'Student';
      const safeName = rawName.replace(/[^a-zA-Z0-9_\u0900-\u097F]/g, '_');
      doc.save(`Student_Profile_${safeName}.pdf`);
      triggerNotification('success', `विद्यार्थी ${rawName} की प्रोफाइल PDF सफलतापूर्वक डाउनलोड हुई!`);
    } catch (err: any) {
      console.error('Profile PDF Generation error:', err);
      triggerNotification('error', 'प्रोफाइल PDF बनाने में समस्या आई: ' + (err.message || 'Error occurred'));
    }
  };

  const handlePrintStudentProfile = (student: Student) => {
    if (!student) return;
    try {
      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>STUDENT PROFILE • ${student.studentName}</title>
          <meta charset="utf-8" />
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 15px; color: #0f172a; border: 2px solid #1e3a8a; }
            .header { text-align: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 20px; background-color: #f8fafc; padding-top: 10px; }
            .header h1 { font-size: 18px; margin: 0; color: #1e3a8a; text-transform: uppercase; font-weight: 900; }
            .header h2 { font-size: 13px; margin: 4px 0 0 0; color: #334155; font-weight: 800; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
            td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
            td.label { font-weight: 800; color: #1e293b; width: 35%; background-color: #f1f5f9; }
            td.value { font-weight: 700; color: #0f172a; }
            .signatures { margin-top: 60px; display: flex; justify-content: space-between; font-weight: 800; font-size: 12px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>GOVT. MODEL HIGHER SECONDARY SCHOOL, DHAR (M.P.)</h1>
            <h2>OFFICIAL STUDENT PROFILE CARD</h2>
          </div>
          <table>
            <tr><td class="label">Student Name</td><td class="value">${student.studentName || 'N/A'}</td></tr>
            <tr><td class="label">Father's Name</td><td class="value">${student.fatherName || 'N/A'}</td></tr>
            <tr><td class="label">Mother's Name</td><td class="value">${student.motherName || 'N/A'}</td></tr>
            <tr><td class="label">Class & Section</td><td class="value">${student.className || ''} ${student.section ? `(${student.section})` : ''}</td></tr>
            <tr><td class="label">Scholar Number</td><td class="value">${student.rollNumber || 'N/A'}</td></tr>
            <tr><td class="label">Gender</td><td class="value">${student.gender || 'N/A'}</td></tr>
            <tr><td class="label">Date of Birth</td><td class="value">${student.dob ? formatDateToDDMMYYYY(student.dob) : 'N/A'}</td></tr>
            <tr><td class="label">Mobile Number</td><td class="value">${student.mobile || 'N/A'}</td></tr>
            <tr><td class="label">Samagra ID</td><td class="value">${student.samagraId || 'N/A'}</td></tr>
            <tr><td class="label">PEN Number</td><td class="value">${student.penNumber || 'N/A'}</td></tr>
            <tr><td class="label">APAAR ID</td><td class="value">${student.apaarId || 'N/A'}</td></tr>
            <tr><td class="label">Admission Date</td><td class="value">${student.admissionDate ? formatDateToDDMMYYYY(student.admissionDate) : 'N/A'}</td></tr>
            <tr><td class="label">TC Issue Date</td><td class="value">${student.tcIssueDate ? formatDateToDDMMYYYY(student.tcIssueDate) : 'N/A'}</td></tr>
            <tr><td class="label">Remarks / Notes</td><td class="value">${student.remarks || 'N/A'}</td></tr>
          </table>
          <div class="signatures">
            <div>Authorized Signature</div>
            <div>School Stamp / Seal</div>
          </div>
        </body>
        </html>
      `;
      printHtmlContent(html);
    } catch (e) {
      console.warn('Print profile failed:', e);
      triggerNotification('error', 'Print execution failed.');
    }
  };

  // 6. Backup Operations
  const handleCreateBackup = async () => {
    try {
      const { fileContent, fileName } = await triggerManualBackup();
      
      const blob = new Blob([fileContent], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      triggerNotification('success', 'Manual database backup compiled. JSON export downloaded.');
      loadDatabase();
    } catch (err) {
      triggerNotification('error', 'Failed to compile database backup.');
    }
  };

  const handleRestoreBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const payload = evt.target?.result as string;
        const res = await restoreFromBackupPayload(payload);
        if (res.success) {
          triggerNotification('success', `Database successfully restored. Loaded ${res.importedCount} student records.`);
          setViewingStudent(null);
          await pushDatabaseToServer();
          await loadDatabase();
        } else {
          triggerNotification('error', 'Database restoration failed: ' + res.error);
        }
      } catch (err) {
        triggerNotification('error', 'Invalid file reading parameters.');
      }
    };
    reader.readAsText(file);
  };

  const handleRestoreFromSnapshot = (id: number, _type: string) => {
    setAppConfirmDialog({
      title: 'Restore Database Snapshot?',
      tone: 'warning',
      confirmLabel: 'Yes, Restore Snapshot',
      message: (
        <>
          Are you sure you want to restore database to this snapshot? Current unsaved modifications will be overridden.
        </>
      ),
      onConfirm: async () => {
        try {
          const snapshot = await db.backups.get(id);
          if (!snapshot) throw new Error('Snapshot not found.');

          const res = await restoreFromBackupPayload(snapshot.payload);
          if (res.success) {
            triggerNotification('success', `Database restored to snapshot. Loaded ${res.importedCount} records.`);
            await pushDatabaseToServer();
            await loadDatabase();
          } else {
            triggerNotification('error', 'Restoration failed.');
          }
        } catch (err) {
          triggerNotification('error', 'Snapshot restoration failed.');
        }
      },
    });
  };

  // 7. Paginated Students Calculations
  // Global Runtime Acceleration Engine with O(1) Cached Lookup & Strict Null/NaN Guard Comparator
  const filteredAndSortedList = useMemo(() => {
    // Atomic Reactive Hydration Promise Gate: explicitly waits for database initial load to complete when empty
    if (!isDbHydrated && allStudents.length === 0) {
      return [];
    }

    const cacheMap = scholarNumericLookupMapRef.current;
    const hasSearch = Boolean(debouncedMainSearchQuery.trim());
    const matcher = hasSearch ? createStudentSearchMatcher(debouncedMainSearchQuery) : null;
    const filterClass = searchFilters.className;
    const filterSection = searchFilters.section;
    const filterGender = searchFilters.gender ? searchFilters.gender.toLowerCase() : null;
    const filterReligion = searchFilters.religion ? searchFilters.religion.trim() : null;
    const filterCaste = (searchFilters.caste && searchFilters.missingField !== 'caste')
      ? normalizeCategoryToHindi(searchFilters.caste)
      : null;
    const rawFilterCaste = searchFilters.caste ? searchFilters.caste.trim() : null;
    const filterSubCaste = searchFilters.subCaste ? searchFilters.subCaste.trim() : null;
    const missingField = searchFilters.missingField;

    // Single-pass O(N) stream without deep nested object copying to completely free up main browser thread
    const results: Student[] = [];
    for (let i = 0; i < allStudents.length; i++) {
      const s = allStudents[i];
      if (!s || s.isDeleted) continue;

      if (matcher && !matcher(s)) continue;
      if (filterClass && s.className !== filterClass) continue;
      if (filterSection && s.section !== filterSection) continue;
      if (filterGender && (!s.gender || s.gender.toLowerCase() !== filterGender)) continue;
      if (filterReligion && (s.religion || '').trim() !== filterReligion) continue;
      if (filterCaste) {
        if (!s.caste || !s.caste.trim()) continue;
        const studentCat = getStudentCategory(s);
        const sCasteNorm = normalizeCategoryToHindi(s.caste);
        if (studentCat !== filterCaste && sCasteNorm !== filterCaste && s.caste.trim() !== rawFilterCaste) {
          continue;
        }
      }
      if (filterSubCaste && (s.subCaste || '').trim() !== filterSubCaste) continue;
      if (missingField) {
        if (missingField === 'caste' && s.caste && s.caste.trim()) continue;
        if (missingField === 'subCaste' && s.subCaste && s.subCaste.trim()) continue;
        if (missingField === 'religion' && s.religion && s.religion.trim()) continue;
        if (missingField === 'samagraId' && s.samagraId && s.samagraId.trim()) continue;
        if (missingField === 'penNumber' && s.penNumber && s.penNumber.trim()) continue;
        if (missingField === 'apaarId' && s.apaarId && s.apaarId.trim()) continue;
        if (missingField === 'dob' && s.dob && s.dob.trim()) continue;
        if (missingField === 'mobile' && s.mobile && s.mobile.trim()) continue;
        if (missingField === 'rollNumber' && s.rollNumber && s.rollNumber.trim()) continue;
        if (missingField === 'any') {
          const hasMissing = (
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
          if (!hasMissing) continue;
        }
      }
      results.push(s);
    }

    // Highly memoized O(1) hash map sort with Strict Null/NaN Guard Comparator
    results.sort((a, b) => {
      let numA = cacheMap.get(a);
      if (numA === undefined) {
        const sNoA = a.rollNumber || (a as any).scholarNo || a.generatedTcDetails?.scholarNo || '';
        numA = extractNumericScholarNo(sNoA);
        cacheMap.set(a, numA);
        if (a.id !== undefined) cacheMap.set(a.id, numA);
      }

      let numB = cacheMap.get(b);
      if (numB === undefined) {
        const sNoB = b.rollNumber || (b as any).scholarNo || b.generatedTcDetails?.scholarNo || '';
        numB = extractNumericScholarNo(sNoB);
        cacheMap.set(b, numB);
        if (b.id !== undefined) cacheMap.set(b.id, numB);
      }

      const isNumAValid = typeof numA === 'number' && !isNaN(numA);
      const isNumBValid = typeof numB === 'number' && !isNaN(numB);

      if (isNumAValid && isNumBValid) {
        if (numA !== numB) return numA! - numB!;
      } else if (isNumAValid) {
        return -1;
      } else if (isNumBValid) {
        return 1;
      }

      // Fallback safe alphanumeric comparator for null/NaN/empty cases
      const sNoA = (a.rollNumber || (a as any).scholarNo || a.generatedTcDetails?.scholarNo || '').toString().trim();
      const sNoB = (b.rollNumber || (b as any).scholarNo || b.generatedTcDetails?.scholarNo || '').toString().trim();
      return sNoA.localeCompare(sNoB, undefined, { numeric: true, sensitivity: 'base' });
    });

    return results;
  }, [
    allStudents,
    searchFilters.className,
    searchFilters.section,
    searchFilters.gender,
    searchFilters.religion,
    searchFilters.caste,
    searchFilters.subCaste,
    searchFilters.missingField,
    debouncedMainSearchQuery,
    isDbHydrated,
    indexMapRevision
  ]);

  // Automatic Pagination Offset Reset: whenever filteredAndSortedList recalculates due to search query
  // or category filter change, explicitly check if the length falls behind the active currentPage slice window
  useEffect(() => {
    if (currentPage > 1 && (currentPage - 1) * pageSize >= filteredAndSortedList.length) {
      setCurrentPage(1);
    }
  }, [filteredAndSortedList.length, currentPage, pageSize]);

  const paginatedList = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    if (currentPage > 1 && startIndex >= filteredAndSortedList.length) {
      return filteredAndSortedList.slice(0, pageSize);
    }
    return filteredAndSortedList.slice(startIndex, startIndex + pageSize);
  }, [filteredAndSortedList, currentPage, pageSize]);

  const totalPages = useMemo(() => {
    return Math.ceil(filteredAndSortedList.length / pageSize) || 1;
  }, [filteredAndSortedList.length, pageSize]);

  // TC Generate calculations
  const filteredTcGenerateList = useMemo(() => {
    const active = allStudents.filter(s => s && !s.isDeleted);
    const matcher = createStudentSearchMatcher(debouncedTcSearchQuery);
    const filtered = debouncedTcSearchQuery.trim()
      ? active.filter(matcher)
      : active;
    return sortStudentsByScholarNo(filtered);
  }, [allStudents, debouncedTcSearchQuery]);

  const paginatedTcGenerateList = useMemo(() => {
    return filteredTcGenerateList.slice(
      (tcGeneratePage - 1) * tcGeneratePageSize,
      tcGeneratePage * tcGeneratePageSize
    );
  }, [filteredTcGenerateList, tcGeneratePage, tcGeneratePageSize]);

  const tcGenerateTotalPages = useMemo(() => {
    return Math.ceil(filteredTcGenerateList.length / tcGeneratePageSize) || 1;
  }, [filteredTcGenerateList.length, tcGeneratePageSize]);

  // TC Issued calculations
  const filteredTcIssuedList = useMemo(() => {
    const matcher = createStudentSearchMatcher(debouncedTcSearchQuery);
    const filtered = allStudents
      .filter(s => s && !s.isDeleted && isStudentTcIssued(s))
      .filter(s => (debouncedTcSearchQuery.trim() ? matcher(s) : true));
    return sortStudentsByScholarNo(filtered);
  }, [allStudents, debouncedTcSearchQuery]);

  const paginatedTcIssuedList = useMemo(() => {
    return filteredTcIssuedList.slice(
      (tcIssuedPage - 1) * tcIssuedPageSize,
      tcIssuedPage * tcIssuedPageSize
    );
  }, [filteredTcIssuedList, tcIssuedPage, tcIssuedPageSize]);

  const tcIssuedTotalPages = useMemo(() => {
    return Math.ceil(filteredTcIssuedList.length / tcIssuedPageSize) || 1;
  }, [filteredTcIssuedList.length, tcIssuedPageSize]);

  const handleToggleSelectStudent = (studentOrId?: Partial<Student> | number) => {
    if (studentOrId === undefined || studentOrId === null) return;
    const token = getStudentSelectionToken(studentOrId);
    setSelectedStudents(prev => {
      const next = new Set(prev);
      if (next.has(token)) {
        next.delete(token);
      } else {
        next.add(token);
      }
      return next;
    });
  };

  const handleSelectAllOnPage = () => {
    if (paginatedList.length === 0) return;
    const pageTokens = paginatedList.map(s => getStudentSelectionToken(s));
    const allSelected = pageTokens.every(token => selectedStudents.has(token));

    setSelectedStudents(prev => {
      const next = new Set(prev);
      if (allSelected) {
        pageTokens.forEach(t => next.delete(t));
      } else {
        pageTokens.forEach(t => next.add(t));
      }
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (selectedStudents.size === 0) return;
    const countToDelete = selectedStudents.size;
    const studentsToDelete = allStudents.filter(s => selectedStudents.has(getStudentSelectionToken(s)));
    const numIds = studentsToDelete
      .map(s => s.id)
      .filter((id): id is number => typeof id === 'number');
    const selectedTokensSet = new Set(selectedStudents);

    await requestAnimatedDelete({
      id: `bulk_delete_${Date.now()}`,
      itemName: `${countToDelete} selected student records`,
      itemType: 'Bulk Delete',
      onExecuteDelete: async () => {
        // 1. Soft-remove from UI & Dexie DB
        setAllStudents(prev => prev.filter(s => !selectedTokensSet.has(getStudentSelectionToken(s))));
        setTotalStudentsCount(prev => Math.max(0, prev - countToDelete));
        setSelectedStudents(new Set<string>());
        if (numIds.length > 0) {
          await db.students.bulkDelete(numIds);
        }
      },
      onUndo: async () => {
        // 2. Exact Restore on Undo
        await db.students.bulkPut(studentsToDelete);
        setAllStudents(prev => sortStudentsByScholarNo([...prev, ...studentsToDelete]));
        setTotalStudentsCount(prev => prev + countToDelete);
        triggerNotification('success', `${countToDelete} विद्यार्थियों के रिकॉर्ड पुनः रिस्टोर कर दिए गए।`);
      },
      onPermanentCommit: async () => {
        // 3. Finalize Permanent Deletion and push authoritatively to Cloud Server
        studentsToDelete.forEach(s => {
          recordStudentDeletionKeys(s);
        });

        await incrementChangeCounter();
        pushDatabaseToServer().then(() => loadDatabase()).catch(console.error);
      }
    });
  };

  // State Label for Loader processing
  const [processLabel, setProcessLabel] = useState<string>('');

  // Floating Top-Right Toast Notification Renderer with smooth slide animation and non-blocking layout
  const renderToastNotification = () => (
    <div 
      id="global-toast-container"
      className="fixed top-5 right-5 z-[99999] pointer-events-none flex flex-col items-end gap-2 max-w-sm sm:max-w-md w-full px-4 sm:px-0"
    >
      <AnimatePresence mode="wait">
        {showNotification && (
          <motion.div 
            key={showNotification.id || 'global-toast'}
            initial={{ opacity: 0, x: 80, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 80, scale: 0.95, transition: { duration: 0.25, ease: 'easeIn' } }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            role="alert"
            aria-live="assertive"
            className={`pointer-events-auto modal-3d flex items-center gap-3 px-4 py-3 rounded-2xl backdrop-blur-2xl border shadow-xl ${
              showNotification.type === 'success' && !showNotification.message.toLowerCase().includes('re-analyz')
                ? 'bg-emerald-500/20 dark:bg-emerald-950/95 text-emerald-900 dark:text-emerald-100 border-emerald-500/40 shadow-emerald-500/20'
                : showNotification.type === 'error'
                  ? 'bg-rose-500/20 dark:bg-rose-950/95 text-rose-900 dark:text-rose-100 border-rose-500/40 shadow-rose-500/20'
                  : 'bg-blue-500/20 dark:bg-blue-950/95 text-blue-900 dark:text-blue-100 border-blue-500/40 shadow-blue-500/20'
            }`}
          >
            <div className={`p-2 rounded-xl shrink-0 btn-3d ${
              showNotification.type === 'success' && !showNotification.message.toLowerCase().includes('re-analyz')
                ? 'bg-emerald-500 text-white shadow-emerald-500/30'
                : showNotification.type === 'error'
                  ? 'bg-rose-500 text-white shadow-rose-500/30'
                  : 'bg-blue-500 text-white shadow-blue-500/30'
            }`}>
              {showNotification.type === 'success' && !showNotification.message.toLowerCase().includes('re-analyz') ? (
                <CheckCircle className="w-4 h-4" />
              ) : (
                <AlertCircle className="w-4 h-4" />
              )}
            </div>
            <p className="text-xs font-black tracking-wide leading-relaxed pr-2 flex-1 select-text">
              {showNotification.message}
            </p>
            <button 
              type="button"
              id="toast-close-button"
              onClick={() => {
                if (notificationTimeoutRef.current) {
                  clearTimeout(notificationTimeoutRef.current);
                  notificationTimeoutRef.current = null;
                }
                setShowNotification(null);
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
  );

  if (!currentUser) {
    return (
      <div 
        className="min-h-screen flex flex-col justify-between relative overflow-x-hidden font-sans text-slate-800"
        style={{
          backgroundImage: 'radial-gradient(circle at 15% 20%, rgba(57, 73, 171, 0.14), transparent 50%), radial-gradient(circle at 85% 80%, rgba(0, 137, 123, 0.12), transparent 50%)',
          backgroundColor: '#eff4fb'
        }}
      >
        {/* Top Government Portal Header Bar - Material 3 Surface */}
        <header className="relative z-20 w-full bg-white/90 backdrop-blur-xl border-b border-[#d5e0f2] px-4 sm:px-8 py-3.5 shadow-2xs">
          {/* Material 3 Indigo-to-Teal Accent Strip */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#3949ab] to-[#00897b] pointer-events-none" />

          <div className="w-full flex flex-col items-center justify-center text-center max-w-4xl mx-auto space-y-0.5">
            <span className="text-[11px] sm:text-xs md:text-sm font-bold text-[#3949ab] tracking-wider uppercase">
              SCHOOL EDUCATION DEPARTMENT, GOVERNMENT OF MADHYA PRADESH
            </span>
            <h1 className="text-base sm:text-lg md:text-xl font-extrabold text-[#041e49] tracking-tight leading-snug">
              GOVT. MODEL HIGHER SECONDARY SCHOOL, DHAR (M.P.)
            </h1>
            <div className="pt-0.5">
              <span className="inline-block px-3 py-0.5 rounded-full bg-[#e0e7ff] border border-[#c7d2fe] text-[#312e81] text-[11px] sm:text-xs font-bold tracking-wide">
                STUDENT MANAGEMENT SYSTEM (SMS)
              </span>
            </div>
          </div>
        </header>

        {/* Central Workspace: 6-Module Circle Diagram (Left) + Material 3 Login Card (Right) */}
        <main className="relative z-10 w-full max-w-7xl mx-auto flex-1 flex flex-col lg:flex-row items-center justify-center gap-6 lg:gap-12 px-4 sm:px-6 py-6 sm:py-8 my-auto overflow-y-auto">
          
          {/* 1. DYNAMIC CIRCLE DIAGRAM REPRESENTING OUR 6 SYSTEM MODULES */}
          <div className="w-full lg:w-auto flex-1 flex flex-col items-center justify-center shrink-0">
            <PortalModulesCircleDiagram 
              schoolLogo={schoolLogo || DEFAULT_SCHOOL_EMBLEM_SVG}
            />
          </div>

          {/* 2. CENTRAL USER LOGIN CARD (Material 3 Elevated Card) */}
          <div className="w-full max-w-[420px] shrink-0 bg-white rounded-[28px] p-6 sm:p-7 border border-[#dbe4f3] shadow-[0_14px_36px_rgba(57,73,171,0.10)] space-y-4">
            
            {/* Login Card Header */}
            <div className="text-center space-y-2 border-b border-slate-100 pb-4">
              <div className="w-12 h-12 bg-gradient-to-tr from-blue-600 via-indigo-600 to-blue-700 text-white flex items-center justify-center rounded-2xl mx-auto shadow-md shadow-blue-500/25">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-900 tracking-tight">
                  User Login
                </h2>
                <p className="text-xs font-medium text-slate-500 mt-1">
                  Enter your credentials to access the system
                </p>
              </div>
            </div>

            {loginError && (
              <div 
                role="alert"
                className="p-3 bg-rose-50 text-rose-700 border border-rose-200 rounded-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in"
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{loginError}</span>
              </div>
            )}

            <div className="space-y-4">
              {/* Username Input */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="login-username-input" className="block text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-blue-600" />
                    Username
                  </label>
                </div>
                <input 
                  type="text"
                  id="login-username-input"
                  disabled={isLoggingIn}
                  value={loginInput.username}
                  onChange={(e) => {
                    setLoginInput({ ...loginInput, username: e.target.value });
                    if (loginError) setLoginError('');
                  }}
                  placeholder="Enter Username"
                  className="w-full px-4 py-3 bg-white text-xs font-bold text-slate-900 placeholder-slate-400 disabled:opacity-60 rounded-xl border border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 shadow-xs outline-none transition-all"
                />
              </div>

              {/* Password Input with Show/Hide Toggle */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="login-password-input" className="block text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-indigo-600" />
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-[11px] text-blue-600 hover:text-blue-700 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showPassword ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                <div className="relative">
                  <input 
                    type={showPassword ? 'text' : 'password'}
                    id="login-password-input"
                    disabled={isLoggingIn}
                    value={loginInput.password}
                    onChange={(e) => {
                      setLoginInput({ ...loginInput, password: e.target.value });
                      if (loginError) setLoginError('');
                    }}
                    placeholder="Enter Password"
                    className="w-full px-4 py-3 bg-white text-xs font-bold text-slate-900 placeholder-slate-400 disabled:opacity-60 rounded-xl border border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 shadow-xs outline-none transition-all"
                  />
                </div>
              </div>

              {/* 4-Digit Segmented Numeric Captcha Section - Instant Direct Login */}
              <NumericCaptcha
                challengeCode={captchaCode}
                value={captchaInput}
                onChange={setCaptchaInput}
                onRefresh={handleRefreshCaptcha}
                onSuccess={(verifiedCode) => handleAutomaticLogin(verifiedCode)}
                isSubmitting={isLoggingIn}
                disabled={isLoggingIn}
              />
            </div>
          </div>
        </main>

        {/* Bottom Government Portal Footer */}
        <footer className="relative z-20 w-full bg-white/85 backdrop-blur-md border-t border-[#d5e0f2] px-4 sm:px-8 py-3 text-center text-xs text-slate-500 space-y-0.5">
          <p className="font-semibold text-[#041e49] text-xs">
            School Education Department, Government of Madhya Pradesh • Govt. Model Higher Secondary School, Dhar (M.P.)
          </p>
          <p className="text-[11px] font-medium text-slate-500">
            Student Management System (SMS) • All Rights Reserved
          </p>
        </footer>

        {renderToastNotification()}
      </div>
    );
  }

  return (
    <div 
      id="app-layout-root"
      className={`app-viewport-layout h-auto min-h-screen md:h-screen md:max-h-screen w-full bg-[#e8eef7] text-slate-800 dark:bg-[#111318] dark:text-slate-100 flex ${
        isSidebarCollapsed ? 'flex-col' : 'flex-col md:flex-row'
      } items-stretch font-sans relative p-2.5 sm:p-3 md:p-3.5 gap-3 md:gap-3.5 overflow-y-auto md:overflow-hidden`}
    >

      {/* MOBILE RESPONSIVE LEFT SIDEBAR DRAWER OVERLAY */}
      {isMobileDrawerOpen && (
        <div 
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[60] md:hidden animate-in fade-in duration-200"
          onClick={() => setIsMobileDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-[70] w-72 max-w-[85vw] sm:w-80 h-full max-h-screen bg-[#eff4fb] dark:bg-[#181c24] text-slate-800 dark:text-slate-100 flex flex-col justify-between shadow-2xl border-r border-[#d8e2f3] dark:border-[#262c3a] md:hidden transition-transform duration-300 ease-in-out ${
          isMobileDrawerOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
        aria-label="Mobile Left Navigation Menu"
      >
        {/* Drawer Header */}
        <div className="p-3.5 sm:p-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2 shrink-0">
          <a 
            href={createDeepLinkUrl({ tab: 'dashboard' })}
            draggable={false}
            onClick={(e) => handleTabChange('dashboard', e)} 
            className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1 no-underline"
          >
            <img 
              src={schoolLogo || DEFAULT_SCHOOL_EMBLEM_SVG} 
              alt="School Crest" 
              className="w-10 h-10 shrink-0 object-contain drop-shadow" 
            />
            <div className="min-w-0 flex-1 truncate whitespace-normal leading-snug">
              <p className="text-[9.5px] text-blue-600 dark:text-blue-400 font-extrabold uppercase tracking-tight truncate">
                SCHOOL EDUCATION DEPARTMENT, GOVT. OF MADHYA PRADESH
              </p>
              <h2 className="text-[11.5px] leading-tight font-black text-slate-900 dark:text-white whitespace-normal break-words">
                GOVT. MODEL HIGHER SECONDARY SCHOOL, DHAR (M.P.)
              </h2>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-bold truncate block">
                STUDENT MANAGEMENT SYSTEM (SMS)
              </span>
            </div>
          </a>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleSidebar}
              className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-[0_0_12px_rgba(59,130,246,0.45)] border border-blue-400/40 flex items-center justify-center cursor-pointer transition-all active:scale-95"
              title="Collapse Navigation Sidebar"
              aria-label="Collapse Navigation Sidebar"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button 
              type="button" 
              onClick={() => setIsMobileDrawerOpen(false)} 
              className="p-1.5 rounded-xl bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer transition-colors"
              title="Close Navigation Drawer"
              aria-label="Close Navigation Drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drawer Nav links with instant tab change & auto-close */}
        <nav className="p-3 space-y-3 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex-1">
          {(() => {
            const coreTabs = [
              { id: 'dashboard', label: 'Dashboard', vector: EducationHeroVector },
              { id: 'directory', label: 'Student Registry', vector: StudentRegistryVector },
              { id: 'add', label: 'Register Student', vector: RegisterStudentVector },
              { id: 'ocr', label: 'AI Register OCR Scan', vector: AIRegisterOcrVector },
              { id: 'registers', label: 'Scholar Register', vector: RegisterManagementVector },
              { id: 'tc', label: 'Transfer Certificate (TC)', vector: TransferCertificateVector },
            ].filter(tab => isTabAllowedForUser(tab.id));

            if (coreTabs.length === 0) return null;
            return (
              <div>
                <div className="px-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400/90 dark:text-slate-500 font-mono">
                  Core Management
                </div>
                <div className="space-y-1">
                  {coreTabs.map((tab) => {
                    const Vector = tab.vector;
                    const isActive = activeTab === tab.id;
                    return (
                      <a
                        key={tab.id}
                        href={createDeepLinkUrl({ tab: tab.id })}
                        draggable={false}
                        onClick={(e) => handleTabChange(tab.id as any, e)}
                        data-tab={tab.id}
                        title={tab.label}
                        className={`hud-nav-item group w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-black tracking-wide cursor-pointer transition-all duration-150 border no-underline ${
                          isActive 
                            ? 'is-active'
                            : 'border-transparent text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 hover:border-blue-200/50 dark:text-slate-300 dark:hover:text-blue-300 dark:hover:bg-blue-950/30 dark:hover:border-blue-900/40'
                        }`}
                      >
                        <Vector className="w-7 h-7 shrink-0" />
                        <span className={`truncate flex-1 text-left ${isActive ? 'text-white' : ''}`}>
                          {tab.label}
                        </span>
                        {isActive && (
                          <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff] animate-pulse shrink-0" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {(() => {
            const statsTabs = [
              { id: 'student-stats', label: 'Student Statistics', vector: StudentStatsVector },
              { id: 'category-stats', label: 'Category Statistics', vector: CategoryStatsVector },
            ].filter(tab => isTabAllowedForUser(tab.id));

            if (statsTabs.length === 0) return null;
            return (
              <div>
                <div className="px-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400/90 dark:text-slate-500 font-mono">
                  Statistics &amp; Analytics
                </div>
                <div className="space-y-1">
                  {statsTabs.map((tab) => {
                    const Vector = tab.vector;
                    const isActive = activeTab === tab.id;
                    return (
                      <a
                        key={tab.id}
                        href={createDeepLinkUrl({ tab: tab.id })}
                        draggable={false}
                        onClick={(e) => handleTabChange(tab.id as any, e)}
                        data-tab={tab.id}
                        title={tab.label}
                        className={`hud-nav-item group w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-black tracking-wide cursor-pointer transition-all duration-150 border no-underline ${
                          isActive 
                            ? 'is-active'
                            : 'border-transparent text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 hover:border-blue-200/50 dark:text-slate-300 dark:hover:text-blue-300 dark:hover:bg-blue-950/30 dark:hover:border-blue-900/40'
                        }`}
                      >
                        <Vector className="w-7 h-7 shrink-0" />
                        <span className={`truncate flex-1 text-left ${isActive ? 'text-white' : ''}`}>
                          {tab.label}
                        </span>
                        {isActive && (
                          <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff] animate-pulse shrink-0" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {(() => {
            const opTabs = [
              { id: 'import', label: 'Excel & CSV Hub', vector: ExcelCsvHubVector },
              { id: 'backup', label: 'Cloud Backup & Sync', vector: BackupRestoreVector },
            ].filter(tab => isTabAllowedForUser(tab.id));

            if (opTabs.length === 0) return null;
            return (
              <div>
                <div className="px-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400/90 dark:text-slate-500 font-mono">
                  Data &amp; Operations
                </div>
                <div className="space-y-1">
                  {opTabs.map((tab) => {
                    const Vector = tab.vector;
                    const isActive = activeTab === tab.id;
                    return (
                      <a
                        key={tab.id}
                        href={createDeepLinkUrl({ tab: tab.id })}
                        draggable={false}
                        onClick={(e) => handleTabChange(tab.id as any, e)}
                        data-tab={tab.id}
                        title={tab.label}
                        className={`hud-nav-item group w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-black tracking-wide cursor-pointer transition-all duration-150 border no-underline ${
                          isActive 
                            ? 'is-active'
                            : 'border-transparent text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 hover:border-blue-200/50 dark:text-slate-300 dark:hover:text-blue-300 dark:hover:bg-blue-950/30 dark:hover:border-blue-900/40'
                        }`}
                      >
                        <Vector className="w-7 h-7 shrink-0" />
                        <span className={`truncate flex-1 text-left ${isActive ? 'text-white' : ''}`}>
                          {tab.label}
                        </span>
                        {isActive && (
                          <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff] animate-pulse shrink-0" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {(() => {
            const adminTabs = [
              { id: 'income-tax', label: 'Income Tax & APA', vector: IncomeTaxApaVector },
              { id: 'users', label: 'Users & Permissions', vector: UserPermissionsVector },
              { id: 'settings', label: 'System Settings', vector: SettingsConfigVector },
              { id: 'about', label: 'About App', vector: AboutPortalVector },
            ].filter(tab => isTabAllowedForUser(tab.id));

            if (adminTabs.length === 0) return null;
            return (
              <div>
                <div className="px-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400/90 dark:text-slate-500 font-mono">
                  System Admin
                </div>
                <div className="space-y-1">
                  {adminTabs.map((tab) => {
                    const Vector = tab.vector;
                    const isActive = activeTab === tab.id;
                    return (
                      <a
                        key={tab.id}
                        href={createDeepLinkUrl({ tab: tab.id })}
                        draggable={false}
                        onClick={(e) => handleTabChange(tab.id as any, e)}
                        data-tab={tab.id}
                        title={tab.label}
                        className={`hud-nav-item group w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-black tracking-wide cursor-pointer transition-all duration-150 border no-underline ${
                          isActive 
                            ? 'is-active'
                            : 'border-transparent text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 hover:border-blue-200/50 dark:text-slate-300 dark:hover:text-blue-300 dark:hover:bg-blue-950/30 dark:hover:border-blue-900/40'
                        }`}
                      >
                        <Vector className="w-7 h-7 shrink-0" />
                        <span className={`truncate flex-1 text-left ${isActive ? 'text-white' : ''}`}>
                          {tab.label}
                        </span>
                        {isActive && (
                          <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff] animate-pulse shrink-0" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </nav>

        {/* Drawer Footer */}
        <div className="mt-auto border-t border-slate-200/80 dark:border-slate-800/80 p-3 sm:p-3.5 bg-slate-100/70 dark:bg-slate-950/60 shrink-0">
          <div className="flex flex-col items-center justify-center text-center gap-0.5">
            <div className="flex items-center justify-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981] animate-pulse" />
              <span className="text-xs font-black text-slate-700 dark:text-slate-200 font-mono tracking-wide">
                Version {CURRENT_VERSION}
              </span>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-hindi font-medium">
              Student Management System (SMS) • Build {DYNAMIC_BUILD_NUMBER}
            </div>
          </div>
        </div>
      </aside>

      {/* 1. SIDEBAR NAVIGATION - DESKTOP EXPANDED HUD SURFACE (VANISHES ENTIRELY WHEN COLLAPSED) */}
      {!isSidebarCollapsed && (
        <aside className="hidden md:flex flex-col justify-between w-64 lg:w-72 sticky top-0 sidebar-hud-matrix rounded-2xl transition-all duration-300 ease-in-out z-20 shrink-0 overflow-hidden h-full max-h-screen">
        {/* Sidebar Header */}
        <div className="p-3.5 sm:p-4 border-b border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between relative z-20 gap-2">
          <a 
            href={createDeepLinkUrl({ tab: 'dashboard' })}
            draggable={false}
            onClick={(e) => handleTabChange('dashboard', e)}
            className="header-branding-clean flex items-center gap-2.5 cursor-pointer min-w-0 flex-1 overflow-visible group p-1 rounded-xl select-none border-none outline-none focus:outline-none focus:ring-0 transition-transform duration-200 no-underline"
            style={{ 
              background: 'transparent', 
              boxShadow: 'none', 
              outline: 'none', 
              WebkitTapHighlightColor: 'transparent' 
            }}
            title="Go to Dashboard"
          >
            <div className="shrink-0 flex items-center justify-center p-1 group-hover:scale-105 transition-transform duration-200">
              <img 
                src={schoolLogo || DEFAULT_SCHOOL_EMBLEM_SVG} 
                alt="School Logo" 
                className="w-11 h-11 md:w-12 md:h-12 shrink-0 object-contain drop-shadow-md"
              />
            </div>
            {!isSidebarCollapsed && (
              <div className="min-w-0 flex-1 truncate whitespace-normal leading-snug">
                <span className="text-[10px] text-blue-600 dark:text-blue-400 font-extrabold uppercase tracking-tight truncate block">
                  SCHOOL EDUCATION DEPARTMENT, GOVT. OF MADHYA PRADESH
                </span>
                <h1 className="font-black text-[12px] leading-tight text-slate-900 dark:text-white whitespace-normal break-words tracking-tight group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  GOVT. MODEL HIGHER SECONDARY SCHOOL, DHAR (M.P.)
                </h1>
                <span className="text-[9.5px] text-slate-500 dark:text-slate-400 font-bold tracking-tight block">
                  STUDENT MANAGEMENT SYSTEM (SMS)
                </span>
              </div>
            )}
          </a>

          {/* Master Sidebar Toggle Button with cybernetic neomorphic neon gradient design */}
          <button
            type="button"
            onClick={toggleSidebar}
            className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-[0_0_15px_rgba(59,130,246,0.5)] dark:shadow-[0_0_20px_rgba(99,102,241,0.6)] border border-blue-400/40 flex items-center justify-center shrink-0 cursor-pointer transition-all duration-300 hover:scale-105 active:scale-95"
            title={isSidebarCollapsed ? "Expand Navigation Sidebar" : "Collapse Navigation Sidebar"}
            aria-label="Toggle Sidebar"
          >
            {isSidebarCollapsed ? (
              <ChevronRight className="w-4 h-4 transition-transform" />
            ) : (
              <ChevronLeft className="w-4 h-4 transition-transform" />
            )}
          </button>
        </div>

        {/* Navigation Tabs - Bound to single unified global viewport without nested scrollbars */}
        <nav className="p-3 space-y-3 relative z-20 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex-1">
          
          {/* Section 1: Core Management */}
          {(() => {
            const coreTabs = [
              { id: 'dashboard', label: 'Dashboard', vector: EducationHeroVector },
              { id: 'directory', label: 'Student Registry', vector: StudentRegistryVector },
              { id: 'add', label: 'Register Student', vector: RegisterStudentVector },
              { id: 'ocr', label: 'AI Register OCR Scan', vector: AIRegisterOcrVector },
              { id: 'registers', label: 'Scholar Register', vector: RegisterManagementVector },
              { id: 'tc', label: 'Transfer Certificate (TC)', vector: TransferCertificateVector },
            ].filter(tab => isTabAllowedForUser(tab.id));

            if (coreTabs.length === 0) return null;
            return (
              <div>
                {!isSidebarCollapsed && (
                  <div className="px-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400/90 dark:text-slate-500 font-mono">
                    Core Management
                  </div>
                )}
                <div className="space-y-1">
                  {coreTabs.map((tab) => {
                    const Vector = tab.vector;
                    const isActive = activeTab === tab.id;
                    return (
                      <a
                        key={tab.id}
                        href={createDeepLinkUrl({ tab: tab.id })}
                        draggable={false}
                        onClick={(e) => handleTabChange(tab.id as any, e)}
                        data-tab={tab.id}
                        data-guide={`nav-tab-${tab.id}`}
                        title={tab.label}
                        className={`hud-nav-item group w-full flex items-center ${
                          isSidebarCollapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2.5'
                        } rounded-xl text-xs font-black tracking-wide cursor-pointer transition-all duration-200 border no-underline ${
                          isActive 
                            ? 'is-active'
                            : 'border-transparent text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 hover:border-blue-200/50 dark:text-slate-400 dark:hover:text-blue-300 dark:hover:bg-blue-950/30 dark:hover:border-blue-900/40'
                        }`}
                      >
                        <Vector className="w-7 h-7 shrink-0 transition-transform duration-200 group-hover:scale-105" />
                        {!isSidebarCollapsed && (
                          <span className={`truncate flex-1 text-left ${isActive ? 'text-white' : 'group-hover:translate-x-0.5 transition-transform'}`}>
                            {tab.label}
                          </span>
                        )}
                        {!isSidebarCollapsed && isActive && (
                          <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff] animate-pulse shrink-0" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Section 2: Statistics & Analytics */}
          {(() => {
            const statsTabs = [
              { id: 'student-stats', label: 'Student Statistics', vector: StudentStatsVector },
              { id: 'category-stats', label: 'Category Statistics', vector: CategoryStatsVector },
            ].filter(tab => isTabAllowedForUser(tab.id));

            if (statsTabs.length === 0) return null;
            return (
              <div>
                {!isSidebarCollapsed && (
                  <div className="px-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400/90 dark:text-slate-500 font-mono">
                    Statistics &amp; Analytics
                  </div>
                )}
                <div className="space-y-1">
                  {statsTabs.map((tab) => {
                    const Vector = tab.vector;
                    const isActive = activeTab === tab.id;
                    return (
                      <a
                        key={tab.id}
                        href={createDeepLinkUrl({ tab: tab.id })}
                        draggable={false}
                        onClick={(e) => handleTabChange(tab.id as any, e)}
                        data-tab={tab.id}
                        data-guide={`nav-tab-${tab.id}`}
                        title={tab.label}
                        className={`hud-nav-item group w-full flex items-center ${
                          isSidebarCollapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2.5'
                        } rounded-xl text-xs font-black tracking-wide cursor-pointer transition-all duration-200 border no-underline ${
                          isActive 
                            ? 'is-active'
                            : 'border-transparent text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 hover:border-blue-200/50 dark:text-slate-400 dark:hover:text-blue-300 dark:hover:bg-blue-950/30 dark:hover:border-blue-900/40'
                        }`}
                      >
                        <Vector className="w-7 h-7 shrink-0 transition-transform duration-200 group-hover:scale-105" />
                        {!isSidebarCollapsed && (
                          <span className={`truncate flex-1 text-left ${isActive ? 'text-white' : 'group-hover:translate-x-0.5 transition-transform'}`}>
                            {tab.label}
                          </span>
                        )}
                        {!isSidebarCollapsed && isActive && (
                          <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff] animate-pulse shrink-0" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Section 3: Data & Operations */}
          {(() => {
            const opTabs = [
              { id: 'ocr', label: 'AI Register OCR Scan', vector: AIRegisterOcrVector },
              { id: 'import', label: 'Excel & CSV Hub', vector: ExcelCsvHubVector },
              { id: 'backup', label: 'Backup & Restore', vector: BackupRestoreVector },
            ].filter(tab => isTabAllowedForUser(tab.id));

            if (opTabs.length === 0) return null;
            return (
              <div>
                {!isSidebarCollapsed && (
                  <div className="px-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400/90 dark:text-slate-500 font-mono">
                    Data &amp; Operations
                  </div>
                )}
                <div className="space-y-1">
                  {opTabs.map((tab) => {
                    const Vector = tab.vector;
                    const isActive = activeTab === tab.id;
                    return (
                      <a
                        key={tab.id}
                        href={createDeepLinkUrl({ tab: tab.id })}
                        draggable={false}
                        onClick={(e) => handleTabChange(tab.id as any, e)}
                        data-tab={tab.id}
                        data-guide={`nav-tab-${tab.id}`}
                        title={tab.label}
                        className={`hud-nav-item group w-full flex items-center ${
                          isSidebarCollapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2.5'
                        } rounded-xl text-xs font-black tracking-wide cursor-pointer transition-all duration-200 border no-underline ${
                          isActive 
                            ? 'is-active'
                            : 'border-transparent text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 hover:border-blue-200/50 dark:text-slate-400 dark:hover:text-blue-300 dark:hover:bg-blue-950/30 dark:hover:border-blue-900/40'
                        }`}
                      >
                        <Vector className="w-7 h-7 shrink-0 transition-transform duration-200 group-hover:scale-105" />
                        {!isSidebarCollapsed && (
                          <span className={`truncate flex-1 text-left ${isActive ? 'text-white' : 'group-hover:translate-x-0.5 transition-transform'}`}>
                            {tab.label}
                          </span>
                        )}
                        {!isSidebarCollapsed && isActive && (
                          <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff] animate-pulse shrink-0" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Section 4: System Admin */}
          {(() => {
            const adminTabs = [
              { id: 'income-tax', label: 'Income Tax & APA', vector: IncomeTaxApaVector },
              { id: 'users', label: 'Users & Permissions', vector: UserPermissionsVector },
              { id: 'settings', label: 'System Settings', vector: SettingsConfigVector },
              { id: 'about', label: 'About App', vector: AboutPortalVector },
            ].filter(tab => isTabAllowedForUser(tab.id));

            if (adminTabs.length === 0) return null;
            return (
              <div>
                {!isSidebarCollapsed && (
                  <div className="px-3 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400/90 dark:text-slate-500 font-mono">
                    System Admin
                  </div>
                )}
                <div className="space-y-1">
                  {adminTabs.map((tab) => {
                    const Vector = tab.vector;
                    const isActive = activeTab === tab.id;
                    return (
                      <a
                        key={tab.id}
                        href={createDeepLinkUrl({ tab: tab.id })}
                        draggable={false}
                        onClick={(e) => handleTabChange(tab.id as any, e)}
                        data-tab={tab.id}
                        data-guide={`nav-tab-${tab.id}`}
                        title={tab.label}
                        className={`hud-nav-item group w-full flex items-center ${
                          isSidebarCollapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2.5'
                        } rounded-xl text-xs font-black tracking-wide cursor-pointer transition-all duration-200 border no-underline ${
                          isActive 
                            ? 'is-active'
                            : 'border-transparent text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 hover:border-blue-200/50 dark:text-slate-400 dark:hover:text-blue-300 dark:hover:bg-blue-950/30 dark:hover:border-blue-900/40'
                        }`}
                      >
                        <Vector className="w-7 h-7 shrink-0 transition-transform duration-200 group-hover:scale-105" />
                        {!isSidebarCollapsed && (
                          <span className={`truncate flex-1 text-left ${isActive ? 'text-white' : 'group-hover:translate-x-0.5 transition-transform'}`}>
                            {tab.label}
                          </span>
                        )}
                        {!isSidebarCollapsed && isActive && (
                          <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff] animate-pulse shrink-0" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </nav>

        {/* Sidebar Footer - Baseline Unified Navigation Footer ("Version 2.0.2 Stable") */}
        <div className="mt-auto border-t border-slate-200/80 dark:border-slate-800/80 p-3 sm:p-3.5 bg-slate-50/50 dark:bg-slate-950/40 rounded-b-2xl relative z-10">
          <div className="flex flex-col items-center justify-center text-center gap-0.5">
            <div className="flex items-center justify-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981] animate-pulse" />
              <span className="text-xs font-black text-slate-800 dark:text-slate-200 font-mono tracking-wide">
                Version {CURRENT_VERSION}
              </span>
            </div>
            <div className="text-[9.5px] font-mono font-medium text-slate-500 dark:text-slate-400 tracking-wider">
              Build {DYNAMIC_BUILD_NUMBER} • {APP_CONFIG.releaseChannel}
            </div>
          </div>
        </div>
      </aside>
      )}

      {/* 2. MAIN WORKSPACE CONTENT - MATERIAL 3 ELEVATED SHEET */}
      <main className={`flex-1 flex flex-col min-w-0 surface-3d bg-white dark:bg-[#14171f] rounded-[24px] z-10 shadow-[0_2px_12px_rgba(30,58,138,0.04)] dark:shadow-none border border-[#dbe4f3] dark:border-[#252b38] overflow-y-auto thin-glowing-scrollbar ${activeTab === 'import' ? 'thin-glowing-scrollbar-emerald' : activeTab === 'users' ? 'thin-glowing-scrollbar-indigo' : 'thin-glowing-scrollbar-blue'}`}>
        
        {/* Dynamic Header Architecture */}
        {isSidebarCollapsed ? (
          /* Top Header: Material 3 Deep Indigo Bar + Horizontal Navigation */
          <header className="sticky top-0 z-30 shrink-0 bg-[#0b57d0]">
            {/* Row 1: Material 3 Indigo Header with School Branding & Controls */}
            <div 
              className="px-3 sm:px-5 py-2 flex items-center justify-between gap-3 text-white"
              style={{
                background: 'linear-gradient(135deg, #1e3a8a 0%, #0b57d0 55%, #3949ab 100%)',
              }}
            >
              <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                {/* Master Sidebar Toggle Button with cybernetic neomorphic neon gradient design */}
                <button
                  type="button"
                  onClick={handleHamburgerClick}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-[0_0_15px_rgba(59,130,246,0.5)] dark:shadow-[0_0_20px_rgba(99,102,241,0.6)] border border-blue-400/40 flex items-center justify-center shrink-0 cursor-pointer transition-all duration-300 hover:scale-105 active:scale-95"
                  title={isSidebarCollapsed ? "Expand Navigation Sidebar" : "Collapse Navigation Sidebar"}
                  aria-label={isSidebarCollapsed ? "Expand Navigation Sidebar" : "Collapse Navigation Sidebar"}
                >
                  {isSidebarCollapsed ? (
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 transition-transform" />
                  ) : (
                    <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 transition-transform" />
                  )}
                </button>

                {/* School Crest Logo (Only rendered here in horizontal navigation mode) */}
                <a 
                  href={createDeepLinkUrl({ tab: 'dashboard' })}
                  draggable={false}
                  onClick={(e) => handleTabChange('dashboard', e)} 
                  className="cursor-pointer shrink-0 flex items-center justify-center p-0.5 hover:scale-105 transition-transform no-underline"
                  title="Go to Dashboard"
                >
                  <img 
                    src={schoolLogo || DEFAULT_SCHOOL_EMBLEM_SVG} 
                    alt="School Crest" 
                    className="w-9 h-9 sm:w-10 sm:h-10 object-contain drop-shadow" 
                  />
                </a>

                {/* School Credentials & Title */}
                <div className="min-w-0 flex-1 truncate whitespace-normal leading-snug">
                  <span className="text-[9px] sm:text-[10px] md:text-[11px] font-extrabold text-blue-200 uppercase tracking-wide block leading-tight truncate">
                    SCHOOL EDUCATION DEPARTMENT, GOVT. OF MADHYA PRADESH
                  </span>
                  <h1 className="text-xs sm:text-sm md:text-base font-black text-white tracking-tight leading-snug truncate whitespace-normal">
                    GOVT. MODEL HIGHER SECONDARY SCHOOL, DHAR (M.P.)
                  </h1>
                  <span className="text-[9px] sm:text-[10px] text-blue-100/90 font-bold block leading-tight tracking-wide truncate">
                    STUDENT MANAGEMENT SYSTEM (SMS)
                  </span>
                </div>
              </div>

              {/* Right Side Tools */}
              <div className="flex items-center gap-2 sm:gap-2.5">
                {/* Google Drive Status Toggle directly adjacent to the left side of the Theme Quick Switch with exactly 1 unit of gap */}
                <div className="flex items-center gap-1">
                  {/* Google Drive Status Indicator */}
                  <a 
                    href={createDeepLinkUrl({ tab: 'backup' })}
                    draggable={false}
                    onClick={(e) => handleTabChange('backup', e)}
                    className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white text-[10px] font-bold cursor-pointer transition-all no-underline"
                    title={isDriveConnected ? "Google Drive Connected" : "Google Drive Disconnected"}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 87.3 78" fill="none">
                      <path d="M6.6 66.85l12.9-22.35 15.6 27.05h-28.5c-2.3 0-4.1-1.8-4.1-4.1 0-.6.1-1.1.4-1.6z" fill="#93C5FD"/>
                      <path d="M43.65 17.55L28.8 6.95c-1.1-.6-2.4-.6-3.5 0l-18.7 32.4 12.9 22.35 24.15-41.75z" fill="#93C5FD"/>
                      <path d="M80.7 66.85c.3.5.4 1 .4 1.6 0 2.3-1.8 4.1-4.1 4.1h-28.5l15.6-27.05 16.6 21.35z" fill="#86EFAC"/>
                      <path d="M43.65 17.55l18.7-32.4c1.1-.6 2.4-.6 3.5 0l18.7 32.4-12.9 22.35-28-22.35z" fill="#FDE047"/>
                      <path d="M43.65 17.55l28 22.35-13.3 23.05h-29.4l14.7-45.4z" fill="#86EFAC"/>
                    </svg>
                    <span className="hidden xl:inline">{isDriveConnected ? 'Drive Connected' : 'Drive Sync'}</span>
                  </a>

                  {/* Dark/Light Quick Switch matching Image 9 [☀️] */}
                  <button
                    type="button"
                    onClick={() => handleThemeChange(theme === 'dark' ? 'light' : 'dark')}
                    className="p-2 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
                    title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                  >
                    {theme === 'dark' ? <Moon className="w-4 h-4 text-amber-300" /> : <Sun className="w-4 h-4 text-amber-300" />}
                  </button>
                </div>

                {/* Decoupled Live Ticking Time Widget */}
                <CleanTimeWidget variant="header" isHeaderDark={true} id="collapsed-header-time-widget" />

                {/* Fullscreen Button - Repositioned strictly to the right-most position (just to the left of the user profile drop-down pill) */}
                <button
                  type="button"
                  onClick={toggleFullScreen}
                  className="p-2 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
                  title={isFullscreen ? "Exit Fullscreen" : "Toggle Fullscreen"}
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>

                {/* Developer Profile Pill matching Image 9 format */}
                {currentUser && (
                  <div className="relative z-40" ref={adminDropdownRef}>
                    <button
                      type="button"
                      onClick={() => setIsAdminDropdownOpen(!isAdminDropdownOpen)}
                      className="flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/30 transition-all cursor-pointer group shadow-xs"
                      title="User Profile Menu"
                      aria-expanded={isAdminDropdownOpen}
                    >
                      <div className="items-center text-right hidden sm:flex">
                        <span className="text-xs font-black tracking-wide leading-tight text-white uppercase">
                          {currentUser.fullName} [{currentUser.role === 'Admin' ? 'ADMIN' : (currentUser.role || currentUser.username)}]
                        </span>
                      </div>
                      <div className="w-8 h-8 rounded-full border border-white/50 bg-white/20 text-white flex items-center justify-center font-black text-xs shadow-xs">
                        <User className="w-4 h-4 text-white" />
                      </div>
                    </button>

                    {/* 3D Profile Dropdown */}
                    <AnimatePresence>
                      {isAdminDropdownOpen && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95, y: -10 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95, y: -10 }}
                          transition={{ duration: 0.15, ease: "easeOut" }}
                          className="modal-3d absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-3xl z-50 p-2 overflow-hidden backdrop-blur-xl shadow-2xl border border-slate-200 dark:border-slate-800"
                        >
                          <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-2xl mb-1.5 border border-slate-200/80 dark:border-slate-800 chip-3d">
                            <p className="text-xs font-black text-slate-900 dark:text-white truncate">{currentUser.fullName}</p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold mt-0.5">@{currentUser.username} • {currentUser.role === 'Admin' ? 'Developer' : currentUser.role}</p>
                          </div>

                          <div className="space-y-0.5">
                            {isTabAllowedForUser('dashboard') && (
                              <a
                                href={createDeepLinkUrl({ tab: 'dashboard' })}
                                draggable={false}
                                onClick={(e) => handleTabChange('dashboard', e)}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer no-underline"
                              >
                                <EducationHeroVector className="w-5 h-5 shrink-0" />
                                <span>Dashboard</span>
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setIsAdminDropdownOpen(false);
                                setShowMyProfileModal(true);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer"
                            >
                              {currentUser.role === 'Admin' ? (
                                <DeveloperCrownVector className="w-5 h-5 shrink-0" />
                              ) : (
                                <OperatorClerkVector className="w-5 h-5 shrink-0" />
                              )}
                              <span>My Profile</span>
                            </button>

                            {isTabAllowedForUser('users') && (
                              <a
                                href={createDeepLinkUrl({ tab: 'users' })}
                                draggable={false}
                                onClick={(e) => handleTabChange('users', e)}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer no-underline"
                              >
                                <UserPermissionsVector className="w-5 h-5 shrink-0" />
                                <span>Users &amp; Permissions</span>
                              </a>
                            )}

                            {isTabAllowedForUser('income-tax') && (
                              <a
                                href={createDeepLinkUrl({ tab: 'income-tax' })}
                                draggable={false}
                                onClick={(e) => handleTabChange('income-tax', e)}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer no-underline"
                              >
                                <IncomeTaxApaVector className="w-5 h-5 shrink-0" />
                                <span>Income Tax &amp; APA</span>
                              </a>
                            )}

                            {isTabAllowedForUser('settings') && (
                              <a
                                href={createDeepLinkUrl({ tab: 'settings' })}
                                draggable={false}
                                onClick={(e) => handleTabChange('settings', e)}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer no-underline"
                              >
                                <SettingsConfigVector className="w-5 h-5 shrink-0" />
                                <span>System Settings</span>
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setIsAdminDropdownOpen(false);
                                handleOpenAuditLogModal();
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer"
                            >
                              <RegisterManagementVector className="w-5 h-5 shrink-0" />
                              <span>Audit Logs</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setIsAdminDropdownOpen(false);
                                setShowAboutModal(true);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer"
                            >
                              <AboutPortalVector className="w-5 h-5 shrink-0" />
                              <span>About System</span>
                            </button>
                          </div>

                          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                          <button
                            type="button"
                            onClick={() => {
                              setIsAdminDropdownOpen(false);
                              handleLogout();
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-all text-left cursor-pointer"
                          >
                            <LogOut className="w-4 h-4 text-rose-500 shrink-0" />
                            <span>Logout</span>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </div>

            {/* Row 2: Sleek Horizontal Menu Bar running side-by-side in a single uniform row */}
            <div className="relative w-full flex items-center bg-[#1565c0] text-white px-2 py-1 sm:py-0">
              <button
                type="button"
                onClick={() => {
                  if (horizontalNavRef.current) {
                    horizontalNavRef.current.scrollBy({ left: -200, behavior: 'smooth' });
                  }
                }}
                className="hidden xl:flex p-1 sm:p-1.5 rounded-lg bg-black/25 hover:bg-black/45 active:scale-95 text-white transition-all cursor-pointer shrink-0 z-30 shadow-xs mr-1 border border-white/20 focus:outline-none focus:ring-2 focus:ring-white/40"
                aria-label="Scroll navigation left"
                title="Scroll left"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <nav 
                ref={horizontalNavRef}
                onMouseDown={handleNavMouseDown}
                onMouseMove={handleNavMouseMove}
                onMouseUp={handleNavMouseUp}
                onMouseLeave={handleNavMouseLeave}
                onTouchStart={handleNavTouchStart}
                onTouchMove={handleNavTouchMove}
                onTouchEnd={handleNavTouchEnd}
                className="w-full grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 xl:flex xl:items-center gap-1 sm:gap-1.5 flex-1 min-w-0 select-none px-1 sm:px-2 py-1.5 border-t border-blue-400/40 text-white shadow-inner bg-[#1565c0] dark:bg-blue-900 relative z-20 xl:overflow-x-auto xl:overflow-y-hidden xl:whitespace-nowrap xl:flex-nowrap scrollbar-none"
                aria-label="Horizontal Navigation"
              >
                {/* 1. Home */}
                {isTabAllowedForUser('dashboard') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'dashboard' })}
                    draggable={false}
                    data-tab="dashboard"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('dashboard', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'dashboard'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Home"
                  >
                    <EducationHeroVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Home</span>
                    {activeTab === 'dashboard' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 2. Student Registry */}
                {isTabAllowedForUser('directory') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'directory' })}
                    draggable={false}
                    data-tab="directory"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('directory', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'directory'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Student Registry"
                  >
                    <StudentRegistryVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Student Registry</span>
                    {activeTab === 'directory' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 3. Register Student */}
                {isTabAllowedForUser('add') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'add' })}
                    draggable={false}
                    data-tab="add"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('add', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'add'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Register Student"
                  >
                    <RegisterStudentVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Register Student</span>
                    {activeTab === 'add' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 4. AI Register OCR */}
                {isTabAllowedForUser('ocr') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'ocr' })}
                    draggable={false}
                    data-tab="ocr"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('ocr', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'ocr'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="AI Register OCR"
                  >
                    <AIRegisterOcrVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">AI Register OCR</span>
                    {activeTab === 'ocr' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 5. Scholar Register */}
                {isTabAllowedForUser('registers') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'registers' })}
                    draggable={false}
                    data-tab="registers"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('registers', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'registers'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Scholar Register"
                  >
                    <RegisterManagementVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Scholar Register</span>
                    {activeTab === 'registers' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 6. Transfer Certificate (TC) */}
                {isTabAllowedForUser('tc') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'tc' })}
                    draggable={false}
                    data-tab="tc"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('tc', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'tc'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Transfer Certificate (TC)"
                  >
                    <TransferCertificateVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Transfer Certificate (TC)</span>
                    {activeTab === 'tc' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 7. Student Statistics */}
                {isTabAllowedForUser('student-stats') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'student-stats' })}
                    draggable={false}
                    data-tab="student-stats"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('student-stats', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'student-stats'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Student Statistics"
                  >
                    <StudentStatsVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Student Statistics</span>
                    {activeTab === 'student-stats' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 8. Category Statistics */}
                {isTabAllowedForUser('category-stats') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'category-stats' })}
                    draggable={false}
                    data-tab="category-stats"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('category-stats', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'category-stats'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Category Statistics"
                  >
                    <CategoryStatsVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Category Statistics</span>
                    {activeTab === 'category-stats' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 9. Excel & CSV Hub */}
                {isTabAllowedForUser('import') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'import' })}
                    draggable={false}
                    data-tab="import"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('import', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'import'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Excel & CSV Hub"
                  >
                    <ExcelCsvHubVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Excel &amp; CSV Hub</span>
                    {activeTab === 'import' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 10. Cloud Backup & Sync */}
                {isTabAllowedForUser('backup') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'backup' })}
                    draggable={false}
                    data-tab="backup"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('backup', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'backup'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Cloud Backup & Sync"
                  >
                    <CloudDriveSyncVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Cloud Backup &amp; Sync</span>
                    {activeTab === 'backup' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 11. System Settings */}
                {isTabAllowedForUser('settings') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'settings' })}
                    draggable={false}
                    data-tab="settings"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('settings', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'settings'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="System Settings"
                  >
                    <SettingsConfigVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">System Settings</span>
                    {activeTab === 'settings' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 12. Users & Permissions */}
                {isTabAllowedForUser('users') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'users' })}
                    draggable={false}
                    data-tab="users"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('users', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'users'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Users & Permissions"
                  >
                    <UserPermissionsVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Users &amp; Permissions</span>
                    {activeTab === 'users' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 12b. Income Tax & APA (Admin-Only) */}
                {isTabAllowedForUser('income-tax') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'income-tax' })}
                    draggable={false}
                    data-tab="income-tax"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('income-tax', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'income-tax'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="Income Tax & APA (Admin)"
                  >
                    <IncomeTaxApaVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">Income Tax &amp; APA</span>
                    {activeTab === 'income-tax' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}

                {/* 13. About App */}
                {isTabAllowedForUser('about') && (
                  <a
                    href={createDeepLinkUrl({ tab: 'about' })}
                    draggable={false}
                    data-tab="about"
                    onClick={(e) => {
                      if (hasDraggedNav.current) {
                        e.preventDefault();
                        return;
                      }
                      if (!isNativeLinkModifier(e)) setActiveHorizontalDropdown(null);
                      handleTabChange('about', e);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer truncate w-full xl:w-auto xl:shrink-0 no-underline ${
                      activeTab === 'about'
                        ? 'bg-white/20 text-white font-black shadow-inner border border-white/30'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                    }`}
                    title="About App"
                  >
                    <AboutPortalVector className="w-5 h-5 shrink-0" />
                    <span className="truncate">About App</span>
                    {activeTab === 'about' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse ml-0.5 shrink-0" />
                    )}
                  </a>
                )}
              </nav>

              <button
                type="button"
                onClick={() => {
                  if (horizontalNavRef.current) {
                    horizontalNavRef.current.scrollBy({ left: 200, behavior: 'smooth' });
                  }
                }}
                className="hidden xl:flex p-1 sm:p-1.5 rounded-lg bg-black/25 hover:bg-black/45 active:scale-95 text-white transition-all cursor-pointer shrink-0 z-30 shadow-xs ml-1 border border-white/20 focus:outline-none focus:ring-2 focus:ring-white/40"
                aria-label="Scroll navigation right"
                title="Scroll right"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </header>
        ) : (
          /* Clean Responsive Interior Header (when expanded sidebar mode is active)
             Mobile (< md): Row 1 has Left Menu Drawer button + Drive/Theme/Fullscreen/Profile; Row 2 has Time + Date side-by-side with zero overlap.
             Desktop (md+): Exact original single-row interior header preserved identically.
          */
          <header className="bg-[#f6f9fe] dark:bg-[#191d27] border-b border-[#e1e8f5] dark:border-[#252b38] px-2.5 sm:px-5 py-2.5 flex flex-wrap md:flex-nowrap items-center justify-between sticky top-0 z-30 gap-x-1.5 sm:gap-x-2 md:gap-x-2.5 gap-y-0 shrink-0">
            {/* Mobile Left Menu Bar Trigger Button (visible only below md where desktop sidebar is drawer-based) */}
            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              className="order-1 flex md:hidden items-center justify-center gap-1.5 h-[38px] sm:h-[42px] px-2.5 sm:px-3 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-[0_2px_10px_rgba(37,99,235,0.35)] border border-blue-400/40 shrink-0 mr-auto cursor-pointer transition-all active:scale-95"
              title="Open Left Menu Bar"
              aria-label="Open Left Menu Bar"
              aria-expanded={isMobileDrawerOpen}
            >
              <Menu className="w-4 h-4 shrink-0" />
              <span className="hidden min-[380px]:inline text-xs font-black tracking-wide">Menu</span>
            </button>

            {/* Extended Time Widget Container */}
            <div className="order-4 md:order-1 flex-1 min-w-0 flex items-center">
              <CleanTimeWidget variant="header" id="expanded-header-time-widget" className="rounded-xl w-full flex-1" isExpandedHeader={true} />
            </div>

            {/* Drive Status + Theme Quick Switch */}
            <div className="order-2 md:order-2 flex items-center gap-1 shrink-0 md:mr-2">
              {/* Google Drive Status Indicator */}
              <a 
                href={createDeepLinkUrl({ tab: 'backup' })}
                draggable={false}
                onClick={(e) => handleTabChange('backup', e)}
                className={`chip-3d flex items-center h-[38px] sm:h-[42px] gap-1.5 sm:gap-2 px-2 sm:px-3 rounded-xl border text-[10px] font-black cursor-pointer transition-all hover:scale-105 shrink-0 no-underline ${
                  isDriveConnected
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 hover:border-emerald-500/60'
                    : 'bg-slate-100 dark:bg-slate-800/90 text-slate-500 border-slate-200 dark:border-slate-700'
                }`}
                title={isDriveConnected ? "Google Drive Connected & Synchronized (Click to open Backup Manager)" : "Google Drive Disconnected (Click to Connect)"}
              >
                <div className="relative flex items-center justify-center">
                  <svg className="w-4 h-4" viewBox="0 0 87.3 78" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M6.6 66.85l12.9-22.35 15.6 27.05h-28.5c-2.3 0-4.1-1.8-4.1-4.1 0-.6.1-1.1.4-1.6z" fill="#0066DA"/>
                    <path d="M43.65 17.55L28.8 6.95c-1.1-.6-2.4-.6-3.5 0l-18.7 32.4 12.9 22.35 24.15-41.75z" fill="#0066DA"/>
                    <path d="M80.7 66.85c.3.5.4 1 .4 1.6 0 2.3-1.8 4.1-4.1 4.1h-28.5l15.6-27.05 16.6 21.35z" fill="#00AC47"/>
                    <path d="M43.65 17.55l18.7-32.4c1.1-.6 2.4-.6 3.5 0l18.7 32.4-12.9 22.35-28-22.35z" fill="#FFBA00"/>
                    <path d="M43.65 17.55l28 22.35-13.3 23.05h-29.4l14.7-45.4z" fill="#00AC47"/>
                  </svg>
                  {isDriveConnected && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse ring-2 ring-white dark:ring-slate-900" />
                  )}
                </div>
                <span className="hidden sm:inline">{isDriveConnected ? 'Drive Connected' : 'Drive Disconnected'}</span>
              </a>

              {/* Dark/Light Quick Switch */}
              <div className="flex items-center h-[38px] sm:h-[42px] bg-slate-100 dark:bg-slate-800/90 rounded-xl sm:rounded-2xl p-0.5 sm:p-1 border border-slate-200 dark:border-slate-700 chip-3d shrink-0">
                <button 
                  onClick={() => handleThemeChange('light')} 
                  className={`p-1 sm:p-1.5 rounded-lg sm:rounded-xl transition-all cursor-pointer ${theme === 'light' ? `bg-white ${c.text} shadow-xs dark:bg-slate-700` : 'text-slate-400'}`}
                  title="Light Mode"
                >
                  <Sun className="w-3.5 h-3.5" />
                </button>
                <button 
                  onClick={() => handleThemeChange('dark')} 
                  className={`p-1 sm:p-1.5 rounded-lg sm:rounded-xl transition-all cursor-pointer ${theme === 'dark' ? `bg-white ${c.text} shadow-xs dark:bg-slate-700` : 'text-slate-400'}`}
                  title="Dark Mode"
                >
                  <Moon className="w-3.5 h-3.5" />
                </button>
                <button 
                  onClick={() => handleThemeChange('system')} 
                  className={`p-1 sm:p-1.5 rounded-lg sm:rounded-xl transition-all cursor-pointer ${theme === 'system' ? `bg-white ${c.text} shadow-xs dark:bg-slate-700` : 'text-slate-400'}`}
                  title="System Mode"
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Clean Mobile-Only Row Break (strictly hidden on md+ desktop so desktop stays single-row) */}
            <div className="order-3 basis-full h-2 md:hidden" aria-hidden="true" />

            {/* Date Widget */}
            <div className="order-5 md:order-4 flex items-center shrink-0">
              <CleanDateWidget 
                variant="header" 
                id="expanded-header-date-widget" 
                shortDay={false}
                className="shrink-0 whitespace-nowrap tracking-tight" 
              />
            </div>

            {/* Fullscreen + Developer Profile Dropdown */}
            <div className="order-2 md:order-5 flex items-center gap-1 sm:gap-2.5 shrink-0">
              {/* Fullscreen Button - Repositioned strictly to the right-most position (just to the left of the user profile drop-down pill) */}
              <button
                type="button"
                onClick={toggleFullScreen}
                className="flex items-center justify-center h-[38px] sm:h-[42px] px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-all cursor-pointer shadow-xs shrink-0"
                title={isFullscreen ? "Exit Fullscreen" : "Toggle Fullscreen"}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              {/* Developer Profile Dropdown */}
              {currentUser && (
                <div className="relative z-40 pl-1 sm:pl-2 border-l border-slate-200 dark:border-slate-800" ref={adminDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsAdminDropdownOpen(!isAdminDropdownOpen)}
                    className="flex items-center gap-2 p-1 sm:p-1.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all duration-200 cursor-pointer group border border-transparent hover:border-slate-200 dark:hover:border-slate-700 active:scale-95"
                    title="User Profile Menu"
                    aria-expanded={isAdminDropdownOpen}
                  >
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-black text-xs shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform btn-3d">
                      {currentUser.fullName ? currentUser.fullName.charAt(0).toUpperCase() : 'A'}
                    </div>
                    <div className="flex flex-col text-left hidden md:flex min-w-[90px]">
                      <span className="text-xs font-black text-slate-900 dark:text-white leading-tight truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {currentUser.fullName}
                      </span>
                      <span className={`text-[8.5px] font-black uppercase px-1.5 py-0.2 rounded w-max mt-0.5 ${
                        currentUser.role === 'Admin' 
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' 
                          : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                      }`}>
                        {currentUser.role === 'Admin' ? 'ADMIN' : currentUser.role}
                      </span>
                    </div>
                  </button>

                  {/* 3D Profile Dropdown */}
                  <AnimatePresence>
                    {isAdminDropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: -10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -10 }}
                        transition={{ duration: 0.15, ease: "easeOut" }}
                        className="modal-3d absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-3xl z-50 p-2 overflow-hidden backdrop-blur-xl shadow-2xl border border-slate-200 dark:border-slate-800"
                      >
                        <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-2xl mb-1.5 border border-slate-200/80 dark:border-slate-800 chip-3d">
                          <p className="text-xs font-black text-slate-900 dark:text-white truncate">{currentUser.fullName}</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold mt-0.5">@{currentUser.username} • {currentUser.role === 'Admin' ? 'Developer' : currentUser.role}</p>
                        </div>

                        <div className="space-y-0.5">
                          {isTabAllowedForUser('dashboard') && (
                            <a
                              href={createDeepLinkUrl({ tab: 'dashboard' })}
                              draggable={false}
                              onClick={(e) => handleTabChange('dashboard', e)}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer no-underline"
                            >
                              <EducationHeroVector className="w-5 h-5 shrink-0" />
                              <span>Dashboard</span>
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setIsAdminDropdownOpen(false);
                              setShowMyProfileModal(true);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer"
                          >
                            {currentUser.role === 'Admin' ? (
                              <DeveloperCrownVector className="w-5 h-5 shrink-0" />
                            ) : (
                              <OperatorClerkVector className="w-5 h-5 shrink-0" />
                            )}
                            <span>My Profile</span>
                          </button>

                          {(currentUser.role === 'Admin' || currentUser.permissions?.canManageUsers) ? (
                            <a
                              href={createDeepLinkUrl({ tab: 'users' })}
                              draggable={false}
                              onClick={(e) => handleTabChange('users', e)}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer no-underline"
                            >
                              <UserPermissionsVector className="w-5 h-5 shrink-0" />
                              <span>Edit Profile</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setIsAdminDropdownOpen(false);
                                setShowMyProfileModal(true);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer"
                            >
                              <UserPermissionsVector className="w-5 h-5 shrink-0" />
                              <span>Edit Profile</span>
                            </button>
                          )}

                          {isTabAllowedForUser('income-tax') && (
                            <a
                              href={createDeepLinkUrl({ tab: 'income-tax' })}
                              draggable={false}
                              onClick={(e) => handleTabChange('income-tax', e)}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer no-underline"
                            >
                              <IncomeTaxApaVector className="w-5 h-5 shrink-0" />
                              <span>Income Tax &amp; APA</span>
                            </a>
                          )}

                          {isTabAllowedForUser('settings') && (
                            <a
                              href={createDeepLinkUrl({ tab: 'settings' })}
                              draggable={false}
                              onClick={(e) => handleTabChange('settings', e)}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer no-underline"
                            >
                              <SettingsConfigVector className="w-5 h-5 shrink-0" />
                              <span>System Settings</span>
                            </a>
                          )}

                          {Boolean(currentUser.role === 'Admin' || currentUser.permissions?.canManageUsers) && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsAdminDropdownOpen(false);
                                handleOpenAuditLogModal();
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer"
                            >
                              <RegisterManagementVector className="w-5 h-5 shrink-0" />
                              <span>Audit Logs</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setIsAdminDropdownOpen(false);
                              setShowAboutModal(true);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all text-left cursor-pointer"
                          >
                            <AboutPortalVector className="w-5 h-5 shrink-0" />
                            <span>About System</span>
                          </button>
                        </div>

                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                        <button
                          type="button"
                          onClick={() => {
                            setIsAdminDropdownOpen(false);
                            handleLogout();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-all text-left cursor-pointer"
                        >
                          <LogOut className="w-4 h-4 text-rose-500 shrink-0" />
                          <span>Logout</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </header>
        )}

        {/* Content Container - Bound to unified single global scrollbar context */}
        <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between">
          
          {/* OFFLINE STATUS BANNER */}
          {!isOnline && (
            <div className="mb-6 p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center gap-3 text-amber-700 dark:text-amber-300 text-xs font-bold shadow-sm chip-3d">
              <div className="p-2 bg-amber-500/20 rounded-xl shrink-0">
                <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="flex-1">
                <p className="font-extrabold text-xs">You are currently working in offline mode (No Internet Connection)</p>
                <p className="text-[11px] font-medium text-amber-600/90 dark:text-amber-400/90 mt-0.5">
                  All your operations (new student entries, edits, deletions, backups) are safely stored in your local IndexedDB database and will automatically synchronize with the cloud once internet connectivity is restored.
                </p>
              </div>
            </div>
          )}



          {/* ACTIVE TAB MODULATOR */}
          <AnimatePresence mode="wait">
            {activeTab === 'dashboard' && (
              <motion.div
                key="dashboard"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className="flex flex-col justify-start gap-2.5 sm:gap-3 flex-1 w-full min-h-0"
              >
              
              {/* 🌟 Symmetrical Dashboard Layout: Dominant Left Search Box + Right Date Widget & 4 Count Tiles */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch w-full min-h-0">
                {/* Left: Dashboard Quick Scholar Search & Jump Box (Dominant Primary Block anchoring baseline) */}
                <div className="lg:col-span-7 relative flex flex-col min-h-0">
                  <div className="bg-[#f3f7fd] dark:bg-[#1b202b] rounded-[22px] !p-3 sm:!p-3.5 border border-[#dde6f5] dark:border-[#293040] flex flex-col justify-between h-[380px] lg:h-auto lg:absolute lg:inset-0 min-h-0">
                    {/* Header */}
                    <div className="flex items-center justify-between !mb-2 shrink-0">
                      <div className="flex items-center gap-2">
                        <EmptyLedgerMagnifierVector className="w-8 h-8 shrink-0" />
                        <div className="flex flex-col justify-center">
                          <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 leading-tight">
                            Dashboard Quick Scholar Search &amp; Jump Box
                          </h4>
                          <p className="text-[10px] sm:text-[11px] text-slate-400 font-bold leading-tight">
                            Instant multi-field search across scholar numbers, names, and identifiers
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full border bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800">
                          {dashboardSearchResults.length} {dashboardSearchResults.length === 1 ? 'Scholar' : 'Scholars'}
                        </span>
                      </div>
                    </div>

                    {/* Unified Material 3 Search Box with Google Square-in-Round Indicator */}
                    <div className="shrink-0 mb-2 relative">
                      <AnimatedSearchBox
                        id="dashboard-search-input"
                        hindiTranslit
                        value={dashboardSearchQuery}
                        onValueChange={(val) => handleDashboardSearchChange(val)}
                        onClear={() => handleDashboardSearchChange('')}
                        placeholder="Search by Scholar / Roll No, Student Name, Father Name, Samagra ID..."
                        dataGuide="input-search-scholar-jump"
                        size="md"
                      />
                    </div>

                    {/* Filtered Scholars Viewport (Compact Half-Height Single-Column Rows) */}
                    <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1 my-1 thin-glowing-scrollbar">
                      {dashboardSearchResults.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full py-6 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
                          <EmptyLedgerMagnifierVector className="w-12 h-12 mb-1.5" />
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            {dashboardSearchQuery ? 'No matching scholars found' : 'No registered scholars available'}
                          </p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                            {dashboardSearchQuery ? 'Try searching by Scholar No, Name or Father Name' : 'Register scholars to jump directly to profiles'}
                          </p>
                        </div>
                      ) : (
                        dashboardSearchResults.map((student) => {
                          const scholarNo = student.rollNumber || (student as any).scholarNo || 'N/A';
                          const classText = `Class ${student.className || ''} ${student.section || ''}`.trim();

                          return (
                            <a
                              key={student.id || student.rollNumber}
                              href={createDeepLinkUrl({ tab: 'directory', viewStudentId: student.id })}
                              draggable={false}
                              data-view-student-id={student.id}
                              onClick={(e) => {
                                if (!isNativeLinkModifier(e)) {
                                  setEditingStudent(null);
                                }
                                handleViewStudent(student, e);
                              }}
                              className="group flex items-center justify-between gap-2 px-2 py-1 rounded-lg border border-slate-200/90 dark:border-slate-800/90 bg-white/90 dark:bg-slate-800/70 hover:bg-blue-50/90 dark:hover:bg-blue-950/50 hover:border-blue-300 dark:hover:border-blue-700 transition-all cursor-pointer shadow-2xs hover:shadow-xs min-h-[29px] no-underline"
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {/* Scholar Number / Roll Number Monospace Badge */}
                                <span className="font-mono font-black text-[11px] leading-none px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-300 shrink-0 shadow-2xs">
                                  #{scholarNo}
                                </span>

                                {/* Student Name & Father Name (Inline Compact Single-Line) */}
                                <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
                                  <span className="font-bold text-xs text-slate-900 dark:text-white font-['Tiro_Devanagari_Hindi',_'Noto_Sans_Devanagari',_sans-serif] truncate leading-tight group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                                    {student.studentName}
                                  </span>
                                  {student.fatherName && (
                                    <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                                      • पिता: {student.fatherName}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Class Badge & Jump Arrow */}
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="px-2 py-0.5 rounded text-[10px] leading-none font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                  {classText || 'Class —'}
                                </span>
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all" />
                              </div>
                            </a>
                          );
                        })
                      )}
                    </div>

                    {/* Footer status */}
                    <div className="border-t border-slate-100 dark:border-slate-800/80 pt-2 mt-1 flex items-center justify-between text-[10px] text-slate-400 font-bold shrink-0">
                      <span className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-pulse" />
                        Real-time Multi-field Matcher Active
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Click row to launch profile dialog
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right: 4 Core HUD Metric Count Tiles in Strict Single-Line Stack */}
                <div className="lg:col-span-5 flex flex-col min-h-0">
                  <div className="flex flex-col gap-2 sm:gap-2.5">
                    <HudStatCard
                      title="Total Registered Students"
                      value={totalStudentsCount.toLocaleString()}
                      icon={TotalStudentsAvatarVector}
                      useRawVector={true}
                      colorTheme="blue"
                      dataGuide="stat-total-students"
                      className="flex flex-col justify-center !min-h-0 !py-2 lg:!py-2 !px-3 sm:!px-3.5 space-y-0.5 [&_.items-start]:!items-center [&_.space-y-0.5]:!space-y-0.5 [&_.text-2xl]:!text-xl [&_.text-2xl]:lg:!text-xl [&_.text-2xl]:!leading-tight [&_.text-2xl]:!font-black [&_span.text-xs]:!text-[10px] [&_span.text-xs]:!font-bold [&_span.text-xs]:!tracking-wider [&_svg:not(.flight-jet-cruise)]:!w-4 [&_svg:not(.flight-jet-cruise)]:!h-4"
                      isGolden={true}
                      showProgressBar={true}
                      progressBarColor="bg-blue-600"
                      href={createDeepLinkUrl({ tab: 'directory' })}
                      onClick={() => handleTabChange('directory')}
                    />

                    <HudStatCard
                      title="Indexed Classes"
                      value={indexedClassesCount}
                      icon={StudentStatsVector}
                      useRawVector={true}
                      colorTheme="emerald"
                      dataGuide="stat-indexed-classes"
                      showProgressBar={true}
                      progressBarColor="bg-emerald-600"
                      className="flex flex-col justify-center !min-h-0 !py-2 lg:!py-2 !px-3 sm:!px-3.5 space-y-0.5 [&_.items-start]:!items-center [&_.space-y-0.5]:!space-y-0.5 [&_.text-2xl]:!text-xl [&_.text-2xl]:lg:!text-xl [&_.text-2xl]:!leading-tight [&_.text-2xl]:!font-black [&_span.text-xs]:!text-[10px] [&_span.text-xs]:!font-bold [&_span.text-xs]:!tracking-wider [&_svg:not(.flight-jet-cruise)]:!w-4 [&_svg:not(.flight-jet-cruise)]:!h-4"
                      href={createDeepLinkUrl({ tab: 'student-stats' })}
                      onClick={() => handleTabChange('student-stats')}
                    />

                    <HudStatCard
                      title="Backup Snapshots"
                      value={backups.length}
                      icon={BackupRestoreVector}
                      useRawVector={true}
                      colorTheme="purple"
                      dataGuide="stat-backups"
                      showProgressBar={true}
                      progressBarColor="bg-purple-600"
                      className="flex flex-col justify-center !min-h-0 !py-2 lg:!py-2 !px-3 sm:!px-3.5 space-y-0.5 [&_.items-start]:!items-center [&_.space-y-0.5]:!space-y-0.5 [&_.text-2xl]:!text-xl [&_.text-2xl]:lg:!text-xl [&_.text-2xl]:!leading-tight [&_.text-2xl]:!font-black [&_span.text-xs]:!text-[10px] [&_span.text-xs]:!font-bold [&_span.text-xs]:!tracking-wider [&_svg:not(.flight-jet-cruise)]:!w-4 [&_svg:not(.flight-jet-cruise)]:!h-4"
                      href={createDeepLinkUrl({ tab: 'backup' })}
                      onClick={() => handleTabChange('backup')}
                    />

                    <HudStatCard
                      title="Generated TCs"
                      value={allStudents.filter(s => isStudentTcIssued(s)).length}
                      icon={TransferCertificateVector}
                      useRawVector={true}
                      colorTheme="amber"
                      dataGuide="stat-generated-tcs"
                      showProgressBar={true}
                      progressBarColor="bg-amber-600"
                      className="flex flex-col justify-center !min-h-0 !py-2 lg:!py-2 !px-3 sm:!px-3.5 space-y-0.5 [&_.items-start]:!items-center [&_.space-y-0.5]:!space-y-0.5 [&_.text-2xl]:!text-xl [&_.text-2xl]:lg:!text-xl [&_.text-2xl]:!leading-tight [&_.text-2xl]:!font-black [&_span.text-xs]:!text-[10px] [&_span.text-xs]:!font-bold [&_span.text-xs]:!tracking-wider [&_svg:not(.flight-jet-cruise)]:!w-4 [&_svg:not(.flight-jet-cruise)]:!h-4"
                      href={createDeepLinkUrl({ tab: 'tc' })}
                      onClick={() => handleTabChange('tc')}
                    />
                  </div>
                </div>
              </div>

              {/* Material 3 Tonal Quick Access Tools Module Panel */}
              <div 
                className="w-full mt-4 lg:mt-4.5 p-4 border border-[#dde6f5] dark:border-[#293040] rounded-[22px] bg-[#f3f7fd] dark:bg-[#1b202b] shrink-0"
                data-guide="quick-access-tools-panel"
              >
                {/* Header */}
                <div className="flex items-center justify-between mb-3 shrink-0">
                  <div className="flex items-center gap-2.5">
                    <EducationHeroVector className="w-8 h-8 shrink-0" />
                    <div className="flex flex-col justify-center">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 leading-tight">
                        Quick Access Tools
                      </h4>
                      <p className="text-[10px] sm:text-[11px] text-slate-400 font-bold leading-tight">
                        Actionable navigation shortcuts &amp; portal utilities
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full border bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800">
                      6 Quick Actions
                    </span>
                  </div>
                </div>

                {/* Symmetrical 6-Column Responsive Action Grid Sequence */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 w-full">
                  {/* Action 1: Register Student */}
                  <HudActionTile
                    title="Register Student"
                    description="New student admission & enrollment form"
                    badgeColor="blue"
                    vectorGraphic={<RegisterStudentVector className="w-11 h-11 drop-shadow-xs" />}
                    href={createDeepLinkUrl({ tab: 'add' })}
                    onClick={() => {
                      setEditingStudent(null);
                      handleTabChange('add');
                    }}
                    dataGuide="quick-action-register-student"
                    className="!p-3.5 !rounded-xl min-h-[136px] max-h-[148px] [&_.items-start]:!mb-2 [&_h4]:!text-xs [&_h4]:!font-black [&_p]:!text-[10px] [&_p]:!leading-snug shadow-xs hover:shadow-md"
                  />

                  {/* Action 2: AI OCR Scan */}
                  <HudActionTile
                    title="AI OCR Scan"
                    description="Extract student data from physical registers"
                    badgeColor="indigo"
                    vectorGraphic={<AIRegisterOcrVector className="w-11 h-11 drop-shadow-xs" />}
                    href={createDeepLinkUrl({ tab: 'ocr' })}
                    onClick={() => handleTabChange('ocr')}
                    dataGuide="quick-action-ai-ocr"
                    className="!p-3.5 !rounded-xl min-h-[136px] max-h-[148px] [&_.items-start]:!mb-2 [&_h4]:!text-xs [&_h4]:!font-black [&_p]:!text-[10px] [&_p]:!leading-snug shadow-xs hover:shadow-md"
                  />

                  {/* Action 3: Student Directory */}
                  <HudActionTile
                    title="Student Registry"
                    description="Browse, filter & search all student records"
                    badgeColor="purple"
                    vectorGraphic={<StudentRegistryVector className="w-11 h-11 drop-shadow-xs" />}
                    href={createDeepLinkUrl({ tab: 'directory' })}
                    onClick={() => handleTabChange('directory')}
                    dataGuide="quick-action-directory"
                    className="!p-3.5 !rounded-xl min-h-[136px] max-h-[148px] [&_.items-start]:!mb-2 [&_h4]:!text-xs [&_h4]:!font-black [&_p]:!text-[10px] [&_p]:!leading-snug shadow-xs hover:shadow-md"
                  />

                  {/* Action 4: Transfer Certificate */}
                  <HudActionTile
                    title="Transfer Certificate"
                    description="Issue formal school leaving certificates"
                    badgeColor="amber"
                    vectorGraphic={<TransferCertificateVector className="w-11 h-11 drop-shadow-xs" />}
                    href={createDeepLinkUrl({ tab: 'tc' })}
                    onClick={() => handleTabChange('tc')}
                    dataGuide="quick-action-tc"
                    className="!p-3.5 !rounded-xl min-h-[136px] max-h-[148px] [&_.items-start]:!mb-2 [&_h4]:!text-xs [&_h4]:!font-black [&_p]:!text-[10px] [&_p]:!leading-snug shadow-xs hover:shadow-md"
                  />

                  {/* Action 5: Export Excel Data */}
                  <HudActionTile
                    title="Export Excel Data"
                    description="Export full records to Excel & CSV format"
                    badgeColor="emerald"
                    vectorGraphic={<ExportExcelVector className="w-11 h-11 drop-shadow-xs" />}
                    href={createDeepLinkUrl({ tab: 'import' })}
                    onClick={() => handleTabChange('import')}
                    dataGuide="quick-action-export-excel"
                    className="!p-3.5 !rounded-xl min-h-[136px] max-h-[148px] [&_.items-start]:!mb-2 [&_h4]:!text-xs [&_h4]:!font-black [&_p]:!text-[10px] [&_p]:!leading-snug shadow-xs hover:shadow-md"
                  />

                  {/* Action 6: Database Diagnostics */}
                  <HudActionTile
                    title="Database Diagnostics"
                    description="Inspect database health, sync & snapshots"
                    badgeColor="cyan"
                    vectorGraphic={<DatabaseHealthShieldVector className="w-11 h-11 drop-shadow-xs" />}
                    href={createDeepLinkUrl({ tab: 'backup' })}
                    onClick={() => {
                      setBackupSubTab('diagnostics');
                      handleTabChange('backup');
                    }}
                    dataGuide="quick-action-diagnostics"
                    className="!p-3.5 !rounded-xl min-h-[136px] max-h-[148px] [&_.items-start]:!mb-2 [&_h4]:!text-xs [&_h4]:!font-black [&_p]:!text-[10px] [&_p]:!leading-snug shadow-xs hover:shadow-md"
                  />
                </div>
              </div>

            </motion.div>
          )}

          {/* ==================== NEW TAB 1: STUDENT STATISTICS ==================== */}
          {activeTab === 'student-stats' && (
            <motion.div
              key="student-stats-tab"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="space-y-6"
            >
              {/* Header Hero */}
              <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-700 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden flex items-center justify-between">
                <div className="relative z-10 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Class & Gender Analytics
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">Student Statistics</h3>
                  <div className="text-white/90 text-xs mt-1 font-medium leading-relaxed flex flex-wrap items-center gap-1.5">
                    <span>Comprehensive class-wise</span>
                    <span className="inline-flex items-center gap-1 font-bold text-white">
                      <SchoolboyAvatarVector className="w-4 h-4 shrink-0 ring-1 ring-white/70" />
                      Male
                    </span>
                    <span>and</span>
                    <span className="inline-flex items-center gap-1 font-bold text-white">
                      <SchoolgirlAvatarVector className="w-4 h-4 shrink-0 ring-1 ring-white/70" />
                      Female
                    </span>
                    <span>enrollment distribution and ratio reports.</span>
                  </div>
                </div>
                <div className="relative z-10 hidden sm:flex items-center justify-center shrink-0 ml-4">
                  <StudentStatsVector className="w-24 h-24 drop-shadow-xl" />
                </div>
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>

              {/* Session Filter Bar */}
              {(() => {
                const availableSessions = Array.from(
                  new Set([
                    '2026-27',
                    '2025-26',
                    '2024-25',
                    '2023-24',
                    ...allStudents.map(s => getStudentSession(s)).filter(Boolean)
                  ])
                ).sort().reverse();

                const totalDensityCount = densityFilteredStudents.length;
                const totalMaleCount = densityFilteredStudents.filter(s => getStudentGender(s) === 'Male').length;
                const totalFemaleCount = densityFilteredStudents.filter(s => getStudentGender(s) === 'Female').length;

                const studentStatsPieData = [
                  { name: 'Class 6', devanagari: '6 टी', gradeNum: 6, color: '#3b82f6' },   // Blue
                  { name: 'Class 7', devanagari: '7 वी', gradeNum: 7, color: '#6366f1' },   // Indigo
                  { name: 'Class 8', devanagari: '8 वी', gradeNum: 8, color: '#8b5cf6' },   // Violet
                  { name: 'Class 9', devanagari: '9 वी', gradeNum: 9, color: '#a855f7' },   // Purple
                  { name: 'Class 10', devanagari: '10 वी', gradeNum: 10, color: '#06b6d4' }, // Cyan
                  { name: 'Class 11', devanagari: '11 वी', gradeNum: 11, color: '#10b981' }, // Emerald
                  { name: 'Class 12', devanagari: '12 वी', gradeNum: 12, color: '#14b8a6' }, // Teal
                ].map(g => {
                  const count = densityFilteredStudents.filter(s => {
                    const raw = (s.className || '').toString().trim();
                    const norm = normalizeClassName(raw);
                    return norm === g.devanagari || new RegExp(`\\b${g.gradeNum}\\b`).test(raw) || new RegExp(`${g.gradeNum}\\s*${g.devanagari.slice(-2)}`, 'i').test(raw);
                  }).length;
                  return {
                    name: g.name,
                    devanagari: g.devanagari,
                    value: count,
                    color: g.color,
                  };
                });

                return (
                  <div className="space-y-6">
                    {/* Top Filters & Summary with Rising Step-Growth Staircase & Rocket Corner Emblem */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-6 relative">
                      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                        <div className="flex-1 min-w-0">
                          <h4 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                            <StudentStatsVector className="w-7 h-7 shrink-0" />
                            Class-wise Gender Distribution Report
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
                            Filter by academic session to analyze enrollment trends and gender parity ratios.
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 flex-wrap">
                          <div className="flex items-center gap-2.5 bg-slate-50 dark:bg-slate-800/80 p-2 rounded-2xl border border-slate-200 dark:border-slate-700 shrink-0">
                            <Filter className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 ml-1" />
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              Academic Session:
                            </span>
                            <select
                              value={densitySession}
                              onChange={(e) => setDensitySession(e.target.value)}
                              className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs font-extrabold text-blue-700 dark:text-blue-300 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-sm"
                            >
                              <option value="ALL">All Sessions</option>
                              {availableSessions.map(sess => (
                                <option key={sess} value={sess}>Session {sess}</option>
                              ))}
                            </select>
                          </div>

                          {/* Rising 3D Step-Growth Staircase & Soaring Progress Rocket Corner Graphic (Flow-integrated) */}
                          <div className="hidden sm:flex items-center gap-2.5 p-2 rounded-2xl bg-gradient-to-br from-blue-50/90 to-indigo-50/60 dark:from-slate-800/90 dark:to-indigo-950/50 border border-blue-200/80 dark:border-indigo-800/70 shadow-xs shrink-0">
                            <EnrollmentGrowthRocketVector className="w-12 h-12 drop-shadow-sm shrink-0" />
                            <div className="text-left pr-1">
                              <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-300 block">Enrollment Growth</span>
                              <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 block">Upward Trend +85%</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Modern Elevated Stat Tiles with Realistic Vector Portraits */}
                      {(() => {
                        const maleSharePct = totalDensityCount === 0 ? 0 : (totalMaleCount / totalDensityCount) * 100;
                        const femaleSharePct = totalDensityCount === 0 ? 0 : (totalFemaleCount / totalDensityCount) * 100;

                        return (
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {/* Tile 1: Total Enrolled Students */}
                            <div className="relative overflow-hidden bg-white dark:bg-slate-900/95 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 shadow-xs hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700/70 transition-all duration-200 group">
                              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-600 via-blue-500 to-sky-400" />
                              <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <span className="text-[11px] font-bold tracking-wide text-indigo-700 dark:text-indigo-300 block">
                                    Total Enrolled Students
                                  </span>
                                  <div className="text-3xl sm:text-[2rem] font-black text-slate-900 dark:text-white tracking-tight leading-none mt-2 [font-variant-numeric:tabular-nums]">
                                    <OdometerNumber value={totalDensityCount} duration={1800} />
                                  </div>
                                  <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    <span className="truncate">
                                      {densitySession === 'ALL' ? 'Across All Sessions' : `Session ${densitySession}`}
                                    </span>
                                  </div>
                                </div>
                                <div className="w-15 h-15 sm:w-16 sm:h-16 rounded-full p-0.5 bg-gradient-to-br from-indigo-500 via-blue-500 to-sky-400 shadow-sm shrink-0 group-hover:scale-105 transition-transform duration-200">
                                  <TotalStudentsAvatarVector className="w-full h-full ring-2 ring-white dark:ring-slate-900" />
                                </div>
                              </div>
                              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                                  <span>Gender Mix</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-300 [font-variant-numeric:tabular-nums]">
                                    {maleSharePct.toFixed(0)}% M · {femaleSharePct.toFixed(0)}% F
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                                  <div className="bg-blue-600 h-full transition-all duration-500" style={{ width: `${maleSharePct}%` }} />
                                  <div className="bg-rose-500 h-full transition-all duration-500" style={{ width: `${femaleSharePct}%` }} />
                                </div>
                              </div>
                            </div>

                            {/* Tile 2: Total Male Students */}
                            <div
                              onClick={() => {
                                setCategoryModalSearch('');
                                setCategoryModalFilter({
                                  className: 'ALL',
                                  category: 'ALL',
                                  gender: 'Male',
                                  session: densitySession
                                });
                              }}
                              className="relative overflow-hidden bg-white dark:bg-slate-900/95 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 shadow-xs hover:shadow-md hover:border-blue-400 dark:hover:border-blue-600 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer group"
                              title="Click to view full list of Male students"
                            >
                              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400" />
                              <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <span className="text-[11px] font-bold tracking-wide text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                                    <span className="group-hover:underline truncate">Total Male Students</span>
                                  </span>
                                  <div className="text-3xl sm:text-[2rem] font-black text-slate-900 dark:text-white tracking-tight leading-none mt-2 [font-variant-numeric:tabular-nums]">
                                    <OdometerNumber value={totalMaleCount} duration={1800} />
                                  </div>
                                  <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400 [font-variant-numeric:tabular-nums]">
                                    <span>{maleSharePct.toFixed(1)}% of Total</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="group-hover:translate-x-0.5 transition-transform">View List ↗</span>
                                  </div>
                                </div>
                                <div className="w-15 h-15 sm:w-16 sm:h-16 rounded-full p-0.5 bg-gradient-to-br from-blue-600 via-sky-400 to-cyan-300 shadow-sm shrink-0 group-hover:scale-105 transition-transform duration-200">
                                  <SchoolboyAvatarVector className="w-full h-full ring-2 ring-white dark:ring-slate-900" />
                                </div>
                              </div>
                              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                                  <span>Male Enrollment Share</span>
                                  <span className="font-mono text-blue-700 dark:text-blue-300 [font-variant-numeric:tabular-nums]">
                                    {maleSharePct.toFixed(1)}%
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div className="bg-gradient-to-r from-blue-600 to-sky-400 h-full rounded-full transition-all duration-500" style={{ width: `${maleSharePct}%` }} />
                                </div>
                              </div>
                            </div>

                            {/* Tile 3: Total Female Students */}
                            <div
                              onClick={() => {
                                setCategoryModalSearch('');
                                setCategoryModalFilter({
                                  className: 'ALL',
                                  category: 'ALL',
                                  gender: 'Female',
                                  session: densitySession
                                });
                              }}
                              className="relative overflow-hidden bg-white dark:bg-slate-900/95 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 shadow-xs hover:shadow-md hover:border-rose-400 dark:hover:border-rose-600 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer group"
                              title="Click to view full list of Female students"
                            >
                              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-rose-500 via-pink-500 to-purple-500" />
                              <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <span className="text-[11px] font-bold tracking-wide text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                                    <span className="group-hover:underline truncate">Total Female Students</span>
                                  </span>
                                  <div className="text-3xl sm:text-[2rem] font-black text-slate-900 dark:text-white tracking-tight leading-none mt-2 [font-variant-numeric:tabular-nums]">
                                    <OdometerNumber value={totalFemaleCount} duration={1800} />
                                  </div>
                                  <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 [font-variant-numeric:tabular-nums]">
                                    <span>{femaleSharePct.toFixed(1)}% of Total</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="group-hover:translate-x-0.5 transition-transform">View List ↗</span>
                                  </div>
                                </div>
                                <div className="w-15 h-15 sm:w-16 sm:h-16 rounded-full p-0.5 bg-gradient-to-br from-rose-500 via-pink-400 to-purple-400 shadow-sm shrink-0 group-hover:scale-105 transition-transform duration-200">
                                  <SchoolgirlAvatarVector className="w-full h-full ring-2 ring-white dark:ring-slate-900" />
                                </div>
                              </div>
                              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                                  <span>Female Enrollment Share</span>
                                  <span className="font-mono text-rose-700 dark:text-rose-300 [font-variant-numeric:tabular-nums]">
                                    {femaleSharePct.toFixed(1)}%
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div className="bg-gradient-to-r from-rose-500 to-pink-400 h-full rounded-full transition-all duration-500" style={{ width: `${femaleSharePct}%` }} />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Sophisticated Recharts PieChart (with Resize Crash Shield) */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs min-h-[320px] flex flex-col justify-between">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 border-b border-slate-100 dark:border-slate-800 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                            <h5 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                              Class Enrollment Distribution (Grades 6–12)
                            </h5>
                          </div>
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            Total Scholars: <span className="font-mono text-blue-600 dark:text-blue-400 font-black">{totalDensityCount}</span>
                          </span>
                        </div>

                        {totalDensityCount === 0 ? (
                          <div className="flex flex-col items-center justify-center flex-1 py-8 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 text-center min-h-[240px] my-auto">
                            <EmptyLedgerMagnifierVector className="w-14 h-14 mb-2.5" />
                            <span className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                              No Enrolled Scholars Found in this Session
                            </span>
                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
                              Enroll students to view class-level enrollment distribution across grades.
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center w-full h-full flex-1 py-1">
                            {/* Left Column - Enhanced Center-Text Donut (lg:col-span-5) */}
                            <div className="lg:col-span-5 relative flex items-center justify-center w-full h-56 sm:h-64">
                              <ResponsiveContainer width="100%" height="100%">
                                <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                                  <Tooltip
                                    content={({ active, payload }: any) => {
                                      if (!totalDensityCount || totalDensityCount === 0) return null;
                                      if (active && payload && payload.length) {
                                        const data = payload[0];
                                        const val = Number(data.value || 0);
                                        const pct = totalDensityCount > 0 ? ((val / totalDensityCount) * 100).toFixed(1) : '0.0';
                                        const sliceColor = data.payload?.color || data.color || '#3b82f6';
                                        return (
                                          <div className="bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-700/80 text-xs select-none pointer-events-none transition-all duration-150">
                                            <div className="flex items-center gap-2 mb-1.5">
                                              <span className="w-2.5 h-2.5 rounded-full inline-block shrink-0 shadow-xs" style={{ backgroundColor: sliceColor }} />
                                              <span className="font-extrabold text-sm text-slate-100 tracking-tight">{data.name}</span>
                                            </div>
                                            <div className="space-y-1 text-slate-300">
                                              <div className="flex items-center justify-between gap-5">
                                                <span className="text-slate-400 font-medium text-[11px]">Enrolled Scholars:</span>
                                                <span className="font-mono font-bold text-white text-xs">{val.toLocaleString()} scholars</span>
                                              </div>
                                              <div className="flex items-center justify-between gap-5">
                                                <span className="text-slate-400 font-medium text-[11px]">Enrollment Share:</span>
                                                <span className="font-mono font-bold text-emerald-400 text-xs">{pct}%</span>
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      }
                                      return null;
                                    }}
                                  />
                                  <Pie
                                    data={studentStatsPieData}
                                    dataKey="value"
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={60}
                                    outerRadius={85}
                                    paddingAngle={3}
                                    isAnimationActive={true}
                                    animationDuration={3000}
                                  >
                                    {studentStatsPieData.map((entry, index) => (
                                      <Cell key={`student-cell-${index}`} fill={entry.color} stroke="transparent" />
                                    ))}
                                  </Pie>
                                </PieChart>
                              </ResponsiveContainer>

                              {/* Center-aligned raw scholar integer count and muted label */}
                              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none">
                                <span className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white font-mono leading-none">
                                  <OdometerNumber value={totalDensityCount} duration={3000} />
                                </span>
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 mt-1">
                                  TOTAL ENROLLED
                                </span>
                              </div>
                            </div>

                            {/* Right Column - Interactive Progress Trackers (lg:col-span-7) */}
                            <div className="lg:col-span-7 flex flex-col justify-center space-y-2.5 w-full">
                              {studentStatsPieData.map((item, index) => {
                                const val = item.value || 0;
                                const pct = totalDensityCount > 0 ? (val / totalDensityCount) * 100 : 0;
                                return (
                                  <div key={`tracker-stats-${index}`} className="flex items-center gap-3 text-xs">
                                    <div className="flex items-center gap-2 w-20 shrink-0">
                                      <span
                                        className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs"
                                        style={{ backgroundColor: item.color }}
                                      />
                                      <span className="font-extrabold text-slate-700 dark:text-slate-200 truncate">
                                        {item.name}
                                      </span>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <FlightProgressBar
                                        percent={progressFill && val > 0 ? Math.max(4, pct) : 0}
                                        size="md"
                                        barColor={item.color}
                                        trackClassName="bg-slate-100 dark:bg-slate-800"
                                        transitionDurationMs={950}
                                        transitionTimingFunction="cubic-bezier(0.16, 1, 0.3, 1)"
                                        ariaLabel={`${item.name} enrollment percentage`}
                                      />
                                    </div>
                                    <div className="shrink-0 flex items-center justify-end w-24 text-right">
                                      {val > 0 ? (
                                        <span
                                          className="text-[10px] font-black px-2 py-0.5 rounded-md font-mono inline-flex items-center gap-1"
                                          style={{
                                            backgroundColor: `${item.color}15`,
                                            color: item.color,
                                            border: `1px solid ${item.color}35`
                                          }}
                                        >
                                          <OdometerNumber value={val} duration={3000} /> Enrolled
                                        </span>
                                      ) : (
                                        <span className="text-[11px] font-mono font-bold text-slate-400 dark:text-slate-500 px-2 py-0.5">
                                          0
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Class-wise Statistics Table */}
                      <div className="w-full flex flex-col bg-slate-50/80 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-800 p-4.5 overflow-x-auto shadow-xs space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                              <span>Class-Wise Male & Female Breakdown Table</span>
                            </h5>
                            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                              Click on any class row to highlight it and view detailed category stats below.
                            </p>
                          </div>
                        </div>

                        <table className="w-full text-left text-xs min-w-[580px] border-collapse border border-slate-300 dark:border-slate-700 excel-grid-table">
                          <thead>
                            <tr className="bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-extrabold text-[11px] uppercase">
                              <th className="p-3 pl-4 border border-slate-300 dark:border-slate-700">Class</th>
                              <th className="p-3 text-center text-blue-700 dark:text-blue-300 border border-slate-300 dark:border-slate-700">
                                <span className="inline-flex items-center justify-center gap-1.5">
                                  <SchoolboyAvatarVector className="w-5 h-5 shrink-0 ring-1 ring-blue-300 dark:ring-blue-700" />
                                  <span>Male</span>
                                </span>
                              </th>
                              <th className="p-3 text-center text-pink-700 dark:text-pink-300 border border-slate-300 dark:border-slate-700">
                                <span className="inline-flex items-center justify-center gap-1.5">
                                  <SchoolgirlAvatarVector className="w-5 h-5 shrink-0 ring-1 ring-pink-300 dark:ring-pink-700" />
                                  <span>Female</span>
                                </span>
                              </th>
                              <th className="p-3 text-center text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700">Total Enrolled</th>
                              <th className="p-3 pr-4 text-center border border-slate-300 dark:border-slate-700">Gender Ratio Bar</th>
                            </tr>
                          </thead>
                          <tbody className="font-bold text-xs">
                            {classes.map(clsName => {
                              const clsStudents = densityFilteredStudents.filter(s => s.className === clsName);
                              const clsTotal = clsStudents.length;
                              const clsMale = clsStudents.filter(s => getStudentGender(s) === 'Male').length;
                              const clsFemale = clsStudents.filter(s => getStudentGender(s) === 'Female').length;
                              const malePercent = clsTotal > 0 ? ((clsMale / clsTotal) * 100).toFixed(0) : 0;
                              const femalePercent = clsTotal > 0 ? ((clsFemale / clsTotal) * 100).toFixed(0) : 0;
                              const isSelected = selectedDensityClass === clsName;

                              return (
                                <tr 
                                  key={clsName} 
                                  onClick={() => setSelectedDensityClass(clsName)}
                                  className={`cursor-pointer transition-all ${
                                    isSelected 
                                      ? 'bg-blue-100/90 dark:bg-blue-950/60 font-extrabold' 
                                      : 'hover:bg-white dark:hover:bg-slate-800/80'
                                  }`}
                                >
                                  <td className="p-3 pl-4 border border-slate-300 dark:border-slate-700">
                                    <div className="flex items-center gap-2">
                                      <span className={`px-2.5 py-1 rounded-lg text-xs font-black transition-colors ${
                                        isSelected ? 'bg-blue-700 text-white shadow-xs' : 'bg-blue-600 text-white'
                                      }`}>
                                        Class {clsName}
                                      </span>
                                      {isSelected && (
                                        <span className="text-[10px] bg-blue-200 dark:bg-blue-800 text-blue-900 dark:text-blue-100 px-2 py-0.5 rounded-full font-extrabold flex items-center gap-1">
                                          <span>Selected</span>
                                          <span>✓</span>
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="p-3 text-center border border-slate-300 dark:border-slate-700">
                                    <span className="inline-flex items-center gap-1.5 font-black text-blue-600 dark:text-blue-400 [font-variant-numeric:tabular-nums]">
                                      <SchoolboyAvatarVector className="w-5 h-5 shrink-0 ring-1 ring-blue-300 dark:ring-blue-700 shadow-2xs" />
                                      <span>{clsMale}</span>
                                      <span className="text-[10px] text-slate-400 font-semibold">({malePercent}%)</span>
                                    </span>
                                  </td>
                                  <td className="p-3 text-center border border-slate-300 dark:border-slate-700">
                                    <span className="inline-flex items-center gap-1.5 font-black text-pink-600 dark:text-pink-400 [font-variant-numeric:tabular-nums]">
                                      <SchoolgirlAvatarVector className="w-5 h-5 shrink-0 ring-1 ring-pink-300 dark:ring-pink-700 shadow-2xs" />
                                      <span>{clsFemale}</span>
                                      <span className="text-[10px] text-slate-400 font-semibold">({femalePercent}%)</span>
                                    </span>
                                  </td>
                                  <td className="p-3 text-center font-black text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700">
                                    {clsTotal}
                                  </td>
                                  <td className="p-3 pr-4 border border-slate-300 dark:border-slate-700">
                                    <div className="w-full bg-slate-200 dark:bg-slate-700 h-3 rounded-full overflow-hidden flex shadow-inner">
                                      {clsTotal > 0 ? (
                                        <>
                                          <div 
                                            className="bg-blue-600 h-full transition-all" 
                                            style={{ width: `${malePercent}%` }}
                                            title={`Male: ${clsMale} (${malePercent}%)`}
                                          />
                                          <div 
                                            className="bg-pink-500 h-full transition-all" 
                                            style={{ width: `${femalePercent}%` }}
                                            title={`Female: ${clsFemale} (${femalePercent}%)`}
                                          />
                                        </>
                                      ) : (
                                        <div className="w-full bg-slate-300 dark:bg-slate-600 h-full" />
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          )}

          {/* ==================== NEW TAB 2: CATEGORY STATISTICS ==================== */}
          {activeTab === 'category-stats' && (
            <motion.div
              key="category-stats-tab"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="space-y-6"
            >
              {/* Header Hero */}
              <div className="bg-gradient-to-r from-purple-600 via-pink-600 to-rose-700 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden flex items-center justify-between">
                <div className="relative z-10 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Social Category Analytics
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">Category Statistics</h3>
                  <p className="text-white/90 text-xs mt-1 font-medium leading-relaxed">
                    Social category breakdown (ST, SC, OBC, General) with class-wise and gender-wise enrollment metrics.
                  </p>
                </div>
                <div className="relative z-10 hidden sm:flex items-center justify-center shrink-0 ml-4">
                  <CategoryStatsVector className="w-24 h-24 drop-shadow-xl" />
                </div>
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>

              {/* Category Breakdown Content */}
              {(() => {
                const availableSessions = Array.from(
                  new Set([
                    '2026-27',
                    '2025-26',
                    '2024-25',
                    '2023-24',
                    ...allStudents.map(s => getStudentSession(s)).filter(Boolean)
                  ])
                ).sort().reverse();

                const selClassStudents = densityFilteredStudents.filter(s => s.className === selectedDensityClass || (s as any).studentClass === selectedDensityClass);
                const selClassTotal = selClassStudents.length;

                const categoriesConfig = [
                  { id: HINDI_CATEGORIES.ST, name: HINDI_CATEGORIES.ST, badgeBg: 'bg-emerald-600', cardBg: 'bg-emerald-50/80 dark:bg-emerald-950/30', border: 'border-emerald-200 dark:border-emerald-800/60', textDark: 'text-emerald-900 dark:text-emerald-100', textAccent: 'text-emerald-700 dark:text-emerald-300' },
                  { id: HINDI_CATEGORIES.SC, name: HINDI_CATEGORIES.SC, badgeBg: 'bg-indigo-600', cardBg: 'bg-indigo-50/80 dark:bg-indigo-950/30', border: 'border-indigo-200 dark:border-indigo-800/60', textDark: 'text-indigo-900 dark:text-indigo-100', textAccent: 'text-indigo-700 dark:text-indigo-300' },
                  { id: HINDI_CATEGORIES.OBC, name: HINDI_CATEGORIES.OBC, badgeBg: 'bg-amber-600', cardBg: 'bg-amber-50/80 dark:bg-amber-950/30', border: 'border-amber-200 dark:border-amber-800/60', textDark: 'text-amber-900 dark:text-amber-100', textAccent: 'text-amber-700 dark:text-amber-300' },
                  { id: HINDI_CATEGORIES.GENERAL, name: HINDI_CATEGORIES.GENERAL, badgeBg: 'bg-sky-600', cardBg: 'bg-sky-50/80 dark:bg-sky-950/30', border: 'border-sky-200 dark:border-sky-800/60', textDark: 'text-sky-900 dark:text-sky-100', textAccent: 'text-sky-700 dark:text-sky-300' },
                ];

                // Fast In-Memory Map calculation for O(N) performance
                const catStatsMap = new Map<string, { total: number; male: number; female: number }>();
                for (const cat of categoriesConfig) {
                  catStatsMap.set(cat.id, { total: 0, male: 0, female: 0 });
                }
                for (const s of selClassStudents) {
                  const cat = getStudentCategory(s);
                  const gender = getStudentGender(s);
                  const entry = catStatsMap.get(cat);
                  if (entry) {
                    entry.total++;
                    if (gender === 'Male') entry.male++;
                    else if (gender === 'Female') entry.female++;
                  }
                }

                const categoryBarData = [
                  {
                    category: 'ST',
                    label: HINDI_CATEGORIES.ST,
                    students: catStatsMap.get(HINDI_CATEGORIES.ST)?.total || 0,
                    male: catStatsMap.get(HINDI_CATEGORIES.ST)?.male || 0,
                    female: catStatsMap.get(HINDI_CATEGORIES.ST)?.female || 0,
                    color: '#10b981', // Emerald
                    gradientId: 'catGradientST',
                  },
                  {
                    category: 'SC',
                    label: HINDI_CATEGORIES.SC,
                    students: catStatsMap.get(HINDI_CATEGORIES.SC)?.total || 0,
                    male: catStatsMap.get(HINDI_CATEGORIES.SC)?.male || 0,
                    female: catStatsMap.get(HINDI_CATEGORIES.SC)?.female || 0,
                    color: '#6366f1', // Indigo
                    gradientId: 'catGradientSC',
                  },
                  {
                    category: 'OBC',
                    label: HINDI_CATEGORIES.OBC,
                    students: catStatsMap.get(HINDI_CATEGORIES.OBC)?.total || 0,
                    male: catStatsMap.get(HINDI_CATEGORIES.OBC)?.male || 0,
                    female: catStatsMap.get(HINDI_CATEGORIES.OBC)?.female || 0,
                    color: '#f59e0b', // Amber
                    gradientId: 'catGradientOBC',
                  },
                  {
                    category: 'GENERAL',
                    label: HINDI_CATEGORIES.GENERAL,
                    students: catStatsMap.get(HINDI_CATEGORIES.GENERAL)?.total || 0,
                    male: catStatsMap.get(HINDI_CATEGORIES.GENERAL)?.male || 0,
                    female: catStatsMap.get(HINDI_CATEGORIES.GENERAL)?.female || 0,
                    color: '#06b6d4', // Cyan
                    gradientId: 'catGradientGEN',
                  },
                ];

                return (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-6 relative">
                    {/* Header & Controls */}
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 bg-purple-600 text-white rounded-lg text-xs font-black">
                            Class {selectedDensityClass}
                          </span>
                          <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                            Category Breakdown ({HINDI_CATEGORIES.ST}, {HINDI_CATEGORIES.SC}, {HINDI_CATEGORIES.OBC}, {HINDI_CATEGORIES.GENERAL})
                          </h4>
                        </div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">
                          Showing distribution of <span className="font-black text-slate-800 dark:text-slate-200">{selClassTotal}</span> students in Class {selectedDensityClass}
                        </p>
                      </div>

                      {/* Session & Class Selectors + Flow-Integrated Rocket Graphic */}
                      <div className="flex items-center gap-3 shrink-0 flex-wrap">
                        <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/80 p-2 rounded-2xl border border-slate-200 dark:border-slate-700 shrink-0">
                          <Filter className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 ml-1" />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">Session:</span>
                          <select
                            value={densitySession}
                            onChange={(e) => setDensitySession(e.target.value)}
                            className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs font-extrabold text-purple-700 dark:text-purple-300 rounded-xl px-3 py-1.5 focus:outline-none cursor-pointer"
                          >
                            <option value="ALL">All Sessions</option>
                            {availableSessions.map(sess => (
                              <option key={sess} value={sess}>Session {sess}</option>
                            ))}
                          </select>
                        </div>

                        {/* Rising 3D Step-Growth Staircase & Soaring Progress Rocket Corner Graphic */}
                        <div className="hidden sm:flex items-center gap-2.5 p-2 rounded-2xl bg-gradient-to-br from-purple-50/90 to-pink-50/60 dark:from-slate-800/90 dark:to-purple-950/50 border border-purple-200/80 dark:border-purple-800/70 shadow-xs shrink-0">
                          <EnrollmentGrowthRocketVector className="w-12 h-12 drop-shadow-sm shrink-0" />
                          <div className="text-left pr-1">
                            <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 block">Enrollment Growth</span>
                            <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 block">Category Trajectory</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Class Selector Pills */}
                    <div className="flex items-center gap-2 flex-wrap bg-slate-50 dark:bg-slate-800/50 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                      <span className="text-xs font-black text-slate-600 dark:text-slate-400 mr-1">Select Class:</span>
                      {classes.map(clsName => (
                        <button
                          key={`cat-pill-${clsName}`}
                          onClick={() => setSelectedDensityClass(clsName)}
                          className={`px-3 py-1.5 text-xs font-black rounded-xl transition-all cursor-pointer ${
                            selectedDensityClass === clsName
                              ? 'bg-purple-600 text-white shadow-md shadow-purple-500/20 scale-105'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-purple-400'
                          }`}
                        >
                          Class {clsName}
                        </button>
                      ))}
                    </div>

                    {/* Sophisticated Recharts Category BarChart (with Resize Crash Shield) */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs min-h-[320px] flex flex-col justify-between">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
                          <h5 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                            Class {selectedDensityClass} — Category Distribution Analytics
                          </h5>
                        </div>
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          Enrolled in Class {selectedDensityClass}: <span className="font-mono text-purple-600 dark:text-purple-400 font-black">{selClassTotal}</span>
                        </span>
                      </div>

                      <div className="w-full min-w-0 flex-1 flex flex-col justify-center overflow-visible">
                        {selClassTotal === 0 ? (
                          <div className="flex flex-col items-center justify-center flex-1 py-8 px-4 text-center my-auto rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
                            <EmptyLedgerMagnifierVector className="w-14 h-14 mb-2.5" />
                            <h6 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                              No Enrolled Students in Class {selectedDensityClass}
                            </h6>
                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                              No student records found under class {selectedDensityClass} in the selected academic session.
                            </p>
                          </div>
                        ) : (
                          <div className="w-full h-64 sm:h-72">
                            <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={categoryBarData}
                              margin={{ top: 15, right: 20, left: -10, bottom: 5 }}
                            >
                              <defs>
                                <linearGradient id="catGradientST" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#34d399" stopOpacity={1} />
                                  <stop offset="100%" stopColor="#059669" stopOpacity={0.9} />
                                </linearGradient>
                                <linearGradient id="catGradientSC" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#818cf8" stopOpacity={1} />
                                  <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.9} />
                                </linearGradient>
                                <linearGradient id="catGradientOBC" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#fbbf24" stopOpacity={1} />
                                  <stop offset="100%" stopColor="#d97706" stopOpacity={0.9} />
                                </linearGradient>
                                <linearGradient id="catGradientGEN" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#22d3ee" stopOpacity={1} />
                                  <stop offset="100%" stopColor="#0891b2" stopOpacity={0.9} />
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" opacity={0.1} vertical={false} />
                              <XAxis 
                                dataKey="category" 
                                axisLine={{ stroke: '#94a3b8', opacity: 0.2 }}
                                tickLine={false}
                                tick={{ fill: '#64748b', fontSize: 12, fontWeight: 700 }}
                              />
                              <YAxis 
                                axisLine={false}
                                tickLine={false}
                                allowDecimals={false}
                                tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                              />
                              <Tooltip
                                cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                                content={({ active, payload }) => {
                                  if (active && payload && payload.length) {
                                    const data = payload[0].payload;
                                    const pct = (selClassTotal === 0 || !selClassTotal) ? '0.0' : ((data.students / selClassTotal) * 100).toFixed(1);
                                    return (
                                      <div className="bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-700/80 text-xs select-none pointer-events-none">
                                        <div className="flex items-center gap-2 mb-1.5">
                                          <span className="w-2.5 h-2.5 rounded-full inline-block shrink-0" style={{ backgroundColor: data.color }} />
                                          <span className="font-extrabold text-sm text-slate-100">{data.label} ({data.category})</span>
                                        </div>
                                        <div className="space-y-1 text-slate-300">
                                          <div className="flex items-center justify-between gap-5">
                                            <span className="text-slate-400 font-medium text-[11px]">Enrolled Scholars:</span>
                                            <span className="font-mono font-bold text-white text-xs">{data.students}</span>
                                          </div>
                                          <div className="flex items-center justify-between gap-5">
                                            <span className="text-slate-400 font-medium text-[11px]">Class Share:</span>
                                            <span className="font-mono font-bold text-emerald-400 text-xs">{pct}%</span>
                                          </div>
                                          <div className="flex items-center justify-between gap-5 border-t border-slate-700/60 pt-1 mt-1 text-[10px]">
                                            <span className="text-blue-400 font-bold">Male: {data.male}</span>
                                            <span className="text-pink-400 font-bold">Female: {data.female}</span>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  }
                                  return null;
                                }}
                              />
                              <Bar dataKey="students" radius={[8, 8, 0, 0]} isAnimationActive={true} animationDuration={500}>
                                {categoryBarData.map((entry) => (
                                  <Cell key={`cat-cell-${entry.category}`} fill={`url(#${entry.gradientId})`} />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>
                  </div>

                    {/* 4 Category Cards Grid - Responsive to Sidebar Collapse State */}
                    <div
                      className={`grid gap-4 ${
                        isSidebarCollapsed
                          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                          : 'grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4'
                      }`}
                    >
                      {categoriesConfig.map(cat => {
                        const stats = catStatsMap.get(cat.id) || { total: 0, male: 0, female: 0 };
                        const catTotal = stats.total;
                        const catMale = stats.male;
                        const catFemale = stats.female;
                        const catPercent = (selClassTotal === 0 || !selClassTotal) ? '0.0' : ((catTotal / selClassTotal) * 100).toFixed(1);
                        const catMalePct = catTotal > 0 ? Math.round((catMale / catTotal) * 100) : 0;
                        const catFemalePct = catTotal > 0 ? 100 - catMalePct : 0;

                        return (
                          <div
                            key={cat.id}
                            className="relative overflow-hidden bg-white dark:bg-slate-900/95 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between gap-4 min-w-0"
                          >
                            {/* Top Category Color Hairline Accent */}
                            <div className={`absolute inset-x-0 top-0 h-1 ${cat.badgeBg}`} />

                            {/* Card Header: Category Title & Share */}
                            <div className="flex items-start justify-between gap-2 min-w-0">
                              <div className="min-w-0 flex-1">
                                <span className={`inline-block text-[11px] font-black uppercase tracking-wider ${cat.textAccent} truncate max-w-full`}>
                                  {cat.name}
                                </span>
                                <div className="mt-1.5 flex items-baseline gap-1.5 [font-variant-numeric:tabular-nums]">
                                  <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white leading-none">
                                    {catTotal}
                                  </span>
                                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    Students
                                  </span>
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold font-mono text-white ${cat.badgeBg} [font-variant-numeric:tabular-nums]`}>
                                  {catPercent}%
                                </span>
                              </div>
                            </div>

                            {/* Gender Distribution Ratio Bar */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 [font-variant-numeric:tabular-nums]">
                                <span className="text-blue-600 dark:text-blue-400">Male {catMalePct}%</span>
                                <span className="text-rose-600 dark:text-rose-400">Female {catFemalePct}%</span>
                              </div>
                              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden flex">
                                {catTotal > 0 ? (
                                  <>
                                    <div
                                      className="bg-blue-600 h-full transition-all duration-300"
                                      style={{ width: `${(catMale / catTotal) * 100}%` }}
                                      title={`Male: ${catMale}`}
                                    />
                                    <div
                                      className="bg-rose-500 h-full transition-all duration-300"
                                      style={{ width: `${(catFemale / catTotal) * 100}%` }}
                                      title={`Female: ${catFemale}`}
                                    />
                                  </>
                                ) : (
                                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-full" />
                                )}
                              </div>
                            </div>

                            {/* Stacked Full-Width Interactive Male & Female Rows (Never Clips in Any Sidebar Mode) */}
                            <div className="flex flex-col gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                              <button
                                type="button"
                                onClick={() => {
                                  setCategoryModalSearch('');
                                  setCategoryModalFilter({
                                    className: selectedDensityClass,
                                    category: cat.id,
                                    gender: 'Male',
                                    session: densitySession
                                  });
                                }}
                                className="w-full px-3 py-2 bg-slate-50/90 dark:bg-slate-800/60 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-xl border border-slate-200/80 dark:border-slate-700/80 hover:border-blue-400 dark:hover:border-blue-600 transition-all duration-150 cursor-pointer flex items-center justify-between gap-2 group text-left min-w-0"
                                title={`View list of Male students in Class ${selectedDensityClass} - ${cat.id}`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <SchoolboyAvatarVector className="w-6 h-6 shrink-0 ring-1 ring-blue-300 dark:ring-blue-700" />
                                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 group-hover:text-blue-700 dark:group-hover:text-blue-300 truncate">
                                    Male Students
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 [font-variant-numeric:tabular-nums]">
                                  <span className="text-sm font-black text-blue-700 dark:text-blue-300">
                                    {catMale}
                                  </span>
                                  <span className="text-[11px] text-blue-500 font-bold opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">
                                    ↗
                                  </span>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setCategoryModalSearch('');
                                  setCategoryModalFilter({
                                    className: selectedDensityClass,
                                    category: cat.id,
                                    gender: 'Female',
                                    session: densitySession
                                  });
                                }}
                                className="w-full px-3 py-2 bg-slate-50/90 dark:bg-slate-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl border border-slate-200/80 dark:border-slate-700/80 hover:border-rose-400 dark:hover:border-rose-600 transition-all duration-150 cursor-pointer flex items-center justify-between gap-2 group text-left min-w-0"
                                title={`View list of Female students in Class ${selectedDensityClass} - ${cat.id}`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <SchoolgirlAvatarVector className="w-6 h-6 shrink-0 ring-1 ring-rose-300 dark:ring-rose-700" />
                                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 group-hover:text-rose-700 dark:group-hover:text-rose-300 truncate">
                                    Female Students
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 [font-variant-numeric:tabular-nums]">
                                  <span className="text-sm font-black text-rose-700 dark:text-rose-300">
                                    {catFemale}
                                  </span>
                                  <span className="text-[11px] text-rose-500 font-bold opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">
                                    ↗
                                  </span>
                                </div>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          )}

          {/* ==================== NEW TAB 3: STUDENT REGISTERS MANAGEMENT ==================== */}
          {activeTab === 'registers' && (
            <motion.div
              key="registers-tab"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="space-y-6"
            >
              {/* Header Hero */}
              <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden flex items-center justify-between">
                <div className="relative z-10 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Admission Ledgers & Scholar Mapping
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">Scholar Register Management</h3>
                  <p className="text-white/90 text-xs mt-1 font-medium leading-relaxed">
                    Organize student records into dedicated registers mapped dynamically by Scholar Number ranges.
                  </p>
                </div>
                <div className="relative z-10 hidden sm:flex items-center justify-center shrink-0 ml-4">
                  <RegisterManagementVector className="w-24 h-24 drop-shadow-xl" />
                </div>
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>

              {/* Register Management Content */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <h4 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <RegisterManagementVector className="w-7 h-7 shrink-0" /> Registered Student Ledgers
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
                      Student records automatically organized by scholar number. Manage registers under System Settings → Register Management.
                    </p>
                  </div>
                </div>

                {/* Grid of 3D Spatial Physical Registers - Max 4 per row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 holographic-book-shelf">
                  {registers.map((reg) => {
                    const assignedStudents = getStudentsForRegister(reg);

                    return (
                      <LedgerBookCard
                        key={reg.id}
                        register={reg}
                        assignedStudents={assignedStudents}
                        href={createDeepLinkUrl({ tab: 'registers', registerId: reg.id })}
                        onView={(r) => {
                          setViewingRegister(r);
                          setRegisterSearchQuery('');
                          setRegisterPage(1);
                        }}
                        onPrint={(students, name) => {
                          printDatabaseRegister(students, name);
                        }}
                        onConfigure={currentUser?.role === 'Admin' ? (r) => {
                          setTargetRegisterForConfig(r.id);
                          setShowRegisterModal(true);
                        } : undefined}
                      />
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== AB: TRANSFER CERTIFICATE (TC) SYSTEM ==================== */}
          {activeTab === 'tc' && (
            <motion.div
              key="tc-tab"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="space-y-6"
            >
              <div className="bg-gradient-to-r from-amber-500 via-orange-600 to-amber-700 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden flex items-center justify-between">
                <div className="relative z-10 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Official Document Engine
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">Transfer Certificate (TC) System</h3>
                  <p className="text-white/90 text-xs mt-1 font-medium leading-relaxed">
                    Search student name or Scholar Number to easily generate, manage, and print Transfer & Character Certificates.
                  </p>
                </div>
                <div className="relative z-10 hidden sm:flex items-center justify-center shrink-0 ml-4">
                  <TransferCertificateVector className="w-24 h-24 drop-shadow-xl" />
                </div>
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>

              {/* TC Sub-menu Navigation Tabs */}
              <div className="flex border-b border-slate-200 dark:border-slate-800 gap-3">
                <button
                  onClick={() => setTcSubTab('generate')}
                  className={`px-5 py-3 rounded-t-2xl text-xs font-extrabold flex items-center gap-2 border-b-2 transition-all ${
                    tcSubTab === 'generate'
                      ? 'border-amber-600 text-amber-600 dark:border-amber-400 dark:text-amber-400 bg-amber-50/60 dark:bg-amber-950/30'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <TransferCertificateVector className="w-5 h-5 shrink-0" />
                  <span>Generate TC</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 font-black">
                    {allStudents.length}
                  </span>
                </button>

                <button
                  onClick={() => setTcSubTab('issued')}
                  className={`px-5 py-3 rounded-t-2xl text-xs font-extrabold flex items-center gap-2 border-b-2 transition-all ${
                    tcSubTab === 'issued'
                      ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <FiveStarCharacterMedalVector className="w-5 h-5 shrink-0" />
                  <span>Issued TC Records</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 font-black">
                    {allStudents.filter(s => isStudentTcIssued(s)).length}
                  </span>
                </button>
              </div>

              {/* TC Sub-tab 1: Generate TC for All Students */}
              {tcSubTab === 'generate' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <AnimatedSearchBox
                      dataGuide="input-search-tc"
                      className="flex-1 w-full"
                      hindiTranslit
                      placeholder="Search student by Name, Father's Name, Class or Scholar Number..."
                      value={tcSearchQuery}
                      onChange={(e) => {
                        setTcSearchQuery(e.target.value);
                        setTcGeneratePage(1);
                      }}
                      onClear={() => {
                        setTcSearchQuery('');
                        setTcGeneratePage(1);
                      }}
                      size="lg"
                    />
                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">Per Page:</span>
                        <select
                          value={tcGeneratePageSize}
                          onChange={(e) => {
                            setTcGeneratePageSize(Number(e.target.value));
                            setTcGeneratePage(1);
                          }}
                          className="bg-transparent text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none cursor-pointer"
                        >
                          <option value={20} className="dark:bg-slate-900">20</option>
                          <option value={50} className="dark:bg-slate-900">50</option>
                          <option value={100} className="dark:bg-slate-900">100</option>
                          <option value={200} className="dark:bg-slate-900">200</option>
                          <option value={100000} className="dark:bg-slate-900">All</option>
                        </select>
                      </div>
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        Total Students: <span className="font-extrabold text-amber-600 dark:text-amber-400">{filteredTcGenerateList.length}</span>
                      </div>
                    </div>
                  </div>

                  {/* Students list */}
                  <div className="w-full flex flex-col overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-2xl max-h-[600px] overflow-y-auto thin-glowing-scrollbar">
                    <table className="w-full text-left border-collapse border border-slate-300 dark:border-slate-700 excel-grid-table">
                      <thead className="sticky top-0 z-10">
                        <tr className="bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-extrabold uppercase tracking-wider">
                          <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Scholar Number</th>
                          <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Student Name</th>
                          <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Father Name</th>
                          <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Class</th>
                          <th className="py-3.5 px-4 text-center border border-slate-300 dark:border-slate-700">TC Status</th>
                          <th className="py-3.5 px-4 text-right border border-slate-300 dark:border-slate-700">Certificate</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {paginatedTcGenerateList.map((student) => {
                          const hasTc = isStudentTcIssued(student);
                          return (
                            <tr key={student.id} className="hover:bg-amber-50/30 dark:hover:bg-slate-800/30 transition-all">
                              <td className="py-3 px-4 font-extrabold text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700">{student.rollNumber || 'N/A'}</td>
                              <td className="py-3 px-4 font-bold text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700">{student.studentName}</td>
                              <td className="py-3 px-4 border border-slate-300 dark:border-slate-700">{student.fatherName}</td>
                              <td className="py-3 px-4 border border-slate-300 dark:border-slate-700">
                                <span className="px-2.5 py-0.5 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border border-amber-100 dark:border-amber-900/50 rounded-full text-[10px] font-extrabold">
                                  {student.className} {student.section && `• ${student.section}`}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-center border border-slate-300 dark:border-slate-700">
                                {hasTc ? (
                                  <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1">
                                    <CheckCircle className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                    TC Issued ({formatDateToDDMMYYYY(student.tcIssueDate) || 'Generated'})
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-full text-[10px] font-bold">Pending</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right border border-slate-300 dark:border-slate-700">
                                <button
                                  onClick={() => handleOpenTcModal(student)}
                                  data-guide="btn-generate-tc"
                                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 shadow-sm transition-all ${
                                    hasTc
                                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                      : 'bg-amber-600 hover:bg-amber-700 text-white'
                                  }`}
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  {hasTc ? 'View / Print TC' : 'Generate TC'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {filteredTcGenerateList.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                              <EmptyLedgerMagnifierVector className="w-20 h-20 mx-auto mb-2 drop-shadow-sm hover:scale-105 transition-transform" />
                              <div className="text-xs text-slate-600 dark:text-slate-300">No active student ledger lines match the search criteria.</div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Controls for TC Generate List */}
                  {tcGenerateTotalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-4 mt-4">
                      <button
                        onClick={() => setTcGeneratePage(Math.max(1, tcGeneratePage - 1))}
                        disabled={tcGeneratePage === 1}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        Previous
                      </button>
                      
                      <span className="text-xs font-bold text-slate-500">
                        Page {tcGeneratePage} of {tcGenerateTotalPages}
                      </span>

                      <button
                        onClick={() => setTcGeneratePage(Math.min(tcGenerateTotalPages, tcGeneratePage + 1))}
                        disabled={tcGeneratePage === tcGenerateTotalPages}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Next
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* TC Sub-tab 2: Generated TC Records List */}
              {tcSubTab === 'issued' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <AnimatedSearchBox
                      className="flex-1 w-full"
                      hindiTranslit
                      placeholder="Search issued TC by name, scholar number, father name..."
                      value={tcSearchQuery}
                      onChange={(e) => {
                        setTcSearchQuery(e.target.value);
                        setTcIssuedPage(1);
                      }}
                      onClear={() => {
                        setTcSearchQuery('');
                        setTcIssuedPage(1);
                      }}
                      size="lg"
                    />
                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">प्रति पृष्ठ:</span>
                        <select
                          value={tcIssuedPageSize}
                          onChange={(e) => {
                            setTcIssuedPageSize(Number(e.target.value));
                            setTcIssuedPage(1);
                          }}
                          className="bg-transparent text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none cursor-pointer"
                        >
                          <option value={20} className="dark:bg-slate-900">20</option>
                          <option value={50} className="dark:bg-slate-900">50</option>
                          <option value={100} className="dark:bg-slate-900">100</option>
                          <option value={200} className="dark:bg-slate-900">200</option>
                          <option value={100000} className="dark:bg-slate-900">सभी (All)</option>
                        </select>
                      </div>
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        Total Issued TCs: <span className="font-extrabold text-emerald-600 dark:text-emerald-400">{filteredTcIssuedList.length}</span>
                      </div>
                    </div>
                  </div>

                  <div className="w-full flex flex-col overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-2xl max-h-[600px] overflow-y-auto thin-glowing-scrollbar">
                    <table className="w-full text-left border-collapse border border-slate-300 dark:border-slate-700 excel-grid-table">
                      <thead className="sticky top-0 z-10">
                        <tr className="bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-extrabold uppercase tracking-wider">
                          <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Scholar / Outward No.</th>
                          <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Student Name</th>
                          <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Father Name</th>
                          <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Class</th>
                          <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">TC Issue Date</th>
                          <th className="py-3.5 px-4 text-right border border-slate-300 dark:border-slate-700">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {paginatedTcIssuedList.map((student) => (
                          <tr
                            key={student.id}
                            id={`tc-row-${student.id}`}
                            data-delete-id={`tc_${student.id}`}
                            className={`hover:bg-emerald-50/30 dark:hover:bg-slate-800/30 transition-all ${
                              student.id && isItemDeleting(`tc_${student.id}`) ? 'opacity-40 pointer-events-none' : ''
                            }`}
                          >
                            <td className="py-3 px-4 font-extrabold text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700">
                              {student.generatedTcDetails?.outwardNo ? `Outward: ${student.generatedTcDetails.outwardNo}` : (student.rollNumber || 'N/A')}
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700">{student.studentName}</td>
                            <td className="py-3 px-4 border border-slate-300 dark:border-slate-700">{student.fatherName}</td>
                            <td className="py-3 px-4 border border-slate-300 dark:border-slate-700">
                              <span className="px-2.5 py-0.5 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50 rounded-full text-[10px] font-extrabold">
                                {student.className} {student.section && `• ${student.section}`}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700">
                              {formatDateToDDMMYYYY(student.tcIssueDate) || formatDateToDDMMYYYY(student.generatedTcDetails?.tcIssueDate) || 'Issued'}
                            </td>
                            <td className="py-3 px-4 text-right border border-slate-300 dark:border-slate-700">
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => handleOpenTcModal(student)}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-bold inline-flex items-center gap-1 shadow-sm transition-all"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                  View / Print TC
                                </button>
                                <button
                                  onClick={(e) => handleRevokeTc(student, (e.currentTarget.closest('tr') as HTMLElement) || document.getElementById(`tc-row-${student.id}`))}
                                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 rounded-xl text-[10px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer"
                                  title="Revoke TC Record"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Revoke
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {filteredTcIssuedList.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                              <EmptyLedgerMagnifierVector className="w-20 h-20 mx-auto mb-2 drop-shadow-sm hover:scale-105 transition-transform" />
                              <div className="text-xs text-slate-600 dark:text-slate-300">No issued TC records found in the ledger register.</div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Controls for TC Issued List */}
                  {tcIssuedTotalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-4 mt-4">
                      <button
                        onClick={() => setTcIssuedPage(Math.max(1, tcIssuedPage - 1))}
                        disabled={tcIssuedPage === 1}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        Previous
                      </button>
                      
                      <span className="text-xs font-bold text-slate-500">
                        Page {tcIssuedPage} of {tcIssuedTotalPages}
                      </span>

                      <button
                        onClick={() => setTcIssuedPage(Math.min(tcIssuedTotalPages, tcIssuedPage + 1))}
                        disabled={tcIssuedPage === tcIssuedTotalPages}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Next
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}

          {/* ==================== B: DIRECTORY LISTING ==================== */}
          {activeTab === 'directory' && (
            <motion.div
              key="directory"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="space-y-6"
            >
              {/* Header Hero Banner for Student Registry */}
              <div className="bg-gradient-to-r from-blue-600 via-sky-600 to-indigo-700 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden flex items-center justify-between">
                <div className="relative z-10 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Student Records Directory
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">Student Registry</h3>
                  <p className="text-white/90 text-xs mt-1 font-medium leading-relaxed">
                    Search, filter, view, edit, and manage comprehensive student enrollment records and academic profiles.
                  </p>
                </div>
                <div className="relative z-10 hidden sm:flex items-center justify-center shrink-0 ml-4">
                  <StudentRegistryVector className="w-24 h-24 drop-shadow-xl" />
                </div>
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>

              {/* Search & Bulk Operations Header */}
              <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm flex flex-col gap-4">
                
                {/* Unified Material 3 Search Box */}
                <AnimatedSearchBox
                  id="registry-search-input"
                  dataGuide="input-search-student"
                  hindiTranslit
                  placeholder="Search instantly by Name, Father's Name, Class, Scholar Number, Samagra, PEN or APAAR ID..."
                  value={searchFilters.query}
                  onChange={(e) => {
                    setSearchFilters({ ...searchFilters, query: e.target.value });
                    setCurrentPage(1);
                  }}
                  onClear={() => {
                    setSearchFilters({ ...searchFilters, query: '' });
                    setCurrentPage(1);
                  }}
                  size="lg"
                />

                {/* Filter Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">
                  <div data-guide="filter-class-dropdown">
                    <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Class</label>
                    <select
                      value={searchFilters.className}
                      onChange={(e) => {
                        setSearchFilters({ ...searchFilters, className: e.target.value });
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold focus:outline-none dark:text-white"
                    >
                      <option value="">All Classes</option>
                      {classes.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Section (वर्ग)</label>
                    <select
                      value={searchFilters.section}
                      onChange={(e) => {
                        setSearchFilters({ ...searchFilters, section: e.target.value });
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold focus:outline-none dark:text-white"
                    >
                      <option value="">All Sections</option>
                      {sections.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Gender (लिंग)</label>
                    <select
                      value={searchFilters.gender}
                      onChange={(e) => {
                        setSearchFilters({ ...searchFilters, gender: e.target.value });
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold focus:outline-none dark:text-white"
                    >
                      <option value="">All Genders</option>
                      {genders.map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Religion (धर्म)</label>
                    <select
                      value={searchFilters.religion || ''}
                      onChange={(e) => {
                        setSearchFilters({ ...searchFilters, religion: e.target.value });
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold focus:outline-none dark:text-white"
                    >
                      <option value="">सभी धर्म (All)</option>
                      <option value="हिन्दु">हिन्दु</option>
                      <option value="इस्लाम">इस्लाम</option>
                      <option value="सीख">सीख</option>
                      <option value="ईसाई">ईसाई</option>
                      <option value="जैन">जैन</option>
                      <option value="अन्य">अन्य</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Caste / Category (जाति / श्रेणी)</label>
                    <select
                      value={searchFilters.caste || ''}
                      onChange={(e) => {
                        setSearchFilters({ ...searchFilters, caste: e.target.value });
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold focus:outline-none dark:text-white cursor-pointer"
                    >
                      <option value="">सभी श्रेणियां / जातियां</option>
                      <option value={HINDI_CATEGORIES.ST}>{HINDI_CATEGORIES.ST}</option>
                      <option value={HINDI_CATEGORIES.SC}>{HINDI_CATEGORIES.SC}</option>
                      <option value={HINDI_CATEGORIES.OBC}>{HINDI_CATEGORIES.OBC}</option>
                      <option value={HINDI_CATEGORIES.GENERAL}>{HINDI_CATEGORIES.GENERAL}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-amber-600 dark:text-amber-400 font-black uppercase mb-1">अपूर्ण/Missing Field</label>
                    <select
                      value={searchFilters.missingField || ''}
                      onChange={(e) => {
                        setSearchFilters({ ...searchFilters, missingField: e.target.value });
                        setCurrentPage(1);
                      }}
                      className="w-full px-3 py-2 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-lg text-xs font-bold focus:outline-none text-amber-900 dark:text-amber-200"
                    >
                      <option value="">सभी रिकॉर्ड्स (All)</option>
                      <option value="caste">जाति मिसिंग (Caste Missing)</option>
                      <option value="subCaste">उपजाति मिसिंग (Subcaste Missing)</option>
                      <option value="religion">धर्म मिसिंग (Religion Missing)</option>
                      <option value="samagraId">समग्र ID मिसिंग</option>
                      <option value="penNumber">PEN मिसिंग</option>
                      <option value="apaarId">APAAR ID मिसिंग</option>
                      <option value="dob">जन्म तिथि मिसिंग</option>
                      <option value="mobile">मोबाइल नंबर मिसिंग</option>
                      <option value="rollNumber">स्कॉलर नंबर मिसिंग</option>
                      <option value="any">कोई भी जानकारी मिसिंग (Any Missing)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">क्रमबद्धता (Sorting)</label>
                    <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300">
                      स्कॉलर क्र. आरोही (Ascending)
                    </div>
                  </div>
                </div>

              </div>

              {/* Database Results Overview */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-500">
                    Filtered Results: {filteredAndSortedList.length} of {totalStudentsCount} total registered
                  </span>
                  {filteredAndSortedList.length > 0 && (
                    <span className="text-[11px] font-semibold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                      (Showing {Math.min((currentPage - 1) * pageSize + 1, filteredAndSortedList.length)} - {Math.min(currentPage * pageSize, filteredAndSortedList.length)})
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  {/* Independent Print for Filtered Student List */}
                  {filteredAndSortedList.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => printDatabaseRegister(filteredAndSortedList, 'STUDENT SEARCH & FILTERED LIST REPORT')}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-extrabold transition-all shadow-xs cursor-pointer"
                        title="Print Filtered Student List"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print List ({filteredAndSortedList.length})</span>
                      </button>
                    </div>
                  )}

                  {/* Bulk Delete */}
                  {selectedStudents.size > 0 && (
                    <button 
                      onClick={handleBulkDelete}
                      className="flex items-center gap-2 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 dark:bg-red-950/20 dark:hover:bg-red-950/40 dark:text-red-400 rounded-lg text-[11px] font-bold tracking-wide"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Wipe Selected ({selectedStudents.size})
                    </button>
                  )}

                  {/* Entries Per Page Dropdown */}
                  <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">प्रति पृष्ठ / Per Page:</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      className="bg-transparent text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none cursor-pointer"
                    >
                      <option value={20} className="dark:bg-slate-900">20 entries</option>
                      <option value={50} className="dark:bg-slate-900">50 entries</option>
                      <option value={100} className="dark:bg-slate-900">100 entries</option>
                      <option value={200} className="dark:bg-slate-900">200 entries</option>
                      <option value={100000} className="dark:bg-slate-900">सभी (All)</option>
                    </select>
                  </div>

                  {/* Toggle view mode (Grid / List) */}
                  <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                    <button 
                      onClick={() => setViewMode('card')} 
                      title="Tile / Grid View"
                      className={`p-1.5 rounded-md ${viewMode === 'card' ? `bg-white dark:bg-slate-700 ${c.text} shadow-sm` : 'text-slate-400'}`}
                    >
                      <Grid className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => setViewMode('table')} 
                      title="List / Table View"
                      className={`p-1.5 rounded-md ${viewMode === 'table' ? `bg-white dark:bg-slate-700 ${c.text} shadow-sm` : 'text-slate-400'}`}
                    >
                      <List className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Listing Content */}
              {paginatedList.length === 0 ? (
                <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 rounded-3xl p-10 sm:p-14 text-center shadow-sm flex flex-col items-center justify-center">
                  <EmptyLedgerMagnifierVector className="w-28 h-28 sm:w-36 sm:h-36 mx-auto mb-3 drop-shadow-md hover:scale-105 transition-transform cursor-pointer" />
                  <h4 className="font-extrabold text-base text-slate-800 dark:text-white">No Registered Students Found</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
                    Try adjusting your search query, selecting different class filters, or register new students into the directory ledger.
                  </p>
                  <a 
                    href={createDeepLinkUrl({ tab: 'add' })}
                    draggable={false}
                    onClick={(e) => handleTabChange('add', e)}
                    className={`mt-5 inline-flex items-center gap-2 ${c.bg} ${c.hoverBg} text-white font-extrabold text-xs px-5 py-2.5 rounded-2xl shadow-md cursor-pointer transition-all active:scale-95 no-underline`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Register First Student</span>
                  </a>
                </div>
              ) : (
                <>
                  {/* CARD CARD CARD VIEW */}
                  {viewMode === 'card' && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {paginatedList.map((student) => (
                        <div 
                          key={student.id} 
                          id={`student-card-${student.id}`}
                          data-delete-id={`student_${student.id}`}
                          className={`surface-3d-interactive bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between transition-all duration-200 ${
                            student.id && isItemDeleting(`student_${student.id}`) ? 'opacity-40 pointer-events-none' : ''
                          }`}
                        >
                          <div>
                            {/* Card Top */}
                            <div className="flex items-start justify-between gap-3 mb-3">
                              <div className="flex items-center gap-3">
                                <div className={`w-10 h-10 rounded-xl ${c.lightBg} ${c.text} flex items-center justify-center font-bold text-sm`}>
                                  {student.studentName[0].toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <h4 className="font-bold text-slate-950 dark:text-white truncate text-xs">{student.studentName}</h4>
                                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                                    {student.className} {student.section && `• Sec ${student.section}`}
                                  </span>
                                </div>
                              </div>
                              
                              {/* Checkbox bulk operation */}
                              <input 
                                type="checkbox"
                                checked={selectedStudents.has(getStudentSelectionToken(student))}
                                onChange={() => handleToggleSelectStudent(student)}
                                className={`w-4 h-4 text-blue-600 border-slate-300 rounded ${c.ring}`}
                              />
                            </div>

                            {/* Details list */}
                            <div className="space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                              <div className="flex justify-between">
                                <span>Father:</span>
                                <span className="font-bold text-slate-800 dark:text-slate-200">{student.fatherName}</span>
                              </div>
                              {student.rollNumber && (
                                <div className="flex justify-between">
                                  <span>Scholar Number:</span>
                                  <span className="font-bold text-slate-800 dark:text-slate-200">{student.rollNumber}</span>
                                </div>
                              )}
                              <div className="flex justify-between items-center">
                                <span>Religion:</span>
                                {student.religion ? (
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">{student.religion}</span>
                                ) : (
                                  <button onClick={() => handleEditStudentWithFocus(student, 'religion')} className="text-[10px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800 font-bold hover:underline">+ Add</button>
                                )}
                              </div>
                              <div className="flex justify-between items-center">
                                <span>Caste / Category:</span>
                                {student.caste ? (
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">{formatCategoryHindi(student.caste)}</span>
                                ) : (
                                  <button onClick={() => handleEditStudentWithFocus(student, 'caste')} className="text-[10px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800 font-bold hover:underline">+ Add</button>
                                )}
                              </div>
                              <div className="flex justify-between items-center">
                                <span>Subcaste:</span>
                                {student.subCaste ? (
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">{student.subCaste}</span>
                                ) : (
                                  <button onClick={() => handleEditStudentWithFocus(student, 'subCaste')} className="text-[10px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800 font-bold hover:underline">+ Add</button>
                                )}
                              </div>
                              {student.samagraId && (
                                <div className="flex justify-between">
                                  <span>Samagra ID:</span>
                                  <span className={`font-mono font-bold ${c.text}`}>{student.samagraId}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Quick Card controls */}
                          <div className="flex border-t border-slate-100 dark:border-slate-800/60 mt-4 pt-3 gap-2">
                            <a 
                              href={createDeepLinkUrl({ tab: 'directory', viewStudentId: student.id })}
                              draggable={false}
                              onClick={(e) => handleViewStudent(student, e)}
                              data-view-student-id={student.id}
                              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-bold cursor-pointer no-underline"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Profile
                            </a>
                            <a 
                              href={createDeepLinkUrl({ tab: 'tc', tcStudentId: student.id })}
                              draggable={false}
                              onClick={(e) => handleOpenTcModal(student, e)}
                              data-tc-student-id={student.id}
                              className="flex items-center justify-center p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/20 dark:hover:bg-amber-950/40 dark:text-amber-400 rounded-lg cursor-pointer no-underline"
                              title="Generate TC & Character Certificate"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </a>
                            <a 
                              href={createDeepLinkUrl({ tab: 'add', editStudentId: student.id })}
                              draggable={false}
                              onClick={(e) => handleEditStudent(student, e)}
                              data-edit-student-id={student.id}
                              data-guide="btn-edit-student"
                              className={`flex items-center justify-center p-1.5 ${c.btnGhost} rounded-lg cursor-pointer no-underline`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </a>
                            <button 
                              onClick={(e) => handleDeleteStudent(student.id!, student.studentName, (e.currentTarget.closest('[data-delete-id]') as HTMLElement) || document.getElementById(`student-card-${student.id}`))}
                              className="flex items-center justify-center p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/20 rounded-lg cursor-pointer"
                              title="Delete Student"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* TABLE VIEW TABLE VIEW TABLE VIEW */}
                  {viewMode === 'table' && (
                    <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
                      <div 
                        className="w-full flex flex-col overflow-x-auto overflow-y-auto max-h-[650px] thin-glowing-scrollbar"
                        onScroll={(e) => setTableScrollTop(e.currentTarget.scrollTop)}
                      >
                        <table className="w-full text-left border-collapse border border-slate-300 dark:border-slate-700 excel-grid-table">
                          <thead>
                            <tr className="bg-slate-100/90 dark:bg-slate-800/80 text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest sticky top-0 z-20 backdrop-blur-md">
                              <th className="p-3 w-10 border border-slate-300 dark:border-slate-700 text-center">
                                <input 
                                  type="checkbox" 
                                  checked={paginatedList.length > 0 && paginatedList.every(s => selectedStudents.has(getStudentSelectionToken(s)))}
                                  onChange={handleSelectAllOnPage}
                                  className="w-4 h-4 text-blue-600 border-slate-300 dark:border-slate-700 rounded-md focus:ring-blue-500 cursor-pointer"
                                />
                              </th>
                              <th className="p-3 w-12 border border-slate-300 dark:border-slate-700 text-center">S.No.</th>
                              <th className="p-3 border border-slate-300 dark:border-slate-700">Scholar Number</th>
                              <th className="p-3 border border-slate-300 dark:border-slate-700">Student Name</th>
                              <th className="p-3 border border-slate-300 dark:border-slate-700">Class</th>
                              <th className="p-3 border border-slate-300 dark:border-slate-700">Father Name</th>
                              <th className="p-3 border border-slate-300 dark:border-slate-700">Religion</th>
                              <th className="p-3 border border-slate-300 dark:border-slate-700">Caste / Category</th>
                              <th className="p-3 border border-slate-300 dark:border-slate-700">Subcaste</th>
                              <th className="p-3 border border-slate-300 dark:border-slate-700">Mobile</th>
                              <th className="p-3 border border-slate-300 dark:border-slate-700">Samagra ID</th>
                              <th className="p-3 text-right border border-slate-300 dark:border-slate-700">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="text-xs font-semibold">
                            {(() => {
                              const VIRTUAL_ROW_HEIGHT = 48;
                              const VIRTUAL_VIEWPORT = 650;
                              const totalRows = paginatedList.length;
                              const startIndex = Math.max(0, Math.floor(tableScrollTop / VIRTUAL_ROW_HEIGHT) - 5);
                              const endIndex = Math.min(totalRows, Math.ceil((tableScrollTop + VIRTUAL_VIEWPORT) / VIRTUAL_ROW_HEIGHT) + 5);
                              const visibleRows = paginatedList.slice(startIndex, endIndex);
                              const paddingTop = startIndex * VIRTUAL_ROW_HEIGHT;
                              const paddingBottom = Math.max(0, (totalRows - endIndex) * VIRTUAL_ROW_HEIGHT);

                              return (
                                <>
                                  {paddingTop > 0 && <tr style={{ height: `${paddingTop}px` }}><td colSpan={12} className="p-0 border-0" /></tr>}
                                  {visibleRows.map((s, sliceIdx) => {
                                    const actualIndex = startIndex + sliceIdx;
                                    const serialNumber = (currentPage - 1) * pageSize + actualIndex + 1;
                                    return (
                                      <tr
                                        key={s.id || `row_${actualIndex}`}
                                        id={`student-row-${s.id}`}
                                        data-student-id={s.id}
                                        data-delete-id={`student_${s.id}`}
                                        className={`data-matrix-row even:bg-teal-50/25 dark:even:bg-teal-950/20 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 transition-colors ${
                                          s.id && isItemDeleting(`student_${s.id}`) ? 'opacity-40 pointer-events-none' : ''
                                        }`}
                                      >
                                        <td className="p-3 border border-slate-300 dark:border-slate-700 text-center">
                                          <input 
                                            type="checkbox"
                                            checked={selectedStudents.has(getStudentSelectionToken(s))}
                                            onChange={() => handleToggleSelectStudent(s)}
                                            className="w-4 h-4 text-blue-600 border-slate-300 dark:border-slate-700 rounded-md focus:ring-blue-500 cursor-pointer"
                                          />
                                        </td>
                                        <td className="p-3 border border-slate-300 dark:border-slate-700 text-center font-bold font-mono text-slate-700 dark:text-slate-300">
                                          {serialNumber}
                                        </td>
                                        <td className="p-3 font-mono font-bold border border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-300">
                                          {s.rollNumber || 'N/A'}
                                        </td>
                                        <td className="p-3 border border-slate-300 dark:border-slate-700">
                                          <a 
                                            href={createDeepLinkUrl({ tab: 'directory', viewStudentId: s.id })}
                                            draggable={false}
                                            onClick={(e) => handleViewStudent(s, e)}
                                            data-view-student-id={s.id}
                                            className="font-extrabold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 text-left cursor-pointer transition-colors no-underline inline-block"
                                          >
                                            {s.studentName}
                                          </a>
                                        </td>
                                        <td className="p-3 font-bold border border-slate-300 dark:border-slate-700">
                                          <span className="px-2.5 py-1 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 rounded-lg text-[11px]">
                                            {s.className} {s.section}
                                          </span>
                                        </td>
                                        <td className="p-3 text-slate-500 border border-slate-300 dark:border-slate-700">{s.fatherName}</td>
                                        <td className="p-3 border border-slate-300 dark:border-slate-700">
                                          {s.religion ? (
                                            <span className="text-slate-800 dark:text-slate-200">{s.religion}</span>
                                          ) : (
                                            <button onClick={() => handleEditStudentWithFocus(s, 'religion')} className="text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded font-bold hover:bg-amber-100 dark:hover:bg-amber-900/60">+ Add</button>
                                          )}
                                        </td>
                                        <td className="p-3 border border-slate-300 dark:border-slate-700">
                                          {s.caste ? (
                                            <span className="text-slate-800 dark:text-slate-200">{formatCategoryHindi(s.caste)}</span>
                                          ) : (
                                            <button onClick={() => handleEditStudentWithFocus(s, 'caste')} className="text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded font-bold hover:bg-amber-100 dark:hover:bg-amber-900/60">+ Add</button>
                                          )}
                                        </td>
                                        <td className="p-3 border border-slate-300 dark:border-slate-700">
                                          {s.subCaste ? (
                                            <span className="text-slate-800 dark:text-slate-200">{s.subCaste}</span>
                                          ) : (
                                            <button onClick={() => handleEditStudentWithFocus(s, 'subCaste')} className="text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded font-bold hover:bg-amber-100 dark:hover:bg-amber-900/60">+ Add</button>
                                          )}
                                        </td>
                                        <td className="p-3 font-mono text-slate-500 border border-slate-300 dark:border-slate-700">{s.mobile || 'N/A'}</td>
                                        <td className="p-3 font-mono text-blue-600 dark:text-blue-400 border border-slate-300 dark:border-slate-700">{s.samagraId || 'N/A'}</td>
                                        <td className="p-3 text-right border border-slate-300 dark:border-slate-700">
                                          <div className="flex items-center justify-end gap-1.5">
                                            <a 
                                              href={createDeepLinkUrl({ tab: 'tc', tcStudentId: s.id })}
                                              draggable={false}
                                              onClick={(e) => handleOpenTcModal(s, e)}
                                              data-tc-student-id={s.id}
                                              className="p-1.5 hover:bg-amber-50 dark:hover:bg-amber-950/20 rounded-lg text-amber-600 dark:text-amber-400 cursor-pointer no-underline inline-flex items-center justify-center"
                                              title="Generate TC & Character Certificate"
                                            >
                                              <FileText className="w-3.5 h-3.5" />
                                            </a>
                                            <a 
                                              href={createDeepLinkUrl({ tab: 'directory', viewStudentId: s.id })}
                                              draggable={false}
                                              onClick={(e) => handleViewStudent(s, e)}
                                              data-view-student-id={s.id}
                                              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white cursor-pointer no-underline inline-flex items-center justify-center"
                                            >
                                              <Eye className="w-3.5 h-3.5" />
                                            </a>
                                            <a 
                                              href={createDeepLinkUrl({ tab: 'add', editStudentId: s.id })}
                                              draggable={false}
                                              onClick={(e) => handleEditStudent(s, e)}
                                              data-edit-student-id={s.id}
                                              className="p-1.5 hover:bg-blue-50 dark:hover:bg-blue-950/20 rounded-lg text-blue-600 dark:text-blue-400 cursor-pointer no-underline inline-flex items-center justify-center"
                                            >
                                              <Edit3 className="w-3.5 h-3.5" />
                                            </a>
                                            <button 
                                              onClick={(e) => handleDeleteStudent(s.id!, s.studentName, (e.currentTarget.closest('tr') as HTMLElement) || document.getElementById(`student-row-${s.id}`))}
                                              className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg text-red-600 dark:text-red-400 cursor-pointer"
                                              title="Delete Student"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                  {paddingBottom > 0 && <tr style={{ height: `${paddingBottom}px` }}><td colSpan={12} className="p-0 border-0" /></tr>}
                                </>
                              );
                            })()}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* PAGINATION CONTROLS */}
                  {totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-4 mt-6">
                      <button
                        onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        Previous
                      </button>
                      
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold text-slate-500">
                          Page {currentPage} of {totalPages}
                        </span>
                        <select
                          value={pageSize}
                          onChange={(e) => {
                            setPageSize(Number(e.target.value));
                            setCurrentPage(1);
                          }}
                          className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-1 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                        >
                          <option value={20}>20 / Page</option>
                          <option value={50}>50 / Page</option>
                          <option value={100}>100 / Page</option>
                          <option value={200}>200 / Page</option>
                          <option value={100000}>All / सब</option>
                        </select>
                      </div>

                      <button
                        onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Next
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </>
              )}

            </motion.div>
          )}

          {/* ==================== C: REGISTER / EDIT FORM ==================== */}
          {activeTab === 'add' && (
            <motion.div
              key="add"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 max-w-4xl mx-auto shadow-sm smooth-transition"
            >
              {/* Header Hero Banner for Register Student */}
              <div className="bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 rounded-2xl p-6 text-white shadow-md relative overflow-hidden flex items-center justify-between mb-6">
                <div className="relative z-10 max-w-xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Admission Portal
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">
                    {editingStudent ? 'Modify Student Registration' : 'New Student Registration'}
                  </h3>
                  <p className="text-white/90 text-xs mt-1 font-medium leading-relaxed">
                    Enter student personal details, parent info, class, scholar number, and identity numbers.
                  </p>
                </div>
                <div className="relative z-10 flex items-center gap-4 shrink-0">
                  <RegisterStudentVector className="w-20 h-20 drop-shadow-xl hidden sm:block" />
                  <button 
                    type="button"
                    onClick={handleCancelForm}
                    className="p-2.5 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-md transition-all cursor-pointer"
                    title="Close Form"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="absolute top-0 right-0 w-72 h-72 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>

              <form onSubmit={handleSaveStudent} className="space-y-6">
                
                {/* CONTINUOUS 19-FIELD CHRONOLOGICAL SEQUENCE CONTRACT */}
                {/* 1.rollNumber, 2.samagraId, 3.apaarId, 4.penNumber, 5.studentName, 6.dob, 7.religion, 8.caste, 9.subCaste, 10.fatherName, 11.motherName, 12.mobile, 13.admissionDate, 14.tcIssueDate, 15.className, 16.lastClassStudy, 17.lastClassYear, 18.lastClassResult, 19.remarks */}
                <div>
                  <h4 className={`text-[10px] font-bold uppercase tracking-widest ${c.text} mb-3`}>
                    Student Information • विद्यार्थी पंजीयन विवरण (Chronological 19-Field Order)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {/* 1. Scholar / Roll No */}
                    <RenderFieldInput
                      label="1. Scholar / Roll No (दाखिल खारिज क्रमांक)"
                      field={{ value: formFields.rollNumber || '' }}
                      onChange={(val) => {
                        setFormFields(prev => ({ ...prev, rollNumber: val }));
                        const cleanTarget = cleanIdValue(val);
                        const isDup = cleanTarget !== '' && (allStudents || []).some(s => 
                          s &&
                          !s.isDeleted && 
                          !isGhostOrDummyStudentRecord(s) &&
                          s.id !== editingStudent?.id && 
                          cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo) === cleanTarget
                        );
                        setDuplicateWarnings(prev => ({ ...prev, rollNumber: isDup }));
                      }}
                      placeholder="e.g. S-101"
                      showConfidenceBadge={false}
                      duplicateAlert={duplicateWarnings.rollNumber ? 'Warning: Scholar / Roll No duplicate (स्कॉलर नंबर पहले से मौजूद है).' : undefined}
                    />

                    {/* 2. Samagra ID */}
                    <RenderFieldInput
                      dataGuide="input-samagra-id"
                      label="2. Samagra ID (समग्र आईडी - 9 digits)"
                      field={{ value: formFields.samagraId || '' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, samagraId: val }))}
                      placeholder="000 000 000"
                      maxLength={11}
                      showConfidenceBadge={false}
                    />

                    {/* 3. APAAR ID (Strictly 12-digits / 14-chars with visual spaces) */}
                    <RenderFieldInput
                      label="3. APAAR ID (अपार आईडी - 12 digits)"
                      field={{ value: formFields.apaarId || '' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, apaarId: val }))}
                      placeholder="0000 0000 0000"
                      maxLength={14}
                      showConfidenceBadge={false}
                    />

                    {/* 4. PEN Number */}
                    <RenderFieldInput
                      label="4. PEN Number (पेन नंबर - 11 characters)"
                      field={{ value: formFields.penNumber || '' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, penNumber: val }))}
                      placeholder="0000 0000 000"
                      maxLength={13}
                      showConfidenceBadge={false}
                    />

                    {/* 5. Student Name (Direct Phonetic Hindi Input) */}
                    <RenderFieldInput
                      dataGuide="input-student-name"
                      id="studentName"
                      label="5. Student Name * (विद्यार्थी का नाम)"
                      field={{ value: formFields.studentName || '' }}
                      onChange={(val) => {
                        setFormFields(prev => ({ ...prev, studentName: val }));
                        if (formErrors.studentName) {
                          setFormErrors(prev => {
                            const next = { ...prev };
                            delete next.studentName;
                            return next;
                          });
                        }
                      }}
                      isHindi={true}
                      placeholder="e.g. Ram"
                      showConfidenceBadge={false}
                      error={formErrors.studentName}
                    />

                    {/* 6. Date of Birth */}
                    <RenderFieldInput
                      label="6. Date of Birth (जन्म तिथि)"
                      field={{ value: formFields.dob || '' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, dob: val }))}
                      placeholder="DD-MM-YYYY"
                      showConfidenceBadge={false}
                      error={formErrors.dob}
                    />

                    {/* 7. Gender */}
                    <RenderFieldInput
                      label="7. Gender (लिंग)"
                      field={{ value: formFields.gender || 'Male' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, gender: val }))}
                      type="select"
                      options={genders || GENDER_DROPDOWN_OPTIONS}
                      showConfidenceBadge={false}
                    />

                    {/* 8. Religion */}
                    <RenderFieldInput
                      label="8. Religion (धर्म)"
                      field={{ value: formFields.religion || 'हिन्दू' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, religion: val }))}
                      type="select"
                      options={RELIGION_DROPDOWN_OPTIONS}
                      showConfidenceBadge={false}
                    />

                    {/* 9. Caste / Category */}
                    <RenderFieldInput
                      label="9. Caste / Category (जाति / श्रेणी)"
                      field={{ value: formFields.caste || 'अनुसूचित जनजाति' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, caste: val }))}
                      type="select"
                      options={CASTE_CATEGORY_OPTIONS}
                      showConfidenceBadge={false}
                    />

                    {/* 10. Subcaste */}
                    <RenderFieldInput
                      id="subCaste"
                      label="10. Subcaste (उपजाति)"
                      field={{ value: formFields.subCaste || '' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, subCaste: val }))}
                      type="autocomplete"
                      dynamicOptions={COMMON_SUBCASTES as unknown as string[]}
                      isHindi={true}
                      placeholder="जैसे भील, भिलाला, राजपूत..."
                      showConfidenceBadge={false}
                    />

                    {/* 11. Father / Guardian Name */}
                    <RenderFieldInput
                      id="fatherName"
                      label="11. Father / Guardian Name * (पिता का नाम)"
                      field={{ value: formFields.fatherName || '' }}
                      onChange={(val) => {
                        setFormFields(prev => ({ ...prev, fatherName: val }));
                        if (formErrors.fatherName) {
                          setFormErrors(prev => {
                            const next = { ...prev };
                            delete next.fatherName;
                            return next;
                          });
                        }
                      }}
                      isHindi={true}
                      placeholder="e.g. Dashrath"
                      showConfidenceBadge={false}
                      error={formErrors.fatherName}
                    />

                    {/* 12. Mother's Name */}
                    <RenderFieldInput
                      id="motherName"
                      label="12. Mother's Name * (माता का नाम)"
                      field={{ value: formFields.motherName || '' }}
                      onChange={(val) => {
                        setFormFields(prev => ({ ...prev, motherName: val }));
                        if (formErrors.motherName) {
                          setFormErrors(prev => {
                            const next = { ...prev };
                            delete next.motherName;
                            return next;
                          });
                        }
                      }}
                      isHindi={true}
                      placeholder="e.g. Kaushalya"
                      showConfidenceBadge={false}
                      error={formErrors.motherName}
                    />

                    {/* 13. Mobile Number */}
                    <RenderFieldInput
                      label="13. Mobile Number (मोबाइल नंबर)"
                      field={{ value: formFields.mobile || '' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, mobile: val.replace(/\D/g, '').slice(0, 10) }))}
                      placeholder="9876543210"
                      maxLength={10}
                      showConfidenceBadge={false}
                    />

                    {/* 14. Admission Date */}
                    <RenderFieldInput
                      label="14. Admission Date (प्रवेश तिथि)"
                      field={{ value: formFields.admissionDate || '' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, admissionDate: val }))}
                      placeholder="DD-MM-YYYY"
                      showConfidenceBadge={false}
                      error={formErrors.admissionDate}
                    />

                    {/* 15. TC Issue Date */}
                    <RenderFieldInput
                      label="15. TC Issue Date (टी.सी. जारी दिनांक)"
                      field={{ value: formFields.tcIssueDate || '' }}
                      onChange={(val) => {
                        setFormFields(prev => {
                          const next = { ...prev, tcIssueDate: val };
                          if (val && !prev.lastClassYear) {
                            const derived = deriveLastClassYear(val);
                            if (derived) next.lastClassYear = derived;
                          }
                          return next;
                        });
                      }}
                      placeholder="DD-MM-YYYY"
                      showConfidenceBadge={false}
                      error={formErrors.tcIssueDate}
                    />

                    {/* 16. Admission Class */}
                    <RenderFieldInput
                      dataGuide="select-class-name"
                      label="16. Admission Class * (प्रवेश कक्षा)"
                      field={{ value: formFields.className || '6 वीं' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, className: val }))}
                      type="select"
                      options={classes || CLASS_DROPDOWN_OPTIONS}
                      showConfidenceBadge={false}
                    />

                    {/* 17. Section */}
                    <RenderFieldInput
                      label="17. Section (वर्ग)"
                      field={{ value: formFields.section || 'A' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, section: val }))}
                      type="select"
                      options={sections || SECTION_DROPDOWN_OPTIONS}
                      showConfidenceBadge={false}
                    />

                    {/* 18. Last Class Studied */}
                    <RenderFieldInput
                      label="18. Last Class Studied (पूर्व अध्ययनरत कक्षा)"
                      field={{ value: formFields.lastClassStudy || '' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, lastClassStudy: val }))}
                      type="select"
                      options={classes || CLASS_DROPDOWN_OPTIONS}
                      showConfidenceBadge={false}
                    />

                    {/* 19. Last Class Year */}
                    <RenderFieldInput
                      label="19. Last Class Year (पिछली कक्षा का वर्ष)"
                      field={{ value: formFields.lastClassYear || '' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, lastClassYear: val }))}
                      placeholder="जैसे 2024-2025"
                      showConfidenceBadge={false}
                    />

                    {/* 20. Last Class Result */}
                    <RenderFieldInput
                      id="lastClassResult"
                      label="20. Last Class Result (पिछली कक्षा का परिणाम)"
                      field={{ value: formFields.lastClassResult || 'उत्तीर्ण (Passed)' }}
                      onChange={(val) => setFormFields(prev => ({ ...prev, lastClassResult: val }))}
                      type="select"
                      options={LAST_CLASS_RESULT_OPTIONS}
                      showConfidenceBadge={false}
                    />

                    {/* 21. Remarks */}
                    <div className="md:col-span-2">
                      <RenderFieldInput
                        label="21. Remarks (विशेष टीप / टिप्पणी)"
                        field={{ value: formFields.remarks || '' }}
                        onChange={(val) => setFormFields(prev => ({ ...prev, remarks: val }))}
                        isHindi={true}
                        placeholder="विशेष टीप अथवा टिप्पणी दर्ज करें"
                        showConfidenceBadge={false}
                      />
                    </div>
                  </div>
                </div>

                {/* Form Controls */}
                <div className="flex border-t border-slate-100 dark:border-slate-800/60 pt-5 gap-3 justify-end">
                  <button 
                    type="button" 
                    onClick={handleCancelForm}
                    className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white rounded-xl text-xs font-bold transition-all"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    data-guide="btn-save-student"
                    className={`px-6 py-2.5 ${c.bg} ${c.hoverBg} text-white rounded-xl text-xs font-bold transition-all`}
                  >
                    {editingStudent ? 'Save Profile' : 'Register Profile'}
                  </button>
                </div>

              </form>
            </motion.div>
          )}

          {/* ==================== D: SHEET / EXCEL IMPORT ==================== */}
          {activeTab === 'import' && (
            <motion.div
              key="import"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="space-y-6"
            >
              {/* Header Hero Banner for Excel & CSV Hub */}
              <div className="bg-gradient-to-r from-teal-600 via-emerald-600 to-cyan-700 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden flex items-center justify-between">
                <div className="relative z-10 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Data Import & Export Center
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">Excel & CSV Hub</h3>
                  <p className="text-white/90 text-xs mt-1 font-medium leading-relaxed">
                    Bulk import student lists from spreadsheets or export complete database backups to Excel/CSV format.
                  </p>
                </div>
                <div className="relative z-10 hidden sm:flex items-center justify-center shrink-0 ml-4">
                  <ExcelStreamingDatabaseVector className="w-28 h-28 drop-shadow-xl" />
                </div>
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>
              
              {isImporting ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center max-w-xl mx-auto shadow-sm">
                  <RefreshCw className="w-10 h-10 text-blue-600 animate-spin mx-auto mb-4" />
                  <h4 className="font-bold text-slate-800 dark:text-white text-base">{processLabel}</h4>
                  <FlightProgressBar
                    percent={importProgress * 100}
                    size="md"
                    barClassName="bg-blue-600"
                    trackClassName="bg-slate-100 dark:bg-slate-800"
                    transitionDurationMs={350}
                    className="mt-4"
                    ariaLabel="Bulk import progress"
                  />
                  <span className="text-[10px] font-bold text-slate-400 mt-2 block">{(importProgress * 100).toFixed(0)}% Completed</span>
                </div>
              ) : importSummary ? (
                /* Import Complete summary dialog */
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 max-w-2xl mx-auto shadow-sm">
                  <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
                    <div className="p-2 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 rounded-full">
                      <CheckCircle className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-base text-slate-900 dark:text-white">Import Session Complete</h3>
                      <p className="text-[10px] text-slate-400 font-semibold">{importSummary.fileName}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 text-center my-6">
                    <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 font-bold uppercase">Processed</span>
                      <h4 className="text-2xl font-extrabold mt-1">{importSummary.totalParsed}</h4>
                    </div>
                    <div className="bg-emerald-50/50 dark:bg-emerald-950/10 p-4 rounded-2xl border border-emerald-100/40">
                      <span className="text-[10px] text-emerald-600 font-bold uppercase">Imported</span>
                      <h4 className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1">{importSummary.totalImported}</h4>
                    </div>
                    <div className="bg-rose-50/50 dark:bg-rose-950/10 p-4 rounded-2xl border border-rose-100/40">
                      <span className="text-[10px] text-rose-600 font-bold uppercase">Skipped</span>
                      <h4 className="text-2xl font-extrabold text-rose-700 dark:text-rose-400 mt-1">{importSummary.totalSkipped}</h4>
                    </div>
                  </div>

                  {importSummary.skippedDuplicates.length > 0 && (
                    <div className="mb-6 p-4 bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-400 rounded-2xl border border-amber-100/40">
                      <h5 className="text-[11px] font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Duplicate records skipped:
                      </h5>
                      <ul className="list-disc pl-4 space-y-1 text-xs">
                        {importSummary.skippedDuplicates.map((name, idx) => (
                          <li key={idx} className="font-semibold">{name}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex justify-between items-center pt-4 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl flex items-center gap-1.5 border border-slate-200 dark:border-slate-700"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Summary Report
                    </button>
                    <button 
                      onClick={handleResetImportState}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl"
                    >
                      Import Another Spreadsheet
                    </button>
                  </div>
                </div>
              ) : fileHeaders.length === 0 ? (
                <div className="space-y-6">
                  {/* Dominant Centered Vector Showcase Card for Excel & CSV Hub */}
                  <div className="bg-gradient-to-b from-emerald-50/70 via-teal-50/40 to-white dark:from-emerald-950/25 dark:via-slate-900/40 dark:to-slate-900 border-2 border-emerald-200/90 dark:border-emerald-800/80 rounded-3xl p-8 sm:p-10 text-center flex flex-col items-center justify-center relative overflow-hidden shadow-sm">
                    <ExcelStreamingDatabaseVector className="w-36 h-36 sm:w-44 sm:h-44 mx-auto mb-3 drop-shadow-xl" />
                    <h4 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                      Spreadsheet &amp; Database Continuous Sync Pipeline
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto mt-1.5 leading-relaxed font-medium">
                      Stream bulk student records between portable spreadsheets and your immutable offline database cylinder with automatic header reconciliation.
                    </p>

                    {/* Integrated Trigger Pills with Bold Directional Arrows Inside Asset Borders */}
                    <div className="flex flex-wrap items-center justify-center gap-3.5 mt-5">
                      <label className="inline-flex items-center gap-2.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-2xl shadow-sm border-2 border-emerald-400 dark:border-emerald-500 cursor-pointer transition-all hover:scale-[1.02] active:scale-95 group">
                        <span className="w-6 h-6 rounded-lg bg-emerald-700 border-2 border-emerald-300 flex items-center justify-center shrink-0 shadow-xs">
                          <Upload className="w-3.5 h-3.5 text-white stroke-[3]" />
                        </span>
                        <span>Select Spreadsheet to Import</span>
                        <input 
                          type="file" 
                          accept=".csv,.xlsx,.xls"
                          onChange={handleImportFileSelect}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => handleExportData('xlsx', 'all')}
                        className="inline-flex items-center gap-2.5 px-5 py-2.5 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 text-emerald-800 dark:text-emerald-300 font-black text-xs rounded-2xl shadow-sm border-2 border-emerald-500/80 dark:border-emerald-600 cursor-pointer transition-all hover:scale-[1.02] active:scale-95 group"
                      >
                        <span className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-950 border-2 border-emerald-500 flex items-center justify-center shrink-0 shadow-xs">
                          <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 stroke-[3]" />
                        </span>
                        <span>Export Full Database (.xlsx)</span>
                      </button>
                    </div>
                  </div>

                  {/* 1. UPLOAD FILE CARD & EXPORT HUB GRID */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-sm flex flex-col justify-between">
                      <div>
                        <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                          <FileUp className="w-5 h-5 text-emerald-600" />
                          Spreadsheet Importer Center
                        </h3>
                        <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                          Bulk load student spreadsheets seamlessly. Supports CSV, XLSX and XLS spreadsheets parsed directly in your offline browser sandbox.
                        </p>

                        <div className="mt-6 border-2 border-dashed border-emerald-300 dark:border-emerald-800 rounded-2xl p-6 text-center hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 transition-all relative">
                          <input 
                            type="file" 
                            ref={fileInputRef}
                            accept=".csv,.xlsx,.xls"
                            onChange={handleImportFileSelect}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                          <ExcelStreamingDatabaseVector className="w-16 h-16 mx-auto mb-3 drop-shadow-sm" />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">Click to upload or drag file</span>
                          <span className="text-[10px] text-slate-400 block mt-1">Accepts CSV, XLSX or XLS sheets</span>
                        </div>

                        <div className="mt-3 text-center">
                          <button
                            type="button"
                            onClick={handleDownloadTemplate}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-400 font-bold text-[11px] rounded-xl border-2 border-emerald-300 dark:border-emerald-800 cursor-pointer transition-all shadow-xs"
                          >
                            <span className="w-4 h-4 rounded-md border border-emerald-500 bg-white dark:bg-emerald-900 flex items-center justify-center shrink-0">
                              <Download className="w-2.5 h-2.5 text-emerald-700 dark:text-emerald-300 stroke-[3]" />
                            </span>
                            Download Complete Excel Template
                          </button>
                        </div>
                      </div>
                      
                      <div className="text-[11px] text-slate-400 leading-normal mt-6 p-4 bg-slate-50 dark:bg-slate-800/30 rounded-2xl border border-slate-100 dark:border-slate-800/60 font-semibold">
                        • Fields studentName, className, fatherName, and motherName are mandatory.<br />
                        • Other fields like mobile, Scholar number, Samagra ID, TC dates will auto-map if matching columns exist.
                      </div>
                    </div>

                    {/* EXPORTS CARD */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-sm flex flex-col justify-between">
                      <div>
                        <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                          <Download className="w-5 h-5 text-indigo-600" />
                          Offline Export hub
                        </h3>
                        <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                          Generate and download beautiful database summaries, official PDF class registers, or portable sheets completely offline.
                        </p>

                        <div className="mt-6 space-y-3">
                          <button 
                            onClick={() => handleExportData('xlsx', 'all')}
                            className="w-full flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-100 dark:border-slate-800 rounded-xl text-left transition-all group"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl border-2 border-emerald-400 dark:border-emerald-600 flex items-center justify-center bg-emerald-50 dark:bg-emerald-950/50 shrink-0">
                                <ExportExcelVector className="w-7 h-7 group-hover:scale-105 transition-transform" />
                              </div>
                              <div>
                                <span className="text-xs font-bold text-slate-800 dark:text-white block">Export Excel Spreadsheet</span>
                                <span className="text-[10px] text-slate-400 mt-0.5">Saves all records as an offline .xlsx workbook</span>
                              </div>
                            </div>
                            <span className="w-6 h-6 rounded-lg border-2 border-emerald-400 flex items-center justify-center bg-white dark:bg-slate-900 shrink-0 group-hover:bg-emerald-600 transition-colors">
                              <Download className="w-3 h-3 text-emerald-600 group-hover:text-white stroke-[2.5]" />
                            </span>
                          </button>

                          <button 
                            onClick={() => handleExportData('csv', 'all')}
                            className="w-full flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-100 dark:border-slate-800 rounded-xl text-left transition-all group"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl border-2 border-cyan-400 dark:border-cyan-600 flex items-center justify-center bg-cyan-50 dark:bg-cyan-950/50 shrink-0">
                                <ExportCsvVector className="w-7 h-7 group-hover:scale-105 transition-transform" />
                              </div>
                              <div>
                                <span className="text-xs font-bold text-slate-800 dark:text-white block">Export CSV File</span>
                                <span className="text-[10px] text-slate-400 mt-0.5">Standard portable comma-delimited export</span>
                              </div>
                            </div>
                            <span className="w-6 h-6 rounded-lg border-2 border-cyan-400 flex items-center justify-center bg-white dark:bg-slate-900 shrink-0 group-hover:bg-cyan-600 transition-colors">
                              <Download className="w-3 h-3 text-cyan-600 group-hover:text-white stroke-[2.5]" />
                            </span>
                          </button>

                          <button 
                            onClick={() => handleExportData('pdf', 'all')}
                            className="w-full flex items-center justify-between p-3.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/20 dark:hover:bg-blue-950/40 border border-blue-100 dark:border-blue-900 rounded-xl text-left transition-all group"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl border-2 border-blue-400 dark:border-blue-600 flex items-center justify-center bg-white dark:bg-blue-950/50 shrink-0">
                                <PrintRegisterVector className="w-7 h-7 group-hover:scale-105 transition-transform" />
                              </div>
                              <div>
                                <span className="text-xs font-bold text-blue-700 dark:text-blue-400 block">Print Database Register (PDF)</span>
                                <span className="text-[10px] text-blue-400 mt-0.5">Generates clean multi-page register grid</span>
                              </div>
                            </div>
                            <span className="w-6 h-6 rounded-lg border-2 border-blue-400 flex items-center justify-center bg-white dark:bg-slate-900 shrink-0 group-hover:bg-blue-600 transition-colors">
                              <Printer className="w-3 h-3 text-blue-600 group-hover:text-white stroke-[2.5]" />
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* 2. HEADER COLUMN MAPPING DIALOG PANEL */
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-2xl mx-auto shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
                    <div>
                      <h3 className="font-extrabold text-base text-slate-900 dark:text-white">Excel Column Mapping</h3>
                      <p className="text-[10px] text-slate-400 font-semibold uppercase mt-0.5">Configure target field headers</p>
                    </div>
                    <button onClick={handleResetImportState} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full">
                      <X className="w-4 h-4 text-slate-400" />
                    </button>
                  </div>

                  <div className="my-4 p-4 bg-slate-50 dark:bg-slate-800/40 rounded-2xl text-xs space-y-1 text-slate-500 font-semibold border border-slate-100 dark:border-slate-800">
                    <div>File: <span className="text-slate-850 dark:text-white font-bold">{importFile?.name}</span></div>
                    <div>Parsed Rows: <span className="text-blue-600 dark:text-blue-400 font-bold">{parsedRows.length} students</span></div>
                  </div>

                  {/* Mapping Fields */}
                  <div className="space-y-3.5 max-h-96 overflow-y-auto pr-2 thin-glowing-scrollbar">
                    {studentFieldsList.map(f => {
                      return (
                        <div key={f.key} className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-50 dark:border-slate-800/40">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {f.label} {f.required && <span className="text-red-500">*</span>}
                          </span>
                          <select
                            value={columnMappings[f.key] || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '') {
                                const copy = { ...columnMappings };
                                delete copy[f.key];
                                setColumnMappings(copy);
                              } else {
                                setColumnMappings({ ...columnMappings, [f.key]: val });
                              }
                            }}
                            className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold focus:outline-none dark:text-white"
                          >
                            <option value="">[Do not import]</option>
                            {fileHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                          </select>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-4">
                        <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="radio"
                            name="importMode"
                            value="merge"
                            checked={importMode === 'merge'}
                            onChange={() => setImportMode('merge')}
                            className="text-blue-600 focus:ring-blue-500"
                          />
                          Merge with Active Records
                        </label>
                        <label className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 cursor-pointer">
                          <input
                            type="radio"
                            name="importMode"
                            value="replace"
                            checked={importMode === 'replace'}
                            onChange={() => setImportMode('replace')}
                            className="text-amber-600 focus:ring-amber-500"
                          />
                          Replace Database Completely
                        </label>
                      </div>

                      {importMode === 'merge' && (
                        <div className="flex items-center gap-2">
                          <input 
                            type="checkbox" 
                            id="skipDups" 
                            checked={skipDuplicates}
                            onChange={(e) => setSkipDuplicates(e.target.checked)}
                            className="w-4 h-4 text-blue-600 rounded border-slate-300"
                          />
                          <label htmlFor="skipDups" className="text-[11px] text-slate-500 font-semibold select-none cursor-pointer">
                            Skip Duplicate Identifier Fields
                          </label>
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2 justify-end">
                      <button 
                        onClick={handleResetImportState}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-bold rounded-xl"
                      >
                        Cancel
                      </button>
                      <button 
                        onClick={handleExecuteImport}
                        className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl"
                      >
                        Import File Now
                      </button>
                    </div>
                  </div>
                </div>
              )}

            </motion.div>
          )}

          {/* ==================== AI REGISTER OCR SCAN ==================== */}
          {activeTab === 'ocr' && (
            <motion.div
              key="ocr"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="space-y-6"
            >
              <AIRegisterOcrScan
                existingStudents={allStudents}
                onSuccess={() => {
                  loadDatabase();
                  setActiveTab('directory');
                }}
                triggerNotification={triggerNotification}
                colorScheme={c}
                colorPreset={c}
              />
            </motion.div>
          )}

          {/* ==================== E: BACKUP & RESTORE ==================== */}
          {activeTab === 'backup' && (
            <motion.div
              key="backup"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="space-y-6"
            >
              {/* Header Hero Banner for Backup & Restore */}
              <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-yellow-600 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden flex items-center justify-between">
                <div className="relative z-10 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Database Protection & Recovery
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">Backup & Restore</h3>
                  <p className="text-white/90 text-xs mt-1 font-medium leading-relaxed">
                    Manage Google Drive cloud backups, local snapshot exports, database health diagnostics, and system recovery.
                  </p>
                </div>
                <div className="relative z-10 hidden sm:flex items-center justify-center shrink-0 ml-4">
                  <BackupRestoreVector className="w-24 h-24 drop-shadow-xl" />
                </div>
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>

              {/* Backup Sub-menu Navigation Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
                {[
                  { id: 'cloud', label: 'Cloud Sync Settings', icon: CloudDriveSyncVector },
                  { id: 'local', label: 'Local Database Engine', icon: BackupRestoreVector },
                  { id: 'diagnostics', label: 'System Diagnostics', icon: DatabaseHealthShieldVector },
                ].map((sub) => {
                  const Icon = sub.icon;
                  const isSel = backupSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      onClick={() => setBackupSubTab(sub.id as any)}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border ${
                        isSel
                          ? 'bg-amber-600 text-white border-amber-500 shadow-md shadow-amber-500/20'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Submodule Panel 1: Cloud Sync Settings */}
              {backupSubTab === 'cloud' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  <CloudBackupManager 
                    currentUserEmail={currentUser?.email || 'skjoshi93@gmail.com'}
                    studentsList={allStudents}
                    onNotification={triggerNotification} 
                    onDataRestored={loadDatabase} 
                  />
                </div>
              )}

              {/* Submodule Panel 2: Local Database Engine */}
              {backupSubTab === 'local' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Manual Trigger Buttons */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Export Backup Card */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2 mb-2">
                            <Download className="w-4 h-4 text-blue-600" />
                            Generate manual Backup
                          </h3>
                          <p className="text-xs text-slate-500 leading-relaxed mb-4">
                            Dumps your entire local database maps, registered student tables, classes distribution, and custom logs into a secure, portable offline `.json` backup file.
                          </p>
                        </div>
                        <BackupVector className="w-16 h-16 flex-shrink-0" />
                      </div>
                      <button 
                        onClick={handleCreateBackup}
                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        Download Backup File (JSON)
                      </button>
                    </div>

                    {/* Import/Restore Card */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2 mb-2">
                            <Upload className="w-4 h-4 text-emerald-600" />
                            Restore From JSON
                          </h3>
                          <p className="text-xs text-slate-500 leading-relaxed mb-4">
                            Uploading an authorized `.json` backup database dump will format your active local session tables, write all backed up profiles, and compile matching indexes.
                          </p>
                        </div>
                        <RestoreVector className="w-16 h-16 flex-shrink-0" />
                      </div>
                      <label className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer text-center">
                        <Upload className="w-4 h-4" />
                        Upload & Restore Backup
                        <input 
                          type="file" 
                          accept=".json"
                          onChange={handleRestoreBackupFile}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Automatic Backup Listing History - Single Auto-Updated Backup File */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold uppercase tracking-widest text-slate-400">Model School Dhar (ऑटो-अपडेटेड मास्टर बैकअप फाइल)</h4>
                        <span className="px-2.5 py-0.5 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 rounded-full text-[9.5px] font-extrabold tracking-wide">SINGLE AUTO-OVERWRITE ACTIVE</span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-400 mb-5">
                      अलग-अलग बैकअप फाइलों का अंबार लगाने के बजाय केवल एक प्राथमिक मास्टर बैकअप फाइल (<code className="font-mono text-blue-600 dark:text-blue-400 font-bold">Model_School_Dhar.json</code>) को ऑटो-अपडेट किया जाता है।
                    </p>

                    {backups.length === 0 ? (
                      <div className="text-center py-8 text-slate-400 text-xs font-semibold border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-2xl">
                        कोई मास्टर बैकअप snapshot उपलब्ध नहीं है। डेटा प्रविष्टि करें या "Download Backup File (JSON)" बटन पर क्लिक करें।
                      </div>
                    ) : (
                      (() => {
                        const bk = backups[0];
                        const payloadSize = bk.payload ? bk.payload.length : 0;
                        const formattedSize = payloadSize >= 1048576 
                          ? (payloadSize / 1048576).toFixed(2) + ' MB' 
                          : (payloadSize / 1024).toFixed(1) + ' KB';
                        const lastUpdatedStr = new Date(bk.timestamp).toLocaleString();

                        return (
                          <div 
                            id={`backup-card-${bk.id}`}
                            data-delete-id={`backup_${bk.id}`}
                            className={`bg-slate-50 dark:bg-slate-850 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-4 ${
                              bk.id && isItemDeleting(`backup_${bk.id}`) ? 'opacity-40 pointer-events-none' : ''
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-4">
                              <div className="flex items-center gap-3">
                                <BackupVector className="w-11 h-11 shrink-0" />
                                <div>
                                  <h5 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                                    <span>Model_School_Dhar.json</span>
                                    <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 text-[10px] rounded-md font-bold uppercase">Master Backup</span>
                                  </h5>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    प्राथमिक मास्टर डेटाबेस बैकअप (Model School Dhar)
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <button 
                                  onClick={() => handleRestoreFromSnapshot(bk.id!, bk.type)}
                                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow-xs"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  Restore Database
                                </button>
                                <button 
                                  onClick={handleCreateBackup}
                                  className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow-xs"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Download File
                                </button>
                                <button 
                                  onClick={(e) => handleDeleteBackup(bk.id!, (e.currentTarget.closest('[data-delete-id]') as HTMLElement) || document.getElementById(`backup-card-${bk.id}`))}
                                  className="flex items-center gap-1.5 px-3 py-2 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 rounded-xl text-xs font-bold cursor-pointer transition-all"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Delete
                                </button>
                              </div>
                            </div>

                            {/* Backup Details Grid */}
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-slate-200/60 dark:border-slate-800">
                              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800/80">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">File Name</span>
                                <span className="text-xs font-mono font-extrabold text-slate-800 dark:text-slate-200 truncate block mt-0.5">Model_School_Dhar.json</span>
                              </div>
                              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800/80">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Last Updated Date & Time</span>
                                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 block mt-0.5">{lastUpdatedStr}</span>
                              </div>
                              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800/80">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Backup File Size</span>
                                <span className="text-xs font-mono font-extrabold text-slate-800 dark:text-slate-200 block mt-0.5">{formattedSize}</span>
                              </div>
                              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800/80">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Student Records</span>
                                <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 block mt-0.5">{bk.recordCount} Records Included</span>
                              </div>
                            </div>
                          </div>
                        );
                      })()
                    )}
                  </div>
                </div>
              )}

              {/* Submodule Panel 3: System Diagnostics */}
              {backupSubTab === 'diagnostics' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  <DatabaseHealthPanel 
                    allStudents={allStudents}
                    registers={registers}
                    backups={backups}
                    currentUserEmail={currentUser?.email || 'skjoshi93@gmail.com'}
                    lastSyncTimestamp={lastSyncTimestamp}
                    integrityStatus={integrityStatus}
                    onRunIntegrityCheck={handleRunIntegrityVerification}
                    onRefresh={loadDatabase}
                  />
                </div>
              )}

            </motion.div>
          )}

          {/* ==================== E2: USER MANAGEMENT (ADMIN & PERMISSIONS) ==================== */}
          {activeTab === 'users' && (
            <motion.div
              key="users"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="space-y-6"
            >
              {/* Header Hero Banner for Users & Permissions */}
              <div className="bg-gradient-to-r from-slate-800 via-indigo-900 to-violet-900 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden flex items-center justify-between">
                <div className="relative z-10 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Security & Access Control
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">Users & Permissions</h3>
                  <p className="text-white/90 text-xs mt-1 font-medium leading-relaxed">
                    Manage system users, update passwords, assign operational permissions, and monitor access credentials.
                  </p>
                </div>
                <div className="relative z-10 flex items-center gap-4 shrink-0">
                  <SecurityShieldKeysVector className="w-24 h-24 drop-shadow-xl hidden sm:block" />
                  <button
                    onClick={() => {
                      setEditingUser(null);
                      setUserForm({
                        id: '',
                        username: '',
                        fullName: '',
                        passwordHash: '',
                        role: 'Operator',
                        permissions: {
                          canAddStudent: true,
                          canEditStudent: true,
                          canDeleteStudent: false,
                          canGenerateTC: true,
                          canManageUsers: false,
                          canBackupRestore: false,
                        }
                      });
                      setShowUserModal(true);
                    }}
                    className="px-5 py-3 bg-white text-slate-900 hover:bg-slate-100 font-extrabold text-xs rounded-2xl flex items-center gap-2 shadow-md hover:scale-105 transition-all cursor-pointer shrink-0"
                  >
                    <UserPlus className="w-4 h-4 text-indigo-600" />
                    <span>नया यूजर जोड़ें (Add User)</span>
                  </button>
                </div>
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>

              {/* Users Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
                <div className="w-full flex flex-col overflow-x-auto thin-glowing-scrollbar">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">
                        <th className="p-4">यूज़र आईडी (ID)</th>
                        <th className="p-4">पूरा नाम</th>
                        <th className="p-4">रोल (Role)</th>
                        <th className="p-4">अनुमतियां (Permissions)</th>
                        <th className="p-4 text-right">कार्रवाई (Actions)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-medium">
                      {usersList.map((usr) => (
                        <tr key={usr.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                          <td className="p-4 font-mono font-bold text-slate-900 dark:text-white">
                            {usr.username}
                          </td>
                          <td className="p-4 font-bold text-slate-800 dark:text-slate-200">
                            {usr.fullName}
                          </td>
                          <td className="p-4">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase ${
                              usr.role === 'Admin'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                            }`}>
                              {usr.role === 'Admin' ? (
                                <>
                                  <DeveloperCrownVector className="w-5 h-5 shrink-0 drop-shadow-xs" />
                                  <span>Developer</span>
                                </>
                              ) : (
                                <>
                                  <OperatorClerkVector className="w-5 h-5 shrink-0 drop-shadow-xs" />
                                  <span>{usr.role}</span>
                                </>
                              )}
                            </span>
                          </td>
                          <td className="p-4">
                            <div className="flex flex-wrap gap-1.5">
                              {usr.permissions.canAddStudent && (
                                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded text-[9px] font-bold">
                                  Add Student
                                </span>
                              )}
                              {usr.permissions.canEditStudent && (
                                <span className="px-2 py-0.5 bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300 rounded text-[9px] font-bold">
                                  Edit Student
                                </span>
                              )}
                              {usr.permissions.canDeleteStudent && (
                                <span className="px-2 py-0.5 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 rounded text-[9px] font-bold">
                                  Delete
                                </span>
                              )}
                              {usr.permissions.canGenerateTC && (
                                <span className="px-2 py-0.5 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 rounded text-[9px] font-bold">
                                  TC
                                </span>
                              )}
                              {usr.permissions.canManageUsers && (
                                <span className="px-2 py-0.5 bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300 rounded text-[9px] font-bold">
                                  Users
                                </span>
                              )}
                              {usr.permissions.canBackupRestore && (
                                <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 rounded text-[9px] font-bold">
                                  Backup
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => {
                                  setEditingUser(usr);
                                  setUserForm({
                                    id: usr.id,
                                    username: usr.username,
                                    fullName: usr.fullName,
                                    passwordHash: usr.passwordHash,
                                    role: usr.role,
                                    permissions: { ...usr.permissions }
                                  });
                                  setShowUserModal(true);
                                }}
                                className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                संशोधित करें
                              </button>
                              {usr.id !== 'admin' && (
                                <button
                                  onClick={() => handleDeleteUser(usr)}
                                  className="p-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== F: SYSTEM SETTINGS ==================== */}
          {activeTab === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="max-w-5xl mx-auto space-y-6"
            >
              {/* Header Hero Banner for System Settings */}
              <div className="bg-gradient-to-r from-slate-700 via-zinc-800 to-slate-900 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden flex items-center justify-between">
                <div className="relative z-10 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Portal Configuration & Customization
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">System Settings</h3>
                  <p className="text-white/90 text-xs mt-1 font-medium leading-relaxed">
                    Configure school logo, institution branding, register ranges, academic sessions, and system preferences.
                  </p>
                </div>
                <div className="relative z-10 hidden sm:flex items-center justify-center shrink-0 ml-4">
                  <SettingsConfigVector className="w-24 h-24 drop-shadow-xl" />
                </div>
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>

              {/* Submodule Navigation Bar / Horizontal Sub-Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none border-b border-slate-200 dark:border-slate-800">
                {[
                  { id: 'branding', label: 'School Logo & Branding', icon: AboutPortalVector },
                  { id: 'ai', label: 'Global AI Model & API Provisioning', icon: AIRegisterOcrVector },
                  { id: 'registers', label: 'Register Ranges', icon: RegisterManagementVector },
                  { id: 'database', label: 'Database & Audit', icon: DatabaseHealthShieldVector },
                ].map((sub) => {
                  const Icon = sub.icon;
                  const isSel = settingsSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      onClick={() => setSettingsSubTab(sub.id as any)}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border ${
                        isSel
                          ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-500/20'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Submodule Panel 1: School Logo & Branding */}
              {settingsSubTab === 'branding' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <AboutPortalVector className="w-11 h-11 shrink-0" />
                    <div>
                      <h4 className="text-base font-extrabold text-slate-900 dark:text-white">Global School Logo & Branding</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                        Upload and persistently maintain the official institution emblem.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-6 p-4 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
                    <div className="relative shrink-0 flex flex-col items-center gap-2">
                      <div className="w-24 h-24 p-2 bg-white dark:bg-slate-900 border-2 border-blue-500/30 rounded-2xl shadow-md flex items-center justify-center overflow-hidden">
                        <img src={schoolLogo || DEFAULT_SCHOOL_EMBLEM_SVG} alt="Logo" className="w-full h-full object-contain" />
                      </div>
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase">Active Logo</span>
                    </div>
                    <div className="space-y-3 flex-1 text-center sm:text-left">
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                        The uploaded logo is saved permanently and updates across headers, login page, and watermarks.
                      </p>
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
                        <label className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-sm cursor-pointer transition-all">
                          <Upload className="w-4 h-4" />
                          <span>Upload New Logo</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = (evt) => {
                                  const res = evt.target?.result as string;
                                  if (res) {
                                    handleUpdateGlobalLogo(res);
                                    triggerNotification('success', 'Official school logo updated successfully!');
                                  }
                                };
                                reader.readAsDataURL(file);
                              }
                            }}
                          />
                        </label>
                        {schoolLogo && (
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateGlobalLogo('');
                              triggerNotification('info', 'Logo reset to default.');
                            }}
                            className="px-4 py-2.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                            <span>Reset Logo</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Submodule Panel 2: Global AI Model & API Provisioning */}
              {settingsSubTab === 'ai' && (
                <div className="animate-in fade-in duration-200">
                  <GlobalAiModelProvisioningCard onNotification={triggerNotification} />
                </div>
              )}

              {/* Submodule Panel 3: Register Ranges */}
              {settingsSubTab === 'registers' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-5 animate-in fade-in duration-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div className="flex items-center gap-3">
                      <RegisterManagementVector className="w-10 h-10 shrink-0" />
                      <div>
                        <h4 className="text-base font-extrabold text-slate-900 dark:text-white">Register Management</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                          Scholar Number range configuration and register allocation.
                        </p>
                      </div>
                    </div>
                    {currentUser?.role === 'Admin' && (
                      <button
                        onClick={() => {
                          setTargetRegisterForConfig(null);
                          setTargetRegisterForDelete(null);
                          setRegisterAddNew(true);
                          setShowRegisterModal(true);
                        }}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>+ Add New Register</span>
                      </button>
                    )}
                  </div>
                  <div className="w-full flex flex-col overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 thin-glowing-scrollbar">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-extrabold border-b border-slate-200 dark:border-slate-800">
                          <th className="py-3 px-4">Register</th>
                          <th className="py-3 px-4">Scholar From</th>
                          <th className="py-3 px-4">Scholar To</th>
                          <th className="py-3 px-4 text-center">Status</th>
                          <th className="py-3 px-4 text-center">Students</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                        {registers.map((reg) => {
                          const count = getStudentsForRegister(reg).length;
                          const isRunning = reg.scholarTo >= 99999;
                          return (
                            <tr key={reg.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                              <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">{reg.name}</td>
                              <td className="py-3.5 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">{reg.scholarFrom > 0 ? String(reg.scholarFrom).padStart(3, '0') : '—'}</td>
                              <td className="py-3.5 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">
                                {isRunning ? <span className="text-emerald-600 font-extrabold">Running</span> : (reg.scholarTo > 0 ? String(reg.scholarTo).padStart(3, '0') : '—')}
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                  {reg.status}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-center font-extrabold text-slate-800 dark:text-slate-200">{count} Students</td>
                              <td className="py-3.5 px-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => {
                                      setTargetRegisterForConfig(reg.id);
                                      setTargetRegisterForDelete(null);
                                      setRegisterAddNew(false);
                                      setShowRegisterModal(true);
                                    }}
                                    className="px-3 py-1.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => {
                                      setTargetRegisterForDelete(reg.id);
                                      setTargetRegisterForConfig(null);
                                      setRegisterAddNew(false);
                                      setShowRegisterModal(true);
                                    }}
                                    className="px-3 py-1.5 bg-slate-100 hover:bg-red-50 hover:text-red-700 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Submodule Panel 4: Database & Audit */}
              {settingsSubTab === 'database' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  <DatabaseHealthPanel 
                    allStudents={allStudents}
                    registers={registers}
                    backups={backups}
                    currentUserEmail={currentUser?.email || 'skjoshi93@gmail.com'}
                    lastSyncTimestamp={lastSyncTimestamp}
                    integrityStatus={integrityStatus}
                    onRunIntegrityCheck={handleRunIntegrityVerification}
                    onRefresh={loadDatabase}
                  />

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                    <div className="flex items-center gap-3">
                      <DatabaseHealthShieldVector className="w-11 h-11 shrink-0" />
                      <div>
                        <h4 className="text-sm font-extrabold uppercase tracking-widest text-slate-900 dark:text-white">Database Protection & Audit System</h4>
                        <p className="text-xs text-slate-500 leading-relaxed mt-0.5">
                          Verify database integrity, audit all student modifications, or perform a total database reset.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button 
                        onClick={handleRunIntegrityVerification}
                        className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-2"
                      >
                        <CheckCircle className="w-4 h-4" />
                        <span>Run Integrity Check & Deduplication</span>
                      </button>
                      <button 
                        onClick={handleOpenAuditLogModal}
                        className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-2"
                      >
                        <FileText className="w-4 h-4" />
                        <span>View Student Audit Logs</span>
                      </button>
                      <button 
                        onClick={handleResetDatabase}
                        className="px-4 py-2.5 bg-red-100 hover:bg-red-200 dark:bg-red-950/30 dark:hover:bg-red-950/50 text-red-700 dark:text-red-400 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-2"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Format / Wipe Entire Database</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* ==================== G: ABOUT APP ==================== */}
          {activeTab === 'about' && (
            <motion.div
              key="about"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="max-w-3xl mx-auto space-y-6"
            >
              
              {/* Database Welcome Hero Banner */}
              <div className={`bg-gradient-to-r ${c.gradient} rounded-3xl p-6 sm:p-7 text-white shadow-lg relative overflow-hidden flex items-center justify-between`}>
                <div className="relative z-10 max-w-xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                    Application Details & System Info
                  </div>
                  <h3 className="text-2xl font-black tracking-tight">Govt. Model Higher Secondary School, Dhar</h3>
                  <p className="text-white/90 text-xs mt-1.5 font-medium leading-relaxed">
                    Student Database & TC Management : Designed to simplify student record management with instant search, accurate data handling, and one-click Transfer Certificate generation designed for super-high performance - By. MISHU_TECH
                  </p>
                  
                  <div className="mt-4 inline-flex items-center gap-2.5 bg-emerald-500/25 text-emerald-100 px-4 py-1.5 rounded-full text-xs font-extrabold border border-emerald-400/30 backdrop-blur-md shadow-inner">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    Real-time Cloud & Device Auto-Sync Active
                  </div>
                </div>
                
                {/* Modern Vibrant Vector Artwork */}
                <div className="hidden sm:flex items-center justify-center shrink-0 ml-4 relative z-10">
                  <EducationHeroVector className="w-32 h-32 md:w-36 md:h-36 drop-shadow-xl animate-pulse" />
                </div>

                {/* Background design glow */}
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full filter blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-4 mb-3">
                  <AboutPortalVector className="w-12 h-12" />
                  <div>
                    <h3 className="font-extrabold text-slate-950 dark:text-white text-base">{APP_CONFIG.appName}</h3>
                    <span className="text-[10px] text-blue-600 dark:text-blue-400 font-extrabold uppercase block mt-0.5 tracking-wider">{APP_CONFIG.subTitle} • {APP_CONFIG.releaseChannel}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs pt-2">
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Application Name</span>
                    <span className="font-extrabold text-slate-900 dark:text-white block truncate">{APP_CONFIG.appName}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Current Version</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{CURRENT_VERSION}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Build Number</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{DYNAMIC_BUILD_NUMBER}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Release Channel</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">{APP_CONFIG.releaseChannel}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Database Engine</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{APP_CONFIG.database}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Cloud Backup</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{APP_CONFIG.cloudBackup}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Synchronization</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">{APP_CONFIG.synchronization}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Data Integrity</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">{APP_CONFIG.dataIntegrity}</span>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Developer</span>
                    <span className="font-extrabold text-blue-600 dark:text-blue-400">{APP_CONFIG.developer}</span>
                  </div>
                </div>
              </div>

            </motion.div>
          )}

          {/* ==================== H: INCOME TAX & ANNUAL PAY ACCOUNT (ADMIN ONLY) ==================== */}
          {activeTab === 'income-tax' && String(currentUser?.role || '').trim().toLowerCase() === 'admin' && (
            <motion.div
              key="income-tax"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="w-full"
            >
              <IncomeTaxModule onNotify={triggerNotification} />
            </motion.div>
          )}

          </AnimatePresence>

          {/* Global Workspace Footer */}
          <footer className="mt-auto pt-6 pb-2 border-t border-slate-200/50 dark:border-slate-800/50 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 font-medium gap-2 px-6">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700 dark:text-slate-300">{APP_CONFIG.appName}</span>
              <span>•</span>
              <span>{APP_CONFIG.schoolName}</span>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-mono">
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-semibold">
                Version {CURRENT_VERSION}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-semibold">
                Build {DYNAMIC_BUILD_NUMBER}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
                {APP_CONFIG.releaseChannel}
              </span>
            </div>
          </footer>

          {/* ==================== ABOUT SYSTEM MODAL ==================== */}
          <AppModal
            isOpen={showAboutModal}
            onClose={() => setShowAboutModal(false)}
            zIndexClass="z-[9997]"
            maxWidthClass="max-w-xl"
            plateClassName="p-6 space-y-5"
          >
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <AboutPortalVector className="w-11 h-11 shrink-0" />
                    <div>
                      <h3 className="text-base font-black text-slate-900 dark:text-white">
                        {APP_CONFIG.appName}
                      </h3>
                      <span className="text-[10px] text-cyan-600 dark:text-cyan-400 font-extrabold uppercase tracking-wider block mt-0.5">
                        {APP_CONFIG.subTitle}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowAboutModal(false)}
                    className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Stylized 2D Flat Wave Model Representation of Govt. Model H.S. School, Dhar Facade */}
                <div className="bg-gradient-to-b from-sky-50/80 via-white to-slate-50/50 dark:from-slate-800/80 dark:via-slate-850 dark:to-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-xs overflow-hidden relative">
                  <SchoolBuildingFacadeVector className="w-full max-w-[340px] h-32 sm:h-36 drop-shadow-md mx-auto" />
                  <div className="mt-2 text-center">
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider block">
                      शासकीय मॉडल उच्चतर माध्यमिक विद्यालय, धार (म.प्र.)
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block">
                      Govt. Model Higher Secondary School • Official Institution Facade &amp; Campus Perimeter
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Current Version</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{CURRENT_VERSION}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Build Number</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{DYNAMIC_BUILD_NUMBER}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Release Channel</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">{APP_CONFIG.releaseChannel}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Database Engine</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{APP_CONFIG.database}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Cloud Backup</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{APP_CONFIG.cloudBackup}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Synchronization</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">{APP_CONFIG.synchronization}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Data Integrity</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">{APP_CONFIG.dataIntegrity}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Audit Logging</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">{APP_CONFIG.auditLogging}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Developer</span>
                    <span className="font-extrabold text-blue-600 dark:text-blue-400">{APP_CONFIG.developer}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Current Theme</span>
                    <span className="font-extrabold text-slate-900 dark:text-white capitalize">{theme === 'system' ? 'Auto Detect (System)' : theme}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Current User</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{currentUser?.fullName || 'Developer'}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">School</span>
                    <span className="font-extrabold text-slate-900 dark:text-white truncate block">{APP_CONFIG.schoolName}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Current Device</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{navigator.userAgent.includes('Mobile') ? 'Mobile Browser' : 'Desktop Browser'}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Last Update</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">Automatic</span>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={() => setShowAboutModal(false)}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
          </AppModal>

          {/* ==================== MY PROFILE MODAL ==================== */}
          <AppModal
            isOpen={Boolean(showMyProfileModal && currentUser)}
            onClose={() => setShowMyProfileModal(false)}
            zIndexClass="z-[9997]"
            maxWidthClass="max-w-md"
            plateClassName="p-6 space-y-5"
          >
            {currentUser && (
              <>
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-black text-sm shadow-md">
                      {currentUser.fullName ? currentUser.fullName.charAt(0).toUpperCase() : 'A'}
                    </div>
                    <div>
                      <h3 className="text-base font-black text-slate-900 dark:text-white">
                        {currentUser.fullName}
                      </h3>
                      <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block mt-0.5">
                        @{currentUser.username} • {currentUser.role === 'Admin' ? 'Developer' : currentUser.role}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowMyProfileModal(false)}
                    className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400 font-bold">User Role</span>
                    <span className="font-extrabold text-blue-600 dark:text-blue-400">{currentUser.role === 'Admin' ? 'Developer' : currentUser.role}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400 font-bold">Full Name</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{currentUser.fullName}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400 font-bold">Username</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{currentUser.username}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400 font-bold">User ID</span>
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">{currentUser.id}</span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-1">
                    <span className="text-slate-500 dark:text-slate-400 font-bold block">Permissions</span>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-md text-[10px] font-bold border border-emerald-500/20">
                        Read Records
                      </span>
                      {currentUser.permissions?.canEdit && (
                        <span className="px-2 py-0.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-md text-[10px] font-bold border border-blue-500/20">
                          Edit Records
                        </span>
                      )}
                      {currentUser.permissions?.canDelete && (
                        <span className="px-2 py-0.5 bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-md text-[10px] font-bold border border-rose-500/20">
                          Delete Records
                        </span>
                      )}
                      {currentUser.permissions?.canExport && (
                        <span className="px-2 py-0.5 bg-violet-500/10 text-violet-600 dark:text-violet-400 rounded-md text-[10px] font-bold border border-violet-500/20">
                          Export / Print
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex justify-between items-center">
                  {(currentUser.role === 'Admin' || currentUser.permissions?.canManageUsers) && (
                    <a
                      href={createDeepLinkUrl({ tab: 'users' })}
                      draggable={false}
                      onClick={(e) => {
                        if (!isNativeLinkModifier(e)) {
                          setShowMyProfileModal(false);
                        }
                        handleTabChange('users', e);
                      }}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 no-underline"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Manage Users</span>
                    </a>
                  )}
                  <button
                    onClick={() => setShowMyProfileModal(false)}
                    className="ml-auto px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </>
            )}
          </AppModal>

          {/* ==================== USER MANAGEMENT MODAL ==================== */}
          <AppModal
            isOpen={showUserModal}
            onClose={() => setShowUserModal(false)}
            zIndexClass="z-[9990]"
            maxWidthClass="max-w-lg"
            plateClassName="p-6 space-y-5"
          >
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-4">
                  <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Key className="w-5 h-5 text-violet-600" />
                    {editingUser ? 'यूज़र क्रेडेंशियल्स व परमिशन बदलें' : 'नया यूज़र खाता जोड़ें'}
                  </h3>
                  <button
                    onClick={() => setShowUserModal(false)}
                    className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveUser} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                        यूज़र आईडी / Username *
                      </label>
                      <input
                        type="text"
                        required
                        value={userForm.username}
                        onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                        placeholder="e.g. operator1"
                        className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                        पासवर्ड / Password *
                      </label>
                      <input
                        type="text"
                        required
                        value={userForm.passwordHash}
                        onChange={(e) => setUserForm({ ...userForm, passwordHash: e.target.value })}
                        placeholder="e.g. pass123"
                        className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                        पूरा नाम / Full Name
                      </label>
                      <HindiTranslitInput
                        value={userForm.fullName}
                        onChange={(val) => setUserForm({ ...userForm, fullName: val })}
                        placeholder="e.g. राम शर्मा"
                        unstyled
                        className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500 font-hindi"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                        रोल / User Role
                      </label>
                      <select
                        value={userForm.role}
                        onChange={(e) => {
                          const newRole = e.target.value as 'Admin' | 'Operator';
                          if (newRole === 'Admin') {
                            setUserForm({
                              ...userForm,
                              role: 'Admin',
                              permissions: {
                                canAddStudent: true,
                                canEditStudent: true,
                                canDeleteStudent: true,
                                canGenerateTC: true,
                                canManageUsers: true,
                                canBackupRestore: true,
                                canAccessDashboard: true,
                                canAccessDirectory: true,
                                canAccessAddStudent: true,
                                canAccessOcr: true,
                                canAccessRegisters: true,
                                canAccessTc: true,
                                canAccessUsers: true,
                                canAccessBackup: true,
                                canAccessSettings: true,
                              }
                            });
                          } else {
                            setUserForm({ ...userForm, role: 'Operator' });
                          }
                        }}
                        className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                      >
                        <option value="Operator">Operator (Staff)</option>
                        <option value="Admin">Admin (Full Control)</option>
                      </select>
                    </div>
                  </div>

                  {/* Permissions Checkboxes */}
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                    <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                      अनुमति आवंटन (ASSIGN USER PERMISSIONS)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canAccessDashboard ?? true}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canAccessDashboard: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>मुख्य डैशबोर्ड (Dashboard)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canAccessDirectory ?? true}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canAccessDirectory: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>विद्यार्थी रजिस्ट्री (Directory)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canAccessAddStudent ?? true}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canAccessAddStudent: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>विद्यार्थी प्रवेश फॉर्म (Register Student)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canAccessOcr ?? true}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canAccessOcr: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>AI ओसीआर स्कैन (OCR Scan)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canAccessRegisters ?? true}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canAccessRegisters: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>स्कॉलर रजिस्टर बुक (Scholar Register)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canAccessTc ?? true}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canAccessTc: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>टीसी इंजन (Transfer Certificate)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canAccessUsers ?? false}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canAccessUsers: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>यूज़र प्रबंधन (Users Mgmt)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canAccessBackup ?? false}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canAccessBackup: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>बैकअप एवं वाइप (Backup)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canAccessSettings ?? false}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canAccessSettings: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>सिस्टम सेटिंग्स (System Settings)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canAddStudent}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canAddStudent: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>विद्यार्थी जोड़ना (Add)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canEditStudent}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canEditStudent: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>विद्यार्थी संशोधन (Edit)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canDeleteStudent}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canDeleteStudent: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>विद्यार्थी हटाना (Delete)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canGenerateTC}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canGenerateTC: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>TC प्रमाण पत्र (TC Gen)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canManageUsers}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canManageUsers: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>यूज़र एडमिन (Admin)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={userForm.permissions.canBackupRestore}
                          onChange={(e) => setUserForm({
                            ...userForm,
                            permissions: { ...userForm.permissions, canBackupRestore: e.target.checked }
                          })}
                          className="w-4 h-4 text-violet-600 rounded"
                        />
                        <span>बैकअप प्रविष्टि (Backup Admin)</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setShowUserModal(false)}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      निरस्त करें (Cancel)
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-md shadow-violet-500/20 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      सेव करें (Save User)
                    </button>
                  </div>
                </form>
          </AppModal>

          {/* ==================== AUDIT LOG VIEWER MODAL ==================== */}
          <AppModal
            isOpen={showAuditLogModal}
            onClose={() => setShowAuditLogModal(false)}
            zIndexClass="z-[9997]"
            maxWidthClass="max-w-4xl"
            plateClassName="p-6 space-y-4 max-h-[85vh] flex flex-col"
          >
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-emerald-50 dark:bg-emerald-950/50 rounded-xl text-emerald-600 dark:text-emerald-400">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-black text-slate-900 dark:text-white">
                        Permanent Student Audit Log (स्थायी छात्र ऑडिट लॉग)
                      </h3>
                      <p className="text-xs text-slate-500 font-medium">
                        Tracks all creation, modification, deletion, import, sync, and wipe actions permanently.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleClearAuditLogs}
                      className="px-3 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-red-700 dark:text-red-400 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Audit Logs</span>
                    </button>
                    <button
                      onClick={() => setShowAuditLogModal(false)}
                      className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="w-full flex flex-col flex-1 overflow-x-auto overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 thin-glowing-scrollbar">
                  {auditLogsList.length === 0 ? (
                    <div className="p-12 text-center text-slate-400 font-bold text-xs space-y-2">
                      <ShieldCheck className="w-8 h-8 mx-auto text-slate-300" />
                      <p>No audit log entries recorded yet.</p>
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 font-extrabold sticky top-0 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-3 px-4">Date / Time</th>
                          <th className="py-3 px-4">Action</th>
                          <th className="py-3 px-4">Module</th>
                          <th className="py-3 px-4">User</th>
                          <th className="py-3 px-4">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                        {auditLogsList.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                            <td className="py-3 px-4 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                              {log.dateStr || new Date(log.timestamp).toLocaleString()}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                  log.action === 'Create' || log.action === 'Import'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : log.action === 'Edit' || log.action === 'Restore'
                                    ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                    : log.action === 'Delete' || log.action === 'Wipe'
                                    ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                                    : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                {log.action}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">
                              {log.module}
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                              {log.userName} ({log.userId})
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                              {log.details}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="flex justify-between items-center text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>Total Log Entries: {auditLogsList.length}</span>
                  <button
                    onClick={() => setShowAuditLogModal(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
          </AppModal>

          {/* ==================== H: STUDENT PROFILE & DIGITAL SCHOLAR REGISTER PAGE OVERLAY ==================== */}
          {viewingStudent && (
            <div id="student-profile-modal-overlay" className="modal-ceiling-overlay z-[9995]">
              <div
                className={`modal-ceiling-plate w-full overflow-hidden flex flex-col transition-all duration-200 ${
                  profileViewMode === 'scholar-page'
                    ? 'max-w-5xl max-h-[94vh]'
                    : 'max-w-2xl max-h-[85vh]'
                }`}
              >
                
                {/* Profile Header (Hidden during print) */}
                <div className="no-print px-5 py-4 bg-gradient-to-r from-emerald-800 via-teal-700 to-blue-700 text-white flex flex-wrap justify-between items-center gap-3 shrink-0">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 bg-white/20 rounded-full p-0.5 ring-2 ring-white/40 relative overflow-hidden flex items-center justify-center shadow-lg shrink-0">
                      {/* Dynamic conditional template parser for student gender classification */}
                      {(() => {
                        const rawGender = (viewingStudent.gender || '').trim().toLowerCase();
                        const isFemale = rawGender === 'female' || rawGender === 'f' || rawGender === 'महिला' || rawGender === 'girl' || rawGender === 'स्त्री' || rawGender === 'छात्रा';
                        return isFemale ? (
                          <SchoolgirlAvatarVector className="w-full h-full" />
                        ) : (
                          <SchoolboyAvatarVector className="w-full h-full" />
                        );
                      })()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-bold tracking-tight truncate">{viewingStudent.studentName}</h3>
                      <span className="text-[11px] font-bold tracking-wide opacity-90 block mt-0.5 truncate">
                        स्कालर क्र. {viewingStudent.rollNumber || '-'} • {viewingStudent.className} {viewingStudent.section && `(${viewingStudent.section})`}
                      </span>
                    </div>
                  </div>

                  {/* Mode Switcher Tabs: Scholar Register Page vs Standard Profile */}
                  <div className="flex items-center gap-2">
                    <div className="inline-flex bg-black/20 p-1 rounded-xl border border-white/20">
                      <button
                        type="button"
                        onClick={() => setProfileViewMode('scholar-page')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                          profileViewMode === 'scholar-page'
                            ? 'bg-[#d4ead0] text-emerald-950 shadow-sm'
                            : 'text-white/90 hover:bg-white/10'
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>स्कॉलर रजिस्टर पृष्ठ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileViewMode('profile')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                          profileViewMode === 'profile'
                            ? 'bg-white text-blue-900 shadow-sm'
                            : 'text-white/90 hover:bg-white/10'
                        }`}
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>प्रोफ़ाइल विवरण</span>
                      </button>
                    </div>

                    <button 
                      onClick={() => setViewingStudent(null)}
                      className="p-1.5 hover:bg-white/15 rounded-full text-white/90 cursor-pointer"
                      title="बंद करें"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {profileViewMode === 'scholar-page' ? (
                  <div className="scholar-modal-body flex-1 overflow-y-auto thin-glowing-scrollbar">
                    <ScholarRegisterPage
                      student={viewingStudent}
                      allStudents={allStudents}
                      onSelectStudent={(nextSt) => setViewingStudent(nextSt)}
                      onSaveStudentPage={handleSaveScholarRegisterPage}
                      onResetStudentPage={handleResetScholarRegisterPage}
                      onDeleteStudent={(targetSt) => {
                        setViewingStudent(null);
                        handleDeleteStudent(targetSt.id!, targetSt.studentName);
                      }}
                      canEdit={currentUser?.role === 'Admin' || Boolean(currentUser?.permissions?.canEditStudent)}
                      canDelete={currentUser?.role === 'Admin' || Boolean(currentUser?.permissions?.canDeleteStudent)}
                    />
                  </div>
                ) : (
                  <>
                    {/* Profile attributes scroll */}
                    <div className="flex-1 p-6 overflow-y-auto space-y-4 thin-glowing-scrollbar">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* PERMANENT FREEZE: Scholar / Roll No, Samagra ID, APAAR ID, and PEN Number are intentionally locked as the first four fields. */}
                        {[
                          { label: "Scholar / Roll No", value: viewingStudent.rollNumber },
                          { label: "Samagra ID", value: viewingStudent.samagraId },
                          { label: "APAAR ID", value: viewingStudent.apaarId },
                          { label: "PEN Number", value: viewingStudent.penNumber },
                          { label: "Student Name", value: viewingStudent.studentName },
                          { label: "Father's Name", value: viewingStudent.fatherName },
                          { label: "Mother's Name", value: viewingStudent.motherName },
                          { label: "Admission Date", value: formatDateToDDMMYYYY(viewingStudent.admissionDate) },
                          { label: "TC Issue Date", value: formatDateToDDMMYYYY(viewingStudent.tcIssueDate) },
                          { label: "Date of Birth", value: formatDateToDDMMYYYY(viewingStudent.dob) },
                          { label: "Gender", value: viewingStudent.gender },
                          { label: "Religion", value: viewingStudent.religion },
                          { label: "Caste / Category", value: formatCategoryHindi(viewingStudent.caste) || viewingStudent.caste },
                          { label: "Subcaste", value: viewingStudent.subCaste },
                          { label: "Mobile Number", value: viewingStudent.mobile },
                          { label: "Class", value: viewingStudent.className },
                          { label: "Last Class Studied", value: viewingStudent.lastClassStudy },
                          { label: "Last Class Year", value: viewingStudent.lastClassYear },
                          { label: "Last Class Result", value: viewingStudent.lastClassResult },
                        ].map((attr, idx) => (
                          <div key={idx} className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-100 dark:border-slate-850">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">{attr.label}</span>
                            <span className="text-xs font-bold mt-1 block text-slate-800 dark:text-slate-200 truncate">
                              {attr.value || 'N/A'}
                            </span>
                          </div>
                        ))}
                        {viewingStudent.remarks && (
                          <div className="md:col-span-2 bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-100 dark:border-slate-850">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Remarks</span>
                            <span className="text-xs font-bold mt-1 block text-slate-800 dark:text-slate-200">
                              {viewingStudent.remarks}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Profile Controls */}
                    <div className="no-print p-4 bg-slate-50 dark:bg-slate-850 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setProfileViewMode('scholar-page')}
                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4" />
                        <span>स्कॉलर रजिस्टर पृष्ठ</span>
                      </button>
                      <button 
                        onClick={() => {
                          setViewingStudent(null);
                          handleOpenTcModal(viewingStudent);
                        }}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                      >
                        <FileText className="w-4 h-4" />
                        Generate TC & Character Cert
                      </button>
                      <button 
                        onClick={() => handlePrintStudentProfile(viewingStudent)}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        title="Print Student Profile"
                      >
                        <Printer className="w-4 h-4 text-blue-600" />
                        <span>Print Profile</span>
                      </button>
                      <button 
                        onClick={() => handleSavePdfStudentProfile(viewingStudent)}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm shadow-indigo-500/20"
                        title="Download Student Profile PDF"
                      >
                        <Download className="w-4 h-4" />
                        <span>Save PDF</span>
                      </button>
                      <button 
                        onClick={() => handleEditStudent(viewingStudent)}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                      >
                        <Edit3 className="w-4 h-4" />
                        Edit Profile
                      </button>
                      <button 
                        onClick={() => {
                          setViewingStudent(null);
                          handleDeleteStudent(viewingStudent.id!, viewingStudent.studentName);
                        }}
                        className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/20 dark:hover:bg-rose-950/40 dark:text-rose-400 rounded-xl text-xs font-bold flex items-center gap-1.5"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete Student
                      </button>
                    </div>
                  </>
                )}

              </div>
            </div>
          )}

          {/* ==================== REGISTER CONFIG MODAL ==================== */}
          <RegisterConfigModal
            isOpen={showRegisterModal}
            onClose={() => {
              setShowRegisterModal(false);
              setTargetRegisterForConfig(null);
              setTargetRegisterForDelete(null);
              setRegisterAddNew(false);
            }}
            registers={registers}
            onSaveRegisters={(newRegisters) => {
              setRegisters(newRegisters);
              try {
                localStorage.setItem('student_registers', JSON.stringify(newRegisters));
              } catch (e) {}
              pushDatabaseToServer().catch(console.error);
              triggerNotification('success', 'रजिस्टर विन्यास सफलतापूर्वक अपडेट किया गया!');
            }}
            allStudents={allStudents}
            initialRegisterId={targetRegisterForConfig}
            initialAddNew={registerAddNew}
            initialDeleteRegisterId={targetRegisterForDelete}
          />

          {/* ==================== STUDENT REGISTER LEDGER OVERLAY ==================== */}
          <AppModal
            isOpen={Boolean(viewingRegister)}
            onClose={() => setViewingRegister(null)}
            zIndexClass="z-[9990]"
            maxWidthClass="max-w-5xl"
            plateClassName="overflow-hidden flex flex-col max-h-[90vh]"
          >
            {viewingRegister && (() => {
              const assignedStudents = getStudentsForRegister(viewingRegister);
              const registerMatcher = createStudentSearchMatcher(debouncedRegisterSearchQuery);
              const filteredStudents = debouncedRegisterSearchQuery.trim()
                ? assignedStudents.filter(registerMatcher)
                : assignedStudents;

              const totalPages = Math.ceil(filteredStudents.length / registerPageSize) || 1;
              const pagedStudents = filteredStudents.slice((registerPage - 1) * registerPageSize, registerPage * registerPageSize);

              return (
                <>
                  
                  {/* Modal Header */}
                  <div className="p-6 bg-gradient-to-r from-emerald-700 via-teal-700 to-indigo-800 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
                    <div>
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-widest backdrop-blur-md mb-2">
                        Student Register Ledger
                      </div>
                      <h3 className="text-xl font-black tracking-tight">{viewingRegister.name}</h3>
                      <p className="text-emerald-100 text-xs mt-1 font-medium">
                        Scholar Range: <span className="font-mono font-bold">{String(viewingRegister.scholarFrom).padStart(3, '0')} – {String(viewingRegister.scholarTo).padStart(3, '0')}</span> • Enrolled: <span className="font-bold">{assignedStudents.length} Students</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <button
                        onClick={() => printDatabaseRegister(filteredStudents, `${viewingRegister.name} • STUDENT LEDGER`)}
                        className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer backdrop-blur-md"
                        title="Print Student Ledger"
                      >
                        <Printer className="w-4 h-4" />
                        <span>Print Ledger</span>
                      </button>
                      <button
                        onClick={() => exportDatabaseRegisterPDF(filteredStudents, `${viewingRegister.name} • STUDENT LEDGER`)}
                        className="px-3.5 py-2 bg-white text-emerald-950 hover:bg-emerald-50 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
                        title="Save Student Ledger as PDF"
                      >
                        <Download className="w-4 h-4 text-emerald-700" />
                        <span>Save PDF</span>
                      </button>
                      <button
                        onClick={() => setViewingRegister(null)}
                        className="p-2 hover:bg-white/10 rounded-full text-white/80 transition-all cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Search & Stats Bar */}
                  <div className="p-4 bg-slate-50 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                    <AnimatedSearchBox
                      className="flex-1 min-w-[260px]"
                      hindiTranslit
                      value={registerSearchQuery}
                      onChange={(e) => {
                        setRegisterSearchQuery(e.target.value);
                        setRegisterPage(1);
                      }}
                      onClear={() => {
                        setRegisterSearchQuery('');
                        setRegisterPage(1);
                      }}
                      placeholder="Search by student name, father name, scholar no, class, mobile..."
                      size="md"
                    />
                    <div className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      Showing <span className="text-slate-900 dark:text-white font-extrabold">{filteredStudents.length}</span> records
                    </div>
                  </div>

                  {/* Table / Records Area */}
                  <div className="flex-1 p-4 overflow-y-auto thin-glowing-scrollbar">
                    {filteredStudents.length > 0 ? (
                      <div className="w-full flex flex-col overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs thin-glowing-scrollbar">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-extrabold border-b border-slate-200 dark:border-slate-700 uppercase tracking-wider text-[10px]">
                            <tr>
                              <th className="py-3 px-3 text-center">S.No</th>
                              <th className="py-3 px-3 text-center">Scholar No</th>
                              <th className="py-3 px-3">Student Name</th>
                              <th className="py-3 px-3">Father's Name</th>
                              <th className="py-3 px-3 text-center">Class / Sec</th>
                              <th className="py-3 px-3 text-center">Gender</th>
                              <th className="py-3 px-3 text-center">Mobile</th>
                              <th className="py-3 px-3 text-center">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                            {pagedStudents.map((student, idx) => (
                              <tr key={student.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                <td className="py-2.5 px-3 text-center font-bold text-slate-400">
                                  {(registerPage - 1) * registerPageSize + idx + 1}
                                </td>
                                <td className="py-2.5 px-3 text-center font-mono font-black text-indigo-600 dark:text-indigo-400">
                                  {student.rollNumber || '-'}
                                </td>
                                <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                                  {student.studentName}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                                  {student.fatherName}
                                </td>
                                <td className="py-2.5 px-3 text-center font-extrabold text-slate-700 dark:text-slate-300">
                                  {student.className} {student.section && `(${student.section})`}
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                    student.gender === 'Female' 
                                      ? 'bg-pink-100 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300' 
                                      : 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                  }`}>
                                    {student.gender || '-'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-center font-mono text-slate-600 dark:text-slate-400">
                                  {student.mobile || '-'}
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      onClick={() => {
                                        setProfileViewMode('scholar-page');
                                        setViewingStudent(student);
                                      }}
                                      className="px-2 py-1 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                      title="स्कॉलर रजिस्टर पृष्ठ देखें"
                                    >
                                      <BookOpen className="w-3.5 h-3.5" />
                                      <span>पृष्ठ</span>
                                    </button>
                                    <button
                                      onClick={() => {
                                        setProfileViewMode('profile');
                                        setViewingStudent(student);
                                      }}
                                      className="p-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-600 rounded-lg transition-colors cursor-pointer"
                                      title="View Student Profile"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleEditStudent(student)}
                                      className="p-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 text-indigo-600 rounded-lg transition-colors cursor-pointer"
                                      title="Edit Student"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="py-16 text-center bg-slate-50 dark:bg-slate-800/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                        <p className="text-sm font-bold text-slate-600 dark:text-slate-400">
                          No student records available in this ledger.
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          {registerSearchQuery ? 'Try clearing your search query.' : 'Ensure students have Scholar Numbers within this register range.'}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Pagination & Footer */}
                  {totalPages > 1 && (
                    <div className="p-4 bg-slate-50 dark:bg-slate-850 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                      <span className="text-xs font-medium text-slate-500">
                        Page {registerPage} of {totalPages}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={registerPage === 1}
                          onClick={() => setRegisterPage(p => Math.max(1, p - 1))}
                          className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Previous
                        </button>
                        <button
                          disabled={registerPage === totalPages}
                          onClick={() => setRegisterPage(p => Math.min(totalPages, p + 1))}
                          className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}

                </>
              );
            })()}
          </AppModal>

          {/* ==================== I: TRANSFER CERTIFICATE MODAL ==================== */}
          {tcStudent && (
            <div id="tc-modal-overlay" className="modal-ceiling-overlay z-[9996]">
              <div id="tc-modal-container" className="modal-ceiling-plate w-full max-w-[1400px] overflow-hidden flex flex-col h-[88vh]">
                
                {/* Modal Header */}
                <div className="px-4 py-3.5 sm:p-5 bg-gradient-to-r from-amber-700 via-amber-600 to-amber-700 text-white flex justify-between items-center shrink-0 tc-modal-header">
                  <div className="min-w-0 pr-2">
                    <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2 truncate">
                      <FileText className="w-5 h-5 text-amber-100 shrink-0" />
                      <span className="truncate">स्थानांतरण एवं चरित्र प्रमाण पत्र (TC & Character Certificate)</span>
                    </h3>
                    <p className="text-[10px] text-amber-100 font-bold uppercase tracking-wider mt-0.5 truncate">
                      शासकीय मॉडल उच्चतर माध्यमिक विद्यालय ब्लॉक - धार (जिला - धार) म.प्र. • शासकीय संस्था
                    </p>
                  </div>
                  <button 
                    onClick={handleCloseTcModal}
                    className="p-1.5 hover:bg-white/10 rounded-full text-white/80 shrink-0 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Compact / Narrow Screen View Mode Switcher (Split / Form / Full A4 Preview) */}
                <div className="lg:hidden no-print px-3 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTcModalViewMode('split')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      tcModalViewMode === 'split'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    स्प्लिट व्यू (Split)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTcModalViewMode('form')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      tcModalViewMode === 'form'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    केवल फॉर्म (Form)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTcModalViewMode('preview')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      tcModalViewMode === 'preview'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    लाइव A4 प्रीव्यू (Preview)
                  </button>
                </div>

                {/* Modal Content Split Body */}
                <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden bg-slate-50 dark:bg-slate-950 tc-modal-body">
                  
                  {/* Left Column: Form Editors */}
                  <div className={`${
                    tcModalViewMode === 'preview'
                      ? 'hidden lg:block lg:w-[410px] xl:w-[440px]'
                      : tcModalViewMode === 'form'
                        ? 'w-full h-full lg:w-[410px] xl:w-[440px]'
                        : 'w-full h-[46%] sm:h-full sm:w-[43%] lg:w-[410px] xl:w-[440px]'
                  } min-h-0 shrink-0 p-4 sm:p-5 overflow-y-auto border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 space-y-5 tc-modal-left-pane thin-glowing-scrollbar`}>
                    
                    {/* Section 0: School Logo Editor (Optional) */}
                    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-3">
                      <h4 className="text-xs font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Image className="w-4 h-4" />
                          विद्यालय लोगो (School Logo)
                        </span>
                        <span className="text-[10px] text-emerald-500 font-extrabold lowercase">✓ ऑटो-सिंक (Auto-Synced)</span>
                      </h4>

                      <div className="flex items-center gap-3">
                        {tcForm.schoolLogo ? (
                          <div className="relative group p-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shrink-0">
                            <img src={tcForm.schoolLogo} alt="School Logo" className="w-14 h-14 object-contain" />
                            <button
                              type="button"
                              onClick={() => {
                                handleUpdateGlobalLogo('');
                              }}
                              className="absolute -top-2 -right-2 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 shadow-md cursor-pointer"
                              title="लोगो हटाएं"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="w-14 h-14 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl flex items-center justify-center text-slate-400 text-[10px] font-bold text-center p-1 bg-slate-50 dark:bg-slate-800/50 shrink-0">
                            लोगो नहीं
                          </div>
                        )}

                        <div className="flex-1 space-y-1.5">
                          <label className="block px-3 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 rounded-xl text-xs font-bold text-center cursor-pointer transition-all">
                            <span>📸 नया लोगो अपलोड / अपडेट करें</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  const reader = new FileReader();
                                  reader.onload = (evt) => {
                                    const res = evt.target?.result as string;
                                    if (res) {
                                      handleUpdateGlobalLogo(res);
                                    }
                                  };
                                  reader.readAsDataURL(file);
                                }
                              }}
                            />
                          </label>
                          <p className="text-[10px] text-slate-400 leading-tight">
                            यहाँ बदला गया लोगो लॉगिन पेज एवं पोर्टल पर स्वतः अपडेट हो जाएगा।
                          </p>
                        </div>
                      </div>

                      {/* Watermark Toggle Option */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                            वाटरमार्क बैकग्राउंड (Watermark Mode):
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setTcShowWatermark(true);
                              localStorage.setItem('tc_show_watermark', 'true');
                              setTcForm(prev => ({ ...prev, showWatermark: true }));
                            }}
                            className={`p-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 border ${
                              tcShowWatermark
                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <Image className="w-3.5 h-3.5" />
                            <span>लोगो के साथ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTcShowWatermark(false);
                              localStorage.setItem('tc_show_watermark', 'false');
                              setTcForm(prev => ({ ...prev, showWatermark: false }));
                            }}
                            className={`p-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 border ${
                              !tcShowWatermark
                                ? 'bg-slate-700 text-white border-slate-700 shadow-sm'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>बिना लोगो</span>
                          </button>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-tight px-1">
                          "लोगो के साथ" मोड चुनने पर पृष्ठ के मध्य में 10% अपारदर्शिता के साथ वाटरमार्क लोगो दिखेगा। "बिना लोगो" चुनने पर पृष्ठ पूर्णतः सादा रहेगा।
                        </p>
                      </div>
                    </div>

                    {/* section 1 */}
                    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-4">
                      <h4 className="text-xs font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                        <Users className="w-4 h-4" />
                        मूल जानकारी (Basic Info)
                      </h4>
                      
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">जावक क्रमांक</label>
                          <input 
                            type="text"
                            value={tcForm.outwardNo}
                            onChange={(e) => setTcForm({ ...tcForm, outwardNo: e.target.value })}
                            placeholder="जैसे 42/2026"
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">स्कॉलर नंबर (Scholar No.)</label>
                          <input 
                            type="text"
                            value={tcForm.scholarNo}
                            onChange={(e) => setTcForm({ ...tcForm, scholarNo: e.target.value })}
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">रजिस्टर नंबर</label>
                          <input 
                            type="text"
                            value={tcForm.registerNo || ''}
                            onChange={(e) => setTcForm({ ...tcForm, registerNo: e.target.value })}
                            placeholder="जैसे 01"
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">पेन (PEN No.)</label>
                          <input 
                            type="text"
                            value={tcForm.penNumber || ''}
                            onChange={(e) => setTcForm({ ...tcForm, penNumber: formatPenNumber(e.target.value) })}
                            maxLength={13}
                            placeholder="0000 0000 000"
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">अपार (APAAR ID)</label>
                          <input 
                            type="text"
                            value={tcForm.apaarId || ''}
                            onChange={(e) => setTcForm({ ...tcForm, apaarId: formatApaarId(e.target.value) })}
                            maxLength={14}
                            placeholder="0000 0000 0000"
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">विद्यार्थी समग्र (Samagra ID)</label>
                          <input 
                            type="text"
                            value={tcForm.samagraId || ''}
                            onChange={(e) => setTcForm({ ...tcForm, samagraId: formatSamagraId(e.target.value) })}
                            maxLength={11}
                            placeholder="000 000 000"
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 font-bold mb-1">संबोधन (Salutation)</label>
                        <div className="flex gap-2">
                          {['श्री', 'कुमारी'].map((sal) => (
                            <button
                              key={sal}
                              type="button"
                              onClick={() => setTcForm({ ...tcForm, salutation: sal })}
                              className={`flex-1 py-1 px-3 rounded-lg text-xs font-bold border transition-all ${
                                tcForm.salutation === sal 
                                  ? 'bg-amber-100 border-amber-400 text-amber-800 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-300' 
                                  : 'bg-slate-50 border-slate-200 text-slate-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
                              }`}
                            >
                              {sal}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 font-bold mb-1">विद्यार्थी का नाम</label>
                        <HindiTranslitInput
                          value={tcForm.studentName}
                          onChange={(val) => setTcForm({ ...tcForm, studentName: val })}
                          unstyled
                          className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold dark:text-white font-hindi focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">पिता का नाम</label>
                          <HindiTranslitInput
                            value={tcForm.fatherName}
                            onChange={(val) => setTcForm({ ...tcForm, fatherName: val })}
                            unstyled
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white font-hindi focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">माता का नाम</label>
                          <HindiTranslitInput
                            value={tcForm.motherName}
                            onChange={(val) => setTcForm({ ...tcForm, motherName: val })}
                            unstyled
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white font-hindi focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                          />
                        </div>
                      </div>
                                 <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">जन्म तिथि (DOB)</label>
                          <input 
                            type="text"
                            placeholder="DD-MM-YYYY"
                            value={tcForm.dob}
                            onChange={(e) => {
                              const masked = maskDateInput(e.target.value, tcForm.dob);
                              setTcForm({ 
                                ...tcForm, 
                                dob: masked,
                                dobInWords: convertDateToHindiWords(masked)
                              });
                            }}
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">प्रवेश पंजी क्रमांक (Admission Reg No)</label>
                          <input 
                            type="text"
                            value={tcForm.admissionRegNo}
                            onChange={(e) => setTcForm({ ...tcForm, admissionRegNo: e.target.value })}
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 font-bold mb-1">जन्म तिथि शब्दों में (Hindi DOB Words)</label>
                        <HindiTranslitInput
                          value={tcForm.dobInWords}
                          onChange={(val) => setTcForm({ ...tcForm, dobInWords: val })}
                          unstyled
                          className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white font-hindi focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                        />
                      </div>
                    </div>

                    {/* section 3 */}
                    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-4">
                      <h4 className="text-xs font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                        <Settings className="w-4 h-4" />
                        प्रवेश एवं कक्षोन्नति (Admission & Annual Status)
                      </h4>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">प्रवेश कक्षा (Admission Class)</label>
                          <select 
                            value={normalizeClassName(tcForm.admissionClass) || ''}
                            onChange={(e) => setTcForm({ ...tcForm, admissionClass: e.target.value })}
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          >
                            <option value="">-- चुनें --</option>
                            <option value="6 टी">6 टी</option>
                            <option value="7 वी">7 वी</option>
                            <option value="8 वी">8 वी</option>
                            <option value="9 वी">9 वी</option>
                            <option value="10 वी">10 वी</option>
                            <option value="11 वी">11 वी</option>
                            <option value="12 वी">12 वी</option>
                            {tcForm.admissionClass && !['', '6 टी', '7 वी', '8 वी', '9 वी', '10 वी', '11 वी', '12 वी'].includes(normalizeClassName(tcForm.admissionClass)) && (
                              <option value={tcForm.admissionClass}>{tcForm.admissionClass}</option>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">प्रवेश माध्यम</label>
                          <select
                            value={tcForm.admissionMedium}
                            onChange={(e) => setTcForm({ ...tcForm, admissionMedium: e.target.value })}
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          >
                            <option value="हिन्दी">हिन्दी</option>
                            <option value="English">English</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">प्रवेश तिथि (Adm Date)</label>
                          <input 
                            type="text"
                            placeholder="DD-MM-YYYY"
                            value={tcForm.admissionDate}
                            onChange={(e) => {
                              const masked = maskDateInput(e.target.value, tcForm.admissionDate);
                              setTcForm({ ...tcForm, admissionDate: masked });
                            }}
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">टीसी जारी दिनांक (TC Issue Date)</label>
                          <input 
                            type="text"
                            placeholder="DD-MM-YYYY"
                            value={tcForm.tcIssueDate}
                            onChange={(e) => {
                              const masked = maskDateInput(e.target.value, tcForm.tcIssueDate);
                              setTcForm({ ...tcForm, tcIssueDate: masked, issueDate: masked });
                            }}
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3 mt-3 grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[9px] text-slate-400 font-bold mb-1">अंतिम कक्षा</label>
                          <select 
                            value={normalizeClassName(tcForm.lastClass) || ''}
                            onChange={(e) => setTcForm({ ...tcForm, lastClass: e.target.value })}
                            className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          >
                            <option value="">-- चुनें --</option>
                            <option value="6 टी">6 टी</option>
                            <option value="7 वी">7 वी</option>
                            <option value="8 वी">8 वी</option>
                            <option value="9 वी">9 वी</option>
                            <option value="10 वी">10 वी</option>
                            <option value="11 वी">11 वी</option>
                            <option value="12 वी">12 वी</option>
                            {tcForm.lastClass && !['', '6 टी', '7 वी', '8 वी', '9 वी', '10 वी', '11 वी', '12 वी'].includes(normalizeClassName(tcForm.lastClass)) && (
                              <option value={tcForm.lastClass}>{tcForm.lastClass}</option>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-400 font-bold mb-1">अंतिम माध्यम</label>
                          <select
                            value={tcForm.lastMedium}
                            onChange={(e) => setTcForm({ ...tcForm, lastMedium: e.target.value })}
                            className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          >
                            <option value="हिन्दी">हिन्दी</option>
                            <option value="English">English</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-400 font-bold mb-1">अंतिम वर्ष</label>
                          <input 
                            type="text"
                            value={tcForm.lastYear}
                            onChange={(e) => setTcForm({ ...tcForm, lastYear: e.target.value })}
                            className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 mt-3 border-t border-slate-100 dark:border-slate-800 pt-3">
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">परीक्षा कक्षा (Exam Class)</label>
                          <select 
                            value={normalizeClassName(tcForm.examClass) || ''}
                            onChange={(e) => setTcForm({ ...tcForm, examClass: e.target.value })}
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          >
                            <option value="">-- चुनें --</option>
                            <option value="6 टी">6 टी</option>
                            <option value="7 वी">7 वी</option>
                            <option value="8 वी">8 वी</option>
                            <option value="9 वी">9 वी</option>
                            <option value="10 वी">10 वी</option>
                            <option value="11 वी">11 वी</option>
                            <option value="12 वी">12 वी</option>
                            {tcForm.examClass && !['', '6 टी', '7 वी', '8 वी', '9 वी', '10 वी', '11 वी', '12 वी'].includes(normalizeClassName(tcForm.examClass)) && (
                              <option value={tcForm.examClass}>{tcForm.examClass}</option>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">परीक्षा परिणाम (Exam Result)</label>
                          <select 
                            value={tcForm.examResult || 'उत्तीर्ण'}
                            onChange={(e) => setTcForm({ ...tcForm, examResult: e.target.value })}
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white"
                          >
                            <option value="उत्तीर्ण">उत्तीर्ण (Passed)</option>
                            <option value="अनुत्तीर्ण">अनुत्तीर्ण (Failed)</option>
                            <option value="पूरक">पूरक (Supplementary)</option>
                            {tcForm.examResult && !['उत्तीर्ण', 'अनुत्तीर्ण', 'पूरक'].includes(tcForm.examResult) && (
                              <option value={tcForm.examResult}>{tcForm.examResult}</option>
                            )}
                          </select>
                        </div>
                      </div>

                      {/* We should also have place and behavior fields on left panel */}
                      <div className="grid grid-cols-2 gap-3 mt-3 border-t border-slate-100 dark:border-slate-800 pt-3">
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">चरित्र/व्यवहार (Behavior)</label>
                          <HindiTranslitInput
                            value={tcForm.behavior}
                            onChange={(val) => setTcForm({ ...tcForm, behavior: val })}
                            unstyled
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white font-hindi focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold mb-1">स्थान (Place)</label>
                          <HindiTranslitInput
                            value={tcForm.place}
                            onChange={(val) => setTcForm({ ...tcForm, place: val })}
                            unstyled
                            className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold dark:text-white font-hindi focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                          />
                        </div>
                      </div>

                    </div>
                  </div>

                  {/* Right Column: Live A4 Preview */}
                  <div
                    ref={tcPreviewPaneRef}
                    className={`${
                      tcModalViewMode === 'form'
                        ? 'hidden lg:flex lg:flex-1'
                        : tcModalViewMode === 'preview'
                          ? 'flex-1 h-full'
                          : 'flex-1 h-[54%] sm:h-full'
                    } min-w-0 min-h-0 p-3 sm:p-4 overflow-y-auto overflow-x-hidden bg-slate-200/80 dark:bg-slate-900 flex flex-col items-center gap-3 tc-modal-right-pane thin-glowing-scrollbar`}
                  >
                    
                    {/* Top Control Bar: Logo Toggle Switcher */}
                    <div className="flex flex-wrap items-center justify-center gap-2 no-print w-full shrink-0">

                      {/* With Logo / Without Logo Toggle View */}
                      <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 flex items-center gap-1 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => {
                            setTcShowWatermark(true);
                            localStorage.setItem('tc_show_watermark', 'true');
                            setTcForm(prev => ({ ...prev, showWatermark: true }));
                          }}
                          className={`px-2.5 sm:px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                            tcShowWatermark
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                          title="वाटरमार्क बैकग्राउंड लोगो चालू रखें"
                        >
                          <Image className="w-3.5 h-3.5" />
                          <span>लोगो के साथ (With Logo)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTcShowWatermark(false);
                            localStorage.setItem('tc_show_watermark', 'false');
                            setTcForm(prev => ({ ...prev, showWatermark: false }));
                          }}
                          className={`px-2.5 sm:px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                            !tcShowWatermark
                              ? 'bg-slate-700 text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                          title="सादा सफेद बैकग्राउंड (बिना वाटरमार्क)"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>बिना लोगो (Without Logo)</span>
                        </button>
                      </div>

                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-white/90 dark:bg-slate-800 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                        Full A4 Live Preview ({Math.round(tcPreviewScale * 100)}%) • 2 Copies
                      </span>
                    </div>

                    {/* Proportionally Scaled True A4 Sheet Container: Generates 2 Copies (Student Copy & School Copy) */}
                    <div
                      className="tc-preview-scale-outer mx-auto shrink-0"
                      style={{
                        width: `${Math.round(794 * tcPreviewScale)}px`,
                        height: `${Math.round((1123 * 2 + 28) * tcPreviewScale)}px`,
                      }}
                    >
                      <div
                        id="tc-print-area"
                        className="tc-preview-scale-inner flex flex-col gap-[28px]"
                        style={{
                          width: '210mm',
                          transform: `scale(${tcPreviewScale})`,
                          transformOrigin: 'top left',
                        }}
                      >
                        {['छात्र प्रति', 'शाला प्रति'].map((copyLabel, copyIdx) => (
                          <div 
                            key={copyIdx}
                            className="tc-single-sheet w-[210mm] min-w-[210mm] max-w-[210mm] h-[297mm] min-h-[297mm] max-h-[297mm] bg-white text-slate-950 p-[12mm] shadow-2xl flex flex-col select-none leading-relaxed font-serif relative overflow-hidden box-border"
                            style={{ 
                              fontFamily: "'Tiro Devanagari Hindi', 'Noto Sans Devanagari', 'Poppins', sans-serif"
                            }}
                          >
                            {/* Extra Thick Double Border: 6px Outer Bold + 4px Gap + 3px Inner (Half) */}
                            <div className="tc-outer-frame w-full h-full flex-1 flex border-[6px] border-black p-[4px] box-border bg-white">
                              <div className="tc-inner-frame w-full h-full flex-1 flex flex-col justify-between border-[3px] border-black px-[8mm] py-[6.5mm] box-border relative overflow-hidden bg-white">
                                {/* Central Transparent Watermark Logo (72% ratio behind text) */}
                                {tcShowWatermark && (
                                  <div className="tc-watermark-bg absolute inset-0 flex items-center justify-center pointer-events-none z-0 overflow-hidden">
                                    <img 
                                      src={tcForm.schoolLogo || schoolLogo || DEFAULT_SCHOOL_EMBLEM_SVG} 
                                      alt="School Logo Watermark" 
                                      className="tc-watermark-img w-[72%] h-[72%] max-w-[72%] max-h-[72%] object-contain opacity-10 filter grayscale-0"
                                      style={{ opacity: 0.10 }}
                                    />
                                  </div>
                                )}

                                {/* Content Layer */}
                                <div className="tc-content-layer relative z-10 flex-1 flex flex-col justify-between h-full space-y-1">
                                  {/* Top Header */}
                                  <div className="border-b-2 border-slate-950 pb-1.5 relative">
                                    <div className="flex justify-between items-center mb-1 text-sm font-black text-slate-950">
                                      <span className="px-3 py-0.5 border-2 border-slate-950 rounded-full text-sm font-black bg-slate-100 text-slate-950">
                                        {copyLabel}
                                      </span>
                                      <span className="font-black text-slate-950">शिक्षा संहिता भाग - 3</span>
                                    </div>
                                    <h2 className="text-center text-[19px] font-black tracking-tight text-slate-950 uppercase whitespace-nowrap">शासकीय मॉडल उच्चतर माध्यमिक विद्यालय ब्लॉक - धार (जिला - धार) म.प्र.</h2>
                                    <div className="flex justify-between text-[15.5px] font-bold text-slate-800 mt-1">
                                      <span>डाइस कोड - 23250412727</span>
                                      <span>संस्था कोड - 521215</span>
                                    </div>
                                  </div>

                                  {/* Heading */}
                                  <div className="text-center my-3">
                                    <div className="inline-block border-2 border-slate-950 bg-slate-100 px-8 py-0.5 rounded-full shadow-sm">
                                      <h3 className="text-center text-[20.5px] font-black tracking-wider text-slate-950 uppercase m-0 p-0">स्थानांतरण प्रमाण पत्र</h3>
                                    </div>
                                  </div>

                                  {/* Outward, PEN, APAAR and Scholar No, Reg No, Samagra ID */}
                                  <div className="flex justify-between items-start text-[16px] font-bold text-slate-900 pb-1 mb-3">
                                    <div className="space-y-0.5">
                                      <div>जावक क्रमांक - <span className="font-bold text-slate-950 px-1 inline">{tcForm.outwardNo || ''}</span></div>
                                      <div>पेन (PEN) - <span className="font-bold text-slate-950 px-1 inline">{tcForm.penNumber || ''}</span></div>
                                      <div>अपार (APAAR) ID - <span className="font-bold text-slate-950 px-1 inline">{formatApaarId(tcForm.apaarId || '')}</span></div>
                                    </div>

                                    <div className="space-y-0.5 text-right">
                                      <div>स्का. रजि. नं. - <span className="font-bold text-slate-950 px-1 inline">{(tcForm.registerNo || tcForm.bookNo || '1').replace(/^(Register|रजिस्टर)\s*/i, '')}</span></div>
                                      <div>स्कॉलर क्रमांक - <span className="font-bold text-slate-950 px-1 inline">{tcForm.scholarNo || ''}</span></div>
                                      <div>विद्यार्थी समग्र - <span className="font-bold text-slate-950 px-1 inline">{tcForm.samagraId || ''}</span></div>
                                    </div>
                                  </div>

                                  {/* Main Paragraph matter */}
                                  <div className="tc-main-body-text text-[18.5px] text-justify text-slate-950 leading-[1.85] space-y-3 font-normal flex-1 flex flex-col justify-between mt-3 mb-1">
                                    <p className="indent-10">
                                      प्रमाणित किया जाता है कि श्री/कुमारी <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.studentName || ''}</span>{' '}
                                      पिता का नाम श्री <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.fatherName || ''}</span>{' '}
                                      माता का नाम श्रीमती <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.motherName || ''}</span>{' '}
                                      धर्म <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.religion || ''}</span>{' '}
                                      जाति <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.caste || ''}</span>{' '}
                                      उपजाति <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.subCaste || ''}</span>{' '}
                                      ने शासकीय मॉडल उच्चतर माध्यमिक विद्यालय ब्लॉक - धार (जिला - धार) म.प्र. मे कक्षा <span className="font-extrabold text-slate-950 px-1 inline">{normalizeClassName(tcForm.admissionClass) || ''}</span>{' '}
                                      माध्यम <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.admissionMedium || ''}</span>{' '}
                                      मे दिनांक <span className="font-extrabold text-slate-950 px-1 inline">{formatDateToDDMMYYYY(tcForm.admissionDate) || ''}</span>{' '}
                                      को प्रवेश लिया था। शाला मे प्रवेश पंजी क्रमांक <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.admissionRegNo || tcForm.scholarNo || ''}</span>{' '}
                                      अनुसार इनकी जन्म तिथि <span className="font-extrabold text-slate-950 px-1 inline">{formatDateToDDMMYYYY(tcForm.dob) || ''}</span>{' '}
                                      शब्दो मे <span className="font-extrabold text-slate-950 px-1 inline">{cleanDobInWords(tcForm.dobInWords || convertDateToHindiWords(tcForm.dob)) || ''}</span> है। विद्यार्थी की अंतिम वार्षिक कक्षोन्नति इस प्रकार है।
                                    </p>

                                    <p className="indent-10">
                                      कक्षा <span className="font-extrabold text-slate-950 px-1 inline">{normalizeClassName(tcForm.lastClass) || ''}</span>{' '}
                                      माध्यम <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.lastMedium || ''}</span>{' '}
                                      वर्ष <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.lastYear || ''}</span>{' '}
                                      मे अध्यनरत रहा/रही है।{' '}
                                      कक्षा <span className="font-extrabold text-slate-950 px-1 inline">{normalizeClassName(tcForm.examClass) || ''}</span>{' '}
                                      का परीक्षा परिणाम <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.examResult || ''}</span>{' '}
                                      रहा है।{' '}
                                      आज दिनांक <span className="font-extrabold text-slate-950 px-1 inline">{formatDateToDDMMYYYY(tcForm.tcIssueDate) || ''}</span>{' '}
                                      को शाला त्याग प्रमाण पत्र जारी किया जाता है।
                                    </p>

                                    {/* Character Certificate Section */}
                                    <div className="tc-charitra-section pt-1 mt-2">
                                      <div className="text-center my-2">
                                        <div className="inline-block border-2 border-slate-950 bg-slate-100 px-14 py-0.5 rounded-full shadow-sm min-w-[300px]">
                                          <h3 className="text-center text-[20.5px] font-black tracking-wider text-slate-950 uppercase m-0 p-0">चरित्र प्रमाण पत्र</h3>
                                        </div>
                                      </div>
                                      <p className="tc-charitra-text indent-10 leading-[1.85] text-[18.5px] font-normal mt-2.5">
                                        इस समयावधि में इनका कार्य -व्यवहार, चरित्र <span className="font-extrabold text-slate-950 px-1 inline">{tcForm.behavior || 'उत्तम'}</span> रहा है। संस्था इनके उज्ज्वल भविष्य की कामना करती है।
                                      </p>
                                    </div>

                                    {/* Flexible Gap for Principal Stamp and Signatures */}
                                    <div className="w-full flex-1 min-h-[16mm]"></div>
                                  </div>

                                  {/* Footer Signatures */}
                                  <div className="tc-footer-signatures w-full grid grid-cols-3 gap-2 mt-auto text-[15px] font-bold text-slate-950 pt-1 pb-0.5 items-end">
                                    <div className="space-y-0.5 text-left leading-tight pb-0.5">
                                      <div className="text-[15px] font-bold whitespace-nowrap leading-tight text-slate-950">स्थान - <span className="font-black text-slate-950">{tcForm.place || 'धार, जिला-धार (म.प्र.)'}</span></div>
                                      <div className="text-[15px] font-bold whitespace-nowrap leading-tight text-slate-950">दिनांक - <span className="font-black text-slate-950">{formatDateToDDMMYYYY(tcForm.tcIssueDate || tcForm.issueDate) || ''}</span></div>
                                    </div>
                                    <div className="text-center pb-0.5">
                                      <p className="font-black text-[16.5px] text-slate-950 whitespace-nowrap">स्कॉलर प्रभारी</p>
                                    </div>
                                    <div className="text-right leading-tight space-y-0.5 pb-0.5">
                                      <p className="font-black text-[16.5px] text-slate-950 whitespace-nowrap leading-tight">प्राचार्य</p>
                                      <p className="font-bold text-[13.5px] text-slate-950 whitespace-nowrap leading-tight">शासकीय मॉडल उ.मा. वि., धार</p>
                                      <p className="font-bold text-[13.5px] text-slate-950 whitespace-nowrap leading-tight">जिला - धार (म.प्र.)</p>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                  </div>

                </div>

                {/* Footer Controls */}
                <div className="px-4 py-3 sm:p-4 bg-slate-100 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap justify-end gap-2.5 sm:gap-3 shrink-0 tc-modal-footer">
                  <button
                    onClick={handleCloseTcModal}
                    className="px-4 sm:px-5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-all"
                  >
                    Close
                  </button>
                  <button
                    onClick={handlePrintTC}
                    className="px-4 sm:px-5 py-2 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-amber-500/10 cursor-pointer transition-all"
                  >
                    <Printer className="w-4 h-4" />
                    Print Certificate
                  </button>
                </div>

              </div>
            </div>
          )}

        </div>
      </main>

      {/* ==================== CATEGORY STUDENT DETAILS MODAL ==================== */}
      <AppModal
        isOpen={Boolean(categoryModalFilter)}
        onClose={() => setCategoryModalFilter(null)}
        zIndexClass="z-[9990]"
        maxWidthClass="max-w-4xl"
        plateClassName="overflow-hidden flex flex-col max-h-[88vh]"
      >
        {categoryModalFilter && (
          <>
            
            {/* Modal Header */}
            <div className={`p-5 ${
              categoryModalFilter.gender === 'Male'
                ? 'bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700'
                : 'bg-gradient-to-r from-pink-700 via-pink-600 to-rose-700'
            } text-white flex justify-between items-center shrink-0`}>
              <div className="flex items-center gap-3">
                {categoryModalFilter.gender === 'Male' ? (
                  <SchoolboyAvatarVector className="w-11 h-11 shrink-0 ring-2 ring-white/80 shadow-sm" />
                ) : (
                  <SchoolgirlAvatarVector className="w-11 h-11 shrink-0 ring-2 ring-white/80 shadow-sm" />
                )}
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {categoryModalFilter.session && categoryModalFilter.session !== 'ALL' && (
                      <span className="px-2.5 py-0.5 bg-amber-400 text-slate-950 rounded-md text-[11px] font-black uppercase shadow-2xs">
                        Session {categoryModalFilter.session}
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 bg-white/20 text-white rounded-md text-[11px] font-black uppercase">
                      {categoryModalFilter.className === 'ALL' ? 'All Classes' : `Class ${categoryModalFilter.className}`}
                    </span>
                    <span className="px-2.5 py-0.5 bg-white/20 text-white rounded-md text-[11px] font-black uppercase">
                      {categoryModalFilter.category === 'ALL' ? 'All Categories' : `Category ${categoryModalFilter.category}`}
                    </span>
                  </div>
                  <h3 className="text-base font-black tracking-tight mt-1 flex items-center gap-2">
                    <span>
                      {categoryModalFilter.gender === 'Male' ? 'Male' : 'Female'} Student List & Details
                    </span>
                  </h3>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setCategoryModalFilter(null)}
                className="p-2 hover:bg-white/20 rounded-full text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Subheader with search filter & count */}
            {(() => {
              const matchClass = (s: Student, tClass: string) => {
                if (!tClass || tClass === 'ALL') return true;
                const sNorm = normalizeClassName(s.className || (s as any).studentClass || '');
                const tNorm = normalizeClassName(tClass);
                if (sNorm && tNorm && sNorm === tNorm) return true;
                const sRaw = (s.className || (s as any).studentClass || '').toString().trim().toLowerCase();
                const tRaw = tClass.toString().trim().toLowerCase();
                if (sRaw === tRaw) return true;
                const sNum = sRaw.match(/\d+/)?.[0];
                const tNum = tRaw.match(/\d+/)?.[0];
                if (sNum && tNum && sNum === tNum) return true;
                return false;
              };

              const matchSession = (s: Student, tSession?: string) => {
                if (!tSession || tSession === 'ALL') return true;
                return getStudentSession(s) === tSession;
              };

              const matchCategory = (s: Student, tCat: string) => {
                if (!tCat || tCat === 'ALL') return true;
                return getStudentCategory(s) === tCat;
              };

              const matchGender = (s: Student, tGender: 'Male' | 'Female') => {
                return getStudentGender(s) === tGender;
              };

              const matchedStudents = allStudents.filter(s =>
                matchSession(s, categoryModalFilter.session) &&
                matchClass(s, categoryModalFilter.className) &&
                matchCategory(s, categoryModalFilter.category) &&
                matchGender(s, categoryModalFilter.gender)
              );

              const categoryMatcher = createStudentSearchMatcher(debouncedCategorySearchQuery);
              const filteredStudents = sortStudentsByScholarNo(
                debouncedCategorySearchQuery.trim()
                  ? matchedStudents.filter(categoryMatcher)
                  : matchedStudents
              );

              return (
                <>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                    <AnimatedSearchBox
                      className="flex-1 max-w-md"
                      hindiTranslit
                      placeholder="Search by student name, father name, mobile or scholar number..."
                      value={categoryModalSearch}
                      onChange={(e) => setCategoryModalSearch(e.target.value)}
                      onClear={() => setCategoryModalSearch('')}
                      size="md"
                    />
                    <div className="flex items-center gap-3">
                      <div className="text-xs font-extrabold text-slate-600 dark:text-slate-400">
                        Total: <span className="text-blue-600 dark:text-blue-400 font-black text-sm">{matchedStudents.length}</span> Students
                      </div>

                      {filteredStudents.length > 0 && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => printDatabaseRegister(
                              filteredStudents,
                              `CATEGORY REPORT • ${categoryModalFilter.className} ${categoryModalFilter.category} (${categoryModalFilter.gender})`
                            )}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                            title="Print Report List"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print List</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Student Table / List */}
                  <div className="p-4 overflow-y-auto flex-1 thin-glowing-scrollbar">
                    {filteredStudents.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 space-y-3 flex flex-col items-center justify-center">
                        <EmptyLedgerMagnifierVector className="w-24 h-24 mx-auto drop-shadow-md hover:scale-105 transition-transform cursor-pointer" />
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          {matchedStudents.length === 0 
                            ? `No ${categoryModalFilter.gender === 'Male' ? 'male' : 'female'} students found for selected criteria (${categoryModalFilter.session && categoryModalFilter.session !== 'ALL' ? `Session: ${categoryModalFilter.session}, ` : ''}Class: ${categoryModalFilter.className}, Category: ${categoryModalFilter.category}).`
                            : 'No matching student ledger records found.'}
                        </p>
                      </div>
                    ) : (
                      <div className="w-full flex flex-col overflow-x-auto">
                        <table className="w-full text-left text-xs min-w-[620px] border-collapse border border-slate-300 dark:border-slate-700 excel-grid-table">
                          <thead>
                            <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-black text-[11px] uppercase">
                              <th className="p-2.5 w-10 text-center border border-slate-300 dark:border-slate-700">
                                <input
                                  type="checkbox"
                                  checked={filteredStudents.length > 0 && filteredStudents.every(st => selectedStudents.has(getStudentSelectionToken(st)))}
                                  onChange={() => {
                                    const allTokens = filteredStudents.map(st => getStudentSelectionToken(st));
                                    const allSelected = allTokens.every(token => selectedStudents.has(token));
                                    setSelectedStudents(prev => {
                                      const next = new Set(prev);
                                      if (allSelected) {
                                        allTokens.forEach(token => next.delete(token));
                                      } else {
                                        allTokens.forEach(token => next.add(token));
                                      }
                                      return next;
                                    });
                                  }}
                                  className="w-4 h-4 text-blue-600 border-slate-300 dark:border-slate-700 rounded-md focus:ring-blue-500 cursor-pointer"
                                />
                              </th>
                              <th className="p-2.5 pl-3 w-12 text-center border border-slate-300 dark:border-slate-700">S.No.</th>
                              <th className="p-2.5 border border-slate-300 dark:border-slate-700">Scholar Number</th>
                              <th className="p-2.5 border border-slate-300 dark:border-slate-700">Student Name</th>
                              <th className="p-2.5 border border-slate-300 dark:border-slate-700">Father Name</th>
                              <th className="p-2.5 border border-slate-300 dark:border-slate-700">Class / Category</th>
                              <th className="p-2.5 border border-slate-300 dark:border-slate-700">Mobile / DOB</th>
                              <th className="p-2.5 text-center border border-slate-300 dark:border-slate-700">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredStudents.map((st, idx) => (
                              <tr key={st.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                <td className="p-2.5 text-center border border-slate-300 dark:border-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={selectedStudents.has(getStudentSelectionToken(st))}
                                    onChange={() => handleToggleSelectStudent(st)}
                                    className="w-4 h-4 text-blue-600 border-slate-300 dark:border-slate-700 rounded-md focus:ring-blue-500 cursor-pointer"
                                  />
                                </td>
                                <td className="p-2.5 pl-3 font-bold text-center text-slate-400 border border-slate-300 dark:border-slate-700">{idx + 1}</td>
                                <td className="p-2.5 border border-slate-300 dark:border-slate-700">
                                  <span className="font-mono font-black text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                                    {st.rollNumber || '-'}
                                  </span>
                                </td>
                                <td className="p-2.5 border border-slate-300 dark:border-slate-700">
                                  <div className="font-extrabold text-slate-900 dark:text-white">
                                    {st.studentName}
                                  </div>
                                </td>
                                <td className="p-2.5 font-bold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                                  {st.fatherName || '-'}
                                </td>
                                <td className="p-2.5 border border-slate-300 dark:border-slate-700">
                                  <span className="inline-flex items-center gap-1 font-extrabold text-[11px] text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-900/50">
                                    {normalizeClassName(st.className)} ({getStudentCategory(st)})
                                  </span>
                                </td>
                                <td className="p-2.5 text-slate-600 dark:text-slate-400 font-semibold border border-slate-300 dark:border-slate-700">
                                  <div>{st.mobile || 'मोबाइल -'}</div>
                                  <div className="text-[10px] text-slate-400">DOB: {formatDateToDDMMYYYY(st.dob) || '-'}</div>
                                </td>
                                <td className="p-2.5 text-center border border-slate-300 dark:border-slate-700">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCategoryModalFilter(null);
                                        setViewingStudent(st);
                                      }}
                                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                      title="View Profile"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-blue-600" />
                                      <span>View</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCategoryModalFilter(null);
                                        handleEditStudent(st);
                                      }}
                                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1 shadow-2xs cursor-pointer"
                                      title="Edit Details"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCategoryModalFilter(null);
                                        handleOpenTcModal(st);
                                      }}
                                      className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1 shadow-2xs cursor-pointer"
                                      title="Issue Transfer Certificate (TC)"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>TC</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}

            {/* Footer */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setCategoryModalFilter(null)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>

          </>
        )}
      </AppModal>

      {/* ==================== REGISTER INTERACTIVE PREVIEW MODAL ==================== */}
      {registerPreviewModalData && (
        <div 
          id="register-preview-modal-overlay" 
          className="modal-ceiling-overlay z-[9994] font-hindi"
        >
          <div className="modal-ceiling-plate w-full max-w-7xl h-full max-h-[94vh] flex flex-col overflow-hidden text-white bg-slate-900/95">
            
            {/* Modal Header Controls Bar */}
            <div className="p-4 bg-slate-850 border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-3 shrink-0 no-print">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-2xl shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm sm:text-base text-white tracking-tight flex items-center gap-2 truncate">
                    <span>{registerPreviewModalData.title}</span>
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 font-medium">
                    <span>Total Students: <span className="text-blue-400 font-bold">{registerPreviewModalData.list.length}</span></span>
                    <span>•</span>
                    <span>A4 Landscape Preview</span>
                    <span>•</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-300 font-semibold">Entries / Page:</span>
                      <select 
                        value={registerItemsPerPage} 
                        onChange={(e) => setRegisterItemsPerPage(Number(e.target.value))}
                        className="bg-slate-800 text-white border border-slate-700 rounded-lg px-2 py-0.5 text-xs font-bold focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value={15}>15 per page</option>
                        <option value={20}>20 per page (Standard)</option>
                        <option value={25}>25 per page</option>
                        <option value={30}>30 per page</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons: Download PDF, Print, Close */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadRegisterPdfFromModal}
                  disabled={isDownloadingRegisterPdf}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>{isDownloadingRegisterPdf ? 'Generating PDF...' : 'Download PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    document.body.classList.add('print-landscape-mode');
                    let styleEl = document.getElementById('register-landscape-print-style');
                    if (!styleEl) {
                      styleEl = document.createElement('style');
                      styleEl.id = 'register-landscape-print-style';
                      styleEl.innerHTML = '@media print { @page { size: A4 landscape !important; margin: 0mm !important; } }';
                      document.head.appendChild(styleEl);
                    }
                    window.print();
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer transition-all"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRegisterPreviewModalData(null)}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                  title="Close Modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body / Register Table Preview */}
            <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-950/60 custom-scrollbar flex flex-col items-center gap-6">
              <div id="register-preview-sheets-container" className="flex flex-col gap-6 w-full max-w-[297mm]">
                {(() => {
                  const itemsPerPage = registerItemsPerPage;
                  const totalPages = Math.ceil(registerPreviewModalData.list.length / itemsPerPage) || 1;
                  const pages = [];
                  for (let p = 0; p < totalPages; p++) {
                    const pageItems = registerPreviewModalData.list.slice(p * itemsPerPage, (p + 1) * itemsPerPage);
                    pages.push(
                      <div 
                        key={p} 
                        className="register-preview-page-sheet bg-white text-slate-900 rounded-2xl shadow-xl p-6 w-full min-h-[200mm] flex flex-col justify-between border border-slate-200 font-hindi"
                      >
                        <div>
                          {/* Sheet Header */}
                          <div className="text-center pb-3 border-b-2 border-slate-900 mb-3">
                            <h2 className="text-lg font-black text-slate-950 uppercase tracking-wide">
                              Govt. Model Higher Secondary School, Dhar (M.P.)
                            </h2>
                            <p className="text-sm font-bold text-slate-700 mt-0.5 font-hindi">
                              {registerPreviewModalData.title}
                            </p>
                          </div>

                          <div className="w-full flex flex-col overflow-x-auto">
                            <table className="w-full text-xs text-left border-collapse border border-slate-900">
                              <thead>
                                <tr className="bg-slate-100 text-slate-900 border-b border-slate-900 font-bold">
                                  <th className="border border-slate-900 px-2 py-1 text-center w-10">S.No</th>
                                  <th className="border border-slate-900 px-2 py-1 text-center">Scholar No</th>
                                  <th className="border border-slate-900 px-2 py-1">Student Name</th>
                                  <th className="border border-slate-900 px-2 py-1">Father's Name</th>
                                  <th className="border border-slate-900 px-2 py-1">Mother's Name</th>
                                  <th className="border border-slate-900 px-2 py-1 text-center">Class / Sec</th>
                                  <th className="border border-slate-900 px-2 py-1 text-center">Category</th>
                                  <th className="border border-slate-900 px-2 py-1 text-center">Mobile</th>
                                </tr>
                              </thead>
                              <tbody>
                                {pageItems.map((st, idx) => (
                                  <tr key={st.id || idx} className="border-b border-slate-800 hover:bg-slate-50">
                                    <td className="border border-slate-900 px-2 py-1 text-center font-bold">{p * itemsPerPage + idx + 1}</td>
                                    <td className="border border-slate-900 px-2 py-1 text-center font-mono font-bold">{st.rollNumber || (st as any).scholarNo || st.generatedTcDetails?.scholarNo || '-'}</td>
                                    <td className="border border-slate-900 px-2 py-1 font-bold">{st.studentName || (st as any).name || '-'}</td>
                                    <td className="border border-slate-900 px-2 py-1">{st.fatherName || '-'}</td>
                                    <td className="border border-slate-900 px-2 py-1">{st.motherName || '-'}</td>
                                    <td className="border border-slate-900 px-2 py-1 text-center font-semibold">{[st.className || (st as any).class, st.section].filter(Boolean).join(' ') || '-'}</td>
                                    <td className="border border-slate-900 px-2 py-1 text-center font-medium">{formatCategoryHindi(st.caste) || '-'}</td>
                                    <td className="border border-slate-900 px-2 py-1 text-center font-mono">{st.mobile || '-'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {/* Sheet Footer */}
                        <div className="pt-3 border-t border-slate-300 flex justify-between text-xs text-slate-600 font-bold">
                          <span>Page {p + 1} of {totalPages}</span>
                          <span>Sign of Class Teacher / Principal</span>
                        </div>
                      </div>
                    );
                  }
                  return pages;
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GLOBAL PORTAL CONFIRMATION MODAL (replaces native browser confirm dialogs) */}
      <AppConfirmModal
        isOpen={Boolean(appConfirmDialog)}
        title={appConfirmDialog?.title || ''}
        message={appConfirmDialog?.message || null}
        tone={appConfirmDialog?.tone || 'warning'}
        confirmLabel={isAppConfirmRunning ? 'Processing...' : (appConfirmDialog?.confirmLabel || 'Confirm')}
        cancelLabel="Cancel"
        icon={<AlertCircle className="w-5 h-5" />}
        isLoading={isAppConfirmRunning}
        zIndexClass="z-[10000]"
        onCancel={() => {
          if (!isAppConfirmRunning) setAppConfirmDialog(null);
        }}
        onConfirm={async () => {
          if (!appConfirmDialog || isAppConfirmRunning) return;
          setIsAppConfirmRunning(true);
          try {
            await appConfirmDialog.onConfirm();
          } finally {
            setIsAppConfirmRunning(false);
            setAppConfirmDialog(null);
          }
        }}
      />

      {/* FLOATING TOP-RIGHT TOAST NOTIFICATION */}
      {renderToastNotification()}
    </div>
  );
};

