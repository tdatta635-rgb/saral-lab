import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  X,
  Building2,
  ArrowLeft,
  ArrowRight,
  Check,
  User,
  FlaskConical,
  CreditCard,
  Home,
} from 'lucide-react';
import type {
  AgeUnit,
  DiscountType,
  ExecutionMode,
  Gender,
  LabSettings,
  LabTest,
  OrderedTest,
  OutsourceLab,
  PatientOrder,
  PaymentMode,
  UserRole,
} from '../types';
import {
  buildHomeCollectionItem,
  calculateBill,
  formatINR,
  formatPatientFullName,
  HOME_COLLECTION_TEST_ID,
  isServiceChargeTest,
  PATIENT_TITLES,
  type PatientTitle,
  sanitizeId,
  todayIsoDate,
} from '../utils/labLogic';

interface RegisterPatientViewProps {
  tests: LabTest[];
  outsourceLabs: OutsourceLab[];
  nextLabNoPreview: string;
  needsMigrationFirst: boolean;
  settings: LabSettings;
  role: UserRole;
  onCreateOrder: (
    orderData: Omit<
      PatientOrder,
      'labNo' | 'serialNo' | 'legacyLabNo' | 'createdAt' | 'updatedAt' | 'createdBy' | 'createdByName'
    >,
  ) => Promise<void>;
  onQuickAddOutsourceLab: (name: string, phone: string) => Promise<OutsourceLab>;
}

export function RegisterPatientView({
  tests,
  outsourceLabs,
  nextLabNoPreview,
  needsMigrationFirst,
  settings,
  role,
  onCreateOrder,
  onQuickAddOutsourceLab,
}: RegisterPatientViewProps) {
  const [patientTitle, setPatientTitle] = useState<PatientTitle>('NONE');
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [ageUnit, setAgeUnit] = useState<AgeUnit>('Years');
  const [gender, setGender] = useState<Gender>('Male');
  const [mobile, setMobile] = useState('');
  const [referredBy, setReferredBy] = useState('Self');
  const [sampleType, setSampleType] = useState('Blood');
  const [visitDate, setVisitDate] = useState(todayIsoDate());
  const [notes, setNotes] = useState('');

  const [selectedTests, setSelectedTests] = useState<OrderedTest[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | ExecutionMode>('all');

  const [discountType, setDiscountType] = useState<DiscountType>('percent');
  const [discountValue, setDiscountValue] = useState<string>('0');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [paidInput, setPaidInput] = useState<string>('');
  const [paidTouched, setPaidTouched] = useState(false);

  const [showCustomTest, setShowCustomTest] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customRate, setCustomRate] = useState('');
  const [customMode, setCustomMode] = useState<ExecutionMode>('outsource');
  const [customLabId, setCustomLabId] = useState('');

  const [showAddLab, setShowAddLab] = useState(false);
  const [newLabName, setNewLabName] = useState('');
  const [newLabPhone, setNewLabPhone] = useState('');

  const [showHomeCollection, setShowHomeCollection] = useState(false);
  const [homeCollectionFee, setHomeCollectionFee] = useState('100');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const discountInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (step === 1) {
        nameInputRef.current?.focus();
      } else if (step === 2) {
        searchInputRef.current?.focus();
      } else if (step === 3) {
        discountInputRef.current?.focus();
      }
    }, 30);
    return () => window.clearTimeout(timer);
  }, [step]);

  const activeTests = useMemo(() => tests.filter((t) => t.active), [tests]);

  const filteredCatalog = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeTests.filter((t) => {
      if (modeFilter !== 'all' && t.executionMode !== modeFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [activeTests, searchTerm, modeFilter]);

  const subtotal = useMemo(
    () => selectedTests.reduce((sum, t) => sum + (Number.isFinite(t.rate) ? t.rate : 0), 0),
    [selectedTests],
  );

  const discountNum = Number(discountValue) || 0;
  const preliminaryBill = calculateBill({
    subtotal,
    discountType,
    discountValue: discountNum,
    paidAmount: 0,
    role,
    maxTechnicianDiscountPct: settings.maxTechnicianDiscountPct,
  });

  const effectivePaidInput = paidTouched
    ? Number(paidInput) || 0
    : paymentMode === 'credit'
    ? 0
    : preliminaryBill.totalAmount;

  const bill = calculateBill({
    subtotal,
    discountType,
    discountValue: discountNum,
    paidAmount: effectivePaidInput,
    role,
    maxTechnicianDiscountPct: settings.maxTechnicianDiscountPct,
  });

  const addCatalogTest = (test: LabTest) => {
    if (selectedTests.some((st) => st.testId === test.id)) return;
    if (selectedTests.length >= 30) {
      setError('Maximum 30 tests can be added to a single order.');
      return;
    }
    const defaultLab = outsourceLabs.find((l) => l.id === test.defaultOutsourceLabId) || outsourceLabs[0];
    const ordered: OrderedTest = {
      testId: test.id,
      name: test.name,
      code: test.code,
      category: test.category,
      sampleType: test.sampleType,
      executionMode: test.executionMode,
      rate: test.rate,
      method: test.method,
      kitName: test.kitName,
      kitLotNo: '',
      kitExpiry: '',
      outsourceLabId: test.executionMode === 'outsource' ? defaultLab?.id || '' : '',
      outsourceLabName: test.executionMode === 'outsource' ? defaultLab?.name || '' : '',
      outsourceStatus: 'pending',
      outsourceRefNo: '',
      outsourceCost: 0,
      remarks: '',
      verified: false,
      parameters: (test.parameters || [])
        .filter((p) => String(p.name || '').trim().length > 0)
        .map((p) => ({
          id: String(p.id || '').trim() || `p_${Date.now().toString(36)}`,
          name: String(p.name || '').trim(),
          paramType: p.paramType === 'select' || p.paramType === 'text' ? p.paramType : 'numeric',
          unit: String(p.unit || '').trim(),
          refRange: String(p.refRange || '').trim(),
          refMale: String(p.refMale || '').trim(),
          refFemale: String(p.refFemale || '').trim(),
          options: Array.isArray(p.options) ? p.options.map((o) => String(o || '').trim()).filter(Boolean) : [],
          abnormalOptions: Array.isArray(p.abnormalOptions)
            ? p.abnormalOptions.map((o) => String(o || '').trim()).filter(Boolean)
            : [],
          value: String(p.defaultValue || ''),
          flag: 'none',
        })),
    };
    setSelectedTests((prev) => [...prev, ordered]);
    setError('');
  };

  const removeSelectedTest = (testId: string) => {
    setSelectedTests((prev) => prev.filter((t) => t.testId !== testId));
  };

  const updateSelectedTestMode = (testId: string, mode: ExecutionMode) => {
    const firstLab = outsourceLabs[0];
    setSelectedTests((prev) =>
      prev.map((t) => {
        if (t.testId !== testId) return t;
        return {
          ...t,
          executionMode: mode,
          outsourceLabId: mode === 'outsource' ? t.outsourceLabId || firstLab?.id || '' : '',
          outsourceLabName: mode === 'outsource' ? t.outsourceLabName || firstLab?.name || '' : '',
        };
      }),
    );
  };

  const updateSelectedTestOutsourceLab = (testId: string, labId: string) => {
    const lab = outsourceLabs.find((l) => l.id === labId);
    setSelectedTests((prev) =>
      prev.map((t) =>
        t.testId === testId
          ? { ...t, outsourceLabId: lab?.id || '', outsourceLabName: lab?.name || '' }
          : t,
      ),
    );
  };

  const handleAddCustomTest = () => {
    const cleanName = customName.trim();
    const rateVal = Number(customRate);
    if (!cleanName || !Number.isFinite(rateVal) || rateVal < 0) {
      setError('Enter a valid custom test name and rate.');
      return;
    }
    const lab = outsourceLabs.find((l) => l.id === customLabId) || outsourceLabs[0];
    const cid = `custom_${sanitizeId(cleanName, 't')}_${Date.now().toString(36)}`;
    const item: OrderedTest = {
      testId: cid,
      name: cleanName,
      code: cleanName.slice(0, 8).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'CUSTOM',
      category: customMode === 'rapid_kit' ? 'Serology / Rapid' : customMode === 'outsource' ? 'Special / Outsource' : 'General',
      sampleType,
      executionMode: customMode,
      rate: rateVal,
      method: customMode === 'rapid_kit' ? 'Rapid Card' : '',
      kitName: '',
      kitLotNo: '',
      kitExpiry: '',
      outsourceLabId: customMode === 'outsource' ? lab?.id || '' : '',
      outsourceLabName: customMode === 'outsource' ? lab?.name || '' : '',
      outsourceStatus: 'pending',
      outsourceRefNo: '',
      outsourceCost: 0,
      remarks: '',
      verified: false,
      parameters: [
        {
          id: 'result',
          name: cleanName,
          paramType: customMode === 'rapid_kit' ? 'select' : 'text',
          unit: '',
          refRange: customMode === 'rapid_kit' ? 'Non-Reactive / Negative' : '',
          refMale: '',
          refFemale: '',
          options: customMode === 'rapid_kit' ? ['Non-Reactive', 'Reactive', 'Negative', 'Positive'] : [],
          abnormalOptions: customMode === 'rapid_kit' ? ['Reactive', 'Positive'] : [],
          value: '',
          flag: 'none',
        },
      ],
    };
    setSelectedTests((prev) => [...prev, item]);
    setCustomName('');
    setCustomRate('');
    setShowCustomTest(false);
    setError('');
  };

  const existingHomeCollection = useMemo(
    () => selectedTests.find((t) => t.testId === HOME_COLLECTION_TEST_ID) || null,
    [selectedTests],
  );

  const handleApplyHomeCollection = (overrideFee?: number) => {
    const feeVal = overrideFee !== undefined ? overrideFee : Number(homeCollectionFee);
    if (!Number.isFinite(feeVal) || feeVal < 0) {
      setError('Enter a valid Home Collection fee (₹).');
      return;
    }
    const item = buildHomeCollectionItem(feeVal);
    setHomeCollectionFee(String(item.rate));
    setSelectedTests((prev) => {
      const idx = prev.findIndex((t) => t.testId === HOME_COLLECTION_TEST_ID);
      if (idx >= 0) {
        return prev.map((t, i) => (i === idx ? item : t));
      }
      return [...prev, item];
    });
    setError('');
  };

  const handleRemoveHomeCollection = () => {
    setSelectedTests((prev) => prev.filter((t) => t.testId !== HOME_COLLECTION_TEST_ID));
  };

  const handleQuickAddLab = async () => {
    if (!newLabName.trim()) return;
    try {
      const created = await onQuickAddOutsourceLab(newLabName.trim(), newLabPhone.trim());
      setCustomLabId(created.id);
      setNewLabName('');
      setNewLabPhone('');
      setShowAddLab(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add outsource lab.');
    }
  };

  const handleTitleChange = (nextTitle: PatientTitle) => {
    setPatientTitle(nextTitle);
    if (nextTitle === 'MR' || nextTitle === 'MASTER' || nextTitle === 'BABY OF MALE') {
      setGender('Male');
    } else if (
      nextTitle === 'MRS' ||
      nextTitle === 'MS' ||
      nextTitle === 'MISTRESS' ||
      nextTitle === 'BABY OF FEMALE'
    ) {
      setGender('Female');
    }
  };

  const fullPatientName = formatPatientFullName(patientTitle, patientName);

  const validatePatientStep = (): string | null => {
    if (!patientName.trim()) {
      return 'Patient name is required.';
    }
    if (age.trim() === '') {
      return 'Enter a valid age (0–150).';
    }
    const ageNum = Number(age);
    if (!Number.isFinite(ageNum) || ageNum < 0 || ageNum > 150) {
      return 'Enter a valid age (0–150).';
    }
    const digits = mobile.replace(/\D/g, '');
    if (digits.length > 0 && digits.length < 10) {
      return 'Enter a valid 10-digit mobile number or leave it blank.';
    }
    return null;
  };

  const handleNextFromPatient = () => {
    const validationError = validatePatientStep();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setStep(2);
  };

  const medicalSelectedCount = useMemo(
    () => selectedTests.filter((t) => !isServiceChargeTest(t)).length,
    [selectedTests],
  );

  const handleNextFromTests = () => {
    if (medicalSelectedCount === 0) {
      setError('Select at least one blood, rapid kit, or outsource test.');
      return;
    }
    setError('');
    setStep(3);
  };

  const goToStep = (target: 1 | 2 | 3) => {
    if (target === step) return;
    if (target === 1) {
      setError('');
      setStep(1);
      return;
    }
    const patientErr = validatePatientStep();
    if (patientErr) {
      setError(patientErr);
      setStep(1);
      return;
    }
    if (target === 3 && medicalSelectedCount === 0) {
      setError('Select at least one blood, rapid kit, or outsource test.');
      setStep(2);
      return;
    }
    setError('');
    setStep(target);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      handleNextFromPatient();
      return;
    }
    if (step === 2) {
      handleNextFromTests();
      return;
    }

    setError('');
    const patientErr = validatePatientStep();
    if (patientErr) {
      setError(patientErr);
      setStep(1);
      return;
    }
    if (medicalSelectedCount === 0) {
      setError('Select at least one blood, rapid kit, or outsource test.');
      setStep(2);
      return;
    }
    if (bill.exceedsTechLimit) {
      setError(
        `Discount (${bill.discountPct}%) exceeds the Technician limit of ${settings.maxTechnicianDiscountPct}%. Ask Admin to approve a higher discount.`,
      );
      return;
    }

    const ageNum = Number(age);
    const digits = mobile.replace(/\D/g, '');
    const id = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    setSubmitting(true);
    try {
      await onCreateOrder({
        id,
        patientName: fullPatientName || patientName.trim().slice(0, 120),
        age: ageNum,
        ageUnit,
        gender,
        mobile: digits.slice(0, 15),
        referredBy: referredBy.trim() || 'Self',
        sampleType: sampleType.trim() || 'Blood',
        visitDate,
        orderStatus: 'pending',
        tests: selectedTests,
        subtotal: bill.subtotal,
        discountType,
        discountValue: discountNum,
        discountAmount: bill.discountAmount,
        totalAmount: bill.totalAmount,
        paidAmount: bill.paidAmount,
        balanceDue: bill.balanceDue,
        paymentMode,
        paymentStatus: bill.paymentStatus,
        notes: notes.trim().slice(0, 500),
        hasOutsource: selectedTests.some((t) => t.executionMode === 'outsource'),
      });
      setPatientTitle('NONE');
      setPatientName('');
      setAge('');
      setMobile('');
      setReferredBy('Self');
      setNotes('');
      setSelectedTests([]);
      setShowHomeCollection(false);
      setHomeCollectionFee('100');
      setSearchTerm('');
      setModeFilter('all');
      setDiscountValue('0');
      setPaidInput('');
      setPaidTouched(false);
      setPaymentMode('cash');
      setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register patient.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter') return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const tag = target.tagName.toLowerCase();
    // Let buttons handle their own Enter clicks and allow normal behavior in textareas.
    if (tag === 'button' || tag === 'textarea') return;
    // On Step 2 inside inline outsource/custom test inputs, let their dedicated handlers run.
    if (target.dataset.inlineAction === 'true') return;
    // On Step 2 inside the test search box, keep Enter from skipping if user typed a query.
    if (step === 2 && target === searchInputRef.current && searchTerm.trim().length > 0) {
      e.preventDefault();
      return;
    }
    // On Step 1 or Step 2, trigger step advancement cleanly on Enter.
    if (step === 1) {
      e.preventDefault();
      handleNextFromPatient();
    } else if (step === 2) {
      e.preventDefault();
      handleNextFromTests();
    }
  };

  const stepsMeta = [
    { num: 1 as const, label: 'Patient Details', icon: User },
    { num: 2 as const, label: `Select Tests${selectedTests.length > 0 ? ` (${selectedTests.length})` : ''}`, icon: FlaskConical },
    { num: 3 as const, label: 'Payment & Bill', icon: CreditCard },
  ];

  const previewLabNo = nextLabNoPreview;

  return (
    <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} noValidate className="max-w-5xl space-y-5">
      {needsMigrationFirst && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-4 py-3 text-xs font-medium"
        >
          {role === 'admin'
            ? 'Existing patient records need a one-time merge into unified SL-YYYYMMDD-XXX format. Please click "Migrate Numbers" in Patients & Reports first.'
            : 'Existing patient records need a one-time Lab No update by the Admin before registering new patients.'}
        </div>
      )}
      {/* Step Progress Indicator */}
      <nav aria-label="Registration steps" className="bg-white border border-[#DCE3EC] rounded-xl p-2">
        <ol className="grid grid-cols-3 gap-2">
          {stepsMeta.map((item) => {
            const Icon = item.icon;
            const isActive = step === item.num;
            const isDone = step > item.num;
            return (
              <li key={item.num}>
                <button
                  type="button"
                  onClick={() => goToStep(item.num)}
                  className={`w-full flex items-center justify-center sm:justify-start gap-2.5 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0F4C5C] text-white'
                      : isDone
                      ? 'bg-[#E8F1F4] text-[#0F4C5C] hover:bg-[#D5E6EC]'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : isDone
                        ? 'bg-[#0F4C5C] text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isDone ? <Check className="w-3.5 h-3.5" /> : item.num}
                  </span>
                  <Icon className="w-4 h-4 hidden md:block shrink-0 opacity-80" />
                  <span className="truncate">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* STEP 1: Patient Details */}
      {step === 1 && (
        <section className="bg-white border border-[#DCE3EC] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">1. Patient Details</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Details bharke Next dabaye ya keyboard par Enter press karein.
              </p>
            </div>
            <span className="text-xs text-slate-500">Required fields marked *</span>
          </div>

          <div className="grid sm:grid-cols-12 gap-4">
            <div className="sm:col-span-3">
              <label htmlFor="p-title" className="block text-xs font-medium text-slate-700 mb-1">
                Title
              </label>
              <select
                id="p-title"
                value={patientTitle}
                onChange={(e) => handleTitleChange(e.target.value as PatientTitle)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
              >
                {PATIENT_TITLES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-9">
              <label htmlFor="p-name" className="block text-xs font-medium text-slate-700 mb-1">
                Patient Name *
              </label>
              <input
                ref={nameInputRef}
                id="p-name"
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Full name"
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="p-age" className="block text-xs font-medium text-slate-700 mb-1">
                Age *
              </label>
              <input
                id="p-age"
                type="number"
                min={0}
                max={150}
                required
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="e.g. 32"
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20 tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="p-ageunit" className="block text-xs font-medium text-slate-700 mb-1">
                Unit
              </label>
              <select
                id="p-ageunit"
                value={ageUnit}
                onChange={(e) => setAgeUnit(e.target.value as AgeUnit)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
              >
                <option value="Years">Years</option>
                <option value="Months">Months</option>
                <option value="Days">Days</option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label htmlFor="p-gender" className="block text-xs font-medium text-slate-700 mb-1">
                Gender *
              </label>
              <select
                id="p-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label htmlFor="p-mobile" className="block text-xs font-medium text-slate-700 mb-1">
                Mobile / WhatsApp <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                id="p-mobile"
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit number (optional)"
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20 tabular-nums"
              />
            </div>

            <div className="sm:col-span-4">
              <label htmlFor="p-date" className="block text-xs font-medium text-slate-700 mb-1">
                Visit Date
              </label>
              <input
                id="p-date"
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20 tabular-nums"
              />
            </div>

            <div className="sm:col-span-6">
              <label htmlFor="p-ref" className="block text-xs font-medium text-slate-700 mb-1">
                Referred By Doctor
              </label>
              <input
                id="p-ref"
                type="text"
                value={referredBy}
                onChange={(e) => setReferredBy(e.target.value)}
                placeholder="Self or Dr. Name"
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
              />
            </div>

            <div className="sm:col-span-6">
              <label htmlFor="p-sample" className="block text-xs font-medium text-slate-700 mb-1">
                Primary Sample Type
              </label>
              <select
                id="p-sample"
                value={sampleType}
                onChange={(e) => setSampleType(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
              >
                <option value="Blood">Blood (Whole / Serum / Plasma)</option>
                <option value="Urine">Urine</option>
                <option value="Stool">Stool</option>
                <option value="Swab">Swab / Sputum</option>
                <option value="Multiple">Multiple Samples</option>
              </select>
            </div>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="pt-4 border-t border-[#DCE3EC] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Tip: Press <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-slate-100 border border-[#CBD5E1] rounded">Enter</kbd> to go to next step
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-2 py-2.5 px-6 text-sm font-medium rounded-lg bg-[#0F4C5C] hover:bg-[#0B3946] text-white cursor-pointer"
            >
              Next: Select Tests
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: Select Tests */}
      {step === 2 && (
        <div className="space-y-4">
          {/* Mini patient bar */}
          <div className="bg-slate-50 border border-[#DCE3EC] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700">
              <span className="font-semibold text-slate-900">{fullPatientName}</span>
              <span>
                {age} {ageUnit} / {gender}
              </span>
              {mobile.trim() && <span className="font-mono tabular-nums">{mobile}</span>}
              <span>Ref: {referredBy.trim() || 'Self'}</span>
            </div>
            <button
              type="button"
              onClick={() => goToStep(1)}
              className="text-[#0F4C5C] hover:text-[#0F4C5C] font-medium cursor-pointer"
            >
              Edit Patient
            </button>
          </div>

          <div className="grid lg:grid-cols-12 gap-5 items-start">
            {/* Catalog browser */}
            <section className="lg:col-span-7 bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">2. Select Tests</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (existingHomeCollection) {
                        setHomeCollectionFee(String(existingHomeCollection.rate));
                      }
                      setShowHomeCollection((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                      existingHomeCollection || showHomeCollection
                        ? 'border-[#9CC0CA] bg-[#E8F1F4] text-[#0F4C5C] hover:bg-[#D5E6EC]'
                        : 'border-[#DCE3EC] text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Home className="w-3.5 h-3.5" />
                    {existingHomeCollection
                      ? `Home Collection (${formatINR(existingHomeCollection.rate)})`
                      : 'Home Collection'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddLab((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCE3EC] text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    + Outsource Lab
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCustomTest((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCE3EC] text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Custom Test
                  </button>
                </div>
              </div>

              {showHomeCollection && (
                <div className="p-3.5 bg-[#E8F1F4]/80 border border-[#C6DCE2] rounded-lg space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B2D38]">
                      <Home className="w-3.5 h-3.5" />
                      Home Collection Fee (Billing Charge)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowHomeCollection(false)}
                      aria-label="Close home collection fee panel"
                      className="text-[#0F4C5C] hover:text-[#0B2D38] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="home-collection-fee" className="text-xs font-medium text-[#0B2D38]">
                      Fee (₹):
                    </label>
                    <input
                      id="home-collection-fee"
                      type="number"
                      data-inline-action="true"
                      min={0}
                      step="any"
                      value={homeCollectionFee}
                      onChange={(e) => setHomeCollectionFee(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyHomeCollection();
                        }
                      }}
                      placeholder="100"
                      className="w-24 px-2.5 py-1.5 text-xs bg-white border border-[#9CC0CA] rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
                    />
                    <div className="flex items-center gap-1">
                      {[50, 100, 150, 200].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => handleApplyHomeCollection(amt)}
                          className="px-2 py-1 text-[11px] font-medium rounded-md border border-[#C6DCE2] bg-white text-[#0F4C5C] hover:bg-[#D5E6EC] cursor-pointer tabular-nums"
                        >
                          ₹{amt}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyHomeCollection()}
                      className="px-3 py-1.5 text-xs font-medium bg-[#0F4C5C] text-white rounded-lg hover:bg-[#0B3946] cursor-pointer"
                    >
                      {existingHomeCollection ? 'Update Fee' : 'Add Fee'}
                    </button>
                    {existingHomeCollection && (
                      <button
                        type="button"
                        onClick={handleRemoveHomeCollection}
                        className="px-2.5 py-1.5 text-xs font-medium border border-red-200 bg-white text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#0F4C5C]">
                    Yeh charge Bill, PDF Bill, WhatsApp Bill aur Daily Collection me add hoga — Pathology Report me alag test ki tarah nahi dikhega.
                  </p>
                </div>
              )}

              {showAddLab && (
                <div className="p-3.5 bg-slate-50 border border-[#DCE3EC] rounded-lg space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">Quick Add Outsource Lab Name</span>
                    <button
                      type="button"
                      onClick={() => setShowAddLab(false)}
                      aria-label="Close add lab"
                      className="text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      data-inline-action="true"
                      value={newLabName}
                      onChange={(e) => setNewLabName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleQuickAddLab();
                        }
                      }}
                      placeholder="Outsource Lab Name"
                      className="sm:col-span-6 px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                    />
                    <input
                      type="tel"
                      data-inline-action="true"
                      value={newLabPhone}
                      onChange={(e) => setNewLabPhone(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleQuickAddLab();
                        }
                      }}
                      placeholder="Phone (optional)"
                      className="sm:col-span-4 px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => void handleQuickAddLab()}
                      className="sm:col-span-2 px-3 py-1.5 text-xs font-medium bg-[#0F4C5C] text-white rounded-lg hover:bg-[#0B3946] cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}

              {showCustomTest && (
                <div className="p-3.5 bg-slate-50 border border-[#DCE3EC] rounded-lg space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">Add One-Off Custom Test</span>
                    <button
                      type="button"
                      onClick={() => setShowCustomTest(false)}
                      aria-label="Close custom test"
                      className="text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      data-inline-action="true"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomTest();
                        }
                      }}
                      placeholder="Test name"
                      className="sm:col-span-4 px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                    />
                    <input
                      type="number"
                      data-inline-action="true"
                      min={0}
                      value={customRate}
                      onChange={(e) => setCustomRate(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomTest();
                        }
                      }}
                      placeholder="Rate ₹"
                      className="sm:col-span-2 px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg tabular-nums"
                    />
                    <select
                      data-inline-action="true"
                      value={customMode}
                      onChange={(e) => setCustomMode(e.target.value as ExecutionMode)}
                      className="sm:col-span-3 px-2 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                    >
                      <option value="in_house">In-House</option>
                      <option value="rapid_kit">Rapid Kit</option>
                      <option value="outsource">Outsource</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddCustomTest}
                      className="sm:col-span-3 px-3 py-1.5 text-xs font-medium bg-[#0F4C5C] text-white rounded-lg hover:bg-[#0B3946] cursor-pointer"
                    >
                      Add to Order
                    </button>
                  </div>
                  {customMode === 'outsource' && outsourceLabs.length > 0 && (
                    <select
                      data-inline-action="true"
                      value={customLabId || outsourceLabs[0]?.id || ''}
                      onChange={(e) => setCustomLabId(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                    >
                      {outsourceLabs.map((l) => (
                        <option key={l.id} value={l.id}>
                          Outsource to: {l.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search CBC, HIV, Dengue, Sugar, Vitamin D..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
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
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                        modeFilter === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-96 overflow-y-auto border border-[#DCE3EC] rounded-lg divide-y divide-slate-100">
                {filteredCatalog.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No tests found. Admin can add tests in Test Rates & Catalog, or use Custom Test above.
                  </div>
                ) : (
                  filteredCatalog.map((test) => {
                    const isSelected = selectedTests.some((s) => s.testId === test.id);
                    return (
                      <div
                        key={test.id}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                          isSelected ? 'bg-[#E8F1F4]/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">{test.name}</div>
                          <div className="text-xs text-slate-500">
                            {test.code} · {test.category} ·{' '}
                            {test.executionMode === 'rapid_kit'
                              ? 'Rapid Kit'
                              : test.executionMode === 'outsource'
                              ? 'Outsource'
                              : 'In-House'}
                            {test.parameters.length > 0
                              ? ` · ${test.parameters.length} param${test.parameters.length === 1 ? '' : 's'}`
                              : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-mono font-medium text-slate-900 tabular-nums">
                            {formatINR(test.rate)}
                          </span>
                          <button
                            type="button"
                            onClick={() => (isSelected ? removeSelectedTest(test.id) : addCatalogTest(test))}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                              isSelected
                                ? 'bg-white border border-[#CBD5E1] text-slate-700 hover:bg-slate-100'
                                : 'bg-[#0F4C5C] text-white hover:bg-[#0B3946]'
                            }`}
                          >
                            {isSelected ? 'Remove' : 'Add'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Selected Tests side panel */}
            <section className="lg:col-span-5 bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4 lg:sticky lg:top-20">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Selected Tests ({selectedTests.length})
                </h3>
                <span className="text-xs font-mono font-medium text-slate-700 tabular-nums">
                  {formatINR(subtotal)}
                </span>
              </div>

              {selectedTests.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-[#DCE3EC] rounded-lg">
                  Left side se blood, rapid kit, ya outsource tests add karein.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {selectedTests.map((t) => (
                    <div key={t.testId} className="p-3 bg-slate-50 border border-[#DCE3EC] rounded-lg space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">{t.name}</div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums">
                            {formatINR(t.rate)}
                            {t.parameters.length > 0 && (
                              <span className="font-sans text-[11px] text-slate-500 ml-1.5">
                                · {t.parameters.length} param{t.parameters.length === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeSelectedTest(t.testId)}
                          aria-label={`Remove ${t.name}`}
                          className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {isServiceChargeTest(t) ? (
                        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F4C5C] bg-[#E8F1F4] border border-[#C6DCE2] rounded px-2 py-0.5">
                          <Home className="w-3 h-3" />
                          Home Visit Service Charge (Bill only)
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            aria-label={`Execution mode for ${t.name}`}
                            value={t.executionMode}
                            onChange={(e) => updateSelectedTestMode(t.testId, e.target.value as ExecutionMode)}
                            className="px-2 py-1 text-xs bg-white border border-[#CBD5E1] rounded-md"
                          >
                            <option value="in_house">In-House</option>
                            <option value="rapid_kit">Rapid Kit</option>
                            <option value="outsource">Outsource</option>
                          </select>

                          {t.executionMode === 'outsource' && (
                            <select
                              aria-label={`Outsource lab for ${t.name}`}
                              value={t.outsourceLabId}
                              onChange={(e) => updateSelectedTestOutsourceLab(t.testId, e.target.value)}
                              className="px-2 py-1 text-xs bg-white border border-[#CBD5E1] rounded-md"
                            >
                              <option value="">Select lab...</option>
                              {outsourceLabs.map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-[#DCE3EC] flex items-center justify-between text-sm">
                <span className="text-slate-600 font-medium">Subtotal</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">{formatINR(subtotal)}</span>
              </div>
            </section>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Step 2 Footer Navigation */}
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => goToStep(1)}
              className="inline-flex items-center gap-2 py-2.5 px-4 text-sm font-medium rounded-lg border border-[#CBD5E1] text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-slate-500 hidden sm:inline">
                Press <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-slate-100 border border-[#CBD5E1] rounded">Enter</kbd> when search is empty
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-2 py-2.5 px-6 text-sm font-medium rounded-lg bg-[#0F4C5C] hover:bg-[#0B3946] text-white cursor-pointer"
              >
                Next: Payment & Bill
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Payment & Bill */}
      {step === 3 && (
        <div className="space-y-4">
          {/* Patient summary bar */}
          <div className="bg-slate-50 border border-[#DCE3EC] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
              <span className="font-semibold text-slate-900 text-sm">{fullPatientName}</span>
              <span>
                {age} {ageUnit} / {gender}
              </span>
              {mobile.trim() && <span className="font-mono tabular-nums">{mobile}</span>}
              <span>Ref: {referredBy.trim() || 'Self'}</span>
              <span className="font-mono font-semibold text-[#0F4C5C] tabular-nums">Lab No: {previewLabNo}</span>
            </div>
            <button
              type="button"
              onClick={() => goToStep(1)}
              className="text-[#0F4C5C] hover:text-[#0F4C5C] font-medium cursor-pointer"
            >
              Edit Patient
            </button>
          </div>

          <div className="grid lg:grid-cols-12 gap-5 items-start">
            {/* Test Bill Breakdown */}
            <section className="lg:col-span-6 bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h2 className="text-base font-semibold text-slate-900">
                  3. Bill Summary ({selectedTests.length} Test{selectedTests.length === 1 ? '' : 's'})
                </h2>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="text-xs font-medium text-[#0F4C5C] hover:text-[#0F4C5C] cursor-pointer"
                >
                  Edit Tests
                </button>
              </div>

              <div className="divide-y divide-slate-100 border border-[#DCE3EC] rounded-lg overflow-hidden">
                {selectedTests.map((t) => (
                  <div key={t.testId} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{t.name}</div>
                      <div className="text-slate-500">
                        {t.executionMode === 'rapid_kit'
                          ? 'Rapid Kit'
                          : t.executionMode === 'outsource'
                          ? `Outsource${t.outsourceLabName ? ` · ${t.outsourceLabName}` : ''}`
                          : 'In-House'}
                      </div>
                    </div>
                    <span className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
                      {formatINR(t.rate)}
                    </span>
                  </div>
                ))}
              </div>

              <div>
                <label htmlFor="ord-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Notes (optional)
                </label>
                <input
                  id="ord-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Fasting sample, urgent, etc."
                  className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
                />
              </div>
            </section>

            {/* Discount & Payment */}
            <section className="lg:col-span-6 bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900 pb-2 border-b border-slate-100">
                Payment & Discount
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="disc-type" className="block text-xs font-medium text-slate-700 mb-1">
                    Discount Type
                  </label>
                  <select
                    id="disc-type"
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="flat">Flat Amount (₹)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="disc-val" className="block text-xs font-medium text-slate-700 mb-1">
                    Discount {discountType === 'percent' ? '(%)' : '(₹)'}
                  </label>
                  <input
                    ref={discountInputRef}
                    id="disc-val"
                    type="number"
                    min={0}
                    max={discountType === 'percent' ? 100 : subtotal}
                    step="any"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
                  />
                </div>
              </div>

              {bill.exceedsTechLimit && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  Technician discount limit is {settings.maxTechnicianDiscountPct}%. Reduce discount or ask Admin.
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pay-mode" className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Mode
                  </label>
                  <select
                    id="pay-mode"
                    value={paymentMode}
                    onChange={(e) => {
                      const next = e.target.value as PaymentMode;
                      setPaymentMode(next);
                      if (next === 'credit') {
                        setPaidInput('0');
                        setPaidTouched(true);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI / Online</option>
                    <option value="card">Card</option>
                    <option value="credit">Due / Credit</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="paid-amt" className="block text-xs font-medium text-slate-700 mb-1">
                    Paid Amount (₹)
                  </label>
                  <input
                    id="paid-amt"
                    type="number"
                    min={0}
                    max={bill.totalAmount}
                    step="any"
                    value={paidTouched ? paidInput : String(bill.paidAmount)}
                    onChange={(e) => {
                      setPaidTouched(true);
                      setPaidInput(e.target.value);
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#DCE3EC] space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600 text-xs">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatINR(bill.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600 text-xs">
                  <span>Discount ({bill.discountPct}%)</span>
                  <span className="font-mono tabular-nums">- {formatINR(bill.discountAmount)}</span>
                </div>
                <div className="flex justify-between font-semibold text-slate-900 pt-1 text-base">
                  <span>Net Payable</span>
                  <span className="font-mono tabular-nums">{formatINR(bill.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-xs pt-1">
                  <span className="text-slate-600">Paid / Balance Due</span>
                  <span className="font-mono tabular-nums">
                    <span className="text-green-700 font-medium">{formatINR(bill.paidAmount)}</span>
                    {' / '}
                    <span className={bill.balanceDue > 0 ? 'text-red-700 font-medium' : 'text-slate-500'}>
                      {formatINR(bill.balanceDue)}
                    </span>
                  </span>
                </div>
              </div>
            </section>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Step 3 Footer Navigation */}
          <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => goToStep(2)}
              className="inline-flex items-center gap-2 py-2.5 px-4 text-sm font-medium rounded-lg border border-[#CBD5E1] text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Tests
            </button>

            <button
              type="submit"
              disabled={submitting || selectedTests.length === 0 || bill.exceedsTechLimit}
              className="inline-flex items-center gap-2 py-2.5 px-6 text-sm font-medium rounded-lg bg-[#0F4C5C] hover:bg-[#0B3946] disabled:opacity-50 text-white cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {submitting ? 'Saving Order...' : 'Save Patient & Generate Bill'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
