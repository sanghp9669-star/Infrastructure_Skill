import React, { useState, useMemo, useEffect } from 'react';
import { CompetencyLevel, SharePointCompetencyDef, SkillItem, TeamMember } from '../types/skills';
import {
  buildCompetencyDefMap,
  computeMemberStats,
  getEvaluatedScore,
  getLevelVisualMeta,
  normalizeRating,
  UNRATED_STYLE
} from '../utils/competencyUtils';
import {
  User,
  Radar,
  ExternalLink,
  BookOpen,
  BarChart3,
  Target
} from 'lucide-react';

interface IndividualMemberAnalyticsProps {
  skills: SkillItem[];
  members: TeamMember[];
  competencyDefs?: SharePointCompetencyDef[];
  initialSelectedMemberName?: string;
  onSelectMember?: (memberName: string) => void;
}

export const IndividualMemberAnalytics: React.FC<IndividualMemberAnalyticsProps> = ({
  skills,
  members,
  competencyDefs,
  initialSelectedMemberName,
  onSelectMember
}) => {
  const [selectedMemberName, setSelectedMemberName] = useState<string>(
    initialSelectedMemberName && initialSelectedMemberName !== 'all'
      ? initialSelectedMemberName
      : members[0]?.name || ''
  );

  const [filterDomain, setFilterDomain] = useState<string>('all');

  useEffect(() => {
    if (members.length > 0 && !members.some(m => m.name === selectedMemberName)) {
      setSelectedMemberName(members[0].name);
    }
  }, [members, selectedMemberName]);

  const defMap = useMemo(() => buildCompetencyDefMap(competencyDefs), [competencyDefs]);

  const selectedMember = useMemo(() => {
    return (
      members.find(m => m.name === selectedMemberName) ||
      members[0] || {
        id: 'empty',
        name: '',
        avatarColor: 'from-slate-600 to-slate-800',
        primaryDomains: []
      }
    );
  }, [members, selectedMemberName]);

  const handleMemberChange = (name: string) => {
    setSelectedMemberName(name);
    if (onSelectMember) onSelectMember(name);
  };

  // Strictly factual stats from evaluated cells
  const memberStats = useMemo(
    () => computeMemberStats(skills, selectedMember.name),
    [skills, selectedMember.name]
  );

  const memberSkills = useMemo(() => {
    return skills.map(s => {
      const lvl = normalizeRating(s.ratings?.[selectedMember.name]);
      const score = getEvaluatedScore(lvl);
      return {
        ...s,
        level: lvl as CompetencyLevel | '',
        score
      };
    });
  }, [skills, selectedMember.name]);

  const ownedSkills = useMemo(() => skills.filter(s => s.owner === selectedMember.name), [skills, selectedMember.name]);
  const backupSkills = useMemo(() => skills.filter(s => s.backup === selectedMember.name), [skills, selectedMember.name]);
  const smeSkills = useMemo(() => skills.filter(s => s.sme === selectedMember.name), [skills, selectedMember.name]);

  // Overall team average across evaluated cells only
  const teamOverallAvg = useMemo(() => {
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
    return count > 0 ? Number((sum / count).toFixed(2)) : null;
  }, [skills, members]);

  const domains = useMemo(() => Array.from(new Set(skills.map(s => s.domain).filter(Boolean))).sort(), [skills]);
  const numDomains = domains.length;
  const radarRadius = 120;
  const radarCenter = 150;

  const memberDomainStats = useMemo(() => {
    if (numDomains === 0) return [];
    return domains.map((domain, index) => {
      const domainSkills = skills.filter(s => s.domain === domain);
      let scoreSum = 0;
      let evalCount = 0;
      let l2Count = 0;
      let l1Count = 0;

      domainSkills.forEach(s => {
        const lvl = normalizeRating(s.ratings?.[selectedMember.name]);
        if (!lvl) return;
        const score = getEvaluatedScore(lvl) ?? 0;
        scoreSum += score;
        evalCount++;
        if (score >= 2) l2Count++;
        else if (lvl === 'L1') l1Count++;
      });

      const dAvg = evalCount > 0 ? Number((scoreSum / evalCount).toFixed(2)) : null;
      const l2Pct = evalCount > 0 ? Math.round((l2Count / evalCount) * 100) : 0;

      // Team average baseline strictly over evaluated cells in this domain
      let teamScoreSum = 0;
      let teamEvalCount = 0;
      domainSkills.forEach(s => {
        members.forEach(m => {
          const score = getEvaluatedScore(s.ratings?.[m.name]);
          if (score !== null) {
            teamScoreSum += score;
            teamEvalCount++;
          }
        });
      });
      const teamAvg = teamEvalCount > 0 ? Number((teamScoreSum / teamEvalCount).toFixed(2)) : null;

      const angle = (Math.PI * 2 * index) / numDomains - Math.PI / 2;
      const rVal = dAvg !== null ? (dAvg / 2.0) * radarRadius : 0;
      const x = radarCenter + rVal * Math.cos(angle);
      const y = radarCenter + rVal * Math.sin(angle);

      const teamRVal = teamAvg !== null ? (teamAvg / 2.0) * radarRadius : 0;
      const teamX = radarCenter + teamRVal * Math.cos(angle);
      const teamY = radarCenter + teamRVal * Math.sin(angle);

      return {
        domain,
        totalSkills: domainSkills.length,
        evalCount,
        avgScore: dAvg,
        teamAvg,
        l2Count,
        l1Count,
        l2Pct,
        angle,
        x,
        y,
        teamX,
        teamY
      };
    });
  }, [domains, numDomains, skills, selectedMember.name, members]);

  const radarPolygonPoints = useMemo(() => memberDomainStats.map(p => `${p.x},${p.y}`).join(' '), [memberDomainStats]);
  const teamRadarPolygonPoints = useMemo(() => memberDomainStats.map(p => `${p.teamX},${p.teamY}`).join(' '), [memberDomainStats]);

  const evaluatedMemberDomains = useMemo(() => {
    return memberDomainStats.filter(d => d.avgScore !== null).sort((a, b) => (b.avgScore ?? 0) - (a.avgScore ?? 0));
  }, [memberDomainStats]);

  const sortedMemberDomains = useMemo(() => {
    return [...memberDomainStats].sort((a, b) => (b.avgScore ?? -1) - (a.avgScore ?? -1));
  }, [memberDomainStats]);

  const domainLevelDistribution = useMemo(() => {
    return domains.map(domain => {
      const domainSkills = skills.filter(s => s.domain === domain);
      const total = domainSkills.length;
      let l2 = 0;
      let l1 = 0;
      let l0 = 0;
      let unrated = 0;

      domainSkills.forEach(s => {
        const lvl = normalizeRating(s.ratings?.[selectedMember.name]);
        if (!lvl) unrated++;
        else if (lvl === 'L2') l2++;
        else if (lvl === 'L1') l1++;
        else l0++;
      });

      const l2Pct = total > 0 ? Math.round((l2 / total) * 100) : 0;
      const l1Pct = total > 0 ? Math.round((l1 / total) * 100) : 0;
      const l0Pct = total > 0 ? Math.round((l0 / total) * 100) : 0;
      const unratedPct = total > 0 ? Math.max(0, 100 - l2Pct - l1Pct - l0Pct) : 0;

      return {
        domain,
        total,
        l2,
        l1,
        l0,
        unrated,
        l2Pct,
        l1Pct,
        l0Pct,
        unratedPct
      };
    });
  }, [domains, skills, selectedMember.name]);

  const displayedSkills = useMemo(() => {
    if (filterDomain === 'all') return memberSkills;
    return memberSkills.filter(s => s.domain === filterDomain);
  }, [memberSkills, filterDomain]);

  const totalSkillsCount = skills.length;
  const pctOfTotal = (count: number) => (totalSkillsCount > 0 ? Math.round((count / totalSkillsCount) * 100) : 0);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. Member Selector Ribbon */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-indigo-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Chọn Thành Viên ({members.length} Thành Viên Trong File SharePoint)
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 font-medium">
            Chọn thành viên để xem chi tiết dữ liệu đánh giá thực tế
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-2">
          {members.map(m => {
            const isSelected = m.name === selectedMember.name;
            const mStats = computeMemberStats(skills, m.name);

            return (
              <button
                key={m.name}
                type="button"
                onClick={() => handleMemberChange(m.name)}
                className={`p-2 rounded-xl border transition-all text-center flex flex-col items-center cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm ring-2 ring-indigo-400/50 scale-[1.02]'
                    : 'bg-slate-50/80 hover:bg-slate-100 text-slate-800 border-slate-200'
                }`}
              >
                <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${m.avatarColor} text-white font-black text-xs flex items-center justify-center shadow-xs mb-1.5`}>
                  {m.name.charAt(0)}
                </div>
                <span className="font-bold text-xs truncate w-full">{m.name}</span>
                <span className={`text-[10px] font-mono mt-0.5 ${isSelected ? 'text-indigo-100' : 'text-emerald-700 font-bold'}`}>
                  {mStats.evaluatedCount === 0
                    ? 'Chưa ĐG'
                    : `${mStats.l2Count} L2 (${mStats.evaluatedCount} ĐG)`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Executive Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white border border-slate-800 shadow-lg relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${selectedMember.avatarColor} text-white font-black text-2xl flex items-center justify-center shadow-xl border-2 border-white/20 shrink-0`}>
              {selectedMember.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight">{selectedMember.name}</h2>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 mt-2 font-medium">
                <span className="text-emerald-300 font-bold font-mono">
                  Điểm Trung Bình (đã đánh giá):{' '}
                  {memberStats.avgScore !== null ? `${memberStats.avgScore.toFixed(2)} / 2.0` : 'Chưa đánh giá'}
                </span>
                <span className="text-indigo-200 font-mono">
                  Đã đánh giá: {memberStats.evaluatedCount} / {skills.length} kỹ năng ({memberStats.coveragePct}%)
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center shrink-0">
            <div className="bg-white/10 backdrop-blur-xs p-2.5 rounded-xl border border-emerald-400/30 min-w-[78px]">
              <span className="text-[10px] uppercase font-bold text-emerald-200 block">Mức L2</span>
              <strong className="text-xl font-black text-emerald-400 tabular-nums block mt-0.5">
                {memberStats.l2Count}
              </strong>
              <span className="text-[9px] text-slate-300 truncate block">{defMap.L2.name}</span>
            </div>

            <div className="bg-white/10 backdrop-blur-xs p-2.5 rounded-xl border border-amber-400/30 min-w-[78px]">
              <span className="text-[10px] uppercase font-bold text-amber-200 block">Mức L1</span>
              <strong className="text-xl font-black text-amber-300 tabular-nums block mt-0.5">
                {memberStats.l1Count}
              </strong>
              <span className="text-[9px] text-slate-300 truncate block">{defMap.L1.name}</span>
            </div>

            <div className="bg-white/10 backdrop-blur-xs p-2.5 rounded-xl border border-rose-400/30 min-w-[78px]">
              <span className="text-[10px] uppercase font-bold text-rose-200 block">Mức L0</span>
              <strong className="text-xl font-black text-rose-300 tabular-nums block mt-0.5">
                {memberStats.l0Count}
              </strong>
              <span className="text-[9px] text-slate-300 truncate block">{defMap.L0.name}</span>
            </div>

            <div className="bg-white/10 backdrop-blur-xs p-2.5 rounded-xl border border-white/15 min-w-[78px]">
              <span className="text-[10px] uppercase font-bold text-slate-300 block">SME</span>
              <strong className="text-xl font-black text-purple-300 tabular-nums block mt-0.5">
                {smeSkills.length}
              </strong>
              <span className="text-[9px] text-slate-400">SharePoint</span>
            </div>

            <div className="bg-white/10 backdrop-blur-xs p-2.5 rounded-xl border border-white/15 min-w-[78px]">
              <span className="text-[10px] uppercase font-bold text-slate-300 block">Owner</span>
              <strong className="text-xl font-black text-indigo-300 tabular-nums block mt-0.5">
                {ownedSkills.length}
              </strong>
              <span className="text-[9px] text-slate-400">SharePoint</span>
            </div>

            <div className="bg-white/10 backdrop-blur-xs p-2.5 rounded-xl border border-white/15 min-w-[78px]">
              <span className="text-[10px] uppercase font-bold text-slate-300 block">Backup</span>
              <strong className="text-xl font-black text-teal-300 tabular-nums block mt-0.5">
                {backupSkills.length}
              </strong>
              <span className="text-[9px] text-slate-400">SharePoint</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Analytical Grid: Radar + Domain Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Radar className="w-4 h-4 text-indigo-600" />
                <span>Radar Năng Lực {numDomains} Domains ({selectedMember.name})</span>
              </h3>
              <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                {numDomains} Domains
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              So sánh điểm trung bình các ô đã đánh giá của {selectedMember.name} (Tím) với trung bình đội ngũ (Đường xám).
            </p>
          </div>

          <div className="flex flex-col items-center justify-center relative py-2">
            {numDomains >= 3 ? (
              <svg className="w-full max-w-[320px] h-[280px] overflow-visible" viewBox="0 0 300 300">
                {[0.25, 0.5, 0.75, 1.0].map((step, sIdx) => {
                  const r = radarRadius * step;
                  const gridPoints = domains
                    .map((_, i) => {
                      const a = (Math.PI * 2 * i) / numDomains - Math.PI / 2;
                      return `${radarCenter + r * Math.cos(a)},${radarCenter + r * Math.sin(a)}`;
                    })
                    .join(' ');

                  return (
                    <g key={sIdx}>
                      <polygon
                        points={gridPoints}
                        fill="none"
                        stroke="#cbd5e1"
                        strokeWidth={sIdx === 3 ? '1.5' : '1'}
                        strokeDasharray={sIdx === 3 ? 'none' : '3 3'}
                      />
                      <text x={radarCenter + 4} y={radarCenter - r + 3} className="text-[8px] fill-slate-400 font-mono">
                        {(step * 2.0).toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                {domains.map((_, i) => {
                  const a = (Math.PI * 2 * i) / numDomains - Math.PI / 2;
                  return (
                    <line
                      key={i}
                      x1={radarCenter}
                      y1={radarCenter}
                      x2={radarCenter + radarRadius * Math.cos(a)}
                      y2={radarCenter + radarRadius * Math.sin(a)}
                      stroke="#f1f5f9"
                      strokeWidth={1}
                    />
                  );
                })}

                <polygon
                  points={teamRadarPolygonPoints}
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />

                {memberStats.evaluatedCount > 0 && (
                  <>
                    <polygon
                      points={radarPolygonPoints}
                      fill="rgba(99, 102, 241, 0.28)"
                      stroke="#4f46e5"
                      strokeWidth={2.5}
                      className="transition-all duration-300"
                    />
                    {memberDomainStats.map((p, idx) => (
                      <circle key={idx} cx={p.x} cy={p.y} r={4} fill="#4338ca" stroke="#ffffff" strokeWidth={1.5} />
                    ))}
                  </>
                )}

                {memberDomainStats.map((p, idx) => {
                  const labelRadius = radarRadius + 22;
                  const lx = radarCenter + labelRadius * Math.cos(p.angle);
                  const ly = radarCenter + labelRadius * Math.sin(p.angle);
                  const isRight = Math.cos(p.angle) > 0.05;
                  const isLeft = Math.cos(p.angle) < -0.05;
                  const textAnchor = isRight ? 'start' : isLeft ? 'end' : 'middle';

                  return (
                    <text
                      key={idx}
                      x={lx}
                      y={ly + 3}
                      textAnchor={textAnchor}
                      className="text-[9px] font-bold fill-slate-700 select-none"
                    >
                      {p.domain} ({p.avgScore !== null ? p.avgScore.toFixed(1) : '—'})
                    </text>
                  );
                })}
              </svg>
            ) : (
              <p className="text-xs text-slate-400 py-10">Cần ít nhất 3 Domain để hiển thị biểu đồ Radar.</p>
            )}
          </div>

          <div className="flex items-center justify-center gap-4 text-xs pt-2 border-t border-slate-100 font-medium">
            <span className="flex items-center gap-1.5 text-indigo-700 font-bold">
              <span className="w-3 h-3 bg-indigo-600 rounded-sm inline-block" />
              <span>{selectedMember.name}</span>
            </span>
            <span className="flex items-center gap-1.5 text-slate-500">
              <span className="w-3 h-3 border border-slate-400 border-dashed rounded-sm inline-block" />
              <span>Trung Bình Toàn Đội ({teamOverallAvg !== null ? teamOverallAvg.toFixed(2) : '—'})</span>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200">
              <span className="text-[9px] font-bold uppercase text-emerald-800 block">Domain Điểm Cao Nhất</span>
              <strong className="text-slate-900 text-xs truncate block mt-0.5">
                {evaluatedMemberDomains[0]?.domain || 'Chưa đánh giá'}
              </strong>
              <span className="text-[10px] text-emerald-700 font-bold">
                {evaluatedMemberDomains[0] ? `${evaluatedMemberDomains[0].l2Count} kỹ năng L2` : '—'}
              </span>
            </div>

            <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200">
              <span className="text-[9px] font-bold uppercase text-amber-800 block">Domain Điểm Thấp Nhất</span>
              <strong className="text-slate-900 text-xs truncate block mt-0.5">
                {evaluatedMemberDomains[evaluatedMemberDomains.length - 1]?.domain || 'Chưa đánh giá'}
              </strong>
              <span className="text-[10px] text-amber-800 font-bold">
                {evaluatedMemberDomains.length > 0
                  ? `${evaluatedMemberDomains[evaluatedMemberDomains.length - 1].l1Count} kỹ năng L1`
                  : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Domain Scores Breakdown */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Target className="w-4 h-4 text-indigo-600" />
                <span>Chi Tiết Điểm Năng Lực Theo {numDomains} Domains</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Thống kê điểm trung bình thực tế trên các kỹ năng đã được đánh giá của {selectedMember.name}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
            {sortedMemberDomains.map(item => {
              const scorePct = item.avgScore !== null ? Math.min(100, Math.round((item.avgScore / 2.0) * 100)) : 0;

              return (
                <div key={item.domain} className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-xs">{item.domain}</span>
                      <span className="text-[10px] text-slate-400">
                        ({item.evalCount}/{item.totalSkills} đã ĐG)
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-emerald-700 font-bold text-[11px]">
                        L2: {item.l2Count}/{item.evalCount} ({item.l2Pct}%)
                      </span>
                      <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 tabular-nums">
                        {item.avgScore !== null ? `${item.avgScore.toFixed(2)} / 2.0` : '—'}
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${scorePct}%` }}
                      className={`h-full rounded-full transition-all ${
                        scorePct >= 75 ? 'bg-emerald-500' : scorePct >= 40 ? 'bg-amber-400' : 'bg-slate-400'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3b. Level Distribution across Domains */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              <span>Phân Phối Cấp Độ Của {selectedMember.name} ({numDomains} Domains)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Số lượng kỹ năng theo từng mức trong SharePoint (L2, L1, L0 và Chưa đánh giá)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-lg border border-emerald-200/90 flex items-center gap-1.5 shadow-2xs">
              <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full" />
              <span>L2: {memberStats.l2Count} ({pctOfTotal(memberStats.l2Count)}%)</span>
            </span>

            <span className="px-2.5 py-1 bg-amber-50 text-amber-800 rounded-lg border border-amber-200/90 flex items-center gap-1.5 shadow-2xs">
              <span className="w-2.5 h-2.5 bg-amber-400 rounded-full" />
              <span>L1: {memberStats.l1Count} ({pctOfTotal(memberStats.l1Count)}%)</span>
            </span>

            <span className="px-2.5 py-1 bg-rose-50 text-rose-800 rounded-lg border border-rose-200/90 flex items-center gap-1.5 shadow-2xs">
              <span className="w-2.5 h-2.5 bg-rose-500 rounded-full" />
              <span>L0: {memberStats.l0Count} ({pctOfTotal(memberStats.l0Count)}%)</span>
            </span>

            <span className="px-2.5 py-1 bg-white text-slate-500 rounded-lg border border-dashed border-slate-300 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-slate-200 rounded-full" />
              <span>Chưa ĐG: {memberStats.unratedCount} ({pctOfTotal(memberStats.unratedCount)}%)</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {domainLevelDistribution.map(item => (
            <div key={item.domain} className="p-3 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-1.5 hover:bg-slate-50 transition-colors">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-slate-900 text-xs truncate" title={item.domain}>{item.domain}</span>
                  <span className="text-[10px] text-slate-400 font-mono shrink-0">({item.total} kỹ năng)</span>
                </div>

                <div className="flex items-center gap-2 text-[10px] font-mono shrink-0">
                  <span className="text-emerald-700 font-bold">L2: {item.l2}</span>
                  <span className="text-amber-700 font-bold">L1: {item.l1}</span>
                  <span className="text-rose-700 font-bold">L0: {item.l0}</span>
                  {item.unrated > 0 && <span className="text-slate-400">—: {item.unrated}</span>}
                </div>
              </div>

              <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden flex shadow-2xs">
                {item.l2 > 0 && (
                  <div style={{ width: `${item.l2Pct}%` }} className="bg-emerald-500 h-full" title={`L2: ${item.l2}`} />
                )}
                {item.l1 > 0 && (
                  <div style={{ width: `${item.l1Pct}%` }} className="bg-amber-400 h-full" title={`L1: ${item.l1}`} />
                )}
                {item.l0 > 0 && (
                  <div style={{ width: `${item.l0Pct}%` }} className="bg-rose-500 h-full" title={`L0: ${item.l0}`} />
                )}
                {item.unrated > 0 && (
                  <div style={{ width: `${item.unratedPct}%` }} className="bg-slate-100 h-full" title={`Chưa đánh giá: ${item.unrated}`} />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Detailed Skill Matrix List */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <span>Danh Sách Kỹ Năng Của {selectedMember.name} ({displayedSkills.length} / {skills.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Hiển thị trực tiếp dữ liệu đánh giá, vai trò và minh chứng từ file SharePoint
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="font-semibold text-slate-700">Domain:</label>
            <select
              value={filterDomain}
              onChange={e => setFilterDomain(e.target.value)}
              className="px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-hidden"
            >
              <option value="all">Tất cả {domains.length} Domains</option>
              {domains.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[480px] overflow-y-auto p-1">
          {displayedSkills.map(s => {
            const def = s.level ? defMap[s.level] : null;
            const visualMeta = getLevelVisualMeta(s.level);
            const isOwner = s.owner === selectedMember.name;
            const isBackup = s.backup === selectedMember.name;
            const isSme = s.sme === selectedMember.name;

            return (
              <div
                key={s.id}
                className={`p-3 rounded-xl border transition-all ${
                  visualMeta ? visualMeta.cardClass : UNRATED_STYLE.cardClass
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <span className="font-bold text-slate-900 text-xs block truncate" title={s.skill}>
                    {s.skill}
                  </span>
                  {def ? (
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${def.bgClass} ${def.textClass} border ${def.borderClass}`}>
                      {s.level}: {def.name}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono shrink-0 bg-white text-slate-400 border border-dashed border-slate-300">
                      —: Chưa ĐG
                    </span>
                  )}
                </div>

                <div className="text-[10px] text-slate-500 mb-2 truncate">
                  Domain: <span className="font-semibold text-slate-700">{s.domain}</span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px] border-t border-slate-100 pt-1.5">
                  {isSme && (
                    <span className="px-1.5 py-0.2 rounded bg-purple-100 text-purple-800 font-bold border border-purple-200">
                      SME
                    </span>
                  )}
                  {isOwner && (
                    <span className="px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-800 font-bold border border-indigo-200">
                      Owner
                    </span>
                  )}
                  {isBackup && (
                    <span className="px-1.5 py-0.2 rounded bg-teal-100 text-teal-800 font-bold border border-teal-200">
                      Backup
                    </span>
                  )}
                  {!isSme && !isOwner && !isBackup && (
                    <span className="text-slate-400 italic">Không giữ vai trò Owner/Backup/SME</span>
                  )}
                </div>

                {(s.memberEvidence?.[selectedMember.name] || s.evidence) && (
                  <div className="mt-2 text-[10px] text-indigo-700 bg-indigo-50/80 p-1.5 rounded border border-indigo-100 flex items-center justify-between">
                    <span className="truncate">
                      Minh chứng: {s.memberEvidence?.[selectedMember.name] || s.evidence}
                    </span>
                    <ExternalLink className="w-3 h-3 shrink-0 ml-1" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
