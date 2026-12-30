import { LogIn, LogOut, ShieldCheck, FlaskConical, FileText, Users, Clock } from 'lucide-react';
import type { StaffProfile } from '../types';

interface AuthScreenProps {
  onSignIn: () => void;
  loading: boolean;
  error: string;
}

export function AuthScreen({ onSignIn, loading, error }: AuthScreenProps) {
  return (
    <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white border border-[#DCE3EC] rounded-xl overflow-hidden grid md:grid-cols-12 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <div className="md:col-span-7 p-8 md:p-10 bg-[#0B2D38] text-slate-50 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5 mb-8">
              <div className="w-9 h-9 rounded-lg bg-[#1D6FA5] flex items-center justify-center text-white shadow-xs">
                <FlaskConical className="w-5 h-5" />
              </div>
              <span className="text-xl font-bold tracking-tight font-display text-white">Saral Lab</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold leading-snug text-white mb-4">
              Simple, reliable software for your pathology lab.
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed mb-8 max-w-md">
              Register patients, manage in-house and rapid kit tests, track outsourced samples, print crisp A4 PDF reports, bill with discounts, and review daily collections from one clean workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-white/12 text-xs text-slate-200">
            <div className="flex items-start gap-2.5">
              <FileText className="w-4 h-4 text-[#7DD3FC] shrink-0 mt-0.5" />
              <span>A4 print & PDF reports with rapid kit details</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Users className="w-4 h-4 text-[#7DD3FC] shrink-0 mt-0.5" />
              <span>Secure Admin & Technician role access</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-5 p-8 md:p-10 flex flex-col justify-center bg-white">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-[#0F172A] mb-1.5">Staff Sign In</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with your authorized Google account to access lab records.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={onSignIn}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-lg bg-[#0F4C5C] hover:bg-[#0B3946] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer shadow-xs transition-colors"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'Signing in...' : 'Sign in with Google'}
          </button>

          <div className="mt-6 pt-5 border-t border-[#DCE3EC] flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#1D6FA5] shrink-0 mt-0.5" />
            <span>
              Patient reports and billing records are protected. New technicians require Admin approval before accessing data.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface PendingAccessProps {
  profile: StaffProfile;
  onSignOut: () => void;
  onRefresh: () => void;
  checking: boolean;
}

export function PendingAccessScreen({ profile, onSignOut, onRefresh, checking }: PendingAccessProps) {
  return (
    <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full bg-white border border-[#DCE3EC] rounded-xl p-8 text-center shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <div className="w-11 h-11 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto mb-4">
          <Clock className="w-5 h-5" />
        </div>
        <h1 className="text-xl font-semibold text-[#0F172A] mb-2">
          {profile.role === 'pending' ? 'Approval Pending' : 'Account Deactivated'}
        </h1>
        <p className="text-sm text-slate-600 mb-4 leading-relaxed">
          {profile.role === 'pending'
            ? 'Your account has been registered and is waiting for your Lab Admin to assign a Technician or Admin role.'
            : 'Your access has been temporarily deactivated. Please contact your Lab Admin.'}
        </p>
        <div className="p-3 bg-[#F4F7FA] border border-[#DCE3EC] rounded-lg text-xs text-slate-700 mb-6 break-all">
          Signed in as <span className="font-semibold text-[#0F172A]">{profile.email}</span>
        </div>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRefresh}
            disabled={checking}
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3946] disabled:opacity-60 cursor-pointer shadow-xs transition-colors"
          >
            {checking ? 'Checking...' : 'Check Status'}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-[#DCE3EC] bg-white text-slate-700 hover:bg-[#F4F7FA] cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
