'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSite } from '@/context/SiteContext';
import { Activity, RefreshCw } from 'lucide-react';
import KpiDashboard from '@/components/KpiDashboard';
import AddDowntimeModal from '@/components/AddDowntimeModal';

export default function MaintenanceKpisPage() {
  const { activeSite, selectedSite } = useSite();
  const siteId = activeSite?.id || selectedSite?.id || 'ALL';

  const [loading, setLoading] = useState(true);
  const [kpiData, setKpiData] = useState<any | null>(null);
  const [badActors, setBadActors] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [isDowntimeModalOpen, setIsDowntimeModalOpen] = useState(false);

  // Aux state for modal
  const [departments, setDepartments] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [faultNatures] = useState<any[]>([
    { id: 'FN-1', code: 'MECH', name: 'Mechanical Breakdown' },
    { id: 'FN-2', code: 'ELEC', name: 'Electrical Fault' },
    { id: 'FN-3', code: 'HYDR', name: 'Hydraulic Leakage / Pressure Drop' },
  ]);

  const fetchKpis = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (siteId && siteId !== 'ALL') q.set('site_id', siteId);

      const res = await fetch(`/api/v1/reports/maintenance-kpis?${q.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setKpiData(json.data?.kpi || null);
        setBadActors(json.data?.badActors || []);
        setMachines(json.data?.machines || []);
      }
    } catch (err) {
      console.error('Failed to fetch maintenance KPIs:', err);
    } finally {
      setLoading(false);
    }
  }, [siteId]);

  const fetchAuxData = useCallback(async () => {
    try {
      const [dRes, eRes] = await Promise.all([
        fetch('/api/v1/departments'),
        fetch('/api/v1/employees'),
      ]);
      if (dRes.ok) {
        const dJson = await dRes.json();
        setDepartments(dJson.data || []);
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
    fetchKpis();
    fetchAuxData();
  }, [fetchKpis, fetchAuxData]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 p-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-600">
              <Activity className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Plant Maintenance Intelligence &amp; Reliability KPIs</h1>
              <p className="text-xs text-slate-500">
                Continuous MTBF, MTTR, Plant Asset Availability %, and Bad Actor Pareto analysis
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={fetchKpis}
            className="p-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-600 hover:text-slate-900 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-colors shadow-2xs"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20 text-slate-400 text-sm">
          Calculating MTBF, MTTR, and Availability metrics...
        </div>
      ) : (
        /* KpiDashboard Component */
        <KpiDashboard
          kpi={kpiData}
          badActors={badActors}
          machines={machines}
          onAddDowntimeClick={() => setIsDowntimeModalOpen(true)}
        />
      )}

      {/* Add Downtime Modal */}
      <AddDowntimeModal
        isOpen={isDowntimeModalOpen}
        onClose={() => setIsDowntimeModalOpen(false)}
        machines={machines}
        departments={departments}
        faultNatures={faultNatures}
        employees={employees}
        siteId={siteId}
        onDowntimeAdded={() => {
          fetchKpis();
        }}
      />
    </div>
  );
}
