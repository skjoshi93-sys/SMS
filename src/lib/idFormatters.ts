/**
 * Auto-formatting utilities for Samagra ID, APAAR ID, and PEN Number.
 *
 * Silent visual separators (using space formatting):
 * - Samagra ID (9 digits):  000 000 000 (3-3-3 pattern)
 * - APAAR ID (12 digits):   0000 0000 0000 (4-4-4 pattern)
 * - PEN Number (11 digits): 0000 0000 000 (4-4-3 pattern)
 *
 * Provides cleanIdValue to strip spaces/hyphens for saving/storage.
 */

export function cleanIdValue(val: string | undefined | null): string {
  if (!val) return '';
  return val.toString().replace(/[\s\-_]/g, '').trim();
}

export function formatSamagraId(val: string | undefined | null): string {
  if (!val) return '';
  const digits = val.toString().replace(/\D/g, '').slice(0, 9);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}

export function formatApaarId(val: string | undefined | null): string {
  if (!val) return '';
  const digits = val.toString().replace(/\D/g, '').slice(0, 12);
  if (digits.length <= 4) return digits;
  if (digits.length <= 8) return `${digits.slice(0, 4)} ${digits.slice(4)}`;
  return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8)}`;
}

export function formatPenNumber(val: string | undefined | null): string {
  if (!val) return '';
  const cleaned = val.toString().replace(/[\s\-_]/g, '').slice(0, 11);
  if (cleaned.length <= 4) return cleaned;
  if (cleaned.length <= 8) return `${cleaned.slice(0, 4)} ${cleaned.slice(4)}`;
  return `${cleaned.slice(0, 4)} ${cleaned.slice(4, 8)} ${cleaned.slice(8)}`;
}

/**
 * Standardizes malformed, custom-typed, or historical gender string anomalies
 * (such as trailing nodes, spaces, raw integers '1' or '2', short characters 'M' or 'F',
 * or literal string variants like 'Boy' / 'Girl' / 'बालक' / 'बालिका')
 * strictly to canonical system enum options: 'Male' or 'Female'.
 */
export function canonicalizeGender(val: any): 'Male' | 'Female' | string {
  if (val === null || val === undefined) return '';
  const str = String(val).trim();
  if (!str) return '';
  const clean = str.toLowerCase().replace(/[^a-z0-9\u0900-\u097F]/gi, '');

  // Female indicators
  if (
    clean === 'female' ||
    clean === 'f' ||
    clean === '2' ||
    clean === 'girl' ||
    clean === 'girls' ||
    clean === 'woman' ||
    clean === 'women' ||
    clean === 'balika' ||
    clean === 'ladki' ||
    clean === 'mahila' ||
    clean === 'chhatra' ||
    clean === 'बालिका' ||
    clean === 'लड़की' ||
    clean === 'महिला' ||
    clean === 'छात्रा' ||
    clean === 'स्त्री' ||
    clean.includes('female') ||
    clean.includes('महिला') ||
    clean.includes('बालिका') ||
    clean.includes('छात्रा')
  ) {
    return 'Female';
  }

  // Male indicators
  if (
    clean === 'male' ||
    clean === 'm' ||
    clean === '1' ||
    clean === 'boy' ||
    clean === 'boys' ||
    clean === 'man' ||
    clean === 'men' ||
    clean === 'balak' ||
    clean === 'ladka' ||
    clean === 'purush' ||
    clean === 'chhatr' ||
    clean === 'बालक' ||
    clean === 'लड़का' ||
    clean === 'पुरुष' ||
    clean === 'छात्र' ||
    clean.includes('male') ||
    clean.includes('पुरुष') ||
    clean.includes('बालक') ||
    clean.includes('छात्र')
  ) {
    return 'Male';
  }

  return str;
}
