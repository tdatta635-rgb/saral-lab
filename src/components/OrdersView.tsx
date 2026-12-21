import { useMemo, useState } from 'react';
import {
  Search,
  Trash2,
  MessageSquare,
  FileText,
  Receipt,
  FlaskConical,
  Printer,
  Users,
  CheckCircle2,
  Clock,
  IndianRupee,
  Pencil,
  UserPlus,
} from 'lucide-react';
import type { OrderStatus, PatientOrder, UserRole } from '../types';
import {
  formatDisplayDate,
  formatINR,
  isOrderReportReady,
  summarizeCollection,
  todayIsoDate,
  type WhatsAppSendMode,
} from '../utils/labLogic';

interface OrdersViewProps {
  orders: PatientOrder[];
  role: UserRole;
  onOpenOrder: (order: PatientOrder, initialSection: 'results' | 'report' | 'bill') => void;
  onEditRegistration: (order: PatientOrder) => void;
  onNewPatient: () => void;
  onOpenWhatsApp: (order: PatientOrder, mode?: WhatsAppSendMode) => void;
  onDeleteOrder: (orderId: string) => Promise<void>;
}

export function OrdersView({
  orders,
  role,
  onOpenOrder,
  onEditRegistration,
  onNewPatient,
  onOpenWhatsApp,
  onDeleteOrder,
}: OrdersViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus | 'outsource' | 'due'>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (dateFilter && o.visitDate !== dateFilter) return false;
      if (statusFilter === 'outsource' && !o.hasOutsource) return false;
      else if (statusFilter === 'due' && o.balanceDue <= 0) return false;
      else if (
        statusFilter !== 'all' &&
        statusFilter !== 'outsource' &&
        statusFilter !== 'due' &&
        o.orderStatus !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        o.patientName.toLowerCase().includes(q) ||
        o.labNo.toLowerCase().includes(q) ||
        o.mobile.includes(q) ||
        o.tests.some((t) => t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q))
      );
    });
  }, [orders, search, statusFilter, dateFilter]);

  const dueCount = useMemo(() => orders.filter((o) => o.balanceDue > 0).length, [orders]);

  const stats = useMemo(() => {
    const today = todayIsoDate();
    const todayOrders = orders.filter((o) => o.visitDate === today);
    const todaySummary = summarizeCollection(todayOrders);
    let readyCount = 0;
    let pendingCount = 0;
    for (const o of orders) {
      if (isOrderReportReady(o.orderStatus)) readyCount += 1;
      else pendingCount += 1;
    }
    return {
      totalPatients: orders.length,
      readyReports: readyCount,
      pendingOrInProgress: pendingCount,
      todayCollection: todaySummary.totalCollected,
      todayDue: todaySummary.totalDue,
    };
  }, [orders]);

  return (
    <div className="space-y-4">
      {/* 4 Colourful Summary Stat Cards */}
      <section aria-label="Patients and Reports Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[#EFF6FF] border border-blue-200/80 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-800/90">Total Patients</p>
            <p className="text-2xl font-bold text-blue-950 font-mono tabular-nums mt-0.5">
              {stats.totalPatients}
            </p>
            <p className="text-[11px] text-blue-700 mt-0.5">All registered orders</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#ECFDF5] border border-emerald-200/80 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-800/90">Ready Reports</p>
            <p className="text-2xl font-bold text-emerald-950 font-mono tabular-nums mt-0.5">
              {stats.readyReports}
            </p>
            <p className="text-[11px] text-emerald-700 mt-0.5">Values entered & ready</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#FFF7ED] border border-orange-200/80 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-amber-800/90">Pending / In Progress</p>
            <p className="text-2xl font-bold text-orange-950 font-mono tabular-nums mt-0.5">
              {stats.pendingOrInProgress}
            </p>
            <p className="text-[11px] text-amber-700 mt-0.5">Need entry or verification</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#FAF5FF] border border-purple-200/80 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-purple-800/90">Today's Collection</p>
            <p className="text-2xl font-bold text-purple-950 font-mono tabular-nums mt-0.5 truncate">
              {formatINR(stats.todayCollection)}
            </p>
            <p className="text-[11px] text-purple-700 mt-0.5 tabular-nums">
              {stats.todayDue > 0 ? `Due today: ${formatINR(stats.todayDue)}` : 'All paid today'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>
      </section>

      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col xl:flex-row gap-3 xl:items-center justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0 sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, lab no, mobile, or test..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            <input
              type="date"
              aria-label="Filter by visit date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="flex-1 sm:flex-none px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="px-3 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                All Dates
              </button>
            )}
            <button
              type="button"
              onClick={onNewPatient}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-gradient-to-r from-[#0D9488] to-[#0284C7] hover:from-[#0F766E] hover:to-[#0369A1] text-white shadow-sm hover:shadow whitespace-nowrap shrink-0 cursor-pointer transition-all"
            >
              <UserPlus className="w-4 h-4" />
              New Patient
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto border border-slate-200/80 shrink-0">
          {([
            ['all', 'All'],
            ['pending', 'Pending'],
            ['partial', 'In Progress'],
            ['ready', 'Ready'],
            ['outsource', 'Outsource'],
            ['due', dueCount > 0 ? `Due (${dueCount})` : 'Due'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                statusFilter === key
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/80'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {filtered.length > 0 && (
          <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700">
              Showing {filtered.length} patient{filtered.length === 1 ? '' : 's'}
            </span>
            <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-800">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block w-3.5 h-3.5 rounded-sm bg-[#DCFCE7] border border-[#16A34A]/60 border-l-[3px] border-l-[#16A34A]"
                />
                Report Entered / Ready
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block w-3.5 h-3.5 rounded-sm bg-[#FFEDD5] border border-[#EA580C]/60 border-l-[3px] border-l-[#EA580C]"
                />
                Pending / In Progress
              </span>
            </div>
          </div>
        )}
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600">
            No patient orders match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-slate-50 text-xs text-slate-700 text-left">
                  <th className="py-2.5 px-4 font-semibold">Lab No / Date</th>
                  <th className="py-2.5 px-4 font-semibold">Patient</th>
                  <th className="py-2.5 px-4 font-semibold">Tests</th>
                  <th className="py-2.5 px-4 font-semibold">Report</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Billing</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/90">
                {filtered.map((order) => {
                  const isReady = isOrderReportReady(order.orderStatus);
                  return (
                    <tr
                      key={order.id}
                      data-report-state={isReady ? 'ready' : 'pending'}
                      className={`transition-colors ${
                        isReady
                          ? 'bg-[#DCFCE7] hover:bg-[#BBF7D0]'
                          : 'bg-[#FFEDD5] hover:bg-[#FED7AA]'
                      }`}
                    >
                      <td
                        className={`py-3 px-4 whitespace-nowrap border-l-4 ${
                          isReady ? 'border-l-[#16A34A]' : 'border-l-[#EA580C]'
                        }`}
                      >
                        <div className="font-mono text-xs font-semibold text-[#0F172A]">{order.labNo}</div>
                        <div className="text-xs text-slate-700">{formatDisplayDate(order.visitDate)}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F172A]">{order.patientName}</div>
                        <div className="text-xs text-slate-700 tabular-nums">
                          {order.age} {order.ageUnit} · {order.gender}
                          {order.mobile ? ` · ${order.mobile}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="text-xs font-medium text-slate-900 truncate">
                          {order.tests.map((t) => t.name).join(', ')}
                        </div>
                        <div className="text-xs text-slate-700">
                          {order.tests.length} test{order.tests.length === 1 ? '' : 's'}
                          {order.hasOutsource ? ' · Includes Outsource' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold shadow-xs ${
                              isReady
                                ? 'bg-emerald-600 text-white'
                                : order.orderStatus === 'partial'
                                ? 'bg-sky-600 text-white'
                                : 'bg-amber-500 text-white'
                            }`}
                          >
                            {order.orderStatus === 'ready'
                              ? 'Ready'
                              : order.orderStatus === 'reported'
                              ? 'Reported'
                              : order.orderStatus === 'partial'
                              ? 'In Progress'
                              : 'Pending'}
                          </span>
                          {order.hasOutsource && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-600 text-white shadow-xs">
                              Outsource
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-mono text-xs tabular-nums">
                        <div className="font-semibold text-[#0F172A] mb-1">{formatINR(order.totalAmount)}</div>
                        {order.balanceDue > 0 ? (
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'bill')}
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full font-sans text-[11px] font-semibold bg-red-600 hover:bg-red-700 text-white shadow-xs cursor-pointer transition-colors"
                          >
                            Due {formatINR(order.balanceDue)}
                          </button>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-sans text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            Paid · {order.paymentMode.toUpperCase()}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditRegistration(order)}
                            title="Edit Registration"
                            aria-label={`Edit registration for ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-amber-100 text-amber-800 hover:bg-amber-200 hover:text-amber-950 border border-amber-200/80 cursor-pointer transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'results')}
                            title="Enter Results"
                            aria-label={`Enter results for ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 hover:text-blue-900 border border-blue-200/80 cursor-pointer transition-colors"
                          >
                            <FlaskConical className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'report')}
                            title="View Report"
                            aria-label={`View report for ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-teal-100 text-teal-700 hover:bg-teal-200 hover:text-teal-900 border border-teal-200/80 cursor-pointer transition-colors"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'bill')}
                            title="Bill & Receipt"
                            aria-label={`View bill for ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200 hover:text-emerald-900 border border-emerald-200/80 cursor-pointer transition-colors"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'report')}
                            title="Print / Preview Report"
                            aria-label={`Print preview for ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-indigo-100 text-indigo-700 hover:bg-indigo-200 hover:text-indigo-900 border border-indigo-200/80 cursor-pointer transition-colors"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(order, 'both')}
                            title="Send Report & Bill PDF on WhatsApp"
                            aria-label={`Send WhatsApp to ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-green-100 text-green-700 hover:bg-green-200 hover:text-green-900 border border-green-200/80 cursor-pointer transition-colors"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                          {role === 'admin' && (
                            confirmDeleteId === order.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteOrder(order.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 text-xs font-semibold rounded-md bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-xs"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(order.id)}
                                title="Delete order"
                                aria-label={`Delete order for ${order.patientName}`}
                                className="p-1.5 rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200 hover:text-rose-900 border border-rose-200/80 cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
