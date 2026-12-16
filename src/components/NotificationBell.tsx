'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, Check, PackageCheck, ArrowDownLeft, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';

interface NotificationItem {
  id: string;
  siteId?: string | null;
  type: string;
  severity: string;
  title: string;
  message: string;
  docType?: string | null;
  docId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationBell() {
  const { activeSiteId } = useSiteContext();
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    try {
      const q = activeSiteId && activeSiteId !== 'ALL' ? `?site_id=${encodeURIComponent(activeSiteId)}` : '';
      const res = await fetch(`/api/v1/notifications${q}`);
      if (res.ok) {
        const json = await res.json();
        setItems(Array.isArray(json.data) ? json.data : []);
      }
    } catch {
      // Ignore transient polling errors
    }
  };

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 15000);
    return () => clearInterval(timer);
  }, [activeSiteId]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = items.filter((n) => !n.isRead).length;

  const markRead = async (id: string) => {
    try {
      await fetch('/api/v1/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    } catch {
      // Ignore
    }
  };

  const handleNotificationClick = async (n: NotificationItem) => {
    if (!n.isRead) {
      await markRead(n.id);
    }
    setOpen(false);
    if (n.type === 'MATERIAL_REQUISITION_REQUEST' || n.docType === 'MATERIAL_REQUISITION') {
      const reqParam = n.docId ? `&requisition_id=${encodeURIComponent(n.docId)}` : '';
      router.push(`/inventory/transactions?direction=OUTWARD${reqParam}`);
    } else if (
      n.type === 'MATERIAL_REQUISITION_APPROVED' ||
      n.type === 'SITE_INWARD_TRANSFER' ||
      n.docType === 'INVENTORY_TRANSACTION'
    ) {
      router.push('/inventory/transactions?direction=INWARD');
    } else if (n.docType === 'STOCK_TRANSFER') {
      router.push('/inventory/transfers');
    }
  };

  const markAllRead = async () => {
    const unread = items.filter((n) => !n.isRead);
    await Promise.all(unread.map((n) => markRead(n.id)));
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          fetchNotifications();
        }}
        title="Site Notifications"
        className="relative p-1.5 rounded bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4 text-cyan-200" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-lg shadow-2xl z-[110] overflow-hidden text-slate-800">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-3.5 h-3.5 text-blue-600" />
              <span className="font-bold text-xs text-slate-900">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No notifications for this site
              </div>
            ) : (
              items.slice(0, 20).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleNotificationClick(n)}
                  className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-2.5 cursor-pointer ${
                    !n.isRead ? 'bg-blue-50/50' : 'bg-white'
                  }`}
                >
                  <div
                    className={`mt-0.5 p-1.5 rounded-md shrink-0 ${
                      !n.isRead
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {n.type === 'SITE_INWARD_TRANSFER' ? (
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                    ) : n.type === 'MATERIAL_REQUISITION_REQUEST' ? (
                      <ArrowUpRight className="w-3.5 h-3.5 text-blue-700" />
                    ) : n.type === 'MATERIAL_REQUISITION_APPROVED' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <PackageCheck className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-slate-900 truncate">
                        {n.title}
                      </span>
                      {!n.isRead && (
                        <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                      {n.message}
                    </p>
                    <div className="text-[10px] text-slate-400 mt-1">
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
