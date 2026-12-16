import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AuthUser } from '../types/auth';
import {
  activeFirebaseConfig,
  auth,
  getRedirectResult,
  googleProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut
} from '../firebase';
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  ExternalLink,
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
  const [setupModeTab, setSetupModeTab] = useState<'setup' | 'google'>('setup');
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [username, setUsername] = useState<string>(needsSetup ? 'admin' : '');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>(initialError);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string>('');
  const [copiedHost, setCopiedHost] = useState<boolean>(false);
  const [offerRedirectFallback, setOfferRedirectFallback] = useState<boolean>(false);
  const [googleNotice, setGoogleNotice] = useState<GoogleStatusNotice | null>(null);
  const [googleAuthMode, setGoogleAuthMode] = useState<'oauth2' | 'firebase'>('firebase');
  const [serverRedirectUri, setServerRedirectUri] = useState<string>('');

  const popupRef = useRef<Window | null>(null);
  const popupPollRef = useRef<number | null>(null);
  const handoffHandledRef = useRef<boolean>(false);

  const stopPopupPolling = useCallback(() => {
    if (popupPollRef.current !== null) {
      window.clearInterval(popupPollRef.current);
      popupPollRef.current = null;
    }
  }, []);

  const handleGoogleApiResponse = useCallback(
    async (res: Response, rawText: string, endpointLabel: string) => {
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

      // Sign out client Firebase Auth when access is pending/rejected/locked or invalid
      await signOut(auth).catch(() => {});

      if (data?.status === 'pending' || data?.status === 'rejected' || data?.status === 'locked') {
        if (needsSetup) {
          setSetupModeTab('google');
        }
        setGoogleNotice({
          status: data.status,
          isNewRegistration: Boolean(data.isNewRegistration),
          message: data.error || 'Tài khoản chưa được phép truy cập hệ thống.',
          account: data.account
        });
        return;
      }

      if (!data && rawText.trim().startsWith('<')) {
        setError(
          `Máy chủ / Reverse Proxy trả về trang lỗi HTML (HTTP ${res.status}) tại ${endpointLabel}. Vui lòng kiểm tra cấu hình proxy cho đường dẫn /api/* và /auth/google/callback.`
        );
        return;
      }

      setError(
        data?.error ||
          `Đăng nhập bằng Google không thành công (HTTP ${res.status}).`
      );
    },
    [needsSetup, onAuthSuccess]
  );

  const exchangeGoogleIdToken = useCallback(
    async (idToken: string) => {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      });
      const rawText = await res.text();
      await handleGoogleApiResponse(res, rawText, '/api/auth/google');
    },
    [handleGoogleApiResponse]
  );

  const exchangeOAuthHandoff = useCallback(
    async (handoffCode: string) => {
      try {
        const res = await fetch('/api/auth/google/exchange-handoff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ handoffCode })
        });
        const rawText = await res.text();
        await handleGoogleApiResponse(res, rawText, '/api/auth/google/exchange-handoff');
      } catch {
        setError('Lỗi kết nối máy chủ khi hoàn tất xác thực Google OAuth.');
      } finally {
        setIsGoogleLoading(false);
      }
    },
    [handleGoogleApiResponse]
  );

  // Fetch server Google auth mode + handle ?oauth_handoff=... redirect completion
  useEffect(() => {
    let cancelled = false;

    fetch('/api/auth/status', { cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (cancelled || !data) return;
        if (data.googleAuthMode === 'oauth2' || data.googleAuthMode === 'firebase') {
          setGoogleAuthMode(data.googleAuthMode);
        }
        if (typeof data.googleOAuthRedirectUri === 'string') {
          setServerRedirectUri(data.googleOAuthRedirectUri);
        }
      })
      .catch(() => {
        // Fallback to Firebase mode metadata if status check temporarily fails
      });

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      const handoffCode = url.searchParams.get('oauth_handoff');
      if (handoffCode) {
        url.searchParams.delete('oauth_handoff');
        const cleanPath = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState({}, document.title, cleanPath || '/');
        setIsGoogleLoading(true);
        exchangeOAuthHandoff(handoffCode);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [exchangeOAuthHandoff]);

  // Listen for Google OAuth2 popup postMessage handoff (strict same-origin verification)
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (typeof window === 'undefined' || event.origin !== window.location.origin) {
        return;
      }
      const payload = event.data;
      if (!payload || payload.type !== 'GOOGLE_OAUTH_HANDOFF' || typeof payload.handoffCode !== 'string') {
        return;
      }
      handoffHandledRef.current = true;
      stopPopupPolling();
      if (popupRef.current && !popupRef.current.closed) {
        try {
          popupRef.current.close();
        } catch {
          // ignore
        }
      }
      popupRef.current = null;
      setIsGoogleLoading(true);
      exchangeOAuthHandoff(payload.handoffCode);
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPopupPolling();
    };
  }, [exchangeOAuthHandoff, stopPopupPolling]);

  // Complete Firebase Google redirect flow if user used the popup-blocked redirect fallback
  useEffect(() => {
    let cancelled = false;
    async function checkRedirectResult() {
      try {
        const result = await getRedirectResult(auth);
        if (!result || cancelled) return;
        setIsGoogleLoading(true);
        const idToken = await result.user.getIdToken();
        if (!cancelled) {
          await exchangeGoogleIdToken(idToken);
        }
      } catch (err: any) {
        if (!cancelled) {
          const code = typeof err?.code === 'string' ? err.code : '';
          if (code === 'auth/unauthorized-domain' && typeof window !== 'undefined') {
            setUnauthorizedHost(window.location.hostname);
          }
          if (code) {
            setError(`Không thể hoàn tất xác thực Google chuyển hướng (${code}).`);
          }
        }
      } finally {
        if (!cancelled) {
          setIsGoogleLoading(false);
        }
      }
    }
    checkRedirectResult();
    return () => {
      cancelled = true;
    };
  }, [exchangeGoogleIdToken]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setUnauthorizedHost('');
    setOfferRedirectFallback(false);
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
    setUnauthorizedHost('');
    setOfferRedirectFallback(false);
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

  const handleGoogleError = (err: any) => {
    console.error('[GoogleAuth] Error:', err);
    const code = typeof err?.code === 'string' ? err.code : '';
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
    const isInsecureHttp =
      typeof window !== 'undefined' &&
      window.location.protocol === 'http:' &&
      currentHost !== 'localhost' &&
      currentHost !== '127.0.0.1';

    if (code === 'auth/unauthorized-domain') {
      setUnauthorizedHost(currentHost);
      setError(
        `Tên miền "${currentHost}" chưa được cấp phép trong Firebase Authentication (Authorized domains).`
      );
    } else if (code === 'auth/operation-not-allowed') {
      setError(
        'Phương thức đăng nhập Google chưa được bật trong Firebase Authentication (Sign-in method → Google).'
      );
    } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      setError('Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất.');
    } else if (code === 'auth/popup-blocked') {
      setOfferRedirectFallback(true);
      setError(
        'Trình duyệt đã chặn cửa sổ popup đăng nhập Google. Bạn có thể cho phép popup hoặc dùng nút chuyển hướng bên dưới.'
      );
    } else if (
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/web-storage-unsupported'
    ) {
      setError(
        isInsecureHttp
          ? `Trình duyệt không hỗ trợ đăng nhập Google qua HTTP không mã hóa (${window.location.origin}). Vui lòng triển khai HTTPS cho máy chủ thật.`
          : 'Môi trường trình duyệt hiện tại đang chặn Web Storage hoặc cookie bên thứ ba cần thiết cho Google Sign-In.'
      );
    } else if (code === 'auth/network-request-failed') {
      setError(
        'Không thể kết nối tới máy chủ xác thực Google (kiểm tra tường lửa, DNS hoặc trình chặn nội dung chặn googleapis.com / accounts.google.com).'
      );
    } else {
      setError(
        code
          ? `Không thể xác thực tài khoản Google (${code}).${isInsecureHttp ? ' Lưu ý: máy chủ thật cần chạy HTTPS.' : ''} Vui lòng thử lại.`
          : 'Không thể xác thực tài khoản Google. Vui lòng thử lại.'
      );
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setUnauthorizedHost('');
    setOfferRedirectFallback(false);
    setGoogleNotice(null);

    const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
    const isRawIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(currentHost) && currentHost !== '127.0.0.1';
    const isInsecureHttp =
      typeof window !== 'undefined' &&
      window.location.protocol === 'http:' &&
      currentHost !== 'localhost' &&
      currentHost !== '127.0.0.1';

    if (googleAuthMode === 'oauth2') {
      if (isRawIp || isInsecureHttp) {
        setUnauthorizedHost(currentHost);
        setError(
          `Google OAuth 2.0 không cho phép truy cập qua ${isRawIp ? `địa chỉ IP trực tiếp (${currentHost})` : 'HTTP không mã hóa'}. Vui lòng gắn tên miền HTTPS (vd: https://skills.company.com) cho máy chủ thật.`
        );
        return;
      }

      setIsGoogleLoading(true);
      handoffHandledRef.current = false;
      stopPopupPolling();

      // Open popup synchronously inside click event before async fetch to avoid popup blockers
      const popup = window.open(
        'about:blank',
        'google_oauth_popup',
        'width=520,height=640,scrollbars=yes,resizable=yes'
      );

      if (!popup || popup.closed || typeof popup.closed === 'undefined') {
        try {
          const res = await fetch('/api/auth/google/url?mode=redirect', { cache: 'no-store' });
          const data = await res.json();
          if (!res.ok || !data?.url) {
            setError(data?.error || 'Không thể khởi tạo phiên đăng nhập Google OAuth.');
            setIsGoogleLoading(false);
            return;
          }
          window.location.assign(data.url);
        } catch {
          setError('Lỗi kết nối máy chủ khi tạo liên kết đăng nhập Google.');
          setIsGoogleLoading(false);
        }
        return;
      }

      popupRef.current = popup;
      try {
        const res = await fetch('/api/auth/google/url?mode=popup', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok || !data?.url) {
          popup.close();
          popupRef.current = null;
          setError(data?.error || 'Không thể khởi tạo phiên đăng nhập Google OAuth.');
          setIsGoogleLoading(false);
          return;
        }
        if (data.redirectUri) {
          setServerRedirectUri(data.redirectUri);
        }
        popup.location.href = data.url;
        popupPollRef.current = window.setInterval(() => {
          if (!popupRef.current || popupRef.current.closed) {
            stopPopupPolling();
            popupRef.current = null;
            if (!handoffHandledRef.current) {
              setIsGoogleLoading(false);
            }
          }
        }, 400);
      } catch {
        if (popupRef.current && !popupRef.current.closed) {
          popupRef.current.close();
        }
        popupRef.current = null;
        setError('Lỗi kết nối máy chủ khi tạo liên kết đăng nhập Google.');
        setIsGoogleLoading(false);
      }
      return;
    }

    // Fallback mode: Firebase Client Google Sign-In
    setIsGoogleLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      await exchangeGoogleIdToken(idToken);
    } catch (err: any) {
      handleGoogleError(err);
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleGoogleRedirectFallback = async () => {
    setError('');
    setOfferRedirectFallback(false);
    setIsGoogleLoading(true);
    if (googleAuthMode === 'oauth2') {
      try {
        const res = await fetch('/api/auth/google/url?mode=redirect', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok || !data?.url) {
          setError(data?.error || 'Không thể chuyển hướng tới Google OAuth.');
          setIsGoogleLoading(false);
          return;
        }
        window.location.assign(data.url);
      } catch {
        setError('Lỗi kết nối máy chủ khi chuyển hướng đăng nhập Google.');
        setIsGoogleLoading(false);
      }
      return;
    }
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err: any) {
      setIsGoogleLoading(false);
      handleGoogleError(err);
    }
  };

  const handleCopyValue = async (value: string) => {
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const busy = isSubmitting || isGoogleLoading;
  const isManagedStarterProject = activeFirebaseConfig.projectId.startsWith('gen-lang-client-');
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const effectiveRedirectUri = serverRedirectUri || (currentOrigin ? `${currentOrigin}/auth/google/callback` : '/auth/google/callback');
  const isRawIpHost = /^\d{1,3}(\.\d{1,3}){3}$/.test(unauthorizedHost) && unauthorizedHost !== '127.0.0.1';

  const renderGoogleNoticesAndErrors = () => (
    <>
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
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2.5">
          <p className="font-medium leading-relaxed">{error}</p>

          {unauthorizedHost && (
            <div className="p-2.5 rounded-lg bg-white border border-rose-200 space-y-2 text-[11px] text-slate-700">
              <p className="font-semibold text-slate-900">
                Cấu hình để Google Login hoạt động trên Production server:
              </p>
              <ol className="list-decimal pl-4 space-y-1.5">
                {isRawIpHost && (
                  <li>
                    Google không hỗ trợ IP trực tiếp (<code className="font-mono">{unauthorizedHost}</code>). Hãy trỏ một tên miền nội bộ hoặc tên miền thật chạy <strong>HTTPS</strong> (vd: <code className="font-mono">https://skills.company.com</code>) qua Nginx reverse proxy.
                  </li>
                )}
                <li>
                  {isManagedStarterProject
                    ? 'Firebase mặc định của AI Studio không cho phép thêm domain ngoài. Khuyến nghị dùng Google OAuth 2.0 trong Google Cloud Console (điền GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET vào .env):'
                    : 'Thêm Origin & Redirect URI vào Google Cloud Console (hoặc Authorized domains trong Firebase Console):'}
                  <div className="mt-1 space-y-1">
                    <div className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-slate-100 font-mono text-[10px] text-slate-900">
                      <span className="truncate">Origin: {currentOrigin || unauthorizedHost}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyValue(currentOrigin || unauthorizedHost)}
                        className="text-indigo-600 hover:text-indigo-800 shrink-0 cursor-pointer"
                        title="Sao chép Origin"
                      >
                        {copiedHost ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                    <div className="px-2 py-1 rounded bg-slate-100 font-mono text-[10px] text-slate-900 break-all">
                      Redirect URI: {effectiveRedirectUri}
                    </div>
                  </div>
                </li>
              </ol>
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:text-indigo-800 underline"
              >
                <span>Mở Google Cloud Console → Credentials</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          {offerRedirectFallback && (
            <button
              type="button"
              onClick={handleGoogleRedirectFallback}
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-700 bg-white border border-indigo-200 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
            >
              <span>Đăng nhập Google bằng chuyển hướng (Redirect)</span>
            </button>
          )}
        </div>
      )}
    </>
  );

  const renderGoogleButtonBlock = (helperNote: string) => (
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
      <p className="text-[11px] text-slate-500 text-center">{helperNote}</p>
    </div>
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
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setSetupModeTab('setup');
                    setError('');
                  }}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    setupModeTab === 'setup'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Khởi Tạo Admin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSetupModeTab('google');
                    setError('');
                  }}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    setupModeTab === 'google'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Đăng Ký Google
                </button>
              </div>

              {setupModeTab === 'setup' ? (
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

                  {renderGoogleNoticesAndErrors()}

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
                      disabled={busy}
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
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Đăng Ký Tài Khoản Google
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        Hệ thống chưa có Admin được thiết lập. Bạn vẫn có thể gửi yêu cầu đăng ký bằng Google trước; tài khoản sẽ được duyệt sau khi Admin khởi tạo xong.
                      </p>
                    </div>
                  </div>

                  {renderGoogleNoticesAndErrors()}

                  {renderGoogleButtonBlock(
                    'Đăng nhập Google lần đầu sẽ tự động tạo yêu cầu đăng ký để Admin duyệt & cấp quyền.'
                  )}
                </>
              )}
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

              {renderGoogleNoticesAndErrors()}

              {/* Google Sign-In & Auto-Registration */}
              {renderGoogleButtonBlock(
                'Đăng nhập Google lần đầu sẽ tự động tạo yêu cầu đăng ký để Admin duyệt & cấp quyền.'
              )}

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
