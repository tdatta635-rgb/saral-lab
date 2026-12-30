import { UserPlus, ArrowRight, FileCheck2, Building2, Wallet, Database } from 'lucide-react';
import type { ActiveTab, LabTest, PatientOrder, UserRole } from '../types';
import { formatDisplayDate, formatINR, summarizeCollection, todayIsoDate } from '../utils/labLogic';

interface DashboardViewProps {
  orders: PatientOrder[];
  tests: LabTest[];
  role: UserRole;
  onNavigate: (tab: ActiveTab) => void;
  onOpenOrder: (order: PatientOrder, initialSection?: 'results' | 'report' | 'bill') => void;
  onLoadStarterCatalog: () => void;
  seeding: boolean;
}

export function DashboardView({
  orders,
  tests,
  role,
  onNavigate,
  onOpenOrder,
  onLoadStarterCatalog,
  seeding,
}: DashboardViewProps) {
  const today = todayIsoDate();
  const todayOrders = orders.filter((o) => o.visitDate === today);
  const todaySummary = summarizeCollection(todayOrders);
  const pendingReports = orders.filter((o) => o.orderStatus === 'pending' || o.orderStatus === 'partial').length;
  const pendingOutsource = orders.reduce(
    (sum, o) => sum + o.tests.filter((t) => t.executionMode === 'outsource' && t.outsourceStatus !== 'received').length,
    0,
  );
  const recentOrders = orders.slice(0, 8);

  return (
    <div className="space-y-6">
      {role === 'admin' && tests.length === 0 && (
        <div className="bg-white border border-[#DCE3EC] border-t-[3px] border-t-[#0F4C5C] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#E8F1F4] text-[#0F4C5C] border border-[#C6DCE2] flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">Load Starter Test Catalog</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Add common blood tests (CBC, LFT, KFT, Sugar, Lipid, Urine), Rapid Kit tests (HIV, HCV, HBsAg, Dengue, Malaria), and sample Outsource labs in one click. You can edit all rates later.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLoadStarterCatalog}
            disabled={seeding}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-colors"
          >
            {seeding ? 'Loading...' : 'Load Starter Tests'}
          </button>
        </div>
      )}

      {/* Today KPI Row */}
      <section aria-label="Today Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE3EC] border-t-[3px] border-t-[#1D6FA5] rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.05)]">
          <p className="text-xs font-medium text-slate-600 mb-1">Today's Patients</p>
          <p className="text-2xl font-bold text-[#0F172A] font-mono tabular-nums">
            {todaySummary.patientCount}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">{formatDisplayDate(today)}</p>
        </div>

        <div className="bg-white border border-[#DCE3EC] border-t-[3px] border-t-[#0F4C5C] rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.05)]">
          <p className="text-xs font-medium text-slate-600 mb-1">Today's Collection</p>
          <p className="text-2xl font-bold text-[#0F4C5C] font-mono tabular-nums">
            {formatINR(todaySummary.totalCollected)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Due {formatINR(todaySummary.totalDue)} · Disc {formatINR(todaySummary.totalDiscount)}
          </p>
        </div>

        <div className="bg-white border border-[#DCE3EC] border-t-[3px] border-t-[#D97706] rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.05)]">
          <p className="text-xs font-medium text-slate-600 mb-1">Pending Reports</p>
          <p className="text-2xl font-bold text-[#0F172A] font-mono tabular-nums">
            {pendingReports}
          </p>
          <p className="text-xs text-amber-700 mt-1">Need result entry</p>
        </div>

        <div className="bg-white border border-[#DCE3EC] border-t-[3px] border-t-slate-500 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.05)]">
          <p className="text-xs font-medium text-slate-600 mb-1">Outsource Pending</p>
          <p className="text-2xl font-bold text-[#0F172A] font-mono tabular-nums">
            {pendingOutsource}
          </p>
          <p className="text-xs text-slate-500 mt-1">Tests awaiting external lab</p>
        </div>
      </section>

      {/* Quick Actions */}
      <section aria-label="Quick Actions" className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('register')}
          className="text-left bg-white border border-[#DCE3EC] hover:border-[#0F4C5C] hover:bg-[#F8FAFC] rounded-xl p-4 flex items-center justify-between gap-3 cursor-pointer shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#E8F1F4] text-[#0F4C5C] flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </span>
            <span className="text-sm font-semibold text-[#0F172A] truncate">Register Patient</span>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="text-left bg-white border border-[#DCE3EC] hover:border-[#0F4C5C] hover:bg-[#F8FAFC] rounded-xl p-4 flex items-center justify-between gap-3 cursor-pointer shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#EBF4FA] text-[#1D6FA5] flex items-center justify-center shrink-0">
              <FileCheck2 className="w-4 h-4" />
            </span>
            <span className="text-sm font-semibold text-[#0F172A] truncate">Enter Results &amp; PDF</span>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('outsource')}
          className="text-left bg-white border border-[#DCE3EC] hover:border-[#0F4C5C] hover:bg-[#F8FAFC] rounded-xl p-4 flex items-center justify-between gap-3 cursor-pointer shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </span>
            <span className="text-sm font-semibold text-[#0F172A] truncate">Outsource Labs</span>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('collection')}
          className="text-left bg-white border border-[#DCE3EC] hover:border-[#0F4C5C] hover:bg-[#F8FAFC] rounded-xl p-4 flex items-center justify-between gap-3 cursor-pointer shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
            <span className="text-sm font-semibold text-[#0F172A] truncate">Daily Collection</span>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </section>

      {/* Recent Patients */}
      <section className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="px-5 py-4 border-b border-[#DCE3EC] flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-[#0F172A]">Recent Patients</h2>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-xs font-semibold text-[#0F4C5C] hover:text-[#1D6FA5] whitespace-nowrap cursor-pointer transition-colors"
          >
            View All Patients
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-600 mb-3">No patients registered yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer shadow-xs transition-colors"
            >
              Register First Patient
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#DCE3EC] text-xs text-slate-600 text-left bg-[#F8FAFC] uppercase tracking-wide">
                  <th className="py-3 px-4 font-semibold">Lab No</th>
                  <th className="py-3 px-4 font-semibold">Patient</th>
                  <th className="py-3 px-4 font-semibold">Tests</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Bill</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3EC]/70">
                {recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#F4F7FA]/80 transition-colors">
                    <td
                      className="py-3 px-4 font-mono text-xs font-bold text-[#0F172A] tabular-nums whitespace-nowrap"
                      title={order.legacyLabNo ? `Legacy Lab No: ${order.legacyLabNo}` : undefined}
                    >
                      {order.labNo}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F172A]">{order.patientName}</div>
                      <div className="text-xs text-slate-600 tabular-nums">
                        {order.age} {order.ageUnit} · {order.gender}
                        {order.mobile ? ` · ${order.mobile}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                      {order.tests.map((t) => t.name).join(', ')}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          order.orderStatus === 'ready' || order.orderStatus === 'reported'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : order.orderStatus === 'partial'
                            ? 'bg-[#EBF4FA] text-[#1D6FA5] border border-[#CBE0F0]'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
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
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-[#0F172A]">{formatINR(order.totalAmount)}</div>
                      {order.balanceDue > 0 ? (
                        <button
                          type="button"
                          onClick={() => onOpenOrder(order, 'bill')}
                          className="font-sans text-[11px] font-semibold text-[#DC2626] hover:text-[#B91C1C] underline underline-offset-2 cursor-pointer"
                        >
                          Due {formatINR(order.balanceDue)} · Update
                        </button>
                      ) : (
                        <div className="text-emerald-700 font-sans text-[11px] font-medium">Paid</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenOrder(order, 'results')}
                        className="text-xs font-semibold text-[#1D6FA5] hover:text-[#165985] mr-3 cursor-pointer"
                      >
                        Results
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenOrder(order, 'report')}
                        className="text-xs font-semibold text-[#0F4C5C] hover:text-[#0B3946] cursor-pointer"
                      >
                        Report
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
