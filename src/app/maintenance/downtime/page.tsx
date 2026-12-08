'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSite } from '@/context/SiteContext';
import {
  AlertTriangle,
  Plus,
  RefreshCw,
  Clock,
  Cpu,
  Search,
  Filter,
} from 'lucide-react';
import AddDowntimeModal from '@/components/AddDowntimeModal';

export default function DowntimePage() {
  const { activeSite, selectedSite } = useSite();
  const siteId = activeSite?.id || selectedSite?.id || 'ALL';

  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Dropdown data for AddDowntimeModal
  const [machines, setMachines] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [faultNatures] = useState<any[]>([
    { id: 'FN-1', code: 'MECH', name: 'Mechanical Breakdown' },
    { id: 'FN-2', code: 'ELEC', name: 'Electrical Fault' },
    { id: 'FN-3', code: 'HYDR', name: 'Hydraulic Leakage / Pressure Drop' },
    { id: 'FN-4', code: 'PNEU', name: 'Pneumatics Failure' },
    { id: 'FN-5', code: 'OPER', name: 'Operator Error / Jam' },
  ]);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (siteId && siteId !== 'ALL') q.set('site_id', siteId);

      const res = await fetch(`/api/v1/downtime-events?${q.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setEvents(json.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch downtime events:', err);
    } finally {
      setLoading(false);
    }
  }, [siteId]);

  const fetchAuxiliaryData = useCallback(async () => {
    try {
      const [mRes, dRes, eRes] = await Promise.all([
        fetch('/api/v1/machines'),
        fetch('/api/v1/departments'),
        fetch('/api/v1/employees'),
      ]);

      if (mRes.ok) {
        const mJson = await mRes.json();
        const rawM = mJson.data || mJson.machines || [];
        setMachines(
          rawM.map((m: any) => ({
            id: m.id,
            code: m.name,
            name: m.path || m.name,
            criticality: m.level === 0 ? 'A' : 'B',
            liveStatus: 'RUNNING',
          }))
        );
      }

      if (dRes.ok) {
        const dJson = await dRes.json();
        const rawD = dJson.data || [];
        setDepartments(
          rawD.map((d: any) => ({
            id: d.id,
            code: d.code || d.name.slice(0, 4).toUpperCase(),
            name: d.name,
          }))
        );
      }

      if (eRes.ok) {
        const eJson = await eRes.json();
        const rawE = eJson.data || [];
        setEmployees(
          rawE.map((e: any) => ({
            id: e.id,
            firstName: e.name.split(' ')[0] || e.name,
            lastName: e.name.split(' ').slice(1).join(' ') || '',
            employeeCode: e.empCode || 'EMP-100',
          }))
        );
      }
    } catch (err) {
      console.error('Failed to fetch aux data:', err);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  useEffect(() => {
    fetchAuxiliaryData();
  }, [fetchAuxiliaryData]);

  const filteredEvents = events.filter((ev) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      ev.reason?.toLowerCase().includes(term) ||
      ev.category?.toLowerCase().includes(term) ||
      (ev.machine?.name && ev.machine.name.toLowerCase().includes(term))
    );
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 p-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-600">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Machine Breakdown &amp; Downtime Register</h1>
              <p className="text-xs text-slate-500">
                Log stoppage incidents, track MTTR recovery duration, and categorize root causes
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={fetchEvents}
            className="p-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-600 hover:text-slate-900 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-colors shadow-2xs"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Log Breakdown Event</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white border border-slate-200 p-3 rounded-2xl flex items-center space-x-3 shadow-2xs">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search by reason, category, or machine..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-transparent text-xs text-slate-800 placeholder-slate-400 focus:outline-none"
        />
      </div>

      {/* Events Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 uppercase text-[10px] tracking-wider font-semibold">
                <th className="py-3 px-4">Event Date</th>
                <th className="py-3 px-4">Machine Asset</th>
                <th className="py-3 px-4">Reason / Symptom</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Recorded By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-500">
                    Loading Downtime Register...
                  </td>
                </tr>
              ) : filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-500">
                    No downtime incidents recorded. Plant assets operating normally.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-700 font-medium">
                      {new Date(ev.startedAt).toLocaleString('en-IN', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{ev.machine?.name || 'MCH-Asset'}</div>
                      <div className="text-[10px] text-slate-500">{ev.machine?.path || ''}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-800 font-medium">{ev.reason}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ev.category === 'BREAKDOWN'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {ev.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 font-bold">
                      {ev.durationMin ? `${ev.durationMin} mins` : 'Ongoing'}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{ev.recordedBy || 'System'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Downtime Modal Component */}
      <AddDowntimeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        machines={machines}
        departments={departments}
        faultNatures={faultNatures}
        employees={employees}
        siteId={siteId}
        onDowntimeAdded={() => {
          fetchEvents();
        }}
      />
    </div>
  );
}
