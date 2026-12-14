import React, { useState, useRef } from 'react';
import {
  RefreshCw,
  ArrowDownToLine,
  CheckCircle2,
  AlertTriangle,
  X,
  Upload,
  FileSpreadsheet,
  Link2,
  Clock,
  ShieldCheck,
  FolderSync
} from 'lucide-react';
import { ManualSyncResult, SyncState } from '../types/skills';

interface TwoWaySharePointSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  syncState: SyncState | null;
  onPullFromSharePoint: (url?: string) => Promise<ManualSyncResult | null>;
  onPullFromFile: (fileBase64: string, filename: string) => Promise<ManualSyncResult | null>;
  isSyncing: boolean;
}

export const TwoWaySharePointSyncModal: React.FC<TwoWaySharePointSyncModalProps> = ({
  isOpen,
  onClose,
  syncState,
  onPullFromSharePoint,
  onPullFromFile,
  isSyncing
}) => {
  const [pullUrl, setPullUrl] = useState<string>(syncState?.url || '');
  const [pullMode, setPullMode] = useState<'url' | 'upload'>('url');
  const [pullFile, setPullFile] = useState<File | null>(null);
  const [pullStep, setPullStep] = useState<number>(0);
  const [pullResult, setPullResult] = useState<ManualSyncResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isOpen && syncState?.url) {
      setPullUrl(syncState.url);
    }
  }, [isOpen, syncState?.url]);

  if (!isOpen) return null;

  const handleStartPullUrl = async () => {
    setPullResult(null);
    setPullStep(1);

    const timer1 = setTimeout(() => setPullStep(2), 600);
    const timer2 = setTimeout(() => setPullStep(3), 1400);

    const result = await onPullFromSharePoint(pullUrl.trim() || undefined);

    clearTimeout(timer1);
    clearTimeout(timer2);
    setPullStep(4);
    setPullResult(result);
  };

  const handleStartPullFile = () => {
    if (!pullFile) return;
    setPullResult(null);
    setPullStep(1);

    const reader = new FileReader();
    reader.onload = async () => {
      setPullStep(2);
      const base64 = reader.result as string;
      setPullStep(3);
      const result = await onPullFromFile(base64, pullFile.name);
      setPullStep(4);
      setPullResult(result);
    };
    reader.readAsDataURL(pullFile);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-slate-900 to-indigo-950 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-400">
              <FolderSync className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base text-white">
                  Đồng Bộ Dữ Liệu SharePoint ➔ Web
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                  Kéo Về Web
                </span>
              </div>
              <p className="text-[11px] text-slate-300">
                Đồng bộ 1 chiều: Chỉ kéo dữ liệu ma trận kỹ năng từ SharePoint về hệ thống Web
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
            title="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs text-slate-700">
          {/* Overview banner */}
          <div className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-100 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 mt-0.5">
              <ArrowDownToLine className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900 text-sm">
                Kéo Dữ Liệu Ma Trận & Thành Viên Từ SharePoint
              </h4>
              <p className="text-slate-600 text-xs mt-0.5 leading-relaxed">
                Hệ thống tải file Excel từ SharePoint, tự động kiểm tra danh sách thành viên (thêm mới hoặc xóa bớt nếu file thay đổi) và cập nhật bảng kỹ năng ở chế độ chỉ xem lên ứng dụng Web.
              </p>
            </div>
          </div>

          {/* Source Mode Toggle */}
          <div className="flex items-center gap-3">
            <span className="font-bold text-slate-700">Nguồn dữ liệu:</span>
            <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setPullMode('url')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                  pullMode === 'url' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-600'
                }`}
              >
                Đường Dẫn Trực Tiếp SharePoint
              </button>
              <button
                type="button"
                onClick={() => setPullMode('upload')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                  pullMode === 'upload' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-600'
                }`}
              >
                Tải File Excel Từ Máy Tính
              </button>
            </div>
          </div>

          {/* Mode 1: SharePoint URL input */}
          {pullMode === 'url' ? (
            <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <label className="block text-xs font-bold text-slate-800">
                Đường dẫn chia sẻ File Excel (SharePoint / OneDrive Link):
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="url"
                    placeholder="https://viendatvidaco-my.sharepoint.com/:x:/g/personal/... hoặc link download"
                    value={pullUrl}
                    onChange={e => setPullUrl(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleStartPullUrl}
                  disabled={isSyncing || (pullStep > 0 && pullStep < 4)}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 disabled:opacity-50 text-white font-bold rounded-lg transition-all shadow-xs shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${pullStep > 0 && pullStep < 4 ? 'animate-spin' : ''}`} />
                  <span>{pullStep > 0 && pullStep < 4 ? 'Đang Xử Lý...' : 'Kéo Dữ Liệu Ngay'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Hỗ trợ link chia sẻ SharePoint Online và OneDrive Doanh Nghiệp (chế độ Anyone with the link).
              </p>
            </div>
          ) : (
            /* Mode 2: Local File Upload fallback */
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls"
                className="hidden"
                onChange={e => {
                  if (e.target.files && e.target.files[0]) {
                    setPullFile(e.target.files[0]);
                  }
                }}
              />
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-xl p-6 text-center cursor-pointer bg-white transition-all"
              >
                <FileSpreadsheet className="w-8 h-8 text-indigo-600 mx-auto mb-2" />
                <p className="font-bold text-slate-800">
                  {pullFile ? pullFile.name : 'Nhấp để chọn file Excel (.xlsx) tải từ SharePoint'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {pullFile ? `${(pullFile.size / 1024).toFixed(1)} KB` : 'Dùng khi file SharePoint yêu cầu đăng nhập nội bộ'}
                </p>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleStartPullFile}
                  disabled={!pullFile || (pullStep > 0 && pullStep < 4)}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${pullStep > 0 && pullStep < 4 ? 'animate-spin' : ''}`} />
                  <span>Đồng Bộ Từ File Này</span>
                </button>
              </div>
            </div>
          )}

          {/* Progress Steps */}
          {pullStep > 0 && pullStep < 4 && (
            <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <span>Tiến Trình Kiểm Tra & Kéo Dữ Liệu:</span>
                <span className="text-indigo-600 font-mono">Đang thực hiện...</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className={`p-2 rounded-lg border ${pullStep >= 1 ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                  1. Kết nối SharePoint
                </div>
                <div className={`p-2 rounded-lg border ${pullStep >= 2 ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                  2. Đọc Kỹ Năng & Thành Viên
                </div>
                <div className={`p-2 rounded-lg border ${pullStep >= 3 ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-bold' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                  3. Đối Chiếu Thêm / Xóa
                </div>
              </div>
            </div>
          )}

          {/* Pull Result Box */}
          {pullResult && (
            <div className={`p-4 rounded-xl border animate-in fade-in ${
              pullResult.success ? 'bg-emerald-50/70 border-emerald-200' : 'bg-rose-50/70 border-rose-200'
            }`}>
              <div className="flex items-start gap-3">
                {pullResult.success ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 text-sm">
                      {pullResult.success ? 'Đồng Bộ Thành Công!' : 'Không Thể Tải File Từ SharePoint'}
                    </h4>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {new Date().toLocaleTimeString('vi-VN')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">
                    {pullResult.error || pullResult.message || (pullResult.changed ? 'Đã phát hiện thay đổi trên SharePoint và cập nhật vào ma trận web.' : 'Dữ liệu giữa SharePoint và Web đã hoàn toàn khớp nhau.')}
                  </p>

                  {/* Member Sync Verification Summary */}
                  {pullResult.success && (
                    <div className="mt-2 bg-white p-3 rounded-lg border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-800">
                          Kiểm tra thành viên từ file SharePoint:
                        </span>
                        <span className="font-mono font-bold text-indigo-700">
                          {pullResult.memberCount ?? pullResult.members?.length ?? 0} thành viên
                        </span>
                      </div>

                      {((pullResult.addedMembers && pullResult.addedMembers.length > 0) || (pullResult.removedMembers && pullResult.removedMembers.length > 0)) ? (
                        <div className="flex flex-wrap gap-1.5">
                          {pullResult.addedMembers?.map(m => (
                            <span key={`add-${m}`} className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-200 font-bold text-[11px]">
                              + Thêm: {m}
                            </span>
                          ))}
                          {pullResult.removedMembers?.map(m => (
                            <span key={`rem-${m}`} className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-200 font-bold text-[11px]">
                              − Xóa: {m}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          Không có thành viên thêm mới hoặc bị xóa. Danh sách thành viên khớp 100%.
                        </p>
                      )}
                    </div>
                  )}

                  {!pullResult.success && pullMode === 'url' && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPullMode('upload');
                          setPullResult(null);
                          setPullStep(0);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs shadow-xs transition-all cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Chuyển Sang Tải File Excel Từ Máy Tính</span>
                      </button>
                    </div>
                  )}

                  {/* Diff Items Details */}
                  {pullResult.diff && pullResult.diff.length > 0 && (
                    <div className="mt-3 bg-white p-3 rounded-lg border border-slate-200 max-h-48 overflow-y-auto space-y-1.5">
                      <span className="font-bold text-slate-800 text-[11px] block">
                        Chi tiết thay đổi kỹ năng ({pullResult.diff.length} mục):
                      </span>
                      {pullResult.diff.map((d, i) => (
                        <div key={i} className="text-[11px] text-slate-700 flex items-start gap-2">
                          <span className={`px-1.5 py-0.2 rounded font-mono font-bold text-[10px] shrink-0 ${
                            d.type === 'added'
                              ? 'bg-emerald-100 text-emerald-800'
                              : d.type === 'removed'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}>
                            {d.type === 'added' ? '+ Mới' : d.type === 'removed' ? '− Xóa' : 'Δ Sửa'}
                          </span>
                          <span><strong>{d.skill}</strong>: {d.changes.join(', ')}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            {syncState?.lastSyncTime || syncState?.lastCheckTime ? (
              <>
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Đồng bộ gần nhất: {syncState?.lastSyncTime || syncState?.lastCheckTime}</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Đồng bộ 1 chiều SharePoint ➔ Web · An toàn dữ liệu</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
