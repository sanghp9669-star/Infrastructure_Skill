import React, { useState } from 'react';
import { 
  CompetencyDef,
  CompetencyLevel,
  HeatmapConfig, 
  HeatmapDisplayStyle, 
  HeatmapIntensity
} from '../types/skills';
import { 
  Flame, 
  X, 
  Check, 
  Palette, 
  Eye, 
  RotateCcw, 
  Type
} from 'lucide-react';

export const DEFAULT_HEATMAP_CONFIG: HeatmapConfig = {
  enabled: true,
  theme: 'classic',
  intensity: 'medium',
  displayStyle: 'both',
  quickCycleMode: false,
  customLabels: {}
};

interface HeatmapConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: HeatmapConfig;
  competencyDefMap?: Record<CompetencyLevel, CompetencyDef>;
  onSaveConfig: (updated: HeatmapConfig) => void;
}

export const HeatmapConfigModal: React.FC<HeatmapConfigModalProps> = ({
  isOpen,
  onClose,
  config,
  competencyDefMap,
  onSaveConfig
}) => {
  const [tempConfig, setTempConfig] = useState<HeatmapConfig>(config);
  const [activeTab, setActiveTab] = useState<'theme' | 'labels'>('theme');

  // Sync state when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setTempConfig(config);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const handleApply = () => {
    onSaveConfig(tempConfig);
    onClose();
  };

  const handleReset = () => {
    setTempConfig(DEFAULT_HEATMAP_CONFIG);
  };

  // Preview mock styles based on tempConfig (synchronized with SkillMatrixTable)
  const getMockStyle = (lvl: CompetencyLevel) => {
    if (!tempConfig.enabled) {
      const outline: Record<CompetencyLevel, string> = {
        L0: 'bg-white text-rose-700 border border-rose-300 font-semibold',
        L1: 'bg-white text-amber-800 border border-amber-400 font-bold',
        L2: 'bg-white text-emerald-800 border border-emerald-400 font-bold',
        L3: 'bg-white text-sky-800 border border-sky-400 font-bold',
        L4: 'bg-white text-indigo-800 border border-indigo-400 font-bold',
        L5: 'bg-white text-purple-800 border border-purple-400 font-bold'
      };
      return {
        cell: 'bg-white',
        btn: outline[lvl]
      };
    }

    const { theme, intensity, displayStyle } = tempConfig;

    if (theme === 'classic') {
      if (lvl === 'L0') {
        return {
          cell: displayStyle === 'button_only' ? 'bg-white' : intensity === 'vivid' ? 'bg-rose-100/80' : 'bg-rose-50/70',
          btn: displayStyle === 'cell_only'
            ? 'bg-transparent text-rose-800 border border-transparent font-bold'
            : intensity === 'vivid'
            ? 'bg-gradient-to-b from-rose-100 to-rose-200 text-rose-950 border border-rose-400 font-bold shadow-xs'
            : 'bg-gradient-to-b from-rose-50 to-rose-100 text-rose-900 border border-rose-300 font-semibold shadow-2xs'
        };
      }
      if (lvl === 'L1') {
        return {
          cell: displayStyle === 'button_only'
            ? 'bg-white'
            : intensity === 'subtle'
            ? 'bg-amber-50/35'
            : intensity === 'vivid'
            ? 'bg-amber-100/80'
            : 'bg-amber-50/75',
          btn: displayStyle === 'cell_only'
            ? 'bg-transparent text-amber-900 border border-transparent font-bold'
            : intensity === 'subtle'
            ? 'bg-amber-50 text-amber-900 border border-amber-300 font-semibold'
            : intensity === 'vivid'
            ? 'bg-gradient-to-b from-amber-100 to-amber-200 text-amber-950 border border-amber-400 font-black shadow-xs'
            : 'bg-gradient-to-b from-amber-50 to-amber-100 text-amber-950 border border-amber-300 font-bold shadow-2xs'
        };
      }
      return {
        cell: displayStyle === 'button_only'
          ? 'bg-white'
          : intensity === 'subtle'
          ? 'bg-emerald-50/35'
          : intensity === 'vivid'
          ? 'bg-emerald-100/85'
          : 'bg-emerald-50/75',
        btn: displayStyle === 'cell_only'
          ? 'bg-transparent text-emerald-900 border border-transparent font-black'
          : intensity === 'subtle'
          ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 font-bold'
          : intensity === 'vivid'
          ? 'bg-gradient-to-b from-emerald-100 to-emerald-200 text-emerald-950 border border-emerald-500 font-black shadow-xs ring-1 ring-emerald-400'
          : 'bg-gradient-to-b from-emerald-50 to-emerald-100 text-emerald-950 border border-emerald-400 font-bold shadow-2xs ring-1 ring-emerald-300/40'
      };
    }

    if (theme === 'modern') {
      if (lvl === 'L0') {
        return {
          cell: displayStyle === 'button_only' ? 'bg-white' : 'bg-slate-100/75',
          btn: displayStyle === 'cell_only' ? 'text-slate-700 font-bold' : 'bg-slate-200 text-slate-800 border border-slate-300 font-semibold'
        };
      }
      if (lvl === 'L1') {
        return {
          cell: displayStyle === 'button_only' ? 'bg-white' : 'bg-sky-50/75',
          btn: displayStyle === 'cell_only' ? 'text-sky-900 font-bold' : 'bg-gradient-to-b from-sky-100 to-blue-100 text-sky-950 border border-sky-300 font-bold'
        };
      }
      return {
        cell: displayStyle === 'button_only' ? 'bg-white' : 'bg-teal-50/75',
        btn: displayStyle === 'cell_only' ? 'text-teal-900 font-black' : 'bg-gradient-to-b from-teal-100 to-emerald-100 text-teal-950 border border-teal-400 font-bold ring-1 ring-teal-300/40'
      };
    }

    if (theme === 'risk') {
      if (lvl === 'L0') {
        return {
          cell: displayStyle === 'button_only' ? 'bg-white' : 'bg-rose-100/65',
          btn: displayStyle === 'cell_only' ? 'text-rose-900 font-bold' : 'bg-gradient-to-b from-rose-100 to-rose-200 text-rose-950 border border-rose-400 font-bold'
        };
      }
      if (lvl === 'L1') {
        return {
          cell: displayStyle === 'button_only' ? 'bg-white' : 'bg-amber-100/60',
          btn: displayStyle === 'cell_only' ? 'text-amber-900 font-bold' : 'bg-gradient-to-b from-amber-100 to-amber-200 text-amber-950 border border-amber-400 font-bold'
        };
      }
      return {
        cell: displayStyle === 'button_only' ? 'bg-white' : 'bg-emerald-100/60',
        btn: displayStyle === 'cell_only' ? 'text-emerald-900 font-black' : 'bg-gradient-to-b from-emerald-100 to-emerald-200 text-emerald-950 border border-emerald-400 font-bold ring-1 ring-emerald-300/40'
      };
    }

    // High Contrast
    if (lvl === 'L0') {
      return {
        cell: 'bg-rose-100/90',
        btn: 'bg-rose-500 text-white border-2 border-rose-700 font-black'
      };
    }
    if (lvl === 'L1') {
      return {
        cell: 'bg-amber-100/90',
        btn: 'bg-amber-400 text-amber-950 border-2 border-amber-600 font-black'
      };
    }
    return {
      cell: 'bg-emerald-100/90',
      btn: 'bg-emerald-500 text-white border-2 border-emerald-700 font-black'
    };
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 no-print animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-xs">
              <Flame className="w-5 h-5 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Chỉnh Sửa & Tùy Biến Heatmap Năng Lực
                </h2>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  tempConfig.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                }`}>
                  {tempConfig.enabled ? 'Đang Bật' : 'Tắt'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Tùy chỉnh bảng màu gradient, cường độ hiển thị và nhãn cấp độ
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center px-6 pt-3 border-b border-slate-200 bg-white gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('theme')}
            className={`flex items-center gap-1.5 pb-2.5 px-3 text-xs font-bold border-b-2 transition-all ${
              activeTab === 'theme'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Dải Màu & Cường Độ</span>
          </button>


          <button
            type="button"
            onClick={() => setActiveTab('labels')}
            className={`flex items-center gap-1.5 pb-2.5 px-3 text-xs font-bold border-b-2 transition-all ${
              activeTab === 'labels'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Nhãn Cấp Độ (L0 - L2)</span>
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          
          {/* Global Enable / Disable Switch */}
          <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <div>
              <span className="font-bold text-slate-900 text-xs block">
                Kích Hoạt Heatmap Năng Lực Toàn Bảng
              </span>
              <span className="text-[11px] text-slate-500">
                Áp dụng màu sắc phân tầng trực quan cho các ô đánh giá kỹ sư trong bảng ma trận
              </span>
            </div>

            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={tempConfig.enabled}
                onChange={e => setTempConfig({ ...tempConfig, enabled: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
            </label>
          </div>

          {activeTab === 'theme' && (
            <div className="space-y-5">
              {/* 1. Theme Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-indigo-600" />
                  <span>1. Chọn Bảng Màu Heatmap (Color Theme):</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Theme 1: Classic */}
                  <div
                    onClick={() => setTempConfig({ ...tempConfig, theme: 'classic' })}
                    className={`p-3 rounded-xl border-2 cursor-pointer transition-all ${
                      tempConfig.theme === 'classic'
                        ? 'border-indigo-600 bg-indigo-50/30 shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs text-slate-900">
                        🌿 Chuẩn Tinh Tế (Classic Gradient)
                      </span>
                      {tempConfig.theme === 'classic' && (
                        <Check className="w-4 h-4 text-indigo-600" />
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 block mb-2">
                      L0 Hồng san hô · L1 Vàng cam · L2 Xanh lục bảo
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] bg-rose-100 text-rose-900 border border-rose-300 font-semibold">L0</span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-amber-100 text-amber-950 border border-amber-300 font-bold">L1</span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-950 border border-emerald-400 font-bold">L2</span>
                    </div>
                  </div>

                  {/* Theme 2: Modern Sky - Teal */}
                  <div
                    onClick={() => setTempConfig({ ...tempConfig, theme: 'modern' })}
                    className={`p-3 rounded-xl border-2 cursor-pointer transition-all ${
                      tempConfig.theme === 'modern'
                        ? 'border-indigo-600 bg-indigo-50/30 shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs text-slate-900">
                        ⚡ Công Nghệ Hiện Đại (Modern Sky - Teal)
                      </span>
                      {tempConfig.theme === 'modern' && (
                        <Check className="w-4 h-4 text-indigo-600" />
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 block mb-2">
                      L0 Slate · L1 Xanh lam Sky · L2 Xanh lam Teal
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] bg-slate-200 text-slate-800 border border-slate-300 font-semibold">L0</span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-sky-100 text-sky-950 border border-sky-300 font-bold">L1</span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-teal-100 text-teal-950 border border-teal-400 font-bold">L2</span>
                    </div>
                  </div>

                  {/* Theme 3: Risk Warning */}
                  <div
                    onClick={() => setTempConfig({ ...tempConfig, theme: 'risk' })}
                    className={`p-3 rounded-xl border-2 cursor-pointer transition-all ${
                      tempConfig.theme === 'risk'
                        ? 'border-indigo-600 bg-indigo-50/30 shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs text-slate-900">
                        🚨 Cảnh Báo Rủi Ro (Risk Audit Alert)
                      </span>
                      {tempConfig.theme === 'risk' && (
                        <Check className="w-4 h-4 text-indigo-600" />
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 block mb-2">
                      L0 Hồng cảnh báo · L1 Vàng chú ý · L2 Xanh an toàn
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] bg-rose-200 text-rose-950 border border-rose-400 font-bold">L0</span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-amber-200 text-amber-950 border border-amber-400 font-bold">L1</span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-200 text-emerald-950 border border-emerald-400 font-bold">L2</span>
                    </div>
                  </div>

                  {/* Theme 4: High Contrast */}
                  <div
                    onClick={() => setTempConfig({ ...tempConfig, theme: 'high_contrast' })}
                    className={`p-3 rounded-xl border-2 cursor-pointer transition-all ${
                      tempConfig.theme === 'high_contrast'
                        ? 'border-indigo-600 bg-indigo-50/30 shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs text-slate-900">
                        🎯 Tương Phản Cao (High Contrast)
                      </span>
                      {tempConfig.theme === 'high_contrast' && (
                        <Check className="w-4 h-4 text-indigo-600" />
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 block mb-2">
                      Viền đậm nét, màu khối rõ ràng cho người mắt kém
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] bg-rose-500 text-white border-2 border-rose-700 font-black">L0</span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-amber-400 text-amber-950 border-2 border-amber-600 font-black">L1</span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500 text-white border-2 border-emerald-700 font-black">L2</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Intensity & Display Style */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Intensity */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <label className="block text-xs font-bold text-slate-800">
                    2. Cường Độ Màu (Intensity):
                  </label>
                  <div className="space-y-1.5">
                    {[
                      { id: 'subtle', name: 'Nhẹ nhàng, dịu mắt (Subtle 25%)', desc: 'Tối ưu khi xem bảng dữ liệu lớn trong nhiều giờ' },
                      { id: 'medium', name: 'Tiêu chuẩn cân bằng (Medium 50%)', desc: 'Hiển thị hài hòa, dễ phân biệt cấp độ' },
                      { id: 'vivid', name: 'Rõ nét, nổi bật (Vivid 80%)', desc: 'Độ tương phản cao, làm nổi bật ngay các ô L2' }
                    ].map(opt => (
                      <label
                        key={opt.id}
                        className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer select-none transition-all ${
                          tempConfig.intensity === opt.id
                            ? 'bg-white border-indigo-500 font-semibold text-indigo-950 shadow-2xs'
                            : 'bg-white/60 border-slate-200 text-slate-600 hover:bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="intensity"
                          checked={tempConfig.intensity === opt.id}
                          onChange={() => setTempConfig({ ...tempConfig, intensity: opt.id as HeatmapIntensity })}
                          className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div>
                          <span className="block font-bold">{opt.name}</span>
                          <span className="text-[10px] text-slate-400 block">{opt.desc}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Display Style */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <label className="block text-xs font-bold text-slate-800">
                    3. Kiểu Tô Màu (Display Style):
                  </label>
                  <div className="space-y-1.5">
                    {[
                      { id: 'both', name: 'Cả Nền Ô & Nút Bấm (Khuyên dùng)', desc: 'Nền ô đổi màu nhẹ kết hợp nút bấm gradient' },
                      { id: 'button_only', name: 'Chỉ Tô Màu Nút Bấm (Badge Only)', desc: 'Nền ô màu trắng thông thoáng, chỉ nổi bật nhãn L0-L2' },
                      { id: 'cell_only', name: 'Chỉ Tô Màu Nền Ô (Cell Only)', desc: 'Nút bấm tối giản không viền, toàn bộ ô mang dải màu' }
                    ].map(opt => (
                      <label
                        key={opt.id}
                        className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer select-none transition-all ${
                          tempConfig.displayStyle === opt.id
                            ? 'bg-white border-indigo-500 font-semibold text-indigo-950 shadow-2xs'
                            : 'bg-white/60 border-slate-200 text-slate-600 hover:bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="displayStyle"
                          checked={tempConfig.displayStyle === opt.id}
                          onChange={() => setTempConfig({ ...tempConfig, displayStyle: opt.id as HeatmapDisplayStyle })}
                          className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div>
                          <span className="block font-bold">{opt.name}</span>
                          <span className="text-[10px] text-slate-400 block">{opt.desc}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'labels' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600">
                Tùy chỉnh tên hiển thị của các cấp độ năng lực để phù hợp với ngôn ngữ báo cáo nội bộ của từng phòng ban:
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded text-[10px] bg-rose-100 text-rose-900 border border-rose-300 flex items-center justify-center font-bold">L0</span>
                    <span>Tên hiển thị Cấp độ L0:</span>
                  </label>
                  <input
                    type="text"
                    placeholder={competencyDefMap?.L0?.name || 'L0'}
                    value={tempConfig.customLabels?.L0 ?? ''}
                    onChange={e => setTempConfig({
                      ...tempConfig,
                      customLabels: { ...tempConfig.customLabels, L0: e.target.value }
                    })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded text-[10px] bg-amber-100 text-amber-950 border border-amber-300 flex items-center justify-center font-bold">L1</span>
                    <span>Tên hiển thị Cấp độ L1:</span>
                  </label>
                  <input
                    type="text"
                    placeholder={competencyDefMap?.L1?.name || 'L1'}
                    value={tempConfig.customLabels?.L1 ?? ''}
                    onChange={e => setTempConfig({
                      ...tempConfig,
                      customLabels: { ...tempConfig.customLabels, L1: e.target.value }
                    })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded text-[10px] bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center justify-center font-bold">L2</span>
                    <span>Tên hiển thị Cấp độ L2:</span>
                  </label>
                  <input
                    type="text"
                    placeholder={competencyDefMap?.L2?.name || 'L2'}
                    value={tempConfig.customLabels?.L2 ?? ''}
                    onChange={e => setTempConfig({
                      ...tempConfig,
                      customLabels: { ...tempConfig.customLabels, L2: e.target.value }
                    })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Live Preview Box */}
          <div className="p-4 bg-slate-100 rounded-xl border border-slate-200/90 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-indigo-600" />
                <span>Xem Trước Hiển Thị Trực Quan (Live Preview):</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Chế độ: <strong>Chỉ Xem</strong>
              </span>
            </div>

            <div className="bg-white p-3 rounded-lg border border-slate-200 flex items-center justify-around gap-4 text-xs">
              {(['L0', 'L1', 'L2'] as const).map(lvl => {
                const s = getMockStyle(lvl);
                const label = tempConfig.customLabels?.[lvl] || competencyDefMap?.[lvl]?.name || lvl;

                return (
                  <div key={lvl} className={`p-3 rounded-lg border text-center flex-1 transition-all ${s.cell}`}>
                    <span className="text-[10px] text-slate-400 block mb-1">Mức {lvl}</span>
                    <button
                      type="button"
                      className={`w-16 py-1 mx-auto rounded text-xs block transition-all ${s.btn}`}
                    >
                      {lvl}
                    </button>
                    <span className="text-[10px] text-slate-600 block mt-1 font-medium truncate" title={label}>
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>Mặc Định</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-all active:scale-95"
            >
              <Check className="w-4 h-4" />
              <span>Lưu & Áp Dụng Heatmap</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
