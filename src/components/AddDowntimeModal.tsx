'use client';

import React, { useState } from 'react';
import { X, AlertTriangle, Cpu, Tag, Plus, Check } from 'lucide-react';
import MachineSelectModal from './MachineSelectModal';

interface Machine {
  id: string;
  code: string;
  name: string;
  criticality: string;
  liveStatus: string;
  section?: { code: string; name: string };
}

interface FaultNature {
  id: string;
  code: string;
  name: string;
}

interface Department {
  id: string;
  code: string;
  name: string;
}

interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
}

interface AddDowntimeModalProps {
  isOpen: boolean;
  onClose: () => void;
  machines: Machine[];
  departments: Department[];
  faultNatures: FaultNature[];
  employees: Employee[];
  siteId: string;
  onDowntimeAdded: () => void;
}

export default function AddDowntimeModal({
  isOpen,
  onClose,
  machines,
  departments,
  faultNatures,
  employees,
  siteId,
  onDowntimeAdded,
}: AddDowntimeModalProps) {
  const [selectedMachineIds, setSelectedMachineIds] = useState<string[]>([]);
  const [isMachineModalOpen, setIsMachineModalOpen] = useState(false);

  const [departmentId, setDepartmentId] = useState(departments[0]?.id || '');
  const [faultNatureId, setFaultNatureId] = useState(faultNatures[0]?.id || '');
  const [typeOfFault, setTypeOfFault] = useState<'MAN' | 'MACHINE' | 'MATERIAL' | 'METHOD'>('MACHINE');
  const [isPlanned, setIsPlanned] = useState(false);
  const [severity, setSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [reportedById, setReportedById] = useState(employees[0]?.id || '');

  const [labels, setLabels] = useState<string[]>(['Breakdown']);
  const [newTagInput, setNewTagInput] = useState('');
  const [remarks, setRemarks] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAddTag = () => {
    if (newTagInput.trim() && !labels.includes(newTagInput.trim())) {
      setLabels([...labels, newTagInput.trim()]);
      setNewTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setLabels(labels.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedMachineIds.length === 0) {
      setError('Please select at least one machine experiencing downtime.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`/api/v1/sites/${siteId}/maintenance/downtime-events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          machineIds: selectedMachineIds,
          departmentId: departmentId || undefined,
          faultNatureId: faultNatureId || undefined,
          typeOfFault,
          isPlanned,
          severity,
          reportedById: reportedById || undefined,
          labels,
          remarks,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to log downtime event');
      }

      onDowntimeAdded();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const selectedMachinesInfo = machines.filter((m) => selectedMachineIds.includes(m.id));

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
        <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl shadow-2xl my-8 animate-in fade-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 bg-slate-50 rounded-t-2xl">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-600">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">Log Downtime Breakdown Event</h2>
                <p className="text-xs text-slate-500">Record operational stoppage, set machine status to DOWN</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            {error && (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-sm flex items-center space-x-2">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Spec 1.1: Multi-select machine trigger button */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Target Machines <span className="text-rose-500">*</span>
              </label>

              <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-50 border border-slate-300 rounded-xl min-h-[52px]">
                {selectedMachinesInfo.length > 0 ? (
                  selectedMachinesInfo.map((m) => (
                    <span
                      key={m.id}
                      className="inline-flex items-center space-x-1.5 px-3 py-1 bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold rounded-lg"
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      <span>{m.code}</span>
                      <button
                        type="button"
                        onClick={() => setSelectedMachineIds(selectedMachineIds.filter((id) => id !== m.id))}
                        className="hover:text-rose-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400 italic">No machines selected</span>
                )}

                <button
                  type="button"
                  onClick={() => setIsMachineModalOpen(true)}
                  className="ml-auto px-4 py-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold rounded-lg flex items-center space-x-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {selectedMachineIds.length > 0
                      ? `Select More (${selectedMachineIds.length})`
                      : 'Choose Machines'}
                  </span>
                </button>
              </div>
            </div>

            {/* 4M Fault Type & Planned Radio Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* 4M Radio Options */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  4M Category Type
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['MAN', 'MACHINE', 'MATERIAL', 'METHOD'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setTypeOfFault(type)}
                      className={`py-2 px-1 text-center text-xs font-bold rounded-xl border transition-all ${
                        typeOfFault === type
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              {/* Planned vs Unplanned Radio */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Event Category
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setIsPlanned(false)}
                    className={`py-2 px-3 text-xs font-bold rounded-xl border flex items-center justify-center space-x-2 transition-all ${
                      !isPlanned
                        ? 'bg-rose-50 text-rose-700 border-rose-300 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span>Unplanned Breakdown</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPlanned(true)}
                    className={`py-2 px-3 text-xs font-bold rounded-xl border flex items-center justify-center space-x-2 transition-all ${
                      isPlanned
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span>Planned Maintenance</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Department & Fault Nature */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Reporting Department
                </label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Fault Nature Category
                </label>
                <select
                  value={faultNatureId}
                  onChange={(e) => setFaultNatureId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                >
                  {faultNatures.map((fn) => (
                    <option key={fn.id} value={fn.id}>
                      {fn.name} ({fn.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Severity Radio Buttons & Reported By */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Severity Level
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverity(sev)}
                      className={`py-2 px-1 text-center text-xs font-bold rounded-xl border transition-all ${
                        severity === sev
                          ? sev === 'CRITICAL'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : sev === 'HIGH'
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Reported By Staff
                </label>
                <select
                  value={reportedById}
                  onChange={(e) => setReportedById(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.firstName} {emp.lastName} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Multi-chip Tags */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Event Labels &amp; Tags (Multi-chip)
              </label>
              <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-50 border border-slate-300 rounded-xl">
                {labels.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-white text-slate-800 text-xs font-semibold rounded-lg border border-slate-300 shadow-2xs"
                  >
                    <Tag className="w-3 h-3 text-blue-600" />
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="hover:text-rose-600 ml-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <div className="flex items-center space-x-1">
                  <input
                    type="text"
                    placeholder="Add tag..."
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    className="bg-transparent text-xs text-slate-800 placeholder-slate-400 focus:outline-none px-2 py-1"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="p-1 bg-slate-200 hover:bg-slate-300 rounded text-slate-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Remarks */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Breakdown Description &amp; Remarks
              </label>
              <textarea
                rows={3}
                placeholder="Describe breakdown symptoms, initial observation, root cause..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* Submit Footer */}
            <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center space-x-2"
              >
                {loading ? (
                  <span>Logging Event...</span>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Log Breakdown Event</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Machine Select Sub-Modal */}
      <MachineSelectModal
        isOpen={isMachineModalOpen}
        onClose={() => setIsMachineModalOpen(false)}
        machines={machines}
        selectedMachineIds={selectedMachineIds}
        onSelectMachines={(ids) => setSelectedMachineIds(ids)}
      />
    </>
  );
}
