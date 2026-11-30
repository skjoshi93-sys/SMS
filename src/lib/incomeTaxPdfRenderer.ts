/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import {
  ArrearRow,
  ComputedSheetAResult,
  ComputedSheetBResult,
  EmployeeTaxProfile,
  FinancialYearTaxRuleSet,
  PayMonthRow,
  SheetBHeaderOverrides,
  SheetBInputs,
} from '../types/incomeTax';
import {
  calcHraFromBasicPay,
  formatIndianComma,
  formatOneDecimal,
  formatTwoDecimal,
  getDefaultFooterLabels,
  getDefaultSheetAPeriodTitle,
  getDefaultSheetBFyTitle,
  getDefaultSheetBTdsLabels,
} from './incomeTaxEngine';

export const PDF_PAGE_W_MM = 210;
export const PDF_PAGE_H_MM = 296;
const CANVAS_PX_PER_MM = 12; // ~305 DPI (2520 x 3552 px)
const PT_TO_MM = 25.4 / 72;

const FONT_SHEET_A = `'Times New Roman', 'Tinos', Georgia, serif`;
const FONT_SHEET_B = `'Times New Roman', 'Tinos', 'Noto Serif Devanagari', 'Tiro Devanagari Hindi', serif`;
const FONT_FOOTER = `'Calibri', 'Arial', 'Poppins', sans-serif`;

const ptToMm = (sizePt: number): number => sizePt * PT_TO_MM;

export interface PdfDrawRecord {
  kind: 'cell' | 'rotated' | 'text';
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export async function ensureIncomeTaxPdfFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    const loads = [
      document.fonts.load('400 32px "Tinos"'),
      document.fonts.load('700 32px "Tinos"'),
      document.fonts.load('italic 700 32px "Tinos"'),
      document.fonts.load('400 32px "Noto Serif Devanagari"'),
      document.fonts.load('600 32px "Noto Serif Devanagari"'),
      document.fonts.load('700 32px "Noto Serif Devanagari"'),
    ];
    await Promise.allSettled(loads);
    await document.fonts.ready;
  } catch {
    // fallback safely to available fonts
  }
}

function createA4Canvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PDF_PAGE_W_MM * CANVAS_PX_PER_MM);
  canvas.height = Math.round(PDF_PAGE_H_MM * CANVAS_PX_PER_MM);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for PDF generation.');
  }
  ctx.scale(CANVAS_PX_PER_MM, CANVAS_PX_PER_MM);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PDF_PAGE_W_MM, PDF_PAGE_H_MM);
  return { canvas, ctx };
}

/**
 * Rasterizes fonts at native 305-DPI pixel scale (~30-65px) by temporarily
 * undoing CANVAS_PX_PER_MM scaling so browsers never quantize small px fonts.
 */
function withNativeFontPx<T>(
  ctx: CanvasRenderingContext2D,
  sizePt: number,
  family: string,
  opts: { bold?: boolean; italic?: boolean } | undefined,
  fn: () => T
): T {
  const nativePx = ptToMm(sizePt) * CANVAS_PX_PER_MM;
  const style = opts?.italic ? 'italic ' : '';
  const weight = opts?.bold ? '700 ' : '400 ';
  ctx.save();
  ctx.scale(1 / CANVAS_PX_PER_MM, 1 / CANVAS_PX_PER_MM);
  ctx.font = `${style}${weight}${nativePx.toFixed(2)}px ${family}`;
  try {
    return fn();
  } finally {
    ctx.restore();
  }
}

function measureTextMm(
  ctx: CanvasRenderingContext2D,
  text: string,
  sizePt: number,
  family: string,
  opts?: { bold?: boolean; italic?: boolean }
): number {
  return withNativeFontPx(
    ctx,
    sizePt,
    family,
    opts,
    () => ctx.measureText(text).width / CANVAS_PX_PER_MM
  );
}

function getMiddleBaselineOffsetMm(
  ctx: CanvasRenderingContext2D,
  sizePt: number,
  family: string,
  opts?: { bold?: boolean; italic?: boolean },
  sample = 'Ag09अकम'
): number {
  return withNativeFontPx(ctx, sizePt, family, opts, () => {
    const m = ctx.measureText(sample);
    if (
      typeof m.actualBoundingBoxAscent === 'number' &&
      typeof m.actualBoundingBoxDescent === 'number' &&
      m.actualBoundingBoxAscent > 0
    ) {
      return (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / (2 * CANVAS_PX_PER_MM);
    }
    return ptToMm(sizePt) * 0.34;
  });
}

function fillTextNativeMm(
  ctx: CanvasRenderingContext2D,
  text: string,
  xMm: number,
  yMm: number,
  sizePt: number,
  family: string,
  opts?: {
    bold?: boolean;
    italic?: boolean;
    align?: CanvasTextAlign;
    color?: string;
    underline?: boolean;
  }
): number {
  let measuredW = 0;
  withNativeFontPx(ctx, sizePt, family, opts, () => {
    ctx.fillStyle = opts?.color || '#000000';
    ctx.textAlign = opts?.align || 'left';
    ctx.textBaseline = 'alphabetic';
    const px = xMm * CANVAS_PX_PER_MM;
    const py = yMm * CANVAS_PX_PER_MM;
    ctx.fillText(text, px, py);
    measuredW = ctx.measureText(text).width / CANVAS_PX_PER_MM;
  });

  if (opts?.underline && measuredW > 0) {
    const align = opts.align || 'left';
    const ux =
      align === 'center'
        ? xMm - measuredW / 2
        : align === 'right'
          ? xMm - measuredW
          : xMm;
    ctx.strokeStyle = opts?.color || '#000000';
    ctx.lineWidth = 0.2;
    ctx.beginPath();
    ctx.moveTo(ux, yMm + 0.48);
    ctx.lineTo(ux + measuredW, yMm + 0.48);
    ctx.stroke();
  }
  return measuredW;
}

function wrapTextLinesMm(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthMm: number,
  sizePt: number,
  family: string,
  opts?: { bold?: boolean; italic?: boolean }
): string[] {
  return withNativeFontPx(ctx, sizePt, family, opts, () => {
    const maxPx = maxWidthMm * CANVAS_PX_PER_MM;
    const rawParagraphs = String(text ?? '').split('\n');
    const lines: string[] = [];

    for (const para of rawParagraphs) {
      const trimmed = para.trim();
      if (!trimmed) {
        lines.push('');
        continue;
      }
      const words = trimmed.split(/\s+/);
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxPx || !current) {
          current = candidate;
        } else {
          lines.push(current);
          current = word;
        }
      }
      if (current) lines.push(current);
    }
    return lines.length > 0 ? lines : [''];
  });
}

function fitFontSizePt(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthMm: number,
  basePt: number,
  minPt: number,
  family: string,
  opts?: { bold?: boolean; italic?: boolean }
): number {
  let size = basePt;
  while (size > minPt) {
    if (measureTextMm(ctx, text, size, family, opts) <= maxWidthMm) break;
    size = Number((size - 0.3).toFixed(2));
  }
  return Math.max(minPt, size);
}

interface DrawCellOptions {
  text?: string;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle' | 'bottom';
  fontSizePt?: number;
  minFontSizePt?: number;
  fontFamily?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  wrap?: boolean;
  bgColor?: string;
  borderColor?: string;
  borderTopColor?: string;
  borderBottomColor?: string;
  borderLeftColor?: string;
  borderRightColor?: string;
  borderWidth?: number;
  padX?: number;
  padY?: number;
  lineHeightFactor?: number;
  color?: string;
}

function drawCellBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: DrawCellOptions = {},
  audit?: PdfDrawRecord[]
): void {
  const {
    text = '',
    align = 'left',
    valign = 'middle',
    fontSizePt = 8.6,
    minFontSizePt = 6.4,
    fontFamily = FONT_SHEET_B,
    bold = false,
    italic = false,
    underline = false,
    wrap = false,
    bgColor,
    borderColor = '#b5b5b5',
    borderTopColor = borderColor,
    borderBottomColor = borderColor,
    borderLeftColor = borderColor,
    borderRightColor = borderColor,
    borderWidth = 0.22,
    padX = 1.25,
    padY = 0.65,
    lineHeightFactor = 1.22,
    color = '#000000',
  } = opts;

  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(x, y, w, h);
  }

  ctx.lineWidth = borderWidth;
  if (borderTopColor !== 'none') {
    ctx.strokeStyle = borderTopColor;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();
  }
  if (borderBottomColor !== 'none') {
    ctx.strokeStyle = borderBottomColor;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y + h);
    ctx.stroke();
  }
  if (borderLeftColor !== 'none') {
    ctx.strokeStyle = borderLeftColor;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + h);
    ctx.stroke();
  }
  if (borderRightColor !== 'none') {
    ctx.strokeStyle = borderRightColor;
    ctx.beginPath();
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.stroke();
  }

  const content = String(text ?? '');
  if (!content) return;
  if (audit) {
    audit.push({ kind: 'cell', text: content, x, y, w, h });
  }

  const usableW = Math.max(1, w - padX * 2);

  if (wrap) {
    let activePt = fontSizePt;
    let lines = [''];
    let lineStep = ptToMm(activePt) * lineHeightFactor;

    while (activePt >= minFontSizePt) {
      lines = wrapTextLinesMm(ctx, content, usableW, activePt, fontFamily, {
        bold,
        italic,
      });
      lineStep = ptToMm(activePt) * lineHeightFactor;
      const neededH = lines.length * lineStep;
      if (neededH <= h - padY * 1.4 || activePt <= minFontSizePt) {
        break;
      }
      activePt = Number((activePt - 0.35).toFixed(2));
    }

    const halfOffset = getMiddleBaselineOffsetMm(ctx, activePt, fontFamily, {
      bold,
      italic,
    });
    const totalTextH = (lines.length - 1) * lineStep;
    let startCenterY = y + h / 2 - totalTextH / 2;
    if (valign === 'top') {
      startCenterY = y + padY + lineStep / 2;
    } else if (valign === 'bottom') {
      startCenterY = y + h - padY - lineStep / 2 - totalTextH;
    }

    lines.forEach((line, idx) => {
      if (!line) return;
      const baselineY = startCenterY + idx * lineStep + halfOffset;
      let textX = x + padX;
      if (align === 'center') textX = x + w / 2;
      else if (align === 'right') textX = x + w - padX;
      fillTextNativeMm(ctx, line, textX, baselineY, activePt, fontFamily, {
        bold,
        italic,
        align,
        color,
        underline,
      });
    });
    return;
  }

  const usedPt = fitFontSizePt(ctx, content, usableW, fontSizePt, minFontSizePt, fontFamily, {
    bold,
    italic,
  });
  const halfOffset = getMiddleBaselineOffsetMm(ctx, usedPt, fontFamily, {
    bold,
    italic,
  });

  let baselineY = y + h / 2 + halfOffset;
  if (valign === 'top') {
    baselineY = y + padY + ptToMm(usedPt) * 0.82;
  } else if (valign === 'bottom') {
    baselineY = y + h - padY - ptToMm(usedPt) * 0.18;
  }

  let textX = x + padX;
  if (align === 'center') textX = x + w / 2;
  else if (align === 'right') textX = x + w - padX;

  fillTextNativeMm(ctx, content, textX, baselineY, usedPt, fontFamily, {
    bold,
    italic,
    align,
    color,
    underline,
  });
}

function drawRotatedHeaderCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  opts?: { bold?: boolean; italic?: boolean; fontSizePt?: number },
  audit?: PdfDrawRecord[]
): void {
  drawCellBox(ctx, x, y, w, h, {
    borderColor: '#bfbfbf',
    borderBottomColor: '#8c8c8c',
    borderWidth: 0.24,
  });

  if (audit) {
    audit.push({ kind: 'rotated', text: label, x, y, w, h });
  }

  const usableLen = h - 2.4;
  const usedPt = fitFontSizePt(
    ctx,
    label,
    usableLen,
    opts?.fontSizePt ?? 8.8,
    6.6,
    FONT_SHEET_A,
    { bold: opts?.bold, italic: opts?.italic }
  );

  const halfOffset = getMiddleBaselineOffsetMm(
    ctx,
    usedPt,
    FONT_SHEET_A,
    { bold: opts?.bold, italic: opts?.italic },
    'TotalPayment'
  );

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(Math.PI / 2);
  fillTextNativeMm(ctx, label, 0, halfOffset, usedPt, FONT_SHEET_A, {
    bold: opts?.bold,
    italic: opts?.italic,
    align: 'center',
    color: '#000000',
  });
  ctx.restore();
}

const fmtSheetAInt = (val: number | null | undefined, showZero = true): string => {
  if (val === null || val === undefined) return '';
  const rounded = Math.round(Number(val) || 0);
  if (!showZero && rounded === 0) return '';
  return String(rounded);
};

export function renderSheetAToCtx(
  ctx: CanvasRenderingContext2D,
  params: {
    employee: EmployeeTaxProfile;
    financialYear: string;
    months: PayMonthRow[];
    arrears: ArrearRow[];
    computed: ComputedSheetAResult;
    overrides?: SheetBHeaderOverrides;
  },
  audit?: PdfDrawRecord[]
): { contentBottomY: number } {
  const { employee, financialYear, months, arrears, computed, overrides = {} } = params;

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

  const ddoParts = ddoName.trim().split(/\s{2,}/);
  const ddoLine1 = ddoParts[0] || '';
  const ddoLine2 = ddoParts.slice(1).join(' ');

  const marginX = 13;
  const contentW = PDF_PAGE_W_MM - marginX * 2; // 184mm
  let y = 14;

  // Title
  fillTextNativeMm(
    ctx,
    `Annual Pay Account :    ${periodTitle}`,
    PDF_PAGE_W_MM / 2,
    y + 4.5,
    15.5,
    FONT_SHEET_A,
    { bold: true, italic: true, align: 'center' }
  );
  y += 10.5;

  // Metadata Block (borderless 6-column table)
  const metaWidths = [0.16, 0.18, 0.11, 0.17, 0.17, 0.21].map((p) => p * contentW);
  const metaX: number[] = [];
  let mx = marginX;
  for (const w of metaWidths) {
    metaX.push(mx);
    mx += w;
  }

  const noBorder = {
    borderTopColor: 'none',
    borderBottomColor: 'none',
    borderLeftColor: 'none',
    borderRightColor: 'none',
    fontFamily: FONT_SHEET_A,
    fontSizePt: 9.4,
    padX: 1,
    padY: 0.4,
  } as const;

  const metaH1 = 6.2;
  drawCellBox(ctx, metaX[0], y, metaWidths[0], metaH1, { ...noBorder, text: 'Unique ID:' }, audit);
  drawCellBox(ctx, metaX[1], y, metaWidths[1], metaH1, { ...noBorder, text: uniqueId }, audit);
  drawCellBox(ctx, metaX[2], y, metaWidths[2], metaH1, { ...noBorder, text: 'Name:', align: 'right', padX: 1.5 }, audit);
  drawCellBox(ctx, metaX[3], y, metaWidths[3], metaH1, { ...noBorder, text: name }, audit);
  drawCellBox(ctx, metaX[4], y, metaWidths[4], metaH1, { ...noBorder, text: 'Designation:', align: 'right', padX: 1.5 }, audit);
  drawCellBox(ctx, metaX[5], y, metaWidths[5], metaH1, {
    ...noBorder,
    text: designation,
    wrap: true,
    minFontSizePt: 7.2,
  }, audit);
  y += metaH1;

  const metaH2 = ddoLine2 ? 9.2 : 6.6;
  drawCellBox(ctx, metaX[0], y, metaWidths[0], metaH2, {
    ...noBorder,
    text: 'School/Office/Institute Name:',
    valign: 'top',
    fontSizePt: 9.2,
    minFontSizePt: 7.4,
  }, audit);
  drawCellBox(
    ctx,
    metaX[1],
    y,
    metaWidths[1] + metaWidths[2] + metaWidths[3],
    metaH2,
    {
      ...noBorder,
      text: schoolName,
      valign: 'top',
      wrap: true,
      minFontSizePt: 7.5,
    },
    audit
  );
  drawCellBox(ctx, metaX[4], y, metaWidths[4], metaH2, {
    ...noBorder,
    text: 'Payment Authority/DDO:',
    align: 'right',
    valign: 'top',
    padX: 1.5,
    fontSizePt: 9.2,
    minFontSizePt: 7.4,
  }, audit);
  drawCellBox(ctx, metaX[5], y, metaWidths[5], metaH2, {
    ...noBorder,
    text: ddoLine2 ? `${ddoLine1}\n${ddoLine2}` : ddoLine1,
    valign: 'top',
    wrap: true,
    fontSizePt: 8.5,
    minFontSizePt: 7.0,
    lineHeightFactor: 1.18,
  }, audit);
  y += metaH2;

  const metaH3 = 6.4;
  drawCellBox(ctx, metaX[0], y, metaWidths[0], metaH3, { ...noBorder, text: 'PAN No:' }, audit);
  drawCellBox(ctx, metaX[1], y, metaWidths[1], metaH3, { ...noBorder, text: panNo }, audit);
  drawCellBox(ctx, metaX[2], y, metaWidths[2], metaH3, { ...noBorder, text: 'NPS No:', align: 'right', padX: 1.5 }, audit);
  drawCellBox(ctx, metaX[3], y, metaWidths[3], metaH3, { ...noBorder, text: npsNo }, audit);
  drawCellBox(ctx, metaX[4], y, metaWidths[4], metaH3, { ...noBorder, text: 'Treasury Code:', align: 'right', padX: 1.5 }, audit);
  drawCellBox(ctx, metaX[5], y, metaWidths[5], metaH3, { ...noBorder, text: treasuryCode }, audit);
  y += metaH3 + 3.2;

  // 17-column Pay Account Grid
  const rawWeights = [
    4.1, 7.8, 7.4, 4.6, 6.8, 4.2, 5.8, 4.8, 5.1, 7.6, 6.3, 5.6, 4.7, 5.2, 4.7, 5.2, 6.3,
  ];
  const weightSum = rawWeights.reduce((a, b) => a + b, 0);
  const colW = rawWeights.map((w) => (w / weightSum) * contentW);
  const colX: number[] = [];
  let cx = marginX;
  for (const w of colW) {
    colX.push(cx);
    cx += w;
  }

  const headRow1H = 6.8;
  const headRow2H = 23.0;
  const totalHeadH = headRow1H + headRow2H;
  const gridTopY = y;

  drawCellBox(ctx, colX[0], y, colW[0], totalHeadH, {
    text: 'S.\nNo',
    align: 'left',
    valign: 'top',
    wrap: true,
    fontFamily: FONT_SHEET_A,
    fontSizePt: 8.8,
    borderColor: '#bfbfbf',
    borderBottomColor: '#8c8c8c',
    padX: 1.0,
    padY: 1.3,
  }, audit);
  drawCellBox(ctx, colX[1], y, colW[1], totalHeadH, {
    text: 'Month',
    align: 'left',
    valign: 'top',
    fontFamily: FONT_SHEET_A,
    fontSizePt: 8.8,
    borderColor: '#bfbfbf',
    borderBottomColor: '#8c8c8c',
    padX: 1.1,
    padY: 1.3,
  }, audit);

  const payGroupW = colW.slice(2, 9).reduce((a, b) => a + b, 0);
  drawCellBox(ctx, colX[2], y, payGroupW, headRow1H, {
    text: 'Details of Payment',
    align: 'center',
    bold: true,
    fontFamily: FONT_SHEET_A,
    fontSizePt: 9.4,
    borderColor: '#bfbfbf',
    borderBottomColor: '#8c8c8c',
  }, audit);

  drawRotatedHeaderCell(
    ctx,
    colX[9],
    y,
    colW[9],
    totalHeadH,
    'Total Payment',
    { bold: true, italic: true, fontSizePt: 9.0 },
    audit
  );

  const dedGroupW = colW.slice(10, 17).reduce((a, b) => a + b, 0);
  drawCellBox(ctx, colX[10], y, dedGroupW, headRow1H, {
    text: 'Details of Deduction',
    align: 'center',
    bold: true,
    fontFamily: FONT_SHEET_A,
    fontSizePt: 9.4,
    borderColor: '#bfbfbf',
    borderBottomColor: '#8c8c8c',
  }, audit);

  const hy2 = y + headRow1H;
  const subCellStyle = {
    align: 'left' as const,
    valign: 'top' as const,
    wrap: true,
    fontFamily: FONT_SHEET_A,
    fontSizePt: 8.8,
    borderColor: '#bfbfbf',
    borderBottomColor: '#8c8c8c',
    padX: 1.0,
    padY: 1.3,
    lineHeightFactor: 1.15,
  };

  drawCellBox(ctx, colX[2], hy2, colW[2], headRow2H, { ...subCellStyle, text: 'Basic\nPay' }, audit);
  drawRotatedHeaderCell(ctx, colX[3], hy2, colW[3], headRow2H, 'Dearness Pay', { fontSizePt: 8.8 }, audit);
  drawCellBox(ctx, colX[4], hy2, colW[4], headRow2H, { ...subCellStyle, text: 'DA' }, audit);
  drawCellBox(ctx, colX[5], hy2, colW[5], headRow2H, { ...subCellStyle, text: 'CCA' }, audit);
  drawCellBox(ctx, colX[6], hy2, colW[6], headRow2H, { ...subCellStyle, text: 'HRA' }, audit);
  drawRotatedHeaderCell(ctx, colX[7], hy2, colW[7], headRow2H, 'Interim Relief', { fontSizePt: 8.8 }, audit);
  drawRotatedHeaderCell(ctx, colX[8], hy2, colW[8], headRow2H, 'Other Payment', { fontSizePt: 8.8 }, audit);
  drawCellBox(ctx, colX[10], hy2, colW[10], headRow2H, { ...subCellStyle, text: 'NPS' }, audit);
  drawCellBox(ctx, colX[11], hy2, colW[11], headRow2H, { ...subCellStyle, text: 'GIS' }, audit);
  drawRotatedHeaderCell(ctx, colX[12], hy2, colW[12], headRow2H, 'Recovery', { fontSizePt: 8.8 }, audit);
  drawCellBox(ctx, colX[13], hy2, colW[13], headRow2H, { ...subCellStyle, text: 'House\nRent' }, audit);
  drawRotatedHeaderCell(ctx, colX[14], hy2, colW[14], headRow2H, 'Advance', { fontSizePt: 8.8 }, audit);
  drawCellBox(ctx, colX[15], hy2, colW[15], headRow2H, { ...subCellStyle, text: 'Pro.\nTax' }, audit);
  drawCellBox(ctx, colX[16], hy2, colW[16], headRow2H, { ...subCellStyle, text: 'Income\nTax' }, audit);

  y += totalHeadH;

  const rowH = 7.4;
  const drawLedgerRow = (
    cells: string[],
    opts?: { bold?: boolean; mergeFirstTwoCenter?: string }
  ) => {
    const isBold = Boolean(opts?.bold);
    const topC = isBold ? '#8c8c8c' : '#bfbfbf';
    const botC = isBold ? '#8c8c8c' : '#bfbfbf';

    if (opts?.mergeFirstTwoCenter !== undefined) {
      drawCellBox(ctx, colX[0], y, colW[0] + colW[1], rowH, {
        text: opts.mergeFirstTwoCenter,
        align: 'center',
        bold: isBold,
        fontFamily: FONT_SHEET_A,
        fontSizePt: 9.0,
        borderColor: '#bfbfbf',
        borderTopColor: topC,
        borderBottomColor: botC,
      }, audit);
    } else {
      drawCellBox(ctx, colX[0], y, colW[0], rowH, {
        text: cells[0] || '',
        align: 'right',
        bold: isBold,
        fontFamily: FONT_SHEET_A,
        fontSizePt: 9.0,
        borderColor: '#bfbfbf',
        borderTopColor: topC,
        borderBottomColor: botC,
        padX: 1.0,
      }, audit);
      drawCellBox(ctx, colX[1], y, colW[1], rowH, {
        text: cells[1] || '',
        align: 'left',
        bold: isBold,
        fontFamily: FONT_SHEET_A,
        fontSizePt: 9.0,
        borderColor: '#bfbfbf',
        borderTopColor: topC,
        borderBottomColor: botC,
        padX: 1.1,
      }, audit);
    }

    for (let c = 2; c < 17; c++) {
      drawCellBox(ctx, colX[c], y, colW[c], rowH, {
        text: cells[c] || '',
        align: 'right',
        bold: isBold,
        fontFamily: FONT_SHEET_A,
        fontSizePt: 9.0,
        minFontSizePt: 6.8,
        borderColor: '#bfbfbf',
        borderTopColor: topC,
        borderBottomColor: botC,
        padX: 1.0,
      }, audit);
    }
    y += rowH;
  };

  months.forEach((row, idx) => {
    drawLedgerRow([
      String(row.sNo),
      row.monthLabel,
      fmtSheetAInt(row.basicPay),
      fmtSheetAInt(row.dearnessPay),
      fmtSheetAInt(row.da),
      idx >= 10 || Number(row.cca) !== 0 ? fmtSheetAInt(row.cca) : '',
      fmtSheetAInt(calcHraFromBasicPay(row.basicPay)),
      fmtSheetAInt(row.interimRelief),
      fmtSheetAInt(row.otherPayment),
      fmtSheetAInt(computed.monthTotalPayments[idx]),
      fmtSheetAInt(row.nps),
      fmtSheetAInt(row.gis),
      fmtSheetAInt(row.recovery),
      fmtSheetAInt(row.houseRent),
      fmtSheetAInt(row.advance),
      fmtSheetAInt(row.proTax),
      fmtSheetAInt(row.incomeTax),
    ]);
  });

  drawLedgerRow(
    [
      '',
      'Total',
      fmtSheetAInt(computed.monthlyTotals.basicPay),
      fmtSheetAInt(computed.monthlyTotals.dearnessPay),
      fmtSheetAInt(computed.monthlyTotals.da),
      fmtSheetAInt(computed.monthlyTotals.cca),
      fmtSheetAInt(computed.monthlyTotals.hra),
      fmtSheetAInt(computed.monthlyTotals.interimRelief),
      fmtSheetAInt(computed.monthlyTotals.otherPayment),
      fmtSheetAInt(computed.monthlyTotals.totalPayment),
      fmtSheetAInt(computed.monthlyTotals.nps),
      fmtSheetAInt(computed.monthlyTotals.gis),
      fmtSheetAInt(computed.monthlyTotals.recovery),
      fmtSheetAInt(computed.monthlyTotals.houseRent),
      fmtSheetAInt(computed.monthlyTotals.advance),
      fmtSheetAInt(computed.monthlyTotals.proTax),
      fmtSheetAInt(computed.monthlyTotals.incomeTax),
    ],
    { bold: true }
  );

  arrears.forEach((row, idx) => {
    drawLedgerRow([
      String(row.sNo),
      row.label || 'Arrears',
      fmtSheetAInt(row.basicPay),
      fmtSheetAInt(row.dearnessPay),
      fmtSheetAInt(row.da),
      fmtSheetAInt(row.cca),
      fmtSheetAInt(
        row.basicPay !== null && row.basicPay !== undefined
          ? calcHraFromBasicPay(row.basicPay)
          : row.hra
      ),
      fmtSheetAInt(row.interimRelief),
      fmtSheetAInt(row.otherPayment),
      fmtSheetAInt(computed.arrearTotalPayments[idx]),
      fmtSheetAInt(row.nps),
      fmtSheetAInt(row.gis),
      fmtSheetAInt(row.recovery),
      fmtSheetAInt(row.houseRent),
      fmtSheetAInt(row.advance),
      fmtSheetAInt(row.proTax),
      fmtSheetAInt(row.incomeTax),
    ]);
  });

  drawLedgerRow(
    [
      '',
      'Total',
      fmtSheetAInt(computed.arrearsTotals.basicPay),
      fmtSheetAInt(computed.arrearsTotals.dearnessPay),
      fmtSheetAInt(computed.arrearsTotals.da),
      fmtSheetAInt(computed.arrearsTotals.cca),
      fmtSheetAInt(computed.arrearsTotals.hra),
      fmtSheetAInt(computed.arrearsTotals.interimRelief),
      fmtSheetAInt(computed.arrearsTotals.otherPayment),
      fmtSheetAInt(computed.arrearsTotals.totalPayment),
      fmtSheetAInt(computed.arrearsTotals.nps),
      fmtSheetAInt(computed.arrearsTotals.gis),
      fmtSheetAInt(computed.arrearsTotals.recovery),
      fmtSheetAInt(computed.arrearsTotals.houseRent),
      fmtSheetAInt(computed.arrearsTotals.advance),
      fmtSheetAInt(computed.arrearsTotals.proTax),
      fmtSheetAInt(computed.arrearsTotals.incomeTax),
    ],
    { bold: true }
  );

  drawLedgerRow(
    [
      '',
      '',
      fmtSheetAInt(computed.grantTotals.basicPay),
      fmtSheetAInt(computed.grantTotals.dearnessPay),
      fmtSheetAInt(computed.grantTotals.da),
      fmtSheetAInt(computed.grantTotals.cca),
      fmtSheetAInt(computed.grantTotals.hra),
      fmtSheetAInt(computed.grantTotals.interimRelief),
      fmtSheetAInt(computed.grantTotals.otherPayment),
      fmtSheetAInt(computed.grantTotals.totalPayment),
      fmtSheetAInt(computed.grantTotals.nps),
      fmtSheetAInt(computed.grantTotals.gis),
      fmtSheetAInt(computed.grantTotals.recovery),
      fmtSheetAInt(computed.grantTotals.houseRent),
      fmtSheetAInt(computed.grantTotals.advance),
      fmtSheetAInt(computed.grantTotals.proTax),
      fmtSheetAInt(computed.grantTotals.incomeTax),
    ],
    { bold: true, mergeFirstTwoCenter: 'Grant Total' }
  );

  ctx.strokeStyle = '#a6a6a6';
  ctx.lineWidth = 0.28;
  ctx.strokeRect(marginX, gridTopY, contentW, y - gridTopY);

  const footerY = PDF_PAGE_H_MM - 12;
  if (footerLeft) {
    fillTextNativeMm(ctx, footerLeft, marginX, footerY, 8.8, FONT_FOOTER, {
      italic: true,
      align: 'left',
    });
  }
  fillTextNativeMm(ctx, serialNo, PDF_PAGE_W_MM / 2, footerY, 11, FONT_FOOTER, {
    bold: true,
    align: 'center',
  });

  return { contentBottomY: footerY };
}

export function renderSheetAToCanvas(params: {
  employee: EmployeeTaxProfile;
  financialYear: string;
  months: PayMonthRow[];
  arrears: ArrearRow[];
  computed: ComputedSheetAResult;
  overrides?: SheetBHeaderOverrides;
}): HTMLCanvasElement {
  const { canvas, ctx } = createA4Canvas();
  renderSheetAToCtx(ctx, params);
  return canvas;
}

const fmtSheetBOpt = (val: number, forceShow = false): string => {
  const num = Number(val) || 0;
  if (!forceShow && num === 0) return '';
  return formatOneDecimal(num);
};

export function renderSheetBToCtx(
  ctx: CanvasRenderingContext2D,
  params: {
    employee: EmployeeTaxProfile;
    financialYear: string;
    inputs: SheetBInputs;
    computed: ComputedSheetBResult;
    ruleSet: FinancialYearTaxRuleSet;
  },
  audit?: PdfDrawRecord[]
): { contentBottomY: number; resolvedFatherName: string; rowHeightMm: number } {
  const { employee, financialYear, inputs, computed, ruleSet } = params;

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

  const regimeConfig = inputs.regime === 'new' ? ruleSet.newRegime : ruleSet.oldRegime;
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
  const yellowStartIdx = Math.max(0, totalSlabRows - 3);
  const isNewRegime = inputs.regime === 'new';

  const marginX = 12;
  const contentW = PDF_PAGE_W_MM - marginX * 2; // 186mm
  let y = 7.5;

  // Top Header
  fillTextNativeMm(
    ctx,
    'आय का गणना पत्रक',
    PDF_PAGE_W_MM / 2,
    y + 4.2,
    13.8,
    FONT_SHEET_B,
    { bold: true, italic: true, align: 'center' }
  );
  fillTextNativeMm(
    ctx,
    regimeTitle,
    PDF_PAGE_W_MM - marginX,
    y + 4.1,
    11,
    FONT_SHEET_B,
    { bold: true, italic: true, align: 'right', underline: true }
  );

  y += 6.0;
  fillTextNativeMm(
    ctx,
    fySubtitle,
    PDF_PAGE_W_MM / 2,
    y + 3.4,
    11.2,
    FONT_SHEET_B,
    { bold: true, align: 'center' }
  );
  y += 5.4;

  const totalGridRows = 37 + totalSlabRows;
  const maxTableAreaH = PDF_PAGE_H_MM - y - 37.5;
  const rH = Math.min(5.2, Math.floor((maxTableAreaH / totalGridRows) * 100) / 100);
  const headH = rH + 0.5;
  const metaRow2H = schoolName.length > 34 ? rH + 1.4 : rH + 0.4;

  const colPct = [0.065, 0.055, 0.405, 0.085, 0.135, 0.125, 0.13];
  const colW = colPct.map((p) => p * contentW);
  const colX: number[] = [];
  let cx = marginX;
  for (const w of colW) {
    colX.push(cx);
    cx += w;
  }

  const wSpan = (start: number, count: number): number =>
    colW.slice(start, start + count).reduce((a, b) => a + b, 0);

  const tableStartY = y;
  const cellBase = {
    fontFamily: FONT_SHEET_B,
    fontSizePt: 8.6,
    minFontSizePt: 6.4,
    borderColor: '#b5b5b5',
    borderWidth: 0.22,
    padX: 1.25,
  } as const;

  // Meta Row 1
  drawCellBox(ctx, colX[0], y, wSpan(0, 2), rH, { ...cellBase, text: 'नाम आयकरदाता', align: 'center', fontSizePt: 8.7 }, audit);
  drawCellBox(ctx, colX[2], y, colW[2], rH, { ...cellBase, text: name, align: 'center', bold: true, fontSizePt: 9.2 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, { ...cellBase, text: 'पिता का नाम -', align: 'center', fontSizePt: 8.7 }, audit);
  drawCellBox(ctx, colX[5], y, wSpan(5, 2), rH, { ...cellBase, text: fatherName, align: 'left', fontSizePt: 8.7, padX: 1.6 }, audit);
  y += rH;

  // Meta Row 2
  drawCellBox(ctx, colX[0], y, colW[0], metaRow2H, { ...cellBase, text: 'पदनाम', align: 'center', fontSizePt: 8.7 }, audit);
  const sansthaW = 14.5;
  const desigW = wSpan(1, 2) - sansthaW;
  drawCellBox(ctx, colX[1], y, desigW, metaRow2H, {
    ...cellBase,
    text: designation,
    align: 'center',
    fontSizePt: 8.6,
  }, audit);
  drawCellBox(ctx, colX[1] + desigW, y, sansthaW, metaRow2H, {
    ...cellBase,
    text: 'संस्था :-',
    align: 'center',
    fontSizePt: 8.5,
    padX: 0.6,
  }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), metaRow2H, {
    ...cellBase,
    text: schoolName,
    align: 'center',
    wrap: true,
    fontSizePt: 8.3,
    minFontSizePt: 6.2,
    padX: 0.8,
  }, audit);
  drawCellBox(ctx, colX[5], y, colW[5], metaRow2H, { ...cellBase, text: 'Pan No. :-', align: 'center', fontSizePt: 8.6 }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], metaRow2H, { ...cellBase, text: panNo, align: 'center', bold: true, fontSizePt: 9.0 }, audit);
  y += metaRow2H;

  // Column Headers
  const colHeadStyle = {
    ...cellBase,
    align: 'center' as const,
    fontSizePt: 8.8,
    borderTopColor: '#8c8c8c',
    borderBottomColor: '#8c8c8c',
  };
  drawCellBox(ctx, colX[0], y, colW[0], headH, { ...colHeadStyle, text: 'क्रमांक' }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), headH, { ...colHeadStyle, text: 'मद' }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), headH, { ...colHeadStyle, text: 'मदानुसार गणना' }, audit);
  drawCellBox(ctx, colX[5], y, colW[5], headH, { ...colHeadStyle, text: 'परिणामी राशि' }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], headH, { ...colHeadStyle, text: 'विशेष विवरण' }, audit);
  y += headH;

  // Row 1
  drawCellBox(ctx, colX[0], y, colW[0], rH, { ...cellBase, text: '1', align: 'center' }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), rH, { ...cellBase, text: 'वेतन शीर्ष से आय (सभी भत्तों सहित)', padX: 1.6 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, { ...cellBase, text: formatOneDecimal(computed.salaryIncome), align: 'right', bold: true }, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, { ...cellBase, text: String(Math.round(computed.salaryIncome)), align: 'right', bold: true }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
  y += rH;

  // Row 2
  drawCellBox(ctx, colX[0], y, colW[0], rH * 4, { ...cellBase, text: '2', align: 'center', valign: 'top', padY: 0.9 }, audit);
  const row2Items = [
    ['अ', 'गृह सम्पत्ति से आय / हानि', formatOneDecimal(inputs.otherIncomeHouseProperty), false],
    ['ब', 'सावधि जमा ब्याज', formatOneDecimal(inputs.otherIncomeFdInterest), false],
    ['द', 'बचत खाता ब्याज', formatOneDecimal(inputs.otherIncomeSavingsInterest), false],
    ['', 'योग', formatOneDecimal(computed.otherIncomeTotal), true],
  ] as const;
  for (const [sub, label, val, isTotal] of row2Items) {
    drawCellBox(ctx, colX[1], y, colW[1], rH, { ...cellBase, text: sub, align: 'center' }, audit);
    drawCellBox(ctx, colX[2], y, colW[2], rH, { ...cellBase, text: label, align: isTotal ? 'center' : 'left', bold: isTotal }, audit);
    drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, { ...cellBase, text: val, align: 'right', bold: isTotal }, audit);
    drawCellBox(ctx, colX[5], y, colW[5], rH, cellBase, audit);
    drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
    y += rH;
  }

  // Row 3
  drawCellBox(ctx, colX[0], y, colW[0], rH, { ...cellBase, text: '3', align: 'center' }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), rH, { ...cellBase, text: 'सकल कुल आय (1+2)', padX: 1.6 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, cellBase, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, { ...cellBase, text: String(Math.round(computed.grossTotalIncome)), align: 'right', bold: true }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
  y += rH;

  // Row 4
  drawCellBox(ctx, colX[0], y, colW[0], rH * 7, { ...cellBase, text: '4', align: 'center', valign: 'top', padY: 0.9 }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), rH, { ...cellBase, text: 'घटाइये :-', padX: 1.6 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, cellBase, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, cellBase, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
  y += rH;

  const row4Items = [
    ['A', 'वृत्तिकर', fmtSheetBOpt(computed.deduction4A_ProTax), false, false],
    ['B', 'गृह भाड़ा', fmtSheetBOpt(computed.deduction4B_Hra), false, false],
    ['C', 'अनुसूचित क्षेत्र भत्ता / वाहन भत्ता', fmtSheetBOpt(computed.deduction4C_ScheduledTransport), false, false],
    ['D', 'स्टेण्डर्ड डिडक्शन', formatOneDecimal(computed.deduction4D_Standard), true, true],
    ['E', 'हाउसिंग लोन पर ब्याज 24(b) (2 लाख तक)', fmtSheetBOpt(computed.deduction4E_HousingLoan24b), false, false],
    ['', 'योग', formatOneDecimal(computed.deduction4Total), false, false],
  ] as const;
  for (const [sub, label, val, isGrey, isBold] of row4Items) {
    drawCellBox(ctx, colX[1], y, colW[1], rH, { ...cellBase, text: sub, align: 'center' }, audit);
    drawCellBox(ctx, colX[2], y, colW[2], rH, { ...cellBase, text: label, align: sub === '' ? 'center' : 'left' }, audit);
    drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, {
      ...cellBase,
      text: val,
      align: 'right',
      bold: isBold,
      bgColor: isGrey ? '#d9d9d9' : undefined,
    }, audit);
    drawCellBox(ctx, colX[5], y, colW[5], rH, cellBase, audit);
    drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
    y += rH;
  }

  // Row 5
  drawCellBox(ctx, colX[0], y, colW[0], rH, { ...cellBase, text: '5', align: 'center' }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), rH, { ...cellBase, text: 'शेष आय (3 - 4) :-', padX: 1.6 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, cellBase, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, { ...cellBase, text: String(Math.round(computed.balanceIncome5)), align: 'right', bold: true }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
  y += rH;

  // Row 6
  drawCellBox(ctx, colX[0], y, colW[0], rH * 7, { ...cellBase, text: '6', align: 'center', valign: 'top', padY: 0.9 }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), rH, { ...cellBase, text: 'कटौतियाँ :-', padX: 1.6 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, cellBase, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, cellBase, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
  y += rH;

  const row6Items = [
    ['A', '80CCD(2) Contribution to pension scheme', formatOneDecimal(computed.deduction6A_80CCD2)],
    ['B', 'जी.आई.एस. / एफ.बी.एफ.', fmtSheetBOpt(computed.deduction6B_GisFbf)],
    ['C', 'यूनिट बीमा योजना / एल.आय.सी.', fmtSheetBOpt(computed.deduction6C_LicUlip)],
    ['D', 'N.S.C. / F.D. (टेक्स सेविंग योजना )', fmtSheetBOpt(computed.deduction6D_NscFd)],
    ['E', 'बच्चों की शिक्षा फीस / हाउसिंग लोन', fmtSheetBOpt(computed.deduction6E_TuitionHousing)],
  ] as const;
  for (const [sub, label, val] of row6Items) {
    drawCellBox(ctx, colX[1], y, colW[1], rH, { ...cellBase, text: sub, align: 'center' }, audit);
    drawCellBox(ctx, colX[2], y, colW[2], rH, { ...cellBase, text: label }, audit);
    drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, { ...cellBase, text: val, align: 'right' }, audit);
    drawCellBox(ctx, colX[5], y, colW[5], rH, cellBase, audit);
    drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
    y += rH;
  }

  drawCellBox(ctx, colX[1], y, colW[1], rH, cellBase, audit);
  drawCellBox(ctx, colX[2], y, colW[2], rH, { ...cellBase, text: 'योग', align: 'center', bold: true }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, { ...cellBase, text: formatOneDecimal(computed.deduction6Total), align: 'right', bold: true }, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, {
    ...cellBase,
    text: String(Math.round(computed.deduction6Total)),
    align: 'right',
    bold: true,
    bgColor: '#d3c2e3',
  }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, {
    ...cellBase,
    text: String(Math.round(computed.afterRow6Income)),
    align: 'right',
    bold: true,
  }, audit);
  y += rH;

  // Row 7
  drawCellBox(ctx, colX[0], y, colW[0], rH * 7, { ...cellBase, text: '7', align: 'center', valign: 'top', padY: 0.9 }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), rH, { ...cellBase, text: 'कटौतियाँ :-', padX: 1.6 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, cellBase, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, cellBase, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
  y += rH;

  const row7Items = [
    ['A', 'चिकित्सा बीमा 80 डी', fmtSheetBOpt(computed.deduction7A_80D)],
    ['B', 'विनिर्दिष्ट बीमारी 80 डी डी', fmtSheetBOpt(computed.deduction7B_80DD)],
    ['C', '80 DDA', fmtSheetBOpt(computed.deduction7C_80DDA)],
    ['D', '80U For Physically Disable/80DDB', fmtSheetBOpt(computed.deduction7D_80U80DDB)],
    ['E', 'धारा 80 TTA बचत खाता ब्याज (10000/- तक)', fmtSheetBOpt(computed.deduction7E_80TTA)],
  ] as const;
  for (const [sub, label, val] of row7Items) {
    drawCellBox(ctx, colX[1], y, colW[1], rH, { ...cellBase, text: sub, align: 'center' }, audit);
    drawCellBox(ctx, colX[2], y, colW[2], rH, { ...cellBase, text: label }, audit);
    drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, { ...cellBase, text: val, align: 'right' }, audit);
    drawCellBox(ctx, colX[5], y, colW[5], rH, cellBase, audit);
    drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
    y += rH;
  }

  drawCellBox(ctx, colX[1], y, colW[1], rH, cellBase, audit);
  drawCellBox(ctx, colX[2], y, colW[2], rH, { ...cellBase, text: 'योग', align: 'center', bold: true }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, { ...cellBase, text: formatOneDecimal(computed.deduction7Total), align: 'right', bold: true }, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, {
    ...cellBase,
    text: formatIndianComma(computed.taxableIncome),
    align: 'right',
    bold: true,
    bgColor: '#d3c2e3',
  }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, {
    ...cellBase,
    text: String(Math.round(computed.diffFromZeroSlab)),
    align: 'right',
    bgColor: '#d3c2e3',
  }, audit);
  y += rH;

  // Row 8: Taxable Income + Slabs
  drawCellBox(ctx, colX[0], y, colW[0], rH * (1 + totalSlabRows), {
    ...cellBase,
    text: '8',
    align: 'center',
    valign: 'top',
    padY: 0.9,
  }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), rH, { ...cellBase, text: 'कर योग्य आय', padX: 1.6 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, cellBase, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, {
    ...cellBase,
    text: formatIndianComma(computed.taxableIncome),
    align: 'right',
    bold: true,
    bgColor: '#d9d9d9',
  }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
  y += rH;

  paddedSlabs.forEach((slab, idx) => {
    const renderYellowBox = idx === yellowStartIdx;
    const skipRightCols = idx > yellowStartIdx;

    drawCellBox(ctx, colX[1], y, colW[1], rH, { ...cellBase, text: slab.letter, align: 'center' }, audit);
    drawCellBox(ctx, colX[2], y, colW[2], rH, { ...cellBase, text: slab.labelHi }, audit);
    drawCellBox(ctx, colX[3], y, colW[3], rH, { ...cellBase, text: slab.rateLabel, align: 'center' }, audit);
    drawCellBox(ctx, colX[4], y, colW[4], rH, {
      ...cellBase,
      text: slab.labelHi ? formatOneDecimal(slab.taxAmount) : '0.0',
      align: 'right',
    }, audit);

    if (renderYellowBox) {
      const boxH = rH * (totalSlabRows - yellowStartIdx);
      const boxX = colX[5];
      const boxW = wSpan(5, 2);
      drawCellBox(ctx, boxX, y, boxW, boxH, { ...cellBase, bgColor: '#ffff00' });
      if (audit) {
        audit.push({
          kind: 'cell',
          text: `Less: Tax Rebate u.s.-87a | ${regimeConfig.marginalReliefNoteHi}`,
          x: boxX,
          y,
          w: boxW,
          h: boxH,
        });
      }

      const usableW = boxW - 2.4;
      const titlePt = fitFontSizePt(ctx, 'Less: Tax Rebate u.s.-87a', usableW, 8.8, 6.8, FONT_SHEET_B, {
        bold: true,
        italic: true,
      });
      const noteLines = wrapTextLinesMm(
        ctx,
        regimeConfig.marginalReliefNoteHi,
        usableW,
        7.4,
        FONT_SHEET_B
      );
      const titleStep = ptToMm(titlePt) * 1.25;
      const noteStep = ptToMm(7.4) * 1.25;
      const extraSub = !isNewRegime ? ptToMm(7.2) * 1.2 : 0;
      const blockH = titleStep + noteLines.length * noteStep + extraSub;
      let ty = y + (boxH - blockH) / 2;

      const titleOff = getMiddleBaselineOffsetMm(ctx, titlePt, FONT_SHEET_B, {
        bold: true,
        italic: true,
      });
      fillTextNativeMm(
        ctx,
        'Less: Tax Rebate u.s.-87a',
        boxX + boxW / 2,
        ty + titleStep / 2 + titleOff,
        titlePt,
        FONT_SHEET_B,
        { bold: true, italic: true, align: 'center', underline: true }
      );

      ty += titleStep;
      const noteOff = getMiddleBaselineOffsetMm(ctx, 7.4, FONT_SHEET_B);
      noteLines.forEach((nl, ni) => {
        fillTextNativeMm(
          ctx,
          nl,
          boxX + boxW / 2,
          ty + ni * noteStep + noteStep / 2 + noteOff,
          7.4,
          FONT_SHEET_B,
          { align: 'center' }
        );
      });
      if (!isNewRegime) {
        fillTextNativeMm(
          ctx,
          '(Old Regime)',
          boxX + boxW / 2,
          ty + noteLines.length * noteStep + extraSub / 2 + noteOff,
          7.2,
          FONT_SHEET_B,
          { align: 'center' }
        );
      }
    } else if (!skipRightCols) {
      drawCellBox(ctx, colX[5], y, colW[5], rH, cellBase, audit);
      drawCellBox(ctx, colX[6], y, colW[6], rH, cellBase, audit);
    }

    y += rH;
  });

  // Row 9
  const rebateSum = computed.rebate87A + computed.marginalRelief;
  drawCellBox(ctx, colX[0], y, colW[0], rH, { ...cellBase, text: '9', align: 'center' }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), rH, { ...cellBase, text: 'शुद्ध आयकर', bold: true, padX: 1.6 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, { ...cellBase, text: formatTwoDecimal(computed.grossSlabTax), align: 'right', bold: true }, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, {
    ...cellBase,
    text: rebateSum > 0 ? `-${formatIndianComma(rebateSum)}` : '0',
    align: 'right',
    bold: true,
    bgColor: '#d3c2e3',
  }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, { ...cellBase, text: formatOneDecimal(computed.netIncomeTaxBeforeCess), align: 'right', bold: true }, audit);
  y += rH;

  // Row 10
  drawCellBox(ctx, colX[0], y, colW[0], rH * 3, { ...cellBase, text: '10', align: 'center', valign: 'top', padY: 0.7 }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), rH, { ...cellBase, text: 'आयकर पर सरचार्ज', padX: 1.6 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, cellBase, audit);
  drawCellBox(ctx, colX[5], y, wSpan(5, 2), rH, {
    ...cellBase,
    text: 'Tax Deducted at Source',
    align: 'center',
    bold: true,
    italic: true,
    bgColor: '#ffff00',
    fontSizePt: 8.6,
  }, audit);
  y += rH;

  drawCellBox(ctx, colX[1], y, colW[1], rH, { ...cellBase, text: 'A', align: 'center' }, audit);
  drawCellBox(ctx, colX[2], y, colW[2], rH, { ...cellBase, text: '50 लाख से अधिक कर योग्य आय पर' }, audit);
  drawCellBox(ctx, colX[3], y, colW[3], rH, {
    ...cellBase,
    text: computed.surchargeRatePercent > 0 ? `${computed.surchargeRatePercent}%` : '10%',
    align: 'center',
  }, audit);
  drawCellBox(ctx, colX[4], y, colW[4], rH, {
    ...cellBase,
    text: computed.surcharge > 0 ? formatTwoDecimal(computed.surcharge) : '',
    align: 'right',
  }, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH * 2, {
    ...cellBase,
    text: tdsLabelLeft,
    align: 'center',
    bold: true,
    wrap: true,
    fontSizePt: 7.5,
    minFontSizePt: 6.0,
    padX: 1.0,
    padY: 0.5,
    bgColor: '#ffff00',
    lineHeightFactor: 1.18,
  }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH * 2, {
    ...cellBase,
    text: tdsLabelRight,
    align: 'center',
    bold: true,
    wrap: true,
    fontSizePt: 7.5,
    minFontSizePt: 6.0,
    padX: 1.0,
    padY: 0.5,
    bgColor: '#ffff00',
    lineHeightFactor: 1.18,
  }, audit);
  y += rH;

  drawCellBox(ctx, colX[1], y, colW[1], rH, { ...cellBase, text: 'B', align: 'center' }, audit);
  drawCellBox(ctx, colX[2], y, wSpan(2, 2), rH, { ...cellBase, text: 'स्वास्थ्य एवं शिक्षा उपकर 4% शुद्ध आयकर पर' }, audit);
  drawCellBox(ctx, colX[4], y, colW[4], rH, { ...cellBase, text: formatTwoDecimal(computed.healthAndEduCess), align: 'right' }, audit);
  y += rH;

  // Row 11
  drawCellBox(ctx, colX[0], y, colW[0], rH, { ...cellBase, text: '11', align: 'center' }, audit);
  drawCellBox(ctx, colX[1], y, wSpan(1, 2), rH, { ...cellBase, text: 'भुगतान योग्य कुल आयकर', bold: true, padX: 1.6 }, audit);
  drawCellBox(ctx, colX[3], y, wSpan(3, 2), rH, { ...cellBase, text: formatTwoDecimal(computed.totalTaxPayable), align: 'right', bold: true }, audit);
  drawCellBox(ctx, colX[5], y, colW[5], rH, {
    ...cellBase,
    text: formatOneDecimal(computed.tdsMarToJan),
    align: 'right',
    bold: true,
    bgColor: '#ffff00',
  }, audit);
  drawCellBox(ctx, colX[6], y, colW[6], rH, {
    ...cellBase,
    text: formatOneDecimal(computed.balanceTaxPayableOrRefund),
    align: 'right',
    bold: true,
    bgColor: '#ffff00',
  }, audit);
  y += rH;

  ctx.strokeStyle = '#8c8c8c';
  ctx.lineWidth = 0.28;
  ctx.strokeRect(marginX, tableStartY, contentW, y - tableStartY);

  // Declaration
  y += 4.2;
  const declLeft = marginX + 3;
  const declW = contentW - 3;
  const prefixText = `       मैं         `;
  const midGap = `       `;

  const wPrefix = measureTextMm(ctx, prefixText, 9.0, FONT_SHEET_B);
  const wName = measureTextMm(ctx, name, 9.0, FONT_SHEET_B, { bold: true });
  const wGap = measureTextMm(ctx, midGap, 9.0, FONT_SHEET_B);

  const firstLineXAfterName = declLeft + wPrefix + wName + wGap;
  const firstLineRemW = Math.max(20, declLeft + declW - firstLineXAfterName);

  const words = declarationBody.trim().split(/\s+/);
  let line1Body = '';
  let idxWord = 0;
  while (idxWord < words.length) {
    const cand = line1Body ? `${line1Body} ${words[idxWord]}` : words[idxWord];
    if (measureTextMm(ctx, cand, 9.0, FONT_SHEET_B) <= firstLineRemW || !line1Body) {
      line1Body = cand;
      idxWord++;
    } else {
      break;
    }
  }
  const restText = words.slice(idxWord).join(' ');
  const restLines = restText ? wrapTextLinesMm(ctx, restText, declW, 9.0, FONT_SHEET_B) : [];

  fillTextNativeMm(ctx, prefixText, declLeft, y, 9.0, FONT_SHEET_B);
  fillTextNativeMm(ctx, name, declLeft + wPrefix, y, 9.0, FONT_SHEET_B, { bold: true });
  fillTextNativeMm(ctx, line1Body, firstLineXAfterName, y, 9.0, FONT_SHEET_B);

  const declStep = ptToMm(9.0) * 1.35;
  restLines.forEach((rl, i) => {
    fillTextNativeMm(ctx, rl, declLeft, y + (i + 1) * declStep, 9.0, FONT_SHEET_B);
  });

  const declEndY = y + restLines.length * declStep;
  const signY = Math.min(PDF_PAGE_H_MM - 12.5, declEndY + 8.5);

  fillTextNativeMm(ctx, `स्थान :   ${inputs.place || ''}`, declLeft, signY, 9.4, FONT_SHEET_B);
  fillTextNativeMm(
    ctx,
    `दिनांक :   ${inputs.declarationDate || ''}`,
    declLeft + declW * 0.46,
    signY,
    9.4,
    FONT_SHEET_B
  );
  fillTextNativeMm(
    ctx,
    inputs.employeeSignatureLabel || 'हस्ताक्षर कर्मचारी',
    PDF_PAGE_W_MM - marginX,
    signY,
    9.4,
    FONT_SHEET_B,
    { align: 'right' }
  );

  const footerY = Math.min(PDF_PAGE_H_MM - 5.5, signY + 7.5);
  if (footerLeft) {
    fillTextNativeMm(ctx, footerLeft, marginX, footerY, 8.8, FONT_FOOTER, {
      italic: true,
      align: 'left',
    });
  }
  fillTextNativeMm(ctx, serialNo, PDF_PAGE_W_MM / 2, footerY, 11, FONT_FOOTER, {
    bold: true,
    align: 'center',
  });

  return {
    contentBottomY: footerY,
    resolvedFatherName: fatherName,
    rowHeightMm: rH,
  };
}

export function renderSheetBToCanvas(params: {
  employee: EmployeeTaxProfile;
  financialYear: string;
  inputs: SheetBInputs;
  computed: ComputedSheetBResult;
  ruleSet: FinancialYearTaxRuleSet;
}): HTMLCanvasElement {
  const { canvas, ctx } = createA4Canvas();
  renderSheetBToCtx(ctx, params);
  return canvas;
}

export async function generateIncomeTaxPdf(params: {
  scope: 'both' | 'a' | 'b';
  employee: EmployeeTaxProfile;
  financialYear: string;
  months: PayMonthRow[];
  arrears: ArrearRow[];
  computedA: ComputedSheetAResult;
  sheetB: SheetBInputs;
  computedB: ComputedSheetBResult;
  ruleSet: FinancialYearTaxRuleSet;
}): Promise<{ pdf: jsPDF; filename: string }> {
  await ensureIncomeTaxPdfFontsLoaded();

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  let pageAdded = false;
  const addCanvasPage = (canvas: HTMLCanvasElement) => {
    const imgData = canvas.toDataURL('image/png', 1.0);
    if (pageAdded) pdf.addPage('a4', 'portrait');
    pdf.addImage(imgData, 'PNG', 0, 0, PDF_PAGE_W_MM, PDF_PAGE_H_MM, undefined, 'FAST');
    pageAdded = true;
  };

  if (params.scope === 'both' || params.scope === 'a') {
    const canvasA = renderSheetAToCanvas({
      employee: params.employee,
      financialYear: params.financialYear,
      months: params.months,
      arrears: params.arrears,
      computed: params.computedA,
      overrides: params.sheetB.overrides,
    });
    addCanvasPage(canvasA);
  }

  if (params.scope === 'both' || params.scope === 'b') {
    const canvasB = renderSheetBToCanvas({
      employee: params.employee,
      financialYear: params.financialYear,
      inputs: params.sheetB,
      computed: params.computedB,
      ruleSet: params.ruleSet,
    });
    addCanvasPage(canvasB);
  }

  const safeName = (params.employee.name || 'Employee').replace(/\s+/g, '_');
  const suffix = params.scope === 'both' ? 'A_and_B' : params.scope.toUpperCase();
  return {
    pdf,
    filename: `${safeName}_${params.financialYear}_${suffix}.pdf`,
  };
}
