/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  ArrearRow,
  ComputedSheetAResult,
  EmployeeTaxProfile,
  PayMonthRow,
  SheetBHeaderOverrides,
} from '../types/incomeTax';
import {
  calcHraFromBasicPay,
  getDefaultFooterLabels,
  getDefaultSheetAPeriodTitle,
} from '../lib/incomeTaxEngine';

interface IncomeTaxSheetAProps {
  employee: EmployeeTaxProfile;
  financialYear: string;
  months: PayMonthRow[];
  arrears: ArrearRow[];
  computed: ComputedSheetAResult;
  overrides?: SheetBHeaderOverrides;
}

const fmtInt = (val: number | null | undefined, showZero = true): string => {
  if (val === null || val === undefined) return '';
  const rounded = Math.round(Number(val) || 0);
  if (!showZero && rounded === 0) return '';
  return String(rounded);
};

export const IncomeTaxSheetA: React.FC<IncomeTaxSheetAProps> = ({
  employee,
  financialYear,
  months,
  arrears,
  computed,
  overrides = {},
}) => {
  const uniqueId = overrides.uniqueId ?? employee.uniqueId;
  const name = overrides.name ?? employee.name;
  const designation = overrides.designation ?? employee.designation;
  const schoolName = overrides.schoolName ?? employee.schoolName;
  const ddoName = overrides.ddoName ?? employee.ddoName;
  const panNo = overrides.panNo ?? employee.panNo;
  const npsNo = overrides.npsNo ?? employee.npsNo;
  const treasuryCode = overrides.treasuryCode ?? employee.treasuryCode;
  const serialNo = overrides.serialNo ?? employee.serialNo;

  const periodTitle =
    overrides.sheetAPeriodTitle || getDefaultSheetAPeriodTitle(financialYear);
  const footerLeft = overrides.footerLeftA || '';

  // Split DDO text cleanly into two lines if it contains a trailing numeric code like "DIST.EDU.OFF.DHAR  1102003002"
  const ddoParts = ddoName.trim().split(/\s{2,}/);
  const ddoLine1 = ddoParts[0] || '';
  const ddoLine2 = ddoParts.slice(1).join(' ');

  return (
    <div className="apa-sheet-a bg-white text-black mx-auto box-border select-text">
      {/* Main Title */}
      <div className="apa-a-title text-center">
        <span>Annual Pay Account :</span>
        <span className="inline-block w-4" />
        <span>{periodTitle}</span>
      </div>

      {/* Employee & Office Metadata Block */}
      <table className="apa-a-meta-table w-full">
        <colgroup>
          <col style={{ width: '16%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: '11%' }} />
          <col style={{ width: '17%' }} />
          <col style={{ width: '17%' }} />
          <col style={{ width: '21%' }} />
        </colgroup>
        <tbody>
          <tr>
            <td className="apa-meta-label">Unique ID:</td>
            <td className="apa-meta-val">{uniqueId}</td>
            <td className="apa-meta-label text-right pr-2">Name:</td>
            <td className="apa-meta-val">{name}</td>
            <td className="apa-meta-label text-right pr-2">Designation:</td>
            <td className="apa-meta-val">{designation}</td>
          </tr>
          <tr>
            <td className="apa-meta-label whitespace-nowrap" colSpan={1}>
              School/Office/Institute Name:
            </td>
            <td className="apa-meta-val" colSpan={3}>
              {schoolName}
            </td>
            <td className="apa-meta-label text-right pr-2 align-top">
              Payment Authority/DDO:
            </td>
            <td className="apa-meta-val apa-ddo-cell align-top">
              <div>{ddoLine1}</div>
              {ddoLine2 && <div>{ddoLine2}</div>}
            </td>
          </tr>
          <tr>
            <td className="apa-meta-label">PAN No:</td>
            <td className="apa-meta-val">{panNo}</td>
            <td className="apa-meta-label text-right pr-2">
              NPS No:
            </td>
            <td className="apa-meta-val">{npsNo}</td>
            <td className="apa-meta-label text-right pr-2">Treasury Code:</td>
            <td className="apa-meta-val">{treasuryCode}</td>
          </tr>
        </tbody>
      </table>

      {/* Main Pay & Deduction Ledger Table */}
      <table className="apa-a-grid w-full">
        <colgroup>
          <col style={{ width: '4.1%' }} />
          <col style={{ width: '7.8%' }} />
          <col style={{ width: '7.4%' }} />
          <col style={{ width: '4.6%' }} />
          <col style={{ width: '6.8%' }} />
          <col style={{ width: '4.2%' }} />
          <col style={{ width: '5.8%' }} />
          <col style={{ width: '4.8%' }} />
          <col style={{ width: '5.1%' }} />
          <col style={{ width: '7.6%' }} />
          <col style={{ width: '6.3%' }} />
          <col style={{ width: '5.6%' }} />
          <col style={{ width: '4.7%' }} />
          <col style={{ width: '5.2%' }} />
          <col style={{ width: '4.7%' }} />
          <col style={{ width: '5.2%' }} />
          <col style={{ width: '6.3%' }} />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2} className="apa-th-top align-top text-left">
              S.
              <br />
              No
            </th>
            <th rowSpan={2} className="apa-th-top align-top text-left">
              Month
            </th>
            <th colSpan={7} className="apa-th-group text-center font-bold">
              Details of Payment
            </th>
            <th rowSpan={2} className="apa-th-vertical-wrap font-bold italic">
              <div className="apa-vertical-box">
                <span className="apa-vertical-text">Total Payment</span>
              </div>
            </th>
            <th colSpan={7} className="apa-th-group text-center font-bold">
              Details of Deduction
            </th>
          </tr>
          <tr>
            <th className="apa-th-sub align-top text-left">
              Basic
              <br />
              Pay
            </th>
            <th className="apa-th-vertical-wrap">
              <div className="apa-vertical-box">
                <span className="apa-vertical-text">Dearness Pay</span>
              </div>
            </th>
            <th className="apa-th-sub align-top text-left">DA</th>
            <th className="apa-th-sub align-top text-left">CCA</th>
            <th className="apa-th-sub align-top text-left">HRA</th>
            <th className="apa-th-vertical-wrap">
              <div className="apa-vertical-box">
                <span className="apa-vertical-text">Interim Relief</span>
              </div>
            </th>
            <th className="apa-th-vertical-wrap">
              <div className="apa-vertical-box">
                <span className="apa-vertical-text">Other Payment</span>
              </div>
            </th>
            <th className="apa-th-sub align-top text-left">NPS</th>
            <th className="apa-th-sub align-top text-left">GIS</th>
            <th className="apa-th-vertical-wrap">
              <div className="apa-vertical-box">
                <span className="apa-vertical-text">Recovery</span>
              </div>
            </th>
            <th className="apa-th-sub align-top text-left leading-[1.1]">
              House
              <br />
              Rent
            </th>
            <th className="apa-th-vertical-wrap">
              <div className="apa-vertical-box">
                <span className="apa-vertical-text">Advance</span>
              </div>
            </th>
            <th className="apa-th-sub align-top text-left leading-[1.1]">
              Pro.
              <br />
              Tax
            </th>
            <th className="apa-th-sub align-top text-left leading-[1.1]">
              Income
              <br />
              Tax
            </th>
          </tr>
        </thead>
        <tbody>
          {months.map((row, idx) => (
            <tr key={row.sNo}>
              <td className="text-right">{row.sNo}</td>
              <td className="text-left">{row.monthLabel}</td>
              <td className="text-right">{fmtInt(row.basicPay)}</td>
              <td className="text-right">{fmtInt(row.dearnessPay)}</td>
              <td className="text-right">{fmtInt(row.da)}</td>
              <td className="text-right">
                {idx >= 10 || Number(row.cca) !== 0 ? fmtInt(row.cca) : ''}
              </td>
              <td className="text-right">{fmtInt(calcHraFromBasicPay(row.basicPay))}</td>
              <td className="text-right">{fmtInt(row.interimRelief)}</td>
              <td className="text-right">{fmtInt(row.otherPayment)}</td>
              <td className="text-right">
                {fmtInt(computed.monthTotalPayments[idx])}
              </td>
              <td className="text-right">{fmtInt(row.nps)}</td>
              <td className="text-right">{fmtInt(row.gis)}</td>
              <td className="text-right">{fmtInt(row.recovery)}</td>
              <td className="text-right">{fmtInt(row.houseRent)}</td>
              <td className="text-right">{fmtInt(row.advance)}</td>
              <td className="text-right">{fmtInt(row.proTax)}</td>
              <td className="text-right">{fmtInt(row.incomeTax)}</td>
            </tr>
          ))}

          {/* Monthly Total Row */}
          <tr className="apa-total-row">
            <td />
            <td className="text-left font-bold">Total</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.basicPay)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.dearnessPay)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.da)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.cca)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.hra)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.interimRelief)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.otherPayment)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.totalPayment)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.nps)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.gis)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.recovery)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.houseRent)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.advance)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.proTax)}</td>
            <td className="text-right font-bold">{fmtInt(computed.monthlyTotals.incomeTax)}</td>
          </tr>

          {/* 4 Arrears Rows (13..16) */}
          {arrears.map((row, idx) => (
            <tr key={row.sNo}>
              <td className="text-right">{row.sNo}</td>
              <td className="text-left">{row.label || 'Arrears'}</td>
              <td className="text-right">{fmtInt(row.basicPay)}</td>
              <td className="text-right">{fmtInt(row.dearnessPay)}</td>
              <td className="text-right">{fmtInt(row.da)}</td>
              <td className="text-right">{fmtInt(row.cca)}</td>
              <td className="text-right">
                {fmtInt(
                  row.basicPay !== null && row.basicPay !== undefined
                    ? calcHraFromBasicPay(row.basicPay)
                    : row.hra
                )}
              </td>
              <td className="text-right">{fmtInt(row.interimRelief)}</td>
              <td className="text-right">{fmtInt(row.otherPayment)}</td>
              <td className="text-right">{fmtInt(computed.arrearTotalPayments[idx])}</td>
              <td className="text-right">{fmtInt(row.nps)}</td>
              <td className="text-right">{fmtInt(row.gis)}</td>
              <td className="text-right">{fmtInt(row.recovery)}</td>
              <td className="text-right">{fmtInt(row.houseRent)}</td>
              <td className="text-right">{fmtInt(row.advance)}</td>
              <td className="text-right">{fmtInt(row.proTax)}</td>
              <td className="text-right">{fmtInt(row.incomeTax)}</td>
            </tr>
          ))}

          {/* Arrears Total Row */}
          <tr className="apa-total-row">
            <td />
            <td className="text-left font-bold">Total</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.basicPay)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.dearnessPay)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.da)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.cca)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.hra)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.interimRelief)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.otherPayment)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.totalPayment)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.nps)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.gis)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.recovery)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.houseRent)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.advance)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.proTax)}</td>
            <td className="text-right font-bold">{fmtInt(computed.arrearsTotals.incomeTax)}</td>
          </tr>

          {/* Grant Total Row */}
          <tr className="apa-total-row">
            <td colSpan={2} className="text-center font-bold">
              Grant Total
            </td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.basicPay)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.dearnessPay)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.da)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.cca)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.hra)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.interimRelief)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.otherPayment)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.totalPayment)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.nps)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.gis)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.recovery)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.houseRent)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.advance)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.proTax)}</td>
            <td className="text-right font-bold">{fmtInt(computed.grantTotals.incomeTax)}</td>
          </tr>
        </tbody>
      </table>

      {/* Bottom Official Footer */}
      <div className="apa-sheet-footer flex items-end justify-between">
        <div className="apa-footer-left italic">{footerLeft}</div>
        <div className="apa-footer-center font-bold">{serialNo}</div>
        <div className="apa-footer-right" />
      </div>
    </div>
  );
};
