import React, { useState, useMemo } from 'react';
import {
  CompetencyLevel,
  SharePointCompetencyDef,
  SkillItem,
  TeamMember
} from '../types/skills';
import {
  buildCompetencyDefMap,
  computeMemberStats,
  getEvaluatedScore,
  getLevelVisualMeta,
  normalizeRating,
  UNRATED_STYLE
} from '../utils/competencyUtils';
import {
  X,
  CheckCircle2,
  Layers,
  Briefcase,
  Radar,
  Crown,
  Sparkles
} from 'lucide-react';

interface MemberProfileModalProps {
  member: TeamMember | null;
  onClose: () => void;
  skills: SkillItem[];
  competencyDefs?: SharePointCompetencyDef[];
  onFilterMember: (memberName: string) => void;
}

export const MemberProfileModal: React.FC<MemberProfileModalProps> = ({
  member,
  onClose,
  skills,
  competencyDefs,
  onFilterMember
}) => {
  const [activeTab, setActiveTab] = useState<'radar' | 'responsibilities' | 'skills'>('radar');
  const [respFilter, setRespFilter] = useState<'all' | 'owner' | 'sme' | 'backup' | 'spof'>('all');
  const [skillLevelFilter, setSkillLevelFilter] = useState<'all' | 'L2' | 'L1' | 'L0' | 'unrated'>('all');

  const defMap = useMemo(() => buildCompetencyDefMap(competencyDefs), [competencyDefs]);

  const memberName = member?.name || '';

  const stats = useMemo(
    () => computeMemberStats(skills, memberName),
    [skills, memberName]
  );

  const memberSkills = useMemo(() => {
    return skills.map(s => {
      const lvl = normalizeRating(s.ratings?.[memberName]);
      const score = getEvaluatedScore(lvl);
      return {
        ...s,
        level: lvl as CompetencyLevel | '',
        score
      };
    });
  }, [skills, memberName]);

  const ownedSkills = useMemo(() => skills.filter(s => s.owner === memberName), [skills, memberName]);
  const backupSkills = useMemo(() => skills.filter(s => s.backup === memberName), [skills, memberName]);
  const smeSkills = useMemo(() => skills.filter(s => s.sme === memberName), [skills, memberName]);
  const assignedAnySkills = useMemo(
    () => skills.filter(s => s.owner === memberName || s.backup === memberName || s.sme === memberName),
    [skills, memberName]
  );
  const spofResponsibleSkills = useMemo(
    () => skills.filter(s => (s.owner === memberName || s.sme === memberName) && !s.backup),
    [skills, memberName]
  );

  const responsibilityByDomain = useMemo(() => {
    const map: Record<string, { domain: string; ownerCount: number; smeCount: number; backupCount: number; total: number }> = {};

    assignedAnySkills.forEach(s => {
      const d = (s.domain || '').trim();
      if (!d) return;
      if (!map[d]) {
        map[d] = { domain: d, ownerCount: 0, smeCount: 0, backupCount: 0, total: 0 };
      }
      if (s.owner === memberName) map[d].ownerCount++;
      if (s.sme === memberName) map[d].smeCount++;
      if (s.backup === memberName) map[d].backupCount++;
      map[d].total++;
    });

    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [assignedAnySkills, memberName]);

  const filteredRespSkills = useMemo(() => {
    if (respFilter === 'owner') return ownedSkills;
    if (respFilter === 'sme') return smeSkills;
    if (respFilter === 'backup') return backupSkills;
    if (respFilter === 'spof') return spofResponsibleSkills;
    return assignedAnySkills;
  }, [respFilter, assignedAnySkills, ownedSkills, smeSkills, backupSkills, spofResponsibleSkills]);

  const filteredMemberSkills = useMemo(() => {
    if (skillLevelFilter === 'all') return memberSkills;
    if (skillLevelFilter === 'unrated') return memberSkills.filter(s => !s.level);
    return memberSkills.filter(s => s.level === skillLevelFilter);
  }, [memberSkills, skillLevelFilter]);

  const domains = useMemo(
    () => Array.from(new Set(skills.map(s => s.domain).filter(Boolean))).sort(),
    [skills]
  );
  const numDomains = domains.length;
  const radarRadius = 110;
  const radarCenter = 140;

  const memberDomainStats = useMemo(() => {
    if (numDomains === 0) return [];
    return domains.map((domain, index) => {
      const domainSkills = skills.filter(s => s.domain === domain);
      let scoreSum = 0;
      let evalCount = 0;
      let l2Count = 0;

      domainSkills.forEach(s => {
        const score = getEvaluatedScore(s.ratings?.[memberName]);
        if (score === null) return;
        scoreSum += score;
        evalCount++;
        if (score >= 2) l2Count++;
      });

      const dAvg = evalCount > 0 ? Number((scoreSum / evalCount).toFixed(2)) : null;
      const l2Pct = evalCount > 0 ? Math.round((l2Count / evalCount) * 100) : 0;

      const angle = (Math.PI * 2 * index) / numDomains - Math.PI / 2;
      const rVal = dAvg !== null ? (dAvg / 2.0) * radarRadius : 0;
      const x = radarCenter + rVal * Math.cos(angle);
      const y = radarCenter + rVal * Math.sin(angle);

      return {
        domain,
        totalSkills: domainSkills.length,
        evalCount,
        avgScore: dAvg,
        l2Count,
        l2Pct,
        angle,
        x,
        y
      };
    });
  }, [domains, numDomains, skills, memberName]);

  const radarPolygonPoints = useMemo(
    () => memberDomainStats.map(p => `${p.x},${p.y}`).join(' '),
    [memberDomainStats]
  );

  const evaluatedDomains = useMemo(
    () => memberDomainStats.filter(d => d.avgScore !== null).sort((a, b) => (b.avgScore ?? 0) - (a.avgScore ?? 0)),
    [memberDomainStats]
  );

  if (!member) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${member.avatarColor} flex items-center justify-center text-white font-black text-2xl shadow-lg border-2 border-white/20 shrink-0`}>
                {member.name.charAt(0)}
              </div>
              <div>
                <h3 className="text-xl font-extrabold tracking-tight">{member.name}</h3>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 mt-1.5">
                  <span className="font-mono text-indigo-300 font-bold">
                    Điểm TB (đã đánh giá): {stats.avgScore !== null ? `${stats.avgScore.toFixed(2)} / 2.0` : 'Chưa đánh giá'}
                  </span>
                  <span className="font-mono text-slate-300">
                    Đã đánh giá: {stats.evaluatedCount} / {skills.length} kỹ năng ({stats.coveragePct}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="bg-white/10 backdrop-blur-xs px-3.5 py-2 rounded-xl border border-white/15 text-center">
                <span className="text-[10px] uppercase font-bold text-slate-300 block">Mức L2</span>
                <span className="text-xl font-black text-emerald-400 tabular-nums">
                  {stats.l2Count}
                </span>
              </div>

              <div className="bg-white/10 backdrop-blur-xs px-3.5 py-2 rounded-xl border border-white/15 text-center">
                <span className="text-[10px] uppercase font-bold text-slate-300 block">Mức L1</span>
                <span className="text-xl font-black text-amber-300 tabular-nums">
                  {stats.l1Count}
                </span>
              </div>

              <div className="bg-white/10 backdrop-blur-xs px-3.5 py-2 rounded-xl border border-rose-400/30 text-center">
                <span className="text-[10px] uppercase font-bold text-rose-200 block">Mức L0</span>
                <span className="text-xl font-black text-rose-300 tabular-nums">
                  {stats.l0Count}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 shrink-0 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('radar')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold rounded-t-xl transition-all border-t border-x shrink-0 cursor-pointer ${
              activeTab === 'radar'
                ? 'bg-white text-indigo-700 border-slate-200 -mb-px shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-slate-100'
            }`}
          >
            <Radar className="w-4 h-4 text-indigo-600" />
            <span>Biểu Đồ Theo Domain</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('responsibilities')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold rounded-t-xl transition-all border-t border-x shrink-0 cursor-pointer ${
              activeTab === 'responsibilities'
                ? 'bg-white text-indigo-700 border-slate-200 -mb-px shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-slate-100'
            }`}
          >
            <Crown className="w-4 h-4 text-amber-500" />
            <span>Vai Trò Owner / Backup / SME ({assignedAnySkills.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('skills')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all border-t border-x shrink-0 cursor-pointer ${
              activeTab === 'skills'
                ? 'bg-white text-indigo-700 border-slate-200 -mb-px shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-slate-100'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Danh Sách Kỹ Năng ({skills.length})</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-700 flex-1">
          {/* TAB 1: RADAR */}
          {activeTab === 'radar' && (
            <div className="space-y-5">
              <div className="bg-slate-50/80 p-5 rounded-2xl border border-slate-200/90 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                  <div>
                    <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                      <Radar className="w-4 h-4 text-indigo-600" />
                      <span>Biểu Đồ Năng Lực Theo {numDomains} Domains ({member.name})</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Tính theo điểm trung bình các ô đã được đánh giá trong file SharePoint (ô trống hiển thị —)
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 block uppercase font-semibold">Điểm Trung Bình:</span>
                    <span className="text-base font-black text-indigo-700 font-mono tabular-nums">
                      {stats.avgScore !== null ? `${stats.avgScore.toFixed(2)} / 2.0` : '—'}
                    </span>
                  </div>
                </div>

                {stats.evaluatedCount === 0 ? (
                  <div className="p-8 text-center bg-white rounded-xl border border-dashed border-slate-300 text-slate-500">
                    Thành viên <strong>{member.name}</strong> hiện chưa có ô đánh giá nào trong file SharePoint ({stats.unratedCount} / {skills.length} ô đang để trống).
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col items-center justify-center relative py-2">
                      {numDomains >= 3 && (
                        <svg className="w-full max-w-[340px] h-[280px] overflow-visible" viewBox="0 0 280 280">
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
                            points={radarPolygonPoints}
                            fill="rgba(99, 102, 241, 0.3)"
                            stroke="#4f46e5"
                            strokeWidth={2.5}
                          />

                          {memberDomainStats.map((p, idx) => (
                            <circle key={idx} cx={p.x} cy={p.y} r={4} fill="#4338ca" stroke="#ffffff" strokeWidth={1.5} />
                          ))}

                          {memberDomainStats.map((p, idx) => {
                            const labelRadius = radarRadius + 20;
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
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <div className="p-3 bg-emerald-50/90 rounded-xl border border-emerald-200">
                        <span className="text-[10px] font-bold uppercase text-emerald-800 block">
                          Domain Điểm Cao Nhất:
                        </span>
                        <span className="font-bold text-slate-900 text-xs mt-0.5 block">
                          {evaluatedDomains[0]
                            ? `${evaluatedDomains[0].domain} (${evaluatedDomains[0].avgScore?.toFixed(2)} / 2.0)`
                            : '—'}
                        </span>
                        <span className="text-[11px] text-emerald-700 mt-1 block">
                          {evaluatedDomains[0]
                            ? `Đạt L2 ở ${evaluatedDomains[0].l2Count} / ${evaluatedDomains[0].evalCount} kỹ năng đã đánh giá.`
                            : ''}
                        </span>
                      </div>

                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="text-[10px] font-bold uppercase text-slate-700 block">
                          Domain Điểm Thấp Nhất:
                        </span>
                        <span className="font-bold text-slate-900 text-xs mt-0.5 block">
                          {evaluatedDomains.length > 0
                            ? `${evaluatedDomains[evaluatedDomains.length - 1].domain} (${evaluatedDomains[evaluatedDomains.length - 1].avgScore?.toFixed(2)} / 2.0)`
                            : '—'}
                        </span>
                        <span className="text-[11px] text-slate-600 mt-1 block">
                          {evaluatedDomains.length > 0
                            ? `Ô chưa đánh giá toàn bộ: ${stats.unratedCount} kỹ năng`
                            : ''}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ROLES FROM SHAREPOINT */}
          {activeTab === 'responsibilities' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div
                  onClick={() => setRespFilter(respFilter === 'owner' ? 'all' : 'owner')}
                  className={`p-3 rounded-xl border transition-all cursor-pointer ${
                    respFilter === 'owner' ? 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span className="text-slate-500 block text-[10px] font-bold uppercase tracking-wider">Owner</span>
                  <strong className="text-indigo-700 text-2xl font-black tabular-nums block mt-0.5">
                    {ownedSkills.length}
                  </strong>
                </div>

                <div
                  onClick={() => setRespFilter(respFilter === 'sme' ? 'all' : 'sme')}
                  className={`p-3 rounded-xl border transition-all cursor-pointer ${
                    respFilter === 'sme' ? 'bg-purple-50 border-purple-300 ring-2 ring-purple-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span className="text-slate-500 block text-[10px] font-bold uppercase tracking-wider">SME</span>
                  <strong className="text-purple-700 text-2xl font-black tabular-nums block mt-0.5">
                    {smeSkills.length}
                  </strong>
                </div>

                <div
                  onClick={() => setRespFilter(respFilter === 'backup' ? 'all' : 'backup')}
                  className={`p-3 rounded-xl border transition-all cursor-pointer ${
                    respFilter === 'backup' ? 'bg-teal-50 border-teal-300 ring-2 ring-teal-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span className="text-slate-500 block text-[10px] font-bold uppercase tracking-wider">Backup</span>
                  <strong className="text-teal-700 text-2xl font-black tabular-nums block mt-0.5">
                    {backupSkills.length}
                  </strong>
                </div>

                <div
                  onClick={() => setRespFilter(respFilter === 'spof' ? 'all' : 'spof')}
                  className={`p-3 rounded-xl border transition-all cursor-pointer ${
                    respFilter === 'spof' ? 'bg-rose-50 border-rose-300 ring-2 ring-rose-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span className="text-slate-500 block text-[10px] font-bold uppercase tracking-wider">Thiếu Backup</span>
                  <strong className={`text-2xl font-black tabular-nums block mt-0.5 ${spofResponsibleSkills.length > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                    {spofResponsibleSkills.length}
                  </strong>
                </div>
              </div>

              {assignedAnySkills.length === 0 ? (
                <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                  File SharePoint hiện không gán <strong>{member.name}</strong> ở các cột Owner, Backup hoặc SME.
                </div>
              ) : (
                <>
                  <div className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200/90 space-y-3">
                    <div className="flex items-center justify-between">
                      <h5 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
                        <Layers className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Phân Bổ Vai Trò Theo Domain</span>
                      </h5>
                      <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-lg">
                        {responsibilityByDomain.length} Domains
                      </span>
                    </div>

                    <div className="space-y-2">
                      {responsibilityByDomain.map(item => (
                        <div key={item.domain} className="p-3 rounded-xl bg-white border border-slate-200/80 flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900 truncate pr-2">{item.domain}</span>
                          <div className="flex items-center gap-2 text-[11px] shrink-0 font-medium">
                            {item.ownerCount > 0 && (
                              <span className="text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 font-semibold">
                                {item.ownerCount} Owner
                              </span>
                            )}
                            {item.smeCount > 0 && (
                              <span className="text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 font-semibold">
                                {item.smeCount} SME
                              </span>
                            )}
                            {item.backupCount > 0 && (
                              <span className="text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200 font-semibold">
                                {item.backupCount} Backup
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                      <h5 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
                        <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Danh Sách Kỹ Năng ({filteredRespSkills.length})</span>
                      </h5>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[320px] overflow-y-auto pr-1">
                      {filteredRespSkills.map(s => {
                        const myLvl = normalizeRating(s.ratings?.[memberName]);
                        const def = myLvl ? defMap[myLvl] : null;
                        return (
                          <div key={s.id} className="p-3 rounded-xl bg-white border border-slate-200 flex flex-col justify-between gap-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="font-bold text-slate-900 text-xs block">{s.skill}</span>
                                <span className="text-[10px] text-slate-500 block mt-0.5">{s.domain}</span>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded font-bold text-[10px] shrink-0 border ${
                                  def ? `${def.bgClass} ${def.textClass} ${def.borderClass}` : 'bg-white text-slate-400 border-dashed border-slate-300'
                                }`}
                              >
                                {myLvl || '—'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: SKILLS LIST */}
          {activeTab === 'skills' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Chi tiết đánh giá từng kỹ năng từ file SharePoint:
                </span>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  {(
                    [
                      {
                        key: 'all',
                        label: `Tất cả (${skills.length})`,
                        active: 'bg-indigo-600 text-white border-indigo-600',
                        idle: 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      },
                      {
                        key: 'L2',
                        label: `L2 (${stats.l2Count})`,
                        active: 'bg-emerald-600 text-white border-emerald-700',
                        idle: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      },
                      {
                        key: 'L1',
                        label: `L1 (${stats.l1Count})`,
                        active: 'bg-amber-500 text-amber-950 border-amber-600',
                        idle: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                      },
                      {
                        key: 'L0',
                        label: `L0 (${stats.l0Count})`,
                        active: 'bg-rose-600 text-white border-rose-700',
                        idle: 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                      },
                      {
                        key: 'unrated',
                        label: `Trống (${stats.unratedCount})`,
                        active: 'bg-slate-700 text-white border-slate-800',
                        idle: 'bg-white text-slate-500 border-dashed border-slate-300 hover:bg-slate-50'
                      }
                    ] as const
                  ).map(btn => (
                    <button
                      key={btn.key}
                      type="button"
                      onClick={() => setSkillLevelFilter(btn.key)}
                      className={`px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                        skillLevelFilter === btn.key ? btn.active : btn.idle
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredMemberSkills.length === 0 ? (
                <div className="p-8 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                  Không có kỹ năng nào ở bộ lọc này.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredMemberSkills.map(s => {
                    const def = s.level ? defMap[s.level] : null;
                    const visualMeta = getLevelVisualMeta(s.level);
                    const memberCert = s.memberEvidence?.[memberName] || s.evidence;

                    return (
                      <div
                        key={s.id}
                        className={`p-3 rounded-xl border flex items-start justify-between gap-2 transition-all shadow-2xs ${
                          visualMeta ? visualMeta.cardClass : UNRATED_STYLE.cardClass
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 block truncate text-xs">{s.skill}</span>
                          <span className="text-[10px] text-slate-500 block mt-0.5">{s.domain}</span>
                          {memberCert && (
                            <div className="mt-1.5 text-[10px] text-indigo-700 flex items-center gap-1 font-medium truncate">
                              <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                              <span className="truncate">{memberCert}</span>
                            </div>
                          )}
                        </div>
                        {def ? (
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[11px] shrink-0 border ${def.bgClass} ${def.textClass} ${def.borderClass}`}
                            title={def.name}
                          >
                            {s.level}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[11px] shrink-0 border border-dashed border-slate-300 bg-white text-slate-400">
                            —
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <button
            onClick={() => {
              onFilterMember(member.name);
              onClose();
            }}
            className="px-3.5 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors border border-indigo-200 cursor-pointer"
          >
            Lọc bảng Ma Trận cho {member.name}
          </button>

          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
