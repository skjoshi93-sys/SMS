import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, Plus, Edit3, Trash2, CheckCircle2, Search, Filter, 
  RotateCcw, Download, Upload, Users, AlertTriangle, 
  BookOpen, Layers, Check, ShieldAlert, PlusCircle
} from 'lucide-react';
import { StudentRegister, Student } from '../types';
import { extractNumericScholarNo } from '../db';
import { AnimatedSearchBox } from './AnimatedSearchBox';
import { useGlobalDelete } from './GlobalDeleteSystem';
import { RegisterManagementVector, EmptyLedgerMagnifierVector } from './EducationalVectors';
import { AppModal } from './AppModal';

interface RegisterConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  registers: StudentRegister[];
  onSaveRegisters: (newRegisters: StudentRegister[]) => void;
  allStudents: Student[];
  initialRegisterId?: string | null;
  initialAddNew?: boolean;
  initialDeleteRegisterId?: string | null;
}

export default function RegisterConfigModal({
  isOpen,
  onClose,
  registers,
  onSaveRegisters,
  allStudents,
  initialRegisterId = null,
  initialAddNew = false,
  initialDeleteRegisterId = null
}: RegisterConfigModalProps) {
  const { requestAnimatedDelete, isItemDeleting } = useGlobalDelete();

  // State for search and filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  
  // State for Edit / Add Form Modal
  const [editingReg, setEditingReg] = useState<StudentRegister | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [formError, setFormError] = useState('');

  // Form fields state
  const [formName, setFormName] = useState('');
  const [formNumber, setFormNumber] = useState<number>(1);
  const [formFrom, setFormFrom] = useState<number>(0);
  const [formTo, setFormTo] = useState<number>(0);
  const [formStatus, setFormStatus] = useState<'active' | 'inactive'>('active');
  const [formDescription, setFormDescription] = useState('');

  // State for Delete confirmation modal
  const [deletingReg, setDeletingReg] = useState<StudentRegister | null>(null);

  // State for Reset Confirmation Modal
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Track if initial open action was handled
  const hasHandledInitial = React.useRef(false);

  // Auto open target register form if passed
  useEffect(() => {
    if (isOpen) {
      if (!hasHandledInitial.current) {
        hasHandledInitial.current = true;
        if (initialDeleteRegisterId) {
          const found = registers.find(r => r.id === initialDeleteRegisterId);
          if (found) {
            setDeletingReg(found);
            setEditingReg(null);
            setIsAddingNew(false);
            return;
          }
        }
        if (initialRegisterId) {
          const found = registers.find(r => r.id === initialRegisterId);
          if (found) {
            handleOpenEdit(found);
            return;
          }
        }
        if (initialAddNew) {
          handleOpenAdd();
        }
      }
    } else {
      hasHandledInitial.current = false;
      setEditingReg(null);
      setIsAddingNew(false);
      setDeletingReg(null);
      setFormError('');
    }
  }, [isOpen, initialRegisterId, initialAddNew, initialDeleteRegisterId]);

  // Helper function to extract numeric scholar number strictly as positive integer
  const getNumericScholarNo = (s: Student): number | null => {
    return extractNumericScholarNo(s.rollNumber || s.generatedTcDetails?.scholarNo || '');
  };

  // Helper function to count students for a register range
  const countStudentsForRegister = (reg: StudentRegister): number => {
    if (reg.status !== 'active' || reg.scholarFrom <= 0 || reg.scholarTo < reg.scholarFrom) return 0;
    return allStudents.filter(s => {
      const num = getNumericScholarNo(s);
      return num !== null && num >= reg.scholarFrom && num <= reg.scholarTo;
    }).length;
  };

  // Helper to count students for arbitrary range preview in form
  const countStudentsForRange = (from: number, to: number): number => {
    if (from <= 0 || to < from) return 0;
    return allStudents.filter(s => {
      const num = getNumericScholarNo(s);
      return num !== null && num >= from && num <= to;
    }).length;
  };

  // Detect range overlaps among active registers
  const overlaps = useMemo(() => {
    const activeRegs = registers.filter(r => r.status === 'active' && r.scholarFrom > 0 && r.scholarTo >= r.scholarFrom);
    const overlappingIds = new Set<string>();
    const messages: string[] = [];

    for (let i = 0; i < activeRegs.length; i++) {
      for (let j = i + 1; j < activeRegs.length; j++) {
        const r1 = activeRegs[i];
        const r2 = activeRegs[j];

        const r1From = r1.scholarFrom;
        const r1To = r1.scholarTo;
        const r2From = r2.scholarFrom;
        const r2To = r2.scholarTo;

        // Check if ranges intersect
        if (Math.max(r1From, r2From) <= Math.min(r1To, r2To)) {
          overlappingIds.add(r1.id);
          overlappingIds.add(r2.id);
          messages.push(`"${r1.name}" (${r1From}-${r1To}) overlaps with "${r2.name}" (${r2From}-${r2To})`);
        }
      }
    }

    return { ids: overlappingIds, messages };
  }, [registers]);

  // Filtered Registers list
  const filteredRegisters = useMemo(() => {
    return registers.filter(reg => {
      const matchesStatus = statusFilter === 'all' || reg.status === statusFilter;
      const q = searchQuery.toLowerCase().trim();
      if (!q) return matchesStatus;

      const matchesQuery = 
        reg.name.toLowerCase().includes(q) ||
        reg.registerNumber.toString().includes(q) ||
        (reg.description && reg.description.toLowerCase().includes(q)) ||
        `${reg.scholarFrom}`.includes(q) ||
        `${reg.scholarTo}`.includes(q);

      return matchesStatus && matchesQuery;
    }).sort((a, b) => a.registerNumber - b.registerNumber);
  }, [registers, searchQuery, statusFilter]);

  // Total statistics
  const totalActive = registers.filter(r => r.status === 'active').length;
  const totalMappedStudents = useMemo(() => {
    return registers.reduce((sum, reg) => sum + countStudentsForRegister(reg), 0);
  }, [registers, allStudents]);

  if (!isOpen) return null;

  // Open Edit Form
  const handleOpenEdit = (reg: StudentRegister) => {
    setEditingReg(reg);
    setIsAddingNew(false);
    setFormName(reg.name);
    setFormNumber(reg.registerNumber);
    setFormFrom(reg.scholarFrom || 0);
    setFormTo(reg.scholarTo || 0);
    setFormStatus(reg.status || 'active');
    setFormDescription(reg.description || '');
    setFormError('');
  };

  // Open Add Form
  const handleOpenAdd = () => {
    const nextNum = registers.length > 0 ? Math.max(...registers.map(r => r.registerNumber || 0)) + 1 : 1;
    setEditingReg(null);
    setIsAddingNew(true);
    setFormName(`Register ${nextNum}`);
    setFormNumber(nextNum);
    setFormFrom(0);
    setFormTo(0);
    setFormStatus('active');
    setFormDescription('');
    setFormError('');
  };

  // Helper to validate form and return updated register list
  const validateAndGetUpdatedList = (): { success: true; updatedList: StudentRegister[] } | { success: false; error: string } => {
    if (!formName.trim()) {
      return { success: false, error: 'Register Name is required.' };
    }

    if (!formNumber || formNumber <= 0) {
      return { success: false, error: 'Register Number must be greater than 0.' };
    }

    // Check duplicate register number
    const duplicateNum = registers.find(r => r.registerNumber === formNumber && (isAddingNew || r.id !== editingReg?.id));
    if (duplicateNum) {
      return { success: false, error: `Register Number ${formNumber} is already assigned to "${duplicateNum.name}".` };
    }

    if (formStatus === 'active') {
      if (formFrom <= 0 || formTo <= 0) {
        return { success: false, error: 'Scholar From and Scholar To numbers must be greater than 0 for an active register.' };
      }
      if (formFrom > formTo) {
        return { success: false, error: 'Scholar From number cannot be greater than Scholar To number.' };
      }

      // Check overlap with other active registers
      const otherActive = registers.filter(r => r.status === 'active' && (isAddingNew || r.id !== editingReg?.id));
      for (const other of otherActive) {
        if (other.scholarFrom > 0 && other.scholarTo >= other.scholarFrom) {
          if (Math.max(formFrom, other.scholarFrom) <= Math.min(formTo, other.scholarTo)) {
            return { success: false, error: `Range (${formFrom}-${formTo}) overlaps with active "${other.name}" (${other.scholarFrom}-${other.scholarTo}).` };
          }
        }
      }
    }

    let updatedList: StudentRegister[];
    if (isAddingNew) {
      const newReg: StudentRegister = {
        id: `reg-${Date.now()}`,
        name: formName.trim(),
        registerNumber: Number(formNumber),
        scholarFrom: Number(formFrom),
        scholarTo: Number(formTo),
        status: formStatus,
        description: formDescription.trim() || undefined,
        createdAt: Date.now()
      };
      updatedList = [...registers, newReg];
    } else if (editingReg) {
      updatedList = registers.map(r => {
        if (r.id === editingReg.id) {
          return {
            ...r,
            name: formName.trim(),
            registerNumber: Number(formNumber),
            scholarFrom: Number(formFrom),
            scholarTo: Number(formTo),
            status: formStatus,
            description: formDescription.trim() || undefined
          };
        }
        return r;
      });
    } else {
      return { success: false, error: 'Invalid state' };
    }

    return { success: true, updatedList };
  };

  // Save Add/Edit Form
  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const res = validateAndGetUpdatedList();
    if (res.success === false) {
      setFormError(res.error);
      return;
    }

    onSaveRegisters(res.updatedList);
    setEditingReg(null);
    setIsAddingNew(false);
  };

  // Save & Add Another
  const handleSaveAndAddAnother = (e: React.MouseEvent) => {
    e.preventDefault();
    setFormError('');

    const res = validateAndGetUpdatedList();
    if (res.success === false) {
      setFormError(res.error);
      return;
    }

    onSaveRegisters(res.updatedList);

    // Calculate next register number and clear form
    const currentList = res.updatedList;
    const nextNum = currentList.length > 0 ? Math.max(...currentList.map(r => r.registerNumber || 0)) + 1 : 1;
    setEditingReg(null);
    setIsAddingNew(true);
    setFormName(`Register ${nextNum}`);
    setFormNumber(nextNum);
    setFormFrom(0);
    setFormTo(0);
    setFormStatus('active');
    setFormDescription('');
  };

  // Toggle status directly from table
  const handleToggleStatus = (reg: StudentRegister) => {
    const nextStatus: 'active' | 'inactive' = reg.status === 'active' ? 'inactive' : 'active';
    const updated = registers.map(r => r.id === reg.id ? { ...r, status: nextStatus } : r);
    onSaveRegisters(updated);
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!deletingReg) return;
    const targetReg = deletingReg;
    const previousRegisters = [...registers];
    const targetEl = document.getElementById(`register-row-${targetReg.id}`);

    setDeletingReg(null);

    await requestAnimatedDelete({
      id: `register_${targetReg.id}`,
      itemName: targetReg.name,
      itemType: 'Register',
      elementRefOrId: targetEl || undefined,
      onExecuteDelete: async () => {
        const updated = registers.filter(r => r.id !== targetReg.id);
        onSaveRegisters(updated);
      },
      onUndo: async () => {
        onSaveRegisters(previousRegisters);
      },
      onPermanentCommit: async () => {
        // Already applied
      }
    });
  };

  // Reset Registers to Defaults
  const handleResetToDefaults = () => {
    const defaults: StudentRegister[] = [
      { id: 'reg-1', name: 'Register 1', registerNumber: 1, scholarFrom: 1, scholarTo: 266, description: 'Scholar Nos. 001 - 266', status: 'active', createdAt: 1700000000000 },
      { id: 'reg-2', name: 'Register 2', registerNumber: 2, scholarFrom: 267, scholarTo: 550, description: 'Scholar Nos. 267 - 550', status: 'active', createdAt: 1700000000001 },
      { id: 'reg-3', name: 'Register 3', registerNumber: 3, scholarFrom: 551, scholarTo: 1210, description: 'Scholar Nos. 551 - 1210', status: 'active', createdAt: 1700000000002 },
      { id: 'reg-4', name: 'Register 4', registerNumber: 4, scholarFrom: 1211, scholarTo: 1871, description: 'Scholar Nos. 1211 - 1871', status: 'active', createdAt: 1700000000003 },
      { id: 'reg-5', name: 'Register 5', registerNumber: 5, scholarFrom: 1872, scholarTo: 2528, description: 'Scholar Nos. 1872 - 2528', status: 'active', createdAt: 1700000000004 },
      { id: 'reg-6', name: 'Register 6', registerNumber: 6, scholarFrom: 2529, scholarTo: 99999, description: 'Scholar Nos. 2529 - Current Running', status: 'active', createdAt: 1700000000005 },
    ];
    onSaveRegisters(defaults);
    setShowResetConfirm(false);
  };

  // Export Ranges to JSON
  const handleExportJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(registers, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute("href", dataStr);
    dlAnchor.setAttribute("download", `student_registers_config_${new Date().toISOString().slice(0,10)}.json`);
    document.body.appendChild(dlAnchor);
    dlAnchor.click();
    dlAnchor.remove();
  };

  // Import Ranges from JSON
  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const validated: StudentRegister[] = parsed.map((item, idx) => ({
            id: item.id || `reg-imp-${idx}-${Date.now()}`,
            name: item.name || `Register ${idx + 1}`,
            registerNumber: Number(item.registerNumber || idx + 1),
            scholarFrom: Number(item.scholarFrom || 0),
            scholarTo: Number(item.scholarTo || 0),
            status: (item.status === 'active' ? 'active' : 'inactive') as 'active' | 'inactive',
            description: item.description || ''
          }));
          onSaveRegisters(validated);
          alert('✅ Register configuration imported successfully!');
        } else {
          alert('❌ Invalid JSON format for register configuration.');
        }
      } catch (err) {
        alert('❌ Error parsing JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <>
      <AppModal
        isOpen={isOpen}
        onClose={onClose}
        zIndexClass="z-[9990]"
        maxWidthClass="max-w-5xl"
        plateClassName="modal-3d flex flex-col overflow-hidden max-h-[88vh]"
      >
        
        {/* Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-white border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3.5">
            <RegisterManagementVector className="w-11 h-11 shrink-0 drop-shadow-sm" />
            <div>
              <h3 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                <span>Configure Register Ranges</span>
                <span className="chip-3d text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider font-black">
                  Inline Manager
                </span>
              </h3>
              <p className="text-xs text-slate-400 font-bold mt-0.5">
                Set scholar number ranges to automatically categorize student ledgers in real-time.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="btn-3d btn-3d-secondary p-2 rounded-xl text-slate-400 hover:text-white"
            title="Close Panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar & Summary Bar */}
        <div className="p-4 sm:p-5 bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200/60 dark:border-slate-800/60 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 shrink-0">
          
          {/* Quick Stats Badges */}
          <div className="flex items-center gap-3 overflow-x-auto pb-1 md:pb-0 scrollbar-none text-xs font-black">
            <div className="chip-3d bg-white dark:bg-slate-800 px-3.5 py-2 rounded-2xl border border-slate-200 dark:border-slate-700/80 flex items-center gap-2 shrink-0">
              <Layers className="w-4 h-4 text-indigo-500" />
              <span className="text-slate-500 dark:text-slate-400">Total Ledgers:</span>
              <span className="text-slate-900 dark:text-white font-black">{registers.length}</span>
            </div>

            <div className="chip-3d bg-white dark:bg-slate-800 px-3.5 py-2 rounded-2xl border border-slate-200 dark:border-slate-700/80 flex items-center gap-2 shrink-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span className="text-slate-500 dark:text-slate-400">Active:</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-black">{totalActive}</span>
            </div>

            <div className="chip-3d bg-white dark:bg-slate-800 px-3.5 py-2 rounded-2xl border border-slate-200 dark:border-slate-700/80 flex items-center gap-2 shrink-0">
              <Users className="w-4 h-4 text-amber-500" />
              <span className="text-slate-500 dark:text-slate-400">Mapped Students:</span>
              <span className="text-amber-700 dark:text-amber-400 font-black">{totalMappedStudents}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleOpenAdd}
              className="btn-3d btn-3d-success px-4 py-2 text-white text-xs font-black rounded-xl flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
            >
              <Plus className="w-4 h-4" />
              <span>Add Register</span>
            </button>

            <button
              onClick={handleExportJSON}
              className="btn-3d btn-3d-secondary px-3 py-2 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl flex items-center gap-1.5"
              title="Export Register Ranges Config"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>

            <label
              className="btn-3d btn-3d-secondary px-3 py-2 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              title="Import Register Ranges Config JSON"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Import</span>
              <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
            </label>

            <button
              onClick={() => setShowResetConfirm(true)}
              className="btn-3d btn-3d-danger px-3 py-2 text-white text-xs font-bold rounded-xl flex items-center gap-1.5"
              title="Reset Registers to Default"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>

        {/* Warnings Banner for Range Overlaps */}
        {overlaps.messages.length > 0 && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 p-4 shrink-0 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-extrabold text-amber-900 dark:text-amber-200">
                ⚠️ Range Overlap Detected in Register Configurations:
              </p>
              <ul className="list-disc list-inside text-amber-800 dark:text-amber-300 space-y-0.5 font-medium">
                {overlaps.messages.map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
              <p className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold italic pt-0.5">
                Overlapping ranges cause students to match multiple registers. Please edit ranges so each scholar number belongs to only one active register.
              </p>
            </div>
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row items-center gap-3 shrink-0">
          <AnimatedSearchBox
            className="flex-1 w-full"
            hindiTranslit
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            placeholder="Search register name, number, scholar range..."
            size="md"
          />

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl text-xs font-extrabold border border-slate-200 dark:border-slate-700 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg transition-all ${
                  statusFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                All ({registers.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg transition-all ${
                  statusFilter === 'active'
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Active ({totalActive})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('inactive')}
                className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg transition-all ${
                  statusFilter === 'inactive'
                    ? 'bg-slate-700 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Inactive ({registers.length - totalActive})
              </button>
            </div>
          </div>
        </div>

        {/* Data Table Area */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {filteredRegisters.length === 0 ? (
            <div className="p-12 text-center bg-slate-50 dark:bg-slate-900/40 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 space-y-3">
              <EmptyLedgerMagnifierVector className="w-12 h-12 mx-auto" />
              <p className="text-sm font-extrabold text-slate-600 dark:text-slate-300">
                No registers match your search or filter.
              </p>
              <button
                onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-extrabold"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="w-full flex flex-col overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
              <table className="w-full text-left text-xs border-collapse border border-slate-300 dark:border-slate-700">
                <thead>
                  <tr className="bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-black uppercase text-[10px] tracking-wider">
                    <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Register #</th>
                    <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Register Name</th>
                    <th className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">Scholar Range</th>
                    <th className="py-3.5 px-4 text-center border border-slate-300 dark:border-slate-700">Total Students</th>
                    <th className="py-3.5 px-4 text-center border border-slate-300 dark:border-slate-700">Status</th>
                    <th className="py-3.5 px-4 text-right border border-slate-300 dark:border-slate-700">Actions</th>
                  </tr>
                </thead>
                <tbody className="font-medium">
                  {filteredRegisters.map((reg) => {
                    const studentCount = countStudentsForRegister(reg);
                    const isConfigured = reg.scholarFrom > 0 && reg.scholarTo >= reg.scholarFrom;
                    const isActive = reg.status === 'active' && isConfigured;
                    const hasOverlap = overlaps.ids.has(reg.id);

                    return (
                      <tr 
                        key={reg.id} 
                        id={`register-row-${reg.id}`}
                        data-delete-id={`register_${reg.id}`}
                        className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                          hasOverlap ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''
                        } ${isItemDeleting(`register_${reg.id}`) ? 'opacity-40 pointer-events-none' : ''}`}
                      >
                        {/* Register # */}
                        <td className="py-3.5 px-4 font-black text-slate-900 dark:text-white whitespace-nowrap border border-slate-300 dark:border-slate-700">
                          <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 font-mono text-xs">
                            {reg.registerNumber}
                          </span>
                        </td>

                        {/* Name & Description */}
                        <td className="py-3.5 px-4 border border-slate-300 dark:border-slate-700">
                          <div className="font-extrabold text-slate-900 dark:text-white text-xs">
                            {reg.name}
                          </div>
                          {reg.description && (
                            <div className="text-[11px] text-slate-400 font-normal truncate max-w-xs mt-0.5">
                              {reg.description}
                            </div>
                          )}
                        </td>

                        {/* Scholar Range */}
                        <td className="py-3.5 px-4 font-mono font-bold whitespace-nowrap border border-slate-300 dark:border-slate-700">
                          {isConfigured ? (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs">
                              {String(reg.scholarFrom).padStart(3, '0')} – {reg.scholarTo >= 99999 ? 'Running' : String(reg.scholarTo).padStart(3, '0')}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-400 text-[11px] italic">
                              Not Configured
                            </span>
                          )}
                        </td>

                        {/* Total Students */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap border border-slate-300 dark:border-slate-700">
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-extrabold text-xs">
                              <Users className="w-3 h-3 text-emerald-500" />
                              {studentCount} Students
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px]">0 Students</span>
                          )}
                        </td>

                        {/* Status Toggle */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap border border-slate-300 dark:border-slate-700">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(reg)}
                            className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                              isActive
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                            }`}
                            title="Click to toggle Active/Inactive"
                          >
                            {isActive ? '● Active' : '○ Inactive'}
                          </button>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap border border-slate-300 dark:border-slate-700">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenEdit(reg)}
                              className="p-2 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition-all cursor-pointer"
                              title="Edit Register Configuration"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeletingReg(reg)}
                              className="p-2 bg-slate-100 hover:bg-red-50 hover:text-red-700 dark:bg-slate-800 dark:hover:bg-red-950/40 text-slate-600 dark:text-slate-300 rounded-xl transition-all cursor-pointer"
                              title="Delete Register"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <p className="text-xs text-slate-500 font-medium hidden sm:block">
            ⚡ Changes save instantly and trigger live student categorization across the system.
          </p>
          <button
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl text-xs font-extrabold cursor-pointer transition-all ml-auto"
          >
            Done
          </button>
        </div>

      </AppModal>

      {/* Add / Edit Register Form Modal */}
      <AppModal
        isOpen={Boolean(editingReg || isAddingNew)}
        onClose={() => { setEditingReg(null); setIsAddingNew(false); }}
        zIndexClass="z-[9992]"
        maxWidthClass="max-w-lg"
        plateClassName="p-6 space-y-5"
      >
            
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <span>{isAddingNew ? '➕ Add New Register Range' : '✏️ Edit Register Range'}</span>
              </h4>
              <button
                onClick={() => { setEditingReg(null); setIsAddingNew(false); }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl text-xs text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveForm} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Reg No. #
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formNumber}
                    onChange={(e) => setFormNumber(parseInt(e.target.value, 10) || 1)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
                  />
                </div>

                <div className="col-span-2 space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Register Name
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    required
                    placeholder="e.g. Register 1"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold"
                  />
                </div>
              </div>

              {/* Scholar From & Scholar To */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700/80">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                    Scholar No. From
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formFrom}
                    onChange={(e) => setFormFrom(parseInt(e.target.value, 10) || 0)}
                    placeholder="e.g. 1"
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                      Scholar No. To
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400">
                      <input
                        type="checkbox"
                        checked={formTo >= 99999}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setFormTo(99999);
                          } else {
                            setFormTo(formFrom > 0 ? formFrom + 250 : 2528);
                          }
                        }}
                        className="accent-emerald-600"
                      />
                      <span>Current Running</span>
                    </label>
                  </div>
                  {formTo >= 99999 ? (
                    <div className="px-3 py-2 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                      <span>Current Running</span>
                      <span className="text-[10px] bg-emerald-200 dark:bg-emerald-900 px-1.5 py-0.5 rounded font-extrabold">99999 (Auto)</span>
                    </div>
                  ) : (
                    <input
                      type="number"
                      min="0"
                      value={formTo}
                      onChange={(e) => setFormTo(parseInt(e.target.value, 10) || 0)}
                      placeholder="e.g. 266"
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
                    />
                  )}
                </div>

                {/* Live Preview Count */}
                <div className="col-span-2 text-center pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
                    ⚡ Matches {countStudentsForRange(formFrom, formTo)} existing students in database
                  </span>
                </div>
              </div>

              {/* Status Selector */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">Status</label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    <input
                      type="radio"
                      name="status"
                      checked={formStatus === 'active'}
                      onChange={() => setFormStatus('active')}
                      className="accent-emerald-600"
                    />
                    <span>Active Ledger</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    <input
                      type="radio"
                      name="status"
                      checked={formStatus === 'inactive'}
                      onChange={() => setFormStatus('inactive')}
                      className="accent-slate-500"
                    />
                    <span>Inactive (Disabled)</span>
                  </label>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">Description / Notes</label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="e.g. Scholar range for Primary classes"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium"
                />
              </div>

              <div className="flex items-center justify-end gap-2 sm:gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex-wrap">
                <button
                  type="button"
                  onClick={() => { setEditingReg(null); setIsAddingNew(false); }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveAndAddAnother}
                  className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 text-xs font-extrabold rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Save & Add Another</span>
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl shadow-sm shadow-emerald-500/20 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>

      </AppModal>

      {/* Delete Confirmation Safety Modal */}
      <AppModal
        isOpen={Boolean(deletingReg)}
        onClose={() => setDeletingReg(null)}
        zIndexClass="z-[9994]"
        maxWidthClass="max-w-md"
        plateClassName="p-6 space-y-4 text-center"
      >
        {deletingReg && (
          <>
            
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>

            <h4 className="text-base font-black text-slate-900 dark:text-white">
              Delete Register Configuration?
            </h4>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
              Are you sure you want to delete <strong className="text-slate-900 dark:text-white">"{deletingReg.name}"</strong>?
            </p>

            {countStudentsForRegister(deletingReg) > 0 ? (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl text-xs text-red-800 dark:text-red-300 text-left font-semibold space-y-1">
                <p className="font-extrabold text-red-700 dark:text-red-400">⛔ Cannot Delete Register</p>
                <p>This register contains <strong>{countStudentsForRegister(deletingReg)} student records</strong> and cannot be deleted until all students are reassigned.</p>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                This action will permanently delete this register configuration range.
              </p>
            )}

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingReg(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-extrabold rounded-xl"
              >
                {countStudentsForRegister(deletingReg) > 0 ? 'Close' : 'Cancel'}
              </button>
              {countStudentsForRegister(deletingReg) === 0 && (
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold rounded-xl shadow-sm shadow-red-500/20"
                >
                  Yes, Delete Register
                </button>
              )}
            </div>

          </>
        )}
      </AppModal>

      {/* Reset Confirmation Modal */}
      <AppModal
        isOpen={showResetConfirm}
        onClose={() => setShowResetConfirm(false)}
        zIndexClass="z-[9994]"
        maxWidthClass="max-w-md"
        plateClassName="p-6 space-y-4 text-center"
      >
            
            <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <RotateCcw className="w-6 h-6" />
            </div>

            <h4 className="text-base font-black text-slate-900 dark:text-white">
              Reset Registers to Default?
            </h4>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
              This will reset all register configurations back to the 5 default registers (Register 1: Scholar Nos. 001 - 266, Registers 2-5 unconfigured).
            </p>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-extrabold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetToDefaults}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold rounded-xl shadow-sm shadow-amber-500/20"
              >
                Reset Registers
              </button>
            </div>

      </AppModal>
    </>
  );
}
