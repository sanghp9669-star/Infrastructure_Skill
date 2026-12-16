import React, { useState } from 'react';
import { AuthUser } from '../types/auth';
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

interface LocalAccountNotice {
  status: 'pending' | 'rejected' | 'locked';
  isNewRegistration?: boolean;
  message: string;
  account?: {
    fullName?: string;
    email?: string;
    username?: string;
    rejectionReason?: string;
  };
}

export const LoginPage: React.FC<LoginPageProps> = ({
  needsSetup,
  initialError = '',
  onAuthSuccess
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [username, setUsername] = useState<string>(needsSetup ? 'admin' : '');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>(initialError);
  const [accountNotice, setAccountNotice] = useState<LocalAccountNotice | null>(null);

  const switchTab = (nextTab: 'login' | 'register') => {
    setAuthTab(nextTab);
    setError('');
    setAccountNotice(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setAccountNotice(null);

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
    setAccountNotice(null);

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
      if (res.ok && data.success && data.token && data.user) {
        setPassword('');
        onAuthSuccess(data.token, data.user);
        return;
      }

      if (data?.status === 'pending' || data?.status === 'rejected' || data?.status === 'locked') {
        setAccountNotice({
          status: data.status,
          message: data.error || 'Tài khoản chưa được phép truy cập hệ thống.',
          account: data.account
        });
        return;
      }

      setError(data?.error || 'Tên đăng nhập hoặc mật khẩu không chính xác.');
    } catch {
      setError('Lỗi kết nối máy chủ khi đăng nhập.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setAccountNotice(null);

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
    if (password.length < 8 || password.length > 128) {
      setError('Mật khẩu phải từ 8 đến 128 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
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
      if (!res.ok || !data.success) {
        setError(data?.error || 'Không thể đăng ký tài khoản mới.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      setFullName('');
      setEmail('');
      setAccountNotice({
        status: 'pending',
        isNewRegistration: true,
        message:
          data.message ||
          'Đăng ký tài khoản thành công! Tài khoản mới đang chờ Admin phê duyệt và cấp quyền.',
        account: data.account
      });
    } catch {
      setError('Lỗi kết nối máy chủ khi đăng ký tài khoản.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderNoticesAndErrors = () => (
    <>
      {accountNotice && (
        <div
          className={`p-4 rounded-xl border space-y-2.5 ${
            accountNotice.status === 'pending'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {accountNotice.status === 'pending' ? (
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            ) : accountNotice.status === 'rejected' ? (
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-extrabold">
                {accountNotice.status === 'pending'
                  ? accountNotice.isNewRegistration
                    ? 'Đã Đăng Ký Tài Khoản — Chờ Admin Phê Duyệt'
                    : 'Tài Khoản Đang Chờ Admin Phê Duyệt'
                  : accountNotice.status === 'rejected'
                    ? 'Tài Khoản Đã Bị Từ Chối'
                    : 'Tài Khoản Đang Bị Tạm Khóa'}
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">{accountNotice.message}</p>
            </div>
          </div>

          {accountNotice.account && (
            <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white/80 border border-black/10">
              <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-slate-500" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 truncate">
                  {accountNotice.account.fullName}
                </div>
                <div className="text-[11px] text-slate-600 truncate">
                  {accountNotice.account.email}
                  {accountNotice.account.username ? ` · @${accountNotice.account.username}` : ''}
                </div>
              </div>
            </div>
          )}

          {accountNotice.isNewRegistration && (
            <button
              type="button"
              onClick={() => switchTab('login')}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100/60 rounded-lg transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Quay lại trang Đăng Nhập</span>
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          <p className="font-medium leading-relaxed">{error}</p>
        </div>
      )}
    </>
  );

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
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Khởi Tạo Tài Khoản Quản Trị Đầu Tiên
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Tạo tài khoản Super Admin (Cấp 4) để bắt đầu sử dụng hệ thống, quản lý người dùng và phê duyệt tài khoản mới tại <strong>/admin</strong>.
                  </p>
                </div>
              </div>

              {renderNoticesAndErrors()}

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
                      disabled={isSubmitting}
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
                      disabled={isSubmitting}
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
                    disabled={isSubmitting}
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
                      disabled={isSubmitting}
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
                    disabled={isSubmitting}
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
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    authTab === 'login'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Đăng Nhập
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    authTab === 'register'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Đăng Ký Tài Khoản
                </button>
              </div>

              {authTab === 'login' ? (
                <>
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Đăng Nhập Hệ Thống</h2>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        Sử dụng tài khoản nội bộ đã được cấp hoặc đã được Admin phê duyệt.
                      </p>
                    </div>
                  </div>

                  {renderNoticesAndErrors()}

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
                          disabled={isSubmitting}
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
                          disabled={isSubmitting}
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
                      disabled={isSubmitting}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
                    >
                      {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                      <span>{isSubmitting ? 'Đang xác thực...' : 'Đăng Nhập'}</span>
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0">
                      <UserPlus className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Đăng Ký Tài Khoản Mới</h2>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        Tài khoản đăng ký mới sẽ ở trạng thái <strong>Chờ duyệt</strong> cho đến khi Admin phê duyệt và cấp quyền.
                      </p>
                    </div>
                  </div>

                  {renderNoticesAndErrors()}

                  <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                    <div className="space-y-1">
                      <label htmlFor="register-fullname" className="block text-xs font-bold text-slate-700">
                        Họ và tên
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="register-fullname"
                          type="text"
                          value={fullName}
                          onChange={e => setFullName(e.target.value)}
                          placeholder="vd: Nguyễn Văn B"
                          required
                          disabled={isSubmitting}
                          className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="register-email" className="block text-xs font-bold text-slate-700">
                        Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="register-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={e => setEmail(e.target.value)}
                          placeholder="vd: user@viendat.com"
                          required
                          disabled={isSubmitting}
                          className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="register-username" className="block text-xs font-bold text-slate-700">
                        Tên đăng nhập (Username)
                      </label>
                      <input
                        id="register-username"
                        type="text"
                        autoComplete="username"
                        value={username}
                        onChange={e => setUsername(e.target.value)}
                        placeholder="vd: nguyenvanb"
                        required
                        disabled={isSubmitting}
                        className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="register-password" className="block text-xs font-bold text-slate-700">
                        Mật khẩu (tối thiểu 8 ký tự)
                      </label>
                      <div className="relative">
                        <input
                          id="register-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          placeholder="Nhập mật khẩu..."
                          required
                          minLength={8}
                          disabled={isSubmitting}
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
                      <label htmlFor="register-confirm" className="block text-xs font-bold text-slate-700">
                        Xác nhận mật khẩu
                      </label>
                      <input
                        id="register-confirm"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        placeholder="Nhập lại mật khẩu..."
                        required
                        minLength={8}
                        disabled={isSubmitting}
                        className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer mt-2"
                    >
                      {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                      <span>{isSubmitting ? 'Đang gửi đăng ký...' : 'Đăng Ký Tài Khoản'}</span>
                    </button>
                  </form>
                </>
              )}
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
