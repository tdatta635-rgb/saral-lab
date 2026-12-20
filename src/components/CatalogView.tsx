import React, { useMemo, useState } from 'react';
import { Plus, Edit2, Trash2, Search, Database, X } from 'lucide-react';
import type {
  ExecutionMode,
  LabTest,
  OutsourceLab,
  ParamType,
  TestParameterDef,
  UserRole,
} from '../types';
import { formatINR, sanitizeId } from '../utils/labLogic';

interface CatalogViewProps {
  tests: LabTest[];
  outsourceLabs: OutsourceLab[];
  role?: UserRole;
  onSaveTest: (test: Omit<LabTest, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteTest: (testId: string) => Promise<void>;
  onLoadStarterCatalog: () => Promise<void>;
  seeding: boolean;
}

const emptyParam = (): TestParameterDef => ({
  id: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
  name: '',
  paramType: 'numeric',
  unit: '',
  refRange: '',
  refMale: '',
  refFemale: '',
  options: [],
  defaultValue: '',
  abnormalOptions: [],
});

export function CatalogView({
  tests,
  outsourceLabs,
  role = 'admin',
  onSaveTest,
  onDeleteTest,
  onLoadStarterCatalog,
  seeding,
}: CatalogViewProps) {
  const isAdmin = role === 'admin';
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | ExecutionMode>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: '',
    code: '',
    category: 'Hematology',
    sampleType: 'Serum',
    executionMode: 'in_house' as ExecutionMode,
    rate: '',
    defaultOutsourceLabId: '',
    method: '',
    kitName: '',
    active: true,
    parameters: [emptyParam()] as TestParameterDef[],
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tests.filter((t) => {
      if (modeFilter !== 'all' && t.executionMode !== modeFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [tests, search, modeFilter]);

  const openNew = () => {
    setEditingId(null);
    setError('');
    setForm({
      name: '',
      code: '',
      category: 'Serology / Rapid',
      sampleType: 'Serum / Whole Blood',
      executionMode: 'in_house',
      rate: '',
      defaultOutsourceLabId: outsourceLabs[0]?.id || '',
      method: '',
      kitName: '',
      active: true,
      parameters: [emptyParam()],
    });
    setEditorOpen(true);
  };

  const openEdit = (t: LabTest) => {
    setEditingId(t.id);
    setError('');
    setForm({
      name: t.name,
      code: t.code,
      category: t.category,
      sampleType: t.sampleType,
      executionMode: t.executionMode,
      rate: String(t.rate),
      defaultOutsourceLabId: t.defaultOutsourceLabId,
      method: t.method,
      kitName: t.kitName,
      active: t.active,
      parameters: t.parameters.length > 0 ? t.parameters.map((p) => ({ ...p })) : [emptyParam()],
    });
    setEditorOpen(true);
  };

  const updateParam = <K extends keyof TestParameterDef>(
    idx: number,
    key: K,
    value: TestParameterDef[K],
  ) => {
    setForm((prev) => ({
      ...prev,
      parameters: prev.parameters.map((p, i) => (i === idx ? { ...p, [key]: value } : p)),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const rateVal = Number(form.rate);
    if (!form.name.trim() || !form.code.trim()) {
      setError('Test name and short code are required.');
      return;
    }
    if (!Number.isFinite(rateVal) || rateVal < 0) {
      setError('Enter a valid rate (₹).');
      return;
    }
    for (let i = 0; i < form.parameters.length; i += 1) {
      const p = form.parameters[i];
      const hasDetails =
        (p.unit || '').trim().length > 0 ||
        (p.refRange || '').trim().length > 0 ||
        (p.options || []).some((o) => o.trim().length > 0) ||
        (p.abnormalOptions || []).some((o) => o.trim().length > 0);
      if (!(p.name || '').trim() && hasDetails) {
        setError(`Enter a parameter name for row ${i + 1} (where you entered unit or normal range).`);
        return;
      }
    }
    const cleanParams = form.parameters
      .filter((p) => (p.name || '').trim().length > 0)
      .slice(0, 25)
      .map((p) => ({
        id: String(p.id || '').trim() || `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        name: String(p.name || '').trim(),
        paramType: (p.paramType === 'select' || p.paramType === 'text' ? p.paramType : 'numeric') as ParamType,
        unit: String(p.unit || '').trim(),
        refRange: String(p.refRange || '').trim(),
        refMale: String(p.refMale || '').trim(),
        refFemale: String(p.refFemale || '').trim(),
        defaultValue: String(p.defaultValue || ''),
        options: (p.options || []).map((o) => String(o || '').trim()).filter(Boolean),
        abnormalOptions: (p.abnormalOptions || []).map((o) => String(o || '').trim()).filter(Boolean),
      }));

    setSaving(true);
    try {
      const id = editingId || `test_${sanitizeId(form.code || form.name, 't')}_${Date.now().toString(36).slice(-4)}`;
      await onSaveTest({
        id,
        name: form.name.trim().slice(0, 120),
        code: form.code.trim().toUpperCase().slice(0, 32),
        category: form.category.trim().slice(0, 60) || 'General',
        sampleType: form.sampleType.trim().slice(0, 60) || 'Blood',
        executionMode: form.executionMode,
        rate: rateVal,
        defaultOutsourceLabId: form.executionMode === 'outsource' ? form.defaultOutsourceLabId : '',
        method: form.method.trim().slice(0, 120),
        kitName: form.kitName.trim().slice(0, 120),
        parameters: cleanParams,
        active: form.active,
      });
      setEditorOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save test.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tests, codes, rapid kits..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            {([
              ['all', 'All'],
              ['in_house', 'In-House'],
              ['rapid_kit', 'Rapid Kit'],
              ['outsource', 'Outsource'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setModeFilter(key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  modeFilter === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => void onLoadStarterCatalog()}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Loading...' : 'Load Starter Tests'}
            </button>
          )}
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Test
          </button>
        </div>
      </div>

      {!isAdmin && (
        <div className="px-4 py-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-800">
          You can add new tests here for registration and reporting. Only an Admin can edit or delete existing tests.
        </div>
      )}

      {/* Catalog Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No tests in catalog yet. Click &quot;Add Test&quot;{isAdmin ? ' or "Load Starter Tests"' : ''}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 text-left">
                  <th className="py-2.5 px-4 font-medium">Test Name</th>
                  <th className="py-2.5 px-4 font-medium">Category</th>
                  <th className="py-2.5 px-4 font-medium">Type</th>
                  <th className="py-2.5 px-4 font-medium">Parameters</th>
                  <th className="py-2.5 px-4 font-medium text-right">Rate (₹)</th>
                  {isAdmin && <th className="py-2.5 px-4 font-medium text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">
                        {t.name} {!t.active && <span className="text-xs text-slate-400">(Hidden)</span>}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">
                        {t.code} · {t.sampleType}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{t.category}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {t.executionMode === 'rapid_kit'
                        ? 'Rapid Kit'
                        : t.executionMode === 'outsource'
                        ? 'Outsource'
                        : 'In-House'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums">
                      <div className="font-medium text-slate-700">
                        {t.parameters.length} param{t.parameters.length === 1 ? '' : 's'}
                      </div>
                      {t.parameters.length > 0 && (
                        <div className="text-[11px] text-slate-500 max-w-xs truncate">
                          {t.parameters
                            .slice(0, 3)
                            .map((p) => (p.unit ? `${p.name} (${p.unit})` : p.name))
                            .join(', ')}
                          {t.parameters.length > 3 ? '…' : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {formatINR(t.rate)}
                    </td>
                    {isAdmin && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          aria-label={`Edit ${t.name}`}
                          className="p-2 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteTest(t.id)}
                          aria-label={`Delete ${t.name}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Test Modal */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? 'Edit Test' : 'Add Custom Test'}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editingId ? 'Edit Test & Rate' : 'Add New Customized Test'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close test editor"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div role="alert" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="grid sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Test Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. HIV I & II (Rapid Card)"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Short Code *</label>
                  <input
                    required
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    placeholder="HIV"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Rate (₹) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={form.rate}
                    onChange={(e) => setForm((f) => ({ ...f, rate: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <input
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    placeholder="Hematology / Serology / Rapid"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Execution Type</label>
                  <select
                    value={form.executionMode}
                    onChange={(e) => setForm((f) => ({ ...f, executionMode: e.target.value as ExecutionMode }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="in_house">In-House</option>
                    <option value="rapid_kit">Rapid Kit</option>
                    <option value="outsource">Outsource</option>
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sample Type</label>
                  <input
                    value={form.sampleType}
                    onChange={(e) => setForm((f) => ({ ...f, sampleType: e.target.value }))}
                    placeholder="Serum / Whole Blood"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                  <input
                    value={form.method}
                    onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
                    placeholder="e.g. Immunochromatographic Rapid Card"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                {form.executionMode === 'rapid_kit' && (
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Default Rapid Kit Name</label>
                    <input
                      value={form.kitName}
                      onChange={(e) => setForm((f) => ({ ...f, kitName: e.target.value }))}
                      placeholder="e.g. Tridot / Dengue Duo"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                )}

                {form.executionMode === 'outsource' && (
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Default Outsource Lab</label>
                    <select
                      value={form.defaultOutsourceLabId}
                      onChange={(e) => setForm((f) => ({ ...f, defaultOutsourceLabId: e.target.value }))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">None selected</option>
                      {outsourceLabs.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Parameters */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Parameters / Sub-tests ({form.parameters.length}/25)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) =>
                        f.parameters.length >= 25
                          ? f
                          : { ...f, parameters: [...f.parameters, emptyParam()] },
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Parameter
                  </button>
                </div>

                <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-3 text-[11px] font-medium text-slate-500">
                  <span className="sm:col-span-4">Parameter Name *</span>
                  <span className="sm:col-span-3">Result Type</span>
                  <span className="sm:col-span-2">Unit</span>
                  <span className="sm:col-span-2">Normal Range</span>
                  <span className="sm:col-span-1 text-right">Del</span>
                </div>

                <div className="space-y-2.5">
                  {form.parameters.map((param, idx) => (
                    <div key={param.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                      <div className="grid sm:grid-cols-12 gap-2 items-center">
                        <div className="sm:col-span-4">
                          <label className="block sm:hidden text-[11px] font-medium text-slate-500 mb-0.5">
                            Parameter Name *
                          </label>
                          <input
                            value={param.name}
                            onChange={(e) => updateParam(idx, 'name', e.target.value)}
                            placeholder="e.g. Hemoglobin"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block sm:hidden text-[11px] font-medium text-slate-500 mb-0.5">
                            Result Type
                          </label>
                          <select
                            value={param.paramType}
                            onChange={(e) => updateParam(idx, 'paramType', e.target.value as ParamType)}
                            className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                          >
                            <option value="numeric">Numeric</option>
                            <option value="select">Rapid / Dropdown</option>
                            <option value="text">Free Text</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block sm:hidden text-[11px] font-medium text-slate-500 mb-0.5">
                            Unit
                          </label>
                          <input
                            value={param.unit}
                            onChange={(e) => updateParam(idx, 'unit', e.target.value)}
                            placeholder="g/dL"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block sm:hidden text-[11px] font-medium text-slate-500 mb-0.5">
                            Normal Range
                          </label>
                          <input
                            value={param.refRange}
                            onChange={(e) => updateParam(idx, 'refRange', e.target.value)}
                            placeholder="12.0 - 17.0"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              parameters: f.parameters.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label="Remove parameter"
                          className="sm:col-span-1 p-1.5 text-slate-400 hover:text-red-700 justify-self-end cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {param.paramType === 'select' && (
                        <div className="grid sm:grid-cols-2 gap-2">
                          <input
                            value={param.options.join(', ')}
                            onChange={(e) =>
                              updateParam(
                                idx,
                                'options',
                                e.target.value.split(',').map((s) => s.trim()),
                              )
                            }
                            placeholder="Options (comma separated): Non-Reactive, Reactive"
                            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                          />
                          <input
                            value={param.abnormalOptions.join(', ')}
                            onChange={(e) =>
                              updateParam(
                                idx,
                                'abnormalOptions',
                                e.target.value.split(',').map((s) => s.trim()),
                              )
                            }
                            placeholder="Flag as Alert (comma separated): Reactive, Positive"
                            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                  className="accent-teal-700 w-4 h-4"
                />
                Show this test in Patient Registration
              </label>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Test'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
