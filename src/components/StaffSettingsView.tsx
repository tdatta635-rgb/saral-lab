import React, { useState } from 'react';
import { UserPlus, Trash2, Save, ExternalLink, MessageSquare } from 'lucide-react';
import type { LabSettings, StaffInvite, StaffProfile, UserRole } from '../types';
import { BOOTSTRAPPED_ADMIN_EMAIL, buildWhatsAppUrl } from '../utils/labLogic';
import { DoctorSignatureControl } from './DoctorSignatureControl';
import { LabLogoControl } from './LabLogoControl';

interface StaffViewProps {
  staffList: StaffProfile[];
  invites: StaffInvite[];
  currentUid: string;
  onUpdateStaff: (uid: string, role: UserRole, active: boolean) => Promise<void>;
  onDeleteStaff: (member: StaffProfile) => Promise<void>;
  onCreateInvite: (email: string, displayName: string, role: 'admin' | 'technician') => Promise<void>;
  onDeleteInvite: (inviteId: string) => Promise<void>;
}

export function StaffView({
  staffList,
  invites,
  currentUid,
  onUpdateStaff,
  onDeleteStaff,
  onCreateInvite,
  onDeleteInvite,
}: StaffViewProps) {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'technician' | 'admin'>('technician');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !displayName.trim()) return;
    setSaving(true);
    try {
      await onCreateInvite(email.trim().toLowerCase(), displayName.trim(), role);
      setEmail('');
      setDisplayName('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Pre-approve invite form */}
      <form onSubmit={handleInvite} className="bg-white border border-[#DCE3EC] rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Pre-Approve Staff Email</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Add a Technician or Admin Google email so they receive access automatically on first sign-in.
          </p>
        </div>
        <div className="grid sm:grid-cols-12 gap-3">
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Staff Full Name"
            className="sm:col-span-4 px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@gmail.com"
            className="sm:col-span-4 px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as 'technician' | 'admin')}
            className="sm:col-span-2 px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="technician">Technician</option>
            <option value="admin">Admin</option>
          </select>
          <button
            type="submit"
            disabled={saving}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Authorize
          </button>
        </div>

        {invites.length > 0 && (
          <div className="pt-3 border-t border-slate-100 divide-y divide-slate-100">
            {invites.map((inv) => (
              <div key={inv.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-medium text-slate-900">{inv.displayName}</span>
                  <span className="text-slate-500"> · {inv.email} · {inv.role === 'admin' ? 'Admin' : 'Technician'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteInvite(inv.id)}
                  aria-label={`Remove invite for ${inv.email}`}
                  className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Registered Staff List */}
      <div className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DCE3EC]">
          <h2 className="text-sm font-semibold text-slate-900">Signed-In Staff Accounts ({staffList.length})</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Deleting a user permanently removes their access and saved invite. If they sign in again later, they will stay Pending until an Admin approves them.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#DCE3EC] bg-slate-50 text-xs text-slate-500 text-left">
                <th className="py-2.5 px-4 font-medium">Name / Email</th>
                <th className="py-2.5 px-4 font-medium">Role</th>
                <th className="py-2.5 px-4 font-medium">Access</th>
                <th className="py-2.5 px-4 font-medium text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staffList.map((member) => {
                const isOwner = member.email === BOOTSTRAPPED_ADMIN_EMAIL;
                const isSelf = member.uid === currentUid;
                return (
                  <tr key={member.uid}>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">
                        {member.displayName} {isSelf && <span className="text-xs text-slate-400">(You)</span>}
                      </div>
                      <div className="text-xs text-slate-500">{member.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        disabled={isOwner || isSelf}
                        aria-label={`Role for ${member.displayName}`}
                        value={member.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as UserRole;
                          void onUpdateStaff(member.uid, nextRole, nextRole !== 'pending');
                        }}
                        className="px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg disabled:opacity-60"
                      >
                        <option value="pending">Pending Approval</option>
                        <option value="technician">Technician</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={isOwner || isSelf}
                          checked={member.active}
                          onChange={(e) => void onUpdateStaff(member.uid, member.role, e.target.checked)}
                          className="accent-[#0F4C5C] w-4 h-4 disabled:opacity-60"
                        />
                        {member.active ? 'Active' : 'Inactive'}
                      </label>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isOwner || isSelf ? (
                        <span className="text-[11px] text-slate-400">Protected</span>
                      ) : confirmDeleteUid === member.uid ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingUid === member.uid}
                            onClick={async () => {
                              setDeletingUid(member.uid);
                              try {
                                await onDeleteStaff(member);
                                setConfirmDeleteUid(null);
                              } finally {
                                setDeletingUid(null);
                              }
                            }}
                            className="px-2.5 py-1 text-xs font-medium rounded-md bg-red-700 text-white hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                          >
                            {deletingUid === member.uid ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUid(null)}
                            className="px-2 py-1 text-xs font-medium rounded-md border border-[#DCE3EC] text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUid(member.uid)}
                          aria-label={`Permanently delete ${member.displayName}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface SettingsViewProps {
  settings: LabSettings;
  onSaveSettings: (next: Omit<LabSettings, 'updatedAt' | 'updatedBy'>) => Promise<void>;
}

export function SettingsView({ settings, onSaveSettings }: SettingsViewProps) {
  const [form, setForm] = useState({
    labName: settings.labName,
    tagline: settings.tagline,
    registrationNo: settings.registrationNo,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    labLogoDataUrl: settings.labLogoDataUrl || '',
    pathologistName: settings.pathologistName,
    pathologistDegree: settings.pathologistDegree,
    pathologistSignatureDataUrl: settings.pathologistSignatureDataUrl || '',
    footerNote: settings.footerNote,
    maxTechnicianDiscountPct: String(settings.maxTechnicianDiscountPct),
    showRapidKitMeta: settings.showRapidKitMeta,
    includePdfHeader: Boolean(settings.includePdfHeader),
    pdfTopMarginMm: String(settings.pdfTopMarginMm ?? 10),
    clientName: settings.clientName || '',
    centerLocation: settings.centerLocation || '',
    whatsappTemplate: settings.whatsappTemplate,
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      const cap = Math.min(100, Math.max(0, Number(form.maxTechnicianDiscountPct) || 0));
      const topMm = Math.min(80, Math.max(10, Number(form.pdfTopMarginMm) || 10));
      await onSaveSettings({
        ...form,
        maxTechnicianDiscountPct: cap,
        pdfTopMarginMm: topMm,
      });
      setSavedMsg('Lab settings saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl bg-white border border-[#DCE3EC] rounded-xl p-6 space-y-5">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Laboratory Letterhead & Policy</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          These details appear on every A4 report, PDF download, bill receipt, and WhatsApp message.
        </p>
      </div>

      {savedMsg && (
        <div className="p-2.5 rounded-lg bg-green-50 border border-green-200 text-xs text-green-800">
          {savedMsg}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <LabLogoControl
            value={form.labLogoDataUrl}
            onChange={(dataUrl) => setForm((f) => ({ ...f, labLogoDataUrl: dataUrl }))}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">Laboratory Name *</label>
          <input
            required
            value={form.labName}
            onChange={(e) => setForm((f) => ({ ...f, labName: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Tagline</label>
          <input
            value={form.tagline}
            onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Registration No.</label>
          <input
            value={form.registrationNo}
            onChange={(e) => setForm((f) => ({ ...f, registrationNo: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
          <input
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Contact Number</label>
          <input
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            placeholder="e.g. 9876543210"
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Email ID</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            placeholder="e.g. info@yourlab.com"
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Pathologist / Signatory Name</label>
          <input
            value={form.pathologistName}
            onChange={(e) => setForm((f) => ({ ...f, pathologistName: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Qualification / Degree</label>
          <input
            value={form.pathologistDegree}
            onChange={(e) => setForm((f) => ({ ...f, pathologistDegree: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <div className="sm:col-span-2">
          <DoctorSignatureControl
            value={form.pathologistSignatureDataUrl}
            onChange={(dataUrl) => setForm((f) => ({ ...f, pathologistSignatureDataUrl: dataUrl }))}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Default Report Address (optional — otherwise uses lab Address above)
          </label>
          <input
            value={form.centerLocation}
            onChange={(e) => setForm((f) => ({ ...f, centerLocation: e.target.value }))}
            placeholder="e.g. Pratap Vihar, Ghaziabad"
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Max Technician Discount (%)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            value={form.maxTechnicianDiscountPct}
            onChange={(e) => setForm((f) => ({ ...f, maxTechnicianDiscountPct: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg font-mono tabular-nums"
          />
        </div>
        <div className="flex items-end pb-2">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.showRapidKitMeta}
              onChange={(e) => setForm((f) => ({ ...f, showRapidKitMeta: e.target.checked }))}
              className="accent-[#0F4C5C] w-4 h-4"
            />
            Show Rapid Kit Name, Lot & Expiry on A4 Reports
          </label>
        </div>
        <div className="flex items-center pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.includePdfHeader}
              onChange={(e) => setForm((f) => ({ ...f, includePdfHeader: e.target.checked }))}
              className="accent-[#0F4C5C] w-4 h-4"
            />
            Include Lab Header on PDF & Print (keep unchecked for no header)
          </label>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Top Blank Margin when Header is Off
          </label>
          <select
            value={form.pdfTopMarginMm}
            onChange={(e) => setForm((f) => ({ ...f, pdfTopMarginMm: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="10">10 mm (Compact / Plain PDF)</option>
            <option value="20">20 mm</option>
            <option value="30">30 mm (Short Letterhead)</option>
            <option value="40">40 mm (Standard Letterhead)</option>
            <option value="50">50 mm (Tall Letterhead)</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">Report Footer Note</label>
          <textarea
            rows={2}
            value={form.footerNote}
            onChange={(e) => setForm((f) => ({ ...f, footerNote: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            WhatsApp Message Template
          </label>
          <textarea
            rows={3}
            value={form.whatsappTemplate}
            onChange={(e) => setForm((f) => ({ ...f, whatsappTemplate: e.target.value }))}
            className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Available tags: {'{patientName}'}, {'{labName}'}, {'{labNo}'}, {'{date}'}, {'{tests}'}, {'{status}'}, {'{total}'}, {'{paid}'}, {'{balance}'}
          </p>
          <div className="mt-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-emerald-900">
              <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <div>
                <p className="font-semibold">WhatsApp Web / App Connected</p>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  Send Reports, Bills, and Due Reminders directly from any patient order. On phone/tablet, use Share PDF to attach automatically; on computer, download PDF then click Open WhatsApp.
                </p>
              </div>
            </div>
            <a
              href={buildWhatsAppUrl(
                form.phone,
                `Test message from ${form.labName || 'Saral Lab'}: WhatsApp is connected and ready to send patient Reports & Bills.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              Test WhatsApp
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      <div className="pt-2 flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
