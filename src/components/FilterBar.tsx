import React from 'react';
import { FilterOptions, Project, SkillItem, TeamMember } from '../types/skills';
import { Search, X, RotateCcw, User, Layers } from 'lucide-react';

interface FilterBarProps {
  filter: FilterOptions;
  setFilter: React.Dispatch<React.SetStateAction<FilterOptions>>;
  domains: string[];
  members: TeamMember[];
  projects?: Project[];
  totalCount: number;
  filteredCount: number;
  skills?: SkillItem[];
  onReset: () => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  filter,
  setFilter,
  domains,
  members,
  totalCount,
  filteredCount,
  skills,
  onReset
}) => {
  const isFiltered =
    filter.searchQuery !== '' ||
    filter.selectedDomain !== 'all' ||
    filter.selectedMember !== 'all' ||
    (filter.selectedProject && filter.selectedProject !== 'all') ||
    filter.minLevel !== 'all';

  return (
    <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-2xs mb-6 no-print">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* 1. Search Query */}
        <div className="relative">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Tìm Kiếm Kỹ Năng
          </label>
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={filter.searchQuery}
              onChange={e => setFilter(prev => ({ ...prev, searchQuery: e.target.value }))}
              placeholder="VD: VMware, Kubernetes, BGP, Palo Alto..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
            />
            {filter.searchQuery && (
              <button
                onClick={() => setFilter(prev => ({ ...prev, searchQuery: '' }))}
                className="absolute right-2.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 2. Filter by Domain */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-slate-700 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              <span>Phân Khúc Domain ({domains.length})</span>
            </label>
          </div>
          <select
            value={filter.selectedDomain}
            onChange={e => setFilter(prev => ({ ...prev, selectedDomain: e.target.value }))}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium"
          >
            <option value="all">Tất cả Phân khúc ({domains.length} Domains)</option>
            {domains.map(d => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        {/* 3. Filter by Team Member */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
            <User className="w-3.5 h-3.5 text-slate-400" />
            <span>Thành Viên Nhân Sự</span>
          </label>
          <select
            value={filter.selectedMember}
            onChange={e => setFilter(prev => ({ ...prev, selectedMember: e.target.value }))}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium"
          >
            <option value="all">Tất cả Thành viên ({members.length} người)</option>
            {members.map(m => (
              <option key={m.name} value={m.name}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Counter and Reset */}
      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
        <div className="flex items-center gap-3 text-xs">
          <span className="text-slate-500">
            Hiển thị <strong className="text-slate-900 font-semibold tabular-nums">{filteredCount}</strong> / {totalCount} kỹ năng
          </span>

          {isFiltered && (
            <button
              onClick={onReset}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Xóa bộ lọc</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
