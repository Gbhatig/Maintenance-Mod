'use client';

import React, { useState, useEffect } from 'react';
import { useSiteContext } from '@/context/SiteContext';
import DataGrid, { Column } from '@/components/DataGrid';
import ChipMultiSelect from '@/components/ChipMultiSelect';
import {
  Users,
  Plus,
  Upload,
  Mail,
  Phone,
  Calendar,
  CheckCircle,
  XCircle,
  FileText,
  UserPlus,
  Trash2,
  Filter,
  Shield,
  KeyRound,
  Copy,
} from 'lucide-react';
import EmployeeIamDrawer from '@/components/EmployeeIamDrawer';
import { useCurrentUser } from '@/context/UserContext';
import {
  ERP_MODULES,
  ROLE_TEMPLATE_DEFINITIONS,
  getRoleTemplateSpec,
  isAdminRole,
  type RoleTemplateCode,
} from '@/lib/iam-constants';

interface Employee {
  id: string;
  emp_code: string;
  name: string;
  mobile?: string;
  email?: string;
  department: { id: string; name: string };
  role: { id: string; name: string };
  status: string;
  sites?: Array<{ id: string; name: string }>;
  warehouses?: Array<{ id: string; name: string }>;
}

interface LeaveRecord {
  id: string;
  employee_id: string;
  employee_name?: string;
  emp_code?: string;
  department_name?: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason?: string;
  status: string;
  approved_by?: string;
}

export default function EmployeesMasterPage() {
  const { activeSiteId, activeSite } = useSiteContext();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const hasActiveColumnFilter = Object.values(columnFilters).some((v) => v.trim() !== '');

  // Lookup Masters
  const [departments, setDepartments] = useState<any[]>([]);
  const [allRoles, setAllRoles] = useState<any[]>([]);
  const [allSites, setAllSites] = useState<any[]>([]);
  const [allWarehouses, setAllWarehouses] = useState<any[]>([]);

  // Add / Edit Employee Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    mobile: '',
    email: '',
    department_id: '',
    role_id: '',
    site_ids: (activeSiteId && activeSiteId !== 'ALL') ? [activeSiteId] : [] as string[],
    warehouse_ids: [] as string[],
    status: '',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // IAM & RBAC Provisioning State
  const [iamUsersByEmpId, setIamUsersByEmpId] = useState<Record<string, any>>({});
  const [roleTemplates, setRoleTemplates] = useState<any[]>(ROLE_TEMPLATE_DEFINITIONS);
  const [selectedRoleTemplateCode, setSelectedRoleTemplateCode] = useState<RoleTemplateCode>('STORE_KEEPER');
  const [autoProvisionIam, setAutoProvisionIam] = useState(true);
  const [drawerIamUserId, setDrawerIamUserId] = useState<string | null>(null);
  const { currentUser } = useCurrentUser();
  // No role code means sign-in is switched off (local development).
  const canAppointAdmins = !currentUser.roleTemplateCode || currentUser.roleTemplateCode === 'SUPER_ADMIN';
  const [credentialCard, setCredentialCard] = useState<{
    name: string;
    employeeCode: string;
    username: string;
    temporaryPassword: string;
    roleName: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Bulk Import Modal State
  const [isBulkOpen, setIsBulkOpen] = useState(false);

  // LEAVE MANAGEMENT MODAL STATE (Individual Employee)
  const [selectedLeaveEmp, setSelectedLeaveEmp] = useState<Employee | null>(null);
  const [empLeaves, setEmpLeaves] = useState<LeaveRecord[]>([]);
  const [leaveSummary, setLeaveSummary] = useState<any>(null);
  const [loadingLeaves, setLoadingLeaves] = useState(false);

  // Apply Leave Form
  const [leaveType, setLeaveType] = useState('CASUAL');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [leaveReason, setLeaveReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);

  // ALL LEAVES & DATE-BASED ASSIGNMENT MODAL STATE (Company-wide)
  const [isAllLeavesOpen, setIsAllLeavesOpen] = useState(false);
  const [allLeavesList, setAllLeavesList] = useState<LeaveRecord[]>([]);
  const [loadingAllLeaves, setLoadingAllLeaves] = useState(false);
  const [selectedFilterDate, setSelectedFilterDate] = useState<string>(''); // YYYY-MM-DD

  // Direct Assign Leave for Particular Day Form
  const [directEmpId, setDirectEmpId] = useState<string>('');
  const [directDate, setDirectDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [directLeaveType, setDirectLeaveType] = useState<string>('CASUAL');
  const [directReason, setDirectReason] = useState<string>('');
  const [submittingDirect, setSubmittingDirect] = useState<boolean>(false);

  const fetchEmployees = async () => {
    setLoading(true);
    try {
      const reqPage = hasActiveColumnFilter ? 1 : page;
      const reqSize = hasActiveColumnFilter ? 500 : pageSize;
      const url = activeSiteId && activeSiteId !== 'ALL'
        ? `/api/v1/employees?page=${reqPage}&page_size=${reqSize}&site_id=${activeSiteId}`
        : `/api/v1/employees?page=${reqPage}&page_size=${reqSize}`;
      const res = await fetch(url);
      const result = await res.json();
      if (res.ok) {
        setEmployees(result.data || []);
        setTotalRecords(result.meta?.total || 0);
      }
    } catch (err) {
      console.error('Fetch employees error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchIamUsers = async () => {
    try {
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `?site_id=${activeSiteId}` : '';
      const res = await fetch(`/api/v1/iam/employees${siteQuery}`);
      if (res.ok) {
        const json = await res.json();
        const byEmp: Record<string, any> = {};
        for (const u of json.data || []) {
          if (u.employeeId) byEmp[u.employeeId] = u;
          if (u.employeeCode) byEmp[u.employeeCode] = u;
        }
        setIamUsersByEmpId(byEmp);
      }
    } catch (err) {
      console.error('Fetch IAM users error:', err);
    }
  };

  const fetchLookups = async () => {
    try {
      const [deptRes, roleRes, siteRes, whRes, iamRoleRes] = await Promise.all([
        fetch('/api/v1/departments'),
        fetch('/api/v1/roles'),
        fetch('/api/v1/sites'),
        fetch('/api/v1/warehouses'),
        fetch('/api/v1/iam/roles'),
      ]);

      if (deptRes.ok) setDepartments((await deptRes.json()).data || []);
      if (roleRes.ok) setAllRoles((await roleRes.json()).data || []);
      if (siteRes.ok) setAllSites((await siteRes.json()).data || []);
      if (whRes.ok) setAllWarehouses((await whRes.json()).data || []);
      if (iamRoleRes.ok) {
        const iamData = (await iamRoleRes.json()).data;
        if (Array.isArray(iamData) && iamData.length > 0) setRoleTemplates(iamData);
      }
    } catch (err) {
      console.error('Fetch lookups error:', err);
    }
  };

  useEffect(() => {
    fetchEmployees();
    fetchIamUsers();
    fetchLookups();
  }, [page, activeSiteId, hasActiveColumnFilter]);

  const handleOpenCreate = () => {
    setEditingEmpId(null);
    setFormData({
      name: '',
      mobile: '',
      email: '',
      department_id: '',
      role_id: '',
      site_ids: [],
      warehouse_ids: [],
      status: '',
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleOpenEdit = (emp: Employee) => {
    setEditingEmpId(emp.id);
    setFormData({
      name: emp.name,
      mobile: emp.mobile || '',
      email: emp.email || '',
      department_id: emp.department?.id || '',
      role_id: emp.role?.id || '',
      site_ids: emp.sites?.map((s) => s.id) || [],
      warehouse_ids: emp.warehouses?.map((w) => w.id) || [],
      status: emp.status || 'ACTIVE',
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});

    const errs: Record<string, string> = {};
    if (!formData.name?.trim()) errs.name = 'Employee Name is required';
    if (!formData.department_id) errs.department_id = 'Department is required';
    if (!formData.role_id) errs.role_id = 'Role is required';
    const trimmedMobile = formData.mobile?.trim() || '';
    if (!trimmedMobile) {
      errs.mobile = 'Mobile Number is required';
    } else if (!/^\d{10}$/.test(trimmedMobile)) {
      errs.mobile = 'Mobile Number must be exactly 10 digits';
    }
    if (!formData.site_ids || formData.site_ids.length === 0) {
      errs.site_ids = 'At least one Site must be assigned';
    }

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setSubmitting(true);

    try {
      const isEdit = !!editingEmpId;
      if (!isEdit && autoProvisionIam) {
        const deptName =
          departments.find((d) => d.id === formData.department_id)?.name || 'Operations';
        const res = await fetch('/api/v1/iam/employees', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formData.name,
            mobile: formData.mobile,
            email: formData.email,
            site_id: formData.site_ids[0],
            department: deptName,
            department_id: formData.department_id,
            role_id: formData.role_id,
            role_template_code: selectedRoleTemplateCode,
            warehouse_ids: formData.warehouse_ids,
          }),
        });
        const result = await res.json();
        if (!res.ok) {
          setFormErrors({ general: result.error?.message || 'Provisioning failed' });
          return;
        }
        setIsModalOpen(false);
        setCopiedCreds(false);
        setCredentialCard({
          name: formData.name,
          employeeCode: result.data.employeeUser.employeeCode,
          username: result.data.employeeUser.username,
          temporaryPassword: result.data.temporaryPassword,
          roleName: result.data.roleTemplate.name,
        });
        await Promise.all([fetchEmployees(), fetchIamUsers()]);
        return;
      }

      const url = isEdit ? `/api/v1/employees/${editingEmpId}` : '/api/v1/employees';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const result = await res.json();

      if (!res.ok) {
        if (result.error?.fields) {
          setFormErrors(result.error.fields);
        } else if (result.error?.message) {
          setFormErrors({ general: result.error.message });
        }
        return;
      }

      setIsModalOpen(false);
      await Promise.all([fetchEmployees(), fetchIamUsers()]);
    } catch (err: any) {
      setFormErrors({ general: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickProvision = async (emp: Employee) => {
    const siteId = emp.sites?.[0]?.id || (activeSiteId && activeSiteId !== 'ALL' ? activeSiteId : allSites[0]?.id);
    if (!siteId) {
      alert('Assign at least one Site to this employee first.');
      return;
    }
    try {
      const res = await fetch('/api/v1/iam/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: emp.name,
          mobile: emp.mobile,
          email: emp.email,
          site_id: siteId,
          department: emp.department?.name || 'Operations',
          role_template_code: 'STORE_KEEPER',
          employee_id: emp.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Provisioning failed');
      setCopiedCreds(false);
      setCredentialCard({
        name: emp.name,
        employeeCode: json.data.employeeUser.employeeCode,
        username: json.data.employeeUser.username,
        temporaryPassword: json.data.temporaryPassword,
        roleName: json.data.roleTemplate.name,
      });
      await fetchIamUsers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDelete = async (emp: Employee) => {
    if (!confirm(`Are you sure you want to delete employee "${emp.name}"?`)) return;
    try {
      await fetch(`/api/v1/employees/${emp.id}`, { method: 'DELETE' });
      fetchEmployees();
    } catch (err) {
      console.error('Delete employee error:', err);
    }
  };

  // INDIVIDUAL EMPLOYEE LEAVES
  const handleOpenManageLeaves = async (emp: Employee) => {
    setSelectedLeaveEmp(emp);
    setLoadingLeaves(true);
    try {
      const res = await fetch(`/api/v1/employees/${emp.id}/leaves`);
      if (res.ok) {
        const data = await res.json();
        setEmpLeaves(data.leaves || []);
        setLeaveSummary(data.summary || null);
      }
    } catch (err) {
      console.error('Fetch employee leaves error:', err);
    } finally {
      setLoadingLeaves(false);
    }
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeaveEmp) return;
    setSubmittingLeave(true);

    try {
      const res = await fetch('/api/v1/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: selectedLeaveEmp.id,
          leave_type: leaveType,
          start_date: startDate,
          end_date: endDate,
          reason: leaveReason,
        }),
      });

      if (res.ok) {
        setLeaveReason('');
        handleOpenManageLeaves(selectedLeaveEmp);
      } else {
        const result = await res.json();
        alert(result.error?.message || 'Failed to submit leave application');
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmittingLeave(false);
    }
  };

  // COMPANY-WIDE LEAVES & DATE PICKER MANAGEMENT
  const handleOpenAllLeaves = async (targetDate: string = '') => {
    setIsAllLeavesOpen(true);
    setLoadingAllLeaves(true);
    try {
      const url = targetDate ? `/api/v1/leaves?date=${targetDate}` : '/api/v1/leaves';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setAllLeavesList(data.data || []);
      }
    } catch (err) {
      console.error('Fetch all leaves error:', err);
    } finally {
      setLoadingAllLeaves(false);
    }
  };

  // DIRECTLY ADD / ASSIGN EMPLOYEE FOR LEAVE ON PARTICULAR DATE
  const handleDirectAssignLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directEmpId || !directDate) {
      alert('Please select an employee and date');
      return;
    }

    setSubmittingDirect(true);
    try {
      const res = await fetch('/api/v1/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: directEmpId,
          leave_type: directLeaveType,
          start_date: directDate,
          end_date: directDate,
          reason: directReason,
          status: 'APPROVED',
          approved_by: 'Super Admin',
        }),
      });

      if (res.ok) {
        setDirectEmpId('');
        handleOpenAllLeaves(selectedFilterDate);
      } else {
        const result = await res.json();
        alert(result.error?.message || 'Failed to assign leave');
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmittingDirect(false);
    }
  };

  // REMOVE / REVOKE EMPLOYEE LEAVE FOR A DATE
  const handleRemoveLeave = async (leaveId: string) => {
    if (!confirm('Are you sure you want to remove/cancel this employee leave record?')) return;
    try {
      const res = await fetch(`/api/v1/leaves/${leaveId}`, { method: 'DELETE' });
      if (res.ok) {
        if (selectedLeaveEmp) handleOpenManageLeaves(selectedLeaveEmp);
        if (isAllLeavesOpen) handleOpenAllLeaves(selectedFilterDate);
      }
    } catch (err) {
      console.error('Remove leave error:', err);
    }
  };

  const handleUpdateLeaveStatus = async (leaveId: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      const res = await fetch(`/api/v1/leaves/${leaveId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, approved_by: 'Super Admin' }),
      });

      if (res.ok) {
        if (selectedLeaveEmp) handleOpenManageLeaves(selectedLeaveEmp);
        if (isAllLeavesOpen) handleOpenAllLeaves(selectedFilterDate);
      }
    } catch (err) {
      console.error('Update leave status error:', err);
    }
  };

  const filteredRoles = allRoles.filter(
    (r) => !formData.department_id || !r.departmentId || r.departmentId === formData.department_id
  );
  const filteredWarehouses = allWarehouses.filter(
    (w) => formData.site_ids.length === 0 || formData.site_ids.includes(w.siteId)
  );

  const columns: Column<Employee>[] = [
    { key: 'emp_code', header: 'Emp Code', render: (r) => <span className="font-bold text-[#2E3A87]">{r.emp_code}</span> },
    { key: 'name', header: 'Employee Name', render: (r) => <span className="font-semibold text-slate-800">{r.name}</span> },
    {
      key: 'contact',
      header: 'Contact Info',
      render: (r) => (
        <div className="text-[11px] space-y-0.5">
          {r.mobile && (
            <div className="flex items-center space-x-1 text-slate-700">
              <Phone className="w-3 h-3 text-slate-400" />
              <span>{r.mobile}</span>
            </div>
          )}
          {r.email && (
            <div className="flex items-center space-x-1 text-slate-700">
              <Mail className="w-3 h-3 text-slate-400" />
              <span>{r.email}</span>
            </div>
          )}
        </div>
      ),
    },
    { key: 'dept', header: 'Department', render: (r) => r.department?.name || 'N/A' },
    { key: 'role', header: 'Role', render: (r) => <span className="font-medium text-[#1E63C4]">{r.role?.name}</span> },
    {
      key: 'leaves',
      header: 'Employee Leaves',
      searchable: false,
      render: (r) => (
        <button
          onClick={() => handleOpenManageLeaves(r)}
          className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-[4px] text-[11px] font-semibold flex items-center space-x-1 transition-colors"
        >
          <Calendar className="w-3.5 h-3.5 text-amber-600" />
          <span>Manage Leaves</span>
        </button>
      ),
    },
    {
      key: 'iam',
      header: 'RBAC & Access',
      render: (r) => {
        const iam = iamUsersByEmpId[r.id] || iamUsersByEmpId[r.emp_code];
        if (!iam) {
          return (
            <button
              type="button"
              onClick={() => handleQuickProvision(r)}
              className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 rounded text-[11px] font-semibold flex items-center gap-1"
            >
              <KeyRound className="w-3 h-3" />
              <span>Provision Access</span>
            </button>
          );
        }
        const overrideCount = (iam.permissionGrants || []).filter((g: any) => g.isCustomOverride).length;
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDrawerIamUserId(iam.id)}
              className="px-2 py-1 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 rounded text-[11px] font-semibold flex items-center gap-1"
            >
              <Shield className="w-3 h-3" />
              <span>{iam.roleTemplate?.code || 'RBAC'}</span>
            </button>
            {overrideCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                {overrideCount} override{overrideCount === 1 ? '' : 's'}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <span
          className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold ${
            r.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
          }`}
        >
          {r.status}
        </span>
      ),
    },
  ];

  return (
    <div className="p-6 space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-[6px] border border-[#E0E3E8] shadow-sm">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-[6px] text-[#1E63C4]">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#2E3A87]">Employees Master Registry</h1>
            <p className="text-xs text-slate-500">Staff directory, department roles, site scopes, and leave management</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => handleOpenAllLeaves('')}
            className="px-3.5 py-2 border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold rounded-[4px] flex items-center space-x-1.5 transition-colors"
          >
            <Calendar className="w-4 h-4 text-amber-600" />
            <span>Leave Approvals & Date Assignment</span>
          </button>

          <button
            onClick={handleOpenCreate}
            className="px-4 py-2 bg-[#2E3A87] hover:bg-[#232d69] text-white text-xs font-bold rounded-[4px] shadow-sm flex items-center space-x-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>+ NEW EMPLOYEE</span>
          </button>
        </div>
      </div>

      {/* DataGrid */}
      {(() => {
        const filteredEmployees = hasActiveColumnFilter
          ? employees.filter((r) => {
              const iam = iamUsersByEmpId[r.id] || iamUsersByEmpId[r.emp_code];
              const match = (key: string, value: string) => {
                const q = (columnFilters[key] || '').trim().toLowerCase();
                return !q || value.toLowerCase().includes(q);
              };
              return (
                match('emp_code', r.emp_code || '') &&
                match('name', r.name || '') &&
                match('contact', `${r.mobile || ''} ${r.email || ''}`) &&
                match('dept', r.department?.name || '') &&
                match('role', r.role?.name || '') &&
                match('iam', iam ? `${iam.roleTemplate?.code || ''} ${iam.roleTemplate?.name || ''}` : 'No IAM') &&
                match('status', r.status || '')
              );
            })
          : employees;
        const displayedEmployees = hasActiveColumnFilter
          ? filteredEmployees.slice((page - 1) * pageSize, page * pageSize)
          : employees;
        const displayedTotal = hasActiveColumnFilter ? filteredEmployees.length : totalRecords;
        return (
          <DataGrid
            columns={columns}
            data={displayedEmployees}
            totalRecords={displayedTotal}
            page={page}
            pageSize={pageSize}
            showSortIcons={false}
            onPageChange={(p) => setPage(p)}
            onSearchChange={(colKey, value) => {
              setColumnFilters((prev) => ({ ...prev, [colKey]: value }));
              setPage(1);
            }}
            onEdit={handleOpenEdit}
            onDelete={handleDelete}
            loading={loading}
          />
        );
      })()}

      {/* COMPANY-WIDE LEAVES & DATE PICKER ASSIGNMENT / REMOVAL MODAL */}
      {isAllLeavesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white border border-[#E0E3E8] rounded-[6px] w-full max-w-4xl shadow-2xl p-6 space-y-5 my-8 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-[#E0E3E8] pb-3">
              <div className="flex items-center space-x-2">
                <Calendar className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-bold text-[#2E3A87]">
                  Leave Management & Date-of-Year Assignment
                </h3>
              </div>
              <button onClick={() => setIsAllLeavesOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>

            {/* DIRECT ASSIGN EMPLOYEE FOR LEAVE ON PARTICULAR DAY */}
            <form onSubmit={handleDirectAssignLeave} className="p-4 bg-amber-50/60 border border-amber-200 rounded-[6px] space-y-3 text-xs">
              <div className="flex items-center space-x-2 font-bold text-amber-900">
                <UserPlus className="w-4 h-4 text-amber-700" />
                <span>Add / Assign Employee on Leave for Particular Day of the Year</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Employee *</label>
                  <select
                    value={directEmpId}
                    onChange={(e) => setDirectEmpId(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] font-semibold text-slate-800"
                    required
                  >
                    <option value="">Choose Employee...</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({e.emp_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Date of Year *</label>
                  <input
                    type="date"
                    value={directDate}
                    onChange={(e) => setDirectDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] font-semibold text-slate-800"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Leave Type</label>
                  <select
                    value={directLeaveType}
                    onChange={(e) => setDirectLeaveType(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] font-semibold text-slate-800"
                  >
                    <option value="CASUAL">Casual Leave</option>
                    <option value="SICK">Sick Leave</option>
                    <option value="EARNED">Earned Leave</option>
                    <option value="UNPAID">Unpaid Leave</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reason / Remarks</label>
                  <input
                    type="text"
                    value={directReason}
                    onChange={(e) => setDirectReason(e.target.value)}
                    placeholder="Assigned by Admin"
                    className="w-full px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] text-slate-800"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={submittingDirect}
                  className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-[4px] flex items-center space-x-1"
                >
                  <Plus className="w-4 h-4" />
                  <span>{submittingDirect ? 'Assigning...' : 'Directly Assign Leave for Date'}</span>
                </button>
              </div>
            </form>

            {/* FILTER BY PARTICULAR DATE OF THE YEAR */}
            <div className="flex items-center justify-between bg-[#F5F7FB] p-3 rounded-[6px] border border-[#E0E3E8] text-xs">
              <div className="flex items-center space-x-2">
                <Filter className="w-4 h-4 text-[#1E63C4]" />
                <span className="font-bold text-slate-700">Filter Leaves by Particular Day of Year:</span>
                <input
                  type="date"
                  value={selectedFilterDate}
                  onChange={(e) => {
                    setSelectedFilterDate(e.target.value);
                    handleOpenAllLeaves(e.target.value);
                  }}
                  className="px-3 py-1 bg-white border border-[#E0E3E8] rounded-[4px] font-semibold text-slate-800"
                />
                {selectedFilterDate && (
                  <button
                    onClick={() => {
                      setSelectedFilterDate('');
                      handleOpenAllLeaves('');
                    }}
                    className="text-xs text-[#1E63C4] underline font-semibold ml-2"
                  >
                    Clear Filter
                  </button>
                )}
              </div>

              <span className="font-bold text-slate-600">
                Total Listed Records: {allLeavesList.length}
              </span>
            </div>

            {/* LEAVES LIST WITH REMOVE / REVOKE & APPROVE BUTTONS */}
            {loadingAllLeaves ? (
              <p className="text-center py-8 text-slate-400 italic">Loading leave records...</p>
            ) : allLeavesList.length === 0 ? (
              <p className="text-center py-8 text-slate-400 italic border border-dashed rounded-[4px]">
                No employee leaves found {selectedFilterDate ? `for ${selectedFilterDate}` : ''}.
              </p>
            ) : (
              <div className="max-h-96 overflow-y-auto space-y-2 pr-1 text-xs">
                {allLeavesList.map((l) => (
                  <div
                    key={l.id}
                    className="p-3.5 bg-white border border-[#E0E3E8] rounded-[6px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs hover:border-[#1E63C4] transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-slate-800 text-sm">{l.employee_name}</span>
                        <span className="font-mono text-[#2E3A87] text-[11px]">({l.emp_code})</span>
                        <span className="text-slate-400">• {l.department_name}</span>
                      </div>

                      <div className="flex items-center space-x-2 font-semibold text-slate-700">
                        <span className="px-2 py-0.5 bg-blue-50 text-[#1E63C4] rounded text-[11px] font-bold">{l.leave_type}</span>
                        <span>{l.start_date} to {l.end_date}</span>
                        <span className="text-slate-400">({l.total_days} days)</span>
                      </div>

                      {l.reason && <p className="text-slate-500 italic text-[11px]">&quot;{l.reason}&quot;</p>}
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-[4px] text-[10px] font-bold ${
                          l.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : l.status === 'REJECTED'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {l.status}
                      </span>

                      {l.status === 'PENDING' && (
                        <div className="flex space-x-1">
                          <button
                            onClick={() => handleUpdateLeaveStatus(l.id, 'APPROVED')}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded text-[11px] flex items-center space-x-1"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        </div>
                      )}

                      {/* REMOVE / REVOKE EMPLOYEE LEAVE FOR DATE */}
                      <button
                        onClick={() => handleRemoveLeave(l.id)}
                        className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-[#D93025] border border-red-200 font-bold rounded text-[11px] flex items-center space-x-1 transition-colors"
                        title="Remove Employee Leave for Date"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove Leave</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-[#E0E3E8]">
              <button
                onClick={() => setIsAllLeavesOpen(false)}
                className="px-4 py-1.5 border border-[#E0E3E8] text-slate-600 rounded-[4px] text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INDIVIDUAL EMPLOYEE LEAVE MANAGEMENT MODAL */}
      {selectedLeaveEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white border border-[#E0E3E8] rounded-[6px] w-full max-w-2xl shadow-2xl p-6 space-y-5 my-8 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-[#E0E3E8] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#2E3A87]">
                  Leave Management: {selectedLeaveEmp.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Emp Code: <span className="font-semibold text-slate-800">{selectedLeaveEmp.emp_code}</span> | Dept:{' '}
                  <span className="font-semibold text-slate-800">{selectedLeaveEmp.department?.name}</span>
                </p>
              </div>
              <button onClick={() => setSelectedLeaveEmp(null)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>

            {leaveSummary && (
              <div className="grid grid-cols-4 gap-3 bg-[#F5F7FB] p-3 rounded-[6px] border border-[#E0E3E8] text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px]">Casual Allowance</span>
                  <span className="font-bold text-slate-800">{leaveSummary.casual_allowance} Days</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Sick Allowance</span>
                  <span className="font-bold text-slate-800">{leaveSummary.sick_allowance} Days</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Approved Leaves</span>
                  <span className="font-bold text-emerald-600">{leaveSummary.approved_days} Days</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Pending Approval</span>
                  <span className="font-bold text-amber-600">{leaveSummary.pending_days} Days</span>
                </div>
              </div>
            )}

            <form onSubmit={handleApplyLeave} className="p-4 bg-blue-50/50 border border-blue-200 rounded-[6px] space-y-3 text-xs">
              <div className="flex items-center space-x-2 font-bold text-[#2E3A87]">
                <FileText className="w-4 h-4 text-[#1E63C4]" />
                <span>Submit New Leave Application</span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Leave Type</label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] font-semibold text-slate-800"
                  >
                    <option value="CASUAL">Casual Leave</option>
                    <option value="SICK">Sick Leave</option>
                    <option value="EARNED">Earned Leave</option>
                    <option value="UNPAID">Unpaid Leave</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] font-semibold text-slate-800"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Date</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] font-semibold text-slate-800"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason for Leave</label>
                <input
                  type="text"
                  placeholder="e.g. Medical emergency or personal leave..."
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] text-slate-800"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={submittingLeave}
                  className="px-4 py-1.5 bg-[#2E3A87] hover:bg-[#232d69] text-white font-bold rounded-[4px]"
                >
                  {submittingLeave ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>

            <div className="space-y-2 text-xs">
              <h4 className="font-bold text-[#2E3A87]">Leave Records & Status History</h4>
              {loadingLeaves ? (
                <p className="text-center py-4 text-slate-400 italic">Loading leaves...</p>
              ) : empLeaves.length === 0 ? (
                <p className="text-center py-4 text-slate-400 italic border border-dashed rounded-[4px]">No leave applications filed yet.</p>
              ) : (
                <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                  {empLeaves.map((l) => (
                    <div
                      key={l.id}
                      className="p-3 bg-white border border-[#E0E3E8] rounded-[4px] flex items-center justify-between shadow-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-[#2E3A87]">{l.leave_type} LEAVE</span>
                          <span className="text-[11px] font-mono text-slate-500">
                            {l.start_date} to {l.end_date} ({l.total_days} days)
                          </span>
                        </div>
                        {l.reason && <p className="text-slate-600 text-[11px] italic">&quot;{l.reason}&quot;</p>}
                      </div>

                      <div className="flex items-center space-x-2">
                        <span
                          className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold ${
                            l.status === 'APPROVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : l.status === 'REJECTED'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {l.status}
                        </span>

                        <button
                          onClick={() => handleRemoveLeave(l.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          title="Remove Leave"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-[#E0E3E8]">
              <button
                onClick={() => setSelectedLeaveEmp(null)}
                className="px-4 py-1.5 border border-[#E0E3E8] text-slate-600 rounded-[4px] text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Employee Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-[#E0E3E8] rounded-[6px] w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-[#E0E3E8] px-6 py-4 shrink-0">
              <h3 className="text-base font-bold text-[#2E3A87]">
                {editingEmpId ? 'Edit Employee Record' : 'Add New Employee'}
              </h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>

            <form onSubmit={handleSaveSubmit} className="flex flex-col min-h-0 flex-1 text-xs">
              <div className="px-6 py-4 overflow-y-auto flex-1 space-y-3.5">
                {formErrors.general && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-[4px]">
                    {formErrors.general}
                  </div>
                )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-[#D93025]">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Kumar"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                />
                {formErrors.name && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.name}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Mobile Number <span className="text-[#D93025]">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="9812345678"
                    value={formData.mobile}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        mobile: e.target.value.replace(/\D/g, '').slice(0, 10),
                      })
                    }
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
                  {formErrors.mobile && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.mobile}</p>}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="ramesh@example.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
                  {formErrors.email && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.email}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Department <span className="text-[#D93025]">*</span>
                  </label>
                  <select
                    value={formData.department_id}
                    onChange={(e) => {
                      const newDeptId = e.target.value;
                      setFormData((prev) => {
                        const stillValid = allRoles.some(
                          (r) => r.id === prev.role_id && (!r.departmentId || r.departmentId === newDeptId)
                        );
                        return {
                          ...prev,
                          department_id: newDeptId,
                          role_id: stillValid ? prev.role_id : '',
                        };
                      });
                    }}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  >
                    <option value="">Select Department...</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  {formErrors.department_id && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.department_id}</p>}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Job title <span className="text-[#D93025]">*</span>
                  </label>
                  <select
                    value={formData.role_id}
                    onChange={(e) => setFormData({ ...formData, role_id: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  >
                    <option value="">Select job title...</option>
                    {filteredRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  {formErrors.role_id && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.role_id}</p>}
                </div>
              </div>

              <ChipMultiSelect
                label="Assigned Sites Scope"
                options={allSites.map((s) => ({ id: s.id, name: s.name, subtitle: `${s.code} — ${s.city}` }))}
                selectedIds={formData.site_ids}
                onChange={(ids) => setFormData({ ...formData, site_ids: ids, warehouse_ids: [] })}
                placeholder="Select sites..."
              />

              <ChipMultiSelect
                label="Assigned Warehouses Scope"
                options={filteredWarehouses.map((w) => ({ id: w.id, name: w.name, subtitle: `Type: ${w.type}` }))}
                selectedIds={formData.warehouse_ids}
                onChange={(ids) => setFormData({ ...formData, warehouse_ids: ids })}
                placeholder="Select warehouses..."
              />

              {/* Zero-Touch Role Template & Live Permission Preview (Create Mode) */}
              {!editingEmpId && (
                <div className="bg-indigo-50/60 border border-indigo-200 rounded-[6px] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-[#2E3A87] flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-indigo-600" />
                      <span>Access role (what they can do)</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoProvisionIam}
                        onChange={(e) => setAutoProvisionIam(e.target.checked)}
                        className="accent-[#2E3A87]"
                      />
                      <span>Create a login</span>
                    </label>
                  </div>

                  {autoProvisionIam && (
                    <>
                      <select
                        value={selectedRoleTemplateCode}
                        onChange={(e) => setSelectedRoleTemplateCode(e.target.value as RoleTemplateCode)}
                        aria-label="IAM Role Template"
                        className="w-full px-3 py-2 border border-indigo-200 bg-white rounded-[4px] font-semibold text-slate-800"
                      >
                        {roleTemplates.filter((rt) => canAppointAdmins || !isAdminRole(rt.code)).map((rt) => (
                          <option key={rt.code} value={rt.code}>
                            {rt.name} ({rt.code})
                          </option>
                        ))}
                      </select>

                      {/* Real-time Access / Read / Write / Task Responsibility Preview */}
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        {ERP_MODULES.map((mod) => {
                          const spec = getRoleTemplateSpec(selectedRoleTemplateCode);
                          const flags = spec.grants[mod.key];
                          const badges: string[] = [];
                          if (flags.canAccess) badges.push('Access');
                          if (flags.canRead) badges.push('Read');
                          if (flags.canWrite) badges.push('Write');
                          if (flags.canApprovePO) badges.push('Approve');
                          if (flags.canPostStockMovement) badges.push('Post Stock');
                          if (flags.canExecuteCuttingPlan) badges.push('Cutting');
                          if (flags.canRunMaterialConversion) badges.push('Convert');
                          if (flags.canProcessVendorReturn) badges.push('V. Return');
                          if (flags.canBulkCsvImportExport) badges.push('CSV');
                          return (
                            <div
                              key={mod.key}
                              className="bg-white border border-indigo-100 rounded px-2 py-1.5 text-[10px]"
                            >
                              <div className="font-bold text-slate-800">{mod.label}</div>
                              <div className="text-indigo-700 mt-0.5 truncate">
                                {badges.length > 0 ? badges.join(' · ') : 'No Access'}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}

              </div>

              <div className="flex items-center justify-end space-x-2 px-6 py-3 border-t border-[#E0E3E8] bg-slate-50/70 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-[#E0E3E8] text-slate-600 hover:bg-slate-100 rounded-[4px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-[#2E3A87] hover:bg-[#232d69] text-white font-bold rounded-[4px]"
                >
                  {submitting ? 'Saving...' : editingEmpId ? 'Update Employee' : 'Save & Provision'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* One-Time Onboarding Credential Card Modal */}
      {credentialCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-emerald-200 rounded-[8px] w-full max-w-md shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
                <KeyRound className="w-5 h-5" />
                <span>Employee Onboarded &amp; Provisioned</span>
              </div>
              <button
                type="button"
                onClick={() => setCredentialCard(null)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>
            <p className="text-slate-600">
              Share these one-time credentials with <span className="font-bold text-slate-900">{credentialCard.name}</span>. Password reset will be required on first sign-in.
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded p-3.5 space-y-2 font-mono">
              <div className="flex justify-between">
                <span className="text-slate-500">Role Template:</span>
                <span className="font-bold text-indigo-800">{credentialCard.roleName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Employee Code:</span>
                <span className="font-bold text-slate-900">{credentialCard.employeeCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Username:</span>
                <span className="font-bold text-slate-900">{credentialCard.username}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Temp Password:</span>
                <span className="font-bold text-emerald-700">{credentialCard.temporaryPassword}</span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const text = `Employee: ${credentialCard.name}\nCode: ${credentialCard.employeeCode}\nUsername: ${credentialCard.username}\nTemp Password: ${credentialCard.temporaryPassword}\nRole: ${credentialCard.roleName}`;
                  navigator.clipboard?.writeText(text);
                  setCopiedCreds(true);
                }}
                className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded font-semibold flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedCreds ? 'Copied!' : 'Copy Credentials'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCredentialCard(null)}
                className="px-5 py-2 bg-[#2E3A87] text-white font-bold rounded"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Permission Matrix Editor Drawer */}
      <EmployeeIamDrawer
        employeeUserId={drawerIamUserId}
        onClose={() => setDrawerIamUserId(null)}
        onSaved={fetchIamUsers}
      />
    </div>
  );
}
