import { useState, useEffect } from 'react';
import { Student } from '../types';
import { normalizeHindiForSearch, normalizeHinglishToHindi } from '../db';
import { transliterateTextToHindi } from '../components/HindiTranslitInput';

export { normalizeHinglishToHindi };

/**
 * Phonetic/Fuzzy Devanagari key function.
 * Normalizes Hindi characters and matras so searching in English or Hindi seamlessly matches
 * spelling variations (e.g., 'मीना' vs 'मीणा', 'पूजा' vs 'पुजा', 'आरती' vs 'आरति', 'दीपक' vs 'दिपक', 'विकास' vs 'विकाश', 'सुरेश' vs 'सुरेस').
 */
export function toFuzzyHindiKey(str: string | undefined | null): string {
  if (!str) return '';
  return str
    .toString()
    .toLowerCase()
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '')
    .replace(/\u093C/g, '') // remove nukta
    .replace(/[\u0901\u0902\u0903]/g, '') // remove chandrabindu, anusvara, visarga
    .replace(/[\u0940\u0941\u0942\u0943\u0944\u0947\u0948\u094B\u094C]/g, (m) => {
      if (m === '\u0940') return '\u093F'; // ी -> ि
      if (m === '\u0942') return '\u0941'; // ू -> ु
      if (m === '\u0948') return '\u0947'; // ै -> े
      if (m === '\u094C') return '\u094B'; // ौ -> ो
      return m;
    })
    .replace(/[\u0908]/g, '\u0907') // ई -> इ
    .replace(/[\u090A]/g, '\u0909') // ऊ -> उ
    .replace(/[\u0910]/g, '\u090F') // ऐ -> ए
    .replace(/[\u0914]/g, '\u0913') // औ -> ओ
    .replace(/[\u0936\u0937]/g, '\u0938') // श, ष -> स
    .replace(/[\u0923]/g, '\u0928') // ण -> न
    .replace(/[\u092C]/g, '\u0935') // ब -> व
    .replace(/[\u095C]/g, '\u0921') // ड़ -> ड
    .replace(/[\u095D]/g, '\u0922') // ढ़ -> ढ
    .replace(/\u094D/g, ''); // remove halant
}

/**
 * Custom React hook for debouncing fast-typing search inputs.
 * Ensures smooth typing without lag on large datasets (10,000+ records).
 */
export function useDebouncedValue<T>(value: T, delayMs = 200): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debouncedValue;
}

/**
 * Creates a universal search matcher for any item type.
 * Transliterates English input to Hindi (e.g. "Ram" -> "राम")
 * and checks both values simultaneously across all extracted fields.
 */
export function createGenericSearchMatcher<T>(
  query: string,
  extractFields: (item: T) => (string | number | undefined | null)[]
) {
  const trimmed = (query || '').trim();
  if (!trimmed) {
    return () => true;
  }

  const rawLower = trimmed.toLowerCase();
  const transliterated = transliterateTextToHindi(rawLower).toLowerCase();
  const phonetic = normalizeHinglishToHindi(rawLower);

  const engTokens = rawLower.split(/\s+/).filter(Boolean);
  const hindiTokens = transliterated.split(/\s+/).filter(Boolean);

  const normEngTokens = engTokens.map(t => normalizeHindiForSearch(t));
  const normHindiTokens = hindiTokens.map(t => normalizeHindiForSearch(t));
  const fuzzyHindiTokens = hindiTokens.map(t => toFuzzyHindiKey(t));
  const normPhoneticTokens = engTokens.map(t => normalizeHinglishToHindi(t));

  return (item: T): boolean => {
    if (!item) return false;

    const values = extractFields(item);
    const compositeTarget = values
      .filter(v => v !== undefined && v !== null)
      .join(' ');
    
    const rawTarget = compositeTarget.toLowerCase();
    const normTarget = normalizeHindiForSearch(compositeTarget);
    const fuzzyTarget = toFuzzyHindiKey(compositeTarget);

    for (let i = 0; i < normEngTokens.length; i++) {
      const engTok = normEngTokens[i];
      const hindiTok = normHindiTokens[i];
      const fuzzyTok = fuzzyHindiTokens[i];
      const phonTok = normPhoneticTokens[i];

      const matchesEng = engTok ? (rawTarget.includes(engTok) || normTarget.includes(engTok)) : false;
      const matchesHindi = hindiTok ? (normTarget.includes(hindiTok) || (fuzzyTok && fuzzyTarget.includes(fuzzyTok))) : false;
      const matchesPhon = phonTok ? normTarget.includes(phonTok) : false;

      if (!matchesEng && !matchesHindi && !matchesPhon) {
        return false;
      }
    }

    return true;
  };
}

/**
 * Creates an optimized search matcher function specifically for Student records.
 * 
 * Supports typing English names (e.g. "Ram", "Mohan", "Pooja", "Aarti", "Singh", "Sharma")
 * and instantly finding Unicode Hindi records ("राम", "मोहन", "पूजा", "आरती", "सिंह", "शर्मा")
 * including substring and similar name variations ("राम", "राम कुमार", "रामेश्वर", "रामप्रसाद", "श्री राम", "सियाराम").
 */
export function createStudentSearchMatcher(searchQuery: string) {
  const rawQuery = (searchQuery || '').trim();
  if (!rawQuery) return () => true;

  // Clean delimiters
  const clean = rawQuery
    .replace(/[()\[\]{}:;,\/\\|]/g, ' ')
    .replace(/\s*[-–—]\s*/g, ' ')
    .trim();

  if (!clean) return () => true;

  const lower = clean.toLowerCase();
  const transliterated = transliterateTextToHindi(lower).trim();
  const normTranslit = normalizeHindiForSearch(transliterated);
  const fuzzyTranslit = toFuzzyHindiKey(transliterated);
  const normTyped = normalizeHindiForSearch(lower);
  const fuzzyTyped = toFuzzyHindiKey(lower);
  const phonTyped = normalizeHinglishToHindi(lower);

  const tokens = lower.split(/\s+/).filter(Boolean);
  const tokenMatchers = tokens.map((tok) => {
    const tTrans = transliterateTextToHindi(tok).trim();
    return {
      raw: tok,
      normTrans: normalizeHindiForSearch(tTrans),
      fuzzyTrans: toFuzzyHindiKey(tTrans),
      normRaw: normalizeHindiForSearch(tok),
      fuzzyRaw: toFuzzyHindiKey(tok)
    };
  });

  return (student: any) => {
    if (!student) return false;

    // Target key fields for multi-field contain search
    const fields = [
      student.studentName,
      student.fatherName,
      student.motherName,
      student.rollNumber,
      student.scholarNo,
      student.samagraId,
      student.penNumber,
      student.apaarId,
      student.mobile,
      student.className,
      student.section,
      student.address,
      student.remarks,
      student.religion,
      student.caste,
      student.subCaste,
      student.generatedTcDetails?.outwardNo,
      student.generatedTcDetails?.place,
      student.generatedTcDetails?.village,
      student.generatedTcDetails?.gram,
      student.generatedTcDetails?.scholarNo,
      student.generatedTcDetails?.tcIssueDate
    ].map(v => (v !== undefined && v !== null ? v.toString() : ''));

    const rawFields = fields.map(f => f.toLowerCase());
    const normFields = fields.map(f => normalizeHindiForSearch(f));
    const fuzzyFields = fields.map(f => toFuzzyHindiKey(f));

    // 1. Direct full query contains match
    const matchesFull = rawFields.some((f, idx) => {
      const nf = normFields[idx];
      const ff = fuzzyFields[idx];
      return (
        f.includes(lower) ||
        (normTranslit && nf.includes(normTranslit)) ||
        (fuzzyTranslit && ff.includes(fuzzyTranslit)) ||
        (normTyped && nf.includes(normTyped)) ||
        (fuzzyTyped && ff.includes(fuzzyTyped)) ||
        (phonTyped && nf.includes(phonTyped))
      );
    });

    if (matchesFull) return true;

    // 2. Multi-token match (all typed words must match student fields)
    if (tokenMatchers.length > 1) {
      return tokenMatchers.every((tm) => {
        return rawFields.some((f, idx) => {
          const nf = normFields[idx];
          const ff = fuzzyFields[idx];
          return (
            f.includes(tm.raw) ||
            (tm.normTrans && nf.includes(tm.normTrans)) ||
            (tm.fuzzyTrans && ff.includes(tm.fuzzyTrans)) ||
            (tm.normRaw && nf.includes(tm.normRaw)) ||
            (tm.fuzzyRaw && ff.includes(tm.fuzzyRaw))
          );
        });
      });
    }

    return false;
  };
}
