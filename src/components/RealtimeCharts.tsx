import React, { useState, useEffect, useMemo } from 'react';
import {
  PrintReportConfig,
  SharePointCompetencyDef,
  SkillItem,
  TeamMember
} from '../types/skills';
import { computeMemberStats, getEvaluatedScore } from '../utils/competencyUtils';
import { TrendingUp, Users, Printer, User } from 'lucide-react';
import { PerformanceMetricsDashboard } from './PerformanceMetricsDashboard';
import { AdvancedDataVisualizations } from './AdvancedDataVisualizations';
import { IndividualMemberAnalytics } from './IndividualMemberAnalytics';

interface RealtimeChartsProps {
  skills: SkillItem[];
  members: TeamMember[];
  competencyDefs?: SharePointCompetencyDef[];
  onOpenPrintModal?: (customPresetConfig?: Partial<PrintReportConfig>) => void;
}

export const RealtimeCharts: React.FC<RealtimeChartsProps> = ({
  skills,
  members,
  competencyDefs,
  onOpenPrintModal
}) => {
  const [analyticsViewMode, setAnalyticsViewMode] = useState<'team' | 'member'>('team');
  const [selectedMember, setSelectedMember] = useState<string>('all');

  useEffect(() => {
    if (selectedMember !== 'all' && !members.some(m => m.name === selectedMember)) {
      setSelectedMember('all');
    }
  }, [members, selectedMember]);

  // Overall Team Average Score strictly over evaluated cells
  const teamAverageScore = useMemo(() => {
    let sum = 0;
    let count = 0;
    skills.forEach(s => {
      members.forEach(m => {
        const sc = getEvaluatedScore(s.ratings?.[m.name]);
        if (sc !== null) {
          sum += sc;
          count++;
        }
      });
    });
    return count > 0 ? (sum / count).toFixed(2) : null;
  }, [skills, members]);

  const domains = useMemo(
    () => Array.from(new Set(skills.map(s => s.domain).filter(Boolean))).sort(),
    [skills]
  );

  const memberDistributions = useMemo(() => {
    return members.map(m => {
      const stats = computeMemberStats(skills, m.name);
      return {
        member: m,
        stats,
        avgScore: stats.avgScore
      };
    });
  }, [members, skills]);

  const handleExportPDF = () => {
    if (!onOpenPrintModal) return;

    if (selectedMember !== 'all') {
      const memDist = memberDistributions.find(m => m.member.name === selectedMember);
      const scoreText =
        memDist && memDist.avgScore !== null ? `${memDist.avgScore.toFixed(2)}/2.0` : 'Chưa đánh giá';
      onOpenPrintModal({
        departmentTitle: `BÁO CÁO NĂNG LỰC CÁ NHÂN: ${selectedMember.toUpperCase()}`,
        reportSubtitle: 'Dữ liệu thực tế từ file SharePoint',
        notes: `Điểm trung bình các kỹ năng đã đánh giá của ${selectedMember}: ${scoreText} (${memDist?.stats.evaluatedCount || 0}/${skills.length} kỹ năng).`,
        selectedDomains: domains,
        visibleColumns: {
          showIndex: true,
          showDomain: true,
          showSkill: true,
          members: [selectedMember],
          showOwner: false,
          showBackup: false,
          showSme: false,
          showEvidence: false,
          showAvgScore: true,
          showL2Rate: true
        },
        filterMode: 'all',
        showKpis: true,
        showCompetencyLegend: true,
        showCharts: true,
        showMemberRadar: true,
        showSignatures: true
      });
    } else {
      onOpenPrintModal({
        departmentTitle: 'BÁO CÁO MA TRẬN KỸ NĂNG ĐỘI NGŨ (SHAREPOINT)',
        reportSubtitle: 'Dữ liệu đồng bộ trực tiếp từ file SharePoint',
        notes: `Điểm trung bình toàn đội (trên các ô đã đánh giá): ${teamAverageScore !== null ? `${teamAverageScore}/2.0` : 'Chưa có dữ liệu'}.`,
        selectedDomains: domains,
        visibleColumns: {
          showIndex: true,
          showDomain: true,
          showSkill: true,
          members: members.map(m => m.name),
          showOwner: false,
          showBackup: false,
          showSme: false,
          showEvidence: false,
          showAvgScore: true,
          showL2Rate: true
        },
        filterMode: 'all',
        showKpis: true,
        showCompetencyLegend: true,
        showCharts: true,
        showMemberRadar: true,
        showSignatures: true
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs space-y-3.5 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-200/60">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                Trung Tâm Phân Tích & Biểu Đồ Năng Lực (SharePoint Analytics)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Thống kê trực tiếp trên {domains.length} domains, {skills.length} kỹ năng và {members.length} thành viên từ file SharePoint
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-mono bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 hidden sm:inline-block">
              {skills.length} Kỹ Năng · {members.length} Thành Viên
            </span>

            {onOpenPrintModal && (
              <button
                type="button"
                onClick={handleExportPDF}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100/90 text-indigo-700 hover:text-indigo-900 text-xs font-bold shadow-2xs transition-all active:scale-95 cursor-pointer"
                title="Xuất báo cáo PDF phân tích năng lực"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Xuất Báo Cáo PDF</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 bg-slate-100/80 rounded-xl border border-slate-200/80">
          <button
            type="button"
            onClick={() => setAnalyticsViewMode('team')}
            className={`p-3 rounded-lg font-bold text-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer ${
              analyticsViewMode === 'team'
                ? 'bg-white text-indigo-700 shadow-sm border border-slate-200 font-extrabold ring-1 ring-indigo-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <Users className={`w-4 h-4 ${analyticsViewMode === 'team' ? 'text-indigo-600' : 'text-slate-500'}`} />
            <div className="text-left">
              <span className="block font-bold text-xs">1. PHÂN TÍCH TOÀN ĐỘI NGŨ (TEAM ANALYTICS)</span>
              <span className="block text-[10px] text-slate-500 font-normal">
                Tổng quan {domains.length} Domains, phân bổ mức L0–L2 & Ma trận nhiệt
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setAnalyticsViewMode('member')}
            className={`p-3 rounded-lg font-bold text-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer ${
              analyticsViewMode === 'member'
                ? 'bg-white text-indigo-700 shadow-sm border border-slate-200 font-extrabold ring-1 ring-indigo-500/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <User className={`w-4 h-4 ${analyticsViewMode === 'member' ? 'text-indigo-600' : 'text-slate-500'}`} />
            <div className="text-left">
              <span className="block font-bold text-xs">2. ĐÁNH GIÁ CHI TIẾT TỪNG THÀNH VIÊN</span>
              <span className="block text-[10px] text-slate-500 font-normal">
                Radar theo Domain, số lượt L0/L1/L2 và ô chưa đánh giá
              </span>
            </div>
          </button>
        </div>
      </div>

      {analyticsViewMode === 'team' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <PerformanceMetricsDashboard
            skills={skills}
            members={members}
            competencyDefs={competencyDefs}
          />

          <AdvancedDataVisualizations
            skills={skills}
            members={members}
            competencyDefs={competencyDefs}
          />
        </div>
      )}

      {analyticsViewMode === 'member' && (
        <IndividualMemberAnalytics
          skills={skills}
          members={members}
          competencyDefs={competencyDefs}
          initialSelectedMemberName={selectedMember}
          onSelectMember={setSelectedMember}
        />
      )}
    </div>
  );
};
