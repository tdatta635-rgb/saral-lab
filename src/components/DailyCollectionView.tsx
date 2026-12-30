import { useMemo, useState } from 'react';
import { Download, Printer, FileSpreadsheet } from 'lucide-react';
import type { LabSettings, PatientOrder } from '../types';
import {
  buildCollectionCsv,
  formatDisplayDate,
  formatINR,
  summarizeCollection,
  todayIsoDate,
} from '../utils/labLogic';
import { downloadCollectionPdf } from '../utils/pdfGenerator';

interface DailyCollectionViewProps {
  orders: PatientOrder[];
  settings: LabSettings;
}

export function DailyCollectionView({ orders, settings }: DailyCollectionViewProps) {
  const today = todayIsoDate();
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [showHeader, setShowHeader] = useState<boolean>(Boolean(settings.includePdfHeader));

  const filteredOrders = useMemo(
    () => orders.filter((o) => o.visitDate >= fromDate && o.visitDate <= toDate),
    [orders, fromDate, toDate],
  );

  const summary = useMemo(() => summarizeCollection(filteredOrders), [filteredOrders]);

  const dateLabel =
    fromDate === toDate ? formatDisplayDate(fromDate) : `${formatDisplayDate(fromDate)} to ${formatDisplayDate(toDate)}`;

  const setYesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const iso = todayIsoDate(d);
    setFromDate(iso);
    setToDate(iso);
  };

  const setThisMonth = () => {
    const d = new Date();
    const first = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
    setFromDate(first);
    setToDate(today);
  };

  const handleExportCsv = () => {
    const csv = buildCollectionCsv(filteredOrders);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Collection_${fromDate}_${toDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between no-print">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setFromDate(today);
                setToDate(today);
              }}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                fromDate === today && toDate === today ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={setYesterday}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={setThisMonth}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              This Month
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg tabular-nums"
            />
            <span className="text-slate-500">to</span>
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 mr-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showHeader}
              onChange={(e) => setShowHeader(e.target.checked)}
              className="accent-[#0F4C5C] w-4 h-4"
            />
            Show Header
          </label>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredOrders.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => downloadCollectionPdf(filteredOrders, settings, dateLabel, showHeader)}
            disabled={filteredOrders.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-slate-900 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Printable Collection Report */}
      <div className="print-sheet space-y-5">
        {showHeader ? (
          <div className="hidden print:block border-b-2 border-[#0F4C5C] pb-3 mb-4">
            <h1 className="text-xl font-bold text-slate-900">{settings.labName}</h1>
            <p className="text-xs text-slate-600">Daily Collection Report · {dateLabel}</p>
          </div>
        ) : (
          <div className="hidden print:block text-xs font-semibold text-slate-800 pb-2">
            Daily Collection Report · {dateLabel}
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
            <p className="text-xs text-slate-500">Patients</p>
            <p className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
              {summary.patientCount}
            </p>
          </div>
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
            <p className="text-xs text-slate-500">Gross Bill</p>
            <p className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
              {formatINR(summary.grossTotal)}
            </p>
          </div>
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
            <p className="text-xs text-slate-500">Discount</p>
            <p className="text-xl font-semibold text-amber-700 font-mono tabular-nums mt-1">
              {formatINR(summary.totalDiscount)}
            </p>
          </div>
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
            <p className="text-xs text-slate-500">Net Billed</p>
            <p className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
              {formatINR(summary.netBilled)}
            </p>
          </div>
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
            <p className="text-xs text-slate-500">Collected</p>
            <p className="text-xl font-semibold text-[#0F4C5C] font-mono tabular-nums mt-1">
              {formatINR(summary.totalCollected)}
            </p>
          </div>
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
            <p className="text-xs text-slate-500">Balance Due</p>
            <p className="text-xl font-semibold text-red-700 font-mono tabular-nums mt-1">
              {formatINR(summary.totalDue)}
            </p>
          </div>
        </div>

        {/* Breakdown Row */}
        <div className="grid md:grid-cols-2 gap-4">
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
            <h2 className="text-xs font-semibold text-slate-900 mb-3">Collection by Payment Mode</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">Cash</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(summary.byPaymentMode.cash)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">UPI</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(summary.byPaymentMode.upi)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Card</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(summary.byPaymentMode.card)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Credit Paid</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(summary.byPaymentMode.credit)}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4">
            <h2 className="text-xs font-semibold text-slate-900 mb-3">Tests Breakdown</h2>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">In-House</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {summary.inHouseTestCount} tests
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Rapid Kit</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {summary.rapidKitTestCount} tests
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Outsourced</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {summary.outsourceTestCount} ({formatINR(summary.outsourceBilledValue)})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Itemized Ledger */}
        <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DCE3EC] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Bills Ledger — {dateLabel}</h2>
            <span className="text-xs text-slate-500 tabular-nums">{filteredOrders.length} records</span>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No collections recorded in this date range.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#DCE3EC] bg-slate-50 text-slate-500 text-left">
                    <th className="py-2.5 px-3 font-medium">Lab No</th>
                    <th className="py-2.5 px-3 font-medium">Patient</th>
                    <th className="py-2.5 px-3 font-medium">Tests</th>
                    <th className="py-2.5 px-3 font-medium text-right">Gross</th>
                    <th className="py-2.5 px-3 font-medium text-right">Discount</th>
                    <th className="py-2.5 px-3 font-medium text-right">Net</th>
                    <th className="py-2.5 px-3 font-medium text-right">Paid</th>
                    <th className="py-2.5 px-3 font-medium text-right">Due</th>
                    <th className="py-2.5 px-3 font-medium">Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td
                        className="py-2.5 px-3 font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap"
                        title={o.legacyLabNo ? `Legacy Lab No: ${o.legacyLabNo}` : undefined}
                      >
                        {o.labNo}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">{o.patientName}</td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-48 truncate">
                        {o.tests.map((t) => t.code).join(', ')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINR(o.subtotal)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                        {o.discountAmount > 0 ? formatINR(o.discountAmount) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">{formatINR(o.totalAmount)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F4C5C] font-medium">{formatINR(o.paidAmount)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-700">
                        {o.balanceDue > 0 ? formatINR(o.balanceDue) : '—'}
                      </td>
                      <td className="py-2.5 px-3 uppercase text-slate-600">{o.paymentMode}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
