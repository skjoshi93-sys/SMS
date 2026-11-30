/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  ComputedSheetBResult,
  EmployeeTaxProfile,
  FinancialYearTaxRuleSet,
  SheetBInputs,
} from '../types/incomeTax';
import {
  formatIndianComma,
  formatOneDecimal,
  formatTwoDecimal,
  getDefaultFooterLabels,
  getDefaultSheetBFyTitle,
  getDefaultSheetBTdsLabels,
} from '../lib/incomeTaxEngine';

interface IncomeTaxSheetBProps {
  employee: EmployeeTaxProfile;
  financialYear: string;
  inputs: SheetBInputs;
  computed: ComputedSheetBResult;
  ruleSet: FinancialYearTaxRuleSet;
}

const fmtOpt = (val: number, forceShow = false): string => {
  const num = Number(val) || 0;
  if (!forceShow && num === 0) return '';
  return formatOneDecimal(num);
};

export const IncomeTaxSheetB: React.FC<IncomeTaxSheetBProps> = ({
  employee,
  financialYear,
  inputs,
  computed,
  ruleSet,
}) => {
  const ov = inputs.overrides || {};
  const name = ov.name ?? employee.name;
  const fatherName =
    ov.fatherName && ov.fatherName.trim() !== '' && ov.fatherName.trim() !== 'Sh.'
      ? ov.fatherName
      : employee.fatherName;
  const designation = ov.designation ?? employee.designation;
  const schoolName = ov.schoolName ?? employee.schoolName;
  const panNo = ov.panNo ?? employee.panNo;
  const serialNo = ov.serialNo ?? employee.serialNo;

  const regimeConfig =
    inputs.regime === 'new' ? ruleSet.newRegime : ruleSet.oldRegime;
  const regimeTitle = inputs.regime === 'new' ? 'New Regime' : 'Old Regime';
  const fySubtitle = ov.sheetBFyTitle || getDefaultSheetBFyTitle(financialYear);
  const tdsDefaults = getDefaultSheetBTdsLabels(financialYear);
  const tdsLabelLeft = ov.tdsLabelLeft || tdsDefaults.left;
  const tdsLabelRight = ov.tdsLabelRight || tdsDefaults.right;
  const footerLeft = ov.footerLeftB || '';

  const declarationBody =
    ov.declarationText ||
    'सत्य निष्ठा से घोषणा करता हूं/करती हूं कि इस गणना पत्रक और इसके साथ उपयुक्त कथनो में दी गई जानकारी मेरे सर्वोत्तम ज्ञान और विश्वास अनुसार सही हैं।';

  const slabs = computed.slabResults;
  // Ensure at least 7 rows in slab block (like FY 2024-25 A-F + blank G, or FY 2025-26 A-G)
  const totalSlabRows = Math.max(7, slabs.length);
  const paddedSlabs = Array.from({ length: totalSlabRows }, (_, i) => {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    return (
      slabs[i] || {
        id: `pad-${i}`,
        letter: letters[i] || String(i + 1),
        labelHi: '',
        rateLabel: '',
        taxAmount: 0,
      }
    );
  });

  // Yellow 87A box sits in rows E..G (or last 3 slab rows) in cols 5-6
  const yellowStartIdx = Math.max(0, totalSlabRows - 3);
  const isNewRegime = inputs.regime === 'new';

  return (
    <div className="apa-sheet-b bg-white text-black mx-auto box-border select-text">
      {/* Top Title Row */}
      <div className="apa-b-top-header flex items-baseline justify-between">
        <div className="w-28" />
        <div className="apa-b-main-title text-center flex-1">
          आय का गणना पत्रक
        </div>
        <div className="apa-b-regime-label w-28 text-right">
          {regimeTitle}
        </div>
      </div>

      {/* Financial Year / Assessment Year Subtitle */}
      <div className="apa-b-fy-subtitle text-center">{fySubtitle}</div>

      {/* Unified Computation Grid */}
      <table className="apa-b-table w-full">
        <colgroup>
          <col style={{ width: '6.5%' }} />
          <col style={{ width: '5.5%' }} />
          <col style={{ width: '40.5%' }} />
          <col style={{ width: '8.5%' }} />
          <col style={{ width: '13.5%' }} />
          <col style={{ width: '12.5%' }} />
          <col style={{ width: '13.0%' }} />
        </colgroup>
        <tbody>
          {/* Employee Metadata Rows */}
          <tr>
            <td colSpan={2} className="apa-b-meta-lbl text-center">
              नाम आयकरदाता
            </td>
            <td className="apa-b-meta-val-bold text-center">{name}</td>
            <td colSpan={2} className="apa-b-meta-lbl text-center">
              पिता का नाम -
            </td>
            <td colSpan={2} className="apa-b-meta-val text-left pl-2">
              {fatherName}
            </td>
          </tr>
          <tr>
            <td className="apa-b-meta-lbl text-center">पदनाम</td>
            <td colSpan={2} className="apa-b-meta-val text-center">
              <div className="flex items-center justify-between w-full">
                <span className="flex-1 text-center">{designation}</span>
                <span className="apa-b-inline-sep">संस्था :-</span>
              </div>
            </td>
            <td colSpan={2} className="apa-b-meta-val text-center">
              {schoolName}
            </td>
            <td className="apa-b-meta-lbl text-center">Pan No. :-</td>
            <td className="apa-b-meta-val-bold text-center">{panNo}</td>
          </tr>

          {/* Column Headers */}
          <tr className="apa-b-col-head">
            <td className="text-center">क्रमांक</td>
            <td colSpan={2} className="text-center">
              मद
            </td>
            <td colSpan={2} className="text-center">
              मदानुसार गणना
            </td>
            <td className="text-center">परिणामी राशि</td>
            <td className="text-center">विशेष विवरण</td>
          </tr>

          {/* Row 1: Income from Salary */}
          <tr>
            <td className="text-center">1</td>
            <td colSpan={2} className="text-left pl-2">
              वेतन शीर्ष से आय (सभी भत्तों सहित)
            </td>
            <td colSpan={2} className="text-right font-bold">
              {formatOneDecimal(computed.salaryIncome)}
            </td>
            <td className="text-right font-bold">
              {Math.round(computed.salaryIncome)}
            </td>
            <td />
          </tr>

          {/* Row 2: Other Income (अ, ब, द, योग) */}
          <tr>
            <td rowSpan={4} className="text-center align-top pt-1">
              2
            </td>
            <td className="text-center">अ</td>
            <td className="text-left pl-1.5">गृह सम्पत्ति से आय / हानि</td>
            <td colSpan={2} className="text-right">
              {formatOneDecimal(inputs.otherIncomeHouseProperty)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">ब</td>
            <td className="text-left pl-1.5">सावधि जमा ब्याज</td>
            <td colSpan={2} className="text-right">
              {formatOneDecimal(inputs.otherIncomeFdInterest)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">द</td>
            <td className="text-left pl-1.5">बचत खाता ब्याज</td>
            <td colSpan={2} className="text-right">
              {formatOneDecimal(inputs.otherIncomeSavingsInterest)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center" />
            <td className="text-center font-bold">योग</td>
            <td colSpan={2} className="text-right font-bold">
              {formatOneDecimal(computed.otherIncomeTotal)}
            </td>
            <td />
            <td />
          </tr>

          {/* Row 3: Gross Total Income */}
          <tr>
            <td className="text-center">3</td>
            <td colSpan={2} className="text-left pl-2">
              सकल कुल आय (1+2)
            </td>
            <td colSpan={2} />
            <td className="text-right font-bold">
              {Math.round(computed.grossTotalIncome)}
            </td>
            <td />
          </tr>

          {/* Row 4: Deductions u/s 16 & 24(b) */}
          <tr>
            <td rowSpan={7} className="text-center align-top pt-1">
              4
            </td>
            <td colSpan={2} className="text-left pl-2">
              घटाइये :-
            </td>
            <td colSpan={2} />
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">A</td>
            <td className="text-left pl-1.5">वृत्तिकर</td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction4A_ProTax)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">B</td>
            <td className="text-left pl-1.5">गृह भाड़ा</td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction4B_Hra)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">C</td>
            <td className="text-left pl-1.5">अनुसूचित क्षेत्र भत्ता / वाहन भत्ता</td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction4C_ScheduledTransport)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">D</td>
            <td className="text-left pl-1.5">स्टेण्डर्ड डिडक्शन</td>
            <td colSpan={2} className="apa-b-bg-grey text-right font-bold">
              {formatOneDecimal(computed.deduction4D_Standard)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">E</td>
            <td className="text-left pl-1.5">
              हाउसिंग लोन पर ब्याज 24(b) (2 लाख तक)
            </td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction4E_HousingLoan24b)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td />
            <td className="text-center">योग</td>
            <td colSpan={2} className="text-right">
              {formatOneDecimal(computed.deduction4Total)}
            </td>
            <td />
            <td />
          </tr>

          {/* Row 5: Balance Income (3 - 4) */}
          <tr>
            <td className="text-center">5</td>
            <td colSpan={2} className="text-left pl-2">
              शेष आय (3 - 4) :-
            </td>
            <td colSpan={2} />
            <td className="text-right font-bold">
              {Math.round(computed.balanceIncome5)}
            </td>
            <td />
          </tr>

          {/* Row 6: Chapter VI-A Deductions (80CCD(2) & 80C) */}
          <tr>
            <td rowSpan={7} className="text-center align-top pt-1">
              6
            </td>
            <td colSpan={2} className="text-left pl-2">
              कटौतियाँ :-
            </td>
            <td colSpan={2} />
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">A</td>
            <td className="text-left pl-1.5">
              80CCD(2) Contribution to pension scheme
            </td>
            <td colSpan={2} className="text-right">
              {formatOneDecimal(computed.deduction6A_80CCD2)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">B</td>
            <td className="text-left pl-1.5">जी.आई.एस. / एफ.बी.एफ.</td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction6B_GisFbf)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">C</td>
            <td className="text-left pl-1.5">यूनिट बीमा योजना / एल.आय.सी.</td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction6C_LicUlip)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">D</td>
            <td className="text-left pl-1.5">N.S.C. / F.D. (टेक्स सेविंग योजना )</td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction6D_NscFd)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">E</td>
            <td className="text-left pl-1.5">बच्चों की शिक्षा फीस / हाउसिंग लोन</td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction6E_TuitionHousing)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td />
            <td className="text-center font-bold">योग</td>
            <td colSpan={2} className="text-right font-bold">
              {formatOneDecimal(computed.deduction6Total)}
            </td>
            <td className="apa-b-bg-purple text-right font-bold">
              {Math.round(computed.deduction6Total)}
            </td>
            <td className="text-right font-bold">
              {Math.round(computed.afterRow6Income)}
            </td>
          </tr>

          {/* Row 7: Chapter VI-A Deductions (80D .. 80TTA) */}
          <tr>
            <td rowSpan={7} className="text-center align-top pt-1">
              7
            </td>
            <td colSpan={2} className="text-left pl-2">
              कटौतियाँ :-
            </td>
            <td colSpan={2} />
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">A</td>
            <td className="text-left pl-1.5">चिकित्सा बीमा 80 डी</td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction7A_80D)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">B</td>
            <td className="text-left pl-1.5">विनिर्दिष्ट बीमारी 80 डी डी</td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction7B_80DD)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">C</td>
            <td className="text-left pl-1.5">80 DDA</td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction7C_80DDA)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">D</td>
            <td className="text-left pl-1.5">
              80U For Physically Disable/80DDB
            </td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction7D_80U80DDB)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td className="text-center">E</td>
            <td className="text-left pl-1.5">
              धारा 80 TTA बचत खाता ब्याज (10000/- तक)
            </td>
            <td colSpan={2} className="text-right">
              {fmtOpt(computed.deduction7E_80TTA)}
            </td>
            <td />
            <td />
          </tr>
          <tr>
            <td />
            <td className="text-center font-bold">योग</td>
            <td colSpan={2} className="text-right font-bold">
              {formatOneDecimal(computed.deduction7Total)}
            </td>
            <td className="apa-b-bg-purple text-right font-bold">
              {formatIndianComma(computed.taxableIncome)}
            </td>
            <td className="apa-b-bg-purple text-right">
              {Math.round(computed.diffFromZeroSlab)}
            </td>
          </tr>

          {/* Row 8: Taxable Income & Dynamic Slabs */}
          <tr>
            <td rowSpan={1 + totalSlabRows} className="text-center align-top pt-1">
              8
            </td>
            <td colSpan={2} className="text-left pl-2">
              कर योग्य आय
            </td>
            <td colSpan={2} />
            <td className="apa-b-bg-grey text-right font-bold">
              {formatIndianComma(computed.taxableIncome)}
            </td>
            <td />
          </tr>

          {paddedSlabs.map((slab, idx) => {
            const renderYellowBox = idx === yellowStartIdx;
            const skipRightCols = idx > yellowStartIdx;

            return (
              <tr key={slab.id}>
                <td className="text-center">{slab.letter}</td>
                <td className="text-left pl-1.5">{slab.labelHi}</td>
                <td className="text-center">{slab.rateLabel}</td>
                <td className="text-right">
                  {slab.labelHi ? formatOneDecimal(slab.taxAmount) : '0.0'}
                </td>
                {renderYellowBox && (
                  <td
                    colSpan={2}
                    rowSpan={totalSlabRows - yellowStartIdx}
                    className="apa-b-bg-yellow apa-b-yellow-cell text-center align-middle"
                  >
                    <div className="apa-b-rebate-title">
                      Less: Tax Rebate u.s.-87a
                    </div>
                    <div className="apa-b-rebate-note">
                      {regimeConfig.marginalReliefNoteHi}
                    </div>
                    {!isNewRegime && (
                      <div className="apa-b-rebate-sub">(Old Regime)</div>
                    )}
                  </td>
                )}
                {!renderYellowBox && !skipRightCols && (
                  <>
                    <td />
                    <td />
                  </>
                )}
              </tr>
            );
          })}

          {/* Row 9: Net Income Tax (after 87A Rebate) */}
          <tr>
            <td className="text-center">9</td>
            <td colSpan={2} className="text-left pl-2 font-bold">
              शुद्ध आयकर
            </td>
            <td colSpan={2} className="text-right font-bold">
              {formatTwoDecimal(computed.grossSlabTax)}
            </td>
            <td className="apa-b-bg-purple text-right font-bold">
              {computed.rebate87A + computed.marginalRelief > 0
                ? `-${formatIndianComma(computed.rebate87A + computed.marginalRelief)}`
                : '0'}
            </td>
            <td className="text-right font-bold">
              {formatOneDecimal(computed.netIncomeTaxBeforeCess)}
            </td>
          </tr>

          {/* Row 10: Surcharge, 4% Cess & Tax Deducted at Source */}
          <tr>
            <td rowSpan={3} className="text-center align-top pt-0.5">
              10
            </td>
            <td colSpan={2} className="text-left pl-2">
              आयकर पर सरचार्ज
            </td>
            <td colSpan={2} />
            <td
              colSpan={2}
              className="apa-b-bg-yellow apa-b-tds-head text-center font-bold italic"
            >
              Tax Deducted at Source
            </td>
          </tr>
          <tr>
            <td className="text-center">A</td>
            <td className="text-left pl-1.5">
              50 लाख से अधिक कर योग्य आय पर
            </td>
            <td className="text-center">
              {computed.surchargeRatePercent > 0
                ? `${computed.surchargeRatePercent}%`
                : '10%'}
            </td>
            <td className="text-right">
              {computed.surcharge > 0 ? formatTwoDecimal(computed.surcharge) : ''}
            </td>
            <td
              rowSpan={2}
              className="apa-b-bg-yellow apa-b-tds-label text-center align-middle font-bold"
            >
              {tdsLabelLeft}
            </td>
            <td
              rowSpan={2}
              className="apa-b-bg-yellow apa-b-tds-label text-center align-middle font-bold"
            >
              {tdsLabelRight}
            </td>
          </tr>
          <tr>
            <td className="text-center">B</td>
            <td colSpan={2} className="text-left pl-1.5 whitespace-nowrap">
              स्वास्थ्य एवं शिक्षा उपकर 4% शुद्ध आयकर पर
            </td>
            <td className="text-right">
              {formatTwoDecimal(computed.healthAndEduCess)}
            </td>
          </tr>

          {/* Row 11: Total Payable Tax */}
          <tr>
            <td className="text-center">11</td>
            <td colSpan={2} className="text-left pl-2 font-bold">
              भुगतान योग्य कुल आयकर
            </td>
            <td colSpan={2} className="text-right font-bold">
              {formatTwoDecimal(computed.totalTaxPayable)}
            </td>
            <td className="apa-b-bg-yellow text-right font-bold">
              {formatOneDecimal(computed.tdsMarToJan)}
            </td>
            <td className="apa-b-bg-yellow text-right font-bold">
              {formatOneDecimal(computed.balanceTaxPayableOrRefund)}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Declaration & Signature Section */}
      <div className="apa-b-declaration">
        <div className="apa-b-decl-line">
          <span className="inline-block w-10" />
          <span>मैं</span>
          <span className="inline-block w-14" />
          <span className="font-bold">{name}</span>
          <span className="inline-block w-10" />
          <span>{declarationBody}</span>
        </div>

        <div className="apa-b-sign-row flex items-end justify-between">
          <div className="w-[46%]">
            <span>स्थान :</span>{' '}
            <span className="ml-2">{inputs.place}</span>
          </div>
          <div className="w-[29%]">
            <span>दिनांक :</span>{' '}
            <span className="ml-2">{inputs.declarationDate}</span>
          </div>
          <div className="w-[25%] text-right font-normal">
            {inputs.employeeSignatureLabel || 'हस्ताक्षर कर्मचारी'}
          </div>
        </div>
      </div>

      {/* Bottom Official Footer */}
      <div className="apa-sheet-footer flex items-end justify-between">
        <div className="apa-footer-left italic">{footerLeft}</div>
        <div className="apa-footer-center font-bold">{serialNo}</div>
        <div className="apa-footer-right" />
      </div>
    </div>
  );
};
