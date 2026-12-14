import React, { useState, useMemo } from 'react';
import { SharePointCompetencyDef, SkillItem, TeamMember } from '../types/skills';
import { buildCompetencyDefMap, getEvaluatedScore, normalizeRating } from '../utils/competencyUtils';
import {
  Radar,
  Grid3X3,
  Award,
  ShieldCheck,
  ShieldAlert,
  PieChart as PieIcon,
  Filter,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

interface AdvancedDataVisualizationsProps {
  skills: SkillItem[];
  members: TeamMember[];
  competencyDefs?: SharePointCompetencyDef[];
}

export const AdvancedDataVisualizations: React.FC<AdvancedDataVisualizationsProps> = ({
  skills,
  members,
  competencyDefs
}) => {
  const [selectedEngineerForRadar, setSelectedEngineerForRadar] = useState<string>('all');
  const [heatmapDomainFilter, setHeatmapDomainFilter] = useState<string>('all');
  const [activeSubTab, setActiveSubTab] = useState<'radar' | 'heatmap' | 'spof_donut' | 'certs'>('radar');

  const defMap = useMemo(() => buildCompetencyDefMap(competencyDefs), [competencyDefs]);
  const domains = useMemo(() => Array.from(new Set(skills.map(s => s.domain).filter(Boolean))).sort(), [skills]);

  // 1. Domain Average Score strictly over evaluated SharePoint cells
  const radarDomainData = useMemo(() => {
    return domains.map(domain => {
      const domainSkills = skills.filter(s => s.domain === domain);

      let teamScoreSum = 0;
      let teamEvalCount = 0;

      let memberScoreSum = 0;
      let memberEvalCount = 0;

      domainSkills.forEach(s => {
        members.forEach(m => {
          const score = getEvaluatedScore(s.ratings?.[m.name]);
          if (score === null) return;
          teamScoreSum += score;
          teamEvalCount++;

          if (selectedEngineerForRadar !== 'all' && m.name === selectedEngineerForRadar) {
            memberScoreSum += score;
            memberEvalCount++;
          }
        });
      });

      const teamAvg = teamEvalCount > 0 ? Number((teamScoreSum / teamEvalCount).toFixed(2)) : null;
      const memberAvg = memberEvalCount > 0 ? Number((memberScoreSum / memberEvalCount).toFixed(2)) : null;

      const l2Count = domainSkills.filter(s =>
        selectedEngineerForRadar === 'all'
          ? members.some(m => (getEvaluatedScore(s.ratings?.[m.name]) ?? -1) >= 2)
          : (getEvaluatedScore(s.ratings?.[selectedEngineerForRadar]) ?? -1) >= 2
      ).length;

      return {
        domain,
        totalSkills: domainSkills.length,
        teamAvg,
        memberAvg,
        teamEvalCount,
        memberEvalCount,
        l2Count,
        l2Percentage: domainSkills.length > 0 ? Math.round((l2Count / domainSkills.length) * 100) : 0
      };
    });
  }, [domains, skills, members, selectedEngineerForRadar]);

  // 2. SPOF & Role Coverage Statistics
  const coverageStats = useMemo(() => {
    const totalSkills = skills.length;
    let fullCoverage = 0;
    let missingBackup = 0;
    let missingSME = 0;
    let noRolesAssigned = 0;

    skills.forEach(s => {
      const hasOwner = Boolean(s.owner);
      const hasBackup = Boolean(s.backup);
      const hasSME = Boolean(s.sme);

      if (hasOwner && hasBackup && hasSME) {
        fullCoverage++;
      } else if ((hasOwner || hasSME) && !hasBackup) {
        missingBackup++;
      } else if (!hasSME && hasOwner) {
        missingSME++;
      } else if (!hasOwner && !hasBackup && !hasSME) {
        noRolesAssigned++;
      } else {
        missingBackup++;
      }
    });

    const fullPct = totalSkills > 0 ? Math.round((fullCoverage / totalSkills) * 100) : 0;
    const backupPct = totalSkills > 0 ? Math.round((missingBackup / totalSkills) * 100) : 0;
    const smePct = totalSkills > 0 ? Math.round((missingSME / totalSkills) * 100) : 0;

    return {
      totalSkills,
      fullCoverage,
      missingBackup,
      missingSME,
      noRolesAssigned,
      fullPct,
      backupPct,
      smePct
    };
  }, [skills]);

  // 3. Evidence / Certifications from SharePoint
  const certStats = useMemo(() => {
    const certsByMember: Record<string, { member: TeamMember; certList: string[] }> = {};
    let totalCertsCount = 0;

    members.forEach(m => {
      certsByMember[m.name] = { member: m, certList: [] };
    });

    skills.forEach(s => {
      members.forEach(m => {
        const memEvidence = s.memberEvidence?.[m.name]?.trim();
        const sharedEvidence = s.evidence?.trim();
        const lvl = normalizeRating(s.ratings?.[m.name]);
        if (memEvidence) {
          certsByMember[m.name]?.certList.push(`${s.skill}: ${memEvidence}`);
          totalCertsCount++;
        } else if (sharedEvidence && lvl === 'L2') {
          certsByMember[m.name]?.certList.push(`${s.skill}: ${sharedEvidence}`);
          totalCertsCount++;
        }
      });
    });

    return {
      certsByMember: Object.values(certsByMember),
      totalCertsCount
    };
  }, [skills, members]);

  // 4. Heatmap Skills Filtered
  const filteredHeatmapSkills = useMemo(() => {
    if (heatmapDomainFilter === 'all') return skills;
    return skills.filter(s => s.domain === heatmapDomainFilter);
  }, [skills, heatmapDomainFilter]);

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-2xs space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-700 text-white flex items-center justify-center shadow-xs">
            <PieIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">
              Phân Tích Chi Tiết Theo Domain & Ma Trận Nhiệt 2D
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Dữ liệu thực tế trên {domains.length} domains và {members.length} thành viên từ file SharePoint (ô trống hiển thị —).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs flex-wrap">
          <button
            type="button"
            onClick={() => setActiveSubTab('radar')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activeSubTab === 'radar' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Radar className="w-3.5 h-3.5" />
            <span>Điểm Theo Domain</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('heatmap')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activeSubTab === 'heatmap' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>Ma Trận Nhiệt 2D</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('spof_donut')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activeSubTab === 'spof_donut' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Phân Bổ Vai Trò</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('certs')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activeSubTab === 'certs' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Minh Chứng</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: MULTI-DOMAIN AVERAGES */}
      {activeSubTab === 'radar' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-800 text-xs">So Sánh Với Thành Viên:</span>
              <select
                value={selectedEngineerForRadar}
                onChange={e => setSelectedEngineerForRadar(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-hidden focus:border-indigo-500"
              >
                <option value="all">Toàn Đội Ngũ (Trung Bình Các Ô Đã Đánh Giá)</option>
                {members.map(m => (
                  <option key={m.name} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-4 text-xs font-bold">
              <span className="flex items-center gap-1.5 text-indigo-700">
                <span className="w-3 h-3 rounded-full bg-indigo-600 inline-block" />
                <span>Trung Bình Đội Ngũ</span>
              </span>
              {selectedEngineerForRadar !== 'all' && (
                <span className="flex items-center gap-1.5 text-emerald-700">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
                  <span>{selectedEngineerForRadar}</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
            {radarDomainData.map(d => {
              const maxVal = 2.0;
              const teamPct = d.teamAvg !== null ? Math.min(100, Math.round((d.teamAvg / maxVal) * 100)) : 0;
              const memberPct = d.memberAvg !== null ? Math.min(100, Math.round((d.memberAvg / maxVal) * 100)) : 0;

              return (
                <div
                  key={d.domain}
                  className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200/90 transition-colors flex flex-col justify-between"
                >
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase block truncate" title={d.domain}>
                      {d.domain}
                    </span>
                    <span className="text-xs font-black text-slate-900 block mt-1">
                      {d.teamAvg !== null ? d.teamAvg.toFixed(2) : '—'}{' '}
                      <span className="text-[9px] font-normal text-slate-400">/ 2.0</span>
                    </span>
                  </div>

                  <div className="space-y-1.5 mt-3">
                    <div>
                      <div className="flex justify-between text-[9px] text-slate-400 font-medium mb-0.5">
                        <span>Đội ngũ</span>
                        <span>{d.teamAvg !== null ? `${teamPct}%` : '—'}</span>
                      </div>
                      <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${teamPct}%` }}
                          className="bg-indigo-600 h-full rounded-full transition-all"
                        />
                      </div>
                    </div>

                    {selectedEngineerForRadar !== 'all' && (
                      <div>
                        <div className="flex justify-between text-[9px] text-emerald-700 font-bold mb-0.5">
                          <span className="truncate">{selectedEngineerForRadar}</span>
                          <span>{d.memberAvg !== null ? `${d.memberAvg.toFixed(2)}` : '—'}</span>
                        </div>
                        <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${memberPct}%` }}
                            className="bg-emerald-500 h-full rounded-full transition-all"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-2 text-[9px] font-bold text-slate-600 border-t border-slate-200/60 pt-1 flex justify-between">
                    <span>{d.totalSkills} Kỹ năng</span>
                    <span className="text-emerald-700">L2: {d.l2Count}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: 2D HEATMAP GRID */}
      {activeSubTab === 'heatmap' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2 text-xs">
              <Filter className="w-4 h-4 text-indigo-600" />
              <label className="font-bold text-slate-800">Lọc theo Domain:</label>
              <select
                value={heatmapDomainFilter}
                onChange={e => setHeatmapDomainFilter(e.target.value)}
                className="px-3 py-1 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-hidden focus:border-indigo-500"
              >
                <option value="all">Tất cả {domains.length} Domains ({skills.length} Kỹ năng)</option>
                {domains.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 bg-emerald-500 rounded-sm border border-emerald-600 inline-block" />
                <span className="text-emerald-800">L2: {defMap.L2.name}</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 bg-amber-400 rounded-sm border border-amber-500 inline-block" />
                <span className="text-amber-800">L1: {defMap.L1.name}</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 bg-rose-400 rounded-sm border border-rose-500 inline-block" />
                <span className="text-rose-800">L0: {defMap.L0.name}</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 bg-white rounded-sm border border-dashed border-slate-300 inline-block" />
                <span className="text-slate-400">—: Chưa đánh giá</span>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 max-h-[500px]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-900 text-white font-bold sticky top-0 z-10 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="p-3 sticky left-0 bg-slate-900 z-20 min-w-[200px] border-r border-slate-800">
                    Kỹ Năng Công Nghệ
                  </th>
                  <th className="p-3 min-w-[120px] border-r border-slate-800">Domain</th>
                  {members.map(m => (
                    <th key={m.name} className="p-2.5 text-center min-w-[80px] border-r border-slate-800">
                      <span className="block font-bold text-white">{m.name}</span>
                    </th>
                  ))}
                  <th className="p-3 text-center min-w-[100px]">Owner / Backup</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredHeatmapSkills.map((s, idx) => (
                  <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-2.5 font-bold text-slate-900 sticky left-0 bg-white z-10 border-r border-slate-200 shadow-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-400 font-mono">#{idx + 1}</span>
                        <span>{s.skill}</span>
                      </div>
                    </td>
                    <td className="p-2.5 text-slate-600 text-[11px] border-r border-slate-100">
                      {s.domain}
                    </td>
                    {members.map(m => {
                      const lvl = normalizeRating(s.ratings?.[m.name]);
                      const cellBg =
                        lvl === 'L5'
                          ? 'bg-purple-600 text-white border border-purple-700 font-black'
                          : lvl === 'L4'
                          ? 'bg-indigo-600 text-white border border-indigo-700 font-black'
                          : lvl === 'L3'
                          ? 'bg-sky-500 text-white border border-sky-600 font-black'
                          : lvl === 'L2'
                          ? 'bg-emerald-500 text-white border border-emerald-600 font-black'
                          : lvl === 'L1'
                          ? 'bg-amber-300 text-amber-950 border border-amber-400 font-bold'
                          : lvl === 'L0'
                          ? 'bg-rose-100 text-rose-900 border border-rose-300 font-bold'
                          : 'bg-white text-slate-400 border border-dashed border-slate-200 font-normal';

                      return (
                        <td key={m.name} className="p-1.5 text-center border-r border-slate-100">
                          <span className={`inline-block w-full py-1 rounded text-center text-xs font-mono shadow-2xs ${cellBg}`}>
                            {lvl || '—'}
                          </span>
                        </td>
                      );
                    })}
                    <td className="p-2 text-center text-[10px] text-slate-600 font-semibold">
                      <div className="truncate max-w-[120px]" title={`Owner: ${s.owner || '—'} | Backup: ${s.backup || '—'}`}>
                        Owner: {s.owner || '—'}
                        <br />
                        Backup: {s.backup || '—'}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: SPOF & ROLE COVERAGE */}
      {activeSubTab === 'spof_donut' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-emerald-50/70 rounded-xl border border-emerald-200 space-y-2">
              <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Đủ Owner + Backup + SME</span>
              </span>
              <div className="text-2xl font-black text-emerald-700 font-mono">
                {coverageStats.fullCoverage}{' '}
                <span className="text-xs font-bold text-emerald-600">
                  / {coverageStats.totalSkills} ({coverageStats.fullPct}%)
                </span>
              </div>
              <p className="text-[11px] text-emerald-800">
                Số kỹ năng đã điền đủ cả 3 cột Owner, Backup và SME trong file SharePoint.
              </p>
            </div>

            <div className="p-4 bg-amber-50/70 rounded-xl border border-amber-200 space-y-2">
              <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Có Owner/SME Nhưng Thiếu Backup</span>
              </span>
              <div className="text-2xl font-black text-amber-700 font-mono">
                {coverageStats.missingBackup}{' '}
                <span className="text-xs font-bold text-amber-600">
                  / {coverageStats.totalSkills} ({coverageStats.backupPct}%)
                </span>
              </div>
              <p className="text-[11px] text-amber-800">
                Số kỹ năng đã có Owner hoặc SME nhưng cột Backup đang để trống.
              </p>
            </div>

            <div className="p-4 bg-rose-50/70 rounded-xl border border-rose-200 space-y-2">
              <span className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                <span>Chưa Gán Vai Trò / Thiếu SME</span>
              </span>
              <div className="text-2xl font-black text-rose-700 font-mono">
                {coverageStats.missingSME + coverageStats.noRolesAssigned}{' '}
                <span className="text-xs font-bold text-rose-600">
                  / {coverageStats.totalSkills}
                </span>
              </div>
              <p className="text-[11px] text-rose-800">
                Số kỹ năng có cột SME hoặc toàn bộ cột vai trò đang trống trong file SharePoint.
              </p>
            </div>
          </div>

          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
            <span className="text-xs font-bold text-slate-800 block">
              Tỷ Lệ Phân Bổ Cột Vai Trò Từ File SharePoint
            </span>
            <div className="w-full h-4 bg-slate-200 rounded-full flex overflow-hidden shadow-2xs">
              <div
                style={{ width: `${coverageStats.fullPct}%` }}
                className="bg-emerald-500 h-full"
                title={`Đầy đủ vai trò: ${coverageStats.fullPct}%`}
              />
              <div
                style={{ width: `${coverageStats.backupPct}%` }}
                className="bg-amber-400 h-full"
                title={`Thiếu Backup: ${coverageStats.backupPct}%`}
              />
              <div
                style={{ width: `${Math.max(0, 100 - coverageStats.fullPct - coverageStats.backupPct)}%` }}
                className="bg-rose-500 h-full"
                title={`Thiếu SME / Chưa gán: ${Math.max(0, 100 - coverageStats.fullPct - coverageStats.backupPct)}%`}
              />
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: EVIDENCE / CERTIFICATIONS */}
      {activeSubTab === 'certs' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-2">
              <Award className="w-4 h-4 text-indigo-600" />
              <span>Minh Chứng Ghi Nhận Theo {members.length} Thành Viên</span>
            </h4>
            <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200">
              {certStats.totalCertsCount} minh chứng có dữ liệu
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {certStats.certsByMember.map(item => (
              <div key={item.member.name} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center gap-2">
                  <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${item.member.avatarColor} text-white font-bold text-xs flex items-center justify-center shadow-xs`}>
                    {item.member.name.charAt(0)}
                  </div>
                  <div>
                    <span className="font-bold text-slate-900 text-xs block">{item.member.name}</span>
                  </div>
                </div>

                <div className="space-y-1 border-t border-slate-200/60 pt-2">
                  <span className="text-[10px] font-bold text-slate-600 block">Minh chứng trong file SharePoint:</span>
                  {item.certList.length > 0 ? (
                    <ul className="space-y-1">
                      {item.certList.slice(0, 5).map((cert, cIdx) => (
                        <li key={cIdx} className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span className="truncate">{cert}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-[11px] text-slate-400 italic block">
                      Chưa có dữ liệu minh chứng trong file SharePoint
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
