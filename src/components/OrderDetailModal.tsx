import { Fragment, useEffect, useState } from 'react';
import {
  X,
  Printer,
  Download,
  MessageSquare,
  Save,
  CheckCircle2,
  Plus,
  Trash2,
  Pencil,
  RefreshCw,
  Send,
  AlertCircle,
} from 'lucide-react';
import type {
  LabSettings,
  LabTest,
  OrderParameterResult,
  OrderedTest,
  OutsourceLab,
  OutsourceStatus,
  ParamType,
  PatientOrder,
  PaymentMode,
} from '../types';
import {
  applyDuePayment,
  buildReportHeaderFields,
  deriveOrderStatus,
  evaluateResultFlag,
  findMatchingCatalogTest,
  formatDisplayDate,
  formatINR,
  getPrintableReportCategories,
  getPrintableReportTests,
  hasCatalogParameterDiff,
  isBloodGroupOrRhParam,
  isOutsourcedTest,
  isServiceChargeTest,
  ONLY_OUTSOURCED_REPORT_MESSAGE,
  resolveBillFormat,
  resolveReferenceRange,
  resolveReportFormat,
  round2,
  syncOrderTestWithCatalog,
  type WhatsAppSendMode,
} from '../utils/labLogic';
import { downloadBillPdf, downloadLabReportPdf } from '../utils/pdfGenerator';

interface OrderDetailModalProps {
  order: PatientOrder;
  initialSection: 'results' | 'report' | 'bill';
  settings: LabSettings;
  outsourceLabs: OutsourceLab[];
  catalogTests: LabTest[];
  isAdmin?: boolean;
  onClose: () => void;
  onSaveOrder: (updated: PatientOrder) => Promise<void>;
  onDeleteOrder?: (orderId: string) => Promise<void>;
  onOpenWhatsApp: (
    order: PatientOrder,
    mode?: WhatsAppSendMode,
    opts?: { includeOutsourced?: boolean; includeHeader?: boolean },
  ) => void;
}

export function OrderDetailModal({
  order,
  initialSection,
  settings,
  outsourceLabs,
  catalogTests,
  isAdmin = true,
  onClose,
  onSaveOrder,
  onDeleteOrder,
  onOpenWhatsApp,
}: OrderDetailModalProps) {
  const [section, setSection] = useState<'results' | 'report' | 'bill'>(initialSection);
  const [confirmDeleteOrder, setConfirmDeleteOrder] = useState(false);
  const [saveError, setSaveError] = useState('');
  const resultsLocked = !isAdmin && order.orderStatus === 'reported';
  const [draftTests, setDraftTests] = useState<OrderedTest[]>(() =>
    order.tests.map((t) => {
      const cloned: OrderedTest = {
        ...t,
        parameters: (t.parameters || []).map((p) => ({
          ...p,
          unit: String(p.unit || ''),
          refRange: String(p.refRange || ''),
          refMale: String(p.refMale || ''),
          refFemale: String(p.refFemale || ''),
          options: Array.isArray(p.options) ? [...p.options] : [],
          abnormalOptions: Array.isArray(p.abnormalOptions) ? [...p.abnormalOptions] : [],
          value: String(p.value || ''),
        })),
      };
      const match = findMatchingCatalogTest(cloned, catalogTests);
      if (match) {
        return syncOrderTestWithCatalog(cloned, match, order.gender, 'hydrate');
      }
      return {
        ...cloned,
        parameters: cloned.parameters.map((p) =>
          isBloodGroupOrRhParam(p.name)
            ? { ...p, flag: evaluateResultFlag(p, p.value, order.gender) }
            : p,
        ),
      };
    }),
  );
  const [showHeader, setShowHeader] = useState<boolean>(Boolean(settings.includePdfHeader));
  const [editingParamsMap, setEditingParamsMap] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {};
    order.tests.forEach((t, idx) => {
      const match = findMatchingCatalogTest(t, catalogTests);
      const effectiveParamCount =
        (t.parameters || []).length > 0
          ? t.parameters.length
          : match?.parameters?.length || 0;
      if (t.executionMode === 'in_house' && effectiveParamCount === 0) {
        initial[idx] = true;
      }
    });
    return initial;
  });
  const [paidInput, setPaidInput] = useState(String(order.paidAmount));
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(order.paymentMode);
  const [dueReceiveInput, setDueReceiveInput] = useState('');
  const [collectMode, setCollectMode] = useState<PaymentMode>(
    order.paymentMode === 'credit' ? 'cash' : order.paymentMode,
  );
  const [manualPaidMode, setManualPaidMode] = useState(false);

  useEffect(() => {
    if (!manualPaidMode) {
      setPaidInput(String(order.paidAmount));
      setPaymentMode(order.paymentMode);
    }
  }, [order.id, order.paidAmount, order.paymentMode, manualPaidMode]);
  const [showReportMetaEditor, setShowReportMetaEditor] = useState(false);
  const [reportMeta, setReportMeta] = useState({
    uhidNo: order.uhidNo || '',
    ipOpNo: order.ipOpNo || '',
    collectedAt: order.collectedAt || '',
    receivedAt: order.receivedAt || '',
    reportedAt: order.reportedAt || '',
    clientName: order.clientName || '',
    centerLocation: order.centerLocation || '',
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  const topSpaceClass = (() => {
    const mm = Number(settings.pdfTopMarginMm ?? 10);
    if (mm >= 50) return 'pt-40';
    if (mm >= 40) return 'pt-32';
    if (mm >= 30) return 'pt-24';
    if (mm >= 20) return 'pt-14';
    return 'pt-6';
  })();

  const updateParamValue = (testIdx: number, paramIdx: number, value: string) => {
    setDraftTests((prev) =>
      prev.map((t, ti) => {
        if (ti !== testIdx) return t;
        return {
          ...t,
          parameters: t.parameters.map((p, pi) => {
            if (pi !== paramIdx) return p;
            return {
              ...p,
              value,
              flag: evaluateResultFlag(p, value, order.gender),
            };
          }),
        };
      }),
    );
  };

  const updateTestField = <K extends keyof OrderedTest>(
    testIdx: number,
    key: K,
    value: OrderedTest[K],
  ) => {
    setDraftTests((prev) =>
      prev.map((t, ti) => (ti === testIdx ? { ...t, [key]: value } : t)),
    );
  };

  const updateParamField = <K extends keyof OrderParameterResult>(
    testIdx: number,
    paramIdx: number,
    key: K,
    value: OrderParameterResult[K],
  ) => {
    setDraftTests((prev) =>
      prev.map((t, ti) => {
        if (ti !== testIdx) return t;
        return {
          ...t,
          parameters: t.parameters.map((p, pi) => {
            if (pi !== paramIdx) return p;
            const next: OrderParameterResult = {
              ...p,
              [key]: value,
              ...(key === 'refRange' ? { refMale: '', refFemale: '' } : {}),
            };
            return {
              ...next,
              flag: evaluateResultFlag(next, next.value, order.gender),
            };
          }),
        };
      }),
    );
  };

  const syncTestFromCatalog = (testIdx: number) => {
    const target = draftTests[testIdx];
    if (!target) return;
    const match = findMatchingCatalogTest(target, catalogTests);
    if (!match) return;
    const synced = syncOrderTestWithCatalog(target, match, order.gender, 'full');
    setDraftTests((prev) => prev.map((t, ti) => (ti === testIdx ? synced : t)));
    setEditingParamsMap((prev) => ({ ...prev, [testIdx]: false }));
    setSaveMessage(`Synced parameters & units for ${target.name} from Test Rates.`);
  };

  const removeParamRow = (testIdx: number, paramIdx: number) => {
    setDraftTests((prev) =>
      prev.map((t, ti) => {
        if (ti !== testIdx) return t;
        return {
          ...t,
          parameters: t.parameters.filter((_, pi) => pi !== paramIdx),
        };
      }),
    );
  };

  const addCustomParam = (testIdx: number) => {
    setDraftTests((prev) =>
      prev.map((t, ti) => {
        if (ti !== testIdx || t.parameters.length >= 25) return t;
        return {
          ...t,
          parameters: [
            ...t.parameters,
            {
              id: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
              name: '',
              paramType: t.executionMode === 'in_house' ? 'numeric' : 'text',
              unit: '',
              refRange: '',
              refMale: '',
              refFemale: '',
              options: [],
              abnormalOptions: [],
              value: '',
              flag: 'none',
            },
          ],
        };
      }),
    );
    setEditingParamsMap((prev) => ({ ...prev, [testIdx]: true }));
  };

  const handleSaveResults = async (markAllReady: boolean) => {
    setSaving(true);
    setSaveMessage('');
    setSaveError('');
    try {
      if (resultsLocked) {
        setSaveError('This report is finalized. Ask an Admin to edit results.');
        return;
      }
      const nextTests = draftTests.map((t) => ({
        ...t,
        verified: markAllReady ? true : t.verified,
        parameters: t.parameters
          .filter((p) => (p.name || '').trim().length > 0 || (p.value || '').trim().length > 0)
          .map((p) => {
            const cleaned: OrderParameterResult = {
              ...p,
              name: (p.name || '').trim() || t.name,
              unit: String(p.unit || '').trim(),
              refRange: String(p.refRange || '').trim(),
              refMale: String(p.refMale || '').trim(),
              refFemale: String(p.refFemale || '').trim(),
              options: Array.isArray(p.options) ? p.options.map((o) => String(o || '').trim()).filter(Boolean) : [],
              abnormalOptions: Array.isArray(p.abnormalOptions)
                ? p.abnormalOptions.map((o) => String(o || '').trim()).filter(Boolean)
                : [],
              value: String(p.value || ''),
              flag: 'none',
            };
            return {
              ...cleaned,
              flag: evaluateResultFlag(cleaned, cleaned.value, order.gender),
            };
          }),
      }));
      const nextStatus = markAllReady ? 'ready' : deriveOrderStatus(nextTests);
      const updated: PatientOrder = {
        ...order,
        tests: nextTests,
        orderStatus: nextStatus,
        hasOutsource: nextTests.some((t) => t.executionMode === 'outsource'),
      };
      await onSaveOrder(updated);
      setDraftTests(nextTests);
      setEditingParamsMap({});
      setSaveMessage(markAllReady ? 'Results verified and marked Ready.' : 'Draft saved.');
      if (markAllReady) setSection('report');
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.includes('insufficient permissions')
          ? 'Permission denied while saving results. Ask Admin to check your staff role or order status.'
          : err instanceof Error
          ? err.message
          : 'Could not save results. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePayment = async () => {
    setSaving(true);
    setSaveMessage('');
    setSaveError('');
    try {
      const parsedPaid = Math.min(order.totalAmount, Math.max(0, round2(Number(paidInput) || 0)));
      const balanceDue = Math.max(0, round2(order.totalAmount - parsedPaid));
      const paymentStatus = balanceDue === 0 ? 'paid' : parsedPaid > 0 ? 'partial' : 'unpaid';
      const updated: PatientOrder = {
        ...order,
        paidAmount: parsedPaid,
        balanceDue,
        paymentMode,
        paymentStatus,
      };
      await onSaveOrder(updated);
      setPaidInput(String(parsedPaid));
      setDueReceiveInput('');
      setManualPaidMode(false);
      setSaveMessage('Payment updated.');
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.includes('insufficient permissions')
          ? 'Permission denied while updating payment. Ask Admin to check your staff role.'
          : err instanceof Error
          ? err.message
          : 'Could not update payment. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCollectDuePayment = async (overrideAmount?: number) => {
    const rawAmount = overrideAmount !== undefined ? overrideAmount : Number(dueReceiveInput);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      setSaveMessage('');
      setSaveError('Enter an amount greater than 0 to add payment.');
      return;
    }
    setSaving(true);
    setSaveMessage('');
    setSaveError('');
    try {
      const next = applyDuePayment({
        totalAmount: order.totalAmount,
        currentPaidAmount: order.paidAmount,
        receivedNow: rawAmount,
      });
      const updated: PatientOrder = {
        ...order,
        paidAmount: next.paidAmount,
        balanceDue: next.balanceDue,
        paymentMode: collectMode,
        paymentStatus: next.paymentStatus,
      };
      await onSaveOrder(updated);
      setPaidInput(String(next.paidAmount));
      setPaymentMode(collectMode);
      setDueReceiveInput('');
      setSaveMessage(
        next.balanceDue === 0
          ? `Added ${formatINR(next.acceptedAmount)}. Due balance cleared (Paid in Full).`
          : `Added ${formatINR(next.acceptedAmount)}. Remaining due: ${formatINR(next.balanceDue)}.`,
      );
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.includes('insufficient permissions')
          ? 'Permission denied while updating due balance. Ask Admin to check your staff role.'
          : err instanceof Error
          ? err.message
          : 'Could not update due balance. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const previewDueCalc =
    dueReceiveInput.trim() !== '' && Number(dueReceiveInput) > 0
      ? applyDuePayment({
          totalAmount: order.totalAmount,
          currentPaidAmount: order.paidAmount,
          receivedNow: Number(dueReceiveInput),
        })
      : null;

  const handleSaveReportMeta = async () => {
    setSaving(true);
    setSaveMessage('');
    setSaveError('');
    try {
      const updated: PatientOrder = {
        ...order,
        tests: draftTests,
        uhidNo: reportMeta.uhidNo.trim().slice(0, 60),
        ipOpNo: reportMeta.ipOpNo.trim().slice(0, 60),
        collectedAt: reportMeta.collectedAt.trim().slice(0, 40),
        receivedAt: reportMeta.receivedAt.trim().slice(0, 40),
        reportedAt: reportMeta.reportedAt.trim().slice(0, 40),
        clientName: reportMeta.clientName.trim().slice(0, 120),
        centerLocation: reportMeta.centerLocation.trim().slice(0, 160),
      };
      await onSaveOrder(updated);
      setShowReportMetaEditor(false);
      setSaveMessage('Report details saved.');
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.includes('insufficient permissions')
          ? 'Permission denied while saving report details. Ask Admin to check your staff role.'
          : err instanceof Error
          ? err.message
          : 'Could not save report details. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDispatchReport = async () => {
    setSaving(true);
    setSaveMessage('');
    setSaveError('');
    try {
      const now = new Date();
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const day = String(now.getDate()).padStart(2, '0');
      const hours24 = now.getHours();
      const suffix = hours24 >= 12 ? 'PM' : 'AM';
      const hours12 = String(hours24 % 12 || 12).padStart(2, '0');
      const mins = String(now.getMinutes()).padStart(2, '0');
      const stamped = `${day}/${months[now.getMonth()]}/${now.getFullYear()} ${hours12}:${mins}${suffix}`;
      const nextReportedAt = (reportMeta.reportedAt || order.reportedAt || stamped).trim().slice(0, 40);

      const updated: PatientOrder = {
        ...order,
        tests: draftTests,
        orderStatus: 'reported',
        reportedAt: nextReportedAt,
        hasOutsource: draftTests.some((t) => t.executionMode === 'outsource'),
      };
      await onSaveOrder(updated);
      setReportMeta((prev) => ({ ...prev, reportedAt: nextReportedAt }));
      setSaveMessage('Report marked Dispatched. You can still print, download PDF, send on WhatsApp, or collect payment.');
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.includes('insufficient permissions')
          ? 'Permission denied while dispatching report. Ask Admin to check your staff role.'
          : err instanceof Error
          ? err.message
          : 'Could not dispatch report. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const currentOrderView: PatientOrder = {
    ...order,
    tests: draftTests,
    uhidNo: reportMeta.uhidNo,
    ipOpNo: reportMeta.ipOpNo,
    collectedAt: reportMeta.collectedAt,
    receivedAt: reportMeta.receivedAt,
    reportedAt: reportMeta.reportedAt,
    clientName: reportMeta.clientName,
    centerLocation: reportMeta.centerLocation,
  };

  const reportFmt = resolveReportFormat(settings);
  const billFmt = resolveBillFormat(settings);
  const reportHeaderFields = buildReportHeaderFields(currentOrderView, settings);
  const reportBoxClass =
    reportFmt.boxStyle === 'double'
      ? 'border-4 border-double border-slate-400'
      : reportFmt.boxStyle === 'single'
      ? 'border border-slate-400'
      : 'border-b border-[#DCE3EC] pb-2';
  const reportDividerClass =
    reportFmt.boxStyle === 'double'
      ? 'border-r-4 border-double border-[#CBD5E1]'
      : reportFmt.boxStyle === 'single'
      ? 'border-r border-[#CBD5E1]'
      : '';
  const reportTextClass =
    reportFmt.fontSize === 'small'
      ? 'text-[10.5px]'
      : reportFmt.fontSize === 'large'
      ? 'text-[13px]'
      : 'text-xs';
  const billBoxClass =
    billFmt.boxStyle === 'double'
      ? 'border-4 border-double border-slate-400 p-3'
      : billFmt.boxStyle === 'single'
      ? 'border border-slate-400 p-3'
      : '';

  const visibleReportTests = getPrintableReportTests(currentOrderView.tests);
  const reportCategories = getPrintableReportCategories(currentOrderView.tests);
  const onlyOutsourcedInOrder =
    visibleReportTests.length === 0 && currentOrderView.tests.some((t) => isOutsourcedTest(t));
  const hasAnyOutsourcedInOrder = currentOrderView.tests.some((t) => isOutsourcedTest(t));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Order ${order.labNo} for ${order.patientName}`}
      className="fixed inset-0 z-40 bg-[#0B2D38]/50 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-5 print:static print:bg-white print:p-0"
    >
      <div className="bg-slate-50 border border-[#DCE3EC] rounded-xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden print:border-none print:rounded-none print:max-h-none print:bg-white">
        {/* Top Modal Header */}
        <div className="bg-white border-b border-[#DCE3EC] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 no-print">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {order.patientName} <span className="font-mono text-xs text-slate-500 font-normal">· {order.labNo}</span>
            </h2>
            <p className="text-xs text-slate-500">
              {order.age} {order.ageUnit} / {order.gender}
              {order.mobile ? ` · ${order.mobile}` : ''} · {formatDisplayDate(order.visitDate)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {([
                ['results', 'Results'],
                ['report', 'A4 Report'],
                ['bill', 'Bill'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSection(key);
                    setSaveMessage('');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                    section === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {isAdmin && onDeleteOrder && (
              confirmDeleteOrder ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      setSaveError('');
                      try {
                        await onDeleteOrder(order.id);
                        setConfirmDeleteOrder(false);
                      } catch (err) {
                        setSaveError(
                          err instanceof Error ? err.message : 'Could not delete patient order.',
                        );
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-red-700 text-white hover:bg-red-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOrder(false)}
                    className="px-2 py-1.5 text-xs font-medium rounded-lg border border-[#DCE3EC] text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOrder(true)}
                  title="Delete patient order"
                  aria-label={`Delete patient ${order.patientName}`}
                  className="p-2 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close patient order"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 print:overflow-visible print:p-0">
          {saveMessage && (
            <div className="mb-4 px-3.5 py-2 rounded-lg bg-green-50 border border-green-200 text-xs text-green-800 no-print">
              {saveMessage}
            </div>
          )}
          {saveError && (
            <div role="alert" className="mb-4 px-3.5 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 no-print">
              {saveError}
            </div>
          )}

          {/* SECTION: RESULTS ENTRY */}
          {section === 'results' && (
            <div className="space-y-4 no-print">
              {resultsLocked && (
                <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  This report is finalized. Only an Admin can edit results, though you can still collect payment on the Bill tab.
                </div>
              )}
              {draftTests.map((test, ti) => {
                if (isServiceChargeTest(test)) return null;
                const catalogMatch = findMatchingCatalogTest(test, catalogTests);
                const needsCatalogSync = Boolean(catalogMatch && hasCatalogParameterDiff(test, catalogMatch));
                return (
                <section key={test.testId} className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-[#DCE3EC] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {test.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {test.category} ·{' '}
                        {test.executionMode === 'rapid_kit'
                          ? 'Rapid Kit Test'
                          : test.executionMode === 'outsource'
                          ? `Outsourced to ${test.outsourceLabName || 'External Lab'}`
                          : 'In-House Test'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      {needsCatalogSync && (
                        <button
                          type="button"
                          onClick={() => syncTestFromCatalog(ti)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-[#9CC0CA] bg-[#E8F1F4] text-[#0F4C5C] hover:bg-[#D5E6EC] cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Sync from Test Rates
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setEditingParamsMap((prev) => ({
                            ...prev,
                            [ti]: !prev[ti],
                          }))
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer whitespace-nowrap ${
                          editingParamsMap[ti]
                            ? 'bg-[#E8F1F4] border-[#9CC0CA] text-[#0F4C5C]'
                            : 'bg-white border-[#CBD5E1] text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Pencil className="w-3 h-3" />
                        {editingParamsMap[ti] ? 'Done Editing' : 'Edit Parameters'}
                      </button>
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={test.verified}
                          onChange={(e) => updateTestField(ti, 'verified', e.target.checked)}
                          className="accent-[#0F4C5C] w-4 h-4"
                        />
                        Verified
                      </label>
                    </div>
                  </div>

                  <div className="p-4 space-y-4">
                    {/* In-House Editable Method */}
                    {test.executionMode === 'in_house' && editingParamsMap[ti] && (
                      <div className="pb-3 border-b border-slate-100">
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Test Method (optional, shown on report)
                        </label>
                        <input
                          type="text"
                          value={test.method}
                          onChange={(e) => updateTestField(ti, 'method', e.target.value)}
                          placeholder="e.g. Automated Cell Counter / GOD-POD / Photometric"
                          className="w-full sm:max-w-md px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg"
                        />
                      </div>
                    )}

                    {/* Rapid Kit Custom Metadata */}
                    {test.executionMode === 'rapid_kit' && (
                      <div className="grid sm:grid-cols-3 gap-3 pb-3 border-b border-slate-100">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Rapid Kit Name / Method
                          </label>
                          <input
                            type="text"
                            value={test.kitName}
                            onChange={(e) => updateTestField(ti, 'kitName', e.target.value)}
                            placeholder="e.g. Tridot / Combo Kit"
                            className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Lot / Batch No.
                          </label>
                          <input
                            type="text"
                            value={test.kitLotNo}
                            onChange={(e) => updateTestField(ti, 'kitLotNo', e.target.value)}
                            placeholder="e.g. LOT-2026A"
                            className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Kit Expiry Date
                          </label>
                          <input
                            type="text"
                            value={test.kitExpiry}
                            onChange={(e) => updateTestField(ti, 'kitExpiry', e.target.value)}
                            placeholder="e.g. 08/2027"
                            className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {/* Outsource Tracking */}
                    {test.executionMode === 'outsource' && (
                      <div className="grid sm:grid-cols-4 gap-3 pb-3 border-b border-slate-100">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Outsource Lab
                          </label>
                          <select
                            value={test.outsourceLabId}
                            onChange={(e) => {
                              const lab = outsourceLabs.find((l) => l.id === e.target.value);
                              updateTestField(ti, 'outsourceLabId', lab?.id || '');
                              updateTestField(ti, 'outsourceLabName', lab?.name || '');
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                          >
                            <option value="">Select lab...</option>
                            {outsourceLabs.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Status
                          </label>
                          <select
                            value={test.outsourceStatus}
                            onChange={(e) =>
                              updateTestField(ti, 'outsourceStatus', e.target.value as OutsourceStatus)
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                          >
                            <option value="pending">Pending</option>
                            <option value="sent">Sample Sent</option>
                            <option value="received">Report Received</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            External Ref No.
                          </label>
                          <input
                            type="text"
                            value={test.outsourceRefNo}
                            onChange={(e) => updateTestField(ti, 'outsourceRefNo', e.target.value)}
                            placeholder="Ref / Barcode"
                            className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">
                            Lab Cost (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={test.outsourceCost}
                            onChange={(e) =>
                              updateTestField(ti, 'outsourceCost', Math.max(0, Number(e.target.value) || 0))
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg font-mono tabular-nums"
                          />
                        </div>
                      </div>
                    )}

                    {/* Parameters Table */}
                    <div className="overflow-x-auto">
                      {test.parameters.length === 0 ? (
                        <div className="py-5 text-center text-xs text-slate-500 border border-dashed border-[#DCE3EC] rounded-lg">
                          No result parameters added yet. Click <span className="font-medium text-slate-700">Add Result Row</span> below to enter your own parameters.
                        </div>
                      ) : (
                        <table className="w-full min-w-[600px] text-xs">
                          <thead>
                            <tr className="text-left text-slate-500 border-b border-[#DCE3EC]">
                              <th className="py-2 pr-2 font-medium">Parameter</th>
                              {editingParamsMap[ti] && (
                                <th className="py-2 px-2 font-medium w-28">Type</th>
                              )}
                              <th className="py-2 px-2 font-medium w-44">Result Value</th>
                              <th className="py-2 px-2 font-medium w-24">Unit</th>
                              <th className="py-2 px-2 font-medium w-36">Reference</th>
                              <th className="py-2 pl-2 font-medium w-16">Flag</th>
                              {editingParamsMap[ti] && (
                                <th className="py-2 pl-2 font-medium w-10 text-right">Del</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {test.parameters.map((param, pi) => {
                              const isEditing = Boolean(editingParamsMap[ti]) || !param.name.trim();
                              return (
                                <tr key={param.id}>
                                  <td className="py-2 pr-2">
                                    {isEditing ? (
                                      <input
                                        aria-label={`Parameter name row ${pi + 1}`}
                                        type="text"
                                        value={param.name}
                                        onChange={(e) => updateParamField(ti, pi, 'name', e.target.value)}
                                        placeholder="e.g. Hemoglobin"
                                        className="w-full min-w-36 px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
                                      />
                                    ) : (
                                      <span className="font-medium text-slate-900">{param.name}</span>
                                    )}
                                  </td>
                                  {editingParamsMap[ti] && (
                                    <td className="py-2 px-2">
                                      <select
                                        aria-label={`Input type for row ${pi + 1}`}
                                        value={param.paramType}
                                        onChange={(e) =>
                                          updateParamField(ti, pi, 'paramType', e.target.value as ParamType)
                                        }
                                        className="w-full px-2 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md"
                                      >
                                        <option value="numeric">Numeric</option>
                                        <option value="text">Text</option>
                                        <option value="select">Dropdown</option>
                                      </select>
                                    </td>
                                  )}
                                  <td className="py-2 px-2">
                                    {param.paramType === 'select' && param.options.length > 0 && !editingParamsMap[ti] ? (
                                      <select
                                        aria-label={`Result for ${param.name || `row ${pi + 1}`}`}
                                        value={param.value}
                                        onChange={(e) => updateParamValue(ti, pi, e.target.value)}
                                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
                                      >
                                        <option value="">Select result...</option>
                                        {param.options.map((opt) => (
                                          <option key={opt} value={opt}>
                                            {opt}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <div className="space-y-1">
                                        <input
                                          aria-label={`Result for ${param.name || `row ${pi + 1}`}`}
                                          type="text"
                                          value={param.value}
                                          onChange={(e) => updateParamValue(ti, pi, e.target.value)}
                                          placeholder={param.paramType === 'numeric' ? 'Enter value' : 'Enter finding'}
                                          className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md font-mono tabular-nums focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
                                        />
                                        {editingParamsMap[ti] && param.paramType === 'select' && (
                                          <input
                                            type="text"
                                            value={param.options.join(', ')}
                                            onChange={(e) =>
                                              updateParamField(
                                                ti,
                                                pi,
                                                'options',
                                                e.target.value
                                                  .split(',')
                                                  .map((s) => s.trim())
                                                  .filter(Boolean),
                                              )
                                            }
                                            placeholder="Options: Negative, Positive"
                                            className="w-full px-2 py-1 text-[11px] border border-[#DCE3EC] rounded-md bg-slate-50"
                                          />
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-2">
                                    {isEditing ? (
                                      <input
                                        aria-label={`Unit for row ${pi + 1}`}
                                        type="text"
                                        value={param.unit}
                                        onChange={(e) => updateParamField(ti, pi, 'unit', e.target.value)}
                                        placeholder="g/dL"
                                        className="w-full px-2 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                                      />
                                    ) : (
                                      <span className="text-slate-800 font-medium">{param.unit || '—'}</span>
                                    )}
                                  </td>
                                  <td className="py-2 px-2">
                                    {isEditing ? (
                                      <input
                                        aria-label={`Reference range for row ${pi + 1}`}
                                        type="text"
                                        value={resolveReferenceRange(param, order.gender)}
                                        onChange={(e) => updateParamField(ti, pi, 'refRange', e.target.value)}
                                        placeholder="12.0 - 17.0"
                                        className="w-full px-2 py-1.5 text-xs border border-[#CBD5E1] rounded-md font-mono tabular-nums"
                                      />
                                    ) : (
                                      <span className="text-slate-600 font-mono tabular-nums">
                                        {resolveReferenceRange(param, order.gender) || '—'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 pl-2 font-semibold whitespace-nowrap">
                                    {param.flag === 'high' && <span className="text-red-700">High</span>}
                                    {param.flag === 'low' && <span className="text-red-700">Low</span>}
                                    {param.flag === 'abnormal' && <span className="text-red-700">Alert</span>}
                                    {param.flag === 'normal' && <span className="text-green-700">Normal</span>}
                                    {param.flag === 'none' && <span className="text-slate-400">—</span>}
                                  </td>
                                  {editingParamsMap[ti] && (
                                    <td className="py-2 pl-2 text-right">
                                      <button
                                        type="button"
                                        onClick={() => removeParamRow(ti, pi)}
                                        aria-label={`Delete parameter row ${pi + 1}`}
                                        className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                      <input
                        type="text"
                        value={test.remarks}
                        onChange={(e) => updateTestField(ti, 'remarks', e.target.value)}
                        placeholder="Optional comment / interpretation note for this test..."
                        className="flex-1 px-3 py-1.5 text-xs border border-[#DCE3EC] rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => addCustomParam(ti)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0F4C5C] bg-[#E8F1F4] border border-[#C6DCE2] rounded-lg hover:bg-[#D5E6EC] cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Result Row
                      </button>
                    </div>
                  </div>
                </section>
                );
              })}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={saving || resultsLocked}
                  onClick={() => handleSaveResults(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={saving || resultsLocked}
                  onClick={() => handleSaveResults(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Verify & Ready Report
                </button>
              </div>
            </div>
          )}

          {/* SECTION: A4 REPORT PREVIEW */}
          {section === 'report' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DCE3EC] rounded-xl p-3.5 no-print">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showHeader}
                      onChange={(e) => setShowHeader(e.target.checked)}
                      className="accent-[#0F4C5C] w-4 h-4"
                    />
                    Show Lab Header on PDF / Print
                  </label>
                  {hasAnyOutsourcedInOrder && !onlyOutsourcedInOrder && (
                    <span className="text-[11px] font-medium text-slate-800 bg-slate-100 border border-slate-300 px-2.5 py-1 rounded-md">
                      Outsourced tests are excluded from report (visible on Bill)
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReportMetaEditor((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                      showReportMetaEditor
                        ? 'border-[#9CC0CA] bg-[#E8F1F4] text-[#0F4C5C]'
                        : 'border-[#CBD5E1] bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Report Details
                  </button>
                  <button
                    type="button"
                    disabled={onlyOutsourcedInOrder}
                    title={onlyOutsourcedInOrder ? ONLY_OUTSOURCED_REPORT_MESSAGE : 'Send report on WhatsApp'}
                    onClick={() =>
                      onOpenWhatsApp(currentOrderView, 'report', {
                        includeOutsourced: false,
                        includeHeader: showHeader,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border ${
                      onlyOutsourcedInOrder
                        ? 'border-[#DCE3EC] bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'border-[#CBD5E1] bg-white text-slate-700 hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    WhatsApp Report
                  </button>
                  <button
                    type="button"
                    disabled={onlyOutsourcedInOrder}
                    title={onlyOutsourcedInOrder ? ONLY_OUTSOURCED_REPORT_MESSAGE : 'Download Pathology Report PDF'}
                    onClick={() =>
                      downloadLabReportPdf(currentOrderView, settings, false, showHeader)
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border ${
                      onlyOutsourcedInOrder
                        ? 'border-[#DCE3EC] bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'border-[#CBD5E1] bg-white text-slate-900 hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PDF
                  </button>
                  {order.orderStatus !== 'reported' ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleDispatchReport()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Dispatch Report
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Dispatched
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={onlyOutsourcedInOrder}
                    title={onlyOutsourcedInOrder ? ONLY_OUTSOURCED_REPORT_MESSAGE : 'Print A4 Pathology Report'}
                    onClick={() => window.print()}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg ${
                      onlyOutsourcedInOrder
                        ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                        : 'bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print A4
                  </button>
                </div>
              </div>

              {onlyOutsourcedInOrder && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 bg-amber-50 border border-amber-300 text-amber-950 rounded-xl p-3.5 text-xs font-medium no-print"
                >
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{ONLY_OUTSOURCED_REPORT_MESSAGE}</span>
                </div>
              )}

              {showReportMetaEditor && (
                <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3 no-print">
                  <div className="text-xs font-semibold text-slate-800">
                    Optional Report Header Details (leave blank for automatic values)
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">UHID/MR No</label>
                      <input
                        type="text"
                        value={reportMeta.uhidNo}
                        onChange={(e) => setReportMeta((m) => ({ ...m, uhidNo: e.target.value }))}
                        placeholder="NIL"
                        className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Collected Date/Time</label>
                      <input
                        type="text"
                        value={reportMeta.collectedAt}
                        onChange={(e) => setReportMeta((m) => ({ ...m, collectedAt: e.target.value }))}
                        placeholder="e.g. 17/Nov/2025 12:21PM"
                        className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Reported Date/Time</label>
                      <input
                        type="text"
                        value={reportMeta.reportedAt}
                        onChange={(e) => setReportMeta((m) => ({ ...m, reportedAt: e.target.value }))}
                        placeholder="e.g. 17/Nov/2025 07:23PM"
                        className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Address</label>
                      <input
                        type="text"
                        value={reportMeta.centerLocation}
                        onChange={(e) => setReportMeta((m) => ({ ...m, centerLocation: e.target.value }))}
                        placeholder={settings.centerLocation || settings.address}
                        className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                    <div className="flex items-end justify-end">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveReportMeta}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Details
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* A4 Printable Sheet */}
              <article
                className={`print-sheet mx-auto bg-white border border-[#DCE3EC] rounded-lg shadow-xs max-w-[210mm] min-h-[260mm] px-8 sm:px-10 pb-8 sm:pb-10 text-slate-900 flex flex-col ${
                  showHeader ? 'pt-8 sm:pt-10' : topSpaceClass
                }`}
              >
                {/* Letterhead (hidden when showHeader is false for headerless PDF / pre-printed paper) */}
                {showHeader && (
                  <header className="border-b-2 border-[#0F4C5C] pb-4 mb-5 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      {settings.labLogoDataUrl && (
                        <img
                          src={settings.labLogoDataUrl}
                          alt={`${settings.labName} logo`}
                          className="h-14 w-14 object-contain shrink-0"
                        />
                      )}
                      <div>
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                          {settings.labName}
                        </h1>
                        {settings.tagline && (
                          <p className="text-xs text-slate-600 mt-0.5">{settings.tagline}</p>
                        )}
                        <p className="text-xs text-slate-500 mt-1">
                          {[settings.address, settings.phone ? `Ph: ${settings.phone}` : '', settings.email]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold tracking-wide text-slate-900">
                        {reportFmt.reportTitle || 'PATHOLOGY REPORT'}
                      </div>
                      {settings.registrationNo && (
                        <div className="text-[11px] text-slate-500 mt-1">
                          Reg: {settings.registrationNo}
                        </div>
                      )}
                    </div>
                  </header>
                )}

                {/* Customizable 2-column Patient Details Box */}
                {(reportHeaderFields.left.length > 0 || reportHeaderFields.right.length > 0) && (
                  <div className={`${reportBoxClass} bg-white mb-6 text-[11px] leading-[1.45] text-slate-900`}>
                    <div className="grid grid-cols-2">
                      <div className={`${reportDividerClass} px-3 py-2 space-y-0.5 min-w-0`}>
                        {reportHeaderFields.left.map((row) => (
                          <div key={row.label} className="flex items-start min-w-0">
                            <span className="w-24 shrink-0 text-slate-800">{row.label}</span>
                            <span className="mr-1.5 shrink-0">:</span>
                            <span className={`min-w-0 break-words ${row.label === reportFmt.labelPatientName ? 'font-semibold' : ''}`}>
                              {row.value}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="px-3 py-2 space-y-0.5 min-w-0">
                        {reportHeaderFields.right.map((row) => (
                          <div key={row.label} className="flex items-start min-w-0">
                            <span className="w-24 shrink-0 text-slate-800">{row.label}</span>
                            <span className="mr-1.5 shrink-0">:</span>
                            <span className="min-w-0 break-words">{row.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Results */}
                <div className={`flex-1 space-y-5 ${reportTextClass}`}>
                  {visibleReportTests.length === 0 ? (
                    <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg text-center py-8 px-4">
                      {onlyOutsourcedInOrder
                        ? ONLY_OUTSOURCED_REPORT_MESSAGE
                        : 'No in-house or rapid kit tests to display on this report.'}
                    </p>
                  ) : (
                    reportCategories.map((cat) => (
                      <div key={cat} className="print-break-avoid">
                        {reportFmt.showCategoryTitle && (
                          <h2 className="font-bold tracking-wide text-slate-900 border-b border-[#CBD5E1] pb-1 mb-2">
                            {cat.toUpperCase()}
                          </h2>
                        )}
                        <table
                          className={`w-full border-collapse ${
                            reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''
                          }`}
                        >
                          <thead>
                            <tr className="text-left text-slate-900 border-y border-[#CBD5E1]">
                              <th className={`py-1.5 px-2 font-semibold w-[40%] ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                                {reportFmt.colInvestigationLabel || 'Investigation'}
                              </th>
                              <th className={`py-1.5 px-2 font-semibold w-[20%] ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                                {reportFmt.colResultLabel || 'Result'}
                              </th>
                              <th className={`py-1.5 px-2 font-semibold w-[14%] ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                                {reportFmt.colUnitLabel || 'Unit'}
                              </th>
                              <th className={`py-1.5 px-2 font-semibold w-[26%] ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                                {reportFmt.colRangeLabel || 'Reference Range'}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleReportTests
                              .filter((t) => t.category === cat)
                              .map((test) => {
                                const meta: string[] = [];
                                if (reportFmt.showMethodLine) {
                                  if (test.executionMode === 'rapid_kit') {
                                    meta.push('Rapid Kit');
                                    if (settings.showRapidKitMeta && test.kitName) meta.push(`Kit: ${test.kitName}`);
                                    if (settings.showRapidKitMeta && test.kitLotNo) meta.push(`Lot: ${test.kitLotNo}`);
                                    if (settings.showRapidKitMeta && test.kitExpiry) meta.push(`Exp: ${test.kitExpiry}`);
                                  } else if (test.executionMode === 'outsource') {
                                    meta.push(`Outsourced: ${test.outsourceLabName || 'External Lab'}`);
                                    if (test.outsourceRefNo) meta.push(`Ref: ${test.outsourceRefNo}`);
                                  } else if (test.method) {
                                    meta.push(`Method: ${test.method}`);
                                  }
                                }

                                return (
                                  <Fragment key={test.testId}>
                                    <tr className="bg-white">
                                      <td
                                        colSpan={4}
                                        className={`py-1.5 px-2 font-semibold text-slate-900 ${
                                          reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''
                                        }`}
                                      >
                                        {test.name}
                                        {meta.length > 0 && (
                                          <span className="font-normal text-[11px] text-slate-500 ml-2">
                                            ({meta.join(' · ')})
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                    {test.parameters.map((param, pi) => {
                                      const isAbn =
                                        param.flag === 'high' || param.flag === 'low' || param.flag === 'abnormal';
                                      return (
                                        <tr
                                          key={param.id}
                                          className={`${
                                            reportFmt.tableStyle === 'striped' && pi % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                                          } ${reportFmt.tableStyle === 'plain' ? 'border-b border-slate-100' : ''}`}
                                        >
                                          <td className={`py-1.5 px-2 ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                                            {param.name}
                                          </td>
                                          <td
                                            className={`py-1.5 px-2 font-mono tabular-nums ${
                                              isAbn ? 'font-bold text-red-700' : 'text-slate-900'
                                            } ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}
                                          >
                                            {param.value || '—'}
                                            {param.flag === 'high' && ' (H)'}
                                            {param.flag === 'low' && ' (L)'}
                                            {param.flag === 'abnormal' && ' *'}
                                          </td>
                                          <td className={`py-1.5 px-2 text-slate-600 ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                                            {param.unit || '—'}
                                          </td>
                                          <td className={`py-1.5 px-2 text-slate-600 font-mono tabular-nums ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                                            {resolveReferenceRange(param, order.gender) || '—'}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                    {test.remarks.trim() && (
                                      <tr>
                                        <td colSpan={4} className="py-1 px-2 text-[11px] italic text-slate-600">
                                          Note: {test.remarks}
                                        </td>
                                      </tr>
                                    )}
                                  </Fragment>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    ))
                  )}
                </div>

                {/* Signature & Footer */}
                {(reportFmt.showEndOfReport || reportFmt.showSignature || settings.footerNote) && (
                  <footer className="pt-10 mt-10 border-t border-[#DCE3EC] print-break-avoid">
                    {reportFmt.showEndOfReport && (
                      <div className="text-center text-[11px] text-slate-400 mb-6">
                        {reportFmt.endOfReportText || '*** End of Report ***'}
                      </div>
                    )}
                    <div className="flex items-end justify-between gap-4">
                      <p className="text-[10px] text-slate-500 max-w-md leading-relaxed">
                        {settings.footerNote}
                      </p>
                      {reportFmt.showSignature && (
                        <div className="text-center min-w-44">
                          {settings.pathologistSignatureDataUrl && (
                            <img
                              src={settings.pathologistSignatureDataUrl}
                              alt="Doctor signature"
                              className="h-12 max-w-44 mx-auto mb-1 object-contain"
                            />
                          )}
                          <div className="border-t border-slate-400 pt-1.5 text-xs font-semibold text-slate-900">
                            {settings.pathologistName || 'Authorized Signatory'}
                          </div>
                          {settings.pathologistDegree && (
                            <div className="text-[11px] text-slate-600">{settings.pathologistDegree}</div>
                          )}
                        </div>
                      )}
                    </div>
                  </footer>
                )}
              </article>
            </div>
          )}

          {/* SECTION: BILL & RECEIPT */}
          {section === 'bill' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#DCE3EC] rounded-xl p-3.5 space-y-3 no-print">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {order.balanceDue > 0 && !manualPaidMode ? (
                    <div className="space-y-2 flex-1 min-w-[260px]">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <span className="font-semibold text-slate-900">Due Balance Update</span>
                        <span className="text-slate-600 tabular-nums">
                          Total: <strong className="text-slate-900 font-mono">{formatINR(order.totalAmount)}</strong>
                        </span>
                        <span className="text-slate-600 tabular-nums">
                          Already Paid:{' '}
                          <strong className="text-emerald-700 font-mono">{formatINR(order.paidAmount)}</strong>
                        </span>
                        <span className="text-rose-700 font-semibold tabular-nums">
                          Balance Due: <span className="font-mono">{formatINR(order.balanceDue)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenWhatsApp(order, 'due', {
                              includeHeader: showHeader,
                            })
                          }
                          className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-medium underline cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" />
                          WhatsApp Reminder
                        </button>
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleCollectDuePayment();
                        }}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <label htmlFor="due-receive-now" className="text-xs font-medium text-slate-700">
                          Amount Received Now (₹):
                        </label>
                        <input
                          id="due-receive-now"
                          type="number"
                          min={0.01}
                          max={order.balanceDue}
                          step="any"
                          placeholder={String(order.balanceDue)}
                          value={dueReceiveInput}
                          onChange={(e) => setDueReceiveInput(e.target.value)}
                          className="w-28 px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:border-[#1D6FA5] focus:ring-[#1D6FA5]/20"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setDueReceiveInput(String(order.balanceDue))}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#C6DCE2] bg-[#E8F1F4] text-[#0F4C5C] hover:bg-[#D5E6EC] cursor-pointer"
                        >
                          Full Due
                        </button>
                        <select
                          aria-label="Collection payment mode"
                          value={collectMode}
                          onChange={(e) => setCollectMode(e.target.value as PaymentMode)}
                          className="px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                        >
                          <option value="cash">Cash</option>
                          <option value="upi">UPI</option>
                          <option value="card">Card</option>
                        </select>
                        <button
                          type="submit"
                          disabled={saving}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer"
                        >
                          Update Due Balance
                        </button>
                      </form>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        {previewDueCalc ? (
                          <span className="text-slate-600 tabular-nums">
                            After payment → Paid:{' '}
                            <strong className="text-emerald-700 font-mono">
                              {formatINR(previewDueCalc.paidAmount)}
                            </strong>{' '}
                            · Due:{' '}
                            <strong
                              className={`font-mono ${
                                previewDueCalc.balanceDue === 0 ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {formatINR(previewDueCalc.balanceDue)}
                            </strong>
                          </span>
                        ) : (
                          <span className="text-slate-400">
                            Enter partial or full amount received from the patient.
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setPaidInput(String(order.paidAmount));
                            setManualPaidMode(true);
                          }}
                          className="text-slate-500 underline hover:text-slate-800 cursor-pointer"
                        >
                          Edit total paid manually
                        </button>
                      </div>
                    </div>
                  ) : !manualPaidMode ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Paid in Full ({formatINR(order.paidAmount)})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPaidInput(String(order.paidAmount));
                          setManualPaidMode(true);
                        }}
                        className="text-xs text-slate-500 underline hover:text-slate-800 cursor-pointer"
                      >
                        Edit total paid manually
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="bill-paid" className="text-xs font-medium text-slate-700">
                        Total Paid (₹):
                      </label>
                      <input
                        id="bill-paid"
                        type="number"
                        min={0}
                        max={order.totalAmount}
                        step="any"
                        value={paidInput}
                        onChange={(e) => setPaidInput(e.target.value)}
                        className="w-28 px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-lg font-mono tabular-nums"
                      />
                      <select
                        aria-label="Payment mode"
                        value={paymentMode}
                        onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                        className="px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                      >
                        <option value="cash">Cash</option>
                        <option value="upi">UPI</option>
                        <option value="card">Card</option>
                        <option value="credit">Credit</option>
                      </select>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleUpdatePayment}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer"
                      >
                        Save Payment
                      </button>
                      <button
                        type="button"
                        onClick={() => setManualPaidMode(false)}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCE3EC] text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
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
                      onClick={() =>
                        onOpenWhatsApp(order, 'bill', {
                          includeHeader: showHeader,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      WhatsApp Bill
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadBillPdf(order, settings, showHeader)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-slate-900 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Bill PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Bill
                    </button>
                  </div>
                </div>
              </div>

              <article
                className={`print-sheet mx-auto bg-white border border-[#DCE3EC] rounded-lg max-w-[190mm] px-8 pb-8 space-y-5 ${
                  showHeader ? 'pt-8' : topSpaceClass
                }`}
              >
                {showHeader ? (
                  <header className="border-b-2 border-[#0F4C5C] pb-4 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      {settings.labLogoDataUrl && (
                        <img
                          src={settings.labLogoDataUrl}
                          alt={`${settings.labName} logo`}
                          className="h-12 w-12 object-contain shrink-0"
                        />
                      )}
                      <div>
                        <h1 className="text-xl font-bold text-slate-900">{settings.labName}</h1>
                        {settings.address && <p className="text-xs text-slate-500 mt-0.5">{settings.address}</p>}
                        {(settings.phone || settings.email) && (
                          <p className="text-xs text-slate-500">
                            {[settings.phone ? `Ph: ${settings.phone}` : '', settings.email]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold text-slate-900">{billFmt.billTitle || 'BILL / RECEIPT'}</div>
                      {billFmt.showLabNo && <div className="font-mono text-xs text-slate-700 mt-1">{order.labNo}</div>}
                      {billFmt.showDate && <div className="text-xs text-slate-500">{formatDisplayDate(order.visitDate)}</div>}
                    </div>
                  </header>
                ) : (
                  <div className="flex items-center justify-between border-b border-[#CBD5E1] pb-2 text-xs">
                    <span className="font-bold text-slate-900">{billFmt.billTitle || 'BILL / RECEIPT'}</span>
                    <span className="font-mono text-slate-700">
                      {[
                        billFmt.showLabNo ? order.labNo : '',
                        billFmt.showDate ? formatDisplayDate(order.visitDate) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                )}

                <div className={billBoxClass}>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div><span className="text-slate-500">Patient:</span> <span className="font-semibold">{order.patientName}</span></div>
                    {billFmt.showMobile && order.mobile && <div className="text-right"><span className="text-slate-500">Mobile:</span> {order.mobile}</div>}
                    {billFmt.showAgeGender && <div><span className="text-slate-500">Age / Gender:</span> {order.age} {order.ageUnit} / {order.gender}</div>}
                    {billFmt.showReferredBy && <div className="text-right"><span className="text-slate-500">Referred By:</span> {order.referredBy || 'Self'}</div>}
                  </div>
                </div>

                <table
                  className={`w-full text-xs border-collapse ${
                    billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''
                  }`}
                >
                  <thead>
                    <tr className="bg-white text-left border-y border-[#CBD5E1] text-slate-900">
                      <th className={`py-2 px-3 w-10 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>#</th>
                      <th className={`py-2 px-3 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>Test Name</th>
                      {billFmt.showTestType && (
                        <th className={`py-2 px-3 w-28 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>Type</th>
                      )}
                      <th className={`py-2 px-3 text-right w-28 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.tests.map((t, idx) => (
                      <tr
                        key={t.testId}
                        className={`${
                          billFmt.tableStyle === 'striped' && idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                        } ${billFmt.tableStyle === 'plain' ? 'border-b border-slate-100' : ''}`}
                      >
                        <td className={`py-2 px-3 font-mono ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>{idx + 1}</td>
                        <td className={`py-2 px-3 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                          {t.name}
                          {t.executionMode === 'outsource' && billFmt.showOutsourceLabName && t.outsourceLabName && (
                            <span className="text-slate-500"> ({t.outsourceLabName})</span>
                          )}
                        </td>
                        {billFmt.showTestType && (
                          <td className={`py-2 px-3 text-slate-600 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                            {t.executionMode === 'rapid_kit'
                              ? 'Rapid Kit'
                              : t.executionMode === 'outsource'
                              ? 'Outsource'
                              : 'In-House'}
                          </td>
                        )}
                        <td className={`py-2 px-3 text-right font-mono tabular-nums ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                          {formatINR(t.rate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="flex items-end justify-between gap-4">
                  <div className="text-xs text-slate-600 space-y-1">
                    {billFmt.showPaymentStatus && (
                      <div className="font-semibold text-slate-800">Status: {order.paymentStatus.toUpperCase()}</div>
                    )}
                    {billFmt.footerNote && <div>{billFmt.footerNote}</div>}
                  </div>
                  <div className="w-64 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>{billFmt.subtotalLabel || 'Subtotal'}</span>
                      <span className="font-mono tabular-nums">{formatINR(order.subtotal)}</span>
                    </div>
                    {billFmt.showDiscountRow && (
                      <div className="flex justify-between text-slate-600">
                        <span>
                          Discount {order.discountType === 'percent' ? `(${order.discountValue}%)` : '(Flat)'}
                        </span>
                        <span className="font-mono tabular-nums">- {formatINR(order.discountAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-slate-900 text-sm border-t border-[#DCE3EC] pt-1.5">
                      <span>{billFmt.netTotalLabel || 'Net Total'}</span>
                      <span className="font-mono tabular-nums">{formatINR(order.totalAmount)}</span>
                    </div>
                    <div className="flex justify-between text-green-700">
                      <span>{billFmt.paidLabel || 'Paid'} ({order.paymentMode.toUpperCase()})</span>
                      <span className="font-mono tabular-nums">{formatINR(order.paidAmount)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-slate-900">
                      <span>{billFmt.balanceLabel || 'Balance Due'}</span>
                      <span className={`font-mono tabular-nums ${order.balanceDue > 0 ? 'text-red-700' : ''}`}>
                        {formatINR(order.balanceDue)}
                      </span>
                    </div>
                  </div>
                </div>

                {billFmt.showSignatory && (
                  <div className="flex justify-end pt-8">
                    <div className="min-w-44 text-center">
                      {settings.pathologistSignatureDataUrl && (
                        <img
                          src={settings.pathologistSignatureDataUrl}
                          alt="Doctor signature"
                          className="h-11 max-w-44 mx-auto mb-1 object-contain"
                        />
                      )}
                      <div className="border-t border-slate-400 pt-1.5 text-xs font-semibold text-slate-900">
                        {billFmt.signatoryLabel || 'Authorized Signatory'}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
