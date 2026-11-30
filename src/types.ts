/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ScholarRegisterClassRow {
  classLabel: string;
  admissionDate: string;
  leavingDate: string;
  schoolDays: string;
  presentDays: string;
  studentsInClass: string;
  annualExamRollNo: string;
  conductAndProgress: string;
  principalSignature: string;
}

export interface ScholarRegisterPageData {
  pageNumber?: string;
  enrollmentNo?: string;
  aadharNo?: string;
  previousSchool?: string;
  dobInWords?: string;
  fatherRelation?: string;
  motherTongue?: string;
  medium?: string;
  occupation?: string;
  altMobile?: string;
  leavingReason?: string;
  casteReligionText?: string;
  classRows?: ScholarRegisterClassRow[];
  footerDate?: string;
  updatedAt?: number;
}

export interface Student {
  id?: number | string; // Auto-incremented in IndexedDB or temporary identifier
  studentName: string; // Required
  fatherName: string; // Required
  motherName: string; // Optional
  admissionDate: string; // YYYY-MM-DD, Optional/Required
  className: string; // Required
  section: string; // Optional
  rollNumber: string; // Optional
  scholarNo?: string; // Optional alias for scholar / roll number
  dob: string; // YYYY-MM-DD, Optional
  gender: string; // Optional
  mobile: string; // Optional
  address: string; // Optional
  tcIssueDate: string; // YYYY-MM-DD, Optional
  samagraId: string; // Unique, Optional
  penNumber: string; // Unique, Optional
  apaarId: string; // Unique, Optional
  religion?: string; // Optional
  caste?: string; // Optional
  subCaste?: string; // Optional
  lastClassStudy?: string; // Optional
  lastClassYear?: string; // Optional
  lastClassResult?: string; // Optional: 'उत्तीर्ण' | 'अनुत्तीर्ण' | 'पूरक'
  isTcGenerated?: boolean; // Optional: boolean flag if TC was issued
  tcGeneratedAt?: number; // Optional: timestamp of TC generation
  generatedTcDetails?: Record<string, any>; // Optional: saved TC form details
  scholarRegisterPage?: ScholarRegisterPageData; // Optional: digital Scholar Register individual page details
  isDeleted?: boolean; // Optional: tombstone flag for server sync
  remarks: string; // Optional
  createdAt: number; // Timestamp
  updatedAt: number; // Timestamp
}

export interface UserPermissions {
  canAddStudent: boolean;
  canEditStudent: boolean;
  canDeleteStudent: boolean;
  canGenerateTC: boolean;
  canManageUsers: boolean;
  canBackupRestore: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canExport?: boolean;
  canAccessDashboard?: boolean;
  canAccessDirectory?: boolean;
  canAccessAddStudent?: boolean;
  canAccessOcr?: boolean;
  canAccessRegisters?: boolean;
  canAccessTc?: boolean;
  canAccessUsers?: boolean;
  canAccessBackup?: boolean;
  canAccessSettings?: boolean;
}

export interface AppUser {
  id: string; // Username / User ID
  username: string;
  fullName: string;
  email?: string;
  passwordHash: string; // Plaintext or hashed password stored locally
  role: 'Admin' | 'Operator';
  permissions: UserPermissions;
  createdAt: number;
  updatedAt?: number;
}

export type ViewMode = 'card' | 'table';

export interface SearchFilters {
  query: string;
  className: string;
  section: string;
  gender: string;
  religion?: string;
  caste?: string;
  subCaste?: string;
  missingField?: string;
  sortBy: 'studentName' | 'className' | 'admissionDate' | 'createdAt' | 'rollNumber' | 'caste' | 'subCaste';
  sortOrder: 'asc' | 'desc';
}

export interface ImportSummary {
  fileName: string;
  totalParsed: number;
  totalImported: number;
  totalSkipped: number;
  skippedDuplicates: string[]; // names/IDs of skipped students
}

export interface BackupHistoryItem {
  id: number;
  timestamp: number;
  version: number;
  recordCount: number;
  type: 'auto' | 'manual';
  fileName?: string;
}

export interface DatabaseBackupPayload {
  version: number;
  timestamp: number;
  students: Student[];
  changeCounter: number;
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'system';
  primaryColor: string; // e.g. Blue, Violet, Amber, Emerald
  automaticBackupLimit: number; // default 20 changes
}

export interface StudentRegister {
  id: string;
  name: string; // e.g. "Register 1"
  registerNumber: number; // e.g. 1
  scholarFrom: number; // e.g. 1
  scholarTo: number; // e.g. 266
  description?: string;
  status: 'active' | 'inactive';
  createdAt?: number;
}

export interface StudentAuditLog {
  id: string;
  timestamp: number;
  dateStr: string;
  userId: string;
  userName: string;
  device: string;
  browser: string;
  module: string;
  source: string;
  action: 'Create' | 'Edit' | 'Delete' | 'Import' | 'Restore' | 'Backup' | 'Sync' | 'Wipe';
  studentId?: string | number;
  studentName?: string;
  scholarNo?: string;
  details: string;
}

export type GeminiModelLifecycleStatus = 
  | 'DISCOVERED'
  | 'VALIDATING'
  | 'ACTIVE'
  | 'UNAVAILABLE'
  | 'DEPRECATED'
  | 'RETIRED'
  | 'FAILED_VALIDATION';

export interface GeminiModelCapabilities {
  textGeneration: boolean;
  multimodal: boolean;
  structuredJson: boolean;
  streaming: boolean;
  documentUnderstanding: boolean;
}

export interface GeminiModelInfo {
  id: string;
  rawName: string;
  displayName: string;
  family: 'flash' | 'pro' | 'flash-lite' | 'embedding' | 'image' | 'video' | 'tts' | 'live' | 'other';
  version: number;
  capabilities: GeminiModelCapabilities;
  status: GeminiModelLifecycleStatus;
  releaseStatus: 'ga' | 'preview' | 'experimental' | 'latest';
  priority: number;
  lastDiscovered: number;
  lastValidated?: number;
  lastError?: string | null;
  fallbackEligibility: boolean;
  isAvailable: boolean;
  description?: string;
}

export interface GeminiModelRegistryState {
  activeModels: GeminiModelInfo[];
  allModels: GeminiModelInfo[];
  enabledModelIds?: string[];
  preferredModelId: string;
  lastDiscoveryTimestamp: number;
  lastValidationTimestamp: number;
  discoverySource: 'official_api' | 'cached_registry';
  totalDiscovered: number;
  totalActive: number;
  fallbackChain: string[];
  lifecycleLogs: Array<{ timestamp: number; event: string; details: string }>;
}


