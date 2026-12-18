'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Gauge,
  Plus,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Clock,
  Search,
  Filter,
  Wrench,
  ArrowRightLeft,
  XCircle,
  FileText,
  Calendar,
  Layers,
  Truck,
  TrendingDown,
  ShieldAlert,
  HelpCircle,
  Eye,
  Check,
  X,
  History,
  Pencil,
  Power,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';
import { resolveSiteType } from '@/lib/site-helpers';
import SearchableItemSelect from '@/components/SearchableItemSelect';
import { getVehicleSameDayIssuedItems, toLocalDateKey } from '@/lib/vehicle-outward-items';

export default function VehicleItemLifePage() {
  const { activeSiteId, activeSite, sites } = useSiteContext();
  const hasHqSite = sites.some((s: any) => resolveSiteType(s) === 'HQ');
  const activeSiteType = activeSite ? resolveSiteType(activeSite) : 'HQ';
  const isHqContext = hasHqSite
    ? !activeSiteId || activeSiteId === 'ALL' || activeSiteType === 'HQ'
    : !activeSiteId || activeSiteId === 'ALL';

  const [activeTab, setActiveTab] = useState<
    'ACTIVE_ITEMS' | 'METER_READINGS' | 'PREMATURE_FAILURES' | 'RELIABILITY_REPORT' | 'VEHICLES'
  >('ACTIVE_ITEMS');

  const [loading, setLoading] = useState(false);
  const [metrics, setMetrics] = useState<any>(null);
  const [installations, setInstallations] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [itemsCatalog, setItemsCatalog] = useState<any[]>([]);
  const [outwardTxns, setOutwardTxns] = useState<any[]>([]);
  const [hourLogs, setHourLogs] = useState<any[]>([]);
  const [selectedVehicleForLogs, setSelectedVehicleForLogs] = useState<string>('');
  const [failuresReport, setFailuresReport] = useState<any>(null);
  const [reliabilityReport, setReliabilityReport] = useState<any[]>([]);

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [vehicleFilter, setVehicleFilter] = useState('ALL');

  // Modals state
  const [isMeterModalOpen, setIsMeterModalOpen] = useState(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [isFailureModalOpen, setIsFailureModalOpen] = useState(false);
  const [isReplaceModalOpen, setIsReplaceModalOpen] = useState(false);
  const [isInvestigateModalOpen, setIsInvestigateModalOpen] = useState(false);
  const [isAddVehicleModalOpen, setIsAddVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<any>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [statusLogs, setStatusLogs] = useState<any[]>([]);
  const [statusLogFilterVehicle, setStatusLogFilterVehicle] = useState<string>('ALL');
  const [statusToggleTarget, setStatusToggleTarget] = useState<{
    vehicle: any;
    nextStatus: 'ACTIVE' | 'INACTIVE';
  } | null>(null);
  const [statusToggleReason, setStatusToggleReason] = useState('');
  const [submittingStatusToggle, setSubmittingStatusToggle] = useState(false);
  const [statusLogVehicle, setStatusLogVehicle] = useState<any>(null);
  const [vehicleStatusHistory, setVehicleStatusHistory] = useState<any[]>([]);
  const [loadingVehicleLogs, setLoadingVehicleLogs] = useState(false);

  // Selected records for modals
  const [selectedInstallation, setSelectedInstallation] = useState<any>(null);
  const [selectedFailure, setSelectedFailure] = useState<any>(null);

  // Form states
  const [meterForm, setMeterForm] = useState({
    vehicleId: '',
    meterReading: '',
    readingDatetime: new Date().toISOString().slice(0, 16),
    isAdjustment: false,
    adjustmentReason: '',
    notes: '',
  });

  const [installForm, setInstallForm] = useState({
    vehicleId: '',
    itemId: '',
    issueId: '',
    position: '',
    serialNumber: '',
    batchNumber: '',
    installMeter: '',
    installedAt: toLocalDateKey(new Date()),
    expectedLifeHours: '',
    warningThresholdPct: '80',
    earlyFailureThresholdPct: '80',
    maxCalendarDays: '',
    notes: '',
  });

  const [failureForm, setFailureForm] = useState({
    failureMeter: '',
    failureDatetime: new Date().toISOString().slice(0, 16),
    failureType: 'WORN_OUT',
    symptoms: '',
    suspectedCause: '',
    confirmedRootCause: '',
    actionTaken: 'REPLACED',
    warrantyClaimStatus: 'NOT_APPLICABLE',
    failureCost: '0',
    downtimeHours: '0',
    supplierFeedback: '',
  });

  const [replaceForm, setReplaceForm] = useState({
    replacementMeter: '',
    replacementDatetime: new Date().toISOString().slice(0, 16),
    newSerialNumber: '',
    newBatchNumber: '',
    position: '',
    remarks: '',
  });

  const [investigateForm, setInvestigateForm] = useState({
    confirmedRootCause: 'MANUFACTURING_DEFECT',
    investigationStatus: 'CONFIRMED',
    actionTaken: 'REPLACED',
    warrantyClaimStatus: 'CLAIMED',
    failureCost: '0',
    downtimeHours: '0',
    supplierFeedback: '',
  });

  const [vehicleForm, setVehicleForm] = useState({
    vehicleNumber: '',
    name: '',
    model: '',
    type: 'EXCAVATOR',
    siteId: '',
    currentMeterReading: '',
    meterUnit: 'HOURS',
  });

  // Notification
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 5000);
  };

  // ─────────────────────────────────────────────────────────────────────────
  // Data Fetching
  // ─────────────────────────────────────────────────────────────────────────

  const loadAllData = async () => {
    setLoading(true);
    try {
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `?site_id=${activeSiteId}` : '';

      const [metricsRes, instRes, vehRes, itemsRes, outTxnsRes, failRes, relRes, statusLogsRes] = await Promise.all([
        fetch(`/api/v1/reports/vehicle-item-life-dashboard${siteQuery}`),
        fetch(`/api/v1/installations${siteQuery}`),
        fetch(`/api/v1/vehicles${siteQuery}`),
        fetch(`/api/v1/items?page_size=5000${activeSiteId && activeSiteId !== 'ALL' ? `&site_id=${activeSiteId}` : ''}`),
        fetch(`/api/v1/transactions?direction=OUTWARD${activeSiteId && activeSiteId !== 'ALL' ? `&site_id=${activeSiteId}` : ''}`),
        fetch(`/api/v1/reports/premature-failures${siteQuery}`),
        fetch(`/api/v1/reports/item-reliability${siteQuery}`),
        fetch(`/api/v1/vehicles/status-logs${siteQuery}`),
      ]);

      if (metricsRes.ok) {
        const d = await metricsRes.json();
        setMetrics(d.data);
      }
      if (instRes.ok) {
        const d = await instRes.json();
        setInstallations(d.data || []);
      }
      if (vehRes.ok) {
        const d = await vehRes.json();
        const vList = d.data || [];
        setVehicles(vList);
        if (vList.length > 0 && !selectedVehicleForLogs) {
          setSelectedVehicleForLogs(vList[0].id);
        }
      }
      if (itemsRes.ok) {
        const d = await itemsRes.json();
        setItemsCatalog(d.data || []);
      }
      if (outTxnsRes.ok) {
        const d = await outTxnsRes.json();
        setOutwardTxns(d.data || []);
      }
      if (failRes.ok) {
        const d = await failRes.json();
        setFailuresReport(d.data);
      }
      if (relRes.ok) {
        const d = await relRes.json();
        setReliabilityReport(d.data?.report || []);
      }
      if (statusLogsRes && statusLogsRes.ok) {
        const d = await statusLogsRes.json();
        setStatusLogs(d.data || []);
      }
    } catch (err: any) {
      showNotification(err.message || 'Error loading dashboard data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [activeSiteId]);

  // Load Hour Logs when a vehicle is selected
  useEffect(() => {
    if (selectedVehicleForLogs) {
      fetch(`/api/v1/vehicles/${selectedVehicleForLogs}/hour-readings`)
        .then((res) => res.json())
        .then((d) => setHourLogs(d.data || []))
        .catch(console.error);
    }
  }, [selectedVehicleForLogs]);

  // ─────────────────────────────────────────────────────────────────────────
  // Actions
  // ─────────────────────────────────────────────────────────────────────────

  const handleMeterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/v1/vehicles/${meterForm.vehicleId}/hour-readings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meter_reading: parseFloat(meterForm.meterReading),
          reading_datetime: meterForm.readingDatetime,
          is_adjustment: meterForm.isAdjustment,
          adjustment_reason: meterForm.adjustmentReason,
          notes: meterForm.notes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to submit meter reading');

      showNotification(`Meter reading updated! Added ${data.data.hoursRun} running hours.`);
      setIsMeterModalOpen(false);
      loadAllData();
      if (selectedVehicleForLogs === meterForm.vehicleId) {
        fetch(`/api/v1/vehicles/${meterForm.vehicleId}/hour-readings`)
          .then((r) => r.json())
          .then((d) => setHourLogs(d.data || []));
      }
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  const selectedInstallVehicle = React.useMemo(
    () => vehicles.find((v) => v.id === installForm.vehicleId) || null,
    [vehicles, installForm.vehicleId]
  );

  const vehicleSameDayIssuedOptions = React.useMemo(
    () =>
      getVehicleSameDayIssuedItems({
        outwardTxns,
        vehicleNumber: selectedInstallVehicle?.vehicleNumber,
        targetDate: installForm.installedAt || toLocalDateKey(new Date()),
      }),
    [outwardTxns, selectedInstallVehicle?.vehicleNumber, installForm.installedAt]
  );

  const handleInstallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!installForm.itemId) {
      showNotification('Please select a Component Item issued to this vehicle today', 'error');
      return;
    }
    try {
      const res = await fetch('/api/v1/installations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicle_id: installForm.vehicleId,
          item_id: installForm.itemId,
          issue_id: installForm.issueId || undefined,
          position: installForm.position,
          serial_number: installForm.serialNumber,
          batch_number: installForm.batchNumber,
          install_meter: installForm.installMeter ? parseFloat(installForm.installMeter) : undefined,
          installed_at: installForm.installedAt,
          expected_life_hours: installForm.expectedLifeHours ? parseFloat(installForm.expectedLifeHours) : undefined,
          warning_threshold_pct: installForm.warningThresholdPct ? parseFloat(installForm.warningThresholdPct) : undefined,
          early_failure_threshold_pct: installForm.earlyFailureThresholdPct ? parseFloat(installForm.earlyFailureThresholdPct) : undefined,
          max_calendar_days: installForm.maxCalendarDays ? parseInt(installForm.maxCalendarDays) : undefined,
          notes: installForm.notes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to create installation');

      showNotification(`Item successfully installed on vehicle (Record: ${data.data.installationNo})`);
      setIsInstallModalOpen(false);
      loadAllData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  const handleFailureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInstallation) return;

    try {
      const res = await fetch(`/api/v1/installations/${selectedInstallation.id}/failures`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          failure_meter: parseFloat(failureForm.failureMeter),
          failure_datetime: failureForm.failureDatetime,
          failure_type: failureForm.failureType,
          symptoms: failureForm.symptoms,
          suspected_cause: failureForm.suspectedCause,
          confirmed_root_cause: failureForm.confirmedRootCause || undefined,
          action_taken: failureForm.actionTaken,
          warranty_claim_status: failureForm.warrantyClaimStatus,
          failure_cost: parseFloat(failureForm.failureCost) || 0,
          downtime_hours: parseFloat(failureForm.downtimeHours) || 0,
          supplier_feedback: failureForm.supplierFeedback,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to register failure');

      const isPremature = data.data.classification?.isPremature;
      showNotification(
        `Failure registered. ${isPremature ? '⚠️ PREMATURE FAILURE FLAGGED (Loss: ' + data.data.classification.prematureLossHours + ' hrs)' : 'Standard failure recorded.'}`,
        isPremature ? 'error' : 'success'
      );
      setIsFailureModalOpen(false);
      loadAllData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  const handleReplaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInstallation) return;

    try {
      const res = await fetch(`/api/v1/installations/${selectedInstallation.id}/replace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          replacement_meter: parseFloat(replaceForm.replacementMeter),
          replacement_datetime: replaceForm.replacementDatetime,
          new_serial_number: replaceForm.newSerialNumber,
          new_batch_number: replaceForm.newBatchNumber,
          position: replaceForm.position || selectedInstallation.position,
          remarks: replaceForm.remarks,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to replace item');

      showNotification(`Item replaced! New installation created (${data.data.newInstallation.installationNo})`);
      setIsReplaceModalOpen(false);
      loadAllData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  const openAddVehicleModal = () => {
    setEditingVehicle(null);
    setVehicleForm({
      vehicleNumber: '',
      name: '',
      model: '',
      type: 'EXCAVATOR',
      siteId: activeSiteId && activeSiteId !== 'ALL' && !isHqContext ? activeSiteId : '',
      currentMeterReading: '',
      meterUnit: 'HOURS',
    });
    setIsAddVehicleModalOpen(true);
  };

  const openEditVehicleModal = (v: any) => {
    setEditingVehicle(v);
    setVehicleForm({
      vehicleNumber: v.vehicleNumber || '',
      name: v.name || '',
      model: v.model || '',
      type: v.type || 'EXCAVATOR',
      siteId: v.siteId || v.site?.id || '',
      currentMeterReading:
        v.currentMeterReading !== undefined && v.currentMeterReading !== null
          ? String(v.currentMeterReading)
          : '',
      meterUnit: v.meterUnit || 'HOURS',
    });
    setIsAddVehicleModalOpen(true);
  };

  const handleAddVehicleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNumber = vehicleForm.vehicleNumber.trim();
    if (!trimmedNumber) {
      showNotification('Vehicle Number is required', 'error');
      return;
    }
    if (vehicleForm.currentMeterReading === '' || vehicleForm.currentMeterReading === null) {
      showNotification('Meter Reading is required', 'error');
      return;
    }
    const parsedMeter = parseFloat(vehicleForm.currentMeterReading);
    if (!Number.isFinite(parsedMeter) || parsedMeter < 0) {
      showNotification('Meter Reading must be a valid non-negative number', 'error');
      return;
    }

    const effectiveSiteId =
      vehicleForm.siteId || (activeSiteId && activeSiteId !== 'ALL' && !isHqContext ? activeSiteId : undefined);

    try {
      const isEdit = Boolean(editingVehicle);
      const url = isEdit ? `/api/v1/vehicles/${editingVehicle.id}` : '/api/v1/vehicles';
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicle_number: trimmedNumber,
          name: vehicleForm.name,
          model: vehicleForm.model,
          type: vehicleForm.type,
          site_id: effectiveSiteId || null,
          current_meter_reading: parsedMeter,
          meter_unit: vehicleForm.meterUnit,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || `Failed to ${isEdit ? 'update' : 'add'} vehicle`);

      showNotification(
        `Vehicle ${data.data.vehicleNumber} ${isEdit ? 'updated' : 'created'} successfully`
      );
      setIsAddVehicleModalOpen(false);
      setEditingVehicle(null);
      loadAllData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  const handleConfirmStatusToggle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusToggleTarget) return;
    setSubmittingStatusToggle(true);
    try {
      const { vehicle, nextStatus } = statusToggleTarget;
      const res = await fetch(`/api/v1/vehicles/${vehicle.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          status_reason: statusToggleReason.trim() || undefined,
          caller_site_id: activeSiteId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to update vehicle status');
      }
      showNotification(
        `Vehicle ${vehicle.vehicleNumber} marked ${nextStatus === 'ACTIVE' ? 'Active' : 'Non-Active'}`
      );
      setStatusToggleTarget(null);
      setStatusToggleReason('');
      loadAllData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingStatusToggle(false);
    }
  };

  const openVehicleStatusLogModal = async (v: any) => {
    setStatusLogVehicle(v);
    setVehicleStatusHistory([]);
    setLoadingVehicleLogs(true);
    try {
      const res = await fetch(`/api/v1/vehicles/${v.id}/status-logs`);
      if (res.ok) {
        const d = await res.json();
        setVehicleStatusHistory(d.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch vehicle status logs:', err);
    } finally {
      setLoadingVehicleLogs(false);
    }
  };

  // Filtered active items
  const filteredInstallations = installations.filter((inst) => {
    const matchesSearch =
      inst.item?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inst.item?.itemCode?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inst.vehicle?.vehicleNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inst.installationNo?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inst.serialNumber?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus =
      statusFilter === 'ALL'
        ? true
        : statusFilter === 'DUE'
        ? inst.calculatedLife?.isDue
        : inst.calculatedLife?.status === statusFilter || inst.status === statusFilter;

    const matchesVehicle =
      vehicleFilter === 'ALL' || inst.vehicleId === vehicleFilter;

    return matchesSearch && matchesStatus && matchesVehicle;
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-6 text-slate-800">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-600 rounded-lg text-white shadow-sm">
              <Gauge className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Vehicle Item Life & Failure Monitoring
              </h1>
              <p className="text-sm text-slate-500">
                Operating hour tracking, life-cycle alerts, premature failure analysis, and replacement history
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              if (vehicles.length > 0) {
                setMeterForm((prev) => ({
                  ...prev,
                  vehicleId: vehicles[0].id,
                  meterReading: vehicles[0].currentMeterReading?.toString() || '0',
                }));
              }
              setIsMeterModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium shadow-sm transition-colors"
          >
            <Clock className="w-4 h-4" />
            Record Meter Reading
          </button>

          <button
            onClick={() => {
              const todayKey = toLocalDateKey(new Date());
              setInstallForm((prev) => ({
                ...prev,
                vehicleId: vehicles[0]?.id || '',
                installMeter: vehicles[0]?.currentMeterReading?.toString() || '0',
                itemId: '',
                issueId: '',
                installedAt: todayKey,
              }));
              const siteParam = activeSiteId && activeSiteId !== 'ALL' ? `&site_id=${activeSiteId}` : '';
              fetch(`/api/v1/transactions?direction=OUTWARD${siteParam}`)
                .then((r) => (r.ok ? r.json() : null))
                .then((d) => {
                  if (d?.data) setOutwardTxns(d.data);
                })
                .catch(() => {});
              setIsInstallModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Install Component
          </button>

          <button
            onClick={loadAllData}
            disabled={loading}
            className="p-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-slate-600 transition-colors"
            title="Refresh Data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* NOTIFICATION TOAST */}
      {notification && (
        <div
          className={`mb-6 p-4 rounded-lg flex items-center justify-between text-sm shadow-sm ${
            notification.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600" />
            )}
            <span>{notification.message}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TOP KPI METRICS CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Items in Service</p>
            <p className="text-3xl font-bold text-slate-900 mt-1">{metrics?.itemsInService ?? 0}</p>
            <p className="text-xs text-slate-500 mt-1">Installed on {metrics?.vehiclesCount ?? 0} active vehicles</p>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
            <Layers className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-amber-600 uppercase tracking-wider">Replacement Due Soon</p>
            <p className="text-3xl font-bold text-amber-600 mt-1">{metrics?.replacementDueSoon ?? 0}</p>
            <p className="text-xs text-slate-500 mt-1">At or above 80% expected life</p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-lg">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-rose-600 uppercase tracking-wider">Premature Failures</p>
            <p className="text-3xl font-bold text-rose-600 mt-1">{metrics?.prematureFailures ?? 0}</p>
            <p className="text-xs text-slate-500 mt-1">Failed before 80% expected life</p>
          </div>
          <div className="p-3 bg-rose-50 text-rose-600 rounded-lg">
            <TrendingDown className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">Pending Investigations</p>
            <p className="text-3xl font-bold text-indigo-600 mt-1">{metrics?.pendingInvestigations ?? 0}</p>
            <p className="text-xs text-slate-500 mt-1">Root cause analysis open</p>
          </div>
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg">
            <ShieldAlert className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* LIFE STATUS BREAKDOWN PROGRESS BAR */}
      {metrics?.lifeStatus && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs mb-6">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-2">
            <span>Overall Component Health Status</span>
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
                Normal ({metrics.lifeStatus.percentages.normal}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>
                Due Soon ({metrics.lifeStatus.percentages.dueSoon}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block"></span>
                Overdue / Expired ({metrics.lifeStatus.percentages.lifeExpired}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-700 inline-block"></span>
                Premature Failure ({metrics.lifeStatus.percentages.prematureFailure}%)
              </span>
            </div>
          </div>

          <div className="w-full bg-slate-100 rounded-full h-3 flex overflow-hidden">
            <div
              style={{ width: `${metrics.lifeStatus.percentages.normal}%` }}
              className="bg-emerald-500 h-full transition-all"
              title={`Normal: ${metrics.lifeStatus.normal}`}
            />
            <div
              style={{ width: `${metrics.lifeStatus.percentages.dueSoon}%` }}
              className="bg-amber-500 h-full transition-all"
              title={`Due Soon: ${metrics.lifeStatus.dueSoon}`}
            />
            <div
              style={{ width: `${metrics.lifeStatus.percentages.lifeExpired}%` }}
              className="bg-red-600 h-full transition-all"
              title={`Overdue: ${metrics.lifeStatus.lifeExpired}`}
            />
            <div
              style={{ width: `${metrics.lifeStatus.percentages.prematureFailure}%` }}
              className="bg-rose-700 h-full transition-all"
              title={`Premature Failures: ${metrics.lifeStatus.prematureFailure}`}
            />
          </div>
        </div>
      )}

      {/* TAB NAVIGATION */}
      <div className="border-b border-slate-200 mb-6 flex items-center justify-between">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('ACTIVE_ITEMS')}
            className={`pb-3 px-4 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'ACTIVE_ITEMS'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="w-4 h-4" />
            Active Installed Items ({installations.filter((i) => i.status === 'IN_SERVICE').length})
          </button>

          <button
            onClick={() => setActiveTab('METER_READINGS')}
            className={`pb-3 px-4 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'METER_READINGS'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Clock className="w-4 h-4" />
            Running-Hour Logs
          </button>

          <button
            onClick={() => setActiveTab('PREMATURE_FAILURES')}
            className={`pb-3 px-4 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'PREMATURE_FAILURES'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <TrendingDown className="w-4 h-4" />
            Premature Failure Analysis ({failuresReport?.summary?.totalPrematureFailures || 0})
          </button>

          <button
            onClick={() => setActiveTab('RELIABILITY_REPORT')}
            className={`pb-3 px-4 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'RELIABILITY_REPORT'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="w-4 h-4" />
            Item Reliability Report
          </button>

          <button
            onClick={() => setActiveTab('VEHICLES')}
            className={`pb-3 px-4 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'VEHICLES'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Truck className="w-4 h-4" />
            Vehicles Master ({vehicles.length})
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* TAB 1: ACTIVE INSTALLED ITEMS */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeTab === 'ACTIVE_ITEMS' && (
        <div className="space-y-4">
          {/* SEARCH & FILTERS */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search item, vehicle, serial, code..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                <Filter className="w-3.5 h-3.5" /> Filter Status:
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="NORMAL">Normal</option>
                <option value="DUE_SOON">Due Soon (80%+)</option>
                <option value="OVERDUE">Overdue (100%+)</option>
                <option value="IN_SERVICE">All In-Service</option>
                <option value="REPLACED">Replaced (Historical)</option>
                <option value="FAILED">Failed</option>
              </select>

              <select
                value={vehicleFilter}
                onChange={(e) => setVehicleFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">All Vehicles</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vehicleNumber} ({v.name || v.model || 'Vehicle'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* TABLE OF INSTALLED ITEMS */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-slate-700 text-xs uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Installation ID</th>
                    <th className="py-3 px-4">Vehicle</th>
                    <th className="py-3 px-4">Component Item</th>
                    <th className="py-3 px-4">Position / Serial</th>
                    <th className="py-3 px-4 text-right">Install Meter</th>
                    <th className="py-3 px-4 text-right">Current Meter</th>
                    <th className="py-3 px-4 w-44">Life Consumed</th>
                    <th className="py-3 px-4 text-right">Remaining</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInstallations.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">
                        No installed components found matching filters.
                      </td>
                    </tr>
                  ) : (
                    filteredInstallations.map((inst) => {
                      const life = inst.calculatedLife;
                      const statusColor =
                        life?.status === 'OVERDUE'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : life?.status === 'DUE_SOON' || life?.status === 'DUE_NOW'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : inst.status === 'FAILED'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : inst.status === 'REPLACED'
                          ? 'bg-slate-50 text-slate-600 border-slate-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200';

                      return (
                        <tr key={inst.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">
                            {inst.installationNo}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            <div className="flex items-center gap-1.5">
                              <Truck className="w-3.5 h-3.5 text-blue-500" />
                              <span>{inst.vehicle?.vehicleNumber}</span>
                            </div>
                            <span className="text-xs text-slate-400 font-normal">{inst.vehicle?.name || inst.vehicle?.model}</span>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            <div>{inst.item?.name}</div>
                            <span className="text-xs text-slate-400 font-mono">{inst.item?.itemCode}</span>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-medium text-slate-700">{inst.position || '—'}</div>
                            <span className="text-slate-400 font-mono">{inst.serialNumber || 'SN: N/A'}</span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs">
                            {inst.installMeter} hrs
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-900">
                            {inst.status === 'IN_SERVICE' ? `${inst.vehicle?.currentMeterReading} hrs` : `${inst.removeMeter} hrs`}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-between text-xs font-mono mb-1">
                              <span>{life?.hoursUsed} hrs</span>
                              <span className="font-semibold">{life?.governingConsumedPct}%</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div
                                style={{ width: `${Math.min(life?.governingConsumedPct || 0, 100)}%` }}
                                className={`h-full ${
                                  life?.governingConsumedPct >= 100
                                    ? 'bg-red-600'
                                    : life?.governingConsumedPct >= 80
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                                }`}
                              />
                            </div>
                            <span className="text-[10px] text-slate-400">Target: {inst.expectedLifeHoursSnapshot} hrs</span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs font-semibold">
                            {inst.status === 'IN_SERVICE' ? (
                              <span className={life?.remainingHours <= 0 ? 'text-red-600' : life?.remainingHours <= 200 ? 'text-amber-600' : 'text-slate-700'}>
                                {life?.remainingHours} hrs
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold border ${statusColor}`}>
                              {life?.status || inst.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {inst.status === 'IN_SERVICE' && (
                                <>
                                  <button
                                    onClick={() => {
                                      setSelectedInstallation(inst);
                                      setFailureForm((prev) => ({
                                        ...prev,
                                        failureMeter: inst.vehicle?.currentMeterReading?.toString() || '',
                                      }));
                                      setIsFailureModalOpen(true);
                                    }}
                                    className="p-1.5 hover:bg-rose-50 text-rose-600 rounded-md transition-colors"
                                    title="Record Failure"
                                  >
                                    <AlertCircle className="w-4 h-4" />
                                  </button>

                                  <button
                                    onClick={() => {
                                      setSelectedInstallation(inst);
                                      setReplaceForm((prev) => ({
                                        ...prev,
                                        replacementMeter: inst.vehicle?.currentMeterReading?.toString() || '',
                                        position: inst.position || '',
                                      }));
                                      setIsReplaceModalOpen(true);
                                    }}
                                    className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-md transition-colors"
                                    title="Replace Item"
                                  >
                                    <ArrowRightLeft className="w-4 h-4" />
                                  </button>
                                </>
                              )}

                              <button
                                onClick={() => {
                                  setSelectedInstallation(inst);
                                  setIsDetailModalOpen(true);
                                }}
                                className="p-1.5 hover:bg-slate-100 text-slate-600 rounded-md transition-colors"
                                title="View Detail & History"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* TAB 2: METER READINGS & LOGS */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeTab === 'METER_READINGS' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Quick Submit Form */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs h-fit">
            <h2 className="text-base font-bold text-slate-900 mb-1 flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              Manual Running-Hour Entry
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Enter updated vehicle hour meter reading. System validates non-negative hours and updates connected components.
            </p>

            <form onSubmit={handleMeterSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Vehicle</label>
                <select
                  required
                  value={meterForm.vehicleId}
                  onChange={(e) => {
                    const vId = e.target.value;
                    const v = vehicles.find((x) => x.id === vId);
                    setMeterForm((prev) => ({
                      ...prev,
                      vehicleId: vId,
                      meterReading: v?.currentMeterReading?.toString() || '',
                    }));
                    setSelectedVehicleForLogs(vId);
                  }}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select Vehicle...</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vehicleNumber} — {v.name || v.model} (Current: {v.currentMeterReading} hrs)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Meter Reading (Hours)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={meterForm.meterReading}
                  onChange={(e) => setMeterForm({ ...meterForm, meterReading: e.target.value })}
                  placeholder="e.g. 5812.5"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reading Date & Time</label>
                <input
                  type="datetime-local"
                  required
                  value={meterForm.readingDatetime}
                  onChange={(e) => setMeterForm({ ...meterForm, readingDatetime: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-amber-900">
                  <input
                    type="checkbox"
                    checked={meterForm.isAdjustment}
                    onChange={(e) => setMeterForm({ ...meterForm, isAdjustment: e.target.checked })}
                    className="rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span>Authorized Meter Adjustment / Rollover / Replacement</span>
                </label>
                {meterForm.isAdjustment && (
                  <div className="mt-2">
                    <input
                      type="text"
                      placeholder="Reason (e.g. Physical meter replaced, rolled over, calibration reset)"
                      value={meterForm.adjustmentReason}
                      onChange={(e) => setMeterForm({ ...meterForm, adjustmentReason: e.target.value })}
                      className="w-full border border-amber-300 rounded px-2.5 py-1.5 text-xs bg-white"
                      required={meterForm.isAdjustment}
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes / Operator Shift Remarks</label>
                <input
                  type="text"
                  placeholder="Shift 1 regular reading..."
                  value={meterForm.notes}
                  onChange={(e) => setMeterForm({ ...meterForm, notes: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 rounded-lg text-sm shadow-sm transition-colors"
              >
                Submit Meter Reading
              </button>
            </form>
          </div>

          {/* Logs History Table */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Meter Reading Audit Trail</h3>
                <p className="text-xs text-slate-500">History of verified readings for selected vehicle</p>
              </div>
              <select
                value={selectedVehicleForLogs}
                onChange={(e) => setSelectedVehicleForLogs(e.target.value)}
                className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vehicleNumber} ({v.currentMeterReading} hrs)
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-slate-700 text-xs uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Date & Time</th>
                    <th className="py-2.5 px-3 text-right">Previous Reading</th>
                    <th className="py-2.5 px-3 text-right">New Meter Reading</th>
                    <th className="py-2.5 px-3 text-right">Hours Run</th>
                    <th className="py-2.5 px-3">Logged By</th>
                    <th className="py-2.5 px-3">Status / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-xs">
                  {hourLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400 font-sans">
                        No meter readings logged yet for this vehicle.
                      </td>
                    </tr>
                  ) : (
                    hourLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-sans">
                          {new Date(log.readingDatetime).toLocaleDateString()} {new Date(log.readingDatetime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-500">{log.previousReading} hrs</td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900">{log.meterReading} hrs</td>
                        <td className="py-2.5 px-3 text-right text-emerald-600 font-bold">
                          +{log.hoursRun} hrs
                        </td>
                        <td className="py-2.5 px-3 font-sans text-slate-700">{log.enteredBy || 'Operator'}</td>
                        <td className="py-2.5 px-3 font-sans">
                          {log.isAdjustment ? (
                            <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] bg-amber-100 text-amber-800 font-medium">
                              ADJUSTMENT: {log.adjustmentReason}
                            </span>
                          ) : (
                            <span className="text-slate-400">{log.notes || 'Normal Reading'}</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* TAB 3: PREMATURE FAILURE ANALYSIS */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeTab === 'PREMATURE_FAILURES' && (
        <div className="space-y-6">
          {/* Summary Banner */}
          <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="text-lg font-bold text-rose-900 flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-rose-600" />
                Premature Failure Tracking & Root Cause Investigation
              </h2>
              <p className="text-xs text-rose-700 mt-1">
                Items failing before reaching 80% of their expected running hours are automatically captured, classified, and routed to engineering.
              </p>
            </div>
            <div className="flex gap-4">
              <div className="bg-white px-4 py-2 rounded-lg border border-rose-200 text-center">
                <p className="text-[10px] text-slate-400 uppercase font-bold">Total Lost Hours</p>
                <p className="text-xl font-bold text-rose-600">{failuresReport?.summary?.totalHoursLost || 0} hrs</p>
              </div>
              <div className="bg-white px-4 py-2 rounded-lg border border-rose-200 text-center">
                <p className="text-[10px] text-slate-400 uppercase font-bold">Failure Costs</p>
                <p className="text-xl font-bold text-rose-600">₹{failuresReport?.summary?.totalFailureCost || 0}</p>
              </div>
            </div>
          </div>

          {/* Table of Premature Failures */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-slate-700 text-xs uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Vehicle</th>
                    <th className="py-3 px-4">Item</th>
                    <th className="py-3 px-4 text-right">Expected</th>
                    <th className="py-3 px-4 text-right">Achieved</th>
                    <th className="py-3 px-4 text-right">Lost Life</th>
                    <th className="py-3 px-4">Symptoms / Type</th>
                    <th className="py-3 px-4">Confirmed Cause</th>
                    <th className="py-3 px-4">Investigation</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {!failuresReport?.failures || failuresReport.failures.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">
                        No premature failure incidents recorded.
                      </td>
                    </tr>
                  ) : (
                    failuresReport.failures.map((f: any) => (
                      <tr key={f.id} className="hover:bg-rose-50/30">
                        <td className="py-3 px-4 font-mono">
                          {new Date(f.failureDatetime).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {f.installation?.vehicle?.vehicleNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{f.installation?.item?.name}</div>
                          <span className="text-slate-400 font-mono text-[11px]">{f.installation?.item?.itemCode}</span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-500">
                          {f.installation?.expectedLifeHoursSnapshot} hrs
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                          {f.actualLifeHours} hrs ({f.lifeAchievedPct}%)
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-rose-700">
                          -{f.prematureLossHours} hrs
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-800">{f.failureType}</span>
                          <p className="text-slate-500 truncate max-w-xs">{f.symptoms || '—'}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono text-slate-700">{f.confirmedRootCause || 'PENDING'}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              f.investigationStatus === 'CONFIRMED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {f.investigationStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => {
                              setSelectedFailure(f);
                              setInvestigateForm({
                                confirmedRootCause: f.confirmedRootCause || 'MANUFACTURING_DEFECT',
                                investigationStatus: f.investigationStatus || 'CONFIRMED',
                                actionTaken: f.actionTaken || 'REPLACED',
                                warrantyClaimStatus: f.warrantyClaimStatus || 'CLAIMED',
                                failureCost: f.failureCost?.toString() || '0',
                                downtimeHours: f.downtimeHours?.toString() || '0',
                                supplierFeedback: f.supplierFeedback || '',
                              });
                              setIsInvestigateModalOpen(true);
                            }}
                            className="px-2.5 py-1 bg-white border border-slate-200 hover:bg-slate-50 rounded text-slate-700 text-xs font-medium"
                          >
                            Investigate
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* TAB 4: ITEM RELIABILITY REPORT */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeTab === 'RELIABILITY_REPORT' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">Component Reliability Standards Comparison</h3>
            <p className="text-xs text-slate-500">
              Evaluates average actual operating hours against benchmark standard life across completed service intervals.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 text-xs uppercase font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Item Code & Name</th>
                  <th className="py-3 px-4 text-right">Standard Life</th>
                  <th className="py-3 px-4 text-right">Completed Cycles</th>
                  <th className="py-3 px-4 text-right">Average Actual Life</th>
                  <th className="py-3 px-4 text-right">Life Achievement</th>
                  <th className="py-3 px-4 text-right">Early Failure Rate</th>
                  <th className="py-3 px-4 text-center">Reliability Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {reliabilityReport.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No completed item cycles to analyze yet.
                    </td>
                  </tr>
                ) : (
                  reliabilityReport.map((row) => (
                    <tr key={row.itemCode} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {row.itemName} <span className="text-slate-400 font-mono">({row.itemCode})</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">{row.expectedLifeHours} hrs</td>
                      <td className="py-3 px-4 text-right font-mono">{row.completedCount}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">{row.avgActualLife} hrs</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-blue-600">{row.lifeAchievementPct}%</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">{row.earlyFailureRatePct}%</td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                            row.reliabilityStatus === 'GOOD'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : row.reliabilityStatus === 'MODERATE'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {row.reliabilityStatus}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* TAB 5: VEHICLES MASTER */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {activeTab === 'VEHICLES' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Vehicles &amp; Heavy Equipment Fleet</h3>
                <p className="text-xs text-slate-500">
                  Fleet master and current running-hour meter status
                  {isHqContext ? ' • HQ controls vehicle Active / Non-Active status' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={openAddVehicleModal}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Vehicle
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-slate-700 text-xs uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Vehicle Number</th>
                    <th className="py-3 px-4">Name &amp; Model</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Plant Site</th>
                    <th className="py-3 px-4 text-right">Current Meter</th>
                    <th className="py-3 px-4 text-center">Active Items</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {vehicles.map((v) => {
                    const isActive = v.status === 'ACTIVE';
                    return (
                      <tr key={v.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-slate-900 font-mono">{v.vehicleNumber}</td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800">{v.name || '—'}</div>
                          <span className="text-slate-400">{v.model}</span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-700">{v.type}</td>
                        <td className="py-3 px-4">{v.site?.name || 'All Sites'}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 text-sm">
                          {v.currentMeterReading} {v.meterUnit}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-blue-600">
                          {v._count?.installations || 0}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : v.status === 'INACTIVE'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {v.status === 'INACTIVE' ? 'NON-ACTIVE' : v.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditVehicleModal(v)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                              title="Edit vehicle details"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>

                            {isHqContext && (
                              <button
                                type="button"
                                onClick={() => {
                                  setStatusToggleTarget({
                                    vehicle: v,
                                    nextStatus: isActive ? 'INACTIVE' : 'ACTIVE',
                                  });
                                  setStatusToggleReason('');
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                                  isActive
                                    ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
                                title={isActive ? 'Make vehicle Non-Active (HQ)' : 'Make vehicle Active (HQ)'}
                              >
                                <Power className="w-3 h-3" />
                                <span>{isActive ? 'Make Non-Active' : 'Make Active'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openVehicleStatusLogModal(v)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-100 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                              title="View Active / Non-Active Status Log"
                            >
                              <History className="w-3 h-3" />
                              <span>Status Log</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Active / Non-Active Status Log Section */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-600" />
                  <span>Vehicle Active / Non-Active Status Log</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Audit trail of vehicle activation and deactivation actions
                </p>
              </div>
              <select
                value={statusLogFilterVehicle}
                onChange={(e) => setStatusLogFilterVehicle(e.target.value)}
                className="h-8 px-2.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-700"
              >
                <option value="ALL">All Vehicles</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vehicleNumber} ({v.name || v.model || 'Vehicle'})
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Date &amp; Time</th>
                    <th className="py-2.5 px-4">Vehicle</th>
                    <th className="py-2.5 px-4">Plant Site</th>
                    <th className="py-2.5 px-4">Status Change</th>
                    <th className="py-2.5 px-4">Reason</th>
                    <th className="py-2.5 px-4">Changed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(() => {
                    const filteredLogs = statusLogs.filter(
                      (l) => statusLogFilterVehicle === 'ALL' || l.vehicleId === statusLogFilterVehicle
                    );
                    if (filteredLogs.length === 0) {
                      return (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400">
                            No vehicle Active / Non-Active status transitions logged yet.
                          </td>
                        </tr>
                      );
                    }
                    return filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                          {log.vehicle?.vehicleNumber || '—'}
                          {log.vehicle?.name ? (
                            <span className="font-sans font-normal text-slate-500 ml-1.5">
                              ({log.vehicle.name})
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-4">{log.vehicle?.site?.name || 'All Sites'}</td>
                        <td className="py-2.5 px-4">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold text-[10px]">
                              {log.previousStatus === 'INACTIVE' ? 'NON-ACTIVE' : log.previousStatus}
                            </span>
                            <span className="text-slate-400">&rarr;</span>
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold text-[10px] border ${
                                log.newStatus === 'ACTIVE'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {log.newStatus === 'INACTIVE' ? 'NON-ACTIVE' : log.newStatus}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">{log.reason || '—'}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-800">{log.changedBy}</td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* MODAL 1: RECORD METER READING */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {isMeterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-slate-900">Record Vehicle Hour Meter Reading</h3>
              <button onClick={() => setIsMeterModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleMeterSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle</label>
                <select
                  required
                  value={meterForm.vehicleId}
                  onChange={(e) => {
                    const vId = e.target.value;
                    const v = vehicles.find((x) => x.id === vId);
                    setMeterForm((prev) => ({
                      ...prev,
                      vehicleId: vId,
                      meterReading: v?.currentMeterReading?.toString() || '',
                    }));
                  }}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="">Select Vehicle...</option>
                  {vehicles
                    .filter((v) => v.status === 'ACTIVE')
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vehicleNumber} (Current: {v.currentMeterReading} hrs)
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Meter Reading (Hours)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={meterForm.meterReading}
                  onChange={(e) => setMeterForm({ ...meterForm, meterReading: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date & Time</label>
                <input
                  type="datetime-local"
                  required
                  value={meterForm.readingDatetime}
                  onChange={(e) => setMeterForm({ ...meterForm, readingDatetime: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-amber-900">
                  <input
                    type="checkbox"
                    checked={meterForm.isAdjustment}
                    onChange={(e) => setMeterForm({ ...meterForm, isAdjustment: e.target.checked })}
                    className="rounded text-amber-600"
                  />
                  <span>Authorized Meter Adjustment / Rollover</span>
                </label>
                {meterForm.isAdjustment && (
                  <input
                    type="text"
                    placeholder="Mandatory Adjustment Reason"
                    value={meterForm.adjustmentReason}
                    onChange={(e) => setMeterForm({ ...meterForm, adjustmentReason: e.target.value })}
                    className="w-full border border-amber-300 rounded px-2.5 py-1.5 text-xs bg-white mt-2"
                    required={meterForm.isAdjustment}
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsMeterModalOpen(false)}
                  className="px-4 py-2 border rounded-lg text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
                >
                  Save Reading
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* MODAL 2: INSTALL COMPONENT */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {isInstallModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-slate-900">Install Component to Vehicle</h3>
              <button onClick={() => setIsInstallModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInstallSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Vehicle</label>
                  <select
                    required
                    value={installForm.vehicleId}
                    onChange={(e) => {
                      const vId = e.target.value;
                      const v = vehicles.find((x) => x.id === vId);
                      setInstallForm((prev) => ({
                        ...prev,
                        vehicleId: vId,
                        itemId: '',
                        issueId: '',
                        installMeter: v?.currentMeterReading?.toString() || '0',
                      }));
                    }}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Select Vehicle...</option>
                    {vehicles
                      .filter((v) => v.status === 'ACTIVE')
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.vehicleNumber} ({v.currentMeterReading} hrs)
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Component Item (Outward GRN Today)
                  </label>
                  <SearchableItemSelect
                    items={vehicleSameDayIssuedOptions}
                    value={installForm.itemId}
                    disabled={!installForm.vehicleId}
                    placeholder="Search / Select Issued Item..."
                    emptyLabel={
                      !installForm.vehicleId
                        ? '(Select a Target Vehicle first)'
                        : '(No outward GRN items for this vehicle on selected date)'
                    }
                    onChange={(found) => {
                      if (!found) {
                        setInstallForm({
                          ...installForm,
                          itemId: '',
                          issueId: '',
                        });
                        return;
                      }
                      const it = itemsCatalog.find((x) => x.id === found.id);
                      setInstallForm({
                        ...installForm,
                        itemId: found.id,
                        issueId: found.issueId || '',
                        expectedLifeHours: it?.expected_life_hours?.toString() || it?.expectedLifeHours?.toString() || '1000',
                        warningThresholdPct: it?.warning_threshold_pct?.toString() || it?.warningThresholdPct?.toString() || '80',
                        maxCalendarDays: it?.max_calendar_days?.toString() || it?.maxCalendarDays?.toString() || '',
                      });
                    }}
                  />
                  {selectedInstallVehicle && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      {vehicleSameDayIssuedOptions.length > 0 ? (
                        <>
                          Showing <strong>{vehicleSameDayIssuedOptions.length}</strong> item(s) issued for{' '}
                          <strong>{selectedInstallVehicle.vehicleNumber}</strong> on{' '}
                          <strong>{installForm.installedAt}</strong>
                        </>
                      ) : (
                        <>
                          No outward GRN/MRN items issued to{' '}
                          <strong>{selectedInstallVehicle.vehicleNumber}</strong> on{' '}
                          <strong>{installForm.installedAt}</strong>.{' '}
                          <Link href="/inventory/transactions" className="text-blue-600 underline font-medium">
                            Issue via Outward Request
                          </Link>
                        </>
                      )}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Install Date</label>
                  <input
                    type="date"
                    required
                    value={installForm.installedAt}
                    onChange={(e) =>
                      setInstallForm({
                        ...installForm,
                        installedAt: e.target.value,
                        itemId: '',
                        issueId: '',
                      })
                    }
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Install Meter (Hours)</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={installForm.installMeter}
                    onChange={(e) => setInstallForm({ ...installForm, installMeter: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Position on Vehicle</label>
                  <input
                    type="text"
                    placeholder="e.g. Front Left"
                    value={installForm.position}
                    onChange={(e) => setInstallForm({ ...installForm, position: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Service Life & Warning Settings */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                  Service Life &amp; Alert Standards
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Expected Life (Hours)</label>
                    <input
                      type="number"
                      step="1"
                      required
                      placeholder="e.g. 1000"
                      value={installForm.expectedLifeHours}
                      onChange={(e) => setInstallForm({ ...installForm, expectedLifeHours: e.target.value })}
                      className="w-full border border-slate-200 rounded px-2.5 py-1.5 text-xs font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Warning Alert (%)</label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={installForm.warningThresholdPct}
                      onChange={(e) => setInstallForm({ ...installForm, warningThresholdPct: e.target.value })}
                      className="w-full border border-slate-200 rounded px-2.5 py-1.5 text-xs font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Max Calendar (Days)</label>
                    <input
                      type="number"
                      placeholder="Optional"
                      value={installForm.maxCalendarDays}
                      onChange={(e) => setInstallForm({ ...installForm, maxCalendarDays: e.target.value })}
                      className="w-full border border-slate-200 rounded px-2.5 py-1.5 text-xs font-mono bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Serial Number</label>
                  <input
                    type="text"
                    placeholder="SN-XXXX"
                    value={installForm.serialNumber}
                    onChange={(e) => setInstallForm({ ...installForm, serialNumber: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Number</label>
                  <input
                    type="text"
                    placeholder="BAT-YYYY-QX"
                    value={installForm.batchNumber}
                    onChange={(e) => setInstallForm({ ...installForm, batchNumber: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Installation Notes</label>
                <input
                  type="text"
                  placeholder="Routine fitment, Torqued to OEM specs"
                  value={installForm.notes}
                  onChange={(e) => setInstallForm({ ...installForm, notes: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsInstallModalOpen(false)}
                  className="px-4 py-2 border rounded-lg text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium"
                >
                  Complete Installation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* MODAL 3: REGISTER FAILURE */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {isFailureModalOpen && selectedInstallation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-rose-900 flex items-center gap-1.5">
                  <AlertCircle className="w-5 h-5 text-rose-600" /> Register Component Failure
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedInstallation.item?.name} on {selectedInstallation.vehicle?.vehicleNumber}
                </p>
              </div>
              <button onClick={() => setIsFailureModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFailureSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Failure Meter (Hours)</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={failureForm.failureMeter}
                    onChange={(e) => setFailureForm({ ...failureForm, failureMeter: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                  <span className="text-[10px] text-slate-400">Install was at {selectedInstallation.installMeter} hrs</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Failure Type</label>
                  <select
                    value={failureForm.failureType}
                    onChange={(e) => setFailureForm({ ...failureForm, failureType: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="WORN_OUT">Worn Out</option>
                    <option value="BROKEN">Broken / Cracked</option>
                    <option value="LEAKING">Leaking Fluid/Pressure</option>
                    <option value="CONTAMINATION">Contamination / Clogging</option>
                    <option value="ELECTRICAL">Electrical Short/Burnout</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Observed Symptoms</label>
                <input
                  type="text"
                  placeholder="Noise, overheating, pressure drop, smoke..."
                  value={failureForm.symptoms}
                  onChange={(e) => setFailureForm({ ...failureForm, symptoms: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Suspected Cause (Technician's opinion)</label>
                <input
                  type="text"
                  placeholder="Possible contamination, poor lubrication, overload..."
                  value={failureForm.suspectedCause}
                  onChange={(e) => setFailureForm({ ...failureForm, suspectedCause: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Action Taken</label>
                  <select
                    value={failureForm.actionTaken}
                    onChange={(e) => setFailureForm({ ...failureForm, actionTaken: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="REPLACED">Replaced Component</option>
                    <option value="REPAIRED">Repaired on Machine</option>
                    <option value="RETURNED_TO_SUPPLIER">Returned to Vendor</option>
                    <option value="SCRAPPED">Scrapped</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Warranty Claim Status</label>
                  <select
                    value={failureForm.warrantyClaimStatus}
                    onChange={(e) => setFailureForm({ ...failureForm, warrantyClaimStatus: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="NOT_APPLICABLE">Not Applicable</option>
                    <option value="ELIGIBLE">Eligible for Claim</option>
                    <option value="CLAIMED">Claim Filed</option>
                    <option value="SETTLED">Settled</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFailureModalOpen(false)}
                  className="px-4 py-2 border rounded-lg text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-medium"
                >
                  Register Failure Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* MODAL 4: REPLACE COMPONENT */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {isReplaceModalOpen && selectedInstallation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <ArrowRightLeft className="w-5 h-5 text-blue-600" /> Replace Installed Component
                </h3>
                <p className="text-xs text-slate-500">
                  Closes {selectedInstallation.installationNo} and creates linked new installation
                </p>
              </div>
              <button onClick={() => setIsReplaceModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleReplaceSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Removal & Replacement Meter (Hours)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={replaceForm.replacementMeter}
                  onChange={(e) => setReplaceForm({ ...replaceForm, replacementMeter: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">New Serial Number</label>
                  <input
                    type="text"
                    placeholder="SN-NEW-XXXX"
                    value={replaceForm.newSerialNumber}
                    onChange={(e) => setReplaceForm({ ...replaceForm, newSerialNumber: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">New Batch Number</label>
                  <input
                    type="text"
                    placeholder="BAT-2026-XX"
                    value={replaceForm.newBatchNumber}
                    onChange={(e) => setReplaceForm({ ...replaceForm, newBatchNumber: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  placeholder="Routine maintenance replacement at 80% life"
                  value={replaceForm.remarks}
                  onChange={(e) => setReplaceForm({ ...replaceForm, remarks: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsReplaceModalOpen(false)}
                  className="px-4 py-2 border rounded-lg text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
                >
                  Execute Replacement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* MODAL 5: ADD / EDIT VEHICLE */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {isAddVehicleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-slate-900">
                {editingVehicle ? `Edit Vehicle: ${editingVehicle.vehicleNumber}` : 'Add New Vehicle / Machine'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAddVehicleModalOpen(false);
                  setEditingVehicle(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddVehicleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vehicle Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. V-104"
                  value={vehicleForm.vehicleNumber}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, vehicleNumber: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm uppercase font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Name</label>
                <input
                  type="text"
                  placeholder="e.g. Wheel Loader 02"
                  value={vehicleForm.name}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, name: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Model</label>
                  <input
                    type="text"
                    placeholder="e.g. Komatsu WA380"
                    value={vehicleForm.model}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, model: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
                  <select
                    value={vehicleForm.type}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, type: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="EXCAVATOR">Excavator</option>
                    <option value="FORKLIFT">Forklift</option>
                    <option value="TRUCK">Truck</option>
                    <option value="LOADER">Loader</option>
                    <option value="CRANE">Crane</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              {sites.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Plant Site</label>
                  <select
                    value={vehicleForm.siteId}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, siteId: e.target.value })}
                    disabled={!editingVehicle && !isHqContext && Boolean(activeSiteId && activeSiteId !== 'ALL')}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white disabled:bg-slate-50"
                  >
                    <option value="">All Sites / Unassigned</option>
                    {sites.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {editingVehicle ? 'Current Meter Reading' : 'Starting Meter Reading'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    placeholder="Enter meter reading"
                    value={vehicleForm.currentMeterReading}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, currentMeterReading: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
                  <select
                    value={vehicleForm.meterUnit}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, meterUnit: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="HOURS">HOURS</option>
                    <option value="KM">KM</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddVehicleModalOpen(false);
                    setEditingVehicle(null);
                  }}
                  className="px-4 py-2 border rounded-lg text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
                >
                  {editingVehicle ? 'Save Changes' : 'Add Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5b: HQ MAKE ACTIVE / NON-ACTIVE VEHICLE */}
      {statusToggleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-slate-900">
                {statusToggleTarget.nextStatus === 'ACTIVE'
                  ? `Activate Vehicle: ${statusToggleTarget.vehicle.vehicleNumber}`
                  : `Deactivate Vehicle: ${statusToggleTarget.vehicle.vehicleNumber}`}
              </h3>
              <button
                type="button"
                onClick={() => setStatusToggleTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmStatusToggle} className="space-y-4">
              <p className="text-xs text-slate-600">
                {statusToggleTarget.nextStatus === 'INACTIVE'
                  ? 'Marking this vehicle as Non-Active will record this change in the Vehicle Status Log and exclude it from new site outward issues and meter/component entries.'
                  : 'Marking this vehicle as Active will record this change in the Vehicle Status Log and re-enable it across operations.'}
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reason / Remarks
                </label>
                <textarea
                  rows={3}
                  placeholder={
                    statusToggleTarget.nextStatus === 'INACTIVE'
                      ? 'e.g. Under major engine overhaul, Sent to central workshop...'
                      : 'e.g. Maintenance completed, Back in operation...'
                  }
                  value={statusToggleReason}
                  onChange={(e) => setStatusToggleReason(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStatusToggleTarget(null)}
                  className="px-4 py-2 border rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingStatusToggle}
                  className={`px-4 py-2 text-white rounded-lg text-xs font-semibold disabled:opacity-50 ${
                    statusToggleTarget.nextStatus === 'ACTIVE'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {submittingStatusToggle
                    ? 'Updating...'
                    : statusToggleTarget.nextStatus === 'ACTIVE'
                    ? 'Confirm Make Active'
                    : 'Confirm Make Non-Active'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5c: VEHICLE ACTIVE / NON-ACTIVE STATUS LOG MODAL */}
      {statusLogVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-600" />
                  <span>Status History: {statusLogVehicle.vehicleNumber}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  {statusLogVehicle.name || statusLogVehicle.model || 'Vehicle'} • Current:{' '}
                  <strong>
                    {statusLogVehicle.status === 'INACTIVE' ? 'NON-ACTIVE' : statusLogVehicle.status}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStatusLogVehicle(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingVehicleLogs ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Loading status history...
              </div>
            ) : vehicleStatusHistory.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No Active / Non-Active status changes recorded yet for this vehicle.
              </div>
            ) : (
              <div className="max-h-96 overflow-y-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Date &amp; Time</th>
                      <th className="py-2.5 px-3">Transition</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-3">Changed By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {vehicleStatusHistory.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold text-[10px]">
                              {log.previousStatus === 'INACTIVE' ? 'NON-ACTIVE' : log.previousStatus}
                            </span>
                            <span>&rarr;</span>
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold text-[10px] border ${
                                log.newStatus === 'ACTIVE'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {log.newStatus === 'INACTIVE' ? 'NON-ACTIVE' : log.newStatus}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">{log.reason || '—'}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{log.changedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setStatusLogVehicle(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* MODAL 6: INVESTIGATE PREMATURE FAILURE */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {isInvestigateModalOpen && selectedFailure && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-slate-900">Engineering Root Cause Investigation</h3>
                <p className="text-xs text-rose-600 font-semibold">
                  {selectedFailure.installation?.item?.name} failed at {selectedFailure.actualLifeHours} hrs (only {selectedFailure.lifeAchievedPct}% achieved)
                </p>
              </div>
              <button onClick={() => setIsInvestigateModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  // Post updated root cause & investigation outcome
                  const res = await fetch(`/api/v1/installations/${selectedFailure.installationId}/failures`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      failure_meter: selectedFailure.failureMeter,
                      failure_type: selectedFailure.failureType,
                      symptoms: selectedFailure.symptoms,
                      confirmed_root_cause: investigateForm.confirmedRootCause,
                      action_taken: investigateForm.actionTaken,
                      warranty_claim_status: investigateForm.warrantyClaimStatus,
                      failure_cost: parseFloat(investigateForm.failureCost) || 0,
                      downtime_hours: parseFloat(investigateForm.downtimeHours) || 0,
                      supplier_feedback: investigateForm.supplierFeedback,
                    }),
                  });
                  if (!res.ok) throw new Error('Failed to update investigation');
                  showNotification('Investigation record confirmed and saved');
                  setIsInvestigateModalOpen(false);
                  loadAllData();
                } catch (err: any) {
                  showNotification(err.message, 'error');
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirmed Root Cause</label>
                <select
                  value={investigateForm.confirmedRootCause}
                  onChange={(e) => setInvestigateForm({ ...investigateForm, confirmedRootCause: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="MANUFACTURING_DEFECT">Manufacturing or Material Defect</option>
                  <option value="INCORRECT_INSTALLATION">Incorrect Installation / Torquing</option>
                  <option value="OVERLOAD">Overloading / Severe Operating Conditions</option>
                  <option value="CONTAMINATION">Contamination / Lubrication Failure</option>
                  <option value="POOR_MAINTENANCE">Poor / Delayed Maintenance</option>
                  <option value="WRONG_SPEC">Wrong Item Specification</option>
                  <option value="EXTERNAL_DAMAGE">External Impact / Foreign Object Damage</option>
                  <option value="INCONCLUSIVE">Inconclusive / Sample Pending Lab Test</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Failure Cost (₹)</label>
                  <input
                    type="number"
                    value={investigateForm.failureCost}
                    onChange={(e) => setInvestigateForm({ ...investigateForm, failureCost: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Downtime (Hours)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={investigateForm.downtimeHours}
                    onChange={(e) => setInvestigateForm({ ...investigateForm, downtimeHours: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier Feedback / Warranty Action</label>
                <textarea
                  rows={2}
                  placeholder="Supplier report or credit note reference..."
                  value={investigateForm.supplierFeedback}
                  onChange={(e) => setInvestigateForm({ ...investigateForm, supplierFeedback: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsInvestigateModalOpen(false)}
                  className="px-4 py-2 border rounded-lg text-sm text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
                >
                  Save Investigation Verdict
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* MODAL 7: COMPONENT SERVICE HISTORY DETAIL */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      {isDetailModalOpen && selectedInstallation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base">{selectedInstallation.item?.name}</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {selectedInstallation.vehicle?.vehicleNumber} · {selectedInstallation.installationNo}
                </p>
              </div>
              <button onClick={() => setIsDetailModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg text-xs">
                <div>
                  <span className="text-slate-400 block">Expected Life</span>
                  <span className="font-bold text-slate-800 text-sm">{selectedInstallation.expectedLifeHoursSnapshot} hrs</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Hours Used</span>
                  <span className="font-bold text-slate-800 text-sm">{selectedInstallation.calculatedLife?.hoursUsed} hrs</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Remaining Life</span>
                  <span className="font-bold text-blue-600 text-sm">{selectedInstallation.calculatedLife?.remainingHours} hrs</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Life Consumed</span>
                  <span className="font-bold text-slate-800 text-sm">{selectedInstallation.calculatedLife?.governingConsumedPct}%</span>
                </div>
              </div>

              <div className="text-xs space-y-1.5 text-slate-600 border-t pt-3">
                <div className="flex justify-between">
                  <span className="text-slate-400">Position:</span>
                  <span className="font-medium text-slate-800">{selectedInstallation.position || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Serial Number:</span>
                  <span className="font-mono text-slate-800">{selectedInstallation.serialNumber || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Batch Number:</span>
                  <span className="font-mono text-slate-800">{selectedInstallation.batchNumber || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Installation Date:</span>
                  <span>{new Date(selectedInstallation.installedAt).toLocaleDateString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Installation Meter:</span>
                  <span className="font-mono font-medium">{selectedInstallation.installMeter} hrs</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Next Replacement Threshold:</span>
                  <span className="font-mono font-bold text-amber-600">
                    {selectedInstallation.calculatedLife?.nextReplacementMeter} hrs
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t flex justify-end">
              <button
                onClick={() => setIsDetailModalOpen(false)}
                className="px-4 py-2 bg-slate-800 text-white rounded-lg text-xs font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
