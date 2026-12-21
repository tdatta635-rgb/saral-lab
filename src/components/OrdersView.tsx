import { useMemo, useState } from 'react';
import { Search, Trash2, MessageSquare, FileText, Receipt, FlaskConical } from 'lucide-react';
import type { OrderStatus, PatientOrder, UserRole } from '../types';
import { formatDisplayDate, formatINR, isOrderReportReady, type WhatsAppSendMode } from '../utils/labLogic';

interface OrdersViewProps {
  orders: PatientOrder[];
  role: UserRole;
  onOpenOrder: (order: PatientOrder, initialSection: 'results' | 'report' | 'bill') => void;
  onOpenWhatsApp: (order: PatientOrder, mode?: WhatsAppSendMode) => void;
  onDeleteOrder: (orderId: string) => Promise<void>;
}

export function OrdersView({
  orders,
  role,
  onOpenOrder,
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

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, lab no, mobile, or test..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
          <input
            type="date"
            aria-label="Filter by visit date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 tabular-nums"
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
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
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
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                statusFilter === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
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
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            isReady
                              ? 'bg-white/80 text-green-900 border-green-700/35'
                              : order.orderStatus === 'partial'
                              ? 'bg-white/80 text-orange-950 border-orange-700/40'
                              : 'bg-white/80 text-orange-900 border-orange-600/35'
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
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-mono text-xs tabular-nums">
                        <div className="font-semibold text-[#0F172A]">{formatINR(order.totalAmount)}</div>
                        {order.balanceDue > 0 ? (
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'bill')}
                            className="font-sans text-[11px] font-semibold text-red-800 hover:text-red-950 underline underline-offset-2 cursor-pointer"
                          >
                            Due {formatINR(order.balanceDue)} · Update
                          </button>
                        ) : (
                          <div className="text-green-900 font-medium">Paid ({order.paymentMode.toUpperCase()})</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'results')}
                            title="Enter results"
                            aria-label={`Enter results for ${order.patientName}`}
                            className="p-2 rounded-lg text-slate-800 hover:text-[#0F766E] hover:bg-white/80 cursor-pointer"
                          >
                            <FlaskConical className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'report')}
                            title="A4 Report & PDF"
                            aria-label={`View report for ${order.patientName}`}
                            className="p-2 rounded-lg text-slate-800 hover:text-[#0F766E] hover:bg-white/80 cursor-pointer"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'bill')}
                            title="Bill & Receipt"
                            aria-label={`View bill for ${order.patientName}`}
                            className="p-2 rounded-lg text-slate-800 hover:text-[#0F766E] hover:bg-white/80 cursor-pointer"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(order, 'both')}
                            title="Send Report & Bill PDF on WhatsApp"
                            aria-label={`Send WhatsApp to ${order.patientName}`}
                            className="p-2 rounded-lg text-slate-800 hover:text-green-900 hover:bg-white/80 cursor-pointer"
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
                                className="px-2 py-1 text-xs font-medium rounded-md bg-red-700 text-white hover:bg-red-800 cursor-pointer"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(order.id)}
                                title="Delete order"
                                aria-label={`Delete order for ${order.patientName}`}
                                className="p-2 rounded-lg text-slate-700 hover:text-red-800 hover:bg-white/80 cursor-pointer"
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
