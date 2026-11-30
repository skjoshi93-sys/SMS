/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ArrearRow,
  ComputedSheetAResult,
  ComputedSheetBResult,
  ComputedSlabResult,
  EmployeeTaxProfile,
  EmployeeYearRecord,
  FinancialYearTaxRuleSet,
  IncomeTaxApaStore,
  InstitutionTaxDefaults,
  PayMonthRow,
  SheetAColumnTotals,
  SheetBInputs,
  TaxRegimeConfig,
  TaxRegimeType,
} from '../types/incomeTax';

const SHORT_MONTHS = ['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb'];

export function parseFinancialYearYears(fy: string): { startYear: number; endYear: number } {
  const m = String(fy || '').trim().match(/^(\d{4})\s*[-–]\s*(\d{2,4})$/);
  if (m) {
    const startYear = parseInt(m[1], 10);
    const endRaw = m[2];
    const endYear = endRaw.length === 2 ? Math.floor(startYear / 100) * 100 + parseInt(endRaw, 10) : parseInt(endRaw, 10);
    return { startYear, endYear };
  }
  const nowYear = new Date().getFullYear();
  return { startYear: nowYear, endYear: nowYear + 1 };
}

export function getAssessmentYearFromFy(fy: string): string {
  const { startYear, endYear } = parseFinancialYearYears(fy);
  return `${startYear + 1}-${endYear + 1}`;
}

export function getFullFinancialYearLabel(fy: string): string {
  const { startYear, endYear } = parseFinancialYearYears(fy);
  return `${startYear}-${endYear}`;
}

export function getDefaultSheetAPeriodTitle(fy: string): string {
  const { startYear, endYear } = parseFinancialYearYears(fy);
  return `01-04-${startYear} to 31-03-${endYear}`;
}

export function getDefaultSheetBFyTitle(fy: string): string {
  const { startYear, endYear } = parseFinancialYearYears(fy);
  return `( वित्तीय वर्ष ${startYear}-${endYear} कर निर्धारण वर्ष ${startYear + 1}-${endYear + 1} )`;
}

export function getDefaultSheetBTdsLabels(fy: string): { left: string; right: string } {
  const { startYear, endYear } = parseFinancialYearYears(fy);
  const s2 = String(startYear).slice(-2);
  const e2 = String(endYear).slice(-2);
  return {
    left: `मार्च ${s2} से जनवरी ${e2} तक कर कटौती`,
    right: `Pay: फरवरी ${e2} शेष कर देयता/वापसी`,
  };
}

export function getDefaultFooterLabels(_fy: string): { footerA: string; footerB: string } {
  return {
    footerA: '',
    footerB: '',
  };
}

// Built-in Authoritative Indian Income Tax Rules (FY 2023-24 through FY 2026-27+)
const OLD_REGIME_COMMON: TaxRegimeConfig = {
  standardDeduction: 50000,
  section87aMaxIncome: 500000,
  section87aMaxRebate: 12500,
  marginalReliefEnabled: false,
  marginalReliefNoteHi: 'करयोग्य आय Rs. 5 लाख तक होने पर',
  zeroTaxThresholdDisplay: 250000,
  slabs: [
    { id: 'old-1', labelHi: 'रू. 0 से रू. 2.50 लाख तक', rateLabel: 'Nill', minIncome: 0, maxIncome: 250000, ratePercent: 0 },
    { id: 'old-2', labelHi: 'रू. 2.50 लाख से 5.00 लाख तक', rateLabel: '5%', minIncome: 250000, maxIncome: 500000, ratePercent: 5 },
    { id: 'old-3', labelHi: 'रू. 5.00 लाख से 10.00 लाख तक', rateLabel: '20%', minIncome: 500000, maxIncome: 1000000, ratePercent: 20 },
    { id: 'old-4', labelHi: 'रू. 10.00 लाख से अधिक', rateLabel: '30%', minIncome: 1000000, maxIncome: null, ratePercent: 30 },
  ],
  cessPercent: 4,
  surchargeSlabs: [
    { minIncome: 5000000, maxIncome: 10000000, ratePercent: 10 },
    { minIncome: 10000000, maxIncome: 20000000, ratePercent: 15 },
    { minIncome: 20000000, maxIncome: 50000000, ratePercent: 25 },
    { minIncome: 50000000, maxIncome: null, ratePercent: 37 },
  ],
  allow80C: true,
  max80CLimit: 150000,
  allow80CCD2: true,
  allow80D: true,
  allow80TTA: true,
  max80TTALimit: 10000,
  allowProTaxDeduction: true,
  allowHraExemption: true,
  allowHomeLoanInterest: true,
  maxHomeLoanInterest: 200000,
};

const NEW_REGIME_2023_24: TaxRegimeConfig = {
  standardDeduction: 50000,
  section87aMaxIncome: 700000,
  section87aMaxRebate: 25000,
  marginalReliefEnabled: true,
  marginalReliefNoteHi: 'करयोग्य आय Rs. 7 लाख से 7.27 तक होने पर',
  zeroTaxThresholdDisplay: 300000,
  slabs: [
    { id: 'n23-1', labelHi: 'रू. 0 से रू. 3.00 लाख तक', rateLabel: 'Nill', minIncome: 0, maxIncome: 300000, ratePercent: 0 },
    { id: 'n23-2', labelHi: 'रू. 3.00 लाख से 6.00 लाख तक', rateLabel: '5%', minIncome: 300000, maxIncome: 600000, ratePercent: 5 },
    { id: 'n23-3', labelHi: 'रू. 6.00 लाख से 9.00 लाख तक', rateLabel: '10%', minIncome: 600000, maxIncome: 900000, ratePercent: 10 },
    { id: 'n23-4', labelHi: 'रू. 9.00 लाख से 12.00 लाख तक', rateLabel: '15%', minIncome: 900000, maxIncome: 1200000, ratePercent: 15 },
    { id: 'n23-5', labelHi: 'रू. 12.00 लाख से 15.00 लाख तक', rateLabel: '20%', minIncome: 1200000, maxIncome: 1500000, ratePercent: 20 },
    { id: 'n23-6', labelHi: 'रू. 15.00 लाख से अधिक', rateLabel: '30%', minIncome: 1500000, maxIncome: null, ratePercent: 30 },
  ],
  cessPercent: 4,
  surchargeSlabs: [
    { minIncome: 5000000, maxIncome: 10000000, ratePercent: 10 },
    { minIncome: 10000000, maxIncome: 20000000, ratePercent: 15 },
    { minIncome: 20000000, maxIncome: null, ratePercent: 25 },
  ],
  allow80C: false,
  max80CLimit: 0,
  allow80CCD2: true,
  allow80D: false,
  allow80TTA: false,
  max80TTALimit: 0,
  allowProTaxDeduction: false,
  allowHraExemption: false,
  allowHomeLoanInterest: false,
  maxHomeLoanInterest: 0,
};

const NEW_REGIME_2024_25: TaxRegimeConfig = {
  ...NEW_REGIME_2023_24,
  standardDeduction: 75000,
  marginalReliefNoteHi: 'करयोग्य आय Rs. 7 लाख से 7.25 तक होने पर',
  slabs: [
    { id: 'n24-1', labelHi: 'रू. 0 से रू. 3.00 लाख तक', rateLabel: 'Nill', minIncome: 0, maxIncome: 300000, ratePercent: 0 },
    { id: 'n24-2', labelHi: 'रू. 3.00 लाख से 7.00 लाख तक', rateLabel: '5%', minIncome: 300000, maxIncome: 700000, ratePercent: 5 },
    { id: 'n24-3', labelHi: 'रू. 7.00 लाख से 10.00 लाख तक', rateLabel: '10%', minIncome: 700000, maxIncome: 1000000, ratePercent: 10 },
    { id: 'n24-4', labelHi: 'रू. 10.00 लाख से 12.00 लाख तक', rateLabel: '15%', minIncome: 1000000, maxIncome: 1200000, ratePercent: 15 },
    { id: 'n24-5', labelHi: 'रू. 12.00 लाख से 15.00 लाख तक', rateLabel: '20%', minIncome: 1200000, maxIncome: 1500000, ratePercent: 20 },
    { id: 'n24-6', labelHi: 'रू. 15.00 लाख से अधिक', rateLabel: '30%', minIncome: 1500000, maxIncome: null, ratePercent: 30 },
  ],
};

const NEW_REGIME_2025_26_PLUS: TaxRegimeConfig = {
  standardDeduction: 75000,
  section87aMaxIncome: 1200000,
  section87aMaxRebate: 60000,
  marginalReliefEnabled: true,
  marginalReliefNoteHi: 'करयोग्य आय Rs. 12 लाख से 12.60 तक होने पर',
  zeroTaxThresholdDisplay: 400000,
  slabs: [
    { id: 'n25-1', labelHi: 'रू. 0 से रू. 4.00 लाख तक', rateLabel: 'Nill', minIncome: 0, maxIncome: 400000, ratePercent: 0 },
    { id: 'n25-2', labelHi: 'रू. 4.00 लाख से 8.00 लाख तक', rateLabel: '5%', minIncome: 400000, maxIncome: 800000, ratePercent: 5 },
    { id: 'n25-3', labelHi: 'रू. 8.00 लाख से 12.00 लाख तक', rateLabel: '10%', minIncome: 800000, maxIncome: 1200000, ratePercent: 10 },
    { id: 'n25-4', labelHi: 'रू. 12.00 लाख से 16.00 लाख तक', rateLabel: '15%', minIncome: 1200000, maxIncome: 1600000, ratePercent: 15 },
    { id: 'n25-5', labelHi: 'रू. 16.00 लाख से 20.00 लाख तक', rateLabel: '20%', minIncome: 1600000, maxIncome: 2000000, ratePercent: 20 },
    { id: 'n25-6', labelHi: 'रू. 20.00 लाख से 24.00 लाख तक', rateLabel: '25%', minIncome: 2000000, maxIncome: 2400000, ratePercent: 25 },
    { id: 'n25-7', labelHi: 'रू. 24.00 लाख से अधिक', rateLabel: '30%', minIncome: 2400000, maxIncome: null, ratePercent: 30 },
  ],
  cessPercent: 4,
  surchargeSlabs: [
    { minIncome: 5000000, maxIncome: 10000000, ratePercent: 10 },
    { minIncome: 10000000, maxIncome: 20000000, ratePercent: 15 },
    { minIncome: 20000000, maxIncome: null, ratePercent: 25 },
  ],
  allow80C: false,
  max80CLimit: 0,
  allow80CCD2: true,
  allow80D: false,
  allow80TTA: false,
  max80TTALimit: 0,
  allowProTaxDeduction: false,
  allowHraExemption: false,
  allowHomeLoanInterest: false,
  maxHomeLoanInterest: 0,
};

export const BUILTIN_TAX_RULES: Record<string, FinancialYearTaxRuleSet> = {
  '2023-24': {
    financialYear: '2023-24',
    assessmentYear: '2024-25',
    label: 'FY 2023-24 (AY 2024-25)',
    newRegime: NEW_REGIME_2023_24,
    oldRegime: OLD_REGIME_COMMON,
  },
  '2024-25': {
    financialYear: '2024-25',
    assessmentYear: '2025-26',
    label: 'FY 2024-25 (AY 2025-26)',
    newRegime: NEW_REGIME_2024_25,
    oldRegime: OLD_REGIME_COMMON,
  },
  '2025-26': {
    financialYear: '2025-26',
    assessmentYear: '2026-27',
    label: 'FY 2025-26 (AY 2026-27) — Budget 2025',
    newRegime: NEW_REGIME_2025_26_PLUS,
    oldRegime: OLD_REGIME_COMMON,
  },
  '2026-27': {
    financialYear: '2026-27',
    assessmentYear: '2027-28',
    label: 'FY 2026-27 (AY 2027-28)',
    newRegime: NEW_REGIME_2025_26_PLUS,
    oldRegime: OLD_REGIME_COMMON,
  },
};

export function resolveTaxRuleSetForFy(
  fy: string,
  customTaxRules: Record<string, FinancialYearTaxRuleSet> = {}
): FinancialYearTaxRuleSet {
  if (customTaxRules[fy]) {
    return customTaxRules[fy];
  }
  if (BUILTIN_TAX_RULES[fy]) {
    return BUILTIN_TAX_RULES[fy];
  }
  // Auto-adopt for any future FY (e.g. 2027-28, 2028-29): inherit latest custom or built-in ruleset
  const { startYear, endYear } = parseFinancialYearYears(fy);
  const allKnownKeys = Array.from(
    new Set([...Object.keys(BUILTIN_TAX_RULES), ...Object.keys(customTaxRules)])
  ).sort();
  const latestKey = allKnownKeys[allKnownKeys.length - 1] || '2026-27';
  const baseRule = customTaxRules[latestKey] || BUILTIN_TAX_RULES[latestKey] || BUILTIN_TAX_RULES['2025-26'];
  return {
    ...JSON.parse(JSON.stringify(baseRule)),
    financialYear: fy,
    assessmentYear: `${startYear + 1}-${String(endYear + 1).slice(-2)}`,
    label: `FY ${fy} (Auto-Adopted Latest Regime)`,
  };
}

export function calcHraFromBasicPay(basicPay: number | null | undefined): number {
  return Math.round((Number(basicPay) || 0) * 0.05);
}

export function generateDefaultMonthsForFy(fy: string): PayMonthRow[] {
  const { startYear, endYear } = parseFinancialYearYears(fy);
  const s2 = String(startYear).slice(-2);
  const e2 = String(endYear).slice(-2);
  return SHORT_MONTHS.map((m, idx) => {
    const yr = idx < 10 ? s2 : e2; // Mar..Dec -> startYear, Jan..Feb -> endYear
    return {
      sNo: idx + 1,
      monthLabel: `${m}-${yr}`,
      basicPay: 0,
      dearnessPay: 0,
      da: 0,
      cca: 0,
      hra: 0,
      interimRelief: 0,
      otherPayment: 0,
      nps: 0,
      gis: 0,
      recovery: 0,
      houseRent: 0,
      advance: 0,
      proTax: 0,
      incomeTax: 0,
      autoCalcDa: false,
      daPercent: 55,
      autoCalcNps: false,
    };
  });
}

export function generateDefaultArrears(): ArrearRow[] {
  return [13, 14, 15, 16].map((sNo) => ({
    sNo,
    label: 'Arrears',
    basicPay: sNo === 13 ? 0 : null,
    dearnessPay: null,
    da: null,
    cca: null,
    hra: null,
    interimRelief: null,
    otherPayment: null,
    nps: sNo >= 14 ? 0 : null,
    gis: null,
    recovery: null,
    houseRent: null,
    advance: null,
    proTax: null,
    incomeTax: null,
  }));
}

export function createDefaultSheetBInputs(
  fy: string,
  defaults?: Partial<InstitutionTaxDefaults>
): SheetBInputs {
  return {
    regime: 'new',
    otherIncomeHouseProperty: 0,
    otherIncomeFdInterest: 0,
    otherIncomeSavingsInterest: 0,
    deductionProTaxOverride: null,
    deductionHraExemption: 0,
    deductionScheduledAreaTransport: 0,
    standardDeductionOverride: null,
    deductionHousingLoan24b: 0,
    deduction80CCD2: 0,
    deductionGisFbfOverride: null,
    deductionLicUlip: 0,
    deductionNscFdTaxSaving: 0,
    deductionTuitionFeeHousingPrincipal: 0,
    deduction80D: 0,
    deduction80DD: 0,
    deduction80DDA: 0,
    deduction80U80DDB: 0,
    deduction80TTA: 0,
    tdsMarToJanOverride: null,
    place: defaults?.defaultPlace || '',
    declarationDate: '',
    employeeSignatureLabel: 'हस्ताक्षर कर्मचारी',
    overrides: {},
  };
}

function n(v: number | null | undefined): number {
  const num = Number(v);
  return Number.isFinite(num) ? num : 0;
}

export function computeSheetATotals(
  months: PayMonthRow[],
  arrears: ArrearRow[]
): ComputedSheetAResult {
  const emptyTotals = (): SheetAColumnTotals => ({
    basicPay: 0,
    dearnessPay: 0,
    da: 0,
    cca: 0,
    hra: 0,
    interimRelief: 0,
    otherPayment: 0,
    totalPayment: 0,
    nps: 0,
    gis: 0,
    recovery: 0,
    houseRent: 0,
    advance: 0,
    proTax: 0,
    incomeTax: 0,
  });

  const monthlyTotals = emptyTotals();
  const monthTotalPayments: number[] = [];
  let tdsMarToJan = 0;
  let tdsFeb = 0;

  months.forEach((row, idx) => {
    const rowHra = calcHraFromBasicPay(row.basicPay);
    const rowPayment =
      n(row.basicPay) +
      n(row.dearnessPay) +
      n(row.da) +
      n(row.cca) +
      rowHra +
      n(row.interimRelief) +
      n(row.otherPayment);
    monthTotalPayments.push(rowPayment);

    monthlyTotals.basicPay += n(row.basicPay);
    monthlyTotals.dearnessPay += n(row.dearnessPay);
    monthlyTotals.da += n(row.da);
    monthlyTotals.cca += n(row.cca);
    monthlyTotals.hra += rowHra;
    monthlyTotals.interimRelief += n(row.interimRelief);
    monthlyTotals.otherPayment += n(row.otherPayment);
    monthlyTotals.totalPayment += rowPayment;
    monthlyTotals.nps += n(row.nps);
    monthlyTotals.gis += n(row.gis);
    monthlyTotals.recovery += n(row.recovery);
    monthlyTotals.houseRent += n(row.houseRent);
    monthlyTotals.advance += n(row.advance);
    monthlyTotals.proTax += n(row.proTax);
    monthlyTotals.incomeTax += n(row.incomeTax);

    if (idx < 11) {
      tdsMarToJan += n(row.incomeTax);
    } else {
      tdsFeb += n(row.incomeTax);
    }
  });

  const arrearsTotals = emptyTotals();
  const arrearTotalPayments: number[] = [];

  arrears.forEach((row) => {
    const rowHra =
      row.basicPay !== null && row.basicPay !== undefined
        ? calcHraFromBasicPay(row.basicPay)
        : n(row.hra);
    const rowPayment =
      n(row.basicPay) +
      n(row.dearnessPay) +
      n(row.da) +
      n(row.cca) +
      rowHra +
      n(row.interimRelief) +
      n(row.otherPayment);
    arrearTotalPayments.push(rowPayment);

    arrearsTotals.basicPay += n(row.basicPay);
    arrearsTotals.dearnessPay += n(row.dearnessPay);
    arrearsTotals.da += n(row.da);
    arrearsTotals.cca += n(row.cca);
    arrearsTotals.hra += rowHra;
    arrearsTotals.interimRelief += n(row.interimRelief);
    arrearsTotals.otherPayment += n(row.otherPayment);
    arrearsTotals.totalPayment += rowPayment;
    arrearsTotals.nps += n(row.nps);
    arrearsTotals.gis += n(row.gis);
    arrearsTotals.recovery += n(row.recovery);
    arrearsTotals.houseRent += n(row.houseRent);
    arrearsTotals.advance += n(row.advance);
    arrearsTotals.proTax += n(row.proTax);
    arrearsTotals.incomeTax += n(row.incomeTax);
    tdsMarToJan += n(row.incomeTax);
  });

  const grantTotals: SheetAColumnTotals = {
    basicPay: monthlyTotals.basicPay + arrearsTotals.basicPay,
    dearnessPay: monthlyTotals.dearnessPay + arrearsTotals.dearnessPay,
    da: monthlyTotals.da + arrearsTotals.da,
    cca: monthlyTotals.cca + arrearsTotals.cca,
    hra: monthlyTotals.hra + arrearsTotals.hra,
    interimRelief: monthlyTotals.interimRelief + arrearsTotals.interimRelief,
    otherPayment: monthlyTotals.otherPayment + arrearsTotals.otherPayment,
    totalPayment: monthlyTotals.totalPayment + arrearsTotals.totalPayment,
    nps: monthlyTotals.nps + arrearsTotals.nps,
    gis: monthlyTotals.gis + arrearsTotals.gis,
    recovery: monthlyTotals.recovery + arrearsTotals.recovery,
    houseRent: monthlyTotals.houseRent + arrearsTotals.houseRent,
    advance: monthlyTotals.advance + arrearsTotals.advance,
    proTax: monthlyTotals.proTax + arrearsTotals.proTax,
    incomeTax: monthlyTotals.incomeTax + arrearsTotals.incomeTax,
  };

  return {
    monthTotalPayments,
    monthlyTotals,
    arrearTotalPayments,
    arrearsTotals,
    grantTotals,
    tdsMarToJan,
    tdsFeb,
  };
}

export function computeSheetB(
  sheetAResult: ComputedSheetAResult,
  inputs: SheetBInputs,
  ruleSet: FinancialYearTaxRuleSet,
  regimeOverride?: TaxRegimeType
): ComputedSheetBResult {
  const activeRegimeType = regimeOverride || inputs.regime;
  const regimeCfg = activeRegimeType === 'new' ? ruleSet.newRegime : ruleSet.oldRegime;

  const salaryIncome = sheetAResult.grantTotals.totalPayment;
  const otherIncomeTotal =
    n(inputs.otherIncomeHouseProperty) +
    n(inputs.otherIncomeFdInterest) +
    n(inputs.otherIncomeSavingsInterest);
  const grossTotalIncome = salaryIncome + otherIncomeTotal;

  // Row 4 Deductions (Section 16 & 24b)
  const deduction4A_ProTax =
    inputs.deductionProTaxOverride !== null && inputs.deductionProTaxOverride !== undefined
      ? n(inputs.deductionProTaxOverride)
      : regimeCfg.allowProTaxDeduction
        ? sheetAResult.grantTotals.proTax
        : 0;

  const deduction4B_Hra = regimeCfg.allowHraExemption ? n(inputs.deductionHraExemption) : 0;
  const deduction4C_ScheduledTransport = n(inputs.deductionScheduledAreaTransport);
  const deduction4D_Standard =
    inputs.standardDeductionOverride !== null && inputs.standardDeductionOverride !== undefined
      ? n(inputs.standardDeductionOverride)
      : salaryIncome > 0
        ? Math.min(salaryIncome, regimeCfg.standardDeduction)
        : 0;
  const deduction4E_HousingLoan24b = regimeCfg.allowHomeLoanInterest
    ? Math.min(n(inputs.deductionHousingLoan24b), regimeCfg.maxHomeLoanInterest)
    : 0;

  const deduction4Total =
    deduction4A_ProTax +
    deduction4B_Hra +
    deduction4C_ScheduledTransport +
    deduction4D_Standard +
    deduction4E_HousingLoan24b;

  const balanceIncome5 = Math.max(0, grossTotalIncome - deduction4Total);

  // Row 6 Deductions (80CCD(2) & 80C)
  const deduction6A_80CCD2 = regimeCfg.allow80CCD2 ? n(inputs.deduction80CCD2) : 0;
  const rawGis =
    inputs.deductionGisFbfOverride !== null && inputs.deductionGisFbfOverride !== undefined
      ? n(inputs.deductionGisFbfOverride)
      : regimeCfg.allow80C
        ? sheetAResult.grantTotals.gis
        : 0;

  const deduction6B_GisFbf = regimeCfg.allow80C ? rawGis : 0;
  const deduction6C_LicUlip = regimeCfg.allow80C ? n(inputs.deductionLicUlip) : 0;
  const deduction6D_NscFd = regimeCfg.allow80C ? n(inputs.deductionNscFdTaxSaving) : 0;
  const deduction6E_TuitionHousing = regimeCfg.allow80C ? n(inputs.deductionTuitionFeeHousingPrincipal) : 0;

  const raw80CSum =
    deduction6B_GisFbf +
    deduction6C_LicUlip +
    deduction6D_NscFd +
    deduction6E_TuitionHousing;
  const capped80C = regimeCfg.allow80C ? Math.min(raw80CSum, regimeCfg.max80CLimit) : 0;
  const deduction6Total = deduction6A_80CCD2 + capped80C;
  const afterRow6Income = Math.max(0, balanceIncome5 - deduction6Total);

  // Row 7 Deductions (80D, 80DD, 80DDA, 80U/80DDB, 80TTA)
  const deduction7A_80D = regimeCfg.allow80D ? n(inputs.deduction80D) : 0;
  const deduction7B_80DD = regimeCfg.allow80D ? n(inputs.deduction80DD) : 0;
  const deduction7C_80DDA = regimeCfg.allow80D ? n(inputs.deduction80DDA) : 0;
  const deduction7D_80U80DDB = regimeCfg.allow80D ? n(inputs.deduction80U80DDB) : 0;
  const deduction7E_80TTA = regimeCfg.allow80TTA
    ? Math.min(n(inputs.deduction80TTA), regimeCfg.max80TTALimit)
    : 0;
  const deduction7Total =
    deduction7A_80D +
    deduction7B_80DD +
    deduction7C_80DDA +
    deduction7D_80U80DDB +
    deduction7E_80TTA;

  const taxableIncome = Math.max(0, afterRow6Income - deduction7Total);
  const diffFromZeroSlab = taxableIncome - regimeCfg.zeroTaxThresholdDisplay;

  // Row 8 Slab-wise Calculation
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  let grossSlabTax = 0;
  const slabResults: ComputedSlabResult[] = regimeCfg.slabs.map((slab, idx) => {
    const upper = slab.maxIncome === null ? Infinity : slab.maxIncome;
    const taxableInSlab = Math.max(0, Math.min(taxableIncome, upper) - slab.minIncome);
    const slabTax = Math.round((taxableInSlab * slab.ratePercent) / 100);
    grossSlabTax += slabTax;
    return {
      id: slab.id,
      letter: letters[idx] || String(idx + 1),
      labelHi: slab.labelHi,
      rateLabel: slab.rateLabel,
      taxAmount: slabTax,
    };
  });

  // Row 9 Rebate u/s 87A + Marginal Relief
  let rebate87A = 0;
  let marginalRelief = 0;

  if (taxableIncome <= regimeCfg.section87aMaxIncome) {
    rebate87A = Math.min(grossSlabTax, regimeCfg.section87aMaxRebate);
  } else if (regimeCfg.marginalReliefEnabled) {
    const excessOverLimit = taxableIncome - regimeCfg.section87aMaxIncome;
    if (grossSlabTax > excessOverLimit) {
      marginalRelief = Math.round(grossSlabTax - excessOverLimit);
    }
  }

  const netIncomeTaxBeforeCess = Math.max(0, grossSlabTax - rebate87A - marginalRelief);

  // Row 10 Surcharge & 4% Cess
  let surchargeRatePercent = 0;
  for (const s of regimeCfg.surchargeSlabs) {
    const upper = s.maxIncome === null ? Infinity : s.maxIncome;
    if (taxableIncome > s.minIncome && taxableIncome <= upper) {
      surchargeRatePercent = s.ratePercent;
      break;
    }
  }
  const surcharge = surchargeRatePercent > 0 ? Math.round((netIncomeTaxBeforeCess * surchargeRatePercent) / 100) : 0;
  const healthAndEduCess = Math.round(((netIncomeTaxBeforeCess + surcharge) * regimeCfg.cessPercent) / 100);

  // Row 11 Total Payable & TDS Adjustment
  const totalTaxPayable = Math.round(netIncomeTaxBeforeCess + surcharge + healthAndEduCess);
  const tdsMarToJan =
    inputs.tdsMarToJanOverride !== null && inputs.tdsMarToJanOverride !== undefined
      ? n(inputs.tdsMarToJanOverride)
      : sheetAResult.tdsMarToJan;
  const balanceTaxPayableOrRefund = totalTaxPayable - tdsMarToJan;

  return {
    salaryIncome,
    otherIncomeTotal,
    grossTotalIncome,
    deduction4A_ProTax,
    deduction4B_Hra,
    deduction4C_ScheduledTransport,
    deduction4D_Standard,
    deduction4E_HousingLoan24b,
    deduction4Total,
    balanceIncome5,
    deduction6A_80CCD2,
    deduction6B_GisFbf,
    deduction6C_LicUlip,
    deduction6D_NscFd,
    deduction6E_TuitionHousing,
    deduction6Total,
    afterRow6Income,
    deduction7A_80D,
    deduction7B_80DD,
    deduction7C_80DDA,
    deduction7D_80U80DDB,
    deduction7E_80TTA,
    deduction7Total,
    taxableIncome,
    diffFromZeroSlab,
    slabResults,
    grossSlabTax,
    rebate87A,
    marginalRelief,
    netIncomeTaxBeforeCess,
    surcharge,
    surchargeRatePercent,
    healthAndEduCess,
    totalTaxPayable,
    tdsMarToJan,
    balanceTaxPayableOrRefund,
  };
}

export function formatIndianComma(num: number): string {
  const val = Math.round(Number(num) || 0);
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  return sign + abs.toLocaleString('en-IN');
}

export function formatOneDecimal(num: number): string {
  const val = Number(num) || 0;
  return val.toFixed(1);
}

export function formatTwoDecimal(num: number): string {
  const val = Number(num) || 0;
  return val.toFixed(2);
}

// Initial Store seeded with authentic attached 2024-25 and 2025-26 employee records (editable & multi-employee ready)
export function createInitialIncomeTaxStore(): IncomeTaxApaStore {
  const institutionDefaults: InstitutionTaxDefaults = {
    schoolName: 'HSS MODEL SCHOOL DHAR [ 23250412727 ]',
    ddoName: 'DIST.EDU.OFF.DHAR  1102003002',
    treasuryCode: '110414313',
    defaultPlace: '',
    defaultFooterPrefixA: 'APA',
    defaultFooterPrefixB: 'APA',
  };

  const empMahera: EmployeeTaxProfile = {
    id: 'emp_cf8952',
    uniqueId: 'CF8952',
    name: 'Mahera',
    fatherName: 'Sh. Moinuddin',
    designation: 'Upper Middle Teacher',
    schoolName: 'HSS MODEL SCHOOL DHAR [ 23250412727 ]',
    ddoName: 'DIST.EDU.OFF.DHAR  1102003002',
    panNo: 'CZJPM7572H',
    npsNo: '110262227629',
    treasuryCode: '110414313',
    serialNo: '33',
    serviceStartDate: '2024-10-01',
    createdAt: 1730000000000,
    updatedAt: 1730000000000,
  };

  // FY 2024-25 Months (Oct-24 joining) — HRA strictly 5% of Basic Pay
  const months2425 = generateDefaultMonthsForFy('2024-25').map((row, idx) => {
    if (idx === 7) {
      // Oct-24
      return { ...row, basicPay: 4905, da: 2452, hra: calcHraFromBasicPay(4905), nps: 736, gis: 0, proTax: 125, daPercent: 50 };
    }
    if (idx >= 8 && idx <= 9) {
      // Nov-24, Dec-24
      return { ...row, basicPay: 25340, da: 12670, hra: calcHraFromBasicPay(25340), nps: 3801, gis: 400, proTax: 125, daPercent: 50 };
    }
    if (idx >= 10) {
      // Jan-25, Feb-25
      return { ...row, basicPay: 25340, da: 12670, hra: calcHraFromBasicPay(25340), nps: 3801, gis: 400, proTax: 0, daPercent: 50 };
    }
    return { ...row, daPercent: 50 };
  });

  const rec2425: EmployeeYearRecord = {
    id: 'emp_cf8952__2024-25',
    employeeId: 'emp_cf8952',
    financialYear: '2024-25',
    months: months2425,
    arrears: generateDefaultArrears(),
    sheetB: {
      ...createDefaultSheetBInputs('2024-25', institutionDefaults),
      overrides: {},
    },
    updatedAt: 1741000000000,
  };

  // FY 2025-26 Months — HRA strictly 5% of Basic Pay
  const months2526 = generateDefaultMonthsForFy('2025-26').map((row, idx) => {
    if (idx === 0) {
      return { ...row, basicPay: 25340, da: 12670, hra: calcHraFromBasicPay(25340), nps: 3801, gis: 400, proTax: 208, daPercent: 50 };
    }
    if (idx === 1) {
      return { ...row, basicPay: 25340, da: 12670, hra: calcHraFromBasicPay(25340), nps: 3801, gis: 400, proTax: 208, daPercent: 50 };
    }
    if (idx >= 2 && idx <= 6) {
      return { ...row, basicPay: 25340, da: 13937, hra: calcHraFromBasicPay(25340), nps: 3928, gis: 400, proTax: 208, daPercent: 55 };
    }
    if (idx === 7) {
      return { ...row, basicPay: 26041, da: 14323, hra: calcHraFromBasicPay(26041), nps: 4036, gis: 400, proTax: 208, daPercent: 55 };
    }
    if (idx === 8) {
      return { ...row, basicPay: 28960, da: 15928, hra: calcHraFromBasicPay(28960), nps: 4489, gis: 400, proTax: 208, daPercent: 55 };
    }
    if (idx === 9 || idx === 10) {
      return { ...row, basicPay: 28960, da: 15928, hra: calcHraFromBasicPay(28960), nps: 4489, gis: 400, proTax: 208, daPercent: 55 };
    }
    return { ...row, basicPay: 28960, da: 15928, hra: calcHraFromBasicPay(28960), nps: 4489, gis: 400, proTax: 212, daPercent: 55 };
  });

  const rec2526: EmployeeYearRecord = {
    id: 'emp_cf8952__2025-26',
    employeeId: 'emp_cf8952',
    financialYear: '2025-26',
    months: months2526,
    arrears: generateDefaultArrears(),
    sheetB: {
      ...createDefaultSheetBInputs('2025-26', institutionDefaults),
      overrides: {},
    },
    updatedAt: 1772000000000,
  };

  return {
    institutionDefaults,
    employees: [empMahera],
    records: [rec2425, rec2526],
    customTaxRules: {},
    updatedAt: Date.now(),
  };
}
