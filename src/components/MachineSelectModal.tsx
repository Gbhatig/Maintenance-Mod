'use client';

import React, { useState } from 'react';
import { X, Search, CheckSquare, Square, Layers } from 'lucide-react';

interface Machine {
  id: string;
  code: string;
  name: string;
  criticality: string;
  liveStatus: string;
  section?: { code: string; name: string };
}

interface MachineSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  machines: Machine[];
  selectedMachineIds: string[];
  onSelectMachines: (ids: string[]) => void;
}

export default function MachineSelectModal({
  isOpen,
  onClose,
  machines,
  selectedMachineIds,
  onSelectMachines,
}: MachineSelectModalProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSection, setSelectedSection] = useState<string>('ALL');

  if (!isOpen) return null;

  const sections = Array.from(new Set(machines.map((m) => m.section?.code).filter(Boolean)));

  const filteredMachines = machines.filter((m) => {
    const matchesSearch =
      m.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSection = selectedSection === 'ALL' || m.section?.code === selectedSection;
    return matchesSearch && matchesSection;
  });

  const handleToggleMachine = (id: string) => {
    if (selectedMachineIds.includes(id)) {
      onSelectMachines(selectedMachineIds.filter((mId) => mId !== id));
    } else {
      onSelectMachines([...selectedMachineIds, id]);
    }
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = filteredMachines.map((m) => m.id);
    const combined = Array.from(new Set([...selectedMachineIds, ...filteredIds]));
    onSelectMachines(combined);
  };

  const handleRemoveAll = () => {
    onSelectMachines([]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 rounded-t-2xl">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-blue-50 border border-blue-200 rounded-xl text-blue-600">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Select Target Machines</h3>
              <p className="text-xs text-slate-500">Choose one or more machines for downtime logging</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls & Badge */}
        <div className="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search machine code or name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center space-x-2 w-full sm:w-auto">
              <span className="px-3 py-1 bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold rounded-full">
                {selectedMachineIds.length} Selected
              </span>
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={handleRemoveAll}
                className="px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors"
              >
                Remove All
              </button>
            </div>
          </div>

          {/* Section Filter Pills */}
          <div className="flex items-center space-x-2 overflow-x-auto pb-1 text-xs">
            <button
              onClick={() => setSelectedSection('ALL')}
              className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                selectedSection === 'ALL'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200'
              }`}
            >
              All Sections
            </button>
            {sections.map((sec) => (
              <button
                key={sec}
                onClick={() => setSelectedSection(sec as string)}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                  selectedSection === sec
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200'
                }`}
              >
                {sec}
              </button>
            ))}
          </div>
        </div>

        {/* Machine List Grid */}
        <div className="px-6 pb-6 overflow-y-auto flex-1 space-y-2 max-h-80">
          {filteredMachines.map((m) => {
            const isSelected = selectedMachineIds.includes(m.id);
            return (
              <div
                key={m.id}
                onClick={() => handleToggleMachine(m.id)}
                className={`flex items-center justify-between p-3.5 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50/80 border-blue-400 text-slate-900 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <div className="text-blue-600">
                    {isSelected ? (
                      <CheckSquare className="w-5 h-5 fill-blue-100" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-sm text-slate-900">{m.code}</span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          m.criticality === 'A'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : m.criticality === 'B'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        Class-{m.criticality}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">{m.name}</p>
                  </div>
                </div>

                <div className="flex items-center space-x-3 text-xs">
                  <span className="text-slate-500">{m.section?.name}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      m.liveStatus === 'RUNNING'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {m.liveStatus}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-md transition-all"
          >
            Confirm Selection ({selectedMachineIds.length})
          </button>
        </div>
      </div>
    </div>
  );
}
