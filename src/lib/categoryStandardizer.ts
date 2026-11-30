/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Student } from '../types';

/**
 * Standardized pure Hindi Caste / Category representations.
 * Strictly free of English abbreviations (ST, SC, OBC) and short dots.
 */
export const HINDI_CATEGORIES = {
  ST: 'अनुसूचित जनजाति',
  SC: 'अनुसूचित जाति',
  OBC: 'अन्य पिछड़ा वर्ग',
  GENERAL: 'सामान्य'
} as const;

export type StandardHindiCategory = typeof HINDI_CATEGORIES[keyof typeof HINDI_CATEGORIES];

export const CASTE_CATEGORY_OPTIONS: readonly StandardHindiCategory[] = [
  HINDI_CATEGORIES.ST,
  HINDI_CATEGORIES.SC,
  HINDI_CATEGORIES.OBC,
  HINDI_CATEGORIES.GENERAL
] as const;

/**
 * Fast In-Memory Map of known raw / normalized strings to pure Hindi category.
 */
const CATEGORY_MAP = new Map<string, StandardHindiCategory>();

// Helper to register variations in in-memory map
function registerVariations(keys: string[], target: StandardHindiCategory) {
  for (const k of keys) {
    CATEGORY_MAP.set(k.toLowerCase().trim(), target);
    CATEGORY_MAP.set(k.toLowerCase().replace(/[\s\.\(\)\-\_\,\/]/g, ''), target);
  }
}

// 1. Scheduled Tribe (ST) variations
registerVariations([
  'अनुसूचित जनजाति',
  'अनुसूचित जनजाति (ST)',
  'अनुसूचित जनजाति(ST)',
  'अनुसूचित जन जाति',
  'अ.ज.जा.',
  'अ.ज.जा',
  'अजजा',
  'अ.ज.',
  'अज',
  'अ.ज. जा.',
  'ST',
  'st',
  'एस.टी.',
  'एस.टी',
  'एसटी',
  'Scheduled Tribe',
  'Scheduled Tribe (ST)',
  'जनजाति'
], HINDI_CATEGORIES.ST);

// 2. Scheduled Caste (SC) variations
registerVariations([
  'अनुसूचित जाति',
  'अनुसूचित जाति (SC)',
  'अनुसूचित जाति(SC)',
  'अ.जा.',
  'अ.जा',
  'अजा',
  'अ. जा.',
  'SC',
  'sc',
  'एस.सी.',
  'एस.सी',
  'एससी',
  'Scheduled Caste',
  'Scheduled Caste (SC)'
], HINDI_CATEGORIES.SC);

// 3. Other Backward Class (OBC) variations
registerVariations([
  'अन्य पिछड़ा वर्ग',
  'अन्य पिछड़ा वर्ग',
  'अन्य पिछड़ा वर्ग (OBC)',
  'अन्य पिछड़ा वर्ग (OBC)',
  'अन्य पिछड़ा वर्ग(OBC)',
  'अन्य पिछड़ा वर्ग(OBC)',
  'अ.पि.व.',
  'अ.पि.व',
  'अपिव',
  'पि.व.',
  'पि.व',
  'पिव',
  'पि.वर्ग.',
  'पि.वर्ग',
  'पि वर्ग',
  'पिछड़ा वर्ग',
  'पिछड़ा वर्ग',
  'पिछड़ा',
  'पिछड़ा',
  'पिछडा',
  'OBC',
  'obc',
  'ओबीसी',
  'ओ.बी.सी.',
  'ओ.बी.सी',
  'Other Backward Class',
  'Other Backward Class (OBC)'
], HINDI_CATEGORIES.OBC);

// 4. General variations
registerVariations([
  'सामान्य',
  'सामान्य (General)',
  'सामान्य(General)',
  'सामान्य (GEN)',
  'सामान्य(GEN)',
  'GENERAL',
  'General',
  'general',
  'GEN',
  'gen',
  'General Category',
  'अनारक्षित',
  'UR'
], HINDI_CATEGORIES.GENERAL);

/**
 * Strict Memoization cache for fast dynamic queries.
 */
const memoizedCategoryCache = new Map<string, StandardHindiCategory>();

/**
 * Normalizes any category string into one of the 4 pure Hindi category names.
 * Utilizes fast In-Memory Map and memoization.
 */
export function normalizeCategoryToHindi(val: any): StandardHindiCategory | '' {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';

  const cached = memoizedCategoryCache.get(trimmed);
  if (cached) return cached;

  const lower = trimmed.toLowerCase();
  const directMatch = CATEGORY_MAP.get(lower);
  if (directMatch) {
    memoizedCategoryCache.set(trimmed, directMatch);
    return directMatch;
  }

  const stripped = lower.replace(/[\s\.\(\)\-\_\,\/]/g, '');
  const strippedMatch = CATEGORY_MAP.get(stripped);
  if (strippedMatch) {
    memoizedCategoryCache.set(trimmed, strippedMatch);
    return strippedMatch;
  }

  // Regex pattern matching fallback
  let resolved: StandardHindiCategory = HINDI_CATEGORIES.GENERAL;

  if (
    /\bst\b/i.test(trimmed) ||
    trimmed.includes('अ.ज.जा') ||
    trimmed.includes('अजजा') ||
    trimmed.includes('जनजाति') ||
    trimmed.includes('अनुसूचित जनजाति') ||
    trimmed.includes('एस.टी') ||
    trimmed.includes('एसटी')
  ) {
    resolved = HINDI_CATEGORIES.ST;
  } else if (
    /\bsc\b/i.test(trimmed) ||
    trimmed.includes('अ.जा') ||
    trimmed.includes('अजा') ||
    trimmed.includes('अनुसूचित जाति') ||
    trimmed.includes('एस.सी') ||
    trimmed.includes('एससी')
  ) {
    resolved = HINDI_CATEGORIES.SC;
  } else if (
    /\bobc\b/i.test(trimmed) ||
    trimmed.includes('ओबीसी') ||
    trimmed.includes('ओ.बी.सी') ||
    trimmed.includes('पिछड़ा') ||
    trimmed.includes('पिछड़ा') ||
    trimmed.includes('पिछडा') ||
    trimmed.includes('पि.व') ||
    trimmed.includes('अ.पि.व') ||
    trimmed.includes('पि.वर्ग')
  ) {
    resolved = HINDI_CATEGORIES.OBC;
  } else if (
    /general|सामान्य|अनारक्षित|\bgen\b|\bur\b/i.test(trimmed)
  ) {
    resolved = HINDI_CATEGORIES.GENERAL;
  } else {
    // If not matching any known category, return empty for pure category normalization
    return '';
  }

  memoizedCategoryCache.set(trimmed, resolved);
  return resolved;
}

/**
 * Format any caste or category string for UI display.
 * Strictly guarantees that no English abbreviations (ST, SC, OBC) or short dots are displayed.
 * If the string represents a standard category, returns the pure Hindi name.
 * If the string is a specific subcaste (e.g. "भिलाला", "बलाई"), cleans out any short dots/English abbreviations.
 */
export function formatCategoryHindi(val: any): string {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';

  const standardCat = normalizeCategoryToHindi(trimmed);
  if (standardCat) {
    return standardCat;
  }

  // Clean any stray English abbreviations or short dots from custom text
  const cleaned = trimmed
    .replace(/\s*\((?:ST|SC|OBC|GEN|GENERAL)\)/gi, '')
    .replace(/\b(?:ST|SC|OBC|GEN|GENERAL)\b/gi, '')
    .replace(/अ\.ज\.जा\./g, HINDI_CATEGORIES.ST)
    .replace(/अ\.जा\./g, HINDI_CATEGORIES.SC)
    .replace(/अ\.पि\.व\./g, HINDI_CATEGORIES.OBC)
    .replace(/पि\.व\./g, HINDI_CATEGORIES.OBC)
    .replace(/पि\.वर्ग\./g, HINDI_CATEGORIES.OBC)
    .trim();

  return cleaned || trimmed;
}

/**
 * Memoized student category resolver.
 * Inspects all possible fields (caste, category, socialCategory, subCaste) and returns
 * strictly one of the 4 pure Hindi category names.
 */
const studentCategoryCache = new WeakMap<Student, StandardHindiCategory>();

export function getStudentCategoryHindi(s: Student): StandardHindiCategory {
  if (!s) return HINDI_CATEGORIES.GENERAL;

  const cached = studentCategoryCache.get(s);
  if (cached) return cached;

  const directCat = (s as any).category || (s as any).socialCategory;
  if (directCat) {
    const norm = normalizeCategoryToHindi(directCat);
    if (norm) {
      studentCategoryCache.set(s, norm);
      return norm;
    }
  }

  if (s.caste) {
    const norm = normalizeCategoryToHindi(s.caste);
    if (norm) {
      studentCategoryCache.set(s, norm);
      return norm;
    }
  }

  // Fallback to combined text inspection
  const combined = [
    s.caste,
    s.subCaste,
    (s as any).category,
    (s as any).socialCategory
  ].filter(Boolean).join(' ');

  const resolved = normalizeCategoryToHindi(combined) || HINDI_CATEGORIES.GENERAL;
  studentCategoryCache.set(s, resolved);
  return resolved;
}
