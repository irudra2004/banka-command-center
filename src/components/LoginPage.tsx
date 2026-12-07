import React, { useState, useEffect } from 'react';
import {
  Shield,
  Lock,
  User as UserIcon,
  KeyRound,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Smartphone,
  Send,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { GovernmentEmblem } from './common/GovernmentEmblem';
import { useCommand } from '../context/CommandContext';

interface LoginPageProps {
  onBackToLanding: () => void;
  onSuccess: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onBackToLanding, onSuccess }) => {
  const {
    users,
    apiMode,
    loginWithCredentials,
    requestOtp,
    verifyOtp,
  } = useCommand();

  const [authTab, setAuthTab] = useState<'loginId' | 'otp'>('loginId');
  const [selectedUserId, setSelectedUserId] = useState<string>(users[0]?.id || 'USR-001');
  const [loginId, setLoginId] = useState<string>(users[0]?.employeeId || 'ADM-BNK-001');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showRoleDirectory, setShowRoleDirectory] = useState<boolean>(false);
  const [phone, setPhone] = useState<string>(users[0]?.phone || '');

  const [otpSessionId, setOtpSessionId] = useState<string | null>(null);
  const [otpMaskedPhone, setOtpMaskedPhone] = useState<string>('');
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState<string>('');

  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (users.length > 0 && !users.some(u => u.id === selectedUserId)) {
      setSelectedUserId(users[0].id);
      setLoginId(users[0].employeeId);
      if (users[0].phone) setPhone(users[0].phone);
    }
  }, [users, selectedUserId]);

  const handleUserSelect = (userId: string, useEmail = false) => {
    setSelectedUserId(userId);
    const u = users.find(user => user.id === userId);
    if (u) {
      setLoginId(useEmail ? u.email : u.employeeId);
      setPhone(u.phone || '');
      setOtpSessionId(null);
      setDevOtpPreview(null);
      setOtpCode('');
      setError(null);
    }
  };

  const handleLoginIdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      await loginWithCredentials(loginId, password);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await requestOtp(loginId, phone || undefined);
      setOtpSessionId(res.otpSessionId);
      setOtpMaskedPhone(res.maskedPhone);
      setDevOtpPreview(res.devOtp || null);
      if (res.devOtp) {
        setOtpCode(res.devOtp);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dispatch OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpSessionId) {
      await handleRequestOtp();
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      await verifyOtp(otpSessionId, otpCode, loginId);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-center items-center p-4 relative overflow-hidden font-sans">
      {/* Background Subtle Grid & Concentric Map Rings */}
      <div
        className="absolute inset-0 opacity-15 pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(#2563eb 1.5px, transparent 1.5px), radial-gradient(#1e3a8a 1px, #0b1329 1px)`,
          backgroundSize: '36px 36px',
          backgroundPosition: '0 0, 18px 18px',
        }}
      />

      {/* Top Back Link */}
      <button
        onClick={onBackToLanding}
        className="absolute top-6 left-6 text-xs text-slate-400 hover:text-white flex items-center gap-1.5 transition-colors z-20 bg-slate-800/80 px-3 py-1.5 rounded border border-slate-700"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Portal Overview
      </button>

      <div className="w-full max-w-md relative z-10 my-8">
        {/* Government Header Box */}
        <div className="text-center mb-6">
          <GovernmentEmblem size="xl" className="mx-auto mb-3" />
          <h2 className="text-xs uppercase tracking-widest text-amber-500 font-bold">
            Government of Bihar
          </h2>
          <h1 className="text-xl font-bold text-white tracking-tight">
            District Administration, Banka
          </h1>
          <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
            Real-Time Field Duty Monitoring, Supervision & Incident Response System
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-slate-950/95 border border-slate-700/80 rounded-xl shadow-2xl p-6 sm:p-8 backdrop-blur">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-white">Administrative Portal Access</h3>
              <p className="text-[11px] text-slate-400">JWT + Role-Based Access Enforced</p>
            </div>
            <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[10px] font-semibold">
              <Shield className="w-3 h-3" />
              <span>{apiMode === 'live' ? 'JWT AUTH LIVE' : 'DEMO RBAC'}</span>
            </div>
          </div>

          {/* Sign-In Method Toggle */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800 mb-4 text-xs">
            <button
              type="button"
              onClick={() => {
                setAuthTab('loginId');
                setError(null);
              }}
              className={`py-1.5 px-2 rounded font-semibold flex items-center justify-center gap-1.5 transition-all ${
                authTab === 'loginId'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Login ID Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('otp');
                setError(null);
              }}
              className={`py-1.5 px-2 rounded font-semibold flex items-center justify-center gap-1.5 transition-all ${
                authTab === 'otp'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>2FA OTP Sign In</span>
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded bg-red-950/80 border border-red-800 text-red-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {authTab === 'loginId' ? (
            <form onSubmit={handleLoginIdSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Login ID (Employee ID or Official Email)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                    <UserIcon className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={loginId}
                    onChange={e => setLoginId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="ADM-BNK-001 or dm-banka@bihar.gov.in"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Password / Passphrase
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-9 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-300"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={e => setRememberMe(e.target.checked)}
                    className="rounded bg-slate-900 border-slate-700 text-blue-600 focus:ring-0 focus:ring-offset-0"
                  />
                  <span>Remember console</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    alert(
                      'Once signed in, click your profile in the top-right corner and choose "Change Password". For forgotten passwords, contact NIC Banka (dio-banka@nic.in).'
                    )
                  }
                  className="text-blue-400 hover:text-blue-300 transition-colors"
                >
                  Forgot credentials?
                </button>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg shadow-md transition-all flex items-center justify-center gap-2 text-xs sm:text-sm disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                {isLoading ? 'Verifying Credentials...' : 'Sign In with Login ID'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleOtpVerifySubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Login ID (Employee ID or Official Email)
                </label>
                <input
                  type="text"
                  required
                  value={loginId}
                  onChange={e => setLoginId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  placeholder="ADM-BNK-001 or dm-banka@bihar.gov.in"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Registered Mobile Number (Optional Verification)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    placeholder="+91 94318 10001"
                  />
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={handleRequestOtp}
                    className="px-3 py-2 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-lg text-xs flex items-center gap-1.5 flex-shrink-0 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{otpSessionId ? 'Resend' : 'Send OTP'}</span>
                  </button>
                </div>
              </div>

              {otpSessionId && (
                <div className="space-y-3 p-3 rounded-lg bg-slate-900 border border-blue-800/60">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>OTP sent to {otpMaskedPhone}</span>
                    {devOtpPreview && (
                      <span className="font-mono font-bold text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded border border-emerald-800">
                        Dev OTP: {devOtpPreview}
                      </span>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Enter 6-Digit OTP
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={e => setOtpCode(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono tracking-widest text-center text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      placeholder="••••••"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg shadow-md transition-all flex items-center justify-center gap-2 text-xs sm:text-sm disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                {isLoading
                  ? 'Processing...'
                  : otpSessionId
                  ? 'Verify OTP & Sign In'
                  : 'Request 6-Digit OTP'}
              </button>
            </form>
          )}

          {/* Optional Authorized Login ID Directory */}
          <div className="mt-4 bg-slate-900/90 border border-slate-800 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRoleDirectory(prev => !prev)}
              className="w-full px-3 py-2 text-[11px] font-semibold text-slate-300 hover:text-white flex items-center justify-between"
            >
              <span>Authorized Login IDs (Select to Fill)</span>
              {showRoleDirectory ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>

            {showRoleDirectory && (
              <div className="px-3 pb-3 space-y-1.5 max-h-40 overflow-y-auto border-t border-slate-800 pt-2">
                {users.map(usr => (
                  <div
                    key={usr.id}
                    className={`p-2 rounded text-xs transition-all flex items-center justify-between gap-2 ${
                      selectedUserId === usr.id
                        ? 'bg-blue-600/25 border border-blue-500 text-white'
                        : 'bg-slate-800/60 hover:bg-slate-800 text-slate-300 border border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleUserSelect(usr.id, false)}
                      className="text-left truncate flex-1"
                    >
                      <p className="font-semibold text-[11px] flex items-center gap-1.5">
                        <span>{usr.name}</span>
                        {selectedUserId === usr.id && (
                          <CheckCircle2 className="w-3 h-3 text-blue-400 flex-shrink-0" />
                        )}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {usr.role} • {usr.employeeId} • {usr.email}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUserSelect(usr.id, true)}
                      className="text-[10px] px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 flex-shrink-0"
                      title="Fill Official Email as Login ID"
                    >
                      Use Email
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Security Notice Box */}
          <div className="mt-4 p-3 rounded bg-slate-900/80 border border-slate-800 text-[11px] text-slate-400 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-amber-400">
              <Shield className="w-3.5 h-3.5" />
              <span>Official Government Security Notice</span>
            </div>
            <p className="leading-tight">
              Access is restricted to authorized officers under the Information Technology Act, 2000. All logins, telemetry queries, and dispatch actions are logged with timestamp and IP address in the NIC Security Audit Ledger.
            </p>
          </div>
        </div>

        {/* Footer info */}
        <p className="text-center text-[11px] text-slate-500 mt-4">
          Banka District Command & Control System • NIC Bihar Technical Support
        </p>
      </div>
    </div>
  );
};
