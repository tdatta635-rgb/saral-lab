import { useMemo, useState } from 'react';
import { Search, Trash2, MessageSquare, FileText, Receipt, FlaskConical } from 'lucide-react';
import type { OrderStatus, PatientOrder, UserRole } from '../types';
import { formatDisplayDate, formatINR, type WhatsAppSendMode } from '../utils/labLogic';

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

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No patient orders match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 text-left">
                  <th className="py-2.5 px-4 font-medium">Lab No / Date</th>
                  <th className="py-2.5 px-4 font-medium">Patient</th>
                  <th className="py-2.5 px-4 font-medium">Tests</th>
                  <th className="py-2.5 px-4 font-medium">Report</th>
                  <th className="py-2.5 px-4 font-medium text-right">Billing</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-slate-900">{order.labNo}</div>
                      <div className="text-xs text-slate-500">{formatDisplayDate(order.visitDate)}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{order.patientName}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {order.age} {order.ageUnit} · {order.gender}
                        {order.mobile ? ` · ${order.mobile}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="text-xs text-slate-700 truncate">
                        {order.tests.map((t) => t.name).join(', ')}
                      </div>
                      <div className="text-xs text-slate-500">
                        {order.tests.length} test{order.tests.length === 1 ? '' : 's'}
                        {order.hasOutsource ? ' · Includes Outsource' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          order.orderStatus === 'ready' || order.orderStatus === 'reported'
                            ? 'text-green-700 font-medium'
                            : order.orderStatus === 'partial'
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-600'
                        }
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
                      <div className="font-medium text-slate-900">{formatINR(order.totalAmount)}</div>
                      {order.balanceDue > 0 ? (
                        <button
                          type="button"
                          onClick={() => onOpenOrder(order, 'bill')}
                          className="font-sans text-[11px] font-medium text-red-700 hover:text-red-800 underline underline-offset-2 cursor-pointer"
                        >
                          Due {formatINR(order.balanceDue)} · Update
                        </button>
                      ) : (
                        <div className="text-green-700">Paid ({order.paymentMode.toUpperCase()})</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenOrder(order, 'results')}
                          title="Enter results"
                          aria-label={`Enter results for ${order.patientName}`}
                          className="p-2 rounded-lg text-slate-600 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                        >
                          <FlaskConical className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenOrder(order, 'report')}
                          title="A4 Report & PDF"
                          aria-label={`View report for ${order.patientName}`}
                          className="p-2 rounded-lg text-slate-600 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenOrder(order, 'bill')}
                          title="Bill & Receipt"
                          aria-label={`View bill for ${order.patientName}`}
                          className="p-2 rounded-lg text-slate-600 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                        >
                          <Receipt className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp(order, 'both')}
                          title="Send Report & Bill PDF on WhatsApp"
                          aria-label={`Send WhatsApp to ${order.patientName}`}
                          className="p-2 rounded-lg text-slate-600 hover:text-green-700 hover:bg-green-50 cursor-pointer"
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
                              className="p-2 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
