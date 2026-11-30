/**
 * CANONICAL STUDENT RECORD FORM & REVIEW FIELD ORDERING CONTRACT
 * 
 * PERMANENT FREEZE MANDATE:
 * Scholar / Roll No, Samagra ID, APAAR ID, and PEN Number are intentionally locked 
 * as the first four fields and must not be moved below the remaining student details.
 * 
 * LOCKED SEQUENCE CONTRACT:
 * 1. Scholar / Roll No (rollNumber)
 * 2. Samagra ID (samagraId)
 * 3. APAAR ID (apaarId)
 * 4. PEN Number (penNumber)
 * 5. Student Name (studentName)
 * 6. Date of Birth (dob)
 * 7. Religion (religion)
 * 8. Caste / Category (caste)
 * 9. Subcaste (subCaste)
 * 10. Father / Guardian Name (fatherName)
 * 11. Mother's Name (motherName)
 * 12. Mobile Number (mobile)
 * 13. Admission Date (admissionDate)
 * 14. TC Issue Date (tcIssueDate)
 * 15. Admission Class (className)
 * 16. Last Class Studied (lastClassStudy)
 * 17. Last Class Year (lastClassYear)
 * 18. Last Class Result (lastClassResult)
 * 19. Remarks (remarks)
 */

export const LOCKED_FIRST_FOUR_STUDENT_FIELDS = [
  'rollNumber', // Scholar / Roll No
  'samagraId',  // Samagra ID
  'apaarId',    // APAAR ID
  'penNumber',  // PEN Number
] as const;

export const CANONICAL_STUDENT_FIELD_KEYS = [
  'rollNumber',
  'samagraId',
  'apaarId',
  'penNumber',
  'studentName',
  'dob',
  'religion',
  'caste',
  'subCaste',
  'fatherName',
  'motherName',
  'mobile',
  'admissionDate',
  'tcIssueDate',
  'className',
  'lastClassStudy',
  'lastClassYear',
  'lastClassResult',
  'remarks',
] as const;

export type StudentFieldKey = typeof CANONICAL_STUDENT_FIELD_KEYS[number];

/**
 * REGRESSION GUARD ASSERTION
 * Verifies that the canonical order strictly starts with Scholar/Roll No, Samagra ID, APAAR ID, PEN Number.
 */
export function verifyCanonicalFieldOrder(fields: readonly string[]): boolean {
  if (!fields || fields.length < 4) return false;
  return (
    fields[0] === 'rollNumber' &&
    fields[1] === 'samagraId' &&
    fields[2] === 'apaarId' &&
    fields[3] === 'penNumber'
  );
}

// Execute assertion on module load as a runtime regression check
if (!verifyCanonicalFieldOrder(CANONICAL_STUDENT_FIELD_KEYS)) {
  throw new Error('CRITICAL REGRESSION: Student record canonical field order contract broken!');
}
