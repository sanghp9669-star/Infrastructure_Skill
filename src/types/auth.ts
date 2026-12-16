export type UserRole = 'viewer' | 'manager' | 'admin' | 'super_admin';
export type UserApprovalStatus = 'pending' | 'approved' | 'rejected';
export type AuthProviderType = 'local' | 'google' | 'both';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  status?: UserApprovalStatus;
  authProvider?: AuthProviderType;
  hasLocalPassword?: boolean;
  photoURL?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  lastLoginAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  source?: 'env' | 'local_file';
}

export interface RoleMetadata {
  role: UserRole;
  level: number;
  label: string;
  shortLabel: string;
  badgeClass: string;
  description: string;
}

export const ROLE_HIERARCHY: Record<UserRole, RoleMetadata> = {
  viewer: {
    role: 'viewer',
    level: 1,
    label: 'Cấp 1 · Người xem (Viewer)',
    shortLabel: 'Cấp 1 · Người xem',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    description: 'Chỉ xem bảng kỹ năng, biểu đồ phân tích và hồ sơ thành viên.'
  },
  manager: {
    role: 'manager',
    level: 2,
    label: 'Cấp 2 · Quản lý (Manager)',
    shortLabel: 'Cấp 2 · Quản lý',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    description: 'Xem đầy đủ, xuất Excel/PDF và đồng bộ dữ liệu SharePoint (Update).'
  },
  admin: {
    role: 'admin',
    level: 3,
    label: 'Cấp 3 · Quản trị viên (Admin)',
    shortLabel: 'Cấp 3 · Admin',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    description: 'Quyền Quản lý + truy cập /admin xem lịch sử truy cập và tạo user cấp 1–2.'
  },
  super_admin: {
    role: 'super_admin',
    level: 4,
    label: 'Cấp 4 · Quản trị cấp cao (Super Admin)',
    shortLabel: 'Cấp 4 · Super Admin',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    description: 'Toàn quyền hệ thống: quản lý mọi cấp độ user và xóa lịch sử truy cập.'
  }
};

export const ALL_ROLES: UserRole[] = ['viewer', 'manager', 'admin', 'super_admin'];

export function getRoleLevel(role?: UserRole): number {
  if (!role || !(role in ROLE_HIERARCHY)) return 0;
  return ROLE_HIERARCHY[role].level;
}

export function canExportOrSync(role?: UserRole): boolean {
  return getRoleLevel(role) >= 2;
}

export function canAccessAdminPanel(role?: UserRole): boolean {
  return getRoleLevel(role) >= 3;
}

export function canDeleteAccessLogs(role?: UserRole): boolean {
  return getRoleLevel(role) >= 4;
}

export function canAssignRole(actorRole: UserRole, targetRole: UserRole): boolean {
  if (actorRole === 'super_admin') return true;
  if (actorRole === 'admin') {
    return targetRole === 'viewer' || targetRole === 'manager';
  }
  return false;
}

export function canModifyUser(actorRole: UserRole, targetCurrentRole: UserRole): boolean {
  if (actorRole === 'super_admin') return true;
  if (actorRole === 'admin') {
    return targetCurrentRole === 'viewer' || targetCurrentRole === 'manager';
  }
  return false;
}
