'use client';

import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  Pencil,
  X,
  Check,
  RotateCcw,
  Users,
  Shield,
  Briefcase,
  Mail,
  Hash,
  Building,
  ChevronRight,
} from 'lucide-react';
import { useCurrentUser } from '@/context/UserContext';

const PRESET_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'PLANT_MANAGER',
  'INVENTORY_HEAD',
  'PRODUCTION_ENGINEER',
  'QUALITY_INSPECTOR',
  'MAINTENANCE_LEAD',
  'OPERATOR',
];

export default function UserProfile() {
  const { currentUser, updateUser, resetUser } = useCurrentUser();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'edit' | 'switch'>('edit');

  // Form states for manual editing
  const [formName, setFormName] = useState(currentUser.name);
  const [formRole, setFormRole] = useState(currentUser.role);
  const [formEmail, setFormEmail] = useState(currentUser.email || '');
  const [formEmpCode, setFormEmpCode] = useState(currentUser.empCode || '');
  const [formDepartment, setFormDepartment] = useState(currentUser.department || '');

  // Employee list for switching
  const [employees, setEmployees] = useState<any[]>([]);
  const [iamUsers, setIamUsers] = useState<any[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [searchEmployeeQuery, setSearchEmployeeQuery] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Sync state whenever modal opens
  useEffect(() => {
    if (isModalOpen) {
      setFormName(currentUser.name);
      setFormRole(currentUser.role);
      setFormEmail(currentUser.email || '');
      setFormEmpCode(currentUser.empCode || '');
      setFormDepartment(currentUser.department || '');
      setSaveSuccess(false);

      // Load active employees & IAM grants
      setLoadingEmployees(true);
      Promise.all([
        fetch('/api/v1/employees').then((res) => res.json()),
        fetch('/api/v1/iam/employees').then((res) => res.json()).catch(() => ({ data: [] })),
      ])
        .then(([empJson, iamJson]) => {
          setEmployees(empJson.data || []);
          setIamUsers(iamJson.data || []);
        })
        .catch((err) => console.error('Failed to load employees:', err))
        .finally(() => setLoadingEmployees(false));
    }
  }, [isModalOpen, currentUser]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    updateUser({
      name: formName.trim(),
      role: formRole.trim() || 'SUPER_ADMIN',
      email: formEmail.trim(),
      empCode: formEmpCode.trim(),
      department: formDepartment.trim(),
    });

    setSaveSuccess(true);
    setTimeout(() => {
      setIsModalOpen(false);
      setSaveSuccess(false);
    }, 600);
  };

  const handleReset = () => {
    resetUser();
    setFormName('Admin');
    setFormRole('Admin');
    setFormEmail('admin@tgs-invent.com');
    setFormEmpCode('EMP-0002');
    setFormDepartment('Administration');
    setSaveSuccess(true);
    setTimeout(() => {
      setIsModalOpen(false);
      setSaveSuccess(false);
    }, 600);
  };

  const handleSelectEmployee = (emp: any) => {
    const iamMatch = iamUsers.find(
      (u) => u.employeeId === emp.id || (emp.emp_code && u.employeeCode === emp.emp_code)
    );
    const grantsMap: Record<string, any> = {};
    if (iamMatch?.permissionGrants) {
      for (const g of iamMatch.permissionGrants) {
        grantsMap[g.moduleKey] = {
          canAccess: g.canAccess,
          canRead: g.canRead,
          canWrite: g.canWrite,
          canDelete: g.canDelete,
          canApprovePO: g.canApprovePO,
          canPostStockMovement: g.canPostStockMovement,
          canExecuteCuttingPlan: g.canExecuteCuttingPlan,
          canRunMaterialConversion: g.canRunMaterialConversion,
          canProcessVendorReturn: g.canProcessVendorReturn,
          canBulkCsvImportExport: g.canBulkCsvImportExport,
        };
      }
    }

    updateUser({
      name: emp.name,
      role: iamMatch?.roleTemplate?.name || emp.role?.name || 'OPERATOR',
      email: emp.email || '',
      empCode: emp.emp_code || iamMatch?.employeeCode || '',
      department: emp.department?.name || iamMatch?.department || '',
      employeeUserId: iamMatch?.id,
      roleTemplateCode: iamMatch?.roleTemplate?.code,
      permissionGrants: iamMatch ? grantsMap : undefined,
    });

    setSaveSuccess(true);
    setTimeout(() => {
      setIsModalOpen(false);
      setSaveSuccess(false);
    }, 500);
  };

  const filteredEmployees = employees.filter((emp) => {
    const q = searchEmployeeQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      emp.name.toLowerCase().includes(q) ||
      (emp.emp_code && emp.emp_code.toLowerCase().includes(q)) ||
      (emp.department?.name && emp.department.name.toLowerCase().includes(q)) ||
      (emp.role?.name && emp.role.name.toLowerCase().includes(q))
    );
  });

  return (
    <>
      {/* Header User Profile Badge (Exact visual match from screenshot, now fully clickable and editable) */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="flex items-center space-x-2 bg-blue-900/50 hover:bg-blue-900/80 active:bg-blue-950 px-2.5 py-1 rounded-[4px] cursor-pointer transition-all border border-transparent hover:border-blue-400/40 select-none group text-white text-left"
        title="Click to edit user name or change role"
      >
        <UserCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
        <span className="font-semibold text-xs leading-none tracking-normal truncate max-w-[140px]">
          {currentUser.name}
        </span>
        <span className="text-[10px] bg-blue-400/30 px-1.5 py-0.5 rounded text-blue-200 font-mono font-bold tracking-wide flex-shrink-0 uppercase">
          {currentUser.role}
        </span>
        <Pencil className="w-3 h-3 text-blue-300 opacity-60 group-hover:opacity-100 transition-opacity flex-shrink-0" />
      </button>

      {/* Edit User Profile Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-[#2E3A87] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center border border-white/20">
                  <UserCheck className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Active User Profile</h3>
                  <p className="text-xs text-blue-200">
                    Edit user name, role badge, or switch active operator
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-white/70 hover:text-white p-1 rounded hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('edit')}
                className={`flex-1 py-3 px-4 flex items-center justify-center gap-2 border-b-2 transition-colors ${
                  activeTab === 'edit'
                    ? 'border-blue-600 text-blue-600 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Profile Details</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('switch')}
                className={`flex-1 py-3 px-4 flex items-center justify-center gap-2 border-b-2 transition-colors ${
                  activeTab === 'switch'
                    ? 'border-blue-600 text-blue-600 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Switch Employee ({employees.length})</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6">
              {saveSuccess && (
                <div className="mb-4 bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-medium px-3.5 py-2.5 rounded-lg flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>User profile updated successfully!</span>
                </div>
              )}

              {activeTab === 'edit' ? (
                /* Manual Edit Form */
                <form onSubmit={handleSave} className="space-y-4">
                  {/* Full Name */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      User Full Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        placeholder="e.g. Admin"
                        required
                        className="w-full h-9 pl-9 pr-3 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-slate-800 font-semibold"
                      />
                      <UserCheck className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                    </div>
                  </div>

                  {/* Role / Access Level */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Role / Badge Label <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={formRole}
                        onChange={(e) => setFormRole(e.target.value)}
                        placeholder="e.g. SUPER_ADMIN, PLANT_MANAGER"
                        required
                        className="w-full h-9 pl-9 pr-3 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-slate-800 font-mono font-semibold uppercase"
                      />
                      <Shield className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                    </div>

                    {/* Quick Preset Buttons */}
                    <div className="flex flex-wrap gap-1 mt-2">
                      {PRESET_ROLES.map((role) => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setFormRole(role)}
                          className={`text-[10px] px-2 py-0.5 rounded font-mono font-medium transition-colors ${
                            formRole === role
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {/* Employee Code */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Employee Code
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={formEmpCode}
                          onChange={(e) => setFormEmpCode(e.target.value)}
                          placeholder="EMP-0001"
                          className="w-full h-9 pl-8 pr-3 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 outline-none text-slate-800 font-mono"
                        />
                        <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                      </div>
                    </div>

                    {/* Department */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Department
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={formDepartment}
                          onChange={(e) => setFormDepartment(e.target.value)}
                          placeholder="Administration"
                          className="w-full h-9 pl-8 pr-3 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 outline-none text-slate-800"
                        />
                        <Building className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                      </div>
                    </div>
                  </div>

                  {/* Email */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        placeholder="admin@tgs-invent.com"
                        className="w-full h-9 pl-8 pr-3 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 outline-none text-slate-800"
                      />
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="px-3 py-2 text-xs text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded flex items-center gap-1.5 transition-colors"
                      title="Reset to default (Admin)"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                      <span>Reset to Default</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsModalOpen(false)}
                        className="px-4 py-2 border border-slate-300 text-slate-700 rounded text-xs font-semibold hover:bg-slate-50 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-bold shadow transition-colors flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Changes</span>
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                /* Switch to Registered Employee */
                <div className="space-y-3">
                  <div className="relative">
                    <input
                      type="text"
                      value={searchEmployeeQuery}
                      onChange={(e) => setSearchEmployeeQuery(e.target.value)}
                      placeholder="Search employees by name, code, role, department..."
                      className="w-full h-9 pl-8 pr-3 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                    <Users className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>

                  <div className="max-h-[260px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {loadingEmployees ? (
                      <div className="py-8 text-center text-xs text-slate-400">Loading employees...</div>
                    ) : filteredEmployees.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">No employees found.</div>
                    ) : (
                      filteredEmployees.map((emp) => {
                        const isCurrent = currentUser.name.toLowerCase() === emp.name.toLowerCase();
                        return (
                          <div
                            key={emp.id}
                            onClick={() => handleSelectEmployee(emp)}
                            className={`px-3.5 py-2.5 flex items-center justify-between hover:bg-blue-50/60 cursor-pointer transition-colors ${
                              isCurrent ? 'bg-blue-50/80 border-l-4 border-blue-600' : ''
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-xs text-slate-600 border border-slate-200 uppercase">
                                {emp.name.slice(0, 2)}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-xs text-slate-900">{emp.name}</span>
                                  {isCurrent && (
                                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.2 rounded">
                                      ACTIVE
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 flex items-center gap-2">
                                  <span className="font-mono">{emp.emp_code}</span>
                                  <span>•</span>
                                  <span>{emp.department?.name || 'Plant Staff'}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="text-[10px] bg-slate-100 border border-slate-200 font-mono font-semibold px-2 py-0.5 rounded text-slate-700 uppercase">
                                {emp.role?.name || 'OPERATOR'}
                              </span>
                              <ChevronRight className="w-4 h-4 text-slate-400" />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="flex justify-between items-center pt-2 text-xs text-slate-500">
                    <span>Click any employee to switch your active session profile.</span>
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-3 py-1 border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
