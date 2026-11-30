import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Save,
  X,
  Printer,
  Trash2,
  RotateCcw,
  Plus,
  Search,
  Check,
  AlertTriangle,
  FilePlus2,
} from 'lucide-react';
import type { Student, ScholarRegisterClassRow, ScholarRegisterPageData } from '../types';
import HindiTranslitInput from './HindiTranslitInput';
import { formatApaarId, formatPenNumber, formatSamagraId, cleanIdValue } from '../lib/idFormatters';
import { formatCategoryHindi } from '../lib/categoryStandardizer';
import { AppModal } from './AppModal';

interface ScholarRegisterPageProps {
  student: Student;
  allStudents: Student[];
  onSelectStudent: (student: Student) => void;
  onSaveStudentPage: (updatedStudent: Student) => Promise<void>;
  onResetStudentPage: (student: Student) => Promise<void>;
  onDeleteStudent?: (student: Student) => void;
  canEdit?: boolean;
  canDelete?: boolean;
}

const HINDI_NUMBERS_LOCAL: Record<number, string> = {
  1: 'एक', 2: 'दो', 3: 'तीन', 4: 'चार', 5: 'पाँच', 6: 'छह', 7: 'सात', 8: 'आठ', 9: 'नौ', 10: 'दस',
  11: 'ग्यारह', 12: 'बारह', 13: 'तेरह', 14: 'चौदह', 15: 'पंद्रह', 16: 'सोलह', 17: 'सत्रह', 18: 'अठारह', 19: 'उन्नीस', 20: 'बीस',
  21: 'इक्कीस', 22: 'बाईस', 23: 'तेईस', 24: 'चौबीस', 25: 'पच्चीस', 26: 'छब्बीस', 27: 'सत्ताईस', 28: 'अट्ठाईस', 29: 'उनतीस', 30: 'तीस',
  31: 'इकतीस', 32: 'बत्तीस', 33: 'तैंतीस', 34: 'चौंतीस', 35: 'पैंतीस', 36: 'छत्तीस', 37: 'सैंतीस', 38: 'अड़तीस', 39: 'उनतालीस', 40: 'चालीस',
  41: 'इकतालीस', 42: 'बयालीस', 43: 'तैंतालीस', 44: 'चवालीस', 45: 'पैंतालीस', 46: 'छियालीस', 47: 'सैंतालीस', 48: 'अड़तालीस', 49: 'उनचास', 50: 'पचास',
  51: 'इक्यावन', 52: 'बावन', 53: 'तिरेपन', 54: 'चौवन', 55: 'पचपन', 56: 'छप्पन', 57: 'सत्तावन', 58: 'अट्ठावन', 59: 'उनसठ', 60: 'साठ',
  61: 'इकसठ', 62: 'बासठ', 63: 'तिरसठ', 64: 'चौंसठ', 65: 'पैंसठ', 66: 'छियासठ', 67: 'सरसठ', 68: 'अड़सठ', 69: 'उनहत्तर', 70: 'सत्तर',
  71: 'इकहत्तर', 72: 'बहत्तर', 73: 'तिहत्तर', 74: 'चौहत्तर', 75: 'पचहत्तर', 76: 'छहत्तर', 77: 'सतहत्तर', 78: 'अठहत्तर', 79: 'उन्यासी', 80: 'अस्सी',
  81: 'इक्यासी', 82: 'बयासी', 83: 'तिरासी', 84: 'चौरासी', 85: 'पचासी', 86: 'छियासी', 87: 'सत्तासी', 88: 'अठासी', 89: 'नवासी', 90: 'नब्बे',
  91: 'इक्यानवे', 92: 'बानवे', 93: 'तिरानवे', 94: 'चौरानवे', 95: 'पंचानवे', 96: 'छियानवे', 97: 'सत्तानवे', 98: 'अट्ठानवे', 99: 'निन्यानवे',
};

const HINDI_MONTHS_LOCAL: Record<number, string> = {
  1: 'जनवरी', 2: 'फरवरी', 3: 'मार्च', 4: 'अप्रैल', 5: 'मई', 6: 'जून',
  7: 'जुलाई', 8: 'अगस्त', 9: 'सितंबर', 10: 'अक्टूबर', 11: 'नवंबर', 12: 'दिसंबर',
};

function formatDateDDMMYYYY(val?: string | null): string {
  if (!val) return '';
  let str = String(val).trim();
  if (!str) return '';
  if (str.includes('T')) str = str.split('T')[0];
  if (/^\d{2}-\d{2}-\d{4}$/.test(str)) return str;
  const ymd = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymd) return `${ymd[3].padStart(2, '0')}-${ymd[2].padStart(2, '0')}-${ymd[1]}`;
  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) return `${dmy[1].padStart(2, '0')}-${dmy[2].padStart(2, '0')}-${dmy[3]}`;
  return str;
}

function parseDateToYYYYMMDDLocal(val?: string | null): string {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return str;
}

function convertDobToHindiWords(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.trim().split(/[-/]/);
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
  if (isNaN(day) || isNaN(month) || isNaN(year) || day < 1 || day > 31 || month < 1 || month > 12) {
    return '';
  }
  const dayWord = HINDI_NUMBERS_LOCAL[day] || String(day);
  const monthWord = HINDI_MONTHS_LOCAL[month] || String(month);
  let yearWord = String(year);
  if (year >= 2000 && year < 2100) {
    const rem = year - 2000;
    yearWord = rem === 0 ? 'दो हजार' : `दो हजार ${HINDI_NUMBERS_LOCAL[rem] || rem}`;
  } else if (year >= 1900 && year < 2000) {
    const rem = year - 1900;
    yearWord = rem === 0 ? 'उन्नीस सौ' : `उन्नीस सौ ${HINDI_NUMBERS_LOCAL[rem] || rem}`;
  }
  return `${dayWord} ${monthWord} ${yearWord}`.replace(/\s+/g, ' ').trim();
}

function formatAadharDisplay(val?: string | null): string {
  if (!val) return '';
  const digits = val.replace(/\D/g, '').slice(0, 12);
  if (digits.length === 12) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`;
  }
  return val.trim();
}

function detectRomanClassIndex(className?: string): number {
  const raw = String(className || '').trim().toLowerCase();
  if (!raw) return -1;
  if (/\b12\b|12th|\bxii\b|बारहवी|कक्षा\s*12/.test(raw)) return 3;
  if (/\b11\b|11th|\bxi\b|ग्यारहवी|कक्षा\s*11/.test(raw)) return 2;
  if (/\b10\b|10th|\bx\b|दसवी|कक्षा\s*10/.test(raw)) return 1;
  if (/\b9\b|9th|\bix\b|नवमी|कक्षा\s*9/.test(raw)) return 0;
  return -1;
}

function toRomanClassLabel(rawClass?: string | null): string {
  if (!rawClass) return '';
  let str = String(rawClass)
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .trim();
  if (!str) return '';

  // Remove any trailing section suffix such as "(A)", "(B)", "(Sec A)", etc.
  str = str.replace(/\s*\(\s*(?:sec(?:tion)?\s*)?[A-Za-z]\s*\)\s*$/i, '').trim();
  if (!str) return '';

  const lower = str.toLowerCase();
  if (/(?<!\d)12(?!\d)|\b12th\b|\bxii\b|बारहवीं|बारहवी|द्वादश|\btwelfth\b/.test(lower)) return 'XII';
  if (/(?<!\d)11(?!\d)|\b11th\b|\bxi\b|ग्यारहवीं|ग्यारहवी|एकादश|\beleventh\b/.test(lower)) return 'XI';
  if (/(?<!\d)10(?!\d)|\b10th\b|\bx\b|दसवीं|दसवी|दशम|\btenth\b/.test(lower)) return 'X';
  if (/(?<!\d)9(?!\d)|\b9th\b|\bix\b|नौवीं|नौवी|नवीं|नवी|नवमी|\bninth\b/.test(lower)) return 'IX';
  if (/(?<!\d)8(?!\d)|\b8th\b|\bviii\b|आठवीं|आठवी|अष्टम|\beighth\b/.test(lower)) return 'VIII';
  if (/(?<!\d)7(?!\d)|\b7th\b|\bvii\b|सातवीं|सातवी|सप्तम|\bseventh\b/.test(lower)) return 'VII';
  if (/(?<!\d)6(?!\d)|\b6th\b|\bvi\b|छठी|छठवीं|छठवी|छटी|षष्ठम|\bsixth\b/.test(lower)) return 'VI';
  if (/(?<!\d)5(?!\d)|\b5th\b|\bv\b|पांचवीं|पाँचवीं|पांचवी|पाँचवी|पंचम|\bfifth\b/.test(lower)) return 'V';
  if (/(?<!\d)4(?!\d)|\b4th\b|\biv\b|चौथी|चतुर्थ|\bfourth\b/.test(lower)) return 'IV';
  if (/(?<!\d)3(?!\d)|\b3rd\b|\biii\b|तीसरी|तृतीय|\bthird\b/.test(lower)) return 'III';
  if (/(?<!\d)2(?!\d)|\b2nd\b|\bii\b|दूसरी|द्वितीय|\bsecond\b/.test(lower)) return 'II';
  if (/(?<!\d)1(?!\d)|\b1st\b|\bi\b|पहली|प्रथम|\bfirst\b/.test(lower)) return 'I';

  return str;
}

function createEmptyClassRow(classLabel = ''): ScholarRegisterClassRow {
  return {
    classLabel,
    admissionDate: '',
    leavingDate: '',
    schoolDays: '',
    presentDays: '',
    studentsInClass: '',
    annualExamRollNo: '',
    conductAndProgress: '',
    principalSignature: '',
  };
}

function buildDefaultClassRows(student: Student): ScholarRegisterClassRow[] {
  const rows: ScholarRegisterClassRow[] = [
    createEmptyClassRow('IX'),
    createEmptyClassRow('X'),
    createEmptyClassRow('XI'),
    createEmptyClassRow('XII'),
    createEmptyClassRow(''),
    createEmptyClassRow(''),
  ];

  const admIdx = detectRomanClassIndex(student.className);
  const admDateFormatted = formatDateDDMMYYYY(student.admissionDate);
  const tcDateFormatted = formatDateDDMMYYYY(student.tcIssueDate);

  if (admIdx >= 0) {
    if (admDateFormatted) {
      rows[admIdx].admissionDate = admDateFormatted;
    }
  } else if (student.className && student.className.trim()) {
    rows[4].classLabel = toRomanClassLabel(student.className);
    if (admDateFormatted) rows[4].admissionDate = admDateFormatted;
  }

  const lastIdx = detectRomanClassIndex(student.lastClassStudy);
  if (lastIdx >= 0) {
    if (tcDateFormatted) {
      rows[lastIdx].leavingDate = tcDateFormatted;
    }
    if (student.lastClassResult) {
      rows[lastIdx].conductAndProgress = student.lastClassResult;
    }
  } else if (admIdx >= 0) {
    if (tcDateFormatted && !rows[admIdx].leavingDate) {
      rows[admIdx].leavingDate = tcDateFormatted;
    }
    if (student.lastClassResult && !rows[admIdx].conductAndProgress) {
      rows[admIdx].conductAndProgress = student.lastClassResult;
    }
  }

  return rows;
}

function buildDefaultCasteReligionText(student: Student): string {
  const religion = (student.religion || '').trim();
  const caste = formatCategoryHindi(student.caste) || (student.caste || '').trim();
  const subCaste = (student.subCaste || '').trim();
  const line1 = [religion, caste].filter(Boolean).join(' - ');
  if (line1 && subCaste) return `${line1}\n${subCaste}`;
  return line1 || subCaste;
}

interface PageFormState {
  pageNumber: string;
  enrollmentNo: string;
  scholarNo: string;
  aadharNo: string;
  samagraId: string;
  studentName: string;
  dob: string;
  casteReligionText: string;
  previousSchool: string;
  apaarId: string;
  penNumber: string;
  dobInWords: string;
  fatherName: string;
  motherName: string;
  motherTongue: string;
  medium: string;
  occupation: string;
  address: string;
  phone: string;
  altMobile: string;
  admissionDate: string;
  leavingDate: string;
  leavingReason: string;
  classRows: ScholarRegisterClassRow[];
  footerDate: string;
}

function buildPageFormState(student: Student): PageFormState {
  const saved: ScholarRegisterPageData = student.scholarRegisterPage || {};
  const dobFormatted = formatDateDDMMYYYY(student.dob);
  const autoDobWords = convertDobToHindiWords(dobFormatted);
  const scholarVal = String(student.rollNumber || student.scholarNo || '').trim();

  const savedRows =
    Array.isArray(saved.classRows) && saved.classRows.length > 0
      ? saved.classRows.map((r) => ({
          classLabel: toRomanClassLabel(r.classLabel),
          admissionDate: r.admissionDate || '',
          leavingDate: r.leavingDate || '',
          schoolDays: r.schoolDays || '',
          presentDays: r.presentDays || '',
          studentsInClass: r.studentsInClass || '',
          annualExamRollNo: r.annualExamRollNo || '',
          conductAndProgress: r.conductAndProgress || '',
          principalSignature: r.principalSignature || '',
        }))
      : buildDefaultClassRows(student);

  return {
    pageNumber: saved.pageNumber || '',
    enrollmentNo: saved.enrollmentNo || '',
    scholarNo: scholarVal,
    aadharNo: saved.aadharNo || '',
    samagraId: formatSamagraId(student.samagraId),
    studentName: student.studentName || '',
    dob: dobFormatted,
    casteReligionText:
      saved.casteReligionText !== undefined && saved.casteReligionText !== ''
        ? saved.casteReligionText
        : buildDefaultCasteReligionText(student),
    previousSchool: saved.previousSchool || '',
    apaarId: formatApaarId(student.apaarId),
    penNumber: formatPenNumber(student.penNumber),
    dobInWords:
      saved.dobInWords !== undefined && saved.dobInWords !== ''
        ? saved.dobInWords
        : autoDobWords,
    fatherName:
      saved.fatherRelation !== undefined && saved.fatherRelation !== ''
        ? saved.fatherRelation
        : student.fatherName || '',
    motherName: student.motherName || '',
    motherTongue: saved.motherTongue !== undefined ? saved.motherTongue : 'हिन्दी',
    medium: saved.medium !== undefined ? saved.medium : 'हिन्दी',
    occupation: saved.occupation || '',
    address: student.address || '',
    phone: student.mobile || '',
    altMobile: saved.altMobile || '',
    admissionDate: formatDateDDMMYYYY(student.admissionDate),
    leavingDate: formatDateDDMMYYYY(student.tcIssueDate),
    leavingReason: saved.leavingReason || '',
    classRows: savedRows,
    footerDate: saved.footerDate || '',
  };
}

export const ScholarRegisterPage: React.FC<ScholarRegisterPageProps> = ({
  student,
  allStudents,
  onSelectStudent,
  onSaveStudentPage,
  onResetStudentPage,
  onDeleteStudent,
  canEdit = true,
  canDelete = true,
}) => {
  const [form, setForm] = useState<PageFormState>(() => buildPageFormState(student));
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [printGreenPaper, setPrintGreenPaper] = useState(true);
  const [showChangeDropdown, setShowChangeDropdown] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [dobWordsManuallyEdited, setDobWordsManuallyEdited] = useState(false);
  const changeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setForm(buildPageFormState(student));
    setIsEditing(false);
    setDobWordsManuallyEdited(Boolean(student.scholarRegisterPage?.dobInWords));
    setShowDeleteDialog(false);
  }, [student]);

  useEffect(() => {
    if (!showChangeDropdown) return;
    const handleOutside = (e: MouseEvent) => {
      if (changeMenuRef.current && !changeMenuRef.current.contains(e.target as Node)) {
        setShowChangeDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showChangeDropdown]);

  const currentIdx = useMemo(() => {
    return allStudents.findIndex(
      (s) =>
        (s.id !== undefined && student.id !== undefined && String(s.id) === String(student.id)) ||
        (s.rollNumber && student.rollNumber && s.rollNumber === student.rollNumber)
    );
  }, [allStudents, student]);

  const prevStudent = currentIdx > 0 ? allStudents[currentIdx - 1] : null;
  const nextStudent =
    currentIdx >= 0 && currentIdx < allStudents.length - 1 ? allStudents[currentIdx + 1] : null;

  const filteredSwitchStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return allStudents.slice(0, 40);
    return allStudents
      .filter((s) => {
        const sch = String(s.rollNumber || s.scholarNo || '').toLowerCase();
        const name = String(s.studentName || '').toLowerCase();
        const father = String(s.fatherName || '').toLowerCase();
        return sch.includes(q) || name.includes(q) || father.includes(q);
      })
      .slice(0, 40);
  }, [allStudents, studentSearch]);

  const updateField = <K extends keyof PageFormState>(key: K, value: PageFormState[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'dob' && !dobWordsManuallyEdited) {
        const autoWords = convertDobToHindiWords(String(value || ''));
        if (autoWords) {
          next.dobInWords = autoWords;
        }
      }
      return next;
    });
  };

  const updateClassRow = (rowIdx: number, field: keyof ScholarRegisterClassRow, value: string) => {
    setForm((prev) => {
      const nextRows = prev.classRows.map((row, i) =>
        i === rowIdx ? { ...row, [field]: value } : row
      );
      return { ...prev, classRows: nextRows };
    });
  };

  const handleAddClassRow = () => {
    setForm((prev) => ({
      ...prev,
      classRows: [...prev.classRows, createEmptyClassRow('')],
    }));
  };

  const handleRemoveClassRow = (rowIdx: number) => {
    setForm((prev) => {
      if (prev.classRows.length <= 4) {
        // Keep base 4 rows (IX-XII), just clear values
        const cleared = prev.classRows.map((r, i) =>
          i === rowIdx ? { ...createEmptyClassRow(r.classLabel) } : r
        );
        return { ...prev, classRows: cleared };
      }
      return {
        ...prev,
        classRows: prev.classRows.filter((_, i) => i !== rowIdx),
      };
    });
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const cleanScholar = form.scholarNo.trim();
      const pageData: ScholarRegisterPageData = {
        pageNumber: form.pageNumber.trim(),
        enrollmentNo: form.enrollmentNo.trim(),
        aadharNo: formatAadharDisplay(form.aadharNo),
        previousSchool: form.previousSchool.trim(),
        dobInWords: form.dobInWords.trim(),
        fatherRelation: form.fatherName.trim(),
        motherTongue: form.motherTongue.trim(),
        medium: form.medium.trim(),
        occupation: form.occupation.trim(),
        altMobile: form.altMobile.trim(),
        leavingReason: form.leavingReason.trim(),
        casteReligionText: form.casteReligionText.trim(),
        classRows: form.classRows,
        footerDate: form.footerDate.trim(),
        updatedAt: Date.now(),
      };

      const updatedStudent: Student = {
        ...student,
        rollNumber: cleanScholar || student.rollNumber,
        scholarNo: cleanScholar || student.rollNumber,
        studentName: form.studentName.trim() || student.studentName,
        dob: parseDateToYYYYMMDDLocal(form.dob),
        samagraId: cleanIdValue(form.samagraId),
        apaarId: cleanIdValue(form.apaarId),
        penNumber: cleanIdValue(form.penNumber),
        fatherName: form.fatherName.trim() || student.fatherName,
        motherName: form.motherName.trim(),
        address: form.address.trim(),
        mobile: form.phone.trim(),
        admissionDate: parseDateToYYYYMMDDLocal(form.admissionDate),
        tcIssueDate: parseDateToYYYYMMDDLocal(form.leavingDate),
        scholarRegisterPage: pageData,
        updatedAt: Date.now(),
      };

      await onSaveStudentPage(updatedStudent);
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setForm(buildPageFormState(student));
    setDobWordsManuallyEdited(Boolean(student.scholarRegisterPage?.dobInWords));
    setIsEditing(false);
  };

  const handlePrint = async () => {
    if (isEditing) {
      await handleSave();
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  const handleQuickClickToEdit = () => {
    if (canEdit && !isEditing) {
      setIsEditing(true);
    }
  };

  const isBaseRomanLabel = (label: string) =>
    ['IX', 'X', 'XI', 'XII'].includes(label.trim().toUpperCase());

  return (
    <div className="flex flex-col w-full">
      {/* ==================== HINDI ACTION TOOLBAR (NO-PRINT) ==================== */}
      <div className="no-print bg-emerald-50/95 dark:bg-slate-900 border-b border-emerald-200 dark:border-slate-800 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-20">
        {/* Left: Student Switcher (बदलें / पिछला / अगला) */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={!prevStudent}
            onClick={() => prevStudent && onSelectStudent(prevStudent)}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-slate-700 text-emerald-900 dark:text-slate-200 text-xs font-bold flex items-center gap-1 hover:bg-emerald-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            title="पिछला विद्यार्थी पृष्ठ"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>पिछला</span>
          </button>

          <div className="relative" ref={changeMenuRef}>
            <button
              type="button"
              onClick={() => {
                setShowChangeDropdown((v) => !v);
                setStudentSearch('');
              }}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-emerald-300 dark:border-slate-700 text-emerald-950 dark:text-white text-xs font-extrabold flex items-center gap-1.5 hover:bg-emerald-100/70 dark:hover:bg-slate-700 cursor-pointer"
              title="विद्यार्थी बदलें या खोजें"
            >
              <Search className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>
                बदलें ({currentIdx >= 0 ? `${currentIdx + 1}/${allStudents.length}` : allStudents.length})
              </span>
            </button>

            {showChangeDropdown && (
              <div className="absolute left-0 mt-1.5 w-72 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden">
                <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                  <input
                    type="text"
                    autoFocus
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="स्कालर क्र. या नाम से खोजें..."
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSwitchStudents.length > 0 ? (
                    filteredSwitchStudents.map((st, idx) => {
                      const isCurr =
                        st.id !== undefined &&
                        student.id !== undefined &&
                        String(st.id) === String(student.id);
                      return (
                        <button
                          key={st.id ?? idx}
                          type="button"
                          onClick={() => {
                            onSelectStudent(st);
                            setShowChangeDropdown(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer ${
                            isCurr ? 'bg-emerald-100/70 dark:bg-emerald-950/50 font-bold' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {st.studentName}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              पिता: {st.fatherName || '-'} • {st.className || '-'}
                            </div>
                          </div>
                          <span className="font-mono font-extrabold text-red-700 dark:text-red-400 shrink-0 text-[11px]">
                            #{st.rollNumber || '-'}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <div className="p-4 text-center text-xs text-slate-500">
                      कोई विद्यार्थी नहीं मिला
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!nextStudent}
            onClick={() => nextStudent && onSelectStudent(nextStudent)}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-slate-700 text-emerald-900 dark:text-slate-200 text-xs font-bold flex items-center gap-1 hover:bg-emerald-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            title="अगला विद्यार्थी पृष्ठ"
          >
            <span>अगला</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right: Edit / Modify / Add / Delete / Print Actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {canEdit && !isEditing && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>संपादित / विवरण जोड़ें</span>
            </button>
          )}

          {isEditing && (
            <>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSave}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'सहेजा जा रहा है...' : 'परिवर्तन सहेजें'}</span>
              </button>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>रद्द करें</span>
              </button>
            </>
          )}

          <label
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-slate-700 text-[11px] font-bold text-emerald-950 dark:text-slate-200 cursor-pointer select-none"
            title="प्रिंट करते समय हरा लीगल कागज़ रंग शामिल करें"
          >
            <input
              type="checkbox"
              checked={printGreenPaper}
              onChange={(e) => setPrintGreenPaper(e.target.checked)}
              className="accent-emerald-700 w-3.5 h-3.5 cursor-pointer"
            />
            <span>हरा लीगल पृष्ठ</span>
          </label>

          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>प्रिंट करें</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDeleteDialog(true)}
            className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>हटाएं</span>
          </button>
        </div>
      </div>

      {/* Ink Color Legend & Quick Guidance Strip (No-Print) */}
      <div className="no-print bg-white/90 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 font-semibold">
          <span className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-400">
            <span className="w-2.5 h-2.5 rounded-full bg-red-700 inline-block" />
            लाल स्याही: स्कालर क्र. व जन्म दिनांक (अंकों व शब्दों में)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-950 dark:text-slate-100">
            <span className="w-2.5 h-2.5 rounded-full bg-black dark:bg-white inline-block" />
            काली स्याही: अपार आई.डी. व पैन नं.
          </span>
          <span className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-400">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-700 inline-block" />
            नीली स्याही: शेष सभी विवरण
          </span>
        </div>
        {canEdit && (
          <span className="text-emerald-800 dark:text-emerald-400 font-bold">
            {isEditing
              ? 'संपादन मोड चालू है — किसी भी खाने में विवरण भरकर "परिवर्तन सहेजें" दबाएँ'
              : 'किसी भी खाली खाने में विवरण जोड़ने हेतु "संपादित / विवरण जोड़ें" या खाने पर क्लिक करें'}
          </span>
        )}
      </div>

      {/* Delete / Reset Confirmation Modal (Hindi, No-Print) */}
      <AppModal
        isOpen={showDeleteDialog}
        onClose={() => setShowDeleteDialog(false)}
        zIndexClass="z-[9999]"
        maxWidthClass="max-w-md"
        plateClassName="p-5 space-y-4"
      >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                  हटाने का विकल्प चुनें
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  विद्यार्थी <span className="font-bold text-slate-900 dark:text-white">"{student.studentName}"</span> (स्कालर क्र. {student.rollNumber || '-'}) के लिए आप क्या हटाना चाहते हैं?
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={async () => {
                  await onResetStudentPage(student);
                  setShowDeleteDialog(false);
                }}
                className="w-full p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 text-left flex items-center gap-3 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs font-extrabold text-amber-950 dark:text-amber-200">
                    केवल पृष्ठ के अतिरिक्त विवरण हटाएं (रीसेट करें)
                  </div>
                  <div className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                    विद्यार्थी डेटाबेस में सुरक्षित रहेगा, केवल इस पृष्ठ पर जोड़े गए अतिरिक्त खाने साफ़ होंगे।
                  </div>
                </div>
              </button>

              {canDelete && onDeleteStudent && (
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteDialog(false);
                    onDeleteStudent(student);
                  }}
                  className="w-full p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-left flex items-center gap-3 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold text-rose-950 dark:text-rose-200">
                      विद्यार्थी का पूरा रिकॉर्ड हटाएं (Delete Student)
                    </div>
                    <div className="text-[11px] text-rose-800/80 dark:text-rose-300/80">
                      यह विद्यार्थी को पूरे डेटाबेस से हटाने की प्रक्रिया शुरू करेगा।
                    </div>
                  </div>
                </button>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowDeleteDialog(false)}
                className="px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                बंद करें
              </button>
            </div>
      </AppModal>

      {/* ==================== LEGAL STAMP GREEN PAPER SHEET ==================== */}
      <div className="scholar-sheet-stage p-3 sm:p-5 bg-slate-200/80 dark:bg-slate-950 flex justify-center overflow-x-auto">
        <div
          id="scholar-register-print-area"
          className={`scholar-legal-page ${printGreenPaper ? 'scholar-print-green' : 'scholar-print-white'}`}
          onDoubleClick={handleQuickClickToEdit}
        >
          {/* Top-left Page Number & Top-right Printer Mark */}
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1 min-w-[90px]">
              {isEditing ? (
                <input
                  type="text"
                  value={form.pageNumber}
                  onChange={(e) => updateField('pageNumber', e.target.value)}
                  placeholder="पृष्ठ क्र."
                  className="scholar-input scholar-ink-blue scholar-num-tnr w-24 text-center text-sm"
                />
              ) : (
                <span
                  onClick={handleQuickClickToEdit}
                  className={`scholar-ink-blue scholar-num-tnr text-[15px] min-w-[44px] inline-block cursor-pointer ${
                    !form.pageNumber ? 'no-print text-slate-600/45 text-[11px] italic' : ''
                  }`}
                >
                  {form.pageNumber || (canEdit ? '+ पृष्ठ क्र.' : '')}
                </span>
              )}
            </div>

            <div className="border border-black px-2 py-0.5 text-[10px] font-bold tracking-tight text-black bg-transparent leading-tight">
              महावीर प्रिं. धार <span className="scholar-num-tnr">232301</span>
            </div>
          </div>

          {/* Main School Header */}
          <h2 className="text-center font-black text-[20px] sm:text-[23px] leading-snug text-black tracking-wide mb-2">
            शास. माडल उच्चतर माध्यमिक विद्यालय ब्लाक धार (जि. धार)
          </h2>

          {/* Row 1: Enrollment No (Blue Ink) & Scholar No (RED INK) */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-[13.5px] text-black mb-1.5">
            <div className="flex items-baseline gap-1.5 flex-1 min-w-[230px]">
              <span className="font-bold whitespace-nowrap">विद्यार्थी का नामांकन क्रमांक</span>
              <div className="flex-1 border-b border-dotted border-black min-h-[20px] px-1.5">
                {isEditing ? (
                  <input
                    type="text"
                    value={form.enrollmentNo}
                    onChange={(e) => updateField('enrollmentNo', e.target.value)}
                    placeholder="नामांकन क्रमांक दर्ज करें"
                    className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-[13.5px]"
                  />
                ) : (
                  <span
                    onClick={handleQuickClickToEdit}
                    className="scholar-ink-blue scholar-num-tnr text-[14px] block min-h-[19px] cursor-pointer"
                  >
                    {form.enrollmentNo}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-baseline gap-1.5 min-w-[230px]">
              <span className="font-bold whitespace-nowrap">विद्यार्थी का स्कालर क्रमांक</span>
              <div className="w-36 border-b border-dotted border-black min-h-[20px] px-1.5 text-center">
                {isEditing ? (
                  <input
                    type="text"
                    value={form.scholarNo}
                    onChange={(e) => updateField('scholarNo', e.target.value)}
                    placeholder="स्कालर क्र."
                    className="scholar-input scholar-ink-red scholar-num-tnr w-full text-center text-[15px]"
                  />
                ) : (
                  <span
                    onClick={handleQuickClickToEdit}
                    className="scholar-ink-red scholar-num-tnr text-[16px] block min-h-[19px] tracking-wide cursor-pointer"
                  >
                    {form.scholarNo}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Row 2: Aadhar No (Blue Ink), Samagra ID (Blue Ink), (कोष्ठक 1) */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13.5px] text-black mb-1">
            <div className="flex items-baseline gap-1.5 flex-1 min-w-[215px]">
              <span className="font-bold whitespace-nowrap">आधार क्र. :-</span>
              <div className="flex-1 min-h-[20px] px-1">
                {isEditing ? (
                  <input
                    type="text"
                    value={form.aadharNo}
                    onChange={(e) => updateField('aadharNo', e.target.value)}
                    placeholder="0000-0000-0000"
                    className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-[13.5px]"
                  />
                ) : (
                  <span
                    onClick={handleQuickClickToEdit}
                    className="scholar-ink-blue scholar-num-tnr text-[14px] tracking-wide cursor-pointer"
                  >
                    {formatAadharDisplay(form.aadharNo)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-baseline gap-1.5 flex-1 min-w-[200px]">
              <span className="font-bold whitespace-nowrap">समग्र ID :-</span>
              <div className="flex-1 min-h-[20px] px-1">
                {isEditing ? (
                  <input
                    type="text"
                    value={form.samagraId}
                    onChange={(e) => updateField('samagraId', formatSamagraId(e.target.value))}
                    placeholder="000 000 000"
                    className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-[13.5px]"
                  />
                ) : (
                  <span
                    onClick={handleQuickClickToEdit}
                    className="scholar-ink-blue scholar-num-tnr text-[14px] tracking-wide cursor-pointer"
                  >
                    {form.samagraId}
                  </span>
                )}
              </div>
            </div>

            <span className="font-bold text-[13.5px] whitespace-nowrap">
              (कोष्ठक <span className="scholar-num-tnr">1</span>)
            </span>
          </div>

          {/* ==================== TABLE 1 (कोष्ठक 1) ==================== */}
          <table className="scholar-register-table w-full border-collapse">
            <thead>
              <tr>
                <th className="w-[29%] py-1.5 px-2 text-center font-bold text-[13px]">
                  विद्यार्थी का पूरा नाम
                </th>
                <th className="w-[18%] py-1.5 px-2 text-center font-bold text-[13px]">
                  जन्म दिनांक मय वर्ष
                </th>
                <th className="w-[24%] py-1.5 px-2 text-center font-bold text-[13px]">
                  जाति, उपजाति और धर्म
                </th>
                <th className="w-[29%] py-1.5 px-2 text-center font-bold text-[13px]">
                  विद्यार्थी पहले किस विद्यालय में पढ़ता था
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                {/* Student Name (Blue Ink) */}
                <td
                  onClick={handleQuickClickToEdit}
                  className="align-middle text-center py-2.5 px-2 min-h-[68px] h-[68px] cursor-pointer"
                >
                  {isEditing ? (
                    <HindiTranslitInput
                      value={form.studentName}
                      onChange={(val) => updateField('studentName', val)}
                      placeholder="विद्यार्थी का पूरा नाम"
                      className="scholar-input scholar-ink-blue w-full text-center text-[15px]"
                    />
                  ) : (
                    <div className="scholar-ink-blue text-[16px] leading-snug whitespace-pre-wrap">
                      {form.studentName}
                    </div>
                  )}
                </td>

                {/* DOB in Number Form (RED INK + Times New Roman) */}
                <td
                  onClick={handleQuickClickToEdit}
                  className="align-middle text-center py-2.5 px-2 h-[68px] cursor-pointer"
                >
                  {isEditing ? (
                    <input
                      type="text"
                      value={form.dob}
                      onChange={(e) => updateField('dob', e.target.value)}
                      placeholder="DD-MM-YYYY"
                      className="scholar-input scholar-ink-red scholar-num-tnr w-full text-center text-[15px]"
                    />
                  ) : (
                    <div className="scholar-ink-red scholar-num-tnr text-[15.5px] tracking-wide">
                      {form.dob}
                    </div>
                  )}
                </td>

                {/* Caste, Subcaste & Religion (Blue Ink) */}
                <td
                  onClick={handleQuickClickToEdit}
                  className="align-middle text-center py-2 px-2 h-[68px] cursor-pointer"
                >
                  {isEditing ? (
                    <textarea
                      rows={2}
                      value={form.casteReligionText}
                      onChange={(e) => updateField('casteReligionText', e.target.value)}
                      placeholder="धर्म - जाति&#10;उपजाति"
                      className="scholar-input scholar-ink-blue w-full text-center text-[13.5px] resize-none leading-snug"
                    />
                  ) : (
                    <div className="scholar-ink-blue text-[14px] leading-snug whitespace-pre-wrap">
                      {form.casteReligionText}
                    </div>
                  )}
                </td>

                {/* Previous School (Blue Ink) */}
                <td
                  onClick={handleQuickClickToEdit}
                  className="align-middle text-center py-2 px-2 h-[68px] cursor-pointer"
                >
                  {isEditing ? (
                    <HindiTranslitInput
                      value={form.previousSchool}
                      onChange={(val) => updateField('previousSchool', val)}
                      placeholder="पूर्व विद्यालय का नाम दर्ज करें"
                      className="scholar-input scholar-ink-blue w-full text-center text-[13.5px]"
                    />
                  ) : (
                    <div className="scholar-ink-blue text-[14px] leading-snug whitespace-pre-wrap">
                      {form.previousSchool}
                    </div>
                  )}
                </td>
              </tr>
            </tbody>
          </table>

          {/* ==================== NEW ROW JUST ABOVE DOB IN WORDS: APAAR (LEFT) & PEN NO. (RIGHT) IN BLACK INK ==================== */}
          <div className="border-b border-black py-1.5 px-1.5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-[13.5px] text-black">
            <div className="flex items-baseline gap-1.5 flex-1 min-w-[230px]">
              <span className="font-bold whitespace-nowrap">अपार आई.डी. :-</span>
              <div className="flex-1 border-b border-dotted border-black/70 min-h-[20px] px-1">
                {isEditing ? (
                  <input
                    type="text"
                    value={form.apaarId}
                    onChange={(e) => updateField('apaarId', formatApaarId(e.target.value))}
                    placeholder="0000 0000 0000"
                    className="scholar-input scholar-ink-black scholar-num-tnr w-full text-[14px]"
                  />
                ) : (
                  <span
                    onClick={handleQuickClickToEdit}
                    className="scholar-ink-black scholar-num-tnr text-[14.5px] tracking-wider block min-h-[19px] cursor-pointer"
                  >
                    {form.apaarId}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-baseline gap-1.5 flex-1 min-w-[220px] justify-end">
              <span className="font-bold whitespace-nowrap">पैन नं. :-</span>
              <div className="flex-1 max-w-[240px] border-b border-dotted border-black/70 min-h-[20px] px-1">
                {isEditing ? (
                  <input
                    type="text"
                    value={form.penNumber}
                    onChange={(e) => updateField('penNumber', formatPenNumber(e.target.value))}
                    placeholder="0000 0000 000"
                    className="scholar-input scholar-ink-black scholar-num-tnr w-full text-[14px]"
                  />
                ) : (
                  <span
                    onClick={handleQuickClickToEdit}
                    className="scholar-ink-black scholar-num-tnr text-[14.5px] tracking-wider block min-h-[19px] cursor-pointer"
                  >
                    {form.penNumber}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ==================== DOB IN WORDS ROW (RED INK) + (कोष्ठक 2) ==================== */}
          <div className="py-1.5 px-1 flex items-baseline justify-between gap-2 text-[13.5px] text-black">
            <div className="flex items-baseline gap-2 flex-1">
              <span className="font-bold whitespace-nowrap">जन्मतिथि शब्दों में :-</span>
              <div className="flex-1 min-h-[22px]">
                {isEditing ? (
                  <HindiTranslitInput
                    value={form.dobInWords}
                    onChange={(val) => {
                      setDobWordsManuallyEdited(true);
                      updateField('dobInWords', val);
                    }}
                    placeholder="जन्मतिथि शब्दों में (स्वतः या संपादित)"
                    className="scholar-input scholar-ink-red w-full text-[14px]"
                  />
                ) : (
                  <span
                    onClick={handleQuickClickToEdit}
                    className="scholar-ink-red text-[14.5px] cursor-pointer"
                  >
                    {form.dobInWords}
                  </span>
                )}
              </div>
            </div>
            <span className="font-bold text-[13.5px] whitespace-nowrap">
              (कोष्ठक <span className="scholar-num-tnr">2</span>)
            </span>
          </div>

          {/* ==================== TABLE 2 (कोष्ठक 2) ==================== */}
          <table className="scholar-register-table w-full border-collapse">
            <thead>
              <tr>
                <th className="w-[24%] py-1.5 px-1.5 text-center font-bold text-[12.5px] leading-tight">
                  विद्यार्थी के पिता या पालक का नाम व उसका विद्यार्थी से संबंध
                </th>
                <th className="w-[17%] py-1.5 px-1.5 text-center font-bold text-[12.5px]">
                  माता का नाम
                </th>
                <th className="w-[13%] py-1.5 px-1 text-center font-bold text-[12.5px]">
                  मातृभाषा
                </th>
                <th className="w-[13%] py-1.5 px-1.5 text-center font-bold text-[12.5px]">
                  व्यवसाय
                </th>
                <th className="w-[33%] py-1.5 px-1.5 text-center font-bold text-[12.5px]">
                  पिता या पालक का पता
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                {/* Father / Guardian Name */}
                <td
                  onClick={handleQuickClickToEdit}
                  className="align-middle text-center py-2 px-2 min-h-[82px] cursor-pointer"
                >
                  {isEditing ? (
                    <HindiTranslitInput
                      value={form.fatherName}
                      onChange={(val) => updateField('fatherName', val)}
                      placeholder="पिता / पालक का नाम"
                      className="scholar-input scholar-ink-blue w-full text-center text-[14px]"
                    />
                  ) : (
                    <div className="scholar-ink-blue text-[15px] leading-snug whitespace-pre-wrap">
                      {form.fatherName}
                    </div>
                  )}
                </td>

                {/* Mother Name */}
                <td
                  onClick={handleQuickClickToEdit}
                  className="align-middle text-center py-2 px-2 cursor-pointer"
                >
                  {isEditing ? (
                    <HindiTranslitInput
                      value={form.motherName}
                      onChange={(val) => updateField('motherName', val)}
                      placeholder="माता का नाम"
                      className="scholar-input scholar-ink-blue w-full text-center text-[14px]"
                    />
                  ) : (
                    <div className="scholar-ink-blue text-[15px] leading-snug whitespace-pre-wrap">
                      {form.motherName}
                    </div>
                  )}
                </td>

                {/* Mother Tongue & Medium Split Cell (Exact Image 1 Layout) */}
                <td className="p-0 align-top">
                  <div
                    onClick={handleQuickClickToEdit}
                    className="px-1.5 py-2 text-center min-h-[34px] flex items-center justify-center cursor-pointer"
                  >
                    {isEditing ? (
                      <HindiTranslitInput
                        value={form.motherTongue}
                        onChange={(val) => updateField('motherTongue', val)}
                        placeholder="हिन्दी"
                        className="scholar-input scholar-ink-blue w-full text-center text-[13.5px]"
                      />
                    ) : (
                      <span className="scholar-ink-blue text-[14px]">{form.motherTongue}</span>
                    )}
                  </div>
                  <div className="border-t border-b border-black py-0.5 text-center font-bold text-[12px] text-black">
                    माध्यम
                  </div>
                  <div
                    onClick={handleQuickClickToEdit}
                    className="px-1.5 py-2 text-center min-h-[34px] flex items-center justify-center cursor-pointer"
                  >
                    {isEditing ? (
                      <HindiTranslitInput
                        value={form.medium}
                        onChange={(val) => updateField('medium', val)}
                        placeholder="हिन्दी"
                        className="scholar-input scholar-ink-blue w-full text-center text-[13.5px]"
                      />
                    ) : (
                      <span className="scholar-ink-blue text-[14px]">{form.medium}</span>
                    )}
                  </div>
                </td>

                {/* Occupation */}
                <td
                  onClick={handleQuickClickToEdit}
                  className="align-middle text-center py-2 px-1.5 cursor-pointer"
                >
                  {isEditing ? (
                    <HindiTranslitInput
                      value={form.occupation}
                      onChange={(val) => updateField('occupation', val)}
                      placeholder="व्यवसाय"
                      className="scholar-input scholar-ink-blue w-full text-center text-[13.5px]"
                    />
                  ) : (
                    <div className="scholar-ink-blue text-[14px] leading-snug whitespace-pre-wrap">
                      {form.occupation}
                    </div>
                  )}
                </td>

                {/* Parent / Guardian Address */}
                <td
                  onClick={handleQuickClickToEdit}
                  className="align-top text-left py-2 px-2 cursor-pointer"
                >
                  {isEditing ? (
                    <textarea
                      rows={3}
                      value={form.address}
                      onChange={(e) => updateField('address', e.target.value)}
                      placeholder="ग्राम / पोस्ट / तह. / जिला"
                      className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-[13px] resize-none leading-snug"
                    />
                  ) : (
                    <div className="scholar-ink-blue scholar-num-tnr text-[13.5px] leading-snug whitespace-pre-wrap">
                      {form.address}
                    </div>
                  )}
                </td>
              </tr>
            </tbody>
          </table>

          {/* ==================== CONTACT ROW + (कोष्ठक 3) ==================== */}
          <div className="py-1.5 px-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13.5px] text-black">
            <div className="flex items-baseline gap-1.5 flex-1 min-w-[220px]">
              <span className="font-bold whitespace-nowrap">छात्र/पालक फोन नं.</span>
              <div className="flex-1 border-b border-dotted border-black min-h-[20px] px-1.5">
                {isEditing ? (
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    placeholder="फ़ोन / मोबाइल नंबर"
                    className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-[13.5px]"
                  />
                ) : (
                  <span
                    onClick={handleQuickClickToEdit}
                    className="scholar-ink-blue scholar-num-tnr text-[14px] tracking-wide block min-h-[19px] cursor-pointer"
                  >
                    {form.phone}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-baseline gap-1.5 flex-1 min-w-[200px]">
              <span className="font-bold whitespace-nowrap">मोबा. नं.</span>
              <div className="flex-1 border-b border-dotted border-black min-h-[20px] px-1.5">
                {isEditing ? (
                  <input
                    type="text"
                    value={form.altMobile}
                    onChange={(e) => updateField('altMobile', e.target.value)}
                    placeholder="वैकल्पिक मोबा. नं."
                    className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-[13.5px]"
                  />
                ) : (
                  <span
                    onClick={handleQuickClickToEdit}
                    className="scholar-ink-blue scholar-num-tnr text-[14px] tracking-wide block min-h-[19px] cursor-pointer"
                  >
                    {form.altMobile}
                  </span>
                )}
              </div>
            </div>

            <span className="font-bold text-[13.5px] whitespace-nowrap">
              (कोष्ठक <span className="scholar-num-tnr">3</span>)
            </span>
          </div>

          {/* ==================== TABLE 3 (कोष्ठक 3) ==================== */}
          <table className="scholar-register-table w-full border-collapse">
            <thead>
              <tr>
                <th className="w-[31%] py-1.5 px-2 text-center font-bold text-[13px]">
                  इस शाला में प्रवेश का दिनांक
                </th>
                <th className="w-[31%] py-1.5 px-2 text-center font-bold text-[13px]">
                  इस शाला से पृथक होने का दिनांक
                </th>
                <th className="w-[38%] py-1.5 px-2 text-center font-bold text-[13px]">
                  पृथक होने का कारण
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td
                  onClick={handleQuickClickToEdit}
                  className="align-middle text-center py-2.5 px-2 h-[54px] cursor-pointer"
                >
                  {isEditing ? (
                    <input
                      type="text"
                      value={form.admissionDate}
                      onChange={(e) => updateField('admissionDate', e.target.value)}
                      placeholder="DD-MM-YYYY"
                      className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-center text-[14px]"
                    />
                  ) : (
                    <span className="scholar-ink-blue scholar-num-tnr text-[15px] tracking-wide">
                      {form.admissionDate}
                    </span>
                  )}
                </td>

                <td
                  onClick={handleQuickClickToEdit}
                  className="align-middle text-center py-2.5 px-2 h-[54px] cursor-pointer"
                >
                  {isEditing ? (
                    <input
                      type="text"
                      value={form.leavingDate}
                      onChange={(e) => updateField('leavingDate', e.target.value)}
                      placeholder="DD-MM-YYYY"
                      className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-center text-[14px]"
                    />
                  ) : (
                    <span className="scholar-ink-blue scholar-num-tnr text-[15px] tracking-wide">
                      {form.leavingDate}
                    </span>
                  )}
                </td>

                <td
                  onClick={handleQuickClickToEdit}
                  className="align-middle text-center py-2 px-2 h-[54px] cursor-pointer"
                >
                  {isEditing ? (
                    <HindiTranslitInput
                      value={form.leavingReason}
                      onChange={(val) => updateField('leavingReason', val)}
                      placeholder="पृथक होने का कारण दर्ज करें"
                      className="scholar-input scholar-ink-blue w-full text-center text-[13.5px]"
                    />
                  ) : (
                    <span className="scholar-ink-blue text-[14px] whitespace-pre-wrap">
                      {form.leavingReason}
                    </span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>

          {/* ==================== (कोष्ठक 4) LABEL ==================== */}
          <div className="flex items-center justify-between pt-1.5 pb-0.5 px-1">
            <div>
              {isEditing && (
                <button
                  type="button"
                  onClick={handleAddClassRow}
                  className="no-print px-2.5 py-1 rounded-md bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>नई कक्षा पंक्ति जोड़ें</span>
                </button>
              )}
            </div>
            <span className="font-bold text-[13.5px] text-black">
              (कोष्ठक <span className="scholar-num-tnr">4</span>)
            </span>
          </div>

          {/* ==================== TABLE 4 (कोष्ठक 4 — 9 COLUMNS EXACTLY AS IMAGE 1) ==================== */}
          <table className="scholar-register-table w-full border-collapse">
            <thead>
              <tr>
                <th rowSpan={2} className="w-[9%] py-1.5 px-1 text-center font-bold text-[12px] align-top">
                  कक्षा
                </th>
                <th rowSpan={2} className="w-[11%] py-1.5 px-1 text-center font-bold text-[11.5px] leading-tight align-top">
                  कक्षा में प्रवेश होने का दिनांक
                </th>
                <th rowSpan={2} className="w-[12%] py-1.5 px-1 text-center font-bold text-[11px] leading-tight align-top">
                  एक कक्षा से दूसरी कक्षा में या शाला छोड़ने का दिनांक
                </th>
                <th colSpan={2} className="w-[18%] py-1 px-1 text-center font-bold text-[11.5px] leading-tight">
                  विद्यार्थी के प्रवेश दि. से उपस्थिति
                </th>
                <th rowSpan={2} className="w-[9%] py-1.5 px-1 text-center font-bold text-[11.5px] leading-tight align-top">
                  कक्षा में छात्रों की संख्या
                </th>
                <th rowSpan={2} className="w-[12%] py-1.5 px-1 text-center font-bold text-[11.5px] leading-tight align-top">
                  वार्षिक परीक्षा में छात्र का अनुक्रमांक
                </th>
                <th rowSpan={2} className="w-[17%] py-1.5 px-1 text-center font-bold text-[11.5px] leading-tight align-top">
                  आचरण और अभ्यास क्रम का विवरण
                </th>
                <th rowSpan={2} className="w-[12%] py-1.5 px-1 text-center font-bold text-[11.5px] leading-tight align-top">
                  प्राचार्य के हस्ताक्षर
                </th>
              </tr>
              <tr>
                <th className="w-[9%] py-1 px-1 text-center font-bold text-[11px] leading-tight">
                  शाला लगने के दिनों की संख्या
                </th>
                <th className="w-[9%] py-1 px-1 text-center font-bold text-[11px] leading-tight">
                  उपस्थित दिनों की संख्या
                </th>
              </tr>
            </thead>
            <tbody>
              {form.classRows.map((row, rIdx) => (
                <tr key={rIdx} className="scholar-class-row h-[46px]">
                  {/* Col 1: कक्षा */}
                  <td
                    onClick={handleQuickClickToEdit}
                    className="align-middle text-center px-1 py-1 cursor-pointer relative"
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-0.5">
                        <input
                          type="text"
                          value={row.classLabel}
                          onChange={(e) => updateClassRow(rIdx, 'classLabel', e.target.value)}
                          placeholder="कक्षा"
                          className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-center text-[12px] font-bold"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveClassRow(rIdx);
                          }}
                          title={rIdx < 4 ? 'पंक्ति का विवरण साफ़ करें' : 'पंक्ति हटाएं'}
                          className="no-print text-rose-700 hover:text-rose-900 p-0.5 shrink-0 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`scholar-num-tnr text-[13px] leading-tight whitespace-pre-wrap ${
                          isBaseRomanLabel(row.classLabel)
                            ? 'font-bold text-black'
                            : 'scholar-ink-blue'
                        }`}
                      >
                        {row.classLabel}
                      </span>
                    )}
                  </td>

                  {/* Col 2: कक्षा में प्रवेश होने का दिनांक */}
                  <td
                    onClick={handleQuickClickToEdit}
                    className="align-middle text-center px-1 py-1 cursor-pointer"
                  >
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.admissionDate}
                        onChange={(e) => updateClassRow(rIdx, 'admissionDate', e.target.value)}
                        placeholder="दिनांक"
                        className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-center text-[12px]"
                      />
                    ) : (
                      <span className="scholar-ink-blue scholar-num-tnr text-[12.5px]">{row.admissionDate}</span>
                    )}
                  </td>

                  {/* Col 3: एक कक्षा से दूसरी कक्षा में या शाला छोड़ने का दिनांक */}
                  <td
                    onClick={handleQuickClickToEdit}
                    className="align-middle text-center px-1 py-1 cursor-pointer"
                  >
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.leavingDate}
                        onChange={(e) => updateClassRow(rIdx, 'leavingDate', e.target.value)}
                        placeholder="दिनांक"
                        className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-center text-[12px]"
                      />
                    ) : (
                      <span className="scholar-ink-blue scholar-num-tnr text-[12.5px]">{row.leavingDate}</span>
                    )}
                  </td>

                  {/* Col 4: शाला लगने के दिनों की संख्या */}
                  <td
                    onClick={handleQuickClickToEdit}
                    className="align-middle text-center px-1 py-1 cursor-pointer"
                  >
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.schoolDays}
                        onChange={(e) => updateClassRow(rIdx, 'schoolDays', e.target.value)}
                        placeholder="दिन"
                        className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-center text-[12px]"
                      />
                    ) : (
                      <span className="scholar-ink-blue scholar-num-tnr text-[12.5px]">{row.schoolDays}</span>
                    )}
                  </td>

                  {/* Col 5: उपस्थित दिनों की संख्या */}
                  <td
                    onClick={handleQuickClickToEdit}
                    className="align-middle text-center px-1 py-1 cursor-pointer"
                  >
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.presentDays}
                        onChange={(e) => updateClassRow(rIdx, 'presentDays', e.target.value)}
                        placeholder="उपस्थिति"
                        className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-center text-[12px]"
                      />
                    ) : (
                      <span className="scholar-ink-blue scholar-num-tnr text-[12.5px]">{row.presentDays}</span>
                    )}
                  </td>

                  {/* Col 6: कक्षा में छात्रों की संख्या */}
                  <td
                    onClick={handleQuickClickToEdit}
                    className="align-middle text-center px-1 py-1 cursor-pointer"
                  >
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.studentsInClass}
                        onChange={(e) => updateClassRow(rIdx, 'studentsInClass', e.target.value)}
                        placeholder="संख्या"
                        className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-center text-[12px]"
                      />
                    ) : (
                      <span className="scholar-ink-blue scholar-num-tnr text-[12.5px]">{row.studentsInClass}</span>
                    )}
                  </td>

                  {/* Col 7: वार्षिक परीक्षा में छात्र का अनुक्रमांक */}
                  <td
                    onClick={handleQuickClickToEdit}
                    className="align-middle text-center px-1 py-1 cursor-pointer"
                  >
                    {isEditing ? (
                      <textarea
                        rows={2}
                        value={row.annualExamRollNo}
                        onChange={(e) => updateClassRow(rIdx, 'annualExamRollNo', e.target.value)}
                        placeholder="अनुक्रमांक"
                        className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-center text-[11.5px] resize-none leading-tight"
                      />
                    ) : (
                      <span className="scholar-ink-blue scholar-num-tnr text-[12px] whitespace-pre-wrap leading-tight block">
                        {row.annualExamRollNo}
                      </span>
                    )}
                  </td>

                  {/* Col 8: आचरण और अभ्यास क्रम का विवरण */}
                  <td
                    onClick={handleQuickClickToEdit}
                    className="align-middle text-center px-1 py-1 cursor-pointer"
                  >
                    {isEditing ? (
                      <textarea
                        rows={2}
                        value={row.conductAndProgress}
                        onChange={(e) => updateClassRow(rIdx, 'conductAndProgress', e.target.value)}
                        placeholder="उत्तीर्ण / प्रतिशत"
                        className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-center text-[11.5px] resize-none leading-tight"
                      />
                    ) : (
                      <span className="scholar-ink-blue scholar-num-tnr text-[12px] whitespace-pre-wrap leading-tight block">
                        {row.conductAndProgress}
                      </span>
                    )}
                  </td>

                  {/* Col 9: प्राचार्य के हस्ताक्षर */}
                  <td
                    onClick={handleQuickClickToEdit}
                    className="align-middle text-center px-1 py-1 cursor-pointer"
                  >
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.principalSignature}
                        onChange={(e) => updateClassRow(rIdx, 'principalSignature', e.target.value)}
                        placeholder="हस्ताक्षर"
                        className="scholar-input scholar-ink-blue w-full text-center text-[11.5px]"
                      />
                    ) : (
                      <span className="scholar-ink-blue text-[12px]">{row.principalSignature}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* ==================== FOOTER ROW ==================== */}
          <div className="scholar-footer-row mt-5 pt-2 flex items-baseline justify-between gap-4 text-[13.5px] text-black">
            <div className="flex items-baseline gap-1.5 min-w-[210px]">
              <span className="font-bold">दिनांक</span>
              <div className="w-44 border-b border-dotted border-black min-h-[20px] px-1.5">
                {isEditing ? (
                  <input
                    type="text"
                    value={form.footerDate}
                    onChange={(e) => updateField('footerDate', e.target.value)}
                    placeholder="DD-MM-YYYY"
                    className="scholar-input scholar-ink-blue scholar-num-tnr w-full text-[13px]"
                  />
                ) : (
                  <span
                    onClick={handleQuickClickToEdit}
                    className="scholar-ink-blue scholar-num-tnr text-[13.5px] block min-h-[19px] cursor-pointer"
                  >
                    {form.footerDate}
                  </span>
                )}
              </div>
            </div>

            <div className="font-bold text-[14px] text-black pr-2">
              प्राचार्य/संस्था प्रधान
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Save Bar when Editing (No-Print) */}
      {isEditing && (
        <div className="no-print bg-emerald-50 dark:bg-slate-900 border-t border-emerald-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-emerald-900 dark:text-emerald-300 font-semibold">
            <FilePlus2 className="w-4 h-4 shrink-0" />
            <span>सभी परिवर्तन सीधे विद्यार्थी डेटाबेस और स्कॉलर रजिस्टर पृष्ठ में सुरक्षित होंगे।</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancelEdit}
              className="px-3.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-bold cursor-pointer"
            >
              रद्द करें
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSaving ? 'सहेजा जा रहा है...' : 'परिवर्तन सहेजें'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScholarRegisterPage;
