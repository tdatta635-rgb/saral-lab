import { useState } from 'react';
import { Save, RotateCcw } from 'lucide-react';
import type {
  BillFormatConfig,
  FormatBoxStyle,
  FormatFontSize,
  FormatTableStyle,
  LabSettings,
  ReportFormatConfig,
} from '../types';
import {
  DEFAULT_BILL_FORMAT,
  DEFAULT_REPORT_FORMAT,
  resolveBillFormat,
  resolveReportFormat,
} from '../utils/labLogic';
import { DoctorSignatureControl } from './DoctorSignatureControl';
import { LabLogoControl } from './LabLogoControl';

interface FormatDesignerViewProps {
  settings: LabSettings;
  onSaveSettings: (next: Omit<LabSettings, 'updatedAt' | 'updatedBy'>) => Promise<void>;
}

const LEFT_ROW_OPTIONS: {
  showKey: keyof ReportFormatConfig;
  labelKey: keyof ReportFormatConfig;
  hint: string;
  sampleValue: string;
}[] = [
  { showKey: 'showPatientName', labelKey: 'labelPatientName', hint: 'Patient Name', sampleValue: 'Mr. Rahul Sharma' },
  { showKey: 'showAgeGender', labelKey: 'labelAgeGender', hint: 'Age / Gender', sampleValue: '28 Y 0 M 0 D / M' },
  { showKey: 'showUhid', labelKey: 'labelUhid', hint: 'UHID / MR No', sampleValue: 'NIL' },
  { showKey: 'showVisitId', labelKey: 'labelVisitId', hint: 'Visit ID / Lab No', sampleValue: 'SL-20261220-001' },
  { showKey: 'showRefDoctor', labelKey: 'labelRefDoctor', hint: 'Referred By Doctor', sampleValue: 'Dr.SELF' },
  { showKey: 'showIpOpNo', labelKey: 'labelIpOpNo', hint: 'IP / OP No', sampleValue: '' },
];

const RIGHT_ROW_OPTIONS: {
  showKey: keyof ReportFormatConfig;
  labelKey: keyof ReportFormatConfig;
  hint: string;
  sampleValue: string;
}[] = [
  { showKey: 'showCollected', labelKey: 'labelCollected', hint: 'Collected Date/Time', sampleValue: '20/Dec/2026 10:15AM' },
  { showKey: 'showReceived', labelKey: 'labelReceived', hint: 'Received Date/Time', sampleValue: '20/Dec/2026 11:00AM' },
  { showKey: 'showReported', labelKey: 'labelReported', hint: 'Reported Date/Time', sampleValue: '20/Dec/2026 02:30PM' },
  { showKey: 'showStatus', labelKey: 'labelStatus', hint: 'Report Status', sampleValue: 'Final Report' },
  { showKey: 'showClientName', labelKey: 'labelClientName', hint: 'Client Name', sampleValue: 'Main Collection Center' },
  { showKey: 'showAddress', labelKey: 'labelAddress', hint: 'Address', sampleValue: 'Main Market Road' },
];

function boxClass(style: FormatBoxStyle): string {
  if (style === 'double') return 'border-4 border-double border-slate-400';
  if (style === 'single') return 'border border-slate-400';
  return 'border-b border-[#DCE3EC] pb-2';
}

function dividerClass(style: FormatBoxStyle): string {
  if (style === 'double') return 'border-r-4 border-double border-[#CBD5E1]';
  if (style === 'single') return 'border-r border-[#CBD5E1]';
  return '';
}

export function FormatDesignerView({ settings, onSaveSettings }: FormatDesignerViewProps) {
  const [activeDoc, setActiveDoc] = useState<'report' | 'bill'>('report');
  const [reportFmt, setReportFmt] = useState<ReportFormatConfig>(() => resolveReportFormat(settings));
  const [billFmt, setBillFmt] = useState<BillFormatConfig>(() => resolveBillFormat(settings));
  const [doctorName, setDoctorName] = useState(settings.pathologistName || '');
  const [doctorDegree, setDoctorDegree] = useState(settings.pathologistDegree || '');
  const [doctorSignature, setDoctorSignature] = useState(settings.pathologistSignatureDataUrl || '');
  const [labName, setLabName] = useState(settings.labName || '');
  const [labLogo, setLabLogo] = useState(settings.labLogoDataUrl || '');
  const [labPhone, setLabPhone] = useState(settings.phone || '');
  const [labEmail, setLabEmail] = useState(settings.email || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      const { updatedAt: _uAt, updatedBy: _uBy, ...base } = settings;
      void _uAt;
      void _uBy;
      await onSaveSettings({
        ...base,
        labName: labName.trim() || settings.labName || 'Saral Lab',
        labLogoDataUrl: labLogo,
        phone: labPhone.trim(),
        email: labEmail.trim(),
        pathologistName: doctorName.trim(),
        pathologistDegree: doctorDegree.trim(),
        pathologistSignatureDataUrl: doctorSignature,
        includePdfHeader: Boolean(settings.includePdfHeader),
        pdfTopMarginMm: Number(settings.pdfTopMarginMm ?? 10),
        clientName: settings.clientName || '',
        centerLocation: settings.centerLocation || '',
        reportFormat: reportFmt,
        billFormat: billFmt,
      });
      setMessage('Report & Bill format saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (activeDoc === 'report') {
      setReportFmt({ ...DEFAULT_REPORT_FORMAT });
      setMessage('Report format reset to default (click Save to apply).');
    } else {
      setBillFmt({ ...DEFAULT_BILL_FORMAT });
      setMessage('Bill format reset to default (click Save to apply).');
    }
  };

  const previewLeftRows = LEFT_ROW_OPTIONS.filter((r) => Boolean(reportFmt[r.showKey])).map((r) => ({
    label: String(reportFmt[r.labelKey] || r.hint),
    value: r.showKey === 'showUhid' ? reportFmt.uhidDefaultText || 'NIL' : r.sampleValue,
  }));
  const previewRightRows = RIGHT_ROW_OPTIONS.filter((r) => Boolean(reportFmt[r.showKey])).map((r) => ({
    label: String(reportFmt[r.labelKey] || r.hint),
    value: r.showKey === 'showAddress' ? settings.centerLocation || settings.address || r.sampleValue : r.sampleValue,
  }));

  const previewFontClass =
    reportFmt.fontSize === 'small'
      ? 'text-[10px]'
      : reportFmt.fontSize === 'large'
      ? 'text-xs'
      : 'text-[11px]';

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveDoc('report')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              activeDoc === 'report' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Report Format
          </button>
          <button
            type="button"
            onClick={() => setActiveDoc('bill')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              activeDoc === 'bill' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bill / Receipt Format
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#CBD5E1] bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Format'}
          </button>
        </div>
      </div>

      {message && (
        <div role="status" className="px-4 py-2.5 rounded-lg bg-green-50 border border-green-200 text-xs text-green-800">
          {message}
        </div>
      )}

      {activeDoc === 'report' ? (
        <div className="grid xl:grid-cols-12 gap-5 items-start">
          {/* Controls */}
          <div className="xl:col-span-5 space-y-4">
            <section className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3.5">
              <h2 className="text-sm font-semibold text-slate-900">Report Layout & Style</h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Report Heading</label>
                  <input
                    value={reportFmt.reportTitle}
                    onChange={(e) => setReportFmt((f) => ({ ...f, reportTitle: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Patient Box Border</label>
                  <select
                    value={reportFmt.boxStyle}
                    onChange={(e) => setReportFmt((f) => ({ ...f, boxStyle: e.target.value as FormatBoxStyle }))}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md"
                  >
                    <option value="double">Double Border</option>
                    <option value="single">Single Border</option>
                    <option value="none">No Border</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Result Table Style</label>
                  <select
                    value={reportFmt.tableStyle}
                    onChange={(e) => setReportFmt((f) => ({ ...f, tableStyle: e.target.value as FormatTableStyle }))}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md"
                  >
                    <option value="plain">Plain White (No Box)</option>
                    <option value="grid">Full Grid Lines</option>
                    <option value="striped">Light Striped Rows</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Font Size</label>
                  <select
                    value={reportFmt.fontSize}
                    onChange={(e) => setReportFmt((f) => ({ ...f, fontSize: e.target.value as FormatFontSize }))}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md"
                  >
                    <option value="small">Compact</option>
                    <option value="medium">Normal</option>
                    <option value="large">Large</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Default UHID Text</label>
                  <input
                    value={reportFmt.uhidDefaultText}
                    onChange={(e) => setReportFmt((f) => ({ ...f, uhidDefaultText: e.target.value }))}
                    placeholder="NIL"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
              </div>
            </section>

            <section className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Patient Details Box Rows</h2>
                <p className="text-[11px] text-slate-500">Tick to show/hide any line, and edit its label name.</p>
              </div>
              <div className="space-y-2">
                {[...LEFT_ROW_OPTIONS, ...RIGHT_ROW_OPTIONS].map((row) => (
                  <div key={String(row.showKey)} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      aria-label={`Show ${row.hint}`}
                      checked={Boolean(reportFmt[row.showKey])}
                      onChange={(e) =>
                        setReportFmt((f) => ({ ...f, [row.showKey]: e.target.checked }))
                      }
                      className="accent-[#0F4C5C] w-4 h-4 shrink-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      aria-label={`Label for ${row.hint}`}
                      value={String(reportFmt[row.labelKey])}
                      onChange={(e) =>
                        setReportFmt((f) => ({ ...f, [row.labelKey]: e.target.value }))
                      }
                      className="flex-1 px-2.5 py-1 text-xs border border-[#CBD5E1] rounded-md"
                    />
                    <span className="text-[11px] text-slate-400 w-28 truncate hidden sm:inline">
                      {row.hint}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Table Columns & Footer</h2>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Col 1 Heading</label>
                  <input
                    value={reportFmt.colInvestigationLabel}
                    onChange={(e) => setReportFmt((f) => ({ ...f, colInvestigationLabel: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Col 2 Heading</label>
                  <input
                    value={reportFmt.colResultLabel}
                    onChange={(e) => setReportFmt((f) => ({ ...f, colResultLabel: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Col 3 Heading</label>
                  <input
                    value={reportFmt.colUnitLabel}
                    onChange={(e) => setReportFmt((f) => ({ ...f, colUnitLabel: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Col 4 Heading</label>
                  <input
                    value={reportFmt.colRangeLabel}
                    onChange={(e) => setReportFmt((f) => ({ ...f, colRangeLabel: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-2 pt-1 text-xs text-slate-700">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reportFmt.showCategoryTitle}
                    onChange={(e) => setReportFmt((f) => ({ ...f, showCategoryTitle: e.target.checked }))}
                    className="accent-[#0F4C5C] w-4 h-4"
                  />
                  Show Category Heading
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reportFmt.showMethodLine}
                    onChange={(e) => setReportFmt((f) => ({ ...f, showMethodLine: e.target.checked }))}
                    className="accent-[#0F4C5C] w-4 h-4"
                  />
                  Show Method / Kit Info
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reportFmt.showEndOfReport}
                    onChange={(e) => setReportFmt((f) => ({ ...f, showEndOfReport: e.target.checked }))}
                    className="accent-[#0F4C5C] w-4 h-4"
                  />
                  Show End of Report Line
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reportFmt.showSignature}
                    onChange={(e) => setReportFmt((f) => ({ ...f, showSignature: e.target.checked }))}
                    className="accent-[#0F4C5C] w-4 h-4"
                  />
                  Show Signature Block
                </label>
              </div>
              {reportFmt.showEndOfReport && (
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">End of Report Text</label>
                  <input
                    value={reportFmt.endOfReportText}
                    onChange={(e) => setReportFmt((f) => ({ ...f, endOfReportText: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
              )}
            </section>

            <section className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Doctor Name & Signature</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Doctor / Pathologist Name</label>
                  <input
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    placeholder="e.g. Dr. R. K. Sharma"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Qualification / Degree</label>
                  <input
                    value={doctorDegree}
                    onChange={(e) => setDoctorDegree(e.target.value)}
                    placeholder="e.g. MD (Pathology)"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
              </div>
              <DoctorSignatureControl value={doctorSignature} onChange={setDoctorSignature} />
            </section>

            <section className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Lab Name, Logo & Contact</h2>
              <LabLogoControl value={labLogo} onChange={setLabLogo} />
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-600 mb-0.5">Lab Name</label>
                  <input
                    value={labName}
                    onChange={(e) => setLabName(e.target.value)}
                    placeholder="e.g. Saral Lab"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Contact Number</label>
                  <input
                    value={labPhone}
                    onChange={(e) => setLabPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Email ID</label>
                  <input
                    type="email"
                    value={labEmail}
                    onChange={(e) => setLabEmail(e.target.value)}
                    placeholder="e.g. info@yourlab.com"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Live Report Preview */}
          <div className="xl:col-span-7 xl:sticky xl:top-20">
            <div className="bg-slate-100 border border-[#DCE3EC] rounded-xl p-4 sm:p-6">
              <div className="text-[11px] font-medium text-slate-500 mb-2">Live Report Preview (Sample)</div>
              <div className={`bg-white border border-[#DCE3EC] rounded-md p-6 sm:p-8 text-slate-900 space-y-5 ${previewFontClass}`}>
                {settings.includePdfHeader && (
                  <div className="border-b-2 border-[#0F4C5C] pb-3 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-2.5">
                      {labLogo && (
                        <img src={labLogo} alt="Lab logo" className="w-10 h-10 object-contain shrink-0" />
                      )}
                      <div>
                        <div className="text-base font-bold">{labName || settings.labName}</div>
                        <div className="text-[10px] text-slate-500">
                          {[settings.address, labPhone ? `Ph: ${labPhone}` : '', labEmail]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>
                    <div className="text-right text-[10px] font-bold text-[#0F4C5C] shrink-0">{reportFmt.reportTitle}</div>
                  </div>
                )}

                {(previewLeftRows.length > 0 || previewRightRows.length > 0) && (
                  <div className={`${boxClass(reportFmt.boxStyle)} bg-white`}>
                    <div className="grid grid-cols-2">
                      <div className={`${dividerClass(reportFmt.boxStyle)} px-3 py-2 space-y-0.5`}>
                        {previewLeftRows.map((row) => (
                          <div key={row.label} className="flex items-start">
                            <span className="w-24 shrink-0 text-slate-800">{row.label}</span>
                            <span className="mr-1.5">:</span>
                            <span className={row.label === reportFmt.labelPatientName ? 'font-semibold' : ''}>
                              {row.value}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="px-3 py-2 space-y-0.5">
                        {previewRightRows.map((row) => (
                          <div key={row.label} className="flex items-start">
                            <span className="w-24 shrink-0 text-slate-800">{row.label}</span>
                            <span className="mr-1.5">:</span>
                            <span>{row.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  {reportFmt.showCategoryTitle && (
                    <div className="font-bold tracking-wide text-slate-900 border-b border-[#CBD5E1] pb-1 mb-2">
                      HEMATOLOGY
                    </div>
                  )}
                  <table
                    className={`w-full border-collapse ${
                      reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''
                    }`}
                  >
                    <thead>
                      <tr className="text-left border-y border-[#CBD5E1] text-slate-900">
                        <th className={`py-1.5 px-2 font-semibold ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                          {reportFmt.colInvestigationLabel}
                        </th>
                        <th className={`py-1.5 px-2 font-semibold ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                          {reportFmt.colResultLabel}
                        </th>
                        <th className={`py-1.5 px-2 font-semibold ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                          {reportFmt.colUnitLabel}
                        </th>
                        <th className={`py-1.5 px-2 font-semibold ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>
                          {reportFmt.colRangeLabel}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td
                          colSpan={4}
                          className={`py-1.5 px-2 font-semibold ${
                            reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''
                          }`}
                        >
                          Complete Blood Count (CBC)
                          {reportFmt.showMethodLine && (
                            <span className="font-normal text-slate-500 ml-1.5">(Method: Cell Counter)</span>
                          )}
                        </td>
                      </tr>
                      {[
                        ['Hemoglobin', '14.2', 'g/dL', '13.0 - 17.0'],
                        ['TLC / WBC', '7200', '/cumm', '4000 - 11000'],
                        ['Platelet Count', '2.4', 'lakh/cumm', '1.5 - 4.5'],
                      ].map(([name, val, unit, ref], idx) => (
                        <tr
                          key={name}
                          className={`${
                            reportFmt.tableStyle === 'striped' && idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                          } ${reportFmt.tableStyle === 'plain' ? 'border-b border-slate-100' : ''}`}
                        >
                          <td className={`py-1.5 px-2 ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>{name}</td>
                          <td className={`py-1.5 px-2 font-mono ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>{val}</td>
                          <td className={`py-1.5 px-2 ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>{unit}</td>
                          <td className={`py-1.5 px-2 font-mono ${reportFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>{ref}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {(reportFmt.showEndOfReport || reportFmt.showSignature) && (
                  <div className="pt-8 border-t border-[#DCE3EC] space-y-5">
                    {reportFmt.showEndOfReport && (
                      <div className="text-center text-slate-400">{reportFmt.endOfReportText}</div>
                    )}
                    {reportFmt.showSignature && (
                      <div className="flex justify-end">
                        <div className="text-center min-w-40">
                          {doctorSignature && (
                            <img
                              src={doctorSignature}
                              alt="Doctor signature"
                              className="h-10 mx-auto mb-1 object-contain"
                            />
                          )}
                          <div className="border-t border-slate-400 pt-1">
                            <div className="font-semibold">{doctorName || 'Authorized Signatory'}</div>
                            {doctorDegree && (
                              <div className="text-[10px] text-slate-500">{doctorDegree}</div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid xl:grid-cols-12 gap-5 items-start">
          {/* Bill Controls */}
          <div className="xl:col-span-5 space-y-4">
            <section className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3.5">
              <h2 className="text-sm font-semibold text-slate-900">Bill Layout & Style</h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Bill Heading</label>
                  <input
                    value={billFmt.billTitle}
                    onChange={(e) => setBillFmt((f) => ({ ...f, billTitle: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Patient Info Box</label>
                  <select
                    value={billFmt.boxStyle}
                    onChange={(e) => setBillFmt((f) => ({ ...f, boxStyle: e.target.value as FormatBoxStyle }))}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md"
                  >
                    <option value="none">No Box (Clean Text)</option>
                    <option value="single">Single Border</option>
                    <option value="double">Double Border</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Items Table Style</label>
                  <select
                    value={billFmt.tableStyle}
                    onChange={(e) => setBillFmt((f) => ({ ...f, tableStyle: e.target.value as FormatTableStyle }))}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md"
                  >
                    <option value="plain">Plain White</option>
                    <option value="grid">Full Grid Lines</option>
                    <option value="striped">Light Striped Rows</option>
                  </select>
                </div>
              </div>
            </section>

            <section className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900">Show / Hide Bill Sections</h2>
              <div className="grid sm:grid-cols-2 gap-2 text-xs text-slate-700">
                {(
                  [
                    ['showLabNo', 'Lab No'],
                    ['showDate', 'Date'],
                    ['showMobile', 'Mobile Number'],
                    ['showAgeGender', 'Age / Gender'],
                    ['showReferredBy', 'Referred By'],
                    ['showTestType', 'Type Column'],
                    ['showOutsourceLabName', 'Outsource Lab Name'],
                    ['showDiscountRow', 'Discount Row'],
                    ['showPaymentStatus', 'Payment Status'],
                    ['showSignatory', 'Signatory Line'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={billFmt[key]}
                      onChange={(e) => setBillFmt((f) => ({ ...f, [key]: e.target.checked }))}
                      className="accent-[#0F4C5C] w-4 h-4"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </section>

            <section className="bg-white border border-[#DCE3EC] rounded-xl p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Bill Labels & Footer</h2>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Subtotal Label</label>
                  <input
                    value={billFmt.subtotalLabel}
                    onChange={(e) => setBillFmt((f) => ({ ...f, subtotalLabel: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Net Total Label</label>
                  <input
                    value={billFmt.netTotalLabel}
                    onChange={(e) => setBillFmt((f) => ({ ...f, netTotalLabel: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Paid Label</label>
                  <input
                    value={billFmt.paidLabel}
                    onChange={(e) => setBillFmt((f) => ({ ...f, paidLabel: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Balance Label</label>
                  <input
                    value={billFmt.balanceLabel}
                    onChange={(e) => setBillFmt((f) => ({ ...f, balanceLabel: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">Footer Note / Thank You Message</label>
                <input
                  value={billFmt.footerNote}
                  onChange={(e) => setBillFmt((f) => ({ ...f, footerNote: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                />
              </div>
              {billFmt.showSignatory && (
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Signatory Label</label>
                  <input
                    value={billFmt.signatoryLabel}
                    onChange={(e) => setBillFmt((f) => ({ ...f, signatoryLabel: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                  />
                </div>
              )}
            </section>
          </div>

          {/* Live Bill Preview */}
          <div className="xl:col-span-7 xl:sticky xl:top-20">
            <div className="bg-slate-100 border border-[#DCE3EC] rounded-xl p-4 sm:p-6">
              <div className="text-[11px] font-medium text-slate-500 mb-2">Live Bill Preview (Sample)</div>
              <div className="bg-white border border-[#DCE3EC] rounded-md p-6 sm:p-8 text-slate-900 space-y-5 text-xs">
                <div className="flex items-center justify-between border-b border-[#CBD5E1] pb-2">
                  <span className="font-bold text-sm">{billFmt.billTitle}</span>
                  <span className="font-mono text-slate-700">
                    {[billFmt.showLabNo ? 'SL-20261220-001' : '', billFmt.showDate ? '20 Dec 2026' : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>

                <div className={`${boxClass(billFmt.boxStyle)} ${billFmt.boxStyle !== 'none' ? 'p-3' : ''}`}>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <span className="text-slate-500">Patient:</span>{' '}
                      <span className="font-semibold">Mr. Rahul Sharma</span>
                    </div>
                    {billFmt.showMobile && (
                      <div className="text-right">
                        <span className="text-slate-500">Mobile:</span> 9876543210
                      </div>
                    )}
                    {billFmt.showAgeGender && (
                      <div>
                        <span className="text-slate-500">Age / Gender:</span> 28 Years / Male
                      </div>
                    )}
                    {billFmt.showReferredBy && (
                      <div className="text-right">
                        <span className="text-slate-500">Referred By:</span> Dr. Mehta
                      </div>
                    )}
                  </div>
                </div>

                <table
                  className={`w-full border-collapse ${
                    billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''
                  }`}
                >
                  <thead>
                    <tr className="text-left border-y border-[#CBD5E1] text-slate-900">
                      <th className={`py-1.5 px-2 w-10 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>#</th>
                      <th className={`py-1.5 px-2 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>Test Name</th>
                      {billFmt.showTestType && (
                        <th className={`py-1.5 px-2 w-24 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>Type</th>
                      )}
                      <th className={`py-1.5 px-2 text-right w-24 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['1', 'CBC', 'In-House', '₹300'],
                      ['2', `Vitamin D${billFmt.showOutsourceLabName ? ' (Metro Ref Lab)' : ''}`, 'Outsource', '₹1,200'],
                    ].map(([no, name, type, rate], idx) => (
                      <tr
                        key={no}
                        className={`${
                          billFmt.tableStyle === 'striped' && idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                        } ${billFmt.tableStyle === 'plain' ? 'border-b border-slate-100' : ''}`}
                      >
                        <td className={`py-1.5 px-2 font-mono ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>{no}</td>
                        <td className={`py-1.5 px-2 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>{name}</td>
                        {billFmt.showTestType && (
                          <td className={`py-1.5 px-2 text-slate-600 ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>{type}</td>
                        )}
                        <td className={`py-1.5 px-2 text-right font-mono ${billFmt.tableStyle === 'grid' ? 'border border-[#CBD5E1]' : ''}`}>{rate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="flex items-end justify-between gap-4 pt-2">
                  <div className="space-y-1 text-slate-600">
                    {billFmt.showPaymentStatus && <div className="font-semibold text-slate-800">Status: PAID</div>}
                    {billFmt.footerNote && <div>{billFmt.footerNote}</div>}
                  </div>
                  <div className="w-56 space-y-1">
                    <div className="flex justify-between text-slate-600">
                      <span>{billFmt.subtotalLabel}</span>
                      <span className="font-mono">₹1,500</span>
                    </div>
                    {billFmt.showDiscountRow && (
                      <div className="flex justify-between text-slate-600">
                        <span>Discount (10%)</span>
                        <span className="font-mono">- ₹150</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold border-t border-[#CBD5E1] pt-1">
                      <span>{billFmt.netTotalLabel}</span>
                      <span className="font-mono">₹1,350</span>
                    </div>
                    <div className="flex justify-between text-green-700">
                      <span>{billFmt.paidLabel} (UPI)</span>
                      <span className="font-mono">₹1,350</span>
                    </div>
                    <div className="flex justify-between font-semibold">
                      <span>{billFmt.balanceLabel}</span>
                      <span className="font-mono">₹0</span>
                    </div>
                  </div>
                </div>

                {billFmt.showSignatory && (
                  <div className="flex justify-end pt-6">
                    <div className="min-w-40 text-center">
                      {doctorSignature && (
                        <img
                          src={doctorSignature}
                          alt="Signatory"
                          className="h-9 mx-auto mb-1 object-contain"
                        />
                      )}
                      <div className="border-t border-slate-400 pt-1 font-medium">
                        {billFmt.signatoryLabel || 'Authorized Signatory'}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
