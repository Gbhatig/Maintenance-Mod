'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshCw,
  Plus,
  MoreVertical,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Trash2,
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';
import { useCurrentUser } from '@/context/UserContext';

interface QualityIssue {
  id: string;
  site_id?: string | null;
  label: string;
  department: string;
  severity: string;
  planned: boolean;
  tags: string[];
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

const DEFAULT_DEPARTMENTS = [
  'Production',
  'Planning',
  'Process',
  'Quality',
  'Admin',
  'Store',
  'Purchase',
  'Sales',
];

const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];

export default function QualityMasterPage() {
  const { activeSiteId, sites } = useSiteContext();
  const { currentUser } = useCurrentUser();
  const activeSite = sites.find((s: any) => s.id === activeSiteId);
  const siteDisplayName = activeSite?.name ? `${activeSite.name} Issues` : 'Site Issues';

  const [issues, setIssues] = useState<QualityIssue[]>([]);
  const [allIssues, setAllIssues] = useState<QualityIssue[]>([]);
  const [itemGroups, setItemGroups] = useState<Array<{ id: string; name: string; unit?: string }>>([]);
  const [itemsList, setItemsList] = useState<Array<{ id: string; item_code: string; name: string }>>([]);
  const [tagModalTab, setTagModalTab] = useState<'groups' | 'items'>('groups');
  const [departments, setDepartments] = useState<string[]>(DEFAULT_DEPARTMENTS);
  const [loading, setLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<'site' | 'all'>('site');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  // Column search & sort
  const [sortCol, setSortCol] = useState<'label' | 'department' | 'severity' | 'created_at' | 'updated_at'>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [colSearchOpen, setColSearchOpen] = useState<Record<string, boolean>>({});
  const [colFilters, setColFilters] = useState<Record<string, string>>({});

  // Pagination
  const [page, setPage] = useState(1);
  const pageSize = 15;

  // Add New / Edit View
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [labelsList, setLabelsList] = useState<string[]>([]);
  const [labelInput, setLabelInput] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isTagModalOpen, setIsTagModalOpen] = useState(false);
  const [tagSearch, setTagSearch] = useState('');
  const [planned, setPlanned] = useState<boolean>(false);
  const [department, setDepartment] = useState('Production');
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);
  const [deptSearch, setDeptSearch] = useState('');
  const [severity, setSeverity] = useState('Low');
  const [saving, setSaving] = useState(false);
  const deptRef = useRef<HTMLDivElement>(null);

  // Toast Notification
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const formatDateTime = (dt?: string) => {
    if (!dt) return '-';
    const d = new Date(dt);
    if (isNaN(d.getTime())) return '-';
    const day = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
    return `${day} ${time}`;
  };

  const fetchIssues = async () => {
    setLoading(true);
    try {
      const siteParam = activeSiteId && activeSiteId !== 'ALL' ? `site_id=${encodeURIComponent(activeSiteId)}` : 'all_sites=true';
      const [siteRes, allRes] = await Promise.all([
        fetch(`/api/v1/quality-issues?${siteParam}`),
        fetch('/api/v1/quality-issues?all_sites=true'),
      ]);
      if (siteRes.ok) {
        const j = await siteRes.json();
        setIssues(j.data || []);
      }
      if (allRes.ok) {
        const j = await allRes.json();
        setAllIssues(j.data || []);
      }
    } catch (err) {
      console.error('Error fetching quality issues:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchLookups = async () => {
    try {
      const [grpRes, itmRes, deptRes] = await Promise.all([
        fetch('/api/v1/item-groups'),
        fetch('/api/v1/items?all_sites=true&page_size=5000&compact=true'),
        fetch('/api/v1/departments'),
      ]);
      if (grpRes.ok) {
        const g = await grpRes.json();
        setItemGroups(g.data || []);
      }
      if (itmRes.ok) {
        const it = await itmRes.json();
        setItemsList(it.data || []);
      }
      if (deptRes.ok) {
        const d = await deptRes.json();
        const extra = (d.data || []).map((x: any) => x.name).filter(Boolean);
        setDepartments(Array.from(new Set([...DEFAULT_DEPARTMENTS, ...extra])));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchLookups();
  }, []);

  useEffect(() => {
    fetchIssues();
  }, [activeSiteId]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
      if (deptRef.current && !deptRef.current.contains(e.target as Node)) {
        setDeptDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const handleSort = (col: typeof sortCol) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  const toggleSearch = (key: string) => {
    setColSearchOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const sourceList = activeTab === 'site' ? issues : allIssues;

  const filteredIssues = useMemo(() => {
    let list = [...sourceList];
    const match = (val: string, q?: string) =>
      !q?.trim() || val.toLowerCase().includes(q.trim().toLowerCase());

    list = list.filter(
      (r) =>
        match(r.label || '', colFilters.label) &&
        match(r.department || '', colFilters.department) &&
        match(r.severity || '', colFilters.severity) &&
        match(r.created_by || '', colFilters.created) &&
        match(r.updated_by || '', colFilters.updated)
    );

    list.sort((a, b) => {
      const av = String((a as any)[sortCol] || '').toLowerCase();
      const bv = String((b as any)[sortCol] || '').toLowerCase();
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return list;
  }, [sourceList, colFilters, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredIssues.length / pageSize));
  const paginatedIssues = filteredIssues.slice((page - 1) * pageSize, page * pageSize);

  const handleOpenNew = () => {
    setEditingId(null);
    setLabelsList([]);
    setLabelInput('');
    setSelectedTags([]);
    setPlanned(false);
    setDepartment('Production');
    setDeptSearch('');
    setSeverity('Low');
    setShowForm(true);
  };

  const handleOpenEdit = (issue: QualityIssue) => {
    setEditingId(issue.id);
    setLabelsList([issue.label]);
    setLabelInput('');
    setSelectedTags(issue.tags || []);
    setPlanned(Boolean(issue.planned));
    setDepartment(issue.department || 'Production');
    setDeptSearch('');
    setSeverity(issue.severity || 'Low');
    setShowForm(true);
  };

  const commitLabelInput = () => {
    const val = labelInput.trim();
    if (!val) return;
    if (editingId) {
      setLabelsList([val]);
    } else if (!labelsList.includes(val)) {
      setLabelsList((prev) => [...prev, val]);
    }
    setLabelInput('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const pending = labelInput.trim();
    const finalLabels = pending
      ? editingId
        ? [pending]
        : Array.from(new Set([...labelsList, pending]))
      : labelsList;

    if (finalLabels.length === 0) {
      showNotification('Please enter at least one label', 'error');
      return;
    }

    setSaving(true);
    try {
      const actor = currentUser?.name || 'Admin';
      if (editingId) {
        const res = await fetch(`/api/v1/quality-issues/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            label: finalLabels[0],
            department,
            severity,
            planned,
            tags: selectedTags,
            updated_by: actor,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error?.message || 'Failed to update quality issue');
        }
        showNotification('Quality issue updated');
      } else {
        const res = await fetch('/api/v1/quality-issues', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            labels: finalLabels,
            department,
            severity,
            planned,
            tags: selectedTags,
            site_id: activeSiteId && activeSiteId !== 'ALL' ? activeSiteId : null,
            created_by: actor,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error?.message || 'Failed to create quality issue(s)');
        }
        showNotification(`Added ${finalLabels.length} quality issue${finalLabels.length === 1 ? '' : 's'}`);
      }
      setShowForm(false);
      setEditingId(null);
      await fetchIssues();
    } catch (err: any) {
      showNotification(err.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOne = async (id: string) => {
    if (!confirm('Delete this quality issue?')) return;
    try {
      const res = await fetch(`/api/v1/quality-issues/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setSelectedIds((prev) => prev.filter((x) => x !== id));
        showNotification('Quality issue deleted');
        fetchIssues();
      }
    } catch {
      showNotification('Failed to delete', 'error');
    }
  };

  const handleBulkDelete = async () => {
    setIsMoreMenuOpen(false);
    if (selectedIds.length === 0) return;
    if (!confirm(`Delete ${selectedIds.length} selected quality issue(s)?`)) return;
    try {
      const res = await fetch(`/api/v1/quality-issues?ids=${selectedIds.join(',')}`, { method: 'DELETE' });
      if (res.ok) {
        setSelectedIds([]);
        showNotification('Selected quality issues deleted');
        fetchIssues();
      }
    } catch {
      showNotification('Bulk delete failed', 'error');
    }
  };

  const filteredDepartments = departments.filter(
    (d) => !deptSearch.trim() || d.toLowerCase().includes(deptSearch.trim().toLowerCase())
  );

  // ============================================================================
  // VIEW 2: ADD NEW / EDIT QUALITY ISSUE (Matches Image 2)
  // ============================================================================
  if (showForm) {
    return (
      <div className="min-h-screen bg-white text-slate-800">
        {notification && (
          <div
            className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg shadow-lg border text-xs font-medium ${
              notification.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-rose-50 border-rose-300 text-rose-800'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600" />
            )}
            <span>{notification.message}</span>
          </div>
        )}

        <form onSubmit={handleSave}>
          {/* Top Bar */}
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white sticky top-0 z-10">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="flex items-center gap-2 text-slate-900 hover:text-blue-700 font-bold text-base cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>{editingId ? 'Edit Quality Issue' : 'Add New'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="px-4 py-1.5 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-1.5 bg-[#0b3b95] hover:bg-[#082b6e] disabled:opacity-50 text-white rounded text-xs font-bold shadow-xs"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>

          <div className="px-6 py-6 max-w-5xl space-y-5 text-xs">
            {/* Labels * */}
            <div>
              <label className="block font-semibold text-slate-800 mb-1.5">
                Labels <span className="text-rose-500">*</span>
              </label>
              <div className="min-h-[42px] px-3 py-1.5 border border-slate-300 rounded-md flex flex-wrap items-center gap-1.5 bg-white focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500">
                {labelsList.map((lbl, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded text-xs font-medium"
                  >
                    <span>{lbl}</span>
                    {!editingId && (
                      <button
                        type="button"
                        onClick={() => setLabelsList((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-blue-500 hover:text-rose-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
                <input
                  type="text"
                  value={editingId ? (labelInput || labelsList[0] || '') : labelInput}
                  onChange={(e) => {
                    if (editingId) {
                      setLabelsList([e.target.value]);
                    } else {
                      setLabelInput(e.target.value);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (!editingId && e.key === 'Enter') {
                      e.preventDefault();
                      commitLabelInput();
                    }
                  }}
                  placeholder={
                    editingId
                      ? 'Enter label'
                      : 'Type a reason and press Enter. Add several to create them all at once.'
                  }
                  className="flex-1 min-w-[220px] outline-none text-xs text-slate-800 placeholder-slate-400 py-1"
                />
              </div>
            </div>

            {/* Tags */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="font-semibold text-slate-800 mb-1">Tags</div>
                {selectedTags.length === 0 ? (
                  <div className="text-slate-600">No attached Item Group tags</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {selectedTags.map((t, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-[11px] text-slate-700"
                      >
                        <span>{t}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedTags((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsTagModalOpen(true)}
                className="text-blue-600 hover:text-blue-800 font-semibold text-xs cursor-pointer"
              >
                Edit
              </button>
            </div>

            {/* Planned */}
            <div>
              <div className="font-semibold text-slate-800 mb-2">Planned</div>
              <div className="flex items-center gap-6">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="planned"
                    checked={planned === true}
                    onChange={() => setPlanned(true)}
                    className="w-4 h-4 accent-[#0b3b95]"
                  />
                  <span className="text-slate-800">True</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="planned"
                    checked={planned === false}
                    onChange={() => setPlanned(false)}
                    className="w-4 h-4 accent-[#0b3b95]"
                  />
                  <span className="text-slate-800">False</span>
                </label>
              </div>
            </div>

            {/* Department & Severity */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="relative" ref={deptRef}>
                <label className="block font-semibold text-slate-800 mb-1.5">Department</label>
                <div
                  onClick={() => setDeptDropdownOpen(true)}
                  className="h-9 px-3 border border-slate-300 rounded-md flex items-center justify-between bg-white focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 cursor-text"
                >
                  <input
                    type="text"
                    value={deptDropdownOpen ? deptSearch : department}
                    onFocus={() => {
                      setDeptDropdownOpen(true);
                      setDeptSearch('');
                    }}
                    onChange={(e) => {
                      setDeptSearch(e.target.value);
                      setDeptDropdownOpen(true);
                    }}
                    placeholder="Select department"
                    className="w-full outline-none text-xs text-slate-800"
                  />
                  {department && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDepartment('');
                        setDeptSearch('');
                      }}
                      className="text-slate-400 hover:text-slate-600 ml-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {deptDropdownOpen && (
                  <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-md shadow-xl max-h-60 overflow-y-auto z-30 py-1">
                    {filteredDepartments.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setDepartment(d);
                          setDeptSearch('');
                          setDeptDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs hover:bg-blue-50 ${
                          department === d ? 'bg-blue-50/70 font-semibold text-blue-700' : 'text-slate-700'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1.5">Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </form>

        {/* Item Group & Item Tags Picker Modal */}
        {isTagModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg shadow-2xl max-w-lg w-full p-5 border border-slate-200 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h3 className="font-bold text-sm text-slate-900">Attach Item Groups &amp; Items</h3>
                <button type="button" onClick={() => setIsTagModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2 border-b border-slate-200">
                <button
                  type="button"
                  onClick={() => setTagModalTab('groups')}
                  className={`px-3 py-1.5 font-semibold border-b-2 transition-colors ${
                    tagModalTab === 'groups'
                      ? 'text-blue-700 border-blue-600'
                      : 'text-slate-500 border-transparent hover:text-slate-800'
                  }`}
                >
                  Item Groups ({itemGroups.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTagModalTab('items')}
                  className={`px-3 py-1.5 font-semibold border-b-2 transition-colors ${
                    tagModalTab === 'items'
                      ? 'text-blue-700 border-blue-600'
                      : 'text-slate-500 border-transparent hover:text-slate-800'
                  }`}
                >
                  Items ({itemsList.length})
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder={tagModalTab === 'groups' ? 'Search item groups...' : 'Search items by code or name...'}
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  className="flex-1 h-8 px-2.5 border border-slate-300 rounded text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const q = tagSearch.trim().toLowerCase();
                    if (tagModalTab === 'groups') {
                      const matching = itemGroups
                        .filter((g) => !q || g.name.toLowerCase().includes(q))
                        .map((g) => (g.unit ? `${g.name}-${g.unit}` : g.name));
                      const allSelected = matching.length > 0 && matching.every((t) => selectedTags.includes(t));
                      setSelectedTags((prev) =>
                        allSelected
                          ? prev.filter((t) => !matching.includes(t))
                          : Array.from(new Set([...prev, ...matching]))
                      );
                    } else {
                      const matching = itemsList
                        .filter(
                          (it) =>
                            !q ||
                            (it.item_code || '').toLowerCase().includes(q) ||
                            (it.name || '').toLowerCase().includes(q)
                        )
                        .map((it) => `${it.item_code} - ${it.name}`);
                      const allSelected = matching.length > 0 && matching.every((t) => selectedTags.includes(t));
                      setSelectedTags((prev) =>
                        allSelected
                          ? prev.filter((t) => !matching.includes(t))
                          : Array.from(new Set([...prev, ...matching]))
                      );
                    }
                  }}
                  className="h-8 px-3 border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded font-semibold whitespace-nowrap cursor-pointer"
                >
                  Select All
                </button>
              </div>
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded">
                {tagModalTab === 'groups' ? (
                  <>
                    {itemGroups
                      .filter((g) => !tagSearch.trim() || g.name.toLowerCase().includes(tagSearch.trim().toLowerCase()))
                      .map((g) => {
                        const tagVal = g.unit ? `${g.name}-${g.unit}` : g.name;
                        const checked = selectedTags.includes(tagVal);
                        return (
                          <label key={g.id} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedTags((prev) =>
                                  checked ? prev.filter((x) => x !== tagVal) : [...prev, tagVal]
                                )
                              }
                              className="w-3.5 h-3.5 accent-[#0b3b95]"
                            />
                            <span className="text-slate-800">{tagVal}</span>
                          </label>
                        );
                      })}
                    {itemGroups.length === 0 && (
                      <div className="p-4 text-center text-slate-400">No item groups found</div>
                    )}
                  </>
                ) : (
                  <>
                    {itemsList
                      .filter((it) => {
                        const q = tagSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          (it.item_code || '').toLowerCase().includes(q) ||
                          (it.name || '').toLowerCase().includes(q)
                        );
                      })
                      .slice(0, 200)
                      .map((it) => {
                        const tagVal = `${it.item_code} - ${it.name}`;
                        const checked = selectedTags.includes(tagVal);
                        return (
                          <label key={it.id} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedTags((prev) =>
                                  checked ? prev.filter((x) => x !== tagVal) : [...prev, tagVal]
                                )
                              }
                              className="w-3.5 h-3.5 accent-[#0b3b95]"
                            />
                            <span className="font-mono font-semibold text-blue-700">{it.item_code}</span>
                            <span className="text-slate-800 truncate">{it.name}</span>
                          </label>
                        );
                      })}
                    {itemsList.length === 0 && (
                      <div className="p-4 text-center text-slate-400">No items found</div>
                    )}
                  </>
                )}
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-500">{selectedTags.length} selected</span>
                <button
                  type="button"
                  onClick={() => setIsTagModalOpen(false)}
                  className="px-4 py-1.5 bg-[#0b3b95] text-white rounded font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // VIEW 1: QUALITY | CRITICAL TO QUALITY LIST (Matches Image 1)
  // ============================================================================
  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col">
      {notification && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg shadow-lg border text-xs font-medium ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Top Breadcrumb & Actions */}
      <div className="px-6 pt-4 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-base font-semibold text-slate-500">Quality</span>
          <span className="text-base text-slate-300">|</span>
          <span className="text-base font-bold text-slate-800">Critical to Quality</span>
          <button
            type="button"
            onClick={fetchIssues}
            disabled={loading}
            title="Refresh"
            className="ml-1 text-blue-600 hover:text-blue-800 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setIsMoreMenuOpen((v) => !v)}
              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
              title="More Options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {isMoreMenuOpen && (
              <div className="absolute right-0 mt-1 w-48 bg-white border border-slate-200 rounded-md shadow-lg py-1 z-30 text-xs">
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={handleBulkDelete}
                  className={`w-full px-3 py-2 text-left flex items-center gap-2 ${
                    selectedIds.length === 0 ? 'text-slate-300 cursor-not-allowed' : 'text-rose-600 hover:bg-rose-50'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({selectedIds.length})</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenNew}
            className="bg-[#0b3b95] hover:bg-[#082b6e] text-white font-bold text-xs px-3.5 py-1.5 rounded flex items-center gap-1 shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>NEW</span>
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="px-6 border-b border-slate-200 flex items-center gap-6 text-xs">
        <button
          type="button"
          onClick={() => {
            setActiveTab('site');
            setPage(1);
          }}
          className={`py-2.5 font-semibold border-b-2 transition-colors ${
            activeTab === 'site'
              ? 'text-blue-700 border-blue-600'
              : 'text-slate-500 border-transparent hover:text-slate-800'
          }`}
        >
          {siteDisplayName}({issues.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('all');
            setPage(1);
          }}
          className={`py-2.5 font-semibold border-b-2 transition-colors ${
            activeTab === 'all'
              ? 'text-blue-700 border-blue-600'
              : 'text-slate-500 border-transparent hover:text-slate-800'
          }`}
        >
          All Issues
        </button>
      </div>

      {/* Table */}
      <div className="p-4 flex-1">
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-white border-b border-slate-200 text-slate-700 font-semibold select-none">
                <th className="w-10 px-3 py-2.5 text-center border-r border-slate-100">
                  <input
                    type="checkbox"
                    checked={paginatedIssues.length > 0 && selectedIds.length === paginatedIssues.length}
                    onChange={() =>
                      setSelectedIds(
                        paginatedIssues.length > 0 && selectedIds.length === paginatedIssues.length
                          ? []
                          : paginatedIssues.map((i) => i.id)
                      )
                    }
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                  />
                </th>

                {[
                  { key: 'label', label: 'Label', sortKey: 'label' as const },
                  { key: 'department', label: 'Department', sortKey: 'department' as const },
                  { key: 'severity', label: 'Severity', sortKey: 'severity' as const },
                ].map((col) => (
                  <th key={col.key} className="px-4 py-2.5 border-r border-slate-100 align-top">
                    <div className="flex items-center justify-between gap-2">
                      <span>{col.label}</span>
                      <div className="flex items-center gap-1 text-slate-400">
                        <span onClick={() => handleSort(col.sortKey)} className="cursor-pointer hover:text-slate-600">
                          {sortCol === col.sortKey ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <Search
                          onClick={() => toggleSearch(col.key)}
                          className={`w-3.5 h-3.5 cursor-pointer ${
                            colFilters[col.key] ? 'text-blue-600' : 'hover:text-slate-600'
                          }`}
                        />
                      </div>
                    </div>
                    {colSearchOpen[col.key] && (
                      <input
                        type="text"
                        placeholder={`Filter ${col.label.toLowerCase()}...`}
                        value={colFilters[col.key] || ''}
                        onChange={(e) => setColFilters({ ...colFilters, [col.key]: e.target.value })}
                        className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    )}
                  </th>
                ))}

                <th className="px-4 py-2.5 border-r border-slate-100">Tags</th>

                {[
                  { key: 'created', label: 'Created', sortKey: 'created_at' as const },
                  { key: 'updated', label: 'Last Updated', sortKey: 'updated_at' as const },
                ].map((col) => (
                  <th key={col.key} className="px-4 py-2.5 border-r border-slate-100 align-top">
                    <div className="flex items-center justify-between gap-2">
                      <span>{col.label}</span>
                      <div className="flex items-center gap-1 text-slate-400">
                        <span onClick={() => handleSort(col.sortKey)} className="cursor-pointer hover:text-slate-600">
                          <ArrowUpDown className="w-3.5 h-3.5" />
                        </span>
                        <Search
                          onClick={() => toggleSearch(col.key)}
                          className={`w-3.5 h-3.5 cursor-pointer ${
                            colFilters[col.key] ? 'text-blue-600' : 'hover:text-slate-600'
                          }`}
                        />
                      </div>
                    </div>
                    {colSearchOpen[col.key] && (
                      <input
                        type="text"
                        placeholder={`Filter ${col.label.toLowerCase()}...`}
                        value={colFilters[col.key] || ''}
                        onChange={(e) => setColFilters({ ...colFilters, [col.key]: e.target.value })}
                        className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    )}
                  </th>
                ))}

                <th className="w-20 px-4 py-2.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Loading quality issues...
                  </td>
                </tr>
              ) : paginatedIssues.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No quality issues found. Click <span className="font-bold text-slate-600">+ NEW</span> to add one.
                  </td>
                </tr>
              ) : (
                paginatedIssues.map((row) => {
                  const checked = selectedIds.includes(row.id);
                  return (
                    <tr key={row.id} className={`hover:bg-blue-50/30 ${checked ? 'bg-blue-50/50' : ''}`}>
                      <td className="px-3 py-3 text-center border-r border-slate-100">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              checked ? prev.filter((x) => x !== row.id) : [...prev, row.id]
                            )
                          }
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3 border-r border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(row)}
                          className="font-semibold text-[#1E63C4] hover:underline text-left cursor-pointer"
                        >
                          {row.label}
                        </button>
                      </td>
                      <td className="px-4 py-3 border-r border-slate-100">{row.department}</td>
                      <td className="px-4 py-3 border-r border-slate-100">{row.severity}</td>
                      <td className="px-4 py-3 border-r border-slate-100 max-w-[220px] truncate text-slate-600">
                        {row.tags && row.tags.length > 0 ? row.tags.join(', ') : '-'}
                      </td>
                      <td className="px-4 py-3 border-r border-slate-100">
                        <div className="font-semibold text-slate-800">{row.created_by || '-'}</div>
                        <div className="text-[11px] text-slate-400">{formatDateTime(row.created_at)}</div>
                      </td>
                      <td className="px-4 py-3 border-r border-slate-100">
                        <div className="font-semibold text-slate-800">{row.updated_by || '-'}</div>
                        <div className="text-[11px] text-slate-400">{formatDateTime(row.updated_at)}</div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteOne(row.id)}
                          title="Delete"
                          className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-end gap-2 mt-3 text-xs">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2.5 py-1 border border-blue-500 text-blue-700 font-semibold rounded">
            {page}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
