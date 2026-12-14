import React from 'react';
import { SharePointCompetencyDef } from '../types/skills';
import { getLevelVisualMeta } from '../utils/competencyUtils';
import { X, BookOpen, FileSpreadsheet, Info } from 'lucide-react';

interface CompetencyDefinitionModalProps {
  isOpen: boolean;
  onClose: () => void;
  competencyDefs: SharePointCompetencyDef[];
  onExportExcel?: () => void;
}

export const CompetencyDefinitionModal: React.FC<CompetencyDefinitionModalProps> = ({
  isOpen,
  onClose,
  competencyDefs,
  onExportExcel
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-xs">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Khung Tiêu Chuẩn Năng Lực (Sheet Competency Definition)
              </h3>
              <p className="text-[11px] text-slate-500">
                Hiển thị nguyên bản từ sheet Competency Definition trong file Excel SharePoint
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs text-slate-700 flex-1">
          {competencyDefs.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <Info className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="font-semibold text-slate-700">
                Chưa có dữ liệu bảng Competency Definition từ file SharePoint.
              </p>
              <p className="text-[11px] text-slate-500">
                Vui lòng nhấn nút &quot;Update&quot; để cập nhật từ file Excel gốc trên SharePoint.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {competencyDefs.map(def => {
                const meta = getLevelVisualMeta(def.level);
                return (
                  <div
                    key={def.level}
                    className={`p-4 rounded-xl border flex items-start gap-4 ${
                      meta ? meta.cardClass : 'bg-slate-50/90 border-slate-200'
                    }`}
                  >
                    <span
                      className={`px-3 py-1.5 rounded-lg font-mono font-black text-sm border shrink-0 shadow-2xs ${
                        meta
                          ? `${meta.bgClass} ${meta.textClass} ${meta.borderClass}`
                          : 'bg-slate-100 text-slate-800 border-slate-300'
                      }`}
                    >
                      {def.level}
                    </span>
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-slate-900 text-sm">{def.name || def.level}</h4>
                        <span className="text-[11px] font-mono font-bold text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200 shrink-0">
                          Điểm: {def.score}
                        </span>
                      </div>
                      {def.description && (
                        <p className="text-xs text-slate-600 leading-relaxed">{def.description}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-slate-500 text-[11px]">
            Nguồn: File Excel SharePoint ({competencyDefs.length} cấp độ)
          </span>

          <div className="flex items-center gap-2">
            {onExportExcel && (
              <button
                type="button"
                onClick={onExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors shadow-2xs"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Xuất Excel</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-xs"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
