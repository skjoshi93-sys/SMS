/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  Calculator,
  Check,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { generateIncomeTaxPdf } from '../lib/incomeTaxPdfRenderer';
import { getCloudAuthHeaders } from '../lib/cloudSqlSync';
import { AppModal } from './AppModal';
import {
  ArrearRow,
  EmployeeTaxProfile,
  EmployeeYearRecord,
  FinancialYearTaxRuleSet,
  IncomeTaxApaStore,
  PayMonthRow,
  SheetBInputs,
  TaxRegimeConfig,
  TaxRegimeType,
} from '../types/incomeTax';
import {
  BUILTIN_TAX_RULES,
  calcHraFromBasicPay,
  computeSheetATotals,
  computeSheetB,
  createDefaultSheetBInputs,
  createInitialIncomeTaxStore,
  formatIndianComma,
  generateDefaultArrears,
  generateDefaultMonthsForFy,
  getDefaultSheetAPeriodTitle,
  getDefaultSheetBFyTitle,
  getDefaultSheetBTdsLabels,
  resolveTaxRuleSetForFy,
} from '../lib/incomeTaxEngine';
import { IncomeTaxSheetA } from './IncomeTaxSheetA';
import { IncomeTaxSheetB } from './IncomeTaxSheetB';

interface IncomeTaxModuleProps {
  onNotify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

type MainPanelId = 'employees' | 'workspace' | 'rules';
type WorkspaceTabId = 'sheet-a' | 'sheet-b' | 'preview';

const LOCAL_STORAGE_KEY = 'sms_income_tax_apa_store_v1';

const DESIGNATION_SUGGESTIONS = [
  'Uchch Madhyamik Shikshak (Varg 1 - English)',
  'High School Teacher (Varg 1)',
  'Upper Middle Teacher',
  'Madhyamik Shikshak (Varg 2)',
  'Prathmik Shikshak (Varg 3)',
  'Lecturer (व्याख्याता)',
  'Principal (प्राचार्य)',
];

const LEGACY_FOOTER_RE = /^(?:Other_)?APA_\s*\d{4}.*\(ASV\)$/i;

export function sanitizeLoadedStore(parsed: IncomeTaxApaStore): IncomeTaxApaStore {
  return {
    ...parsed,
    records: parsed.records.map((rec) => {
      const normalizedMonths = Array.isArray(rec.months)
        ? rec.months.map((m) => ({
            ...m,
            hra: calcHraFromBasicPay(m.basicPay),
          }))
        : rec.months;

      const normalizedArrears = Array.isArray(rec.arrears)
        ? rec.arrears.map((a) =>
            a.basicPay !== null && a.basicPay !== undefined
              ? { ...a, hra: calcHraFromBasicPay(a.basicPay) }
              : a
          )
        : rec.arrears;

      const ov = rec?.sheetB?.overrides;
      const nextOverrides = ov ? { ...ov } : undefined;
      if (nextOverrides) {
        if (typeof nextOverrides.fatherName === 'string' && nextOverrides.fatherName.trim() === 'Sh.') {
          delete nextOverrides.fatherName;
        }
        if (typeof nextOverrides.footerLeftA === 'string' && LEGACY_FOOTER_RE.test(nextOverrides.footerLeftA.trim())) {
          delete nextOverrides.footerLeftA;
        }
        if (typeof nextOverrides.footerLeftB === 'string' && LEGACY_FOOTER_RE.test(nextOverrides.footerLeftB.trim())) {
          delete nextOverrides.footerLeftB;
        }
      }

      return {
        ...rec,
        months: normalizedMonths,
        arrears: normalizedArrears,
        sheetB: nextOverrides
          ? {
              ...rec.sheetB,
              overrides: nextOverrides,
            }
          : rec.sheetB,
      };
    }),
  };
}

function loadLocalStore(): IncomeTaxApaStore {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.employees) && Array.isArray(parsed.records)) {
        return sanitizeLoadedStore(parsed);
      }
    }
  } catch {
    // ignore corrupted local cache
  }
  return createInitialIncomeTaxStore();
}

export const IncomeTaxModule: React.FC<IncomeTaxModuleProps> = ({ onNotify }) => {
  const [store, setStore] = useState<IncomeTaxApaStore>(() => loadLocalStore());
  const [mainPanel, setMainPanel] = useState<MainPanelId>('employees');
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTabId>('sheet-a');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(() => {
    const init = loadLocalStore();
    return init.employees[0]?.id || '';
  });
  const [selectedFy, setSelectedFy] = useState<string>('2025-26');
  const [isLoadingServer, setIsLoadingServer] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [isSyncingAiRules, setIsSyncingAiRules] = useState<boolean>(false);

  // Preview & Panel 1 record action states
  const [previewScope, setPreviewScope] = useState<'both' | 'a' | 'b'>('both');
  const [previewScale, setPreviewScale] = useState<number>(0.88);
  const [downloadingRecordId, setDownloadingRecordId] = useState<string | null>(null);
  const [confirmDeleteRecordId, setConfirmDeleteRecordId] = useState<string | null>(null);
  const [confirmDeleteEmployeeId, setConfirmDeleteEmployeeId] = useState<string | null>(null);
  const [newSessionFyByEmp, setNewSessionFyByEmp] = useState<Record<string, string>>({});

  // Quick Auto-Fill Helper States for Sheet A
  const [quickBasic, setQuickBasic] = useState<number>(28960);
  const [quickDaPercent, setQuickDaPercent] = useState<number>(55);
  const quickHraAuto = calcHraFromBasicPay(quickBasic);
  const [quickGis, setQuickGis] = useState<number>(400);
  const [quickProTax, setQuickProTax] = useState<number>(208);
  const [quickIncomeTax, setQuickIncomeTax] = useState<number>(0);
  const [quickAutoDa, setQuickAutoDa] = useState<boolean>(true);
  const [quickAutoNps, setQuickAutoNps] = useState<boolean>(true);
  const [quickFromMonth, setQuickFromMonth] = useState<number>(1);
  const [quickToMonth, setQuickToMonth] = useState<number>(12);
  const [autoCascadeForward, setAutoCascadeForward] = useState<boolean>(true);

  // Add FY input
  const [newFyInput, setNewFyInput] = useState<string>('2026-27');

  // Employee Form Modal/Editor state
  const [editingEmployee, setEditingEmployee] = useState<EmployeeTaxProfile | null>(null);
  const [isAddingEmployee, setIsAddingEmployee] = useState<boolean>(false);

  // Rule Editor FY state
  const [ruleEditorFy, setRuleEditorFy] = useState<string>('2025-26');
  const [ruleEditorRegime, setRuleEditorRegime] = useState<TaxRegimeType>('new');

  const notify = (type: 'success' | 'error' | 'info', msg: string) => {
    if (onNotify) onNotify(type, msg);
  };

  // Persist locally on every store change
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(store));
    } catch {
      // ignore quota errors
    }
  }, [store]);

  // Hydrate from server on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoadingServer(true);
      try {
        const headers = await getCloudAuthHeaders();
        const res = await fetch('/api/income-tax/data', {
          method: 'GET',
          headers: headers || undefined,
          credentials: 'include',
        });
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled && json?.ok && json?.data && Array.isArray(json.data.employees)) {
          const cleaned = sanitizeLoadedStore(json.data);
          setStore(cleaned);
          if (cleaned.employees.length > 0) {
            setSelectedEmployeeId((prev) =>
              cleaned.employees.some((e: EmployeeTaxProfile) => e.id === prev)
                ? prev
                : cleaned.employees[0].id
            );
          }
          setHasUnsavedChanges(false);
        }
      } catch {
        // silent fallback to local cache
      } finally {
        if (!cancelled) setIsLoadingServer(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const saveStoreToServer = async (nextStore: IncomeTaxApaStore = store) => {
    setIsSaving(true);
    try {
      const headers = await getCloudAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/income-tax/data', {
        method: 'POST',
        headers: headers || { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ data: nextStore }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || 'Failed to save to server');
      }
      setHasUnsavedChanges(false);
      notify('success', 'Income Tax & APA records saved successfully.');
    } catch (err: any) {
      notify('error', err?.message || 'Saved locally, but server sync failed.');
    } finally {
      setIsSaving(false);
    }
  };

  const updateStore = (updater: (prev: IncomeTaxApaStore) => IncomeTaxApaStore) => {
    setStore((prev) => {
      const next = updater(prev);
      return { ...next, updatedAt: Date.now() };
    });
    setHasUnsavedChanges(true);
  };

  // Ensure active employee
  const activeEmployee: EmployeeTaxProfile = useMemo(() => {
    return (
      store.employees.find((e) => e.id === selectedEmployeeId) ||
      store.employees[0] || {
        id: 'default',
        uniqueId: '',
        name: '',
        fatherName: '',
        designation: 'Upper Middle Teacher',
        schoolName: store.institutionDefaults.schoolName,
        ddoName: store.institutionDefaults.ddoName,
        panNo: '',
        npsNo: '',
        treasuryCode: store.institutionDefaults.treasuryCode,
        serialNo: '1',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
    );
  }, [store, selectedEmployeeId]);

  // All available FY options
  const availableFys = useMemo(() => {
    const set = new Set<string>([
      '2024-25',
      '2025-26',
      '2026-27',
      ...Object.keys(store.customTaxRules || {}),
      ...store.records
        .filter((r) => r.employeeId === activeEmployee.id)
        .map((r) => r.financialYear),
    ]);
    return Array.from(set).sort();
  }, [store.customTaxRules, store.records, activeEmployee.id]);

  // Active Employee + FY Record (auto-create in memory if missing)
  const activeRecord: EmployeeYearRecord = useMemo(() => {
    const existing = store.records.find(
      (r) => r.employeeId === activeEmployee.id && r.financialYear === selectedFy
    );
    if (existing) return existing;
    return {
      id: `${activeEmployee.id}__${selectedFy}`,
      employeeId: activeEmployee.id,
      financialYear: selectedFy,
      months: generateDefaultMonthsForFy(selectedFy),
      arrears: generateDefaultArrears(),
      sheetB: createDefaultSheetBInputs(selectedFy, store.institutionDefaults),
      updatedAt: Date.now(),
    };
  }, [store.records, activeEmployee.id, selectedFy, store.institutionDefaults]);

  const mutateActiveRecord = (
    mutator: (rec: EmployeeYearRecord) => EmployeeYearRecord
  ) => {
    updateStore((prev) => {
      const idx = prev.records.findIndex(
        (r) => r.employeeId === activeEmployee.id && r.financialYear === selectedFy
      );
      const base: EmployeeYearRecord =
        idx >= 0
          ? prev.records[idx]
          : {
              id: `${activeEmployee.id}__${selectedFy}`,
              employeeId: activeEmployee.id,
              financialYear: selectedFy,
              months: generateDefaultMonthsForFy(selectedFy),
              arrears: generateDefaultArrears(),
              sheetB: createDefaultSheetBInputs(selectedFy, prev.institutionDefaults),
              updatedAt: Date.now(),
            };
      const updated = { ...mutator(base), updatedAt: Date.now() };
      const nextRecords = [...prev.records];
      if (idx >= 0) {
        nextRecords[idx] = updated;
      } else {
        nextRecords.push(updated);
      }
      return { ...prev, records: nextRecords };
    });
  };

  // Resolved Tax Rules & Computations
  const activeRuleSet = useMemo(
    () => resolveTaxRuleSetForFy(selectedFy, store.customTaxRules),
    [selectedFy, store.customTaxRules]
  );

  const computedA = useMemo(
    () => computeSheetATotals(activeRecord.months, activeRecord.arrears),
    [activeRecord.months, activeRecord.arrears]
  );

  const computedB = useMemo(
    () => computeSheetB(computedA, activeRecord.sheetB, activeRuleSet),
    [computedA, activeRecord.sheetB, activeRuleSet]
  );

  const computedBNew = useMemo(
    () => computeSheetB(computedA, activeRecord.sheetB, activeRuleSet, 'new'),
    [computedA, activeRecord.sheetB, activeRuleSet]
  );

  const computedBOld = useMemo(
    () => computeSheetB(computedA, activeRecord.sheetB, activeRuleSet, 'old'),
    [computedA, activeRecord.sheetB, activeRuleSet]
  );

  // Handlers for Sheet A Cells (with optional automatic forward cascade to remaining months)
  const RECURRING_CASCADE_FIELDS: ReadonlySet<keyof PayMonthRow> = new Set([
    'basicPay',
    'dearnessPay',
    'daPercent',
    'autoCalcDa',
    'autoCalcNps',
    'cca',
    'interimRelief',
    'otherPayment',
    'gis',
    'houseRent',
    'proTax',
  ]);

  const recalcRowDerived = (row: PayMonthRow): PayMonthRow => {
    const next = { ...row };
    next.hra = calcHraFromBasicPay(next.basicPay);
    if (next.autoCalcDa) {
      next.da = Math.round(
        (Number(next.basicPay) || 0) * ((Number(next.daPercent) || 0) / 100)
      );
    }
    if (next.autoCalcNps) {
      next.nps = Math.round(
        ((Number(next.basicPay) || 0) +
          (Number(next.dearnessPay) || 0) +
          (Number(next.da) || 0)) *
          0.1
      );
    }
    return next;
  };

  const handleMonthChange = (
    idx: number,
    field: keyof PayMonthRow,
    value: string | number | boolean
  ) => {
    const shouldCascade =
      autoCascadeForward && RECURRING_CASCADE_FIELDS.has(field);

    mutateActiveRecord((rec) => {
      const nextMonths = rec.months.map((m, i) => {
        if (i < idx) return m;
        if (i > idx && !shouldCascade) return m;

        const updated: PayMonthRow = { ...m, [field]: value };
        if (field === 'da') {
          updated.autoCalcDa = false;
        } else if (field === 'daPercent') {
          updated.autoCalcDa = true;
        }
        if (field === 'nps') {
          updated.autoCalcNps = false;
        }
        return recalcRowDerived(updated);
      });
      return { ...rec, months: nextMonths };
    });
  };

  const handleCopyRowForward = (idx: number) => {
    const src = activeRecord.months[idx];
    if (!src || idx >= activeRecord.months.length - 1) return;
    mutateActiveRecord((rec) => {
      const nextMonths = rec.months.map((m, i) => {
        if (i <= idx) return m;
        return recalcRowDerived({
          ...src,
          sNo: m.sNo,
          monthLabel: m.monthLabel,
        });
      });
      return { ...rec, months: nextMonths };
    });
    notify(
      'success',
      `Copied ${src.monthLabel} salary & deduction values to remaining months.`
    );
  };

  const handleApplyQuickFill = () => {
    const fromM = Math.min(quickFromMonth, quickToMonth);
    const toM = Math.max(quickFromMonth, quickToMonth);
    mutateActiveRecord((rec) => {
      const nextMonths = rec.months.map((m) => {
        if (m.sNo < fromM || m.sNo > toM) return m;
        const daVal = quickAutoDa
          ? Math.round(quickBasic * (quickDaPercent / 100))
          : m.da;
        const npsVal = quickAutoNps
          ? Math.round((quickBasic + (Number(m.dearnessPay) || 0) + daVal) * 0.1)
          : m.nps;
        return {
          ...m,
          basicPay: quickBasic,
          da: daVal,
          hra: calcHraFromBasicPay(quickBasic),
          gis: quickGis,
          proTax: quickProTax,
          incomeTax: quickIncomeTax,
          daPercent: quickDaPercent,
          autoCalcDa: quickAutoDa,
          autoCalcNps: quickAutoNps,
          nps: npsVal,
        };
      });
      return { ...rec, months: nextMonths };
    });
    notify('success', `Applied pay values to Months ${fromM}–${toM}.`);
  };

  const handleApplyDaPercentRange = () => {
    const fromM = Math.min(quickFromMonth, quickToMonth);
    const toM = Math.max(quickFromMonth, quickToMonth);
    mutateActiveRecord((rec) => {
      const nextMonths = rec.months.map((m) => {
        if (m.sNo < fromM || m.sNo > toM) return m;
        return recalcRowDerived({
          ...m,
          daPercent: quickDaPercent,
          autoCalcDa: true,
          autoCalcNps: quickAutoNps,
        });
      });
      return { ...rec, months: nextMonths };
    });
    notify(
      'success',
      `Updated DA to ${quickDaPercent}% (auto-recomputed DA & NPS) for Months ${fromM}–${toM}.`
    );
  };

  const handleApplyMpProTax2500 = () => {
    mutateActiveRecord((rec) => {
      const nextMonths = rec.months.map((m, idx) => ({
        ...m,
        proTax: idx < 11 ? 208 : 212,
      }));
      return { ...rec, months: nextMonths };
    });
    notify('info', 'Applied MP Professional Tax (₹208 × 11 + ₹212 in Feb = ₹2,500).');
  };

  const handleArrearChange = (
    idx: number,
    field: keyof ArrearRow,
    rawVal: string
  ) => {
    mutateActiveRecord((rec) => {
      const nextArrears = rec.arrears.map((row, i) => {
        if (i !== idx) return row;
        if (field === 'label') {
          return { ...row, label: rawVal };
        }
        const parsed = rawVal.trim() === '' ? null : Number(rawVal) || 0;
        if (field === 'basicPay') {
          return {
            ...row,
            basicPay: parsed,
            hra: parsed === null ? null : calcHraFromBasicPay(parsed),
          };
        }
        return { ...row, [field]: parsed };
      });
      return { ...rec, arrears: nextArrears };
    });
  };

  const handleCopyPreviousYear = () => {
    const startYr = parseInt(selectedFy.slice(0, 4), 10);
    const prevFy = `${startYr - 1}-${String(startYr).slice(-2)}`;
    const prevRec = store.records.find(
      (r) => r.employeeId === activeEmployee.id && r.financialYear === prevFy
    );
    if (!prevRec) {
      notify('error', `No saved record found for FY ${prevFy} to copy from.`);
      return;
    }
    const freshMonthLabels = generateDefaultMonthsForFy(selectedFy);
    mutateActiveRecord((rec) => ({
      ...rec,
      months: prevRec.months.map((m, i) => ({
        ...m,
        hra: calcHraFromBasicPay(m.basicPay),
        monthLabel: freshMonthLabels[i]?.monthLabel || m.monthLabel,
      })),
      sheetB: {
        ...rec.sheetB,
        regime: prevRec.sheetB.regime,
        place: prevRec.sheetB.place,
      },
    }));
    notify('success', `Copied monthly salary structure from FY ${prevFy} into FY ${selectedFy}.`);
  };

  const updateSheetB = (patch: Partial<SheetBInputs>) => {
    mutateActiveRecord((rec) => ({
      ...rec,
      sheetB: { ...rec.sheetB, ...patch },
    }));
  };

  const updateSheetBOverrides = (
    patch: Partial<SheetBInputs['overrides']>
  ) => {
    mutateActiveRecord((rec) => ({
      ...rec,
      sheetB: {
        ...rec.sheetB,
        overrides: { ...(rec.sheetB.overrides || {}), ...patch },
      },
    }));
  };

  // Add New Financial Year
  const handleAddFinancialYear = () => {
    const fy = newFyInput.trim();
    if (!/^\d{4}-\d{2}$/.test(fy)) {
      notify('error', 'Please enter Financial Year in YYYY-YY format (e.g. 2027-28).');
      return;
    }
    setSelectedFy(fy);
    setRuleEditorFy(fy);
    notify('info', `Added & selected FY ${fy} with auto-adopted Tax Regime rules.`);
  };

  // Employee CRUD
  const handleOpenNewEmployee = () => {
    setIsAddingEmployee(true);
    setEditingEmployee({
      id: `emp_${Date.now()}`,
      uniqueId: '',
      name: '',
      fatherName: '',
      designation: 'Uchch Madhyamik Shikshak (Varg 1)',
      schoolName: store.institutionDefaults.schoolName,
      ddoName: store.institutionDefaults.ddoName,
      panNo: '',
      npsNo: '',
      treasuryCode: store.institutionDefaults.treasuryCode,
      serialNo: String(store.employees.length + 33),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  };

  const handleSaveEmployeeProfile = (profile: EmployeeTaxProfile) => {
    if (!profile.name.trim()) {
      notify('error', 'Employee Name is required.');
      return;
    }
    updateStore((prev) => {
      const exists = prev.employees.some((e) => e.id === profile.id);
      const nextEmployees = exists
        ? prev.employees.map((e) =>
            e.id === profile.id ? { ...profile, updatedAt: Date.now() } : e
          )
        : [...prev.employees, { ...profile, createdAt: Date.now(), updatedAt: Date.now() }];
      const nextRecords = prev.records.map((rec) => {
        if (rec.employeeId !== profile.id || !rec.sheetB?.overrides?.fatherName) {
          return rec;
        }
        const nextOverrides = { ...rec.sheetB.overrides };
        delete nextOverrides.fatherName;
        return {
          ...rec,
          sheetB: { ...rec.sheetB, overrides: nextOverrides },
          updatedAt: Date.now(),
        };
      });
      if (!exists) {
        const defaultFy = selectedFy || '2025-26';
        nextRecords.push({
          id: `${profile.id}__${defaultFy}`,
          employeeId: profile.id,
          financialYear: defaultFy,
          months: generateDefaultMonthsForFy(defaultFy),
          arrears: generateDefaultArrears(),
          sheetB: createDefaultSheetBInputs(defaultFy, prev.institutionDefaults),
          updatedAt: Date.now(),
        });
      }
      return { ...prev, employees: nextEmployees, records: nextRecords };
    });
    setSelectedEmployeeId(profile.id);
    setEditingEmployee(null);
    setIsAddingEmployee(false);
    notify('success', `Employee profile "${profile.name}" saved.`);
  };

  const handleDeleteEmployee = (empId: string) => {
    if (store.employees.length <= 1) {
      notify('error', 'At least one employee profile must remain in the directory.');
      setConfirmDeleteEmployeeId(null);
      return;
    }
    updateStore((prev) => {
      const remaining = prev.employees.filter((e) => e.id !== empId);
      return {
        ...prev,
        employees: remaining,
        records: prev.records.filter((r) => r.employeeId !== empId),
      };
    });
    if (selectedEmployeeId === empId) {
      const nextEmp = store.employees.find((e) => e.id !== empId);
      if (nextEmp) setSelectedEmployeeId(nextEmp.id);
    }
    setConfirmDeleteEmployeeId(null);
    notify('info', 'Employee and associated year records removed.');
  };

  const handleSaveActiveRecordToEmployeeRecords = async () => {
    const exists = store.records.some(
      (r) => r.employeeId === activeEmployee.id && r.financialYear === selectedFy
    );
    const nextStore: IncomeTaxApaStore = exists
      ? store
      : {
          ...store,
          records: [...store.records, activeRecord],
          updatedAt: Date.now(),
        };
    if (!exists) {
      setStore(nextStore);
    }
    await saveStoreToServer(nextStore);
  };

  const handleOpenRecordInWorkspace = (
    empId: string,
    fy: string,
    tab: WorkspaceTabId = 'sheet-a'
  ) => {
    const exists = store.records.some(
      (r) => r.employeeId === empId && r.financialYear === fy
    );
    if (!exists) {
      updateStore((prev) => ({
        ...prev,
        records: [
          ...prev.records,
          {
            id: `${empId}__${fy}`,
            employeeId: empId,
            financialYear: fy,
            months: generateDefaultMonthsForFy(fy),
            arrears: generateDefaultArrears(),
            sheetB: createDefaultSheetBInputs(fy, prev.institutionDefaults),
            updatedAt: Date.now(),
          },
        ],
      }));
    }
    setSelectedEmployeeId(empId);
    setSelectedFy(fy);
    setWorkspaceTab(tab);
    setMainPanel('workspace');
  };

  const handleDeleteYearRecord = (empId: string, recId: string, fy: string) => {
    updateStore((prev) => ({
      ...prev,
      records: prev.records.filter(
        (r) => !(r.id === recId || (r.employeeId === empId && r.financialYear === fy))
      ),
    }));
    setConfirmDeleteRecordId(null);
    notify('info', `Deleted FY ${fy} (Sheet A + B) record.`);
  };

  // Print & PDF Handlers
  const handlePrintSheets = (scope: 'both' | 'a' | 'b') => {
    setPreviewScope(scope);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handlePrintSessionRecord = (
    empId: string,
    fy: string,
    scope: 'both' | 'a' | 'b' = 'both'
  ) => {
    setSelectedEmployeeId(empId);
    setSelectedFy(fy);
    setPreviewScope(scope);
    setTimeout(() => {
      window.print();
    }, 180);
  };

  const handleDownloadSessionPdf = async (
    emp: EmployeeTaxProfile,
    rec: EmployeeYearRecord,
    scope: 'both' | 'a' | 'b' = 'both'
  ) => {
    setDownloadingRecordId(rec.id);
    try {
      const compA = computeSheetATotals(rec.months, rec.arrears);
      const ruleSet = resolveTaxRuleSetForFy(rec.financialYear, store.customTaxRules);
      const compB = computeSheetB(compA, rec.sheetB, ruleSet);
      const { pdf, filename } = await generateIncomeTaxPdf({
        scope,
        employee: emp,
        financialYear: rec.financialYear,
        months: rec.months,
        arrears: rec.arrears,
        computedA: compA,
        sheetB: rec.sheetB,
        computedB: compB,
        ruleSet,
      });
      pdf.save(filename);
      notify('success', `Downloaded ${filename}`);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to generate PDF.');
    } finally {
      setDownloadingRecordId(null);
    }
  };

  // Tax Rule Editor Handlers
  const editingRuleSet = useMemo(
    () => resolveTaxRuleSetForFy(ruleEditorFy, store.customTaxRules),
    [ruleEditorFy, store.customTaxRules]
  );

  const updateRuleSetForFy = (
    fy: string,
    regime: TaxRegimeType,
    patch: Partial<TaxRegimeConfig>
  ) => {
    updateStore((prev) => {
      const current = resolveTaxRuleSetForFy(fy, prev.customTaxRules);
      const nextRegimeCfg: TaxRegimeConfig = {
        ...(regime === 'new' ? current.newRegime : current.oldRegime),
        ...patch,
      };
      const updatedSet: FinancialYearTaxRuleSet = {
        ...current,
        [regime === 'new' ? 'newRegime' : 'oldRegime']: nextRegimeCfg,
        isCustom: true,
        updatedAt: Date.now(),
      };
      return {
        ...prev,
        customTaxRules: {
          ...prev.customTaxRules,
          [fy]: updatedSet,
        },
      };
    });
  };

  const handleResetFyRulesToBuiltin = (fy: string) => {
    updateStore((prev) => {
      const nextCustom = { ...prev.customTaxRules };
      delete nextCustom[fy];
      return { ...prev, customTaxRules: nextCustom };
    });
    notify('info', `Restored built-in tax rules for FY ${fy}.`);
  };

  const handleAiSyncBudgetRules = async () => {
    setIsSyncingAiRules(true);
    try {
      const headers = await getCloudAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/income-tax/fetch-budget-rules', {
        method: 'POST',
        headers: headers || { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ financialYear: ruleEditorFy }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok || !json?.ruleSet) {
        throw new Error(json?.error || 'Could not sync budget rules');
      }
      const fetched = json.ruleSet;
      const base = resolveTaxRuleSetForFy(ruleEditorFy, store.customTaxRules);
      const isBuiltinFallback = json.source === 'builtin_authoritative';
      const merged: FinancialYearTaxRuleSet = {
        ...base,
        financialYear: ruleEditorFy,
        assessmentYear: fetched.assessmentYear || base.assessmentYear,
        label: fetched.label || `FY ${ruleEditorFy} (Synced)`,
        newRegime: {
          ...base.newRegime,
          ...(fetched.newRegime || {}),
          slabs: Array.isArray(fetched.newRegime?.slabs) && fetched.newRegime.slabs.length > 0
            ? fetched.newRegime.slabs
            : base.newRegime.slabs,
        },
        oldRegime: {
          ...base.oldRegime,
          ...(fetched.oldRegime || {}),
          slabs: Array.isArray(fetched.oldRegime?.slabs) && fetched.oldRegime.slabs.length > 0
            ? fetched.oldRegime.slabs
            : base.oldRegime.slabs,
        },
        isCustom: !isBuiltinFallback,
        updatedAt: Date.now(),
      };
      updateStore((prev) => {
        const nextCustom = { ...prev.customTaxRules };
        if (isBuiltinFallback) {
          delete nextCustom[ruleEditorFy];
        } else {
          nextCustom[ruleEditorFy] = merged;
        }
        return {
          ...prev,
          customTaxRules: nextCustom,
        };
      });
      notify(
        'success',
        json.note || `Synced Budget Tax Rules for FY ${ruleEditorFy} using ${json.modelId || 'AI'}.`
      );
    } catch (err: any) {
      notify('error', err?.message || 'AI Budget sync unavailable. You can still edit slabs manually.');
    } finally {
      setIsSyncingAiRules(false);
    }
  };

  const activeRegimeSummary = activeRecord.sheetB.regime === 'new' ? 'New Regime' : 'Old Regime';
  const editingRegimeCfg =
    ruleEditorRegime === 'new' ? editingRuleSet.newRegime : editingRuleSet.oldRegime;

  return (
    <div className="space-y-4">
      {/* Top Admin Module Header & 3 Clean Separate Panel Switcher */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Admin Panel</span>
                <span aria-hidden="true">·</span>
                <span>MP Education Dept / IFMIS</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                Annual Pay Account &amp; Income Tax Generator (Sheet A &amp; B)
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                id: 'employees' as const,
                label: 'Employees & DDO Master',
                badge: `${store.employees.length} Staff`,
                icon: Users,
              },
              {
                id: 'workspace' as const,
                label: 'Sheet A, Sheet B & Print Preview',
                badge: `${activeEmployee.name.split(' ')[0] || 'Staff'} · FY ${selectedFy}`,
                icon: FileSpreadsheet,
              },
              {
                id: 'rules' as const,
                label: 'Tax Regime Rules (Future Budget)',
                badge: activeRuleSet.assessmentYear,
                icon: Settings,
              },
            ].map((panel) => {
              const Icon = panel.icon;
              const active = mainPanel === panel.id;
              return (
                <button
                  key={panel.id}
                  type="button"
                  onClick={() => setMainPanel(panel.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 border ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{panel.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      active
                        ? 'bg-blue-500/40 text-white'
                        : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {panel.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ==================== PANEL 2 HEADER: SHEET A, SHEET B & EXACT PRINT PREVIEW ==================== */}
      {mainPanel === 'workspace' && (
        <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Employee / Staff Member
              </label>
              <select
                value={activeEmployee.id}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              >
                {store.employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.uniqueId || 'No ID'}) — {emp.designation}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Financial Year (Mar–Feb)
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={selectedFy}
                  onChange={(e) => setSelectedFy(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                >
                  {availableFys.map((fy) => (
                    <option key={fy} value={fy}>
                      FY {fy}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleCopyPreviousYear}
                  title="Copy Monthly Pay from Previous Year"
                  className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Prev
                </button>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Tax Regime (Sheet B)
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => updateSheetB({ regime: 'new' })}
                  className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeRecord.sheetB.regime === 'new'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  New
                </button>
                <button
                  type="button"
                  onClick={() => updateSheetB({ regime: 'old' })}
                  className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeRecord.sheetB.regime === 'old'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Old
                </button>
              </div>
            </div>

            <div className="md:col-span-2 flex flex-col justify-end text-right">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Gross Salary / Tax
              </span>
              <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                ₹{formatIndianComma(computedA.grantTotals.totalPayment)}{' '}
                <span className="text-slate-400">/</span>{' '}
                <span
                  className={
                    computedB.totalTaxPayable === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }
                >
                  ₹{formatIndianComma(computedB.totalTaxPayable)}
                </span>
              </div>
            </div>

            {/* Only Print & Save Actions in Workspace Panel */}
            <div className="md:col-span-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  handlePrintSheets(workspaceTab === 'preview' ? previewScope : 'both')
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white cursor-pointer transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              <button
                type="button"
                onClick={handleSaveActiveRecordToEmployeeRecords}
                disabled={isSaving}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap border ${
                  hasUnsavedChanges
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                    : 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600'
                }`}
              >
                {isSaving ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isSaving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>

          {/* 3 Clean Workspace Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pt-3 border-t border-slate-100 dark:border-slate-800">
            {[
              { id: 'sheet-a', label: '1. Pay Account (Sheet A)', icon: FileSpreadsheet },
              { id: 'sheet-b', label: '2. Tax & Deductions (Sheet B)', icon: Calculator },
              { id: 'preview', label: '3. Exact Print Preview (A + B)', icon: FileText },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = workspaceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkspaceTab(tab.id as WorkspaceTabId)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 border ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== WORKSPACE TAB 1: SHEET A PAY ACCOUNT EDITOR ==================== */}
      {mainPanel === 'workspace' && workspaceTab === 'sheet-a' && (
        <div className="no-print space-y-4">
          {/* Quick Auto-Fill Helper Strip */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Quick Monthly Pay Auto-Fill Helper
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Enter Base Pay, DA%, GIS and click Apply — DA, HRA (always 5% of Basic Pay), NPS (10%), Total Payment and Grant Total calculate automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={handleApplyMpProTax2500}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer whitespace-nowrap"
              >
                Auto Pro. Tax (₹208×11 + ₹212 = ₹2,500)
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-10 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Basic Pay
                </label>
                <input
                  type="number"
                  value={quickBasic}
                  onChange={(e) => setQuickBasic(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  DA %
                </label>
                <input
                  type="number"
                  value={quickDaPercent}
                  onChange={(e) => setQuickDaPercent(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                  HRA (5% Auto)
                </label>
                <input
                  type="number"
                  value={quickHraAuto}
                  readOnly
                  title="Auto-calculated as 5% of Basic Pay"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  GIS
                </label>
                <input
                  type="number"
                  value={quickGis}
                  onChange={(e) => setQuickGis(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Pro. Tax
                </label>
                <input
                  type="number"
                  value={quickProTax}
                  onChange={(e) => setQuickProTax(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Income Tax (TDS)
                </label>
                <input
                  type="number"
                  value={quickIncomeTax}
                  onChange={(e) => setQuickIncomeTax(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  From Month
                </label>
                <select
                  value={quickFromMonth}
                  onChange={(e) => setQuickFromMonth(Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  {activeRecord.months.map((m) => (
                    <option key={m.sNo} value={m.sNo}>
                      {m.sNo}. {m.monthLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  To Month
                </label>
                <select
                  value={quickToMonth}
                  onChange={(e) => setQuickToMonth(Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  {activeRecord.months.map((m) => (
                    <option key={m.sNo} value={m.sNo}>
                      {m.sNo}. {m.monthLabel}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleApplyDaPercentRange}
                title="Update only DA% (and auto-recompute DA & NPS) across the selected month range while keeping Basic Pay & other fields intact"
                className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer whitespace-nowrap"
              >
                Update DA% Only
              </button>
              <button
                type="button"
                onClick={handleApplyQuickFill}
                title="Apply all Quick Fill values across the selected month range"
                className="px-3 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer whitespace-nowrap"
              >
                Apply Range
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={quickAutoDa}
                  onChange={(e) => setQuickAutoDa(e.target.checked)}
                />
                Auto-calculate DA from Basic × DA%
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={quickAutoNps}
                  onChange={(e) => setQuickAutoNps(e.target.checked)}
                />
                Auto-calculate NPS = 10% of (Basic + DA)
              </label>
            </div>
          </div>

          {/* Monthly Editable Pay Grid */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Editable Annual Pay Account Ledger — {activeEmployee.name} ({selectedFy})
                </div>
                <label
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                    autoCascadeForward
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                  title="When enabled, editing Basic Pay, DA%, HRA, GIS, or Pro.Tax in any middle month (e.g. Apr DA hike or Nov pay change) automatically carries forward to all remaining months below."
                >
                  <input
                    type="checkbox"
                    checked={autoCascadeForward}
                    onChange={(e) => setAutoCascadeForward(e.target.checked)}
                  />
                  Auto-Carry Forward ↓ (Apr DA / Nov Salary change आगे के महीनों में स्वतः लागू)
                </label>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Grant Total Payment: <strong className="text-slate-900 dark:text-white">₹{formatIndianComma(computedA.grantTotals.totalPayment)}</strong>
                <span className="mx-2">·</span>
                NPS: <strong>₹{formatIndianComma(computedA.grantTotals.nps)}</strong>
                <span className="mx-2">·</span>
                GIS: <strong>₹{formatIndianComma(computedA.grantTotals.gis)}</strong>
                <span className="mx-2">·</span>
                Pro. Tax: <strong>₹{formatIndianComma(computedA.grantTotals.proTax)}</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                    <th className="p-2 text-left border-r border-slate-200 dark:border-slate-700">S.No</th>
                    <th className="p-2 text-left border-r border-slate-200 dark:border-slate-700 min-w-[84px]">Month</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">Basic Pay</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">DP</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700 bg-emerald-50/70 dark:bg-emerald-950/30">DA%</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">DA</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">CCA</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700 bg-emerald-50/70 dark:bg-emerald-950/30" title="Always 5% of Basic Pay">HRA (5%)</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">IR</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">Other</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700 bg-blue-50 dark:bg-blue-950/30 font-bold">Total Pay</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">NPS</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">GIS</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">Rec.</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">H.Rent</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">Adv.</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">Pro.Tax</th>
                    <th className="p-2 text-right border-r border-slate-200 dark:border-slate-700">Inc.Tax</th>
                    <th className="p-2 text-center" title="Copy Row Down">↓</th>
                  </tr>
                </thead>
                <tbody>
                  {activeRecord.months.map((row, idx) => (
                    <tr
                      key={row.sNo}
                      className="border-b border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="p-1.5 text-center text-slate-500 border-r border-slate-200 dark:border-slate-800">
                        {row.sNo}
                      </td>
                      <td className="p-1 border-r border-slate-200 dark:border-slate-800">
                        <input
                          type="text"
                          value={row.monthLabel}
                          onChange={(e) => handleMonthChange(idx, 'monthLabel', e.target.value)}
                          className="w-20 px-1.5 py-1 rounded text-xs font-semibold bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none"
                        />
                      </td>
                      {(
                        [
                          'basicPay',
                          'dearnessPay',
                        ] as const
                      ).map((field) => (
                        <td key={field} className="p-1 border-r border-slate-200 dark:border-slate-800">
                          <input
                            type="number"
                            value={row[field]}
                            onChange={(e) =>
                              handleMonthChange(idx, field, Number(e.target.value) || 0)
                            }
                            className="w-[70px] px-1.5 py-1 text-right rounded text-xs font-mono bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none"
                          />
                        </td>
                      ))}
                      <td className="p-1 border-r border-slate-200 dark:border-slate-800 bg-emerald-50/40 dark:bg-emerald-950/15">
                        <input
                          type="number"
                          value={row.daPercent}
                          onChange={(e) =>
                            handleMonthChange(idx, 'daPercent', Number(e.target.value) || 0)
                          }
                          title="DA % (Changing this auto-computes DA & NPS and carries forward if enabled)"
                          className="w-[52px] px-1 py-1 text-right rounded text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300 bg-transparent border border-transparent hover:border-emerald-300 focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 outline-none"
                        />
                      </td>
                      {(
                        [
                          'da',
                          'cca',
                        ] as const
                      ).map((field) => (
                        <td key={field} className="p-1 border-r border-slate-200 dark:border-slate-800">
                          <input
                            type="number"
                            value={row[field]}
                            onChange={(e) =>
                              handleMonthChange(idx, field, Number(e.target.value) || 0)
                            }
                            className="w-[68px] px-1.5 py-1 text-right rounded text-xs font-mono bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none"
                          />
                        </td>
                      ))}
                      <td
                        className="p-1.5 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/15 border-r border-slate-200 dark:border-slate-800"
                        title="Auto-calculated: 5% of Basic Pay"
                      >
                        {calcHraFromBasicPay(row.basicPay)}
                      </td>
                      {(
                        [
                          'interimRelief',
                          'otherPayment',
                        ] as const
                      ).map((field) => (
                        <td key={field} className="p-1 border-r border-slate-200 dark:border-slate-800">
                          <input
                            type="number"
                            value={row[field]}
                            onChange={(e) =>
                              handleMonthChange(idx, field, Number(e.target.value) || 0)
                            }
                            className="w-[68px] px-1.5 py-1 text-right rounded text-xs font-mono bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none"
                          />
                        </td>
                      ))}
                      <td className="p-1.5 text-right font-bold font-mono bg-blue-50/70 dark:bg-blue-950/20 border-r border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white">
                        {computedA.monthTotalPayments[idx]}
                      </td>
                      {(
                        [
                          'nps',
                          'gis',
                          'recovery',
                          'houseRent',
                          'advance',
                          'proTax',
                          'incomeTax',
                        ] as const
                      ).map((field) => (
                        <td key={field} className="p-1 border-r border-slate-200 dark:border-slate-800">
                          <input
                            type="number"
                            value={row[field]}
                            onChange={(e) =>
                              handleMonthChange(idx, field, Number(e.target.value) || 0)
                            }
                            className="w-[60px] px-1.5 py-1 text-right rounded text-xs font-mono bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none"
                          />
                        </td>
                      ))}
                      <td className="p-1 text-center">
                        {idx < activeRecord.months.length - 1 && (
                          <button
                            type="button"
                            onClick={() => handleCopyRowForward(idx)}
                            title={`Copy ${row.monthLabel} full row to all remaining months below`}
                            className="p-1 rounded hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}

                  {/* Monthly Total Row */}
                  <tr className="bg-slate-100 dark:bg-slate-800/80 font-bold border-b border-slate-300 dark:border-slate-700">
                    <td className="p-2" />
                    <td className="p-2">Total</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.basicPay}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.dearnessPay}</td>
                    <td className="p-2 text-right font-mono text-slate-400">—</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.da}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.cca}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.hra}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.interimRelief}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.otherPayment}</td>
                    <td className="p-2 text-right font-mono bg-blue-100/70 dark:bg-blue-950/40">{computedA.monthlyTotals.totalPayment}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.nps}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.gis}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.recovery}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.houseRent}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.advance}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.proTax}</td>
                    <td className="p-2 text-right font-mono">{computedA.monthlyTotals.incomeTax}</td>
                    <td className="p-2" />
                  </tr>

                  {/* 4 Arrears Rows */}
                  {activeRecord.arrears.map((row, idx) => (
                    <tr
                      key={row.sNo}
                      className="border-b border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="p-1.5 text-center text-slate-500 border-r border-slate-200 dark:border-slate-800">
                        {row.sNo}
                      </td>
                      <td className="p-1 border-r border-slate-200 dark:border-slate-800">
                        <input
                          type="text"
                          value={row.label}
                          onChange={(e) => handleArrearChange(idx, 'label', e.target.value)}
                          className="w-20 px-1.5 py-1 rounded text-xs bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 outline-none"
                        />
                      </td>
                      {(
                        [
                          'basicPay',
                          'dearnessPay',
                        ] as const
                      ).map((field) => (
                        <td key={field} className="p-1 border-r border-slate-200 dark:border-slate-800">
                          <input
                            type="number"
                            value={row[field] ?? ''}
                            placeholder="0"
                            onChange={(e) => handleArrearChange(idx, field, e.target.value)}
                            className="w-[70px] px-1.5 py-1 text-right rounded text-xs font-mono bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 outline-none"
                          />
                        </td>
                      ))}
                      <td className="p-1 text-center text-slate-300 border-r border-slate-200 dark:border-slate-800">
                        —
                      </td>
                      {(
                        [
                          'da',
                          'cca',
                          'hra',
                          'interimRelief',
                          'otherPayment',
                        ] as const
                      ).map((field) => {
                        if (
                          field === 'hra' &&
                          row.basicPay !== null &&
                          row.basicPay !== undefined
                        ) {
                          return (
                            <td
                              key={field}
                              title="HRA = 5% of Basic Pay (Auto)"
                              className="p-1.5 text-right font-mono text-xs bg-emerald-50/40 dark:bg-emerald-950/20 text-slate-700 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800"
                            >
                              {calcHraFromBasicPay(row.basicPay)}
                            </td>
                          );
                        }
                        return (
                          <td key={field} className="p-1 border-r border-slate-200 dark:border-slate-800">
                            <input
                              type="number"
                              value={row[field] ?? ''}
                              placeholder="0"
                              onChange={(e) => handleArrearChange(idx, field, e.target.value)}
                              className="w-[68px] px-1.5 py-1 text-right rounded text-xs font-mono bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 outline-none"
                            />
                          </td>
                        );
                      })}
                      <td className="p-1.5 text-right font-bold font-mono bg-blue-50/70 dark:bg-blue-950/20 border-r border-slate-200 dark:border-slate-800">
                        {computedA.arrearTotalPayments[idx]}
                      </td>
                      {(
                        [
                          'nps',
                          'gis',
                          'recovery',
                          'houseRent',
                          'advance',
                          'proTax',
                          'incomeTax',
                        ] as const
                      ).map((field) => (
                        <td key={field} className="p-1 border-r border-slate-200 dark:border-slate-800">
                          <input
                            type="number"
                            value={row[field] ?? ''}
                            placeholder="0"
                            onChange={(e) => handleArrearChange(idx, field, e.target.value)}
                            className="w-[60px] px-1.5 py-1 text-right rounded text-xs font-mono bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 outline-none"
                          />
                        </td>
                      ))}
                      <td className="p-1" />
                    </tr>
                  ))}

                  {/* Grant Total Row */}
                  <tr className="bg-slate-900 text-white dark:bg-slate-950 font-bold">
                    <td colSpan={2} className="p-2.5 text-center">
                      Grant Total
                    </td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.basicPay}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.dearnessPay}</td>
                    <td className="p-2.5 text-right font-mono text-slate-400">—</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.da}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.cca}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.hra}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.interimRelief}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.otherPayment}</td>
                    <td className="p-2.5 text-right font-mono bg-blue-700">{computedA.grantTotals.totalPayment}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.nps}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.gis}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.recovery}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.houseRent}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.advance}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.proTax}</td>
                    <td className="p-2.5 text-right font-mono">{computedA.grantTotals.incomeTax}</td>
                    <td className="p-2.5" />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== WORKSPACE TAB 2: SHEET B TAX & DEDUCTIONS EDITOR ==================== */}
      {mainPanel === 'workspace' && workspaceTab === 'sheet-b' && (
        <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Inputs */}
          <div className="lg:col-span-7 space-y-4">
            {/* Other Income */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Row 2 — अन्य आय (Other Income)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    अ. गृह सम्पत्ति से आय/हानि
                  </label>
                  <input
                    type="number"
                    value={activeRecord.sheetB.otherIncomeHouseProperty}
                    onChange={(e) =>
                      updateSheetB({ otherIncomeHouseProperty: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    ब. सावधि जमा ब्याज (FD)
                  </label>
                  <input
                    type="number"
                    value={activeRecord.sheetB.otherIncomeFdInterest}
                    onChange={(e) =>
                      updateSheetB({ otherIncomeFdInterest: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    द. बचत खाता ब्याज (Savings)
                  </label>
                  <input
                    type="number"
                    value={activeRecord.sheetB.otherIncomeSavingsInterest}
                    onChange={(e) =>
                      updateSheetB({ otherIncomeSavingsInterest: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>
            </div>

            {/* Row 4 & 6 & 7 Deductions */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Row 4, 6 &amp; 7 — छूट एवं कटौतियाँ ({activeRegimeSummary})
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Leave blank for automatic rule-based value
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    4D. स्टेण्डर्ड डिडक्शन (Auto: ₹{formatIndianComma(activeRecord.sheetB.regime === 'new' ? activeRuleSet.newRegime.standardDeduction : activeRuleSet.oldRegime.standardDeduction)})
                  </label>
                  <input
                    type="number"
                    placeholder="Auto"
                    value={activeRecord.sheetB.standardDeductionOverride ?? ''}
                    onChange={(e) =>
                      updateSheetB({
                        standardDeductionOverride:
                          e.target.value === '' ? null : Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    6A. 80CCD(2) Employer NPS Contribution
                  </label>
                  <input
                    type="number"
                    value={activeRecord.sheetB.deduction80CCD2}
                    onChange={(e) =>
                      updateSheetB({ deduction80CCD2: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    4A. वृत्तिकर Override (Old Regime Auto: ₹{computedA.grantTotals.proTax})
                  </label>
                  <input
                    type="number"
                    placeholder="Auto"
                    value={activeRecord.sheetB.deductionProTaxOverride ?? ''}
                    onChange={(e) =>
                      updateSheetB({
                        deductionProTaxOverride:
                          e.target.value === '' ? null : Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    4B. गृह भाड़ा छूट (HRA Exemption - Old Regime)
                  </label>
                  <input
                    type="number"
                    value={activeRecord.sheetB.deductionHraExemption}
                    onChange={(e) =>
                      updateSheetB({ deductionHraExemption: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    4C. अनुसूचित क्षेत्र / वाहन भत्ता
                  </label>
                  <input
                    type="number"
                    value={activeRecord.sheetB.deductionScheduledAreaTransport}
                    onChange={(e) =>
                      updateSheetB({
                        deductionScheduledAreaTransport: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    4E. हाउसिंग लोन ब्याज 24(b) (Old Regime max 2L)
                  </label>
                  <input
                    type="number"
                    value={activeRecord.sheetB.deductionHousingLoan24b}
                    onChange={(e) =>
                      updateSheetB({ deductionHousingLoan24b: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* 80C & 80D inputs (relevant primarily for Old Regime) */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  80C &amp; 80D Savings (Auto-applied in Old Regime; ignored in New Regime per IT Act)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">6C. LIC / ULIP</label>
                    <input
                      type="number"
                      value={activeRecord.sheetB.deductionLicUlip}
                      onChange={(e) =>
                        updateSheetB({ deductionLicUlip: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">6D. NSC / Tax FD</label>
                    <input
                      type="number"
                      value={activeRecord.sheetB.deductionNscFdTaxSaving}
                      onChange={(e) =>
                        updateSheetB({ deductionNscFdTaxSaving: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">6E. Tuition / HL Prin.</label>
                    <input
                      type="number"
                      value={activeRecord.sheetB.deductionTuitionFeeHousingPrincipal}
                      onChange={(e) =>
                        updateSheetB({
                          deductionTuitionFeeHousingPrincipal: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">7A. Medical 80D</label>
                    <input
                      type="number"
                      value={activeRecord.sheetB.deduction80D}
                      onChange={(e) =>
                        updateSheetB({ deduction80D: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">7B. 80DD</label>
                    <input
                      type="number"
                      value={activeRecord.sheetB.deduction80DD}
                      onChange={(e) =>
                        updateSheetB({ deduction80DD: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">7C. 80DDA</label>
                    <input
                      type="number"
                      value={activeRecord.sheetB.deduction80DDA}
                      onChange={(e) =>
                        updateSheetB({ deduction80DDA: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">7D. 80U / 80DDB</label>
                    <input
                      type="number"
                      value={activeRecord.sheetB.deduction80U80DDB}
                      onChange={(e) =>
                        updateSheetB({ deduction80U80DDB: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">7E. 80TTA (max 10k)</label>
                    <input
                      type="number"
                      value={activeRecord.sheetB.deduction80TTA}
                      onChange={(e) =>
                        updateSheetB({ deduction80TTA: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Editable Print Headers, Footers & Declaration */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Editable Print Labels, Overrides &amp; Declaration
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    स्थान (Place)
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.place}
                    onChange={(e) => updateSheetB({ place: e.target.value })}
                    placeholder="e.g. धार (म.प्र.)"
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    दिनांक (Date)
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.declarationDate}
                    onChange={(e) => updateSheetB({ declarationDate: e.target.value })}
                    placeholder="DD-MM-YYYY"
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    पिता का नाम (Father&apos;s Name)
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.overrides?.fatherName ?? activeEmployee.fatherName}
                    placeholder="e.g. Sh. Moinuddin"
                    onChange={(e) => {
                      const val = e.target.value;
                      updateStore((prev) => ({
                        ...prev,
                        employees: prev.employees.map((emp) =>
                          emp.id === activeEmployee.id
                            ? { ...emp, fatherName: val, updatedAt: Date.now() }
                            : emp
                        ),
                        records: prev.records.map((rec) => {
                          if (rec.employeeId !== activeEmployee.id) return rec;
                          const nextOverrides = { ...(rec.sheetB.overrides || {}) };
                          delete nextOverrides.fatherName;
                          return {
                            ...rec,
                            sheetB: { ...rec.sheetB, overrides: nextOverrides },
                            updatedAt: Date.now(),
                          };
                        }),
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    Designation Override (This FY)
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.overrides?.designation ?? ''}
                    placeholder={activeEmployee.designation}
                    onChange={(e) =>
                      updateSheetBOverrides({
                        designation: e.target.value === '' ? undefined : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    Sheet A Footer Text
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.overrides?.footerLeftA ?? ''}
                    placeholder="Optional left footer text (blank by default)"
                    onChange={(e) =>
                      updateSheetBOverrides({
                        footerLeftA: e.target.value === '' ? undefined : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    Sheet B Footer Text
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.overrides?.footerLeftB ?? ''}
                    placeholder="Optional left footer text (blank by default)"
                    onChange={(e) =>
                      updateSheetBOverrides({
                        footerLeftB: e.target.value === '' ? undefined : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    Page / Serial No Override
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.overrides?.serialNo ?? ''}
                    placeholder={activeEmployee.serialNo}
                    onChange={(e) =>
                      updateSheetBOverrides({
                        serialNo: e.target.value === '' ? undefined : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    Sheet A Period Title Override
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.overrides?.sheetAPeriodTitle ?? ''}
                    placeholder={getDefaultSheetAPeriodTitle(selectedFy)}
                    onChange={(e) =>
                      updateSheetBOverrides({
                        sheetAPeriodTitle: e.target.value === '' ? undefined : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    Sheet B FY Heading Override
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.overrides?.sheetBFyTitle ?? ''}
                    placeholder={getDefaultSheetBFyTitle(selectedFy)}
                    onChange={(e) =>
                      updateSheetBOverrides({
                        sheetBFyTitle: e.target.value === '' ? undefined : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    TDS Mar–Jan Override
                  </label>
                  <input
                    type="number"
                    placeholder={`Auto: ${computedA.tdsMarToJan}`}
                    value={activeRecord.sheetB.tdsMarToJanOverride ?? ''}
                    onChange={(e) =>
                      updateSheetB({
                        tdsMarToJanOverride:
                          e.target.value === '' ? null : Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    TDS Left Column Text
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.overrides?.tdsLabelLeft ?? ''}
                    placeholder={getDefaultSheetBTdsLabels(selectedFy).left}
                    onChange={(e) =>
                      updateSheetBOverrides({
                        tdsLabelLeft: e.target.value === '' ? undefined : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    TDS Right Column Text
                  </label>
                  <input
                    type="text"
                    value={activeRecord.sheetB.overrides?.tdsLabelRight ?? ''}
                    placeholder={getDefaultSheetBTdsLabels(selectedFy).right}
                    onChange={(e) =>
                      updateSheetBOverrides({
                        tdsLabelRight: e.target.value === '' ? undefined : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Calculation Summary & New vs Old Comparison */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Live Calculation Breakdown ({activeRegimeSummary})
              </h3>
              <div className="space-y-2 text-xs tabular-nums">
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-600 dark:text-slate-400">1. Salary Income (Sheet A)</span>
                  <span className="font-bold font-mono">₹{formatIndianComma(computedB.salaryIncome)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-600 dark:text-slate-400">2. Other Income</span>
                  <span className="font-mono">₹{formatIndianComma(computedB.otherIncomeTotal)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-600 dark:text-slate-400">3. Gross Total Income</span>
                  <span className="font-bold font-mono">₹{formatIndianComma(computedB.grossTotalIncome)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-600 dark:text-slate-400">4. Less Deductions (Std Ded etc.)</span>
                  <span className="font-mono text-emerald-600">-₹{formatIndianComma(computedB.deduction4Total)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-600 dark:text-slate-400">6 &amp; 7. Chapter VI-A (80C/80CCD2/80D)</span>
                  <span className="font-mono text-emerald-600">-₹{formatIndianComma(computedB.deduction6Total + computedB.deduction7Total)}</span>
                </div>
                <div className="flex justify-between py-1.5 bg-slate-50 dark:bg-slate-800 px-2 rounded-lg font-bold">
                  <span>8. Taxable Income</span>
                  <span className="font-mono">₹{formatIndianComma(computedB.taxableIncome)}</span>
                </div>

                {/* Slab Breakdown */}
                <div className="pt-2 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-500">Slab-wise Tax</div>
                  {computedB.slabResults.map((s) => (
                    <div key={s.id} className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                      <span>{s.letter}. {s.labelHi} ({s.rateLabel})</span>
                      <span className="font-mono">₹{formatIndianComma(s.taxAmount)}</span>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between py-1 border-t border-slate-100 dark:border-slate-800">
                  <span>Gross Slab Tax</span>
                  <span className="font-mono">₹{formatIndianComma(computedB.grossSlabTax)}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span>Less: Rebate u/s 87A &amp; Marginal Relief</span>
                  <span className="font-mono text-emerald-600">
                    -₹{formatIndianComma(computedB.rebate87A + computedB.marginalRelief)}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span>Health &amp; Education Cess (4%)</span>
                  <span className="font-mono">₹{formatIndianComma(computedB.healthAndEduCess)}</span>
                </div>
                <div className="flex justify-between py-2 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 font-bold text-slate-900 dark:text-white">
                  <span>11. Total Payable Tax</span>
                  <span className="font-mono">₹{formatIndianComma(computedB.totalTaxPayable)}</span>
                </div>
                <div className="flex justify-between py-1 text-slate-600 dark:text-slate-300">
                  <span>Less TDS (Mar–Jan)</span>
                  <span className="font-mono">₹{formatIndianComma(computedB.tdsMarToJan)}</span>
                </div>
                <div className="flex justify-between py-1.5 font-bold text-blue-700 dark:text-blue-400">
                  <span>Pay: Feb Balance / Refund</span>
                  <span className="font-mono">₹{formatIndianComma(computedB.balanceTaxPayableOrRefund)}</span>
                </div>
              </div>
            </div>

            {/* Regime Comparison Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                New Regime vs Old Regime Comparison ({selectedFy})
              </h4>
              <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                <div className={`p-3 rounded-xl border ${activeRecord.sheetB.regime === 'new' ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
                  <div className="text-[11px] text-slate-500">New Regime Tax</div>
                  <div className="text-base font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                    ₹{formatIndianComma(computedBNew.totalTaxPayable)}
                  </div>
                </div>
                <div className={`p-3 rounded-xl border ${activeRecord.sheetB.regime === 'old' ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
                  <div className="text-[11px] text-slate-500">Old Regime Tax</div>
                  <div className="text-base font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                    ₹{formatIndianComma(computedBOld.totalTaxPayable)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== WORKSPACE TAB 3: EXACT PRINT PREVIEW TOOLBAR ==================== */}
      {mainPanel === 'workspace' && workspaceTab === 'preview' && (
        <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'both', label: 'Both Sheets (A + B)' },
                { id: 'a', label: 'Only Sheet A' },
                { id: 'b', label: 'Only Sheet B' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreviewScope(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  previewScope === opt.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400">
              <span>Zoom:</span>
              {[0.7, 0.88, 1].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setPreviewScale(z)}
                  className={`px-2 py-1 rounded text-xs font-mono cursor-pointer ${
                    previewScale === z
                      ? 'bg-slate-900 text-white dark:bg-slate-700'
                      : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  {Math.round(z * 100)}%
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => handlePrintSheets(previewScope)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={handleSaveActiveRecordToEmployeeRecords}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {isSaving ? 'Saving...' : 'Save Record'}
            </button>
          </div>
        </div>
      )}

      {/* Printable A4 Container (Visible on Screen inside Preview Tab, Always Active on Print) */}
      <div
        id="income-tax-print-area"
        className={
          mainPanel === 'workspace' && workspaceTab === 'preview'
            ? 'space-y-6 flex flex-col items-center'
            : 'hidden print:block'
        }
      >
        {(previewScope === 'both' || previewScope === 'a') && (
          <div
            className="apa-print-sheet-wrapper shadow-md border border-slate-300 bg-white"
            style={{
              transform: `scale(${previewScale})`,
              transformOrigin: 'top center',
              marginBottom:
                previewScale < 1 ? `${(previewScale - 1) * 297}mm` : undefined,
            }}
          >
            <div>
              <IncomeTaxSheetA
                employee={activeEmployee}
                financialYear={selectedFy}
                months={activeRecord.months}
                arrears={activeRecord.arrears}
                computed={computedA}
                overrides={activeRecord.sheetB.overrides}
              />
            </div>
          </div>
        )}

        {(previewScope === 'both' || previewScope === 'b') && (
          <div
            className="apa-print-sheet-wrapper shadow-md border border-slate-300 bg-white"
            style={{
              transform: `scale(${previewScale})`,
              transformOrigin: 'top center',
              marginBottom:
                previewScale < 1 ? `${(previewScale - 1) * 297}mm` : undefined,
            }}
          >
            <div>
              <IncomeTaxSheetB
                employee={activeEmployee}
                financialYear={selectedFy}
                inputs={activeRecord.sheetB}
                computed={computedB}
                ruleSet={activeRuleSet}
              />
            </div>
          </div>
        )}
      </div>

      {/* ==================== PANEL 1: EMPLOYEES & DDO MASTER (SEPARATE PANEL) ==================== */}
      {mainPanel === 'employees' && (
        <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Employees &amp; Session-Wise Sheet A + B Records ({store.employees.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage employees, add new staff, edit existing records, and directly Download PDF, Print, or Delete session-wise Sheet A + B records.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => saveStoreToServer(store)}
                  disabled={isSaving}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                    hasUnsavedChanges
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSaving ? 'Saving...' : hasUnsavedChanges ? 'Save Changes' : 'Saved'}
                </button>
                <button
                  type="button"
                  onClick={handleOpenNewEmployee}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Add New Employee
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {store.employees.map((emp) => {
                const isSel = emp.id === activeEmployee.id;
                const empRecords = store.records
                  .filter((r) => r.employeeId === emp.id)
                  .sort((a, b) => b.financialYear.localeCompare(a.financialYear));
                const draftNewFy =
                  newSessionFyByEmp[emp.id] ||
                  availableFys.find((fy) => !empRecords.some((r) => r.financialYear === fy)) ||
                  '2026-27';

                return (
                  <div
                    key={emp.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      isSel
                        ? 'border-blue-300 dark:border-blue-800 bg-blue-50/30 dark:bg-blue-950/15'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60'
                    }`}
                  >
                    {/* Employee Profile Summary Row */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {emp.name}
                          </span>
                          <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {emp.uniqueId || 'No ID'}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Serial #{emp.serialNo}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          {emp.designation}
                          {emp.fatherName ? ` · Father: ${emp.fatherName}` : ''}
                          {' · '}PAN: <span className="font-mono">{emp.panNo || '—'}</span>
                          {' · '}NPS: <span className="font-mono">{emp.npsNo || '—'}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingEmployee(false);
                            setEditingEmployee({ ...emp });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit Profile
                        </button>

                        {confirmDeleteEmployeeId === emp.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteEmployee(emp.id)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEmployeeId(null)}
                              className="px-2 py-1.5 rounded-lg text-xs bg-slate-200 dark:bg-slate-700 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEmployeeId(emp.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            title="Delete Employee"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Session-wise Sheet A + B Records inside Employee Card */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                      <div className="px-3 py-2 bg-slate-100/80 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                          Session-Wise Sheet A + B Records ({empRecords.length})
                        </span>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={draftNewFy}
                            onChange={(e) =>
                              setNewSessionFyByEmp((prev) => ({
                                ...prev,
                                [emp.id]: e.target.value,
                              }))
                            }
                            className="px-2 py-1 rounded text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                          >
                            {Array.from(new Set([...availableFys, '2026-27', '2027-28']))
                              .sort()
                              .map((fy) => (
                                <option key={fy} value={fy}>
                                  FY {fy}
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleOpenRecordInWorkspace(emp.id, draftNewFy, 'sheet-a')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Add / Open Session
                          </button>
                        </div>
                      </div>

                      {empRecords.length === 0 ? (
                        <div className="p-3 text-xs text-slate-500 dark:text-slate-400">
                          No FY sessions saved yet for {emp.name}. Select a session above and click Add / Open Session.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {empRecords.map((rec) => {
                            const recA = computeSheetATotals(rec.months, rec.arrears);
                            const recRules = resolveTaxRuleSetForFy(
                              rec.financialYear,
                              store.customTaxRules
                            );
                            const recB = computeSheetB(recA, rec.sheetB, recRules);
                            const isExportingThis = downloadingRecordId === rec.id;

                            return (
                              <div
                                key={rec.id}
                                className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                              >
                                <div className="flex flex-wrap items-center gap-3 text-xs">
                                  <span className="font-mono font-bold text-slate-900 dark:text-white px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                                    FY {rec.financialYear}
                                  </span>
                                  <span className="font-semibold text-blue-700 dark:text-blue-400">
                                    Sheet A + B
                                  </span>
                                  <span className="text-slate-600 dark:text-slate-400">
                                    {rec.sheetB.regime === 'new' ? 'New Regime' : 'Old Regime'}
                                  </span>
                                  <span className="tabular-nums text-slate-700 dark:text-slate-300">
                                    Gross: <strong>₹{formatIndianComma(recA.grantTotals.totalPayment)}</strong>
                                  </span>
                                  <span className="tabular-nums text-slate-700 dark:text-slate-300">
                                    Payable Tax:{' '}
                                    <strong
                                      className={
                                        recB.totalTaxPayable === 0
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-amber-600 dark:text-amber-400'
                                      }
                                    >
                                      ₹{formatIndianComma(recB.totalTaxPayable)}
                                    </strong>
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenRecordInWorkspace(emp.id, rec.financialYear, 'sheet-a')
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    Edit Record
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handlePrintSessionRecord(emp.id, rec.financialYear, 'both')
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                                  >
                                    <Printer className="w-3 h-3" />
                                    Print
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleDownloadSessionPdf(emp, rec, 'both')}
                                    disabled={isExportingThis}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-60"
                                  >
                                    <Download className="w-3 h-3" />
                                    {isExportingThis ? 'PDF...' : 'Download'}
                                  </button>

                                  {confirmDeleteRecordId === rec.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDeleteYearRecord(emp.id, rec.id, rec.financialYear)
                                        }
                                        className="px-2 py-1 rounded-lg text-xs font-semibold bg-rose-600 text-white cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteRecordId(null)}
                                        className="px-2 py-1 rounded-lg text-xs bg-slate-200 dark:bg-slate-700 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteRecordId(rec.id)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                      title="Delete FY Record"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      Delete
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Common Institution & DDO Defaults */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Institution &amp; DDO Master Defaults
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Auto-filled for newly added staff profiles.
            </p>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  School/Office/Institute Name
                </label>
                <input
                  type="text"
                  value={store.institutionDefaults.schoolName}
                  onChange={(e) =>
                    updateStore((prev) => ({
                      ...prev,
                      institutionDefaults: {
                        ...prev.institutionDefaults,
                        schoolName: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  Payment Authority / DDO
                </label>
                <input
                  type="text"
                  value={store.institutionDefaults.ddoName}
                  onChange={(e) =>
                    updateStore((prev) => ({
                      ...prev,
                      institutionDefaults: {
                        ...prev.institutionDefaults,
                        ddoName: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  Treasury Code
                </label>
                <input
                  type="text"
                  value={store.institutionDefaults.treasuryCode}
                  onChange={(e) =>
                    updateStore((prev) => ({
                      ...prev,
                      institutionDefaults: {
                        ...prev.institutionDefaults,
                        treasuryCode: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  Default Place (स्थान)
                </label>
                <input
                  type="text"
                  value={store.institutionDefaults.defaultPlace}
                  onChange={(e) =>
                    updateStore((prev) => ({
                      ...prev,
                      institutionDefaults: {
                        ...prev.institutionDefaults,
                        defaultPlace: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PANEL 3: TAX REGIME RULES (FUTURE BUDGET) ==================== */}
      {mainPanel === 'rules' && (
        <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Dynamic Tax Regime Rules Engine (Auto-Adapts Sheet B Slabs &amp; 87A)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Any future Financial Year automatically inherits the latest rules, or you can sync/edit slabs here whenever a new Union Budget changes tax slabs or rebates.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newFyInput}
                onChange={(e) => setNewFyInput(e.target.value)}
                placeholder="YYYY-YY (e.g. 2027-28)"
                className="w-32 px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
              />
              <button
                type="button"
                onClick={handleAddFinancialYear}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white cursor-pointer"
              >
                + Use / Add FY
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={ruleEditorFy}
                onChange={(e) => setRuleEditorFy(e.target.value)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
              >
                {Array.from(new Set([...availableFys, newFyInput.trim()]))
                  .filter((x) => /^\d{4}-\d{2}$/.test(x))
                  .sort()
                  .map((fy) => (
                    <option key={fy} value={fy}>
                      FY {fy}
                    </option>
                  ))}
              </select>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setRuleEditorRegime('new')}
                  className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                    ruleEditorRegime === 'new'
                      ? 'bg-white dark:bg-slate-900 text-blue-600'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  New Regime
                </button>
                <button
                  type="button"
                  onClick={() => setRuleEditorRegime('old')}
                  className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                    ruleEditorRegime === 'old'
                      ? 'bg-white dark:bg-slate-900 text-blue-600'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Old Regime
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAiSyncBudgetRules}
                disabled={isSyncingAiRules}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isSyncingAiRules ? 'Syncing Budget Rules...' : `AI Sync Budget Rules (${ruleEditorFy})`}
              </button>
              {BUILTIN_TAX_RULES[ruleEditorFy] && store.customTaxRules[ruleEditorFy] && (
                <button
                  type="button"
                  onClick={() => handleResetFyRulesToBuiltin(ruleEditorFy)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  Reset to Built-in
                </button>
              )}
              <button
                type="button"
                onClick={() => saveStoreToServer(store)}
                disabled={isSaving}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                  hasUnsavedChanges
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving ? 'Saving...' : hasUnsavedChanges ? 'Save Rules' : 'Saved'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">
                Standard Deduction
              </label>
              <input
                type="number"
                value={editingRegimeCfg.standardDeduction}
                onChange={(e) =>
                  updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, {
                    standardDeduction: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">
                87A Max Taxable Income
              </label>
              <input
                type="number"
                value={editingRegimeCfg.section87aMaxIncome}
                onChange={(e) =>
                  updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, {
                    section87aMaxIncome: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">
                87A Max Rebate
              </label>
              <input
                type="number"
                value={editingRegimeCfg.section87aMaxRebate}
                onChange={(e) =>
                  updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, {
                    section87aMaxRebate: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">
                0% Slab Limit
              </label>
              <input
                type="number"
                value={editingRegimeCfg.zeroTaxThresholdDisplay}
                onChange={(e) =>
                  updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, {
                    zeroTaxThresholdDisplay: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">
                Health &amp; Edu Cess %
              </label>
              <input
                type="number"
                value={editingRegimeCfg.cessPercent}
                onChange={(e) =>
                  updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, {
                    cessPercent: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Yellow 87A Note (Hindi)
            </label>
            <input
              type="text"
              value={editingRegimeCfg.marginalReliefNoteHi}
              onChange={(e) =>
                updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, {
                  marginalReliefNoteHi: e.target.value,
                })
              }
              className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Tax Slabs ({editingRegimeCfg.slabs.length} rows)
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextSlabs = [
                    ...editingRegimeCfg.slabs,
                    {
                      id: `custom-${Date.now()}`,
                      labelHi: 'नया स्लैब',
                      rateLabel: '30%',
                      minIncome: 0,
                      maxIncome: null,
                      ratePercent: 30,
                    },
                  ];
                  updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, { slabs: nextSlabs });
                }}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                + Add Slab
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-left">
                    <th className="p-2">Hindi Slab Label</th>
                    <th className="p-2">Rate Label</th>
                    <th className="p-2">Min Income</th>
                    <th className="p-2">Max Income (blank = ∞)</th>
                    <th className="p-2">Rate %</th>
                    <th className="p-2" />
                  </tr>
                </thead>
                <tbody>
                  {editingRegimeCfg.slabs.map((slab, idx) => (
                    <tr key={slab.id} className="border-b border-slate-200 dark:border-slate-800">
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={slab.labelHi}
                          onChange={(e) => {
                            const next = editingRegimeCfg.slabs.map((s, i) =>
                              i === idx ? { ...s, labelHi: e.target.value } : s
                            );
                            updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, { slabs: next });
                          }}
                          className="w-full px-2 py-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={slab.rateLabel}
                          onChange={(e) => {
                            const next = editingRegimeCfg.slabs.map((s, i) =>
                              i === idx ? { ...s, rateLabel: e.target.value } : s
                            );
                            updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, { slabs: next });
                          }}
                          className="w-20 px-2 py-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          value={slab.minIncome}
                          onChange={(e) => {
                            const next = editingRegimeCfg.slabs.map((s, i) =>
                              i === idx ? { ...s, minIncome: Number(e.target.value) || 0 } : s
                            );
                            updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, { slabs: next });
                          }}
                          className="w-28 px-2 py-1 rounded font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          value={slab.maxIncome ?? ''}
                          placeholder="∞"
                          onChange={(e) => {
                            const next = editingRegimeCfg.slabs.map((s, i) =>
                              i === idx
                                ? {
                                    ...s,
                                    maxIncome:
                                      e.target.value === '' ? null : Number(e.target.value) || 0,
                                  }
                                : s
                            );
                            updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, { slabs: next });
                          }}
                          className="w-28 px-2 py-1 rounded font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          value={slab.ratePercent}
                          onChange={(e) => {
                            const next = editingRegimeCfg.slabs.map((s, i) =>
                              i === idx ? { ...s, ratePercent: Number(e.target.value) || 0 } : s
                            );
                            updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, { slabs: next });
                          }}
                          className="w-16 px-2 py-1 rounded font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      </td>
                      <td className="p-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            const next = editingRegimeCfg.slabs.filter((_, i) => i !== idx);
                            updateRuleSetForFy(ruleEditorFy, ruleEditorRegime, { slabs: next });
                          }}
                          className="p-1 text-rose-600 cursor-pointer"
                          title="Remove Slab"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== EMPLOYEE ADD / EDIT MODAL ==================== */}
      <AppModal
        isOpen={Boolean(editingEmployee)}
        onClose={() => {
          setEditingEmployee(null);
          setIsAddingEmployee(false);
        }}
        zIndexClass="z-[9995]"
        maxWidthClass="max-w-2xl"
        plateClassName="p-5 space-y-4 max-h-[88vh] overflow-y-auto thin-glowing-scrollbar"
      >
        {editingEmployee && (
          <>
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isAddingEmployee ? 'Add New Employee / Staff Member' : 'Edit Employee Profile'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingEmployee(null);
                  setIsAddingEmployee(false);
                }}
                className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Employee Name *
                </label>
                <input
                  type="text"
                  value={editingEmployee.name}
                  onChange={(e) =>
                    setEditingEmployee({ ...editingEmployee, name: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Father&apos;s Name (पिता का नाम)
                </label>
                <input
                  type="text"
                  value={editingEmployee.fatherName}
                  onChange={(e) =>
                    setEditingEmployee({ ...editingEmployee, fatherName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Unique ID
                </label>
                <input
                  type="text"
                  value={editingEmployee.uniqueId}
                  onChange={(e) =>
                    setEditingEmployee({ ...editingEmployee, uniqueId: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Designation (Fully Editable)
                </label>
                <input
                  type="text"
                  list="designation-suggestions"
                  value={editingEmployee.designation}
                  onChange={(e) =>
                    setEditingEmployee({ ...editingEmployee, designation: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
                <datalist id="designation-suggestions">
                  {DESIGNATION_SUGGESTIONS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  PAN No
                </label>
                <input
                  type="text"
                  value={editingEmployee.panNo}
                  onChange={(e) =>
                    setEditingEmployee({
                      ...editingEmployee,
                      panNo: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  NPS / PRAN No
                </label>
                <input
                  type="text"
                  value={editingEmployee.npsNo}
                  onChange={(e) =>
                    setEditingEmployee({ ...editingEmployee, npsNo: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  School / Office / Institute Name
                </label>
                <input
                  type="text"
                  value={editingEmployee.schoolName}
                  onChange={(e) =>
                    setEditingEmployee({ ...editingEmployee, schoolName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Payment Authority / DDO
                </label>
                <input
                  type="text"
                  value={editingEmployee.ddoName}
                  onChange={(e) =>
                    setEditingEmployee({ ...editingEmployee, ddoName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Treasury Code
                  </label>
                  <input
                    type="text"
                    value={editingEmployee.treasuryCode}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, treasuryCode: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Serial / Page No
                  </label>
                  <input
                    type="text"
                    value={editingEmployee.serialNo}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, serialNo: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setEditingEmployee(null);
                  setIsAddingEmployee(false);
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSaveEmployeeProfile(editingEmployee)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Save Employee
              </button>
            </div>
          </>
        )}
      </AppModal>

      {isLoadingServer && (
        <div className="no-print text-xs text-slate-500 text-center py-1">
          Syncing Income Tax &amp; APA records...
        </div>
      )}
    </div>
  );
};
