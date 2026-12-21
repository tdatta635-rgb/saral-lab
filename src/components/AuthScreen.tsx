import { LogIn, LogOut, ShieldCheck, FlaskConical, FileText, Users, Clock } from 'lucide-react';
import type { StaffProfile } from '../types';

interface AuthScreenProps {
  onSignIn: () => void;
  loading: boolean;
  error: string;
}

export function AuthScreen({ onSignIn, loading, error }: AuthScreenProps) {
  return (
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-6">
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-xl overflow-hidden grid md:grid-cols-12">
        <div className="md:col-span-7 p-8 md:p-10 bg-slate-900 text-slate-50 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5 mb-8">
              <div className="w-9 h-9 rounded-lg bg-teal-600 flex items-center justify-center text-white">
                <FlaskConical className="w-5 h-5" />
              </div>
              <span className="text-xl font-bold tracking-tight font-display">Saral Lab</span>
            </div>

            <h1 className="text-3xl font-semibold leading-snug text-white mb-4">
              Simple, reliable software for your pathology lab.
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed mb-8 max-w-md">
              Register patients, manage in-house and rapid kit tests, track outsourced samples, print crisp A4 PDF reports, bill with discounts, and review daily collections from one clean workspace.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-6 border-t border-slate-800 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <FileText className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <span>A4 print & PDF reports with rapid kit details</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Users className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <span>Secure Admin & Technician role access</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-5 p-8 md:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-slate-900 mb-1.5">Staff Sign In</h2>
            <p className="text-sm text-slate-600">
              Sign in with your authorized Google account to access lab records.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={onSignIn}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'Signing in...' : 'Sign in with Google'}
          </button>

          <div className="mt-6 pt-5 border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-500 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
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
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
        <div className="w-11 h-11 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-4">
          <Clock className="w-5 h-5" />
        </div>
        <h1 className="text-xl font-semibold text-slate-900 mb-2">
          {profile.role === 'pending' ? 'Approval Pending' : 'Account Deactivated'}
        </h1>
        <p className="text-sm text-slate-600 mb-4 leading-relaxed">
          {profile.role === 'pending'
            ? 'Your account has been registered and is waiting for your Lab Admin to assign a Technician or Admin role.'
            : 'Your access has been temporarily deactivated. Please contact your Lab Admin.'}
        </p>
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 mb-6 break-all">
          Signed in as <span className="font-medium text-slate-900">{profile.email}</span>
        </div>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRefresh}
            disabled={checking}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
          >
            {checking ? 'Checking...' : 'Check Status'}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
