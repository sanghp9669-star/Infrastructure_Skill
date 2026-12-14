import React, { useState } from 'react';
import {
  CompetencyDef,
  CompetencyLevel,
  HeatmapConfig,
  SharePointCompetencyDef,
  SkillItem,
  TeamMember
} from '../types/skills';
import {
  buildCompetencyDefMap,
  computeSkillStats,
  getActiveCompetencyLevels,
  getEvaluatedScore,
  normalizeRating
} from '../utils/competencyUtils';
import { DEFAULT_HEATMAP_CONFIG } from './HeatmapConfigModal';
import {
  ChevronDown,
  ChevronRight,
  ArrowDownUp,
  BookOpen,
  Flame,
  Sliders,
  Palette,
  Clock,
  Lock
} from 'lucide-react';

/**
 * Dynamic Heatmap visual encoding for Skill Matrix ratings (L0 - L5) supporting
 * customizable themes (classic, modern, risk, high_contrast), intensity, and display style.
 * Guarantees each level has a distinct color even when cell-fill heatmap is toggled off.
 */
export const getHeatmapStyle = (
  level: CompetencyLevel | string,
  configInput: HeatmapConfig | boolean = true
) => {
  const config: HeatmapConfig = typeof configInput === 'boolean'
    ? { ...DEFAULT_HEATMAP_CONFIG, enabled: configInput }
    : configInput || DEFAULT_HEATMAP_CONFIG;

  const normLevel = normalizeRating(level) || 'L0';

  if (!config.enabled) {
    const cleanOutline: Record<CompetencyLevel, string> = {
      L0: 'bg-white text-rose-700 border border-rose-300 font-semibold',
      L1: 'bg-white text-amber-800 border border-amber-400 font-bold',
      L2: 'bg-white text-emerald-800 border border-emerald-400 font-bold',
      L3: 'bg-white text-sky-800 border border-sky-400 font-bold',
      L4: 'bg-white text-indigo-800 border border-indigo-400 font-bold',
      L5: 'bg-white text-purple-800 border border-purple-400 font-bold'
    };
    return {
      cellBg: 'bg-white',
      buttonClass: cleanOutline[normLevel]
    };
  }

  const { theme = 'classic', intensity = 'medium', displayStyle = 'both' } = config;

  if (theme === 'classic') {
    const classicPalettes: Record<CompetencyLevel, {
      cellSubtle: string; cellMed: string; cellVivid: string;
      textOnly: string; btnSubtle: string; btnMed: string; btnVivid: string;
    }> = {
      L0: {
        cellSubtle: 'bg-rose-50/35 group-hover:bg-rose-50/60',
        cellMed: 'bg-rose-50/70 group-hover:bg-rose-100/60',
        cellVivid: 'bg-rose-100/80 group-hover:bg-rose-200/60',
        textOnly: 'text-rose-800 font-bold',
        btnSubtle: 'bg-rose-50 text-rose-800 border border-rose-200 font-semibold shadow-2xs',
        btnMed: 'bg-gradient-to-b from-rose-50 to-rose-100 text-rose-900 border border-rose-300 font-semibold shadow-2xs',
        btnVivid: 'bg-gradient-to-b from-rose-100 to-rose-200 text-rose-950 border border-rose-400 font-bold shadow-xs'
      },
      L1: {
        cellSubtle: 'bg-amber-50/35 group-hover:bg-amber-50/60',
        cellMed: 'bg-amber-50/75 group-hover:bg-amber-100/60',
        cellVivid: 'bg-amber-100/80 group-hover:bg-amber-200/60',
        textOnly: 'text-amber-900 font-bold',
        btnSubtle: 'bg-amber-50 text-amber-900 border border-amber-300 font-semibold shadow-2xs',
        btnMed: 'bg-gradient-to-b from-amber-50 to-amber-100 text-amber-950 border border-amber-300 font-bold shadow-2xs',
        btnVivid: 'bg-gradient-to-b from-amber-100 to-amber-200 text-amber-950 border border-amber-400 font-black shadow-xs'
      },
      L2: {
        cellSubtle: 'bg-emerald-50/35 group-hover:bg-emerald-50/60',
        cellMed: 'bg-emerald-50/75 group-hover:bg-emerald-100/60',
        cellVivid: 'bg-emerald-100/85 group-hover:bg-emerald-200/65',
        textOnly: 'text-emerald-900 font-black',
        btnSubtle: 'bg-emerald-50 text-emerald-900 border border-emerald-300 font-bold shadow-2xs',
        btnMed: 'bg-gradient-to-b from-emerald-50 to-emerald-100 text-emerald-950 border border-emerald-400 font-bold shadow-2xs ring-1 ring-emerald-300/40',
        btnVivid: 'bg-gradient-to-b from-emerald-100 to-emerald-200 text-emerald-950 border border-emerald-500 font-black shadow-xs ring-1 ring-emerald-400'
      },
      L3: {
        cellSubtle: 'bg-sky-50/35 group-hover:bg-sky-50/60',
        cellMed: 'bg-sky-50/75 group-hover:bg-sky-100/60',
        cellVivid: 'bg-sky-100/85 group-hover:bg-sky-200/65',
        textOnly: 'text-sky-900 font-black',
        btnSubtle: 'bg-sky-50 text-sky-900 border border-sky-300 font-bold shadow-2xs',
        btnMed: 'bg-gradient-to-b from-sky-50 to-sky-100 text-sky-950 border border-sky-400 font-bold shadow-2xs ring-1 ring-sky-300/40',
        btnVivid: 'bg-gradient-to-b from-sky-100 to-sky-200 text-sky-950 border border-sky-500 font-black shadow-xs ring-1 ring-sky-400'
      },
      L4: {
        cellSubtle: 'bg-indigo-50/35 group-hover:bg-indigo-50/60',
        cellMed: 'bg-indigo-50/75 group-hover:bg-indigo-100/60',
        cellVivid: 'bg-indigo-100/85 group-hover:bg-indigo-200/65',
        textOnly: 'text-indigo-900 font-black',
        btnSubtle: 'bg-indigo-50 text-indigo-900 border border-indigo-300 font-bold shadow-2xs',
        btnMed: 'bg-gradient-to-b from-indigo-50 to-indigo-100 text-indigo-950 border border-indigo-400 font-bold shadow-2xs ring-1 ring-indigo-300/40',
        btnVivid: 'bg-gradient-to-b from-indigo-100 to-indigo-200 text-indigo-950 border border-indigo-500 font-black shadow-xs ring-1 ring-indigo-400'
      },
      L5: {
        cellSubtle: 'bg-purple-50/35 group-hover:bg-purple-50/60',
        cellMed: 'bg-purple-50/75 group-hover:bg-purple-100/60',
        cellVivid: 'bg-purple-100/85 group-hover:bg-purple-200/65',
        textOnly: 'text-purple-900 font-black',
        btnSubtle: 'bg-purple-50 text-purple-900 border border-purple-300 font-bold shadow-2xs',
        btnMed: 'bg-gradient-to-b from-purple-50 to-purple-100 text-purple-950 border border-purple-400 font-bold shadow-2xs ring-1 ring-purple-300/40',
        btnVivid: 'bg-gradient-to-b from-purple-100 to-purple-200 text-purple-950 border border-purple-500 font-black shadow-xs ring-1 ring-purple-400'
      }
    };

    const p = classicPalettes[normLevel];
    const cellBg = displayStyle === 'button_only'
      ? 'bg-transparent group-hover:bg-slate-50/70'
      : intensity === 'subtle'
      ? p.cellSubtle
      : intensity === 'vivid'
      ? p.cellVivid
      : p.cellMed;

    const buttonClass = displayStyle === 'cell_only'
      ? p.textOnly
      : intensity === 'subtle'
      ? p.btnSubtle
      : intensity === 'vivid'
      ? p.btnVivid
      : p.btnMed;

    return { cellBg, buttonClass };
  }

  if (theme === 'modern') {
    const modernPalettes: Record<CompetencyLevel, { cell: string; textOnly: string; btn: string }> = {
      L0: {
        cell: 'bg-slate-100/75 group-hover:bg-slate-200/60',
        textOnly: 'text-slate-700 font-bold',
        btn: 'bg-slate-200 text-slate-800 border border-slate-300 font-semibold'
      },
      L1: {
        cell: 'bg-sky-50/75 group-hover:bg-sky-100/70',
        textOnly: 'text-sky-900 font-bold',
        btn: 'bg-gradient-to-b from-sky-100 to-blue-100 text-sky-950 border border-sky-300 font-bold shadow-2xs'
      },
      L2: {
        cell: 'bg-teal-50/75 group-hover:bg-teal-100/70',
        textOnly: 'text-teal-900 font-black',
        btn: 'bg-gradient-to-b from-teal-100 to-emerald-100 text-teal-950 border border-teal-400 font-bold shadow-2xs ring-1 ring-teal-300/40'
      },
      L3: {
        cell: 'bg-indigo-50/75 group-hover:bg-indigo-100/70',
        textOnly: 'text-indigo-900 font-black',
        btn: 'bg-gradient-to-b from-indigo-100 to-violet-100 text-indigo-950 border border-indigo-400 font-bold shadow-2xs'
      },
      L4: {
        cell: 'bg-violet-50/75 group-hover:bg-violet-100/70',
        textOnly: 'text-violet-900 font-black',
        btn: 'bg-gradient-to-b from-violet-100 to-purple-100 text-violet-950 border border-violet-400 font-bold shadow-2xs'
      },
      L5: {
        cell: 'bg-fuchsia-50/75 group-hover:bg-fuchsia-100/70',
        textOnly: 'text-fuchsia-900 font-black',
        btn: 'bg-gradient-to-b from-fuchsia-100 to-pink-100 text-fuchsia-950 border border-fuchsia-400 font-bold shadow-2xs'
      }
    };
    const p = modernPalettes[normLevel];
    return {
      cellBg: displayStyle === 'button_only' ? 'bg-transparent group-hover:bg-slate-50/70' : p.cell,
      buttonClass: displayStyle === 'cell_only' ? p.textOnly : p.btn
    };
  }

  if (theme === 'risk') {
    const riskPalettes: Record<CompetencyLevel, { cell: string; textOnly: string; btn: string }> = {
      L0: {
        cell: 'bg-rose-100/65 group-hover:bg-rose-100/90',
        textOnly: 'text-rose-900 font-bold',
        btn: 'bg-gradient-to-b from-rose-100 to-rose-200 text-rose-950 border border-rose-400 font-bold shadow-2xs'
      },
      L1: {
        cell: 'bg-amber-100/60 group-hover:bg-amber-100/85',
        textOnly: 'text-amber-900 font-bold',
        btn: 'bg-gradient-to-b from-amber-100 to-amber-200 text-amber-950 border border-amber-400 font-bold shadow-2xs'
      },
      L2: {
        cell: 'bg-emerald-100/60 group-hover:bg-emerald-100/85',
        textOnly: 'text-emerald-900 font-black',
        btn: 'bg-gradient-to-b from-emerald-100 to-emerald-200 text-emerald-950 border border-emerald-400 font-bold shadow-2xs ring-1 ring-emerald-300/40'
      },
      L3: {
        cell: 'bg-cyan-100/60 group-hover:bg-cyan-100/85',
        textOnly: 'text-cyan-900 font-black',
        btn: 'bg-gradient-to-b from-cyan-100 to-cyan-200 text-cyan-950 border border-cyan-400 font-bold shadow-2xs'
      },
      L4: {
        cell: 'bg-blue-100/60 group-hover:bg-blue-100/85',
        textOnly: 'text-blue-900 font-black',
        btn: 'bg-gradient-to-b from-blue-100 to-blue-200 text-blue-950 border border-blue-400 font-bold shadow-2xs'
      },
      L5: {
        cell: 'bg-purple-100/60 group-hover:bg-purple-100/85',
        textOnly: 'text-purple-900 font-black',
        btn: 'bg-gradient-to-b from-purple-100 to-purple-200 text-purple-950 border border-purple-400 font-bold shadow-2xs'
      }
    };
    const p = riskPalettes[normLevel];
    return {
      cellBg: displayStyle === 'button_only' ? 'bg-transparent group-hover:bg-slate-50/70' : p.cell,
      buttonClass: displayStyle === 'cell_only' ? p.textOnly : p.btn
    };
  }

  // High Contrast
  const highContrastPalettes: Record<CompetencyLevel, { cellBg: string; buttonClass: string }> = {
    L0: {
      cellBg: 'bg-rose-100/90 group-hover:bg-rose-200/80',
      buttonClass: 'bg-rose-500 text-white border-2 border-rose-700 font-black shadow-xs'
    },
    L1: {
      cellBg: 'bg-amber-100/90 group-hover:bg-amber-200/80',
      buttonClass: 'bg-amber-400 text-amber-950 border-2 border-amber-600 font-black shadow-xs'
    },
    L2: {
      cellBg: 'bg-emerald-100/90 group-hover:bg-emerald-200/80',
      buttonClass: 'bg-emerald-500 text-white border-2 border-emerald-700 font-black shadow-xs'
    },
    L3: {
      cellBg: 'bg-sky-100/90 group-hover:bg-sky-200/80',
      buttonClass: 'bg-sky-500 text-white border-2 border-sky-700 font-black shadow-xs'
    },
    L4: {
      cellBg: 'bg-indigo-100/90 group-hover:bg-indigo-200/80',
      buttonClass: 'bg-indigo-600 text-white border-2 border-indigo-800 font-black shadow-xs'
    },
    L5: {
      cellBg: 'bg-purple-100/90 group-hover:bg-purple-200/80',
      buttonClass: 'bg-purple-600 text-white border-2 border-purple-800 font-black shadow-xs'
    }
  };
  return highContrastPalettes[normLevel];
};

interface SkillMatrixTableProps {
  skills: SkillItem[];
  members: TeamMember[];
  competencyDefs?: SharePointCompetencyDef[];
  groupByDomain: boolean;
  setGroupByDomain: (val: boolean) => void;
  onSelectMember?: (memberName: string) => void;
  onOpenSortModal: () => void;
  onOpenCompetencyModal?: () => void;
  heatmapConfig?: HeatmapConfig;
  onUpdateHeatmapConfig?: (config: HeatmapConfig) => void;
  onOpenHeatmapConfigModal?: () => void;
}

export const SkillMatrixTable: React.FC<SkillMatrixTableProps> = ({
  skills,
  members,
  competencyDefs,
  groupByDomain,
  setGroupByDomain,
  onSelectMember,
  onOpenSortModal,
  onOpenCompetencyModal,
  heatmapConfig,
  onUpdateHeatmapConfig,
  onOpenHeatmapConfigModal
}) => {
  const [collapsedDomains, setCollapsedDomains] = useState<Record<string, boolean>>({});
  const [internalHeatmapMode, setInternalHeatmapMode] = useState<boolean>(true);
  const competencyDefMap = buildCompetencyDefMap(competencyDefs);

  const effectiveHeatmapConfig = heatmapConfig || {
    ...DEFAULT_HEATMAP_CONFIG,
    enabled: internalHeatmapMode
  };

  const isHeatmapActive = effectiveHeatmapConfig.enabled;

  const handleToggleHeatmap = () => {
    if (onUpdateHeatmapConfig && heatmapConfig) {
      onUpdateHeatmapConfig({ ...heatmapConfig, enabled: !heatmapConfig.enabled });
    } else {
      setInternalHeatmapMode(!internalHeatmapMode);
    }
  };

  const handleSelectTheme = (theme: 'classic' | 'modern' | 'risk' | 'high_contrast') => {
    if (onUpdateHeatmapConfig && heatmapConfig) {
      onUpdateHeatmapConfig({ ...heatmapConfig, theme, enabled: true });
    }
  };

  const toggleDomain = (domain: string) => {
    setCollapsedDomains(prev => ({ ...prev, [domain]: !prev[domain] }));
  };

  const domains = Array.from(new Set(skills.map(s => s.domain)));
  const competencyLevels = getActiveCompetencyLevels(competencyDefs, skills);
  const totalColumns = members.length + (groupByDomain ? 6 : 7);

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
      {/* Top Action Bar: Read-Only Badge, Sort, Sync SharePoint, Heatmap Display Controls */}
      <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-200/70 border border-slate-300/80 rounded-lg">
            <Lock className="w-3.5 h-3.5 text-slate-600" />
            <span>Chế Độ Chỉ Xem</span>
          </div>

          <button
            onClick={onOpenSortModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors shadow-2xs cursor-pointer"
            title="Sắp xếp thứ tự hiển thị kỹ năng"
          >
            <ArrowDownUp className="w-3.5 h-3.5 text-slate-500" />
            <span>Sắp Xếp Hiển Thị</span>
          </button>
        </div>

        {/* View Options: Heatmap display controls & Group by domain */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 shadow-2xs">
            <button
              type="button"
              onClick={handleToggleHeatmap}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                isHeatmapActive
                  ? 'bg-amber-50 border border-amber-300 text-amber-900 shadow-2xs ring-1 ring-amber-200/60'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Bật hoặc tắt màu sắc trực quan thể hiện cấp độ L0-L2"
            >
              <Flame className={`w-3.5 h-3.5 ${isHeatmapActive ? 'text-amber-500 fill-amber-500' : 'text-slate-400'}`} />
              <span>Màu Sắc: {isHeatmapActive ? 'Bật' : 'Tắt'}</span>
            </button>

            {onOpenHeatmapConfigModal && (
              <button
                type="button"
                onClick={onOpenHeatmapConfigModal}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 rounded-md transition-all border border-indigo-100 cursor-pointer"
                title="Tùy chỉnh tông màu hiển thị"
              >
                <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                <span>Tùy Chỉnh Màu</span>
              </button>
            )}
          </div>

          <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-semibold select-none bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs shadow-2xs">
            <input
              type="checkbox"
              checked={groupByDomain}
              onChange={e => setGroupByDomain(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-indigo-500"
            />
            <span>Gom Nhóm Kỹ Năng ({domains.length})</span>
          </label>
        </div>
      </div>

      {/* Sub-toolbar: Legend with Heatmap Intensity Spectrum & Theme Switcher */}
      <div className="px-4 py-2 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 font-semibold text-slate-600 text-[11px] mr-1">
            <Flame className={`w-3.5 h-3.5 ${isHeatmapActive ? 'text-amber-500 fill-amber-500' : 'text-slate-400'}`} />
            <span>Dải màu ({effectiveHeatmapConfig.theme}):</span>
          </div>
          {competencyLevels.map(lvl => {
            const def = competencyDefMap[lvl];
            const hStyle = getHeatmapStyle(lvl, effectiveHeatmapConfig);
            const customLabel = effectiveHeatmapConfig.customLabels?.[lvl] || def.name;
            return (
              <button
                type="button"
                key={lvl}
                onClick={onOpenCompetencyModal}
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] border transition-transform hover:scale-105 cursor-pointer ${hStyle.buttonClass}`}
                title={`${lvl}: ${customLabel}${def.description ? `\n${def.description}` : ''}`}
              >
                <strong>{lvl}</strong>
                <span className="opacity-95">{customLabel}</span>
              </button>
            );
          })}

          {/* Theme Quick Switcher */}
          <div className="hidden md:flex items-center gap-1 pl-2 border-l border-slate-200 text-[11px]">
            <span className="text-slate-400">Màu:</span>
            {(['classic', 'modern', 'risk', 'high_contrast'] as const).map(th => {
              const themeNames = {
                classic: '🌿 Tinh Tế',
                modern: '⚡ Sky',
                risk: '🚨 Báo Động',
                high_contrast: '🔲 Tương Phản'
              };
              const isActive = effectiveHeatmapConfig.theme === th;
              return (
                <button
                  key={th}
                  type="button"
                  onClick={() => handleSelectTheme(th)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {themeNames[th]}
                </button>
              );
            })}
          </div>

          {onOpenHeatmapConfigModal && (
            <button
              type="button"
              onClick={onOpenHeatmapConfigModal}
              className="inline-flex items-center gap-1 ml-1 text-[11px] font-bold text-amber-800 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 px-2 py-0.5 rounded border border-amber-200 transition-colors cursor-pointer"
              title="Mở bảng tùy chỉnh màu hiển thị"
            >
              <Palette className="w-3 h-3 text-amber-600" />
              <span>Chỉnh Sửa Dải Màu</span>
            </button>
          )}

          {onOpenCompetencyModal && (
            <button
              type="button"
              onClick={onOpenCompetencyModal}
              className="inline-flex items-center gap-1 ml-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline decoration-indigo-300 transition-colors cursor-pointer"
              title="Mở xem bảng tiêu chuẩn năng lực L0 - L2 chuẩn thực hành Lab"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Khung L0-L2</span>
            </button>
          )}
        </div>

        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <Lock className="w-3 h-3 text-slate-400" />
          <span>Chỉ xem · Dữ liệu đồng bộ từ SharePoint</span>
        </div>
      </div>

      {/* Main Responsive Data Grid (Read-Only) */}
      <div className="overflow-x-auto max-h-[700px] overflow-y-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-20 bg-slate-100 text-slate-700 border-b border-slate-300 font-semibold shadow-2xs">
            <tr>
              <th className="py-2.5 px-2 w-12 text-center text-slate-500 bg-slate-100 sticky left-0 z-30 border-r border-slate-200">
                <span className="text-[11px] font-semibold text-slate-600">#</span>
              </th>
              {!groupByDomain && (
                <th className="py-2.5 px-3 w-36 whitespace-nowrap border-r border-slate-200">
                  Nhóm Kỹ Năng
                </th>
              )}
              <th className="py-2.5 px-3 min-w-[220px] whitespace-nowrap border-r border-slate-200 bg-slate-100 sticky left-12 z-30 shadow-xs">
                Tên Kỹ Năng
              </th>

              {/* Members Columns */}
              {members.map(m => (
                <th
                  key={m.name}
                  onClick={() => onSelectMember && onSelectMember(m.name)}
                  className="py-2.5 px-2 text-center w-20 min-w-[76px] cursor-pointer hover:bg-slate-200/80 transition-colors border-r border-slate-200"
                  title={`Xem hồ sơ đánh giá kỹ năng của ${m.name}`}
                >
                  <div className="font-bold text-slate-900 leading-tight py-1">{m.name}</div>
                </th>
              ))}

              {/* Roles */}
              <th className="py-2.5 px-2 text-center w-24 border-r border-slate-200" title="Người phụ trách chính của kỹ năng">
                Phụ Trách
              </th>
              <th className="py-2.5 px-2 text-center w-24 border-r border-slate-200" title="Người hỗ trợ hoặc dự phòng">
                Dự Phòng
              </th>
              <th className="py-2.5 px-2 text-center w-24 border-r border-slate-200" title="Người giỏi nhất / chuyên gia">
                Chuyên Gia
              </th>
              <th className="py-2.5 px-3 text-center w-16">
                Điểm TB
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 text-slate-800">
            {skills.length === 0 ? (
              <tr>
                <td colSpan={totalColumns} className="py-12 text-center text-slate-400">
                  Không tìm thấy kỹ năng nào phù hợp với bộ lọc hiện tại.
                </td>
              </tr>
            ) : groupByDomain ? (
              domains.map(domain => {
                const domainSkills = skills.filter(s => s.domain === domain);
                if (domainSkills.length === 0) return null;
                const isCollapsed = collapsedDomains[domain];

                let domainScoresSum = 0;
                let domainScoresCount = 0;
                domainSkills.forEach(s => {
                  members.forEach(m => {
                    const score = getEvaluatedScore(s.ratings?.[m.name]);
                    if (score !== null) {
                      domainScoresSum += score;
                      domainScoresCount++;
                    }
                  });
                });
                const domainAvg = domainScoresCount > 0 ? (domainScoresSum / domainScoresCount).toFixed(2) : '—';

                return (
                  <React.Fragment key={domain}>
                    {/* Domain Header Row */}
                    <tr
                      onClick={() => toggleDomain(domain)}
                      className="bg-slate-100/90 hover:bg-slate-200/70 cursor-pointer font-bold text-slate-900 select-none transition-colors border-y border-slate-300"
                    >
                      <td colSpan={totalColumns} className="py-2 px-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {isCollapsed ? (
                              <ChevronRight className="w-4 h-4 text-slate-500" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-500" />
                            )}
                            <span className="text-sm font-bold text-slate-900">{domain}</span>
                            <span className="text-xs font-normal text-slate-500">
                              ({domainSkills.length} kỹ năng)
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs font-normal text-slate-600">
                            <span>
                              Điểm TB Domain: <strong className="text-slate-900 font-bold tabular-nums">{domainAvg}</strong>
                            </span>
                          </div>
                        </div>
                      </td>
                    </tr>

                    {/* Domain Items */}
                    {!isCollapsed &&
                      domainSkills.map(item => (
                        <SkillTableRow
                          key={item.id}
                          item={item}
                          members={members}
                          competencyDefMap={competencyDefMap}
                          showDomainColumn={false}
                          heatmapConfig={effectiveHeatmapConfig}
                        />
                      ))}
                  </React.Fragment>
                );
              })
            ) : (
              skills.map(item => (
                <SkillTableRow
                  key={item.id}
                  item={item}
                  members={members}
                  competencyDefMap={competencyDefMap}
                  showDomainColumn={true}
                  heatmapConfig={effectiveHeatmapConfig}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface SkillTableRowProps {
  item: SkillItem;
  members: TeamMember[];
  competencyDefMap: Record<CompetencyLevel, CompetencyDef>;
  showDomainColumn: boolean;
  heatmapConfig: HeatmapConfig;
}

const SkillTableRow: React.FC<SkillTableRowProps> = ({
  item,
  members,
  competencyDefMap,
  showDomainColumn,
  heatmapConfig
}) => {
  const { avgScore } = computeSkillStats(item, members);
  const avg = avgScore !== null ? avgScore.toFixed(1) : '—';

  const isSPOF = (item.sme || item.owner) && !item.backup;
  const isPending = item.status === 'pending';

  return (
    <tr className={`transition-colors group ${
      isPending
        ? 'bg-amber-50/35 hover:bg-amber-50/60 border-l-4 border-l-amber-500'
        : 'hover:bg-slate-50/80'
    }`}>
      {/* Index */}
      <td className={`py-2 px-2 text-center font-mono text-[11px] tabular-nums sticky left-0 z-10 border-r border-slate-200 ${
        isPending ? 'bg-amber-50/60 text-amber-700 font-bold' : 'text-slate-400 bg-white group-hover:bg-slate-50/80'
      }`}>
        <span>{item.id}</span>
      </td>

      {/* Domain */}
      {showDomainColumn && (
        <td className="py-2 px-3 text-slate-600 font-medium border-r border-slate-200 whitespace-nowrap">
          {item.domain}
        </td>
      )}

      {/* Skill Name with Risk Indicator */}
      <td className={`py-2 px-3 font-medium text-slate-900 border-r border-slate-200 sticky left-12 z-10 shadow-xs ${
        isPending ? 'bg-amber-50/80 group-hover:bg-amber-100/60' : 'bg-white group-hover:bg-slate-50/80'
      }`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-semibold text-slate-900 truncate">{item.skill}</span>
            {isPending && (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300 shrink-0"
              >
                <Clock className="w-2.5 h-2.5 text-amber-600" />
                Chờ Duyệt
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isSPOF && (
              <span
                className="text-[10px] text-amber-700 font-semibold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 whitespace-nowrap"
                title="Chỉ 1 người phụ trách, thiếu Backup (SPOF)"
              >
                Thiếu Backup
              </span>
            )}
          </div>
        </div>
      </td>

      {/* Member Rating Badges (Read-Only, strictly mirroring SharePoint cells) */}
      {members.map(m => {
        const currentLevel = normalizeRating(item.ratings?.[m.name]);
        if (!currentLevel) {
          return (
            <td
              key={m.name}
              className="py-1.5 px-1 text-center border-r border-slate-200 bg-white"
            >
              <span
                className="inline-block w-14 py-1 rounded text-center text-xs select-none border border-dashed border-slate-200 text-slate-300 font-mono"
                title={`${m.name}: Ô trống (Chưa đánh giá trong file SharePoint)`}
              >
                —
              </span>
            </td>
          );
        }

        const def = competencyDefMap[currentLevel];
        const heatmap = getHeatmapStyle(currentLevel, heatmapConfig);
        const customLabel = heatmapConfig.customLabels?.[currentLevel] || def.name;

        return (
          <td
            key={m.name}
            className={`py-1.5 px-1 text-center border-r border-slate-200 transition-colors ${heatmap.cellBg}`}
          >
            <span
              className={`inline-block w-14 py-1 rounded text-center text-xs select-none border ${heatmap.buttonClass}`}
              title={`${m.name}: ${currentLevel} - ${customLabel}${def.description ? `\n${def.description}` : ''}`}
            >
              {currentLevel}
            </span>
          </td>
        );
      })}

      {/* Owner (Read-Only) */}
      <td className="py-1.5 px-2 border-r border-slate-200 text-center">
        {item.owner ? (
          <span
            className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-900 border border-slate-200"
            title={`Người phụ trách: ${item.owner}`}
          >
            {item.owner}
          </span>
        ) : (
          <span className="text-slate-300 text-[11px]">—</span>
        )}
      </td>

      {/* Backup (Read-Only) */}
      <td className="py-1.5 px-2 border-r border-slate-200 text-center">
        {item.backup ? (
          <span
            className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-900 border border-slate-200"
            title={`Người dự phòng: ${item.backup}`}
          >
            {item.backup}
          </span>
        ) : (
          <span className="text-slate-300 text-[11px]">—</span>
        )}
      </td>

      {/* SME (Read-Only) */}
      <td className="py-1.5 px-2 border-r border-slate-200 text-center">
        {item.sme ? (
          <span
            className="inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-950 border border-indigo-200"
            title={`Chuyên gia SME: ${item.sme}`}
          >
            {item.sme}
          </span>
        ) : (
          <span className="text-slate-300 text-[11px]">—</span>
        )}
      </td>

      {/* Score */}
      <td className="py-2 px-2 text-center font-mono font-bold text-slate-700 text-xs tabular-nums">
        <span className={`inline-block px-1.5 py-0.5 rounded text-[11px] ${
          avgScore === null
            ? 'bg-slate-50 text-slate-400 font-medium'
            : avgScore >= 1.5
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60 font-bold'
            : avgScore >= 0.8
            ? 'bg-amber-50 text-amber-800 border border-amber-200/60 font-semibold'
            : 'bg-slate-100 text-slate-600 font-medium'
        }`}>
          {avg}
        </span>
      </td>
    </tr>
  );
};
