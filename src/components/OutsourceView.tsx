import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Building2, Edit2 } from 'lucide-react';
import type { OutsourceLab, OutsourceStatus, PatientOrder, UserRole } from '../types';
import { formatDisplayDate, formatINR, sanitizeId } from '../utils/labLogic';

interface OutsourceViewProps {
  orders: PatientOrder[];
  outsourceLabs: OutsourceLab[];
  role: UserRole;
  onSaveLab: (lab: Omit<OutsourceLab, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteLab: (labId: string) => Promise<void>;
  onUpdateOutsourceTest: (
    order: PatientOrder,
    testId: string,
    patch: {
      outsourceLabId: string;
      outsourceLabName: string;
      outsourceStatus: OutsourceStatus;
      outsourceRefNo: string;
      outsourceCost: number;
    },
  ) => Promise<void>;
  onOpenOrder: (order: PatientOrder, section: 'results' | 'report' | 'bill') => void;
}

export function OutsourceView({
  orders,
  outsourceLabs,
  role,
  onSaveLab,
  onDeleteLab,
  onUpdateOutsourceTest,
  onOpenOrder,
}: OutsourceViewProps) {
  const [tab, setTab] = useState<'tracker' | 'labs'>('tracker');
  const [statusFilter, setStatusFilter] = useState<'all' | OutsourceStatus>('all');
  const [editingLabId, setEditingLabId] = useState<string | null>(null);
  const [labForm, setLabForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    address: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const outsourcedRows = useMemo(() => {
    const rows: { order: PatientOrder; test: PatientOrder['tests'][number] }[] = [];
    for (const o of orders) {
      for (const t of o.tests) {
        if (t.executionMode === 'outsource') {
          if (statusFilter === 'all' || t.outsourceStatus === statusFilter) {
            rows.push({ order: o, test: t });
          }
        }
      }
    }
    return rows;
  }, [orders, statusFilter]);

  const handleSaveLab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!labForm.name.trim()) return;
    setSaving(true);
    try {
      const id = editingLabId || `out_${sanitizeId(labForm.name, 'lab')}_${Date.now().toString(36).slice(-4)}`;
      await onSaveLab({
        id,
        name: labForm.name.trim(),
        contactPerson: labForm.contactPerson.trim(),
        phone: labForm.phone.trim(),
        address: labForm.address.trim(),
        notes: labForm.notes.trim(),
        active: true,
      });
      setEditingLabId(null);
      setLabForm({ name: '', contactPerson: '', phone: '', address: '', notes: '' });
    } finally {
      setSaving(false);
    }
  };

  const startEditLab = (lab: OutsourceLab) => {
    setEditingLabId(lab.id);
    setLabForm({
      name: lab.name,
      contactPerson: lab.contactPerson,
      phone: lab.phone,
      address: lab.address,
      notes: lab.notes,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('tracker')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'tracker' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Outsourced Tests ({outsourcedRows.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('labs')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'labs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Partner Lab Names ({outsourceLabs.length})
          </button>
        </div>

        {tab === 'tracker' && (
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              ['all', 'All'],
              ['pending', 'Pending'],
              ['sent', 'Sample Sent'],
              ['received', 'Received'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  statusFilter === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'tracker' ? (
        <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
          {outsourcedRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No outsourced tests found for this status.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#DCE3EC] bg-slate-50 text-xs text-slate-500 text-left">
                    <th className="py-2.5 px-4 font-medium">Lab No / Date</th>
                    <th className="py-2.5 px-4 font-medium">Patient</th>
                    <th className="py-2.5 px-4 font-medium">Test</th>
                    <th className="py-2.5 px-4 font-medium">Partner Lab</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Billed</th>
                    <th className="py-2.5 px-4 font-medium text-right">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {outsourcedRows.map(({ order, test }) => (
                    <tr key={`${order.id}_${test.testId}`} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div
                          className="font-mono text-xs font-bold text-slate-900 tabular-nums"
                          title={order.legacyLabNo ? `Legacy Lab No: ${order.legacyLabNo}` : undefined}
                        >
                          {order.labNo}
                        </div>
                        <div className="text-xs text-slate-500">{formatDisplayDate(order.visitDate)}</div>
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <div className="font-medium text-slate-900">{order.patientName}</div>
                        {order.mobile && <div className="text-slate-500 tabular-nums">{order.mobile}</div>}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-800">{test.name}</td>
                      <td className="py-2.5 px-4">
                        <select
                          aria-label={`Partner lab for ${test.name}`}
                          value={test.outsourceLabId}
                          onChange={(e) => {
                            const lab = outsourceLabs.find((l) => l.id === e.target.value);
                            void onUpdateOutsourceTest(order, test.testId, {
                              outsourceLabId: lab?.id || '',
                              outsourceLabName: lab?.name || '',
                              outsourceStatus: test.outsourceStatus,
                              outsourceRefNo: test.outsourceRefNo,
                              outsourceCost: test.outsourceCost,
                            });
                          }}
                          className="px-2 py-1 text-xs bg-white border border-[#CBD5E1] rounded-md"
                        >
                          <option value="">Select lab...</option>
                          {outsourceLabs.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          aria-label={`Status for ${test.name}`}
                          value={test.outsourceStatus}
                          onChange={(e) =>
                            void onUpdateOutsourceTest(order, test.testId, {
                              outsourceLabId: test.outsourceLabId,
                              outsourceLabName: test.outsourceLabName,
                              outsourceStatus: e.target.value as OutsourceStatus,
                              outsourceRefNo: test.outsourceRefNo,
                              outsourceCost: test.outsourceCost,
                            })
                          }
                          className="px-2 py-1 text-xs bg-white border border-[#CBD5E1] rounded-md"
                        >
                          <option value="pending">Pending</option>
                          <option value="sent">Sample Sent</option>
                          <option value="received">Report Received</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                        {formatINR(test.rate)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenOrder(order, 'results')}
                          className="text-xs font-medium text-[#0F4C5C] hover:text-[#0F4C5C] cursor-pointer whitespace-nowrap"
                        >
                          Enter / View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleSaveLab} className="lg:col-span-4 bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              {editingLabId ? 'Edit Outsource Lab' : 'Add Outsource Lab Name'}
            </h2>
            <div>
              <label htmlFor="ol-name" className="block text-xs font-medium text-slate-700 mb-1">
                Lab Name *
              </label>
              <input
                id="ol-name"
                required
                value={labForm.name}
                onChange={(e) => setLabForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Metro Reference Lab"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ol-contact" className="block text-xs font-medium text-slate-700 mb-1">
                Contact Person
              </label>
              <input
                id="ol-contact"
                value={labForm.contactPerson}
                onChange={(e) => setLabForm((f) => ({ ...f, contactPerson: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ol-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                id="ol-phone"
                value={labForm.phone}
                onChange={(e) => setLabForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ol-address" className="block text-xs font-medium text-slate-700 mb-1">
                Address
              </label>
              <input
                id="ol-address"
                value={labForm.address}
                onChange={(e) => setLabForm((f) => ({ ...f, address: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ol-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Notes (pickup time, special tests)
              </label>
              <textarea
                id="ol-notes"
                rows={2}
                value={labForm.notes}
                onChange={(e) => setLabForm((f) => ({ ...f, notes: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingLabId ? 'Update Lab' : 'Add Lab'}
              </button>
              {editingLabId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLabId(null);
                    setLabForm({ name: '', contactPerson: '', phone: '', address: '', notes: '' });
                  }}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#DCE3EC] rounded-xl divide-y divide-slate-100">
            {outsourceLabs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No outsource partner labs added yet. Use the form on the left to add lab names.
              </div>
            ) : (
              outsourceLabs.map((lab) => (
                <div key={lab.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900">{lab.name}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {[lab.contactPerson, lab.phone].filter(Boolean).join(' · ') || 'No contact added'}
                      </p>
                      {lab.address && <p className="text-xs text-slate-500 mt-0.5">{lab.address}</p>}
                      {lab.notes && <p className="text-xs text-slate-500 mt-1">{lab.notes}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditLab(lab)}
                      aria-label={`Edit ${lab.name}`}
                      className="p-2 rounded-lg text-slate-500 hover:text-[#0F4C5C] hover:bg-[#E8F1F4] cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    {role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => void onDeleteLab(lab.id)}
                        aria-label={`Delete ${lab.name}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
