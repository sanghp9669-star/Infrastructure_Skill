import React, { useState } from 'react';
import { AuthUser } from '../types/auth';
import { auth, googleProvider, signInWithPopup, signOut } from '../firebase';
import {
  AlertTriangle,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldAlert,
  ShieldCheck,
  User,
  UserPlus
} from 'lucide-react';

interface LoginPageProps {
  needsSetup: boolean;
  initialError?: string;
  onAuthSuccess: (token: string, user: AuthUser) => void;
}

interface GoogleStatusNotice {
  status: 'pending' | 'rejected' | 'locked';
  isNewRegistration?: boolean;
  message: string;
  account?: {
    fullName?: string;
    email?: string;
    username?: string;
    photoURL?: string;
    rejectionReason?: string;
  };
}

export const LoginPage: React.FC<LoginPageProps> = ({
  needsSetup,
  initialError = '',
  onAuthSuccess
}) => {
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [username, setUsername] = useState<string>(needsSetup ? 'admin' : '');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>(initialError);
  const [googleNotice, setGoogleNotice] = useState<GoogleStatusNotice | null>(null);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setGoogleNotice(null);

    const cleanFullName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim();

    if (cleanFullName.length < 2 || cleanFullName.length > 100) {
      setError('Họ và tên phải từ 2 đến 100 ký tự.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (!/^[a-zA-Z0-9._@-]{3,64}$/.test(cleanUsername)) {
      setError('Tên đăng nhập dài 3–64 ký tự (chữ, số hoặc . _ @ -).');
      return;
    }
    if (password.length < 8) {
      setError('Mật khẩu phải có ít nhất 8 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cleanFullName,
          email: cleanEmail,
          username: cleanUsername,
          password
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.token || !data.user) {
        setError(data?.error || 'Không thể khởi tạo tài khoản quản trị đầu tiên.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onAuthSuccess(data.token, data.user);
    } catch {
      setError('Lỗi kết nối máy chủ khi tạo tài khoản.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setGoogleNotice(null);

    const cleanIdentifier = username.trim();
    if (!cleanIdentifier || !password) {
      setError('Vui lòng nhập đầy đủ tên đăng nhập (hoặc email) và mật khẩu.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanIdentifier,
          password
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.token || !data.user) {
        setError(data?.error || 'Tên đăng nhập hoặc mật khẩu không chính xác.');
        return;
      }
      setPassword('');
      onAuthSuccess(data.token, data.user);
    } catch {
      setError('Lỗi kết nối máy chủ khi đăng nhập.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleNotice(null);
    setIsGoogleLoading(true);

    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();

      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      });

      const rawText = await res.text();
      let data: any = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (res.ok && data?.success && data?.token && data?.user) {
        onAuthSuccess(data.token, data.user);
        return;
      }

      // Sign out client Firebase Auth when access is pending/rejected/locked
      await signOut(auth).catch(() => {});

      if (data?.status === 'pending' || data?.status === 'rejected' || data?.status === 'locked') {
        setGoogleNotice({
          status: data.status,
          isNewRegistration: Boolean(data.isNewRegistration),
          message: data.error || 'Tài khoản chưa được phép truy cập hệ thống.',
          account: data.account
        });
        return;
      }

      setError(
        data?.error ||
          `Đăng nhập bằng Google không thành công (HTTP ${res.status}).`
      );
    } catch (err: any) {
      console.error('[GoogleAuth] Error:', err);
      const code = typeof err?.code === 'string' ? err.code : '';
      const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

      if (code === 'auth/unauthorized-domain') {
        setError(
          `Tên miền "${currentHost}" chưa được cấp phép trong Firebase Authentication (Authorized domains). Vui lòng thêm "${currentHost}" vào Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setError(
          'Phương thức đăng nhập Google chưa được bật trong Firebase Authentication (Sign-in method → Google).'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất.');
      } else if (code === 'auth/popup-blocked') {
        setError('Trình duyệt đã chặn cửa sổ đăng nhập Google. Vui lòng cho phép popup và thử lại.');
      } else if (code === 'auth/network-request-failed') {
        setError(
          'Không thể kết nối tới máy chủ xác thực Google (kiểm tra tường lửa, DNS hoặc trình chặn nội dung).'
        );
      } else {
        setError(
          code
            ? `Không thể xác thực tài khoản Google (${code}). Vui lòng thử lại.`
            : 'Không thể xác thực tài khoản Google. Vui lòng thử lại.'
        );
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const busy = isSubmitting || isGoogleLoading;

  return (
    <div className="min-h-screen flex flex-col justify-center bg-slate-50 text-slate-900 font-sans px-4 py-10">
      <div className="w-full max-w-md mx-auto space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <img
            src="/assets/aistudio/vidaco_logo_ceade89e.png"
            alt="VIDACO Logo"
            className="h-11 w-auto mx-auto object-contain"
          />
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
              Viendat Infrastructure Skill Matrix
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Hệ thống quản lý & đánh giá năng lực kỹ thuật nội bộ
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-7 space-y-5">
          {needsSetup ? (
            <>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Khởi Tạo Tài Khoản Quản Trị Đầu Tiên
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Tạo tài khoản Super Admin (Cấp 4) để bắt đầu sử dụng web, tạo người dùng và phê duyệt tài khoản Google tại <strong>/admin</strong>.
                  </p>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {error}
                </div>
              )}

              <form onSubmit={handleSetupSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label htmlFor="setup-fullname" className="block text-xs font-bold text-slate-700">
                    Họ và tên
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="setup-fullname"
                      type="text"
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      placeholder="vd: Nguyễn Văn A"
                      required
                      className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="setup-email" className="block text-xs font-bold text-slate-700">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="setup-email"
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="vd: admin@viendat.com"
                      required
                      className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="setup-username" className="block text-xs font-bold text-slate-700">
                    Tên đăng nhập (Username)
                  </label>
                  <input
                    id="setup-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="vd: admin"
                    required
                    className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="setup-password" className="block text-xs font-bold text-slate-700">
                    Mật khẩu (tối thiểu 8 ký tự)
                  </label>
                  <div className="relative">
                    <input
                      id="setup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu..."
                      required
                      minLength={8}
                      className="w-full pl-3.5 pr-9 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(prev => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                      aria-label="Hiện hoặc ẩn mật khẩu"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="setup-confirm" className="block text-xs font-bold text-slate-700">
                    Xác nhận mật khẩu
                  </label>
                  <input
                    id="setup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu..."
                    required
                    minLength={8}
                    className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer mt-2"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  <span>{isSubmitting ? 'Đang khởi tạo...' : 'Tạo Tài Khoản & Đăng Nhập'}</span>
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Đăng Nhập Hệ Thống</h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Đăng nhập bằng tài khoản được cấp hoặc đăng ký nhanh bằng tài khoản Google (chờ Admin phê duyệt).
                  </p>
                </div>
              </div>

              {googleNotice && (
                <div
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    googleNotice.status === 'pending'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {googleNotice.status === 'pending' ? (
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : googleNotice.status === 'rejected' ? (
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-extrabold">
                        {googleNotice.status === 'pending'
                          ? googleNotice.isNewRegistration
                            ? 'Đã Đăng Ký Tài Khoản — Chờ Admin Phê Duyệt'
                            : 'Tài Khoản Đang Chờ Admin Phê Duyệt'
                          : googleNotice.status === 'rejected'
                            ? 'Tài Khoản Đã Bị Từ Chối'
                            : 'Tài Khoản Đang Bị Tạm Khóa'}
                      </div>
                      <p className="text-[11px] leading-relaxed opacity-90">{googleNotice.message}</p>
                    </div>
                  </div>

                  {googleNotice.account && (
                    <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white/80 border border-black/10">
                      {googleNotice.account.photoURL ? (
                        <img
                          src={googleNotice.account.photoURL}
                          alt={googleNotice.account.fullName || 'Google Avatar'}
                          className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                          <User className="w-4 h-4 text-slate-500" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {googleNotice.account.fullName}
                        </div>
                        <div className="text-[11px] text-slate-600 truncate">
                          {googleNotice.account.email}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {error}
                </div>
              )}

              {/* Google Sign-In & Auto-Registration */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-xs font-bold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 hover:border-slate-400 disabled:opacity-60 rounded-xl shadow-2xs transition-all cursor-pointer"
                >
                  {isGoogleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.49 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.14H1.03v3.14C3.04 21.14 7.21 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.03 14.01c-.25-.73-.39-1.51-.39-2.31 0-.8.14-1.58.39-2.31V6.25H1.03C.37 7.57 0 9.04 0 11.7s.37 4.13 1.03 5.45l4-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.86 1.03 6.25l4 3.14c.98-2.95 3.73-4.64 6.97-4.64Z"
                      />
                    </svg>
                  )}
                  <span>
                    {isGoogleLoading ? 'Đang xác thực Google...' : 'Đăng nhập / Đăng ký với Google'}
                  </span>
                </button>
                <p className="text-[11px] text-slate-500 text-center">
                  Đăng nhập Google lần đầu sẽ tự động tạo yêu cầu đăng ký để Admin duyệt & cấp quyền.
                </p>
              </div>

              <div className="relative flex items-center py-1">
                <div className="grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Hoặc tài khoản nội bộ
                </span>
                <div className="grow border-t border-slate-200" />
              </div>

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="login-username" className="block text-xs font-bold text-slate-700">
                    Tên đăng nhập hoặc Email
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={e => setUsername(e.target.value)}
                      placeholder="Nhập username hoặc email..."
                      required
                      disabled={busy}
                      className="w-full pl-9 pr-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-password" className="block text-xs font-bold text-slate-700">
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu..."
                      required
                      disabled={busy}
                      className="w-full pl-9 pr-9 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(prev => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                      aria-label="Hiện hoặc ẩn mật khẩu"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                  <span>{isSubmitting ? 'Đang xác thực...' : 'Đăng Nhập'}</span>
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-400">
          Viendat Technology & Systems Integration · Bảo mật phân quyền nhiều cấp độ
        </p>
      </div>
    </div>
  );
};
