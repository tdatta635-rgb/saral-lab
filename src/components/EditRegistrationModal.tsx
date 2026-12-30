import { useEffect, useMemo, useState } from 'react';
import {
  X,
  Search,
  Plus,
  Trash2,
  Save,
  AlertCircle,
  CheckCircle2,
  Home,
} from 'lucide-react';
import type {
  AgeUnit,
  ExecutionMode,
  Gender,
  LabTest,
  OrderedTest,
  OutsourceLab,
  PatientOrder,
} from '../types';
import {
  buildHomeCollectionItem,
  buildOrderedTestFromCatalog,
  formatDisplayDate,
  formatINR,
  HOME_COLLECTION_TEST_ID,
  isServiceChargeTest,
  recalculateEditedOrder,
  testHasEnteredValues,
} from '../utils/labLogic';

interface EditRegistrationModalProps {
  order: PatientOrder;
  catalogTests: LabTest[];
  outsourceLabs: OutsourceLab[];
  onClose: () => void;
  onSaveOrder: (updated: PatientOrder) => Promise<void>;
}

export function EditRegistrationModal({
  order,
  catalogTests,
  outsourceLabs,
  onClose,
  onSaveOrder,
}: EditRegistrationModalProps) {
  const [patientName, setPatientName] = useState(order.patientName);
  const [age, setAge] = useState(String(order.age));
  const [ageUnit, setAgeUnit] = useState<AgeUnit>(order.ageUnit);
  const [gender, setGender] = useState<Gender>(order.gender);
  const [mobile, setMobile] = useState(order.mobile || '');
  const [referredBy, setReferredBy] = useState(order.referredBy || 'Self');

  const [selectedTests, setSelectedTests] = useState<OrderedTest[]>(() => order.tests.map((t) => ({ ...t })));
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | ExecutionMode>('all');

  const existingHc = useMemo(
    () => selectedTests.find((t) => t.testId === HOME_COLLECTION_TEST_ID) || null,
    [selectedTests],
  );
  const [homeFeeInput, setHomeFeeInput] = useState(
    existingHc ? String(existingHc.rate) : '100',
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, saving]);

  const activeCatalog = useMemo(() => catalogTests.filter((t) => t.active), [catalogTests]);

  const filteredCatalog = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeCatalog.filter((t) => {
      if (modeFilter !== 'all' && t.executionMode !== modeFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [activeCatalog, searchTerm, modeFilter]);

  const medicalCount = useMemo(
    () => selectedTests.filter((t) => !isServiceChargeTest(t)).length,
    [selectedTests],
  );

  const preview = useMemo(
    () =>
      recalculateEditedOrder(order, {
        patientName,
        age: Number(age),
        ageUnit,
        gender,
        mobile,
        referredBy,
        tests: selectedTests,
      }),
    [order, patientName, age, ageUnit, gender, mobile, referredBy, selectedTests],
  );

  const originalTestIds = useMemo(() => new Set(order.tests.map((t) => t.testId)), [order.tests]);

  const handleAddTest = (test: LabTest) => {
    if (selectedTests.some((st) => st.testId === test.id)) return;
    if (selectedTests.length >= 30) {
      setError('Maximum 30 tests can be added to a single order.');
      return;
    }
    const ordered = buildOrderedTestFromCatalog(test, outsourceLabs);
    setSelectedTests((prev) => [...prev, ordered]);
    setError('');
  };

  const handleRemoveTest = (test: OrderedTest) => {
    if (!isServiceChargeTest(test) && medicalCount <= 1) {
      setError('At least one medical test must remain on this order.');
      return;
    }
    if (testHasEnteredValues(test) && confirmRemoveId !== test.testId) {
      setConfirmRemoveId(test.testId);
      setError('');
      return;
    }
    setSelectedTests((prev) => prev.filter((t) => t.testId !== test.testId));
    setConfirmRemoveId(null);
    setError('');
  };

  const handleApplyHomeFee = () => {
    const val = Number(homeFeeInput);
    if (!Number.isFinite(val) || val < 0) {
      setError('Enter a valid Home Collection fee (₹).');
      return;
    }
    const item = buildHomeCollectionItem(val);
    setHomeFeeInput(String(item.rate));
    setSelectedTests((prev) => {
      const idx = prev.findIndex((t) => t.testId === HOME_COLLECTION_TEST_ID);
      if (idx >= 0) return prev.map((t, i) => (i === idx ? item : t));
      if (prev.length >= 30) return prev;
      return [...prev, item];
    });
    setError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = patientName.trim();
    const ageNum = Number(age);

    if (!cleanName) {
      setError('Patient name is required.');
      return;
    }
    if (!age.trim() || !Number.isFinite(ageNum) || ageNum < 0 || ageNum > 150) {
      setError('Enter a valid age between 0 and 150.');
      return;
    }
    if (medicalCount === 0) {
      setError('Please keep at least one medical test in the order.');
      return;
    }
    if (selectedTests.length > 30) {
      setError('Maximum 30 tests allowed per order.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSaveOrder(preview.order);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const removedWithValuesCount = useMemo(() => {
    const keptIds = new Set(selectedTests.map((t) => t.testId));
    return order.tests.filter((t) => !keptIds.has(t.testId) && testHasEnteredValues(t)).length;
  }, [order.tests, selectedTests]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Edit registration for ${order.patientName}`}
      className="fixed inset-0 z-50 bg-[#0B2D38]/50 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4 no-print"
    >
      <form
        onSubmit={(e) => void handleSave(e)}
        className="bg-[#F4F7FA] border border-[#DCE3EC] rounded-xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="bg-white border-b border-[#DCE3EC] px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#0F172A] truncate">Edit Registration</h2>
            <p className="text-xs text-slate-600 tabular-nums">
              <span className="font-mono font-medium text-[#0F4C5C]">{order.labNo}</span> · {formatDisplayDate(order.visitDate)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit registration dialog"
            className="p-2 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-[#F4F7FA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Patient Details Card */}
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <h3 className="text-sm font-semibold text-[#0F172A]">Patient Details</h3>
            <div className="grid sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <label htmlFor="edit-patient-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Patient Name <span className="text-rose-600">*</span>
                </label>
                <input
                  id="edit-patient-name"
                  type="text"
                  maxLength={120}
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20"
                  placeholder="Enter patient name"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="edit-age" className="block text-xs font-medium text-slate-700 mb-1">
                  Age <span className="text-rose-600">*</span>
                </label>
                <input
                  id="edit-age"
                  type="number"
                  min={0}
                  max={150}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20 tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="edit-age-unit" className="block text-xs font-medium text-slate-700 mb-1">
                  Unit
                </label>
                <select
                  id="edit-age-unit"
                  value={ageUnit}
                  onChange={(e) => setAgeUnit(e.target.value as AgeUnit)}
                  className="w-full px-2.5 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20"
                >
                  <option value="Years">Years</option>
                  <option value="Months">Months</option>
                  <option value="Days">Days</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="edit-gender" className="block text-xs font-medium text-slate-700 mb-1">
                  Gender
                </label>
                <select
                  id="edit-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className="w-full px-2.5 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="sm:col-span-6">
                <label htmlFor="edit-mobile" className="block text-xs font-medium text-slate-700 mb-1">
                  Mobile Number <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  id="edit-mobile"
                  type="tel"
                  maxLength={20}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20 tabular-nums"
                  placeholder="10-digit WhatsApp / contact number"
                />
              </div>

              <div className="sm:col-span-6">
                <label htmlFor="edit-referred-by" className="block text-xs font-medium text-slate-700 mb-1">
                  Referred By
                </label>
                <input
                  id="edit-referred-by"
                  type="text"
                  maxLength={120}
                  value={referredBy}
                  onChange={(e) => setReferredBy(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20"
                  placeholder="Self or Doctor Name"
                />
              </div>
            </div>
          </div>

          {/* Selected Tests & Add Picker */}
          <div className="grid lg:grid-cols-12 gap-4">
            {/* Currently Selected Tests */}
            <div className="lg:col-span-6 bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-col shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Selected Tests ({selectedTests.length})
                </h3>
                <span className="text-[11px] font-medium text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Existing values kept safe
                </span>
              </div>

              {removedWithValuesCount > 0 && (
                <div className="mb-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                  {removedWithValuesCount} removed test{removedWithValuesCount === 1 ? '' : 's'} had entered values. Saving will remove those values.
                </div>
              )}

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {selectedTests.map((t) => {
                  const isHc = isServiceChargeTest(t);
                  const hasValues = testHasEnteredValues(t);
                  const isNew = !originalTestIds.has(t.testId);
                  const confirming = confirmRemoveId === t.testId;
                  return (
                    <div
                      key={t.testId}
                      className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                        confirming
                          ? 'bg-rose-50 border-rose-300'
                          : isNew
                          ? 'bg-[#EBF4FA] border-[#B8D6EA]'
                          : 'bg-[#F8FAFC] border-[#DCE3EC]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-[#0F172A] truncate">{t.name}</span>
                          {hasValues && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Has values
                            </span>
                          )}
                          {isNew && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#DCEAF4] text-[#0F4C5C] border border-[#B8D6EA]">
                              New
                            </span>
                          )}
                          {t.executionMode === 'outsource' && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-200 text-slate-800 border border-slate-300">
                              Outsource
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {isHc ? 'Service Charge' : `${t.code} · ${t.category}`}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                          {formatINR(t.rate)}
                        </span>
                        {confirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleRemoveTest(t)}
                              className="px-2 py-1 text-[10px] font-semibold rounded bg-[#DC2626] text-white hover:bg-[#B91C1C] cursor-pointer"
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="px-1.5 py-1 text-[10px] font-medium rounded border border-[#CBD5E1] bg-white text-slate-700 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRemoveTest(t)}
                            title={hasValues ? 'Remove test (clears entered values)' : `Remove ${t.name}`}
                            aria-label={`Remove ${t.name}`}
                            className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Optional Home Collection Fee adjustment */}
              <div className="mt-3 pt-3 border-t border-[#DCE3EC] flex items-center gap-2">
                <Home className="w-3.5 h-3.5 text-[#0F4C5C] shrink-0" />
                <span className="text-[11px] font-medium text-slate-700 shrink-0">Home Collection ₹</span>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={homeFeeInput}
                  onChange={(e) => setHomeFeeInput(e.target.value)}
                  className="w-20 px-2 py-1 text-xs border border-[#CBD5E1] rounded-lg tabular-nums focus:outline-none focus:border-[#1D6FA5]"
                  aria-label="Home collection fee"
                />
                <button
                  type="button"
                  onClick={handleApplyHomeFee}
                  className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#0F4C5C] text-[#0F4C5C] hover:bg-[#E8F1F4] cursor-pointer whitespace-nowrap"
                >
                  {existingHc ? 'Update Fee' : 'Add Fee'}
                </button>
              </div>
            </div>

            {/* Add Tests from Catalog */}
            <div className="lg:col-span-6 bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-col shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <h3 className="text-sm font-semibold text-[#0F172A] mb-2.5">Add Tests</h3>

              <div className="flex gap-2 mb-2.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search test name, code, or category..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1 mb-2.5 overflow-x-auto">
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
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer whitespace-nowrap transition-colors ${
                      modeFilter === key
                        ? 'bg-[#0F4C5C] text-white'
                        : 'bg-[#F4F7FA] text-slate-700 hover:bg-[#DCE3EC]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {filteredCatalog.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">No matching tests found.</p>
                ) : (
                  filteredCatalog.map((test) => {
                    const alreadyAdded = selectedTests.some((st) => st.testId === test.id);
                    return (
                      <div
                        key={test.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[#DCE3EC] hover:bg-[#F4F7FA]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#0F172A] truncate">{test.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {test.code} · {test.category} ·{' '}
                            {test.executionMode === 'rapid_kit'
                              ? 'Rapid Kit'
                              : test.executionMode === 'outsource'
                              ? 'Outsource'
                              : 'In-House'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs text-slate-700 tabular-nums">
                            {formatINR(test.rate)}
                          </span>
                          <button
                            type="button"
                            disabled={alreadyAdded}
                            onClick={() => handleAddTest(test)}
                            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md ${
                              alreadyAdded
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-[#0F4C5C] hover:bg-[#0B3946] text-white cursor-pointer'
                            }`}
                          >
                            {alreadyAdded ? 'Added' : (
                              <>
                                <Plus className="w-3 h-3" />
                                Add
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Live Billing Recalculation Summary */}
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-semibold text-[#0F172A]">Auto-Recalculated Billing</h3>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  preview.order.paymentStatus === 'paid'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : preview.order.paymentStatus === 'partial'
                    ? 'bg-[#EBF4FA] text-[#1D6FA5] border border-[#B8D6EA]'
                    : 'bg-rose-100 text-rose-800 border border-rose-300'
                }`}
              >
                {preview.order.paymentStatus.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#DCE3EC]">
                <div className="text-slate-500">Subtotal</div>
                <div className="font-mono font-semibold text-[#0F172A] text-sm tabular-nums mt-0.5">
                  {formatINR(preview.order.subtotal)}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#DCE3EC]">
                <div className="text-slate-500">
                  Discount ({preview.order.discountType === 'percent' ? `${preview.order.discountValue}%` : 'Flat'})
                </div>
                <div className="font-mono font-semibold text-slate-800 text-sm tabular-nums mt-0.5">
                  -{formatINR(preview.order.discountAmount)}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#E8F1F4] border border-[#C6DCE2]">
                <div className="text-[#0F4C5C] font-medium">New Total</div>
                <div className="font-mono font-bold text-[#0B2D38] text-sm tabular-nums mt-0.5">
                  {formatINR(preview.order.totalAmount)}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-emerald-800 font-medium">Already Paid</div>
                <div className="font-mono font-semibold text-emerald-950 text-sm tabular-nums mt-0.5">
                  {formatINR(preview.order.paidAmount)}
                </div>
              </div>
              <div className={`p-2.5 rounded-lg border ${preview.order.balanceDue > 0 ? 'bg-rose-50 border-rose-200' : 'bg-[#F8FAFC] border-[#DCE3EC]'}`}>
                <div className={preview.order.balanceDue > 0 ? 'text-rose-800 font-medium' : 'text-slate-500'}>
                  Balance Due
                </div>
                <div className={`font-mono font-bold text-sm tabular-nums mt-0.5 ${preview.order.balanceDue > 0 ? 'text-[#DC2626]' : 'text-[#0F172A]'}`}>
                  {formatINR(preview.order.balanceDue)}
                </div>
              </div>
            </div>

            {preview.discountClamped && (
              <p className="mt-2.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-1.5">
                Flat discount was adjusted down to match the reduced subtotal ({formatINR(preview.order.subtotal)}).
              </p>
            )}

            {preview.overpaidRefund > 0 && (
              <p className="mt-2.5 text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-300 rounded-md px-3 py-1.5">
                Already paid amount ({formatINR(order.paidAmount)}) exceeds the new total ({formatINR(preview.order.totalAmount)}). Paid amount is capped at the new total — please refund {formatINR(preview.overpaidRefund)} to the patient.
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-[#DCE3EC] px-5 py-3.5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg border border-[#CBD5E1] bg-white text-slate-700 hover:bg-[#F4F7FA] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#0F4C5C] hover:bg-[#0B3946] text-white shadow-xs disabled:opacity-60 cursor-pointer transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
