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
  getEvaluatedScore,
  normalizeRating
} from '../utils/competencyUtils';
import { DEFAULT_HEATMAP_CONFIG } from './HeatmapConfigModal';
import {
  ChevronDown,
  ChevronRight,
  ArrowDownUp,
  Zap,
  BookOpen,
  Flame,
  Sliders,
  Palette,
  Clock,
  Lock
} from 'lucide-react';

/**
 * Dynamic Heatmap visual encoding for Skill Matrix ratings (L0 - L2) supporting
 * customizable themes (classic, modern, risk, high_contrast), intensity, and display style.
 */
export const getHeatmapStyle = (
  level: CompetencyLevel | string,
  configInput: HeatmapConfig | boolean = true
) => {
  const config: HeatmapConfig = typeof configInput === 'boolean'
    ? { ...DEFAULT_HEATMAP_CONFIG, enabled: configInput }
    : configInput || DEFAULT_HEATMAP_CONFIG;

  if (!config.enabled) {
    return {
      cellBg: 'bg-white',
      buttonClass: 'bg-white text-slate-700 border border-slate-300 font-semibold'
    };
  }

  const { theme = 'classic', intensity = 'medium', displayStyle = 'both' } = config;

  if (theme === 'classic') {
    switch (level) {
      case 'L0':
        return {
          cellBg: 'bg-transparent group-hover:bg-slate-50/70',
          buttonClass: displayStyle === 'cell_only'
            ? 'text-slate-500 font-medium'
            : 'bg-gradient-to-b from-slate-50 to-slate-100/80 text-slate-500 border border-slate-200/80 font-medium shadow-2xs'
        };
      case 'L1': {
        const cell = displayStyle === 'button_only'
          ? 'bg-transparent group-hover:bg-slate-50/70'
          : intensity === 'subtle'
          ? 'bg-gradient-to-b from-orange-50/25 to-amber-50/20 group-hover:from-orange-100/40 group-hover:to-amber-100/30'
          : intensity === 'vivid'
          ? 'bg-gradient-to-b from-orange-100/60 to-amber-100/50 group-hover:from-orange-200/60 group-hover:to-amber-200/50'
          : 'bg-gradient-to-b from-orange-50/45 to-amber-50/35 group-hover:from-orange-100/50 group-hover:to-amber-100/40';

        const btn = displayStyle === 'cell_only'
          ? 'text-orange-950 font-bold'
          : intensity === 'subtle'
          ? 'bg-orange-50/80 text-orange-900 border border-orange-200/80 font-semibold shadow-2xs'
          : intensity === 'vivid'
          ? 'bg-gradient-to-b from-orange-100 via-amber-200 to-orange-200 text-orange-950 border border-orange-400 font-bold shadow-xs'
          : 'bg-gradient-to-b from-orange-50 via-orange-100/70 to-orange-100 text-orange-900 border border-orange-200 font-semibold shadow-2xs';

        return { cellBg: cell, buttonClass: btn };
      }
      case 'L2':
      default: {
        const cell = displayStyle === 'button_only'
          ? 'bg-transparent group-hover:bg-slate-50/70'
          : intensity === 'subtle'
          ? 'bg-gradient-to-b from-emerald-50/30 to-green-50/20 group-hover:from-emerald-100/40 group-hover:to-green-100/30'
          : intensity === 'vivid'
          ? 'bg-gradient-to-b from-emerald-100/70 to-green-100/60 group-hover:from-emerald-200/70 group-hover:to-green-200/60'
          : 'bg-gradient-to-b from-emerald-50/50 to-green-50/40 group-hover:from-emerald-100/50 group-hover:to-green-100/40';

        const btn = displayStyle === 'cell_only'
          ? 'text-emerald-950 font-black'
          : intensity === 'subtle'
          ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 font-bold shadow-2xs'
          : intensity === 'vivid'
          ? 'bg-gradient-to-b from-emerald-100 via-green-200 to-emerald-200 text-emerald-950 border border-emerald-400 font-black shadow-xs ring-1 ring-emerald-400'
          : 'bg-gradient-to-b from-emerald-50 via-emerald-100/80 to-emerald-100 text-emerald-900 border border-emerald-300 font-bold shadow-2xs ring-1 ring-emerald-300/40';

        return { cellBg: cell, buttonClass: btn };
      }
    }
  }

  if (theme === 'modern') {
    switch (level) {
      case 'L0':
        return {
          cellBg: 'bg-transparent group-hover:bg-slate-50/70',
          buttonClass: 'bg-slate-100 text-slate-500 border border-slate-200 font-medium'
        };
      case 'L1':
        return {
          cellBg: displayStyle === 'button_only' ? 'bg-transparent' : 'bg-gradient-to-b from-sky-50/40 to-blue-50/30 group-hover:from-sky-100/50',
          buttonClass: displayStyle === 'cell_only'
            ? 'text-sky-900 font-bold'
            : 'bg-gradient-to-b from-sky-50 to-blue-100 text-sky-900 border border-sky-300 font-semibold shadow-2xs'
        };
      case 'L2':
      default:
        return {
          cellBg: displayStyle === 'button_only' ? 'bg-transparent' : 'bg-gradient-to-b from-teal-50/50 to-emerald-50/40 group-hover:from-teal-100/50',
          buttonClass: displayStyle === 'cell_only'
            ? 'text-teal-900 font-black'
            : 'bg-gradient-to-b from-teal-50 to-emerald-100 text-teal-950 border border-teal-300 font-bold shadow-2xs ring-1 ring-teal-300/40'
        };
    }
  }

  if (theme === 'risk') {
    switch (level) {
      case 'L0':
        return {
          cellBg: displayStyle === 'button_only' ? 'bg-transparent' : 'bg-gradient-to-b from-rose-50/40 to-red-50/30 group-hover:from-rose-100/50',
          buttonClass: displayStyle === 'cell_only'
            ? 'text-rose-900 font-bold'
            : 'bg-gradient-to-b from-rose-50 to-rose-100 text-rose-900 border border-rose-300 font-bold shadow-2xs'
        };
      case 'L1':
        return {
          cellBg: displayStyle === 'button_only' ? 'bg-transparent' : 'bg-gradient-to-b from-amber-50/40 to-yellow-50/30 group-hover:from-amber-100/50',
          buttonClass: displayStyle === 'cell_only'
            ? 'text-amber-900 font-bold'
            : 'bg-gradient-to-b from-amber-50 to-amber-100 text-amber-900 border border-amber-300 font-semibold shadow-2xs'
        };
      case 'L2':
      default:
        return {
          cellBg: displayStyle === 'button_only' ? 'bg-transparent' : 'bg-gradient-to-b from-emerald-50/50 to-green-50/40 group-hover:from-emerald-100/50',
          buttonClass: displayStyle === 'cell_only'
            ? 'text-emerald-900 font-black'
            : 'bg-gradient-to-b from-emerald-50 to-emerald-100 text-emerald-950 border border-emerald-300 font-bold shadow-2xs ring-1 ring-emerald-300/40'
        };
    }
  }

  switch (level) {
    case 'L0':
      return {
        cellBg: 'bg-slate-100/80 group-hover:bg-slate-200/70',
        buttonClass: 'bg-slate-200 text-slate-900 border-2 border-slate-400 font-bold shadow-2xs'
      };
    case 'L1':
      return {
        cellBg: 'bg-amber-100/70 group-hover:bg-amber-200/70',
        buttonClass: 'bg-amber-300 text-amber-950 border-2 border-amber-500 font-black shadow-xs'
      };
    case 'L2':
    default:
      return {
        cellBg: 'bg-emerald-100/80 group-hover:bg-emerald-200/80',
        buttonClass: 'bg-emerald-400 text-emerald-950 border-2 border-emerald-600 font-black shadow-xs'
      };
  }
};

interface SkillMatrixTableProps {
  skills: SkillItem[];
  members: TeamMember[];
  competencyDefs?: SharePointCompetencyDef[];
  groupByDomain: boolean;
  setGroupByDomain: (val: boolean) => void;
  onSelectMember?: (memberName: string) => void;
  onOpenSortModal: () => void;
  onOpenManualSync?: () => void;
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
  onOpenManualSync,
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
  const competencyLevels: CompetencyLevel[] = ['L0', 'L1', 'L2'];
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

          {onOpenManualSync && (
            <button
              onClick={onOpenManualSync}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg transition-colors shadow-2xs cursor-pointer"
              title="Kiểm tra và kéo dữ liệu mới nhất từ SharePoint về Web"
            >
              <Zap className="w-3.5 h-3.5 fill-current text-indigo-600" />
              <span>Đồng Bộ Từ SharePoint</span>
            </button>
          )}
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
