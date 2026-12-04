import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, MailCheck, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function GoogleSignInButton({ onCredential, classId = null }) {
  const containerRef = useRef(null);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId || !window.google?.accounts?.id || !containerRef.current) return;
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (response) => {
        if (response.credential) {
          onCredential(response.credential, classId);
        }
      },
    });
    window.google.accounts.id.renderButton(containerRef.current, {
      theme: 'outline',
      size: 'large',
      width: '100%',
      text: 'continue_with',
    });
  }, [clientId, onCredential, classId]);

  if (!clientId) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-center">
        <p className="text-xs font-medium text-slate-600">
          Google Sign-In activates automatically when <code className="text-[#3F22D3]">VITE_GOOGLE_CLIENT_ID</code> &{' '}
          <code className="text-[#3F22D3]">GOOGLE_CLIENT_ID</code> are configured.
        </p>
      </div>
    );
  }

  return <div ref={containerRef} className="w-full flex justify-center" />;
}

export function LoginPage() {
  const { login, googleLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [mfaStep, setMfaStep] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const mfa = mfaStep && totpCode.trim() ? { totpCode: totpCode.trim() } : undefined;
      const loggedUser = await login(email, password, mfa);
      toast.success(`Welcome back, ${loggedUser.fullName}!`);
      navigate(
        loggedUser.role === 'admin'
          ? '/admin'
          : loggedUser.needsOnboarding
            ? '/onboarding'
            : '/student'
      );
    } catch (err) {
      if (err.response?.data?.mfaRequired) {
        setMfaStep(true);
        setError('Enter the 6-digit authenticator code (or recovery code) to continue.');
      } else {
        setError(err.friendlyMessage);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async (credential) => {
    setError('');
    try {
      const loggedUser = await googleLogin(credential);
      toast.success(`Signed in as ${loggedUser.fullName}`);
      navigate(
        loggedUser.role === 'admin'
          ? '/admin'
          : loggedUser.needsOnboarding
            ? '/onboarding'
            : '/student'
      );
    } catch (err) {
      setError(err.friendlyMessage);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-6">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Vashisth Academy
        </Link>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-7 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <img src="/logo.jpg" alt="Vashisth Academy" className="w-11 h-11 rounded-xl border border-slate-200 object-contain p-0.5" />
            <div>
              <h1 className="font-display text-2xl font-extrabold text-slate-900">Sign In</h1>
              <p className="text-xs text-slate-500">Access your Vashisth Academy learning portal</p>
            </div>
          </div>

          <GoogleSignInButton onCredential={handleGoogle} />

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="px-3 text-xs font-medium text-slate-400">or sign in with email</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-semibold text-slate-700 mb-1">
                Email Address
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="username"
                spellCheck="false"
                enterKeyHint="next"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="login-password" className="block text-sm font-semibold text-slate-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-pressed={showPwd}
                  className="text-xs font-semibold text-[#3F22D3] inline-flex items-center gap-1"
                >
                  {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showPwd ? 'Hide password' : 'Show password'}
                </button>
              </div>
              <input
                id="login-password"
                name="password"
                type={showPwd ? 'text' : 'password'}
                required
                autoComplete="current-password"
                enterKeyHint="done"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
              />
            </div>

            {mfaStep && (
              <div>
                <label htmlFor="login-totp" className="block text-sm font-semibold text-slate-700 mb-1">
                  Two-Factor Authenticator Code
                </label>
                <input
                  id="login-totp"
                  name="totpCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full px-3.5 py-3 rounded-xl border border-indigo-300 bg-indigo-50/40 text-base sm:text-sm min-h-[48px] tracking-widest font-mono"
                />
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end text-xs">
              <Link to="/forgot-password" className="font-semibold text-slate-600 hover:text-slate-900">
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white font-semibold text-sm transition-colors disabled:opacity-60 min-h-[48px]"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-xs text-slate-600">
            New to Vashisth Academy?{' '}
            <Link to="/register" className="font-bold text-[#3F22D3] hover:underline">
              Create Student Account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

const FALLBACK_CLASSES = Array.from({ length: 12 }, (_, idx) => ({
  _id: String(idx + 1),
  number: idx + 1,
  name: `Class ${idx + 1}`,
  isFallback: true,
}));

export function RegisterPage() {
  const { register, googleLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedClassId = searchParams.get('classId') || '';

  const [classes, setClasses] = useState(FALLBACK_CLASSES);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    guardianName: '',
    guardianPhone: '',
    classId: preselectedClassId || '',
  });
  const [showPwd, setShowPwd] = useState(false);
  const [mfaStep, setMfaStep] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/public/classes')
      .then(({ data }) => {
        const list = data.classes || [];
        if (list.length > 0) {
          setClasses(list);
          setForm((prev) => {
            if (!prev.classId) return prev;
            const matchedById = list.find((c) => c._id === prev.classId);
            if (matchedById) return prev;
            const matchedByNum = list.find((c) => String(c.number) === String(prev.classId));
            return matchedByNum ? { ...prev, classId: matchedByNum._id } : prev;
          });
        }
      })
      .catch(() => {
        // Keep FALLBACK_CLASSES (Class 1–12) selectable even if API is waking up
      });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const isObjectId = /^[0-9a-fA-F]{24}$/.test(form.classId);
      const payload = {
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        phone: form.phone,
        guardianName: form.guardianName,
        guardianPhone: form.guardianPhone,
        ...(isObjectId ? { classId: form.classId } : { classNumber: Number(form.classId) || 12 }),
      };
      const created = await register(payload);
      toast.success(`Registered! Your Student ID is ${created.studentId}`);
      navigate('/student');
    } catch (err) {
      setError(err.friendlyMessage);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async (credential) => {
    setError('');
    try {
      const loggedUser = await googleLogin(credential, form.classId);
      toast.success(`Welcome to Vashisth Academy, ${loggedUser.fullName}!`);
      navigate(
        loggedUser.role === 'admin'
          ? '/admin'
          : loggedUser.needsOnboarding
            ? '/onboarding'
            : '/student'
      );
    } catch (err) {
      setError(err.friendlyMessage);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-6">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Vashisth Academy
        </Link>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-7 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <img src="/logo.jpg" alt="Vashisth Academy" className="w-11 h-11 rounded-xl border border-slate-200 object-contain p-0.5" />
            <div>
              <h1 className="font-display text-2xl font-extrabold text-slate-900">Student Registration</h1>
              <p className="text-xs text-slate-500">Student ID is generated automatically upon registration</p>
            </div>
          </div>

          <GoogleSignInButton onCredential={handleGoogle} classId={form.classId} />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-sm font-semibold text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="reg-name"
                name="fullName"
                type="text"
                required
                autoComplete="name"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Aarav Sharma"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-semibold text-slate-700 mb-1">
                Email Address
              </label>
              <input
                id="reg-email"
                name="email"
                type="email"
                required
                autoComplete="username"
                spellCheck="false"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="student@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-phone" className="block text-sm font-semibold text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
                />
              </div>

              <div>
                <label htmlFor="reg-class" className="block text-sm font-semibold text-slate-700 mb-1">
                  Class (1–12)
                </label>
                <select
                  id="reg-class"
                  name="classId"
                  required
                  value={form.classId}
                  onChange={(e) => setForm({ ...form, classId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px] bg-white"
                >
                  <option value="">Select Class (1–12)</option>
                  {classes.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-gname" className="block text-sm font-semibold text-slate-700 mb-1">
                  Guardian Name
                </label>
                <input
                  id="reg-gname"
                  name="guardianName"
                  type="text"
                  value={form.guardianName}
                  onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                  placeholder="Parent / Guardian Name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
                />
              </div>

              <div>
                <label htmlFor="reg-gphone" className="block text-sm font-semibold text-slate-700 mb-1">
                  Guardian Phone Number
                </label>
                <input
                  id="reg-gphone"
                  name="guardianPhone"
                  type="tel"
                  value={form.guardianPhone}
                  onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="reg-password" className="block text-sm font-semibold text-slate-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-pressed={showPwd}
                  className="text-xs font-semibold text-[#3F22D3] inline-flex items-center gap-1"
                >
                  {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showPwd ? 'Hide' : 'Show'}
                </button>
              </div>
              <input
                id="reg-password"
                name="password"
                type={showPwd ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
              />
              <p className="text-[11px] text-slate-500 mt-1">At least 8 characters including letters and numbers.</p>
            </div>

            {mfaStep && (
              <div>
                <label htmlFor="login-totp" className="block text-sm font-semibold text-slate-700 mb-1">
                  Two-Factor Authenticator Code
                </label>
                <input
                  id="login-totp"
                  name="totpCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full px-3.5 py-3 rounded-xl border border-indigo-300 bg-indigo-50/40 text-base sm:text-sm min-h-[48px] tracking-widest font-mono"
                />
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white font-semibold text-sm transition-colors disabled:opacity-60 min-h-[48px]"
            >
              {submitting ? 'Creating Student Account...' : 'Create Account'}
            </button>
          </form>

          <p className="text-center text-xs text-slate-600">
            Already registered?{' '}
            <Link to="/login" className="font-bold text-[#3F22D3] hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-lg space-y-5">
        <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-[#3F22D3] flex items-center justify-center">
          <KeyRound className="w-5 h-5" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Forgot Password</h1>
        {sent ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              If an account exists for <strong>{email}</strong>, password reset instructions have been sent.
            </p>
            <Link to="/login" className="inline-block text-sm font-semibold text-[#3F22D3] hover:underline">
              ← Return to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="forgot-email" className="block text-sm font-semibold text-slate-700 mb-1">
                Account Email
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm min-h-[48px]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#3F22D3] text-white font-semibold text-sm"
            >
              {loading ? 'Sending...' : 'Send Reset Link'}
            </button>
            <Link to="/login" className="block text-center text-xs font-semibold text-slate-500">
              Back to Sign In
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [token] = useState(() => searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (searchParams.get('token')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, newPassword });
      toast.success('Password reset successful! Sign in with your new password.');
      navigate('/login');
    } catch (err) {
      setError(err.friendlyMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-lg space-y-5">
        <ShieldCheck className="w-10 h-10 text-[#3F22D3]" />
        <h1 className="font-display text-2xl font-bold text-slate-900">Set New Password</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reset-pwd" className="block text-sm font-semibold text-slate-700 mb-1">
              New Password
            </label>
            <input
              id="reset-pwd"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm min-h-[48px]"
            />
          </div>
          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
          <button type="submit" disabled={loading} className="w-full py-3 rounded-xl bg-[#3F22D3] text-white font-semibold text-sm">
            {loading ? 'Resetting...' : 'Reset Password'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const [token] = useState(() => searchParams.get('token') || '');
  const [status, setStatus] = useState('verifying');

  useEffect(() => {
    if (searchParams.get('token')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    if (!token) {
      setStatus('invalid');
      return;
    }
    api
      .get(`/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then(() => setStatus('verified'))
      .catch(() => setStatus('invalid'));
  }, [token, searchParams]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-lg text-center space-y-4">
        <MailCheck className="w-12 h-12 mx-auto text-[#3F22D3]" />
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {status === 'verifying'
            ? 'Verifying Email...'
            : status === 'verified'
              ? 'Email Verified!'
              : 'Invalid Verification Link'}
        </h1>
        <Link to="/login" className="inline-block px-5 py-2.5 rounded-xl bg-[#3F22D3] text-white text-sm font-semibold">
          Go to Sign In
        </Link>
      </div>
    </div>
  );
}

export function StudentOnboardingPage() {
  const { user, completeOnboarding, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [classes, setClasses] = useState(FALLBACK_CLASSES);
  const [form, setForm] = useState(() => ({
    fullName: user?.fullName || '',
    classId: user?.classId?._id || user?.classId || '',
    phone: user?.phone || '',
    guardianName: '',
    guardianPhone: '',
    address: '',
  }));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/public/classes')
      .then(({ data }) => {
        const list = data.classes || [];
        if (list.length > 0) {
          setClasses(list);
          setForm((prev) => {
            if (!prev.classId) return prev;
            const byId = list.find((c) => c._id === prev.classId);
            if (byId) return prev;
            const byNum = list.find((c) => String(c.number) === String(prev.classId));
            return byNum ? { ...prev, classId: byNum._id } : prev;
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.classId) {
      setError('Please select your Class (1–12).');
      return;
    }
    setSubmitting(true);
    try {
      const isObjectId = /^[0-9a-fA-F]{24}$/.test(String(form.classId));
      const payload = {
        fullName: form.fullName,
        phone: form.phone,
        guardianName: form.guardianName,
        guardianPhone: form.guardianPhone,
        address: form.address,
        ...(isObjectId ? { classId: form.classId } : { classNumber: Number(form.classId) }),
      };
      await completeOnboarding(payload);
      toast.success('Student profile completed! Welcome to Vashisth Academy.');
      navigate('/student', { replace: true });
    } catch (err) {
      setError(err.friendlyMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-7 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img src="/logo.jpg" alt="Vashisth Academy" className="w-11 h-11 rounded-xl border border-slate-200 object-contain p-0.5" />
              <div>
                <h1 className="font-display text-xl font-extrabold text-slate-900">Complete Your Profile</h1>
                <p className="text-xs text-slate-500">
                  {user?.studentId ? `Student ID: ${user.studentId} • ` : ''}Select your class & guardian details
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Sign out
            </button>
          </div>

          <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 px-3.5 py-2.5 text-xs text-indigo-900">
            First-time setup for <strong>{user?.email}</strong>. Your class selection enrolls you in that class&apos;s subjects and can only be changed later by an administrator.
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="ob-name" className="block text-sm font-semibold text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="ob-name"
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ob-class" className="block text-sm font-semibold text-slate-700 mb-1">
                  Class (1–12) *
                </label>
                <select
                  id="ob-class"
                  required
                  value={form.classId}
                  onChange={(e) => setForm({ ...form, classId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px] bg-white"
                >
                  <option value="">Select Class (1–12)</option>
                  {classes.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ob-phone" className="block text-sm font-semibold text-slate-700 mb-1">
                  Phone Number *
                </label>
                <input
                  id="ob-phone"
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ob-gname" className="block text-sm font-semibold text-slate-700 mb-1">
                  Guardian Name *
                </label>
                <input
                  id="ob-gname"
                  type="text"
                  required
                  value={form.guardianName}
                  onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                  placeholder="Parent / Guardian Name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
                />
              </div>

              <div>
                <label htmlFor="ob-gphone" className="block text-sm font-semibold text-slate-700 mb-1">
                  Guardian Phone *
                </label>
                <input
                  id="ob-gphone"
                  type="tel"
                  required
                  value={form.guardianPhone}
                  onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ob-address" className="block text-sm font-semibold text-slate-700 mb-1">
                Address <span className="text-xs font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                id="ob-address"
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="City / Residential address"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm min-h-[48px]"
              />
            </div>

            {error && (
              <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white font-semibold text-sm transition-colors disabled:opacity-60 min-h-[48px]"
            >
              {submitting ? 'Saving Profile...' : 'Save & Continue to Portal'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
