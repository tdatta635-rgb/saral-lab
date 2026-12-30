import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Copy,
  Check,
  ExternalLink,
  Download,
  Share2,
  FileText,
  Receipt,
  IndianRupee,
  CheckCircle2,
  AlertCircle,
  Files,
} from 'lucide-react';
import type { LabSettings, PatientOrder } from '../types';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  getPrintableReportTests,
  isOutsourcedTest,
  isValidWhatsAppPhone,
  normalizePhoneForWhatsApp,
  ONLY_OUTSOURCED_REPORT_MESSAGE,
  type WhatsAppSendMode,
} from '../utils/labLogic';
import {
  createBillPdfFile,
  createLabReportPdfFile,
  downloadBillPdf,
  downloadLabReportPdf,
} from '../utils/pdfGenerator';

interface WhatsAppModalProps {
  order: PatientOrder;
  settings: LabSettings;
  initialMode?: WhatsAppSendMode;
  includeOutsourced?: boolean;
  includeHeader?: boolean;
  onClose: () => void;
}

function detectFileShareSupport(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const probe = new File(['%PDF'], 'probe.pdf', { type: 'application/pdf' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export function WhatsAppModal({
  order,
  settings,
  initialMode = 'both',
  includeOutsourced: _includeOutsourced = false,
  includeHeader: initialIncludeHeader,
  onClose,
}: WhatsAppModalProps) {
  const hasPrintableReport = useMemo(
    () => getPrintableReportTests(order.tests).length > 0,
    [order.tests],
  );
  const onlyOutsourcedOrder = useMemo(
    () => !hasPrintableReport && order.tests.some((t) => isOutsourcedTest(t)),
    [hasPrintableReport, order.tests],
  );
  const [mode, setMode] = useState<WhatsAppSendMode>(
    !hasPrintableReport && initialMode === 'report' ? 'bill' : initialMode,
  );
  const [includeResults, setIncludeResults] = useState(false);
  const [includeHeader, setIncludeHeader] = useState<boolean>(
    initialIncludeHeader !== undefined ? initialIncludeHeader : Boolean(settings.includePdfHeader),
  );
  const [phone, setPhone] = useState(order.mobile);
  const [customNote, setCustomNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloadedLabel, setDownloadedLabel] = useState('');
  const [shareStatus, setShareStatus] = useState('');
  const [shareError, setShareError] = useState('');
  const downloadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
      }
    };
  }, []);

  const canShareFiles = useMemo(() => detectFileShareSupport(), []);
  const phoneValid = useMemo(() => isValidWhatsAppPhone(phone), [phone]);
  const normalizedPhone = useMemo(() => normalizePhoneForWhatsApp(phone), [phone]);

  const message = useMemo(() => {
    const base = buildWhatsAppMessage({
      order,
      labName: settings.labName,
      labPhone: settings.phone,
      template: settings.whatsappTemplate,
      includeResultsSummary: mode === 'report' || mode === 'both' ? includeResults : false,
      mode,
    });
    return customNote.trim() ? `${base}\n\n${customNote.trim()}` : base;
  }, [order, settings, includeResults, customNote, mode]);

  const waUrl = useMemo(() => buildWhatsAppUrl(phone, message), [phone, message]);

  const activeDocKind =
    mode === 'both'
      ? hasPrintableReport
        ? 'Report + Bill'
        : 'Bill'
      : mode === 'report'
      ? 'Report'
      : 'Bill';
  const reportPdfBlocked = mode === 'report' && !hasPrintableReport;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadPdf = () => {
    if (reportPdfBlocked) return;
    setShareError('');
    if (downloadTimerRef.current !== null) {
      window.clearTimeout(downloadTimerRef.current);
      downloadTimerRef.current = null;
    }
    if (mode === 'both' && hasPrintableReport) {
      const reportFile = downloadLabReportPdf(order, settings, false, includeHeader);
      // Stagger the second download slightly so browsers do not suppress it.
      downloadTimerRef.current = window.setTimeout(() => {
        downloadTimerRef.current = null;
        const billFile = downloadBillPdf(order, settings, includeHeader);
        setDownloadedLabel('Both PDFs Ready');
        setShareStatus(
          `Downloaded both PDFs: ${reportFile} and ${billFile}. Now click Open WhatsApp and attach both files.`,
        );
      }, 350);
      setDownloadedLabel('Downloading...');
      setShareStatus(`Downloading ${reportFile} and Bill PDF...`);
      return;
    }

    const filename =
      mode === 'report'
        ? downloadLabReportPdf(order, settings, false, includeHeader)
        : downloadBillPdf(order, settings, includeHeader);
    setDownloadedLabel(`${activeDocKind} PDF Ready`);
    setShareStatus(`${activeDocKind} PDF downloaded (${filename}). Now click Open WhatsApp and attach it.`);
  };

  const handleSharePdf = async () => {
    if (reportPdfBlocked) return;
    setShareError('');
    setShareStatus('');
    try {
      const includeReportInShare = (mode === 'both' || mode === 'report') && hasPrintableReport;
      const files: File[] =
        mode === 'both'
          ? includeReportInShare
            ? [
                createLabReportPdfFile(order, settings, false, includeHeader),
                createBillPdfFile(order, settings, includeHeader),
              ]
            : [createBillPdfFile(order, settings, includeHeader)]
          : mode === 'report'
          ? [createLabReportPdfFile(order, settings, false, includeHeader)]
          : [createBillPdfFile(order, settings, includeHeader)];

      if (typeof navigator.canShare === 'function' && !navigator.canShare({ files })) {
        setShareError(
          'Your browser cannot attach multiple PDFs directly. Try sending Report and Bill separately, or click Download Both PDFs and attach them in WhatsApp.',
        );
        return;
      }

      await navigator.share({
        title: `${settings.labName} - ${activeDocKind} (${order.labNo})`,
        text: message,
        files,
      });
      setShareStatus(`${activeDocKind} PDF${files.length > 1 ? 's' : ''} shared successfully.`);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      setShareError(
        'Direct PDF sharing is not supported on this browser. Please download the PDF(s) and attach them inside WhatsApp.',
      );
    }
  };

  const switchMode = (nextMode: WhatsAppSendMode) => {
    if (downloadTimerRef.current !== null) {
      window.clearTimeout(downloadTimerRef.current);
      downloadTimerRef.current = null;
    }
    setMode(nextMode);
    setDownloadedLabel('');
    setShareStatus('');
    setShareError('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Send WhatsApp to ${order.patientName}`}
      className="fixed inset-0 z-50 bg-[#0B2D38]/50 backdrop-blur-[1px] flex items-center justify-center p-4 no-print"
    >
      <div className="bg-white border border-[#DCE3EC] rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DCE3EC]">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Send PDF on WhatsApp</h2>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {order.patientName} · <span className="font-mono text-[#0F4C5C]">{order.labNo}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close WhatsApp dialog"
            className="p-2 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-[#F4F7FA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Mode Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg">
            <button
              type="button"
              onClick={() => switchMode('both')}
              className={`inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                mode === 'both'
                  ? 'bg-[#0F4C5C] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              <Files className="w-3.5 h-3.5 shrink-0" />
              Both
            </button>
            <button
              type="button"
              onClick={() => switchMode('report')}
              disabled={!hasPrintableReport}
              title={!hasPrintableReport ? ONLY_OUTSOURCED_REPORT_MESSAGE : 'Send Pathology Report PDF'}
              className={`inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold rounded-md transition-colors ${
                !hasPrintableReport
                  ? 'text-slate-400 cursor-not-allowed'
                  : mode === 'report'
                  ? 'bg-[#0F4C5C] text-white shadow-xs cursor-pointer'
                  : 'text-slate-600 hover:text-[#0F172A] cursor-pointer'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              Report
            </button>
            <button
              type="button"
              onClick={() => switchMode('bill')}
              className={`inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                mode === 'bill'
                  ? 'bg-[#0F4C5C] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" />
              Bill
            </button>
            <button
              type="button"
              onClick={() => switchMode('due')}
              disabled={order.balanceDue <= 0 && mode !== 'due'}
              className={`inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold rounded-md transition-colors ${
                order.balanceDue <= 0 && mode !== 'due'
                  ? 'text-slate-400 cursor-not-allowed'
                  : mode === 'due'
                  ? 'bg-[#DC2626] text-white shadow-xs cursor-pointer'
                  : 'text-slate-600 hover:text-[#0F172A] cursor-pointer'
              }`}
              title={order.balanceDue <= 0 ? 'No due balance on this order' : 'Send due balance reminder'}
            >
              <IndianRupee className="w-3.5 h-3.5 shrink-0" />
              Due
            </button>
          </div>

          {onlyOutsourcedOrder && (mode === 'both' || mode === 'report') && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                {ONLY_OUTSOURCED_REPORT_MESSAGE}. Only the Bill PDF will be included here.
              </span>
            </div>
          )}

          {/* Patient Number */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="wa-phone" className="text-xs font-medium text-slate-700">
                Patient WhatsApp Number
              </label>
              {phoneValid ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 tabular-nums">
                  <CheckCircle2 className="w-3 h-3" />+{normalizedPhone}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
                  <AlertCircle className="w-3 h-3" />
                  {phone.trim() ? 'Check 10-digit number' : 'Pick contact in WhatsApp'}
                </span>
              )}
            </div>
            <input
              id="wa-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20 tabular-nums"
              placeholder="10-digit mobile number (e.g. 9876543210)"
            />
          </div>

          {/* Options */}
          <div className="space-y-2">
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeHeader}
                onChange={(e) => setIncludeHeader(e.target.checked)}
                className="accent-[#0F4C5C] w-4 h-4 rounded"
              />
              Include Lab Header &amp; Logo on {activeDocKind} PDF{mode === 'both' ? 's' : ''}
            </label>

            {(mode === 'report' || mode === 'both') && (
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeResults}
                  onChange={(e) => setIncludeResults(e.target.checked)}
                  className="mt-0.5 accent-[#0F4C5C] w-4 h-4 rounded"
                />
                <span>
                  <span className="font-medium">Include result values in message</span>
                  <span className="block text-[11px] text-slate-500">
                    Keep unchecked for confidential tests (HIV/HCV/HBsAg) and attach only the PDF.
                  </span>
                </span>
              </label>
            )}
          </div>

          <div>
            <label htmlFor="wa-extra" className="block text-xs font-medium text-slate-700 mb-1">
              Optional Extra Note
            </label>
            <input
              id="wa-extra"
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder={
                mode === 'bill'
                  ? 'e.g., Thank you for your payment'
                  : 'e.g., Please collect hard copy after 5 PM'
              }
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:border-[#1D6FA5] focus:ring-2 focus:ring-[#1D6FA5]/20"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1">Message Preview</span>
            <pre className="p-3 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg text-xs text-slate-700 whitespace-pre-wrap font-sans max-h-40 overflow-y-auto leading-relaxed">
              {message}
            </pre>
          </div>

          {shareStatus && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{shareStatus}</span>
            </div>
          )}

          {shareError && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{shareError}</span>
            </div>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">
            {canShareFiles ? (
              <>
                On phone/tablet, tap <span className="font-medium text-slate-700">Share PDF{mode === 'both' ? 's' : ''}</span> to send the actual PDF{mode === 'both' ? ' files (Report + Bill)' : ' file'} directly into WhatsApp. On desktop, click <span className="font-medium text-slate-700">1. Download</span> then <span className="font-medium text-slate-700">2. Open WhatsApp</span> and attach the file{mode === 'both' ? 's' : ''}.
              </>
            ) : (
              <>
                Step 1: Click <span className="font-medium text-slate-700">Download {mode === 'both' ? 'Both PDFs' : `${activeDocKind} PDF`}</span>. Step 2: Click <span className="font-medium text-slate-700">Open WhatsApp</span> and attach the downloaded PDF{mode === 'both' ? ' files' : ' file'} in the chat.
              </>
            )}
          </p>
        </div>

        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#DCE3EC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={reportPdfBlocked}
              onClick={handleDownloadPdf}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                reportPdfBlocked
                  ? 'border-[#DCE3EC] bg-slate-100 text-slate-400 cursor-not-allowed'
                  : downloadedLabel
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 cursor-pointer'
                  : 'border-[#CBD5E1] bg-white text-slate-700 hover:bg-[#F4F7FA] cursor-pointer'
              }`}
            >
              {downloadedLabel ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              {downloadedLabel ||
                (mode === 'both' && hasPrintableReport
                  ? '1. Download Both PDFs'
                  : `1. Download ${activeDocKind} PDF`)}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#CBD5E1] bg-white text-slate-700 hover:bg-[#F4F7FA] cursor-pointer whitespace-nowrap transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Text'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {canShareFiles && (
              <button
                type="button"
                disabled={reportPdfBlocked}
                onClick={() => void handleSharePdf()}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                  reportPdfBlocked
                    ? 'border-[#DCE3EC] bg-slate-100 text-slate-400 cursor-not-allowed'
                    : 'border-[#0F4C5C] text-[#0F4C5C] bg-white hover:bg-[#E8F1F4] cursor-pointer'
                }`}
              >
                <Share2 className="w-3.5 h-3.5" />
                {mode === 'both' && hasPrintableReport ? 'Share Both PDFs' : 'Share PDF'}
              </button>
            )}
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white whitespace-nowrap shadow-xs transition-colors"
            >
              2. Open WhatsApp
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
