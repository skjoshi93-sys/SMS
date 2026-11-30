import React, { useState, useEffect, useMemo } from 'react';
import { AlertCircle, CheckCircle2, UserPlus, X, Save } from 'lucide-react';
import { Student } from '../types';
import { 
  db, pushDatabaseToServer, incrementChangeCounter, addAuditLog, 
  normalizeHindiText, normalizeClassName 
} from '../db';
import { formatSamagraId, formatApaarId, formatPenNumber, cleanIdValue } from '../lib/idFormatters';
import { 
  CASTE_CATEGORY_OPTIONS, RELIGION_DROPDOWN_OPTIONS, LAST_CLASS_RESULT_OPTIONS,
  COMMON_SUBCASTES, isStructurallyValidRecord, RenderFieldInput,
  CLASS_DROPDOWN_OPTIONS, SECTION_DROPDOWN_OPTIONS, GENDER_DROPDOWN_OPTIONS,
  deriveLastClassYear 
} from './AIRegisterOcrScan';
import { normalizeCategoryToHindi } from '../lib/categoryStandardizer';
import HindiTranslitInput from './HindiTranslitInput';
import { RegisterStudentVector } from './EducationalVectors';

export interface RegisterStudentProps {
  editingStudent?: Student | null;
  onSave?: (student: Student) => void | Promise<void>;
  onCancel?: () => void;
  allStudents?: Student[];
  classes?: string[];
  sections?: string[];
  genders?: string[];
  themeColor?: string;
  triggerNotification?: (type: 'success' | 'error' | 'info' | 'warning', message: string) => void;
}

const DEFAULT_CLASSES = ['6 वीं', '7 वीं', '8 वीं', '9 वीं', '10 वीं', '11 वीं', '12 वीं'];
const DEFAULT_SECTIONS = ['A', 'B', 'C', 'D'];
const DEFAULT_GENDERS = ['Male', 'Female'];

const maskDateInput = (value: string, previousValue: string = ''): string => {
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

export const RegisterStudent: React.FC<RegisterStudentProps> = ({
  editingStudent = null,
  onSave,
  onCancel,
  allStudents = [],
  classes = DEFAULT_CLASSES,
  sections = DEFAULT_SECTIONS,
  genders = DEFAULT_GENDERS,
  triggerNotification
}) => {
  const [formFields, setFormFields] = useState<Partial<Student>>({
    rollNumber: '',
    samagraId: '',
    apaarId: '',
    penNumber: '',
    studentName: '',
    dob: '',
    gender: 'Male',
    religion: 'हिन्दू',
    caste: 'अनुसूचित जनजाति (ST)',
    subCaste: '',
    fatherName: '',
    motherName: '',
    mobile: '',
    admissionDate: '',
    tcIssueDate: '',
    className: '6 वीं',
    section: 'A',
    lastClassStudy: '',
    lastClassYear: '',
    lastClassResult: 'उत्तीर्ण (Passed)',
    remarks: ''
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [duplicateWarnings, setDuplicateWarnings] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (editingStudent) {
      setFormFields({
        ...editingStudent,
        rollNumber: editingStudent.rollNumber || (editingStudent as any).scholarNo || '',
        gender: editingStudent.gender || 'Male',
        className: editingStudent.className || '6 वीं',
        section: editingStudent.section || 'A',
        caste: editingStudent.caste || 'अनुसूचित जनजाति (ST)',
        religion: editingStudent.religion || 'हिन्दू',
        lastClassResult: editingStudent.lastClassResult || 'उत्तीर्ण (Passed)'
      });
    }
  }, [editingStudent]);

  // Check duplicate Scholar / Roll No (strictly by effective active Scholar No.)
  const handleRollNumberChange = (val: string) => {
    setFormFields(prev => ({ ...prev, rollNumber: val }));
    const cleanTarget = cleanIdValue(val);
    const isDup = cleanTarget !== '' && allStudents.some(s => 
      s &&
      !s.isDeleted && 
      s.id !== editingStudent?.id && 
      cleanIdValue(s.rollNumber || (s as any).scholarNo || s.generatedTcDetails?.scholarNo) === cleanTarget
    );
    setDuplicateWarnings(prev => ({ ...prev, rollNumber: isDup }));
  };

  const handleStudentNameChange = (val: string) => {
    setFormFields(prev => ({ ...prev, studentName: val }));
    if (formErrors.studentName) {
      setFormErrors(prev => {
        const next = { ...prev };
        delete next.studentName;
        return next;
      });
    }
  };

  // Submit Handler with Strict False Data Auto-Creation Shield
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errors: Record<string, string> = {};
    const trimmedName = String(formFields.studentName || '').trim();
    const trimmedFather = String(formFields.fatherName || '').trim();
    const trimmedMother = String(formFields.motherName || '').trim();

    if (!trimmedName) {
      errors.studentName = 'विद्यार्थी का नाम दर्ज करना अनिवार्य है (Student Name required)';
    }
    if (!trimmedFather) {
      errors.fatherName = 'पिता का नाम दर्ज करना अनिवार्य है (Father Name required)';
    }
    if (!trimmedMother) {
      errors.motherName = 'माता का नाम दर्ज करना अनिवार्य है (Mother Name required)';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      if (triggerNotification) {
        triggerNotification('error', 'कृपया सभी अनिवार्य जानकारी सही भरें।');
      }
      return;
    }

    // STRICT FALSE DATA AUTO-CREATION SHIELD:
    // Verify structural validity before triggering database transaction
    if (!isStructurallyValidRecord(formFields)) {
      if (triggerNotification) {
        triggerNotification('error', 'अमान्य अथवा अपूर्ण डेटा: डेटाबेस सुरक्षा नियम के तहत यह प्रविष्टि अस्वीकृत है।');
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const studentPayload: Student = {
        id: editingStudent?.id || `student_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        studentName: normalizeHindiText(trimmedName),
        fatherName: normalizeHindiText(trimmedFather),
        motherName: normalizeHindiText(trimmedMother),
        rollNumber: String(formFields.rollNumber || '').trim(),
        scholarNo: String(formFields.rollNumber || '').trim(),
        samagraId: cleanIdValue(formFields.samagraId),
        apaarId: cleanIdValue(formFields.apaarId),
        penNumber: cleanIdValue(formFields.penNumber),
        dob: formFields.dob || '',
        gender: formFields.gender || 'Male',
        religion: formFields.religion || 'हिन्दू',
        caste: formFields.caste || 'अनुसूचित जनजाति (ST)',
        subCaste: normalizeHindiText(formFields.subCaste || ''),
        mobile: formFields.mobile || '',
        admissionDate: formFields.admissionDate || '',
        tcIssueDate: formFields.tcIssueDate || '',
        className: normalizeClassName(formFields.className || '') || '6 वीं',
        section: (formFields.section || 'A').toUpperCase().trim(),
        lastClassStudy: formFields.lastClassStudy || '',
        lastClassYear: formFields.lastClassYear || '',
        lastClassResult: formFields.lastClassResult || 'उत्तीर्ण (Passed)',
        remarks: normalizeHindiText(formFields.remarks || ''),
        address: formFields.address || '',
        isDeleted: false,
        createdAt: editingStudent?.createdAt || Date.now(),
        updatedAt: Date.now()
      } as Student;

      if (onSave) {
        await onSave(studentPayload);
      } else {
        if (editingStudent?.id) {
          await db.students.put(studentPayload);
        } else {
          await db.students.add(studentPayload);
        }
        await incrementChangeCounter();
        pushDatabaseToServer().catch(console.error);

        await addAuditLog({
          action: editingStudent ? 'Edit' : 'Create',
          module: 'Student Register',
          source: 'Manual Form',
          details: `${editingStudent ? 'Updated' : 'Created'} student: ${studentPayload.studentName} (Scholar: ${studentPayload.rollNumber || '-'})`
        });

        if (triggerNotification) {
          triggerNotification('success', `विद्यार्थी ${studentPayload.studentName} का विवरण सफलतापूर्वक सुरक्षित कर लिया गया।`);
        }
      }

      if (onCancel) {
        onCancel();
      }
    } catch (err: any) {
      console.error('Error saving student record:', err);
      if (triggerNotification) {
        triggerNotification('error', err.message || 'विद्यार्थी पंजीयन सुरक्षित करने में त्रुटि।');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-3 md:p-4">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 rounded-xl p-3 text-white shadow-sm flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <RegisterStudentVector className="w-11 h-11 shrink-0 drop-shadow-md" />
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-widest bg-white/20 px-2 py-0.5 rounded-full inline-block mb-1">
              Student Management
            </span>
            <h3 className="text-base sm:text-lg font-black leading-tight">
              {editingStudent ? 'विद्यार्थी विवरण संशोधन (Modify Student)' : 'नवीन विद्यार्थी पंजीयन (New Student Registration)'}
            </h3>
          </div>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all cursor-pointer"
            title="Close Form"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        {/* Strictly 2-Column Grid with Compact Spacing */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">

          {/* 1. Scholar / Roll No */}
          <RenderFieldInput
            label="1. Scholar / Roll No (दाखिल खारिज क्रमांक)"
            field={{ value: formFields.rollNumber || '' }}
            onChange={handleRollNumberChange}
            placeholder="e.g. 1024"
            showConfidenceBadge={false}
            duplicateAlert={duplicateWarnings.rollNumber ? 'Warning: Scholar / Roll No duplicate (स्कॉलर नंबर पहले से मौजूद है).' : undefined}
          />

          {/* 2. Samagra ID */}
          <RenderFieldInput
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
            id="register-student-name"
            label="5. Student Name * (विद्यार्थी का नाम)"
            field={{ value: formFields.studentName || '' }}
            onChange={handleStudentNameChange}
            isHindi={true}
            placeholder="हिंदी में नाम दर्ज करें (e.g. Ram -> राम)"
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

          {/* 10. Sub-Caste */}
          <RenderFieldInput
            id="register-subcaste"
            label="10. Sub-Caste (उपजाति)"
            field={{ value: formFields.subCaste || '' }}
            onChange={(val) => setFormFields(prev => ({ ...prev, subCaste: val }))}
            type="autocomplete"
            dynamicOptions={COMMON_SUBCASTES as unknown as string[]}
            isHindi={true}
            placeholder="उपजाति दर्ज करें (e.g. Bhil -> भील)"
            showConfidenceBadge={false}
          />

          {/* 11. Father / Guardian Name */}
          <RenderFieldInput
            id="register-father-name"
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
            placeholder="पिता का नाम दर्ज करें (e.g. Dashrath)"
            showConfidenceBadge={false}
            error={formErrors.fatherName}
          />

          {/* 12. Mother's Name */}
          <RenderFieldInput
            id="register-mother-name"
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
            placeholder="माता का नाम दर्ज करें (e.g. Kaushalya)"
            showConfidenceBadge={false}
            error={formErrors.motherName}
          />

          {/* 13. Mobile Number */}
          <RenderFieldInput
            label="13. Mobile Number (मोबाइल नंबर)"
            field={{ value: formFields.mobile || '' }}
            onChange={(val) => setFormFields(prev => ({ ...prev, mobile: val.replace(/\D/g, '').slice(0, 10) }))}
            placeholder="10-digit Mobile Number"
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
          />

          {/* 16. Admission Class */}
          <RenderFieldInput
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

          {/* 19. Last Class Year (Auto-derived or session format) */}
          <RenderFieldInput
            label="19. Last Class Year (पिछली कक्षा का वर्ष)"
            field={{ value: formFields.lastClassYear || '' }}
            onChange={(val) => setFormFields(prev => ({ ...prev, lastClassYear: val }))}
            placeholder="जैसे 2024-2025"
            showConfidenceBadge={false}
          />

          {/* 20. Last Class Result */}
          <RenderFieldInput
            label="20. Last Class Result (पिछली कक्षा परिणाम)"
            field={{ value: formFields.lastClassResult || 'उत्तीर्ण (Passed)' }}
            onChange={(val) => setFormFields(prev => ({ ...prev, lastClassResult: val }))}
            type="select"
            options={LAST_CLASS_RESULT_OPTIONS}
            showConfidenceBadge={false}
          />

          {/* 21. Remarks */}
          <div className="md:col-span-2">
            <RenderFieldInput
              id="register-remarks"
              label="21. Remarks (विशेष टीप / टिप्पणी)"
              field={{ value: formFields.remarks || '' }}
              onChange={(val) => setFormFields(prev => ({ ...prev, remarks: val }))}
              isHindi={true}
              placeholder="विशेष टीप अथवा टिप्पणी दर्ज करें"
              showConfidenceBadge={false}
            />
          </div>

        </div>

        {/* Action Controls */}
        <div className="flex border-t border-slate-100 dark:border-slate-800 pt-3 gap-2 justify-end mt-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {isSubmitting ? 'Saving...' : editingStudent ? 'Update Student Record' : 'Register Student'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default RegisterStudent;
