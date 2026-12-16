import React from 'react';
import { ActiveTab } from '../types/skills';
import {
  AuthUser,
  canAccessAdminPanel,
  canExportOrSync,
  ROLE_HIERARCHY
} from '../types/auth';
import { 
  FileSpreadsheet, 
  Printer, 
  Layers, 
  BarChart3, 
  RefreshCw,
  BookOpen,
  Lock,
  ShieldCheck,
  LogOut,
  UserCheck,
  KeyRound
} from 'lucide-react';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onExportCSV: () => void;
  onExportExcel: () => void;
  onPrintPDF: () => void;
  totalSkills: number;
  totalMembers: number;
  isSyncing: boolean;
  lastSyncTime?: string;
  onUpdateFromSharePoint: () => void;
  onOpenCompetencyModal: () => void;
  onOpenAdmin?: () => void;
  onOpenChangePassword?: () => void;
  currentUser?: AuthUser | null;
  onLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onExportExcel,
  onPrintPDF,
  totalSkills,
  totalMembers,
  isSyncing,
  lastSyncTime,
  onUpdateFromSharePoint,
  onOpenCompetencyModal,
  onOpenAdmin,
  onOpenChangePassword,
  currentUser,
  onLogout
}) => {
  const allowSyncAndExport = canExportOrSync(currentUser?.role);
  const allowAdmin = canAccessAdminPanel(currentUser?.role);
  const roleMeta = currentUser ? ROLE_HIERARCHY[currentUser.role] : null;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Zone 1: Main Corporate Wordmark & Logo */}
          <div className="flex items-center gap-3 min-w-0">
            <a href="#" className="flex items-center gap-2.5 group">
              <img
                src="/assets/aistudio/vidaco_logo_ceade89e.png"
                alt="VIDACO Logo"
                className="h-9 w-auto max-w-[140px] object-contain transition-transform group-hover:scale-105"
              />
              <span className="hidden sm:inline-block w-px h-6 bg-slate-200" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 leading-tight group-hover:text-indigo-600 transition-colors">
                    Skill Matrix
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold" title="Dữ liệu trên web chỉ hiển thị và xem, đồng bộ từ SharePoint">
                    <Lock className="w-2.5 h-2.5 text-slate-500" />
                    <span>Chỉ Xem</span>
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                  <span>{totalSkills} Kỹ Năng</span>
                  <span>·</span>
                  <span>{totalMembers} Thành Viên</span>
                </div>
              </div>
            </a>
          </div>

          {/* Zone 2: Streamlined Navigation Links */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setActiveTab('matrix')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === 'matrix'
                  ? 'bg-white text-indigo-700 shadow-2xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Bảng Kỹ Năng</span>
            </button>

            <button
              onClick={() => setActiveTab('charts')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === 'charts'
                  ? 'bg-white text-indigo-700 shadow-2xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Biểu Đồ & Thành Viên</span>
            </button>
          </nav>

          {/* Zone 3: Primary Action Buttons & User Menu */}
          <div className="flex items-center gap-2">
            {/* Competency Framework Button */}
            <button
              onClick={onOpenCompetencyModal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors shadow-2xs cursor-pointer"
              title="Xem giải thích các mức L0 - L1 - L2"
            >
              <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden xl:inline">Mức Độ L0-L2</span>
            </button>

            {/* Manager+ Actions (SharePoint Update & Exports) */}
            {allowSyncAndExport && (
              <>
                <button
                  type="button"
                  onClick={onUpdateFromSharePoint}
                  disabled={isSyncing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 active:scale-95 disabled:opacity-60 rounded-lg transition-all shadow-xs cursor-pointer"
                  title={`Tự động cập nhật dữ liệu mới nhất từ SharePoint đã cấu hình${lastSyncTime ? ` (Lần gần nhất: ${lastSyncTime})` : ''}`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Đang Update...' : 'Update'}</span>
                </button>

                <button
                  onClick={onExportExcel}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors shadow-2xs cursor-pointer"
                  title="Tải file Excel .xlsx"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="hidden xl:inline">Xuất Excel</span>
                </button>

                <button
                  onClick={onPrintPDF}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors shadow-2xs cursor-pointer"
                  title="In / xuất file PDF A4"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  <span className="hidden xl:inline">Xuất PDF</span>
                </button>
              </>
            )}

            {/* Admin+ Panel Button */}
            {allowAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg transition-colors shadow-2xs cursor-pointer"
                title="Mở trang quản trị /admin"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}

            {/* Current User Badge & Logout */}
            {currentUser && (
              <div className="flex items-center gap-1.5 pl-1 border-l border-slate-200">
                <div
                  className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700"
                  title={`${currentUser.fullName} (${currentUser.email})`}
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="font-semibold truncate max-w-[110px]">{currentUser.fullName}</span>
                  {roleMeta && (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${roleMeta.badgeClass}`}>
                      {roleMeta.shortLabel}
                    </span>
                  )}
                </div>

                {currentUser.hasLocalPassword !== false && onOpenChangePassword && (
                  <button
                    type="button"
                    onClick={onOpenChangePassword}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors shadow-2xs cursor-pointer"
                    title="Đổi mật khẩu tài khoản cá nhân"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                    <span className="hidden sm:inline">Đổi Mật Khẩu</span>
                  </button>
                )}

                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer"
                    title="Đăng xuất khỏi hệ thống"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Đăng Xuất</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Navigation Strip */}
      <div className="md:hidden flex items-center justify-around border-t border-slate-200 bg-slate-50 px-2 py-1.5 overflow-x-auto">
        <button
          onClick={() => setActiveTab('matrix')}
          className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
            activeTab === 'matrix' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-600'
          }`}
        >
          Bảng Kỹ Năng
        </button>
        <button
          onClick={() => setActiveTab('charts')}
          className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
            activeTab === 'charts' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-600'
          }`}
        >
          Biểu Đồ & Thành Viên
        </button>
      </div>
    </header>
  );
};
