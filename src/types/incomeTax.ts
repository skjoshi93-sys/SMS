/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type TaxRegimeType = 'new' | 'old';

export interface TaxSlabRule {
  id: string;
  labelHi: string;
  rateLabel: string;
  minIncome: number;
  maxIncome: number | null;
  ratePercent: number;
}

export interface SurchargeSlab {
  minIncome: number;
  maxIncome: number | null;
  ratePercent: number;
}

export interface TaxRegimeConfig {
  standardDeduction: number;
  section87aMaxIncome: number;
  section87aMaxRebate: number;
  marginalReliefEnabled: boolean;
  marginalReliefNoteHi: string;
  zeroTaxThresholdDisplay: number;
  slabs: TaxSlabRule[];
  cessPercent: number;
  surchargeSlabs: SurchargeSlab[];
  allow80C: boolean;
  max80CLimit: number;
  allow80CCD2: boolean;
  allow80D: boolean;
  allow80TTA: boolean;
  max80TTALimit: number;
  allowProTaxDeduction: boolean;
  allowHraExemption: boolean;
  allowHomeLoanInterest: boolean;
  maxHomeLoanInterest: number;
}

export interface FinancialYearTaxRuleSet {
  financialYear: string; // e.g. '2024-25'
  assessmentYear: string; // e.g. '2025-26'
  label: string;
  newRegime: TaxRegimeConfig;
  oldRegime: TaxRegimeConfig;
  isCustom?: boolean;
  updatedAt?: number;
}

export interface InstitutionTaxDefaults {
  schoolName: string;
  ddoName: string;
  treasuryCode: string;
  defaultPlace: string;
  defaultFooterPrefixA: string;
  defaultFooterPrefixB: string;
}

export interface EmployeeTaxProfile {
  id: string;
  uniqueId: string;
  name: string;
  fatherName: string;
  designation: string;
  schoolName: string;
  ddoName: string;
  panNo: string;
  npsNo: string;
  treasuryCode: string;
  serialNo: string;
  serviceStartDate?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PayMonthRow {
  sNo: number;
  monthLabel: string;
  basicPay: number;
  dearnessPay: number;
  da: number;
  cca: number;
  hra: number;
  interimRelief: number;
  otherPayment: number;
  nps: number;
  gis: number;
  recovery: number;
  houseRent: number;
  advance: number;
  proTax: number;
  incomeTax: number;
  autoCalcDa?: boolean;
  daPercent?: number;
  autoCalcNps?: boolean;
}

export interface ArrearRow {
  sNo: number;
  label: string;
  basicPay: number | null;
  dearnessPay: number | null;
  da: number | null;
  cca: number | null;
  hra: number | null;
  interimRelief: number | null;
  otherPayment: number | null;
  nps: number | null;
  gis: number | null;
  recovery: number | null;
  houseRent: number | null;
  advance: number | null;
  proTax: number | null;
  incomeTax: number | null;
}

export interface SheetBHeaderOverrides {
  uniqueId?: string;
  name?: string;
  fatherName?: string;
  designation?: string;
  schoolName?: string;
  ddoName?: string;
  panNo?: string;
  npsNo?: string;
  treasuryCode?: string;
  serialNo?: string;
  sheetAPeriodTitle?: string;
  sheetBFyTitle?: string;
  footerLeftA?: string;
  footerLeftB?: string;
  tdsLabelLeft?: string;
  tdsLabelRight?: string;
  declarationText?: string;
}

export interface SheetBInputs {
  regime: TaxRegimeType;
  otherIncomeHouseProperty: number;
  otherIncomeFdInterest: number;
  otherIncomeSavingsInterest: number;
  deductionProTaxOverride: number | null;
  deductionHraExemption: number;
  deductionScheduledAreaTransport: number;
  standardDeductionOverride: number | null;
  deductionHousingLoan24b: number;
  deduction80CCD2: number;
  deductionGisFbfOverride: number | null;
  deductionLicUlip: number;
  deductionNscFdTaxSaving: number;
  deductionTuitionFeeHousingPrincipal: number;
  deduction80D: number;
  deduction80DD: number;
  deduction80DDA: number;
  deduction80U80DDB: number;
  deduction80TTA: number;
  tdsMarToJanOverride: number | null;
  place: string;
  declarationDate: string;
  employeeSignatureLabel: string;
  overrides: SheetBHeaderOverrides;
}

export interface EmployeeYearRecord {
  id: string;
  employeeId: string;
  financialYear: string;
  months: PayMonthRow[];
  arrears: ArrearRow[];
  sheetB: SheetBInputs;
  updatedAt: number;
}

export interface SheetAColumnTotals {
  basicPay: number;
  dearnessPay: number;
  da: number;
  cca: number;
  hra: number;
  interimRelief: number;
  otherPayment: number;
  totalPayment: number;
  nps: number;
  gis: number;
  recovery: number;
  houseRent: number;
  advance: number;
  proTax: number;
  incomeTax: number;
}

export interface ComputedSheetAResult {
  monthTotalPayments: number[];
  monthlyTotals: SheetAColumnTotals;
  arrearTotalPayments: number[];
  arrearsTotals: SheetAColumnTotals;
  grantTotals: SheetAColumnTotals;
  tdsMarToJan: number;
  tdsFeb: number;
}

export interface ComputedSlabResult {
  id: string;
  letter: string;
  labelHi: string;
  rateLabel: string;
  taxAmount: number;
}

export interface ComputedSheetBResult {
  salaryIncome: number;
  otherIncomeTotal: number;
  grossTotalIncome: number;
  deduction4A_ProTax: number;
  deduction4B_Hra: number;
  deduction4C_ScheduledTransport: number;
  deduction4D_Standard: number;
  deduction4E_HousingLoan24b: number;
  deduction4Total: number;
  balanceIncome5: number;
  deduction6A_80CCD2: number;
  deduction6B_GisFbf: number;
  deduction6C_LicUlip: number;
  deduction6D_NscFd: number;
  deduction6E_TuitionHousing: number;
  deduction6Total: number;
  afterRow6Income: number;
  deduction7A_80D: number;
  deduction7B_80DD: number;
  deduction7C_80DDA: number;
  deduction7D_80U80DDB: number;
  deduction7E_80TTA: number;
  deduction7Total: number;
  taxableIncome: number;
  diffFromZeroSlab: number;
  slabResults: ComputedSlabResult[];
  grossSlabTax: number;
  rebate87A: number;
  marginalRelief: number;
  netIncomeTaxBeforeCess: number;
  surcharge: number;
  surchargeRatePercent: number;
  healthAndEduCess: number;
  totalTaxPayable: number;
  tdsMarToJan: number;
  balanceTaxPayableOrRefund: number;
}

export interface IncomeTaxApaStore {
  institutionDefaults: InstitutionTaxDefaults;
  employees: EmployeeTaxProfile[];
  records: EmployeeYearRecord[];
  customTaxRules: Record<string, FinancialYearTaxRuleSet>;
  updatedAt: number;
}
