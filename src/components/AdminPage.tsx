import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ALL_ROLES,
  AuthUser,
  canAccessAdminPanel,
  canAssignRole,
  canDeleteAccessLogs,
  canModifyUser,
  ROLE_HIERARCHY,
  UserRole
} from '../types/auth';
import {
  AccessLogEntry,
  deleteLocalAdminAccessLog,
  DeviceCategory,
  exportAccessLogsToCSV,
  fetchLocalAdminAccessLogs
} from '../utils/accessLogger';
import {
  Activity,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Monitor,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  Unlock,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle
} from 'lucide-react';

interface AdminPageProps {
  authToken: string;
  currentUser: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onAuthRefreshed?: (token: string, user: AuthUser) => void;
  onNavigateHome: () => void;
  onLogout: () => void;
  onSessionExpired: () => void;
}

type AdminTab = 'users' | 'logs';

const PAGE_SIZE = 50;

export const AdminPage: React.FC<AdminPageProps> = ({
  authToken,
  currentUser,
  onAuthRefreshed,
  onNavigateHome,
  onLogout,
  onSessionExpired
}) => {
  const hasAdminAccess = canAccessAdminPanel(currentUser.role);
  const isSuperAdmin = canDeleteAccessLogs(currentUser.role);

  const [activeAdminTab, setActiveAdminTab] = useState<AdminTab>('users');

  // Change personal password state
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState<boolean>(false);
  const [currentPwd, setCurrentPwd] = useState<string>('');
  const [newPwd, setNewPwd] = useState<string>('');
  const [confirmNewPwd, setConfirmNewPwd] = useState<string>('');
  const [isChangingPwd, setIsChangingPwd] = useState<boolean>(false);
  const [pwdFeedback, setPwdFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // User Management state
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState<boolean>(false);
  const [userSearch, setUserSearch] = useState<string>('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | UserRole>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'locked'>('all');
  const [pendingRoleSelections, setPendingRoleSelections] = useState<Record<string, UserRole>>({});
  const [userActionFeedback, setUserActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Create User Form state
  const [isCreateUserOpen, setIsCreateUserOpen] = useState<boolean>(true);
  const [newFullName, setNewFullName] = useState<string>('');
  const [newEmail, setNewEmail] = useState<string>('');
  const [newUsername, setNewUsername] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [newRole, setNewRole] = useState<UserRole>('viewer');
  const [isCreatingUser, setIsCreatingUser] = useState<boolean>(false);

  // Inline user editing states (reset password / delete confirm)
  const [resetPwdUserId, setResetPwdUserId] = useState<string | null>(null);
  const [resetPwdValue, setResetPwdValue] = useState<string>('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Access logs state
  const [logs, setLogs] = useState<AccessLogEntry[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [uniqueIpCount, setUniqueIpCount] = useState<number>(0);
  const [availablePaths, setAvailablePaths] = useState<string[]>([]);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [isLoadingLogs, setIsLoadingLogs] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pathFilter, setPathFilter] = useState<string>('all');
  const [deviceFilter, setDeviceFilter] = useState<'all' | DeviceCategory>('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);

  // Fetch local users
  const loadUsers = useCallback(async () => {
    if (!hasAdminAccess) return;
    setIsLoadingUsers(true);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: 'no-store'
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.users)) {
        setUsers(data.users);
      } else {
        setUserActionFeedback({
          type: 'error',
          message: data?.error || 'Không thể tải danh sách người dùng.'
        });
      }
    } catch {
      setUserActionFeedback({ type: 'error', message: 'Lỗi kết nối khi tải danh sách người dùng.' });
    } finally {
      setIsLoadingUsers(false);
    }
  }, [authToken, hasAdminAccess, onSessionExpired]);

  // Fetch access logs
  const loadInitialLogs = useCallback(async () => {
    if (!hasAdminAccess) return;
    setIsLoadingLogs(true);
    setLoadError('');
    try {
      const page = await fetchLocalAdminAccessLogs(authToken, {
        limit: PAGE_SIZE,
        offset: 0,
        search: searchQuery,
        path: pathFilter,
        device: deviceFilter
      });
      setLogs(page.logs);
      setTotalCount(page.totalCount);
      setUniqueIpCount(page.uniqueIpCount);
      setAvailablePaths(page.availablePaths);
      setHasMore(page.hasMore);
    } catch (err: any) {
      if (err?.status === 401) {
        onSessionExpired();
      } else {
        setLoadError(err?.message || 'Không thể tải lịch sử truy cập.');
      }
    } finally {
      setIsLoadingLogs(false);
    }
  }, [authToken, hasAdminAccess, searchQuery, pathFilter, deviceFilter, onSessionExpired]);

  useEffect(() => {
    if (hasAdminAccess) {
      loadUsers();
      loadInitialLogs();
    }
  }, [hasAdminAccess, loadUsers, loadInitialLogs]);

  const handleLoadMoreLogs = async () => {
    if (!hasMore || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const page = await fetchLocalAdminAccessLogs(authToken, {
        limit: PAGE_SIZE,
        offset: logs.length,
        search: searchQuery,
        path: pathFilter,
        device: deviceFilter
      });
      setLogs(prev => {
        const seen = new Set(prev.map(p => p.id));
        const merged = [...prev];
        page.logs.forEach(item => {
          if (!seen.has(item.id)) merged.push(item);
        });
        return merged;
      });
      setTotalCount(page.totalCount);
      setUniqueIpCount(page.uniqueIpCount);
      setAvailablePaths(page.availablePaths);
      setHasMore(page.hasMore);
    } catch (err: any) {
      if (err?.status === 401) {
        onSessionExpired();
      } else {
        setLoadError(err?.message || 'Lỗi khi tải thêm dữ liệu.');
      }
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserActionFeedback(null);

    const cleanFullName = newFullName.trim();
    const cleanEmail = newEmail.trim().toLowerCase();
    const cleanUsername = newUsername.trim();

    if (cleanFullName.length < 2 || cleanFullName.length > 100) {
      setUserActionFeedback({ type: 'error', message: 'Họ và tên phải từ 2 đến 100 ký tự.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setUserActionFeedback({ type: 'error', message: 'Địa chỉ email không hợp lệ.' });
      return;
    }
    if (!/^[a-zA-Z0-9._@-]{3,64}$/.test(cleanUsername)) {
      setUserActionFeedback({
        type: 'error',
        message: 'Username dài 3–64 ký tự (chữ, số hoặc . _ @ -).'
      });
      return;
    }
    if (newPassword.length < 8) {
      setUserActionFeedback({ type: 'error', message: 'Mật khẩu phải có ít nhất 8 ký tự.' });
      return;
    }

    setIsCreatingUser(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          fullName: cleanFullName,
          email: cleanEmail,
          username: cleanUsername,
          password: newPassword,
          role: newRole
        })
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success || !data.user) {
        setUserActionFeedback({
          type: 'error',
          message: data?.error || 'Không thể tạo tài khoản người dùng.'
        });
        return;
      }
      setUsers(prev => [data.user, ...prev]);
      setNewFullName('');
      setNewEmail('');
      setNewUsername('');
      setNewPassword('');
      setNewRole('viewer');
      setUserActionFeedback({
        type: 'success',
        message: `Đã tạo user "${data.user.fullName}" (@${data.user.username}) với quyền ${ROLE_HIERARCHY[data.user.role as UserRole].shortLabel}.`
      });
    } catch {
      setUserActionFeedback({ type: 'error', message: 'Lỗi kết nối khi tạo tài khoản.' });
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleUpdateUserRole = async (targetUser: AuthUser, nextRole: UserRole) => {
    if (targetUser.role === nextRole) return;
    setUserActionFeedback(null);
    setBusyUserId(targetUser.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(targetUser.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ role: nextRole })
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        setUserActionFeedback({
          type: 'error',
          message: data?.error || 'Không thể cập nhật cấp độ quyền.'
        });
        return;
      }
      setUsers(prev => prev.map(u => (u.id === targetUser.id ? data.user : u)));
      setUserActionFeedback({
        type: 'success',
        message: `Đã cập nhật phân quyền cho @${targetUser.username} thành ${ROLE_HIERARCHY[nextRole].shortLabel}.`
      });
    } catch {
      setUserActionFeedback({ type: 'error', message: 'Lỗi kết nối khi cập nhật phân quyền.' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleApprovalAction = async (
    targetUser: AuthUser,
    nextStatus: 'approved' | 'rejected',
    assignedRole?: UserRole
  ) => {
    setUserActionFeedback(null);
    setBusyUserId(targetUser.id);
    try {
      const payload: Record<string, unknown> = { status: nextStatus };
      if (nextStatus === 'approved') {
        payload.role = assignedRole || targetUser.role || 'viewer';
        payload.isActive = true;
      }

      const res = await fetch(`/api/admin/users/${encodeURIComponent(targetUser.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify(payload)
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        setUserActionFeedback({
          type: 'error',
          message: data?.error || 'Không thể cập nhật trạng thái phê duyệt.'
        });
        return;
      }
      setUsers(prev => prev.map(u => (u.id === targetUser.id ? data.user : u)));
      setUserActionFeedback({
        type: 'success',
        message:
          nextStatus === 'approved'
            ? `Đã phê duyệt tài khoản ${targetUser.email} với quyền ${ROLE_HIERARCHY[data.user.role as UserRole].shortLabel}.`
            : `Đã từ chối yêu cầu đăng ký của ${targetUser.email}.`
      });
    } catch {
      setUserActionFeedback({ type: 'error', message: 'Lỗi kết nối khi xử lý phê duyệt.' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleUserActive = async (targetUser: AuthUser) => {
    setUserActionFeedback(null);
    setBusyUserId(targetUser.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(targetUser.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ isActive: !targetUser.isActive })
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        setUserActionFeedback({
          type: 'error',
          message: data?.error || 'Không thể thay đổi trạng thái tài khoản.'
        });
        return;
      }
      setUsers(prev => prev.map(u => (u.id === targetUser.id ? data.user : u)));
      setUserActionFeedback({
        type: 'success',
        message: data.user.isActive
          ? `Đã mở khóa tài khoản @${targetUser.username}.`
          : `Đã khóa tài khoản @${targetUser.username}.`
      });
    } catch {
      setUserActionFeedback({ type: 'error', message: 'Lỗi kết nối khi cập nhật trạng thái.' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleResetUserPassword = async (targetUser: AuthUser) => {
    if (resetPwdValue.length < 8) {
      setUserActionFeedback({ type: 'error', message: 'Mật khẩu mới phải từ 8 ký tự trở lên.' });
      return;
    }
    setUserActionFeedback(null);
    setBusyUserId(targetUser.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(targetUser.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ newPassword: resetPwdValue })
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        setUserActionFeedback({
          type: 'error',
          message: data?.error || 'Không thể đặt lại mật khẩu.'
        });
        return;
      }
      setResetPwdUserId(null);
      setResetPwdValue('');
      setUserActionFeedback({
        type: 'success',
        message: `Đã đặt lại mật khẩu cho @${targetUser.username}.`
      });
    } catch {
      setUserActionFeedback({ type: 'error', message: 'Lỗi kết nối khi đặt lại mật khẩu.' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (targetUser: AuthUser) => {
    setUserActionFeedback(null);
    setBusyUserId(targetUser.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(targetUser.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        setUserActionFeedback({
          type: 'error',
          message: data?.error || 'Không thể xóa người dùng.'
        });
        return;
      }
      setUsers(prev => prev.filter(u => u.id !== targetUser.id));
      setConfirmDeleteUserId(null);
      setUserActionFeedback({
        type: 'success',
        message: `Đã xóa tài khoản @${targetUser.username}.`
      });
    } catch {
      setUserActionFeedback({ type: 'error', message: 'Lỗi kết nối khi xóa tài khoản.' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleChangePersonalPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdFeedback(null);

    if (newPwd.length < 8 || newPwd.length > 128) {
      setPwdFeedback({ type: 'error', message: 'Mật khẩu mới phải từ 8 đến 128 ký tự.' });
      return;
    }
    if (newPwd === currentPwd) {
      setPwdFeedback({ type: 'error', message: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });
      return;
    }
    if (newPwd !== confirmNewPwd) {
      setPwdFeedback({ type: 'error', message: 'Xác nhận mật khẩu mới không khớp.' });
      return;
    }

    setIsChangingPwd(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ currentPassword: currentPwd, newPassword: newPwd })
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        setPwdFeedback({ type: 'error', message: data?.error || 'Không thể đổi mật khẩu.' });
        return;
      }
      if (data.token && data.user) {
        onAuthRefreshed?.(data.token, data.user);
        loadUsers();
      }
      setPwdFeedback({ type: 'success', message: 'Đã cập nhật mật khẩu cá nhân thành công!' });
      setCurrentPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
    } catch {
      setPwdFeedback({ type: 'error', message: 'Lỗi kết nối khi đổi mật khẩu.' });
    } finally {
      setIsChangingPwd(false);
    }
  };

  const handleDeleteLog = async (logId: string) => {
    setDeletingLogId(logId);
    try {
      await deleteLocalAdminAccessLog(authToken, logId);
      setLogs(prev => prev.filter(item => item.id !== logId));
      setTotalCount(prev => Math.max(0, prev - 1));
      setConfirmDeleteLogId(null);
    } catch (err: any) {
      if (err?.status === 401) {
        onSessionExpired();
      } else {
        setLoadError(err?.message || 'Không thể xóa bản ghi.');
      }
    } finally {
      setDeletingLogId(null);
    }
  };

  const pendingUsers = useMemo(
    () => users.filter(u => (u.status || 'approved') === 'pending'),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter(u => {
      const st = u.status || 'approved';
      if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
      if (userStatusFilter === 'pending' && st !== 'pending') return false;
      if (userStatusFilter === 'approved' && (st !== 'approved' || !u.isActive)) return false;
      if (userStatusFilter === 'rejected' && st !== 'rejected') return false;
      if (userStatusFilter === 'locked' && u.isActive) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userRoleFilter, userStatusFilter]);

  const latestVisitText = useMemo(() => {
    if (logs.length === 0) return 'Chưa có dữ liệu';
    const first = logs[0];
    if (first.createdAtMs) {
      return new Date(first.createdAtMs).toLocaleString('vi-VN');
    }
    return first.visitedAtIso ? new Date(first.visitedAtIso).toLocaleString('vi-VN') : '—';
  }, [logs]);

  const renderDeviceIcon = (deviceType: DeviceCategory) => {
    switch (deviceType) {
      case 'mobile':
        return <Smartphone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;
      case 'tablet':
        return <Tablet className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
      case 'bot':
        return <Bot className="w-3.5 h-3.5 text-rose-600 shrink-0" />;
      default:
        return <Monitor className="w-3.5 h-3.5 text-indigo-600 shrink-0" />;
    }
  };

  const formatTimestamp = (entry: AccessLogEntry) => {
    const ms = entry.createdAtMs || (entry.visitedAtIso ? Date.parse(entry.visitedAtIso) : 0);
    if (!ms || Number.isNaN(ms)) return '—';
    return new Date(ms).toLocaleString('vi-VN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  if (!hasAdminAccess) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 font-sans">
        <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 shadow-sm p-8 text-center space-y-4">
          <div className="w-13 h-13 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold text-slate-900">Không Có Quyền Truy Cập /admin</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tài khoản <strong>{currentUser.fullName}</strong> (@{currentUser.username}) đang ở cấp{' '}
              <strong>{ROLE_HIERARCHY[currentUser.role].shortLabel}</strong>. Chỉ tài khoản từ Cấp 3 (Admin) trở lên mới được phép vào trang quản trị.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Về Trang Chủ</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng Xuất</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/vidaco_logo_ceade89e.png"
              alt="VIDACO Logo"
              className="h-9 w-auto max-w-[130px] object-contain"
            />
            <span className="hidden sm:inline-block w-px h-6 bg-slate-200" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900">
                  Trang Quản Trị
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                  <ShieldCheck className="w-3 h-3" />
                  <span>/admin</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium hidden sm:block">
                Quản lý user phân quyền nhiều cấp & lịch sử truy cập hệ thống
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span className="font-semibold truncate max-w-[140px]">{currentUser.fullName}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${ROLE_HIERARCHY[currentUser.role].badgeClass}`}>
                {ROLE_HIERARCHY[currentUser.role].shortLabel}
              </span>
            </div>

            {currentUser.hasLocalPassword !== false && (
              <button
                type="button"
                onClick={() => {
                  setPwdFeedback(null);
                  setIsChangePasswordOpen(prev => !prev);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors shadow-2xs cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden sm:inline">Đổi Mật Khẩu</span>
              </button>
            )}

            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Về Trang Chủ</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Đăng Xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Change Personal Password Panel */}
        {isChangePasswordOpen && currentUser.hasLocalPassword !== false && (
          <div className="bg-white rounded-2xl border border-indigo-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-900">Đổi Mật Khẩu Cá Nhân</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsChangePasswordOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pwdFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-medium border ${
                  pwdFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {pwdFeedback.message}
              </div>
            )}

            <form onSubmit={handleChangePersonalPassword} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Mật khẩu hiện tại</label>
                <input
                  type="password"
                  value={currentPwd}
                  onChange={e => setCurrentPwd(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Mật khẩu mới (≥ 8 ký tự)</label>
                <input
                  type="password"
                  value={newPwd}
                  onChange={e => setNewPwd(e.target.value)}
                  required
                  minLength={8}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Xác nhận mật khẩu mới</label>
                <input
                  type="password"
                  value={confirmNewPwd}
                  onChange={e => setConfirmNewPwd(e.target.value)}
                  required
                  minLength={8}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500"
                />
              </div>
              <button
                type="submit"
                disabled={isChangingPwd}
                className="px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {isChangingPwd ? 'Đang lưu...' : 'Lưu Mật Khẩu'}
              </button>
            </form>
          </div>
        )}

        {/* Admin Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveAdminTab('users')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeAdminTab === 'users'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Người Dùng & Phân Quyền ({users.length})</span>
              {pendingUsers.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-amber-950">
                  {pendingUsers.length} chờ duyệt
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveAdminTab('logs')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeAdminTab === 'logs'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Lịch Sử Truy Cập ({totalCount})</span>
            </button>
          </div>
        </div>

        {/* TAB 1: USER MANAGEMENT & RBAC */}
        {activeAdminTab === 'users' && (
          <div className="space-y-6">
            {/* Multi-level Role Overview Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {ALL_ROLES.map(roleKey => {
                const meta = ROLE_HIERARCHY[roleKey];
                const count = users.filter(u => u.role === roleKey).length;
                return (
                  <div
                    key={roleKey}
                    className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${meta.badgeClass}`}>
                        {meta.shortLabel}
                      </span>
                      <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                        {count}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">{meta.description}</p>
                  </div>
                );
              })}
            </div>

            {/* Pending Google Registrations Approval Queue */}
            {pendingUsers.length > 0 && (
              <div className="bg-amber-50/70 rounded-2xl border border-amber-200 shadow-2xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-3 bg-amber-100/50">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 border border-amber-300 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-amber-950">
                        Tài Khoản Google Mới Chờ Phê Duyệt ({pendingUsers.length})
                      </h2>
                      <p className="text-[11px] text-amber-800">
                        Chọn cấp độ phân quyền (Role) và nhấn Phê duyệt để cho phép người dùng đăng nhập hệ thống.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-amber-200/70">
                  {pendingUsers.map(u => {
                    const selectedRole = pendingRoleSelections[u.id] || u.role || 'viewer';
                    const isBusy = busyUserId === u.id;
                    return (
                      <div
                        key={u.id}
                        className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-white/80"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {u.photoURL ? (
                            <img
                              src={u.photoURL}
                              alt={u.fullName}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                              <User className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-extrabold text-slate-900">{u.fullName}</span>
                              <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                                Google
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 truncate">
                              {u.email} · @{u.username} · Đăng ký lúc{' '}
                              {new Date(u.createdAt).toLocaleString('vi-VN')}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={selectedRole}
                            disabled={isBusy}
                            onChange={e =>
                              setPendingRoleSelections(prev => ({
                                ...prev,
                                [u.id]: e.target.value as UserRole
                              }))
                            }
                            className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:border-indigo-500 cursor-pointer"
                            aria-label={`Chọn Role cho ${u.email}`}
                          >
                            {ALL_ROLES.map(r => (
                              <option
                                key={r}
                                value={r}
                                disabled={!canAssignRole(currentUser.role, r)}
                              >
                                {ROLE_HIERARCHY[r].shortLabel}
                                {!canAssignRole(currentUser.role, r) ? ' (Chỉ Super Admin)' : ''}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApprovalAction(u, 'approved', selectedRole)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg shadow-2xs transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Phê duyệt</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApprovalAction(u, 'rejected')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Từ chối</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {userActionFeedback && (
              <div
                className={`p-3.5 rounded-xl text-xs font-medium border flex items-center justify-between gap-3 ${
                  userActionFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  {userActionFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{userActionFeedback.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUserActionFeedback(null)}
                  className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Create User Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <button
                type="button"
                onClick={() => setIsCreateUserOpen(prev => !prev)}
                className="w-full px-5 py-4 flex items-center justify-between bg-slate-50/70 border-b border-slate-200/80 cursor-pointer hover:bg-slate-100/70 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div className="text-left">
                    <h2 className="text-sm font-bold text-slate-900">Tạo Tài Khoản Người Dùng Mới</h2>
                    <p className="text-[11px] text-slate-500">
                      Khai báo tên, email, username, mật khẩu và chọn cấp độ phân quyền phù hợp
                    </p>
                  </div>
                </div>
                {isCreateUserOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </button>

              {isCreateUserOpen && (
                <form onSubmit={handleCreateUser} className="p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    <div className="space-y-1">
                      <label htmlFor="create-fullname" className="block text-[11px] font-bold text-slate-700">
                        Họ và tên *
                      </label>
                      <div className="relative">
                        <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="create-fullname"
                          type="text"
                          value={newFullName}
                          onChange={e => setNewFullName(e.target.value)}
                          placeholder="vd: Trần Minh B"
                          required
                          className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="create-email" className="block text-[11px] font-bold text-slate-700">
                        Email *
                      </label>
                      <div className="relative">
                        <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="create-email"
                          type="email"
                          value={newEmail}
                          onChange={e => setNewEmail(e.target.value)}
                          placeholder="vd: minhb@viendat.com"
                          required
                          className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="create-username" className="block text-[11px] font-bold text-slate-700">
                        Username *
                      </label>
                      <input
                        id="create-username"
                        type="text"
                        value={newUsername}
                        onChange={e => setNewUsername(e.target.value)}
                        placeholder="vd: minhb"
                        required
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="create-password" className="block text-[11px] font-bold text-slate-700">
                        Mật khẩu (≥ 8 ký tự) *
                      </label>
                      <div className="relative">
                        <input
                          id="create-password"
                          type={showNewPassword ? 'text' : 'password'}
                          value={newPassword}
                          onChange={e => setNewPassword(e.target.value)}
                          placeholder="••••••••"
                          required
                          minLength={8}
                          className="w-full pl-3 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(prev => !prev)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                        >
                          {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="create-role" className="block text-[11px] font-bold text-slate-700">
                        Cấp độ phân quyền *
                      </label>
                      <select
                        id="create-role"
                        value={newRole}
                        onChange={e => setNewRole(e.target.value as UserRole)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      >
                        {ALL_ROLES.map(r => (
                          <option
                            key={r}
                            value={r}
                            disabled={!canAssignRole(currentUser.role, r)}
                          >
                            {ROLE_HIERARCHY[r].label}
                            {!canAssignRole(currentUser.role, r) ? ' (Chỉ Super Admin)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-slate-500">
                      Quyền đã chọn: <strong>{ROLE_HIERARCHY[newRole].description}</strong>
                    </span>
                    <button
                      type="submit"
                      disabled={isCreatingUser}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg shadow-xs cursor-pointer"
                    >
                      {isCreatingUser ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                      <span>{isCreatingUser ? 'Đang tạo...' : 'Tạo Người Dùng'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Users Filter & List Table */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={e => setUserSearch(e.target.value)}
                      placeholder="Tìm theo tên, username, email..."
                      className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>

                  <select
                    value={userRoleFilter}
                    onChange={e => setUserRoleFilter(e.target.value as 'all' | UserRole)}
                    className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-hidden"
                  >
                    <option value="all">Tất cả cấp độ</option>
                    {ALL_ROLES.map(r => (
                      <option key={r} value={r}>{ROLE_HIERARCHY[r].shortLabel}</option>
                    ))}
                  </select>

                  <select
                    value={userStatusFilter}
                    onChange={e => setUserStatusFilter(e.target.value as typeof userStatusFilter)}
                    className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-hidden"
                  >
                    <option value="all">Tất cả trạng thái</option>
                    <option value="pending">Chờ phê duyệt ({pendingUsers.length})</option>
                    <option value="approved">Đã duyệt & hoạt động</option>
                    <option value="rejected">Đã từ chối</option>
                    <option value="locked">Đang bị khóa</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={loadUsers}
                  disabled={isLoadingUsers}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingUsers ? 'animate-spin' : ''}`} />
                  <span>Làm Mới</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold">
                      <th className="py-3 px-3 w-10 text-center">#</th>
                      <th className="py-3 px-3 whitespace-nowrap">Tên Người Dùng</th>
                      <th className="py-3 px-3 whitespace-nowrap">Username</th>
                      <th className="py-3 px-3 whitespace-nowrap">Email</th>
                      <th className="py-3 px-3 whitespace-nowrap">Cấp Độ Phân Quyền</th>
                      <th className="py-3 px-3 whitespace-nowrap">Trạng Thái</th>
                      <th className="py-3 px-3 whitespace-nowrap">Đăng Nhập Gần Nhất</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {isLoadingUsers && users.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-500">
                          <Loader2 className="w-6 h-6 text-indigo-600 animate-spin mx-auto mb-2" />
                          <span>Đang tải danh sách tài khoản...</span>
                        </td>
                      </tr>
                    ) : filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-400">
                          Không có tài khoản nào phù hợp.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u, idx) => {
                        const isSelf = u.id === currentUser.id;
                        const editable = !isSelf && canModifyUser(currentUser.role, u.role);
                        const isBusy = busyUserId === u.id;
                        const roleMeta = ROLE_HIERARCHY[u.role];
                        const statusVal = u.status || 'approved';
                        const providerVal = u.authProvider || 'local';

                        return (
                          <React.Fragment key={u.id}>
                            <tr className={`transition-colors ${statusVal === 'pending' ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50/80'}`}>
                              <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px] tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  {u.photoURL && (
                                    <img
                                      src={u.photoURL}
                                      alt={u.fullName}
                                      className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0"
                                      referrerPolicy="no-referrer"
                                    />
                                  )}
                                  <span>{u.fullName}</span>
                                  {providerVal === 'google' && (
                                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                                      Google
                                    </span>
                                  )}
                                  {providerVal === 'both' && (
                                    <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                                      Google + Nội bộ
                                    </span>
                                  )}
                                  {isSelf && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                      Bạn
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                                @{u.username}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                {u.email}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {editable ? (
                                  <select
                                    value={u.role}
                                    disabled={isBusy}
                                    onChange={e => handleUpdateUserRole(u, e.target.value as UserRole)}
                                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border focus:outline-hidden cursor-pointer ${roleMeta.badgeClass}`}
                                  >
                                    {ALL_ROLES.map(r => (
                                      <option
                                        key={r}
                                        value={r}
                                        disabled={!canAssignRole(currentUser.role, r)}
                                      >
                                        {ROLE_HIERARCHY[r].shortLabel}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold border ${roleMeta.badgeClass}`}>
                                    {roleMeta.shortLabel}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {statusVal === 'pending' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300 text-[11px] font-bold">
                                    Chờ phê duyệt
                                  </span>
                                ) : statusVal === 'rejected' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
                                    Đã từ chối
                                  </span>
                                ) : u.isActive ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                                    Đã duyệt · Hoạt động
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
                                    Đã khóa
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                {u.lastLoginAt
                                  ? new Date(u.lastLoginAt).toLocaleString('vi-VN')
                                  : 'Chưa đăng nhập'}
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                {editable ? (
                                  <div className="inline-flex items-center gap-1">
                                    {statusVal !== 'approved' && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleApprovalAction(u, 'approved', u.role)}
                                        className="px-2 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded transition-colors cursor-pointer"
                                        title="Phê duyệt tài khoản với Role đã chọn"
                                      >
                                        Duyệt
                                      </button>
                                    )}

                                    {statusVal === 'pending' && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleApprovalAction(u, 'rejected')}
                                        className="px-2 py-1 text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded transition-colors cursor-pointer"
                                        title="Từ chối yêu cầu đăng ký"
                                      >
                                        Từ chối
                                      </button>
                                    )}

                                    {statusVal === 'approved' && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleToggleUserActive(u)}
                                        className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded transition-colors cursor-pointer"
                                        title={u.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                                      >
                                        {u.isActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                                      </button>
                                    )}

                                    {u.hasLocalPassword !== false && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => {
                                          setResetPwdUserId(resetPwdUserId === u.id ? null : u.id);
                                          setResetPwdValue('');
                                        }}
                                        className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                                        title="Đặt lại mật khẩu"
                                      >
                                        <KeyRound className="w-3.5 h-3.5" />
                                      </button>
                                    )}

                                    {confirmDeleteUserId === u.id ? (
                                      <div className="inline-flex items-center gap-1 ml-1">
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleDeleteUser(u)}
                                          className="px-2 py-0.5 text-[10px] font-bold text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer"
                                        >
                                          Xóa
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteUserId(null)}
                                          className="px-2 py-0.5 text-[10px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                                        >
                                          Hủy
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => setConfirmDeleteUserId(u.id)}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                        title="Xóa tài khoản"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                ) : isSelf ? (
                                  currentUser.hasLocalPassword !== false ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPwdFeedback(null);
                                        setIsChangePasswordOpen(true);
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer"
                                      title="Đổi mật khẩu tài khoản của bạn"
                                    >
                                      <KeyRound className="w-3 h-3" />
                                      <span>Đổi mật khẩu</span>
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-slate-400 italic">
                                      Tài khoản hiện tại
                                    </span>
                                  )
                                ) : (
                                  <span className="text-[11px] text-slate-400 italic">
                                    Cần Super Admin
                                  </span>
                                )}
                              </td>
                            </tr>

                            {resetPwdUserId === u.id && (
                              <tr className="bg-indigo-50/50">
                                <td colSpan={8} className="px-4 py-3">
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="text-xs font-bold text-slate-700">
                                      Đặt lại mật khẩu cho @{u.username}:
                                    </span>
                                    <input
                                      type="password"
                                      value={resetPwdValue}
                                      onChange={e => setResetPwdValue(e.target.value)}
                                      placeholder="Nhập mật khẩu mới (≥ 8 ký tự)..."
                                      minLength={8}
                                      className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500 min-w-[220px]"
                                    />
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleResetUserPassword(u)}
                                      className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                                    >
                                      Xác Nhận
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResetPwdUserId(null);
                                        setResetPwdValue('');
                                      }}
                                      className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                                    >
                                      Hủy
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ACCESS LOGS */}
        {activeAdminTab === 'logs' && (
          <>
            {/* KPI Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">Tổng Lượt Truy Cập</span>
                  <strong className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums mt-1 block">
                    {totalCount.toLocaleString('vi-VN')}
                  </strong>
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    Đang hiển thị {logs.length} bản ghi gần nhất
                  </span>
                </div>
                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center">
                  <Activity className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">Địa Chỉ IP Khác Nhau</span>
                  <strong className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1 block">
                    {uniqueIpCount}
                  </strong>
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    Tính trên toàn bộ nhật ký đã ghi nhận
                  </span>
                </div>
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                  <Globe className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs flex items-center justify-between">
                <div className="min-w-0 pr-2">
                  <span className="text-xs font-semibold text-slate-500 block">Lần Truy Cập Mới Nhất</span>
                  <strong className="text-sm sm:text-base font-extrabold text-slate-900 font-mono mt-1.5 block truncate">
                    {latestVisitText}
                  </strong>
                  <span className="text-[11px] text-slate-500 mt-1 block truncate">
                    {logs[0] ? `IP: ${logs[0].ip} · ${logs[0].path}` : 'Chưa ghi nhận lượt nào'}
                  </span>
                </div>
                <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
              </div>
            </div>

            {/* Filter & Action Toolbar */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo IP, đường dẫn, tài khoản, trình duyệt..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <select
                  value={pathFilter}
                  onChange={e => setPathFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-hidden"
                >
                  <option value="all">Tất cả đường dẫn</option>
                  {availablePaths.map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>

                <select
                  value={deviceFilter}
                  onChange={e => setDeviceFilter(e.target.value as 'all' | DeviceCategory)}
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-hidden"
                >
                  <option value="all">Tất cả thiết bị</option>
                  <option value="desktop">Máy tính (Desktop)</option>
                  <option value="mobile">Điện thoại (Mobile)</option>
                  <option value="tablet">Máy tính bảng (Tablet)</option>
                  <option value="bot">Bot / Crawler</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadInitialLogs}
                  disabled={isLoadingLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors shadow-2xs cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLogs ? 'animate-spin' : ''}`} />
                  <span>Làm Mới</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportAccessLogsToCSV(logs)}
                  disabled={logs.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Xuất CSV</span>
                </button>
              </div>
            </div>

            {loadError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {loadError}
              </div>
            )}

            {/* Access Logs Table */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold">
                      <th className="py-3 px-3 w-10 text-center">#</th>
                      <th className="py-3 px-3 whitespace-nowrap">Thời Gian Truy Cập</th>
                      <th className="py-3 px-3 whitespace-nowrap">Địa Chỉ IP</th>
                      <th className="py-3 px-3 whitespace-nowrap">Trang (URL)</th>
                      <th className="py-3 px-3 whitespace-nowrap">Thiết Bị & OS</th>
                      <th className="py-3 px-3 whitespace-nowrap">Trình Duyệt</th>
                      <th className="py-3 px-3 whitespace-nowrap">Múi Giờ</th>
                      <th className="py-3 px-3 whitespace-nowrap">Tài Khoản</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">
                        {isSuperAdmin ? 'Chi Tiết / Xóa' : 'Chi Tiết'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {isLoadingLogs && logs.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-slate-500">
                          <Loader2 className="w-6 h-6 text-indigo-600 animate-spin mx-auto mb-2" />
                          <span>Đang tải dữ liệu lịch sử truy cập...</span>
                        </td>
                      </tr>
                    ) : logs.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-slate-400">
                          Chưa có bản ghi truy cập nào phù hợp với bộ lọc hiện tại.
                        </td>
                      </tr>
                    ) : (
                      logs.map((entry, idx) => {
                        const isExpanded = expandedLogId === entry.id;
                        return (
                          <React.Fragment key={entry.id}>
                            <tr className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px] tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-800 whitespace-nowrap tabular-nums">
                                {formatTimestamp(entry)}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono font-bold text-slate-900 text-[11px]">
                                  {entry.ip}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded font-mono text-[11px] font-semibold border ${
                                    entry.path === '/admin'
                                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                                >
                                  {entry.path}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
                                  {renderDeviceIcon(entry.deviceType)}
                                  <span>{entry.os}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                                <div className="inline-flex items-center gap-1.5">
                                  <Laptop className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span>{entry.browser}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                                {entry.timezone || '—'}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 text-[11px]">
                                {entry.visitorEmail ? (
                                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium">
                                    {entry.visitorEmail}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 italic">Khách</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setExpandedLogId(isExpanded ? null : entry.id)}
                                    className="p-1 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                                    title="Xem chi tiết kỹ thuật"
                                  >
                                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                  </button>

                                  {isSuperAdmin && (
                                    confirmDeleteLogId === entry.id ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={deletingLogId === entry.id}
                                          onClick={() => handleDeleteLog(entry.id)}
                                          className="px-2 py-0.5 text-[10px] font-bold text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer"
                                        >
                                          {deletingLogId === entry.id ? '...' : 'Xóa'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteLogId(null)}
                                          className="px-2 py-0.5 text-[10px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                                        >
                                          Hủy
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteLogId(entry.id)}
                                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                        title="Xóa bản ghi này (Super Admin)"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )
                                  )}
                                </div>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="bg-slate-50/90">
                                <td colSpan={9} className="px-4 py-3 text-[11px] text-slate-700 space-y-1.5 border-t border-slate-200/70">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                                    <div>
                                      <span className="font-bold text-slate-500">Độ phân giải: </span>
                                      <span className="font-mono">{entry.screenResolution || '—'}</span>
                                    </div>
                                    <div>
                                      <span className="font-bold text-slate-500">Ngôn ngữ: </span>
                                      <span className="font-mono">{entry.language || '—'}</span>
                                    </div>
                                    <div>
                                      <span className="font-bold text-slate-500">Session ID: </span>
                                      <span className="font-mono">{entry.sessionId || '—'}</span>
                                    </div>
                                    <div>
                                      <span className="font-bold text-slate-500">Log ID: </span>
                                      <span className="font-mono">{entry.id}</span>
                                    </div>
                                  </div>
                                  <div>
                                    <span className="font-bold text-slate-500">Referrer: </span>
                                    <span className="font-mono break-all">{entry.referrer || 'Truy cập trực tiếp'}</span>
                                  </div>
                                  <div>
                                    <span className="font-bold text-slate-500">User-Agent: </span>
                                    <span className="font-mono break-all text-slate-600">{entry.userAgent || '—'}</span>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {hasMore && (
                <div className="p-4 border-t border-slate-200 bg-slate-50/70 text-center">
                  <button
                    type="button"
                    onClick={handleLoadMoreLogs}
                    disabled={isLoadingMore}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-indigo-700 bg-white border border-indigo-200 hover:bg-indigo-50 rounded-lg shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isLoadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isLoadingMore ? 'Đang tải thêm...' : 'Tải Thêm Lịch Sử Truy Cập'}</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
};
