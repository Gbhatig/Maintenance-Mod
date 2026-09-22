'use client';

import React, { useState, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Clock,
  Building2,
  AlertTriangle,
  CheckCircle2,
  X,
  RefreshCw,
  Sun,
  Moon,
  Coffee,
  Sparkles,
  Shield,
  Wrench,
  Palmtree,
  Check,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';

interface Holiday {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  type: string; // NATIONAL_HOLIDAY | FESTIVAL | MAINTENANCE_SHUTDOWN | SPECIAL_OFF | WEEKLY_OFF
  description?: string | null;
  site_id?: string | null;
  site_name?: string;
}

interface ShiftItem {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  break_minutes: number;
  gross_minutes: number;
  net_minutes: number;
  working_days: number[];
  site?: any;
}

interface DayOverride {
  id: string;
  site_id: string;
  date: string; // YYYY-MM-DD
  status: string; // NORMAL | SHUTDOWN | SINGLE_SHIFT | EXTENDED | CUSTOM
  notes?: string | null;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function PlantCalendarModal() {
  const { sites, activeSiteId, activeSite, setActiveSiteId } = useSiteContext();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'calendar' | 'holidays' | 'shifts'>('calendar');

  // Calendar Date State (defaults to current date e.g. Sep 2026)
  const [currentDate, setCurrentDate] = useState(new Date(2026, 8, 1)); // September 2026
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);

  // Data states
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [dayOverrides, setDayOverrides] = useState<Record<string, DayOverride>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Add Holiday Form state
  const [isAddHolidayOpen, setIsAddHolidayOpen] = useState(false);
  const [newHoliday, setNewHoliday] = useState({
    name: '',
    date: new Date().toISOString().split('T')[0],
    type: 'HOLIDAY',
    description: '',
    site_id: activeSiteId || 'ALL',
  });

  // Day override panel state
  const [editingDay, setEditingDay] = useState<{
    dateStr: string;
    holiday?: Holiday;
    override?: DayOverride;
    customStatus: string;
    notes: string;
  } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  // Fetch holidays, shifts, and overrides
  const fetchCalendarData = async () => {
    setLoading(true);
    try {
      const year = currentDate.getFullYear();
      const month = currentDate.getMonth() + 1;

      const [resHolidays, resShifts, resOverrides] = await Promise.all([
        fetch(`/api/v1/plant-holidays?year=${year}&month=${month}${activeSiteId ? `&site_id=${activeSiteId}` : ''}`),
        fetch(`/api/v1/shifts${activeSiteId ? `?site_id=${activeSiteId}` : ''}`),
        fetch(`/api/v1/plant-schedules?year=${year}&month=${month}${activeSiteId ? `&site_id=${activeSiteId}` : ''}`),
      ]);

      if (resHolidays.ok) {
        const json = await resHolidays.json();
        setHolidays(json.data || []);
      }
      if (resShifts.ok) {
        const json = await resShifts.json();
        setShifts(json.data || []);
      }
      if (resOverrides.ok) {
        const json = await resOverrides.json();
        const map: Record<string, DayOverride> = {};
        (json.data || []).forEach((o: DayOverride) => {
          map[o.date] = o;
        });
        setDayOverrides(map);
      }
    } catch (err) {
      console.error('Failed to load calendar data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchCalendarData();
    }
  }, [isOpen, currentDate, activeSiteId]);

  // Next / Prev Month
  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };
  const handleNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };
  const handleToday = () => {
    setCurrentDate(new Date(2026, 8, 22)); // Today in context
  };

  // Create Holiday
  const handleCreateHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHoliday.name.trim() || !newHoliday.date) {
      showNotification('Holiday name and date are required', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/v1/plant-holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newHoliday),
      });
      if (res.ok) {
        showNotification('Plant holiday added successfully');
        setIsAddHolidayOpen(false);
        setNewHoliday({
          name: '',
          date: new Date().toISOString().split('T')[0],
          type: 'HOLIDAY',
          description: '',
          site_id: activeSiteId || 'ALL',
        });
        fetchCalendarData();
      } else {
        const err = await res.json();
        throw new Error(err.error?.message || 'Failed to add holiday');
      }
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  // Delete Holiday
  const handleDeleteHoliday = async (holidayId: string) => {
    if (!confirm('Are you sure you want to remove this plant holiday?')) return;
    try {
      const res = await fetch(`/api/v1/plant-holidays/${holidayId}`, { method: 'DELETE' });
      if (res.ok) {
        showNotification('Holiday removed');
        fetchCalendarData();
      }
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  // Save Day Shift Override
  const handleSaveDayOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDay) return;
    if (!activeSiteId && sites.length > 0) {
      showNotification('Please select a specific plant site first', 'error');
      return;
    }
    const targetSiteId = activeSiteId || sites[0]?.id;
    setSaving(true);
    try {
      const res = await fetch('/api/v1/plant-schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          site_id: targetSiteId,
          date: editingDay.dateStr,
          status: editingDay.customStatus,
          notes: editingDay.notes,
        }),
      });
      if (res.ok) {
        showNotification('Day schedule & shift settings updated');
        setEditingDay(null);
        fetchCalendarData();
      } else {
        const err = await res.json();
        throw new Error(err.error?.message || 'Failed to update schedule');
      }
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  // Calendar Day Generation
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDayIndex = new Date(year, month, 1).getDay(); // 0 = Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const calendarCells = [];

  // Previous month trailing days
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    const d = daysInPrevMonth - i;
    calendarCells.push({
      day: d,
      isCurrentMonth: false,
      dateStr: `${month === 0 ? year - 1 : year}-${String(month === 0 ? 12 : month).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    });
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    calendarCells.push({
      day: d,
      isCurrentMonth: true,
      dateStr,
    });
  }

  // Next month leading days (to fill 35 or 42 grid cells)
  const remaining = 42 - calendarCells.length;
  for (let d = 1; d <= remaining; d++) {
    const dateStr = `${month === 11 ? year + 1 : year}-${String(month === 11 ? 1 : month + 2).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    calendarCells.push({
      day: d,
      isCurrentMonth: false,
      dateStr,
    });
  }

  // Metrics
  const totalHolidaysInMonth = holidays.length;
  const maintenanceCount = holidays.filter((h) => h.type === 'MAINTENANCE_SHUTDOWN').length;
  const workingDaysCount = daysInMonth - totalHolidaysInMonth;
  const totalShiftHours = shifts.reduce((acc, s) => acc + s.net_minutes / 60, 0);

  // Click on date cell
  const handleDateClick = (dateStr: string) => {
    const hol = holidays.find((h) => h.date === dateStr);
    const ovr = dayOverrides[dateStr];
    setEditingDay({
      dateStr,
      holiday: hol,
      override: ovr,
      customStatus: ovr ? ovr.status : hol ? 'SHUTDOWN' : 'NORMAL',
      notes: ovr?.notes || hol?.description || '',
    });
  };

  return (
    <>
      {/* HEADER TRIGGER BUTTON (Placed directly in the main top header beside SiteSelector) */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-1.5 bg-white/10 hover:bg-white/15 active:bg-white/20 border border-white/20 hover:border-white/30 text-white px-2.5 py-1 rounded-[4px] text-xs font-medium transition-all shadow-sm group select-none"
        title="Plant Calendar, Holidays & Shift Scheduling"
      >
        <CalendarIcon className="w-3.5 h-3.5 text-amber-300 group-hover:text-amber-200 transition-colors" />
        <span className="font-semibold hidden md:inline">Plant Calendar</span>
        <span className="text-[10px] bg-amber-400/20 text-amber-200 border border-amber-400/30 px-1.5 py-0.2 rounded font-mono font-bold">
          {totalHolidaysInMonth} Off
        </span>
      </button>

      {/* FULL PLANT CALENDAR & SCHEDULING CENTER MODAL */}
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-xl shadow-2xl max-w-6xl w-full border border-slate-200 flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Top Header */}
            <div className="bg-[#2E3A87] text-white px-6 py-3.5 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center border border-white/20">
                  <CalendarIcon className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-white">Plant Calendar & Shift Scheduling</h2>
                    <span className="text-[10px] bg-amber-400/30 text-amber-200 font-mono font-bold px-2 py-0.5 rounded uppercase">
                      Site: {activeSite ? activeSite.name : 'All Plant Sites'}
                    </span>
                  </div>
                  <p className="text-xs text-blue-200">
                    Manage plant holidays, maintenance shutdowns, shift rosters, and daily operating hours.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {/* Site Switcher inside Calendar */}
                <div className="relative">
                  <select
                    value={activeSiteId || 'ALL'}
                    onChange={(e) => setActiveSiteId(e.target.value === 'ALL' ? null : e.target.value)}
                    className="h-8 pl-7 pr-4 text-xs font-semibold bg-blue-900/60 border border-blue-400/30 rounded text-white focus:outline-none focus:ring-1 focus:ring-amber-400 cursor-pointer"
                  >
                    <option value="ALL">All Plant Sites</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id} className="text-slate-800">
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                  <Building2 className="w-3.5 h-3.5 text-blue-300 absolute left-2 top-2.5 pointer-events-none" />
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="text-white/70 hover:text-white p-1 rounded hover:bg-white/10 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Notification Banner */}
            {notification && (
              <div
                className={`px-6 py-2 text-xs font-semibold flex items-center gap-2 transition-all ${
                  notification.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-b border-rose-200'
                }`}
              >
                {notification.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                )}
                <span>{notification.message}</span>
              </div>
            )}

            {/* Navigation Tabs & Month Controls Bar */}
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-shrink-0">
              {/* Tabs */}
              <div className="flex items-center gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveTab('calendar')}
                  className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                    activeTab === 'calendar'
                      ? 'bg-[#2E3A87] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <CalendarIcon className="w-3.5 h-3.5" />
                  <span>Monthly Calendar</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('holidays')}
                  className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                    activeTab === 'holidays'
                      ? 'bg-[#2E3A87] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <Palmtree className="w-3.5 h-3.5" />
                  <span>Plant Holidays ({holidays.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('shifts')}
                  className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                    activeTab === 'shifts'
                      ? 'bg-[#2E3A87] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Shift Config ({shifts.length})</span>
                </button>
              </div>

              {/* Month Switcher & Actions */}
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-white border border-slate-300 rounded-lg p-0.5 shadow-xs">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    title="Previous Month"
                    className="p-1 hover:bg-slate-100 rounded text-slate-600"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <span className="px-3 text-xs font-bold text-slate-800 min-w-[130px] text-center select-none">
                    {MONTH_NAMES[currentDate.getMonth()]} {currentDate.getFullYear()}
                  </span>

                  <button
                    type="button"
                    onClick={handleNextMonth}
                    title="Next Month"
                    className="p-1 hover:bg-slate-100 rounded text-slate-600"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleToday}
                  className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg shadow-xs"
                >
                  Today
                </button>

                <button
                  type="button"
                  onClick={() => setIsAddHolidayOpen(true)}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Holiday</span>
                </button>
              </div>
            </div>

            {/* Metrics Quick Strip */}
            <div className="bg-white border-b border-slate-200 px-6 py-2 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs flex-shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  {workingDaysCount}
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Working Days</span>
                  <span className="font-bold text-slate-800">{workingDaysCount} of {daysInMonth} Days</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
                  {totalHolidaysInMonth}
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Holidays & Closures</span>
                  <span className="font-bold text-amber-700">{totalHolidaysInMonth} Plant Holidays</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                  {maintenanceCount}
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Maintenance Days</span>
                  <span className="font-bold text-purple-700">{maintenanceCount} Scheduled</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  {shifts.length}
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Active Shifts / Day</span>
                  <span className="font-bold text-emerald-700">{shifts.length} Active Shifts ({Math.round(totalShiftHours)}h)</span>
                </div>
              </div>
            </div>

            {/* Modal Body Content Area */}
            <div className="flex-1 overflow-y-auto p-6 bg-[#F8FAFC]">
              {/* TAB 1: MONTHLY CALENDAR GRID */}
              {activeTab === 'calendar' && (
                <div className="space-y-4">
                  {/* Calendar Grid Container */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                    {/* Day Headers (Sun - Sat) */}
                    <div className="grid grid-cols-7 bg-slate-100/80 border-b border-slate-200 text-center py-2 text-xs font-bold text-slate-600 uppercase tracking-wider">
                      {DAY_NAMES.map((d, i) => (
                        <div key={d} className={i === 0 ? 'text-rose-500' : ''}>
                          {d}
                        </div>
                      ))}
                    </div>

                    {/* Date Grid Cells */}
                    <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 bg-slate-100">
                      {calendarCells.map((cell, idx) => {
                        const isSunday = idx % 7 === 0;
                        const isToday = cell.dateStr === '2026-09-22';
                        const holiday = holidays.find((h) => h.date === cell.dateStr);
                        const override = dayOverrides[cell.dateStr];
                        const isSelected = selectedDateStr === cell.dateStr;

                        let cellBg = 'bg-white';
                        if (!cell.isCurrentMonth) cellBg = 'bg-slate-50/70 text-slate-300';
                        else if (holiday?.type === 'MAINTENANCE_SHUTDOWN') cellBg = 'bg-purple-50/50';
                        else if (holiday) cellBg = 'bg-amber-50/50';
                        else if (override?.status === 'SHUTDOWN') cellBg = 'bg-rose-50/50';
                        else if (isSunday) cellBg = 'bg-slate-50/30';

                        return (
                          <div
                            key={cell.dateStr + idx}
                            onClick={() => {
                              setSelectedDateStr(cell.dateStr);
                              handleDateClick(cell.dateStr);
                            }}
                            className={`min-h-[92px] p-2 flex flex-col justify-between cursor-pointer transition-all hover:ring-2 hover:ring-blue-400 hover:z-10 ${cellBg} ${
                              isSelected ? 'ring-2 ring-blue-600 bg-blue-50/40' : ''
                            }`}
                          >
                            {/* Cell Header: Day Number & Indicators */}
                            <div className="flex items-center justify-between">
                              <span
                                className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full ${
                                  isToday
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : !cell.isCurrentMonth
                                    ? 'text-slate-300'
                                    : isSunday
                                    ? 'text-rose-600'
                                    : 'text-slate-700'
                                }`}
                              >
                                {cell.day}
                              </span>

                              {/* Tiny Site Indicator if Holiday */}
                              {holiday && (
                                <span className="text-[10px] text-slate-400" title={holiday.name}>
                                  {holiday.type === 'MAINTENANCE_SHUTDOWN' ? '🔧' : '🌴'}
                                </span>
                              )}
                            </div>

                            {/* Holiday Badge or Override Badge */}
                            <div className="mt-1 space-y-1">
                              {holiday && (
                                <div
                                  className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border truncate leading-tight ${
                                    holiday.type === 'MAINTENANCE_SHUTDOWN'
                                      ? 'bg-purple-100 text-purple-800 border-purple-200'
                                      : 'bg-amber-100 text-amber-900 border-amber-200'
                                  }`}
                                  title={`${holiday.name}: ${holiday.description || ''}`}
                                >
                                  {holiday.name}
                                </div>
                              )}

                              {override && override.status !== 'NORMAL' && (
                                <div
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border truncate ${
                                    override.status === 'SHUTDOWN'
                                      ? 'bg-rose-100 text-rose-800 border-rose-200'
                                      : 'bg-blue-100 text-blue-800 border-blue-200'
                                  }`}
                                >
                                  {override.status === 'SHUTDOWN' ? '🚫 Plant Shutdown' : `⚡ ${override.status}`}
                                </div>
                              )}

                              {/* Standard Working Day Shifts Indicator (if not holiday) */}
                              {!holiday && (!override || override.status === 'NORMAL') && cell.isCurrentMonth && (
                                <div className="text-[10px] text-slate-400 font-mono truncate">
                                  {isSunday ? (
                                    <span className="text-slate-400">Weekly Off</span>
                                  ) : (
                                    <span>{shifts.length || 3} Shifts Active</span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="text-[10px] text-slate-300 text-right">
                              Click to edit
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 flex items-center justify-between px-1">
                    <div className="flex items-center gap-4">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded bg-amber-200 border border-amber-300 inline-block"></span>
                        <span>Plant Holiday</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded bg-purple-200 border border-purple-300 inline-block"></span>
                        <span>Maintenance Shutdown</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded bg-rose-200 border border-rose-300 inline-block"></span>
                        <span>Shift Override / Special</span>
                      </span>
                    </div>
                    <span className="text-slate-400">Tip: Click on any day cell to adjust shifts or mark a plant holiday</span>
                  </div>
                </div>
              )}

              {/* TAB 2: PLANT HOLIDAYS MANAGER */}
              {activeTab === 'holidays' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">Scheduled Plant Holidays & Closures</h4>
                      <p className="text-xs text-slate-500">
                        Holidays automatically exempt employee attendance requirements and halt production shift schedules.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsAddHolidayOpen(true)}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Plant Holiday</span>
                    </button>
                  </div>

                  {holidays.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 py-16 text-center">
                      <Palmtree className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                      <h5 className="text-sm font-semibold text-slate-700">No holidays scheduled for this month</h5>
                      <p className="text-xs text-slate-400 mt-0.5">Click "Add Plant Holiday" to declare a holiday or plant shutdown.</p>
                    </div>
                  ) : (
                    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <tr>
                            <th className="p-3 border-r border-slate-200">Date</th>
                            <th className="p-3 border-r border-slate-200">Holiday Name</th>
                            <th className="p-3 border-r border-slate-200">Category</th>
                            <th className="p-3 border-r border-slate-200">Applicable Site</th>
                            <th className="p-3 border-r border-slate-200">Description</th>
                            <th className="p-3 text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700">
                          {holidays.map((h) => (
                            <tr key={h.id} className="hover:bg-slate-50">
                              <td className="p-3 font-mono font-bold text-blue-600 border-r border-slate-100">
                                {h.date}
                              </td>
                              <td className="p-3 font-semibold text-slate-800 border-r border-slate-100">
                                {h.name}
                              </td>
                              <td className="p-3 border-r border-slate-100">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                    h.type === 'MAINTENANCE_SHUTDOWN'
                                      ? 'bg-purple-50 text-purple-700 border-purple-200'
                                      : h.type === 'NATIONAL_HOLIDAY'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}
                                >
                                  {h.type}
                                </span>
                              </td>
                              <td className="p-3 border-r border-slate-100">
                                {h.site_name || 'All Plant Sites'}
                              </td>
                              <td className="p-3 text-slate-500 border-r border-slate-100 italic">
                                {h.description || '-'}
                              </td>
                              <td className="p-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteHoliday(h.id)}
                                  title="Delete Holiday"
                                  className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: SHIFT CONFIG & TIMINGS */}
              {activeTab === 'shifts' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">Plant Operating Shifts</h4>
                      <p className="text-xs text-slate-500">
                        Active daily shift definitions and scheduled working hours configured for this plant.
                      </p>
                    </div>

                    <a
                      href="/masters/shifts"
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1.5"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Manage Shifts Master</span>
                    </a>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {shifts.map((s) => (
                      <div
                        key={s.id}
                        className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs hover:border-blue-300 transition-colors"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-blue-600" />
                            <h5 className="font-bold text-sm text-slate-800">{s.name}</h5>
                          </div>
                          <span className="text-[10px] bg-emerald-50 text-emerald-700 font-mono font-bold px-1.5 py-0.5 rounded border border-emerald-200">
                            {(s.net_minutes / 60).toFixed(1)} hrs net
                          </span>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Shift Timing:</span>
                            <span className="font-mono font-bold text-slate-700">
                              {s.start_time} - {s.end_time}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Meal / Break:</span>
                            <span className="font-mono text-slate-700">{s.break_minutes} mins</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Plant Site:</span>
                            <span className="font-semibold text-slate-700">{s.site?.name || 'General Site'}</span>
                          </div>

                          <div className="pt-2 border-t border-slate-100">
                            <span className="text-slate-400 block text-[11px] mb-1">Active Working Days:</span>
                            <div className="flex gap-1">
                              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, idx) => {
                                const dayNum = idx === 6 ? 0 : idx + 1;
                                const isWorking = s.working_days?.includes(dayNum);
                                return (
                                  <span
                                    key={idx}
                                    className={`w-6 h-6 rounded flex items-center justify-center font-bold text-[10px] ${
                                      isWorking
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-slate-100 text-slate-400'
                                    }`}
                                  >
                                    {day}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Bottom Footer */}
            <div className="bg-white border-t border-slate-200 px-6 py-3 flex items-center justify-between flex-shrink-0">
              <div className="text-xs text-slate-500">
                Foundry Plant Schedule Engine • Connected to Live Production & Shifts
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg shadow-xs"
              >
                Close Calendar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD PLANT HOLIDAY MODAL */}
      {isAddHolidayOpen && (
        <div className="fixed inset-0 z-60 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Palmtree className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">Add Plant Holiday / Shutdown</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddHolidayOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateHoliday} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Holiday / Shutdown Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Diwali Plant Closure or Furnace Maintenance"
                  value={newHoliday.name}
                  onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={newHoliday.date}
                    onChange={(e) => setNewHoliday({ ...newHoliday, date: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={newHoliday.type}
                    onChange={(e) => setNewHoliday({ ...newHoliday, type: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                  >
                    <option value="HOLIDAY">General Holiday</option>
                    <option value="NATIONAL_HOLIDAY">National Holiday</option>
                    <option value="FESTIVAL">Festival Holiday</option>
                    <option value="MAINTENANCE_SHUTDOWN">Maintenance Shutdown</option>
                    <option value="SPECIAL_OFF">Special Off</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Applies To Site</label>
                <select
                  value={newHoliday.site_id || 'ALL'}
                  onChange={(e) => setNewHoliday({ ...newHoliday, site_id: e.target.value })}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                >
                  <option value="ALL">All Plant Sites (Global)</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Reason for closure or maintenance details..."
                  value={newHoliday.description}
                  onChange={(e) => setNewHoliday({ ...newHoliday, description: e.target.value })}
                  className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddHolidayOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs flex items-center gap-1.5"
                >
                  {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Save Holiday</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DAY INSPECTION & SHIFT OVERRIDE PANEL MODAL */}
      {editingDay && (
        <div className="fixed inset-0 z-60 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Schedule Adjustments: {editingDay.dateStr}
                </h3>
                <p className="text-xs text-slate-500">
                  Site: <span className="font-semibold text-slate-700">{activeSite ? activeSite.name : 'Default Site'}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingDay.holiday && (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                <div className="font-bold flex items-center gap-1.5">
                  <Palmtree className="w-4 h-4 text-amber-600" />
                  <span>Marked as Holiday: {editingDay.holiday.name}</span>
                </div>
                <div className="mt-1 text-slate-600">{editingDay.holiday.description || 'Plant operations halted'}</div>
              </div>
            )}

            <form onSubmit={handleSaveDayOverride} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Operating Status for this Day</label>
                <select
                  value={editingDay.customStatus}
                  onChange={(e) => setEditingDay({ ...editingDay, customStatus: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white font-semibold"
                >
                  <option value="NORMAL">Normal Operation (All Regular Shifts)</option>
                  <option value="SHUTDOWN">Plant Shutdown (All Shifts Halted)</option>
                  <option value="SINGLE_SHIFT">Single Shift Only (Morning Shift)</option>
                  <option value="EXTENDED">Extended Overtime Shifts</option>
                  <option value="MAINTENANCE">Scheduled Line Maintenance</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Shift Notes / Instructions</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Run only Furnace 1; evening shift cancelled due to grid power maintenance..."
                  value={editingDay.notes}
                  onChange={(e) => setEditingDay({ ...editingDay, notes: e.target.value })}
                  className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                <div>
                  {editingDay.holiday && (
                    <button
                      type="button"
                      onClick={() => {
                        handleDeleteHoliday(editingDay.holiday!.id);
                        setEditingDay(null);
                      }}
                      className="text-xs text-rose-600 hover:underline flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Holiday</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingDay(null)}
                    className="px-3.5 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-xs flex items-center gap-1.5"
                  >
                    {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Update Schedule</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
