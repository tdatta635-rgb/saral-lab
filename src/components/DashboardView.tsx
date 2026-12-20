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
        <div className="bg-white border border-teal-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Load Starter Test Catalog</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Add common blood tests (CBC, LFT, KFT, Sugar, Lipid, Urine), Rapid Kit tests (HIV, HCV, HBsAg, Dengue, Malaria), and sample Outsource labs in one click. You can edit all rates later.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLoadStarterCatalog}
            disabled={seeding}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {seeding ? 'Loading...' : 'Load Starter Tests'}
          </button>
        </div>
      )}

      {/* Today KPI Row */}
      <section aria-label="Today Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">Today's Patients</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {todaySummary.patientCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">{formatDisplayDate(today)}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">Today's Collection</p>
          <p className="text-2xl font-semibold text-teal-700 font-mono tabular-nums">
            {formatINR(todaySummary.totalCollected)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Due {formatINR(todaySummary.totalDue)} · Disc {formatINR(todaySummary.totalDiscount)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">Pending Reports</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {pendingReports}
          </p>
          <p className="text-xs text-slate-500 mt-1">Need result entry</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">Outsource Pending</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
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
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-xl p-4 flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <UserPlus className="w-4 h-4 text-teal-700 shrink-0" />
            <span className="text-sm font-medium text-slate-900 truncate">Register Patient</span>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-xl p-4 flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <FileCheck2 className="w-4 h-4 text-teal-700 shrink-0" />
            <span className="text-sm font-medium text-slate-900 truncate">Enter Results & PDF</span>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('outsource')}
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-xl p-4 flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Building2 className="w-4 h-4 text-teal-700 shrink-0" />
            <span className="text-sm font-medium text-slate-900 truncate">Outsource Labs</span>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('collection')}
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-xl p-4 flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Wallet className="w-4 h-4 text-teal-700 shrink-0" />
            <span className="text-sm font-medium text-slate-900 truncate">Daily Collection</span>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </section>

      {/* Recent Patients */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-slate-900">Recent Patients</h2>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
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
              className="px-4 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
            >
              Register First Patient
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 text-left bg-slate-50">
                  <th className="py-2.5 px-4 font-medium">Lab No</th>
                  <th className="py-2.5 px-4 font-medium">Patient</th>
                  <th className="py-2.5 px-4 font-medium">Tests</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Bill</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {order.labNo}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{order.patientName}</div>
                      <div className="text-xs text-slate-500">
                        {order.age} {order.ageUnit} · {order.gender}
                        {order.mobile ? ` · ${order.mobile}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 max-w-xs truncate">
                      {order.tests.map((t) => t.name).join(', ')}
                    </td>
                    <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          order.orderStatus === 'ready' || order.orderStatus === 'reported'
                            ? 'text-green-700 font-medium'
                            : 'text-amber-700 font-medium'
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
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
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
                        <div className="text-slate-500">Paid</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenOrder(order, 'results')}
                        className="text-xs font-medium text-teal-700 hover:text-teal-800 mr-3 cursor-pointer"
                      >
                        Results
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenOrder(order, 'report')}
                        className="text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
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
