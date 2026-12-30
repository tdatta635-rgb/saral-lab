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
  RefreshCw,
} from 'lucide-react';
import type { OrderStatus, PatientOrder, UserRole } from '../types';
import {
  formatDisplayDate,
  formatINR,
  isOrderReportReady,
  matchesOrderSearch,
  sortOrdersBySerialDesc,
  summarizeCollection,
  todayIsoDate,
  type WhatsAppSendMode,
} from '../utils/labLogic';

interface OrdersViewProps {
  orders: PatientOrder[];
  role: UserRole;
  hasUnmigratedOrders: boolean;
  unmigratedOrdersCount: number;
  migratingSerials: boolean;
  onMigrateSerialNumbers: () => Promise<void>;
  onOpenOrder: (order: PatientOrder, initialSection: 'results' | 'report' | 'bill') => void;
  onEditRegistration: (order: PatientOrder) => void;
  onNewPatient: () => void;
  onOpenWhatsApp: (order: PatientOrder, mode?: WhatsAppSendMode) => void;
  onDeleteOrder: (orderId: string) => Promise<void>;
}

export function OrdersView({
  orders,
  role,
  hasUnmigratedOrders,
  unmigratedOrdersCount,
  migratingSerials,
  onMigrateSerialNumbers,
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
    const matched = orders.filter((o) => {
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
      return matchesOrderSearch(o, search);
    });
    return sortOrdersBySerialDesc(matched);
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
      {role === 'admin' && hasUnmigratedOrders && (
        <section
          aria-label="Unified Lab No migration"
          className="bg-white border border-[#DCE3EC] border-l-4 border-l-[#0F4C5C] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Merge Existing Lab Numbers into Unified SL-YYYYMMDD-XXX Format
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {unmigratedOrdersCount > 0
                ? `Re-number ${unmigratedOrdersCount} existing patient record${unmigratedOrdersCount === 1 ? '' : 's'} chronologically using each record's IST registration date + continuous global serial (001, 002...). Previous Lab Nos are archived safely with zero data loss.`
                : 'Initialize the continuous global serial counter so all future patients get SL-YYYYMMDD-XXX without daily reset.'}
            </p>
          </div>
          <button
            type="button"
            disabled={migratingSerials}
            onClick={() => void onMigrateSerialNumbers()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F4C5C] hover:bg-[#0B3946] text-white disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 shadow-xs transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${migratingSerials ? 'animate-spin' : ''}`} />
            {migratingSerials ? 'Migrating...' : 'Migrate Numbers'}
          </button>
        </section>
      )}

      {/* 4 Summary Stat Cards */}
      <section aria-label="Patients and Reports Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#DCE3EC] border-t-[3px] border-t-[#1D6FA5] rounded-xl p-4 flex items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.05)]">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-600">Total Patients</p>
            <p className="text-2xl font-bold text-[#0F172A] font-mono tabular-nums mt-1">
              {stats.totalPatients}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">All registered orders</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EBF4FA] text-[#1D6FA5] border border-[#CBE0F0] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#DCE3EC] border-t-[3px] border-t-[#059669] rounded-xl p-4 flex items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.05)]">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-600">Ready Reports</p>
            <p className="text-2xl font-bold text-[#0F172A] font-mono tabular-nums mt-1">
              {stats.readyReports}
            </p>
            <p className="text-[11px] text-emerald-700 mt-0.5">Values entered &amp; ready</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#DCE3EC] border-t-[3px] border-t-[#D97706] rounded-xl p-4 flex items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.05)]">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-600">Pending / In Progress</p>
            <p className="text-2xl font-bold text-[#0F172A] font-mono tabular-nums mt-1">
              {stats.pendingOrInProgress}
            </p>
            <p className="text-[11px] text-amber-700 mt-0.5">Need entry or verification</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#DCE3EC] border-t-[3px] border-t-[#0F4C5C] rounded-xl p-4 flex items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.05)]">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-600">Today's Collection</p>
            <p className="text-2xl font-bold text-[#0F4C5C] font-mono tabular-nums mt-1 truncate">
              {formatINR(stats.todayCollection)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {stats.todayDue > 0 ? `Due today: ${formatINR(stats.todayDue)}` : 'All paid today'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#E8F1F4] text-[#0F4C5C] border border-[#C6DCE2] flex items-center justify-center shrink-0">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>
      </section>

      <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-col xl:flex-row gap-3 xl:items-center justify-between shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0 sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, lab no, mobile, or test..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20"
            />
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            <input
              type="date"
              aria-label="Filter by visit date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="flex-1 sm:flex-none px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white text-[#0F172A] focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20 tabular-nums"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="px-3 py-2 text-xs font-medium text-slate-700 border border-[#DCE3EC] bg-white rounded-lg hover:bg-[#F4F7FA] cursor-pointer whitespace-nowrap"
              >
                All Dates
              </button>
            )}
            <button
              type="button"
              onClick={onNewPatient}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#0F4C5C] hover:bg-[#0B3946] text-white shadow-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              New Patient
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F4F7FA] rounded-lg overflow-x-auto border border-[#DCE3EC] shrink-0">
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
                  ? 'bg-[#0F4C5C] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A] hover:bg-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {filtered.length > 0 && (
          <div className="px-4 py-2.5 border-b border-[#DCE3EC] bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700 tabular-nums">
              Showing {filtered.length} patient{filtered.length === 1 ? '' : 's'}
            </span>
            <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block w-3.5 h-3.5 rounded-sm bg-[#E3F9EC] border border-[#059669]/50 border-l-[3px] border-l-[#059669]"
                />
                Report Entered / Ready
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block w-3.5 h-3.5 rounded-sm bg-[#FFEFD6] border border-[#D97706]/50 border-l-[3px] border-l-[#D97706]"
                />
                Pending / In Progress
              </span>
            </div>
          </div>
        )}
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">No patient orders match your current filters.</p>
            <p className="text-xs text-slate-500">Adjust the search or filter tabs, or register a new patient.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#DCE3EC] bg-[#F8FAFC] text-xs text-slate-600 text-left uppercase tracking-wide">
                  <th className="py-3 px-4 font-semibold">Lab No / Date</th>
                  <th className="py-3 px-4 font-semibold">Patient</th>
                  <th className="py-3 px-4 font-semibold">Tests</th>
                  <th className="py-3 px-4 font-semibold">Report</th>
                  <th className="py-3 px-4 font-semibold text-right">Billing</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3EC]">
                {filtered.map((order) => {
                  const isReady = isOrderReportReady(order.orderStatus);
                  return (
                    <tr
                      key={order.id}
                      data-report-state={isReady ? 'ready' : 'pending'}
                      className={`transition-colors ${
                        isReady
                          ? 'bg-[#E3F9EC] hover:bg-[#CCF2DC]'
                          : 'bg-[#FFEFD6] hover:bg-[#FFE0B2]'
                      }`}
                    >
                      <td
                        className={`py-3.5 px-4 whitespace-nowrap border-l-4 ${
                          isReady ? 'border-l-[#059669]' : 'border-l-[#D97706]'
                        }`}
                      >
                        <div
                          className="font-mono text-xs font-bold text-[#0F172A] tabular-nums"
                          title={order.legacyLabNo ? `Legacy Lab No: ${order.legacyLabNo}` : undefined}
                        >
                          {order.labNo}
                        </div>
                        <div className="text-xs text-slate-600 tabular-nums">{formatDisplayDate(order.visitDate)}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#0F172A]">{order.patientName}</div>
                        <div className="text-xs text-slate-700 tabular-nums">
                          {order.age} {order.ageUnit} · {order.gender}
                          {order.mobile ? ` · ${order.mobile}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="text-xs font-medium text-[#0F172A] truncate">
                          {order.tests.map((t) => t.name).join(', ')}
                        </div>
                        <div className="text-xs text-slate-600">
                          {order.tests.length} test{order.tests.length === 1 ? '' : 's'}
                          {order.hasOutsource ? ' · Includes Outsource' : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              isReady
                                ? 'bg-emerald-700 text-white'
                                : order.orderStatus === 'partial'
                                ? 'bg-[#1D6FA5] text-white'
                                : 'bg-amber-600 text-white'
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
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-700 text-white">
                              Outsource
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono text-xs tabular-nums">
                        <div className="font-semibold text-[#0F172A] mb-1">{formatINR(order.totalAmount)}</div>
                        {order.balanceDue > 0 ? (
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'bill')}
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full font-sans text-[11px] font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-xs cursor-pointer transition-colors"
                          >
                            Due {formatINR(order.balanceDue)}
                          </button>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-sans text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            Paid · {order.paymentMode.toUpperCase()}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditRegistration(order)}
                            title="Edit Registration"
                            aria-label={`Edit registration for ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-white text-amber-700 hover:bg-amber-100 border border-amber-300/90 cursor-pointer transition-colors shadow-[0_1px_1px_rgba(15,23,42,0.04)]"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'results')}
                            title="Enter Results"
                            aria-label={`Enter results for ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-white text-[#1D6FA5] hover:bg-[#EBF4FA] border border-[#1D6FA5]/30 cursor-pointer transition-colors shadow-[0_1px_1px_rgba(15,23,42,0.04)]"
                          >
                            <FlaskConical className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'report')}
                            title="View Report"
                            aria-label={`View report for ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-white text-[#0F4C5C] hover:bg-[#E8F1F4] border border-[#0F4C5C]/30 cursor-pointer transition-colors shadow-[0_1px_1px_rgba(15,23,42,0.04)]"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'bill')}
                            title="Bill & Receipt"
                            aria-label={`View bill for ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-white text-emerald-700 hover:bg-emerald-100 border border-emerald-300/90 cursor-pointer transition-colors shadow-[0_1px_1px_rgba(15,23,42,0.04)]"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(order, 'report')}
                            title="Print / Preview Report"
                            aria-label={`Print preview for ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-white text-slate-700 hover:bg-slate-100 border border-slate-300 cursor-pointer transition-colors shadow-[0_1px_1px_rgba(15,23,42,0.04)]"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(order, 'both')}
                            title="Send Report & Bill PDF on WhatsApp"
                            aria-label={`Send WhatsApp to ${order.patientName}`}
                            className="p-1.5 rounded-lg bg-white text-emerald-700 hover:bg-emerald-100 border border-emerald-300/90 cursor-pointer transition-colors shadow-[0_1px_1px_rgba(15,23,42,0.04)]"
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
                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#DC2626] text-white hover:bg-[#B91C1C] cursor-pointer shadow-xs"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(order.id)}
                                title="Delete order"
                                aria-label={`Delete order for ${order.patientName}`}
                                className="p-1.5 rounded-lg bg-white text-rose-700 hover:bg-rose-100 border border-rose-300/90 cursor-pointer transition-colors shadow-[0_1px_1px_rgba(15,23,42,0.04)]"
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
