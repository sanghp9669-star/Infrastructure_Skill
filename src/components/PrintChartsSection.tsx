import React, { useMemo } from 'react';
import { CompetencyDef, CompetencyLevel, SkillItem, TeamMember } from '../types/skills';
import { computeMemberStats, getEvaluatedScore, normalizeRating } from '../utils/competencyUtils';

interface PrintChartsSectionProps {
  skills: SkillItem[];
  members: TeamMember[];
  allMembers?: TeamMember[];
  defMap: Record<CompetencyLevel, CompetencyDef>;
  showSummaryCharts?: boolean;
  showMemberRadar?: boolean;
}

const CHART_COLORS = {
  L2: '#10B981', // Emerald-500
  L1: '#F59E0B', // Amber-500
  L0: '#F43F5E', // Rose-500
  UNRATED: '#CBD5E1', // Slate-300
  SCORE_BAR: '#4F46E5', // Indigo-600
  SCORE_HIGH: '#059669', // Emerald-600
  SCORE_LOW: '#D97706', // Amber-600
  GRID: '#E2E8F0', // Slate-200
  TARGET: '#0F172A', // Slate-900
  TEAM_STROKE: '#64748B', // Slate-500
  TEAM_FILL: 'rgba(148, 163, 184, 0.16)',
  MEMBER_STROKE: '#4F46E5', // Indigo-600
  MEMBER_FILL: 'rgba(79, 70, 229, 0.24)'
};

const truncateLabel = (text: string, maxLen: number): string => {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
};

export const PrintChartsSection: React.FC<PrintChartsSectionProps> = ({
  skills,
  members,
  allMembers,
  defMap,
  showSummaryCharts = true,
  showMemberRadar = true
}) => {
  const baselineMembers = allMembers && allMembers.length > 0 ? allMembers : members;

  const analytics = useMemo(() => {
    let countL0 = 0;
    let countL1 = 0;
    let countL2 = 0;
    let countUnrated = 0;
    let totalScoreSum = 0;
    let totalEvaluated = 0;

    const domainBuckets = new Map<
      string,
      { l0: number; l1: number; l2: number; unrated: number; scoreSum: number; evaluated: number; skillCount: number }
    >();

    skills.forEach(skill => {
      const domainName = skill.domain || 'Khác';
      if (!domainBuckets.has(domainName)) {
        domainBuckets.set(domainName, {
          l0: 0,
          l1: 0,
          l2: 0,
          unrated: 0,
          scoreSum: 0,
          evaluated: 0,
          skillCount: 0
        });
      }
      const bucket = domainBuckets.get(domainName)!;
      bucket.skillCount += 1;

      members.forEach(member => {
        const lvl = normalizeRating(skill.ratings?.[member.name]);
        if (!lvl) {
          countUnrated += 1;
          bucket.unrated += 1;
          return;
        }
        const score = getEvaluatedScore(lvl) ?? 0;
        totalEvaluated += 1;
        totalScoreSum += score;
        bucket.evaluated += 1;
        bucket.scoreSum += score;

        if (score >= 2) {
          countL2 += 1;
          bucket.l2 += 1;
        } else if (lvl === 'L1') {
          countL1 += 1;
          bucket.l1 += 1;
        } else {
          countL0 += 1;
          bucket.l0 += 1;
        }
      });
    });

    const totalCells = totalEvaluated + countUnrated;
    const avgScore = totalEvaluated > 0 ? totalScoreSum / totalEvaluated : 0;
    const l2EvalPct = totalEvaluated > 0 ? Math.round((countL2 / totalEvaluated) * 100) : 0;

    const memberRows = members
      .map(m => {
        const stats = computeMemberStats(skills, m.name);
        return {
          name: m.name,
          avgScore: stats.avgScore ?? 0,
          hasData: stats.avgScore !== null,
          l2Count: stats.l2Count,
          l1Count: stats.l1Count,
          l0Count: stats.l0Count,
          evaluatedCount: stats.evaluatedCount
        };
      })
      .sort((a, b) => b.avgScore - a.avgScore || b.l2Count - a.l2Count);

    const domainRows = Array.from(domainBuckets.entries())
      .map(([domain, b]) => {
        const evalTotal = b.evaluated;
        const pctL2 = evalTotal > 0 ? Math.round((b.l2 / evalTotal) * 100) : 0;
        const pctL1 = evalTotal > 0 ? Math.round((b.l1 / evalTotal) * 100) : 0;
        const pctL0 = evalTotal > 0 ? Math.max(0, 100 - pctL2 - pctL1) : 0;
        const domainAvg = evalTotal > 0 ? b.scoreSum / evalTotal : null;
        return {
          domain,
          skillCount: b.skillCount,
          evaluated: evalTotal,
          l2: b.l2,
          l1: b.l1,
          l0: b.l0,
          pctL2,
          pctL1,
          pctL0,
          avgScore: domainAvg
        };
      })
      .sort((a, b) => b.pctL2 - a.pctL2 || (b.avgScore ?? -1) - (a.avgScore ?? -1));

    // Team baseline across all SharePoint team members (strictly evaluated cells)
    let teamBaselineSum = 0;
    let teamBaselineCount = 0;
    skills.forEach(s => {
      baselineMembers.forEach(bm => {
        const sc = getEvaluatedScore(s.ratings?.[bm.name]);
        if (sc !== null) {
          teamBaselineSum += sc;
          teamBaselineCount += 1;
        }
      });
    });
    const teamOverallAvg = teamBaselineCount > 0 ? teamBaselineSum / teamBaselineCount : null;

    // Alphabetical domains for consistent Radar axis orientation across all member cards
    const radarDomains = Array.from(domainBuckets.keys()).sort((a, b) => a.localeCompare(b));
    const teamDomainAvgMap = new Map<string, number | null>();

    radarDomains.forEach(domain => {
      const domainSkills = skills.filter(s => (s.domain || 'Khác') === domain);
      let dSum = 0;
      let dCount = 0;
      domainSkills.forEach(s => {
        baselineMembers.forEach(bm => {
          const sc = getEvaluatedScore(s.ratings?.[bm.name]);
          if (sc !== null) {
            dSum += sc;
            dCount += 1;
          }
        });
      });
      teamDomainAvgMap.set(domain, dCount > 0 ? dSum / dCount : null);
    });

    const memberRadarCards = members.map(m => {
      const mStats = computeMemberStats(skills, m.name);
      const axisStats = radarDomains.map(domain => {
        const domainSkills = skills.filter(s => (s.domain || 'Khác') === domain);
        let mSum = 0;
        let mCount = 0;
        let mL2 = 0;
        domainSkills.forEach(s => {
          const sc = getEvaluatedScore(s.ratings?.[m.name]);
          if (sc !== null) {
            mSum += sc;
            mCount += 1;
            if (sc >= 2) mL2 += 1;
          }
        });
        const memberAvg = mCount > 0 ? mSum / mCount : null;
        const teamAvg = teamDomainAvgMap.get(domain) ?? null;
        return {
          domain,
          memberAvg,
          teamAvg,
          evalCount: mCount,
          l2Count: mL2
        };
      });

      const deltaVsTeam =
        mStats.avgScore !== null && teamOverallAvg !== null
          ? mStats.avgScore - teamOverallAvg
          : null;

      return {
        name: m.name,
        avgScore: mStats.avgScore,
        evaluatedCount: mStats.evaluatedCount,
        l2Count: mStats.l2Count,
        deltaVsTeam,
        axisStats
      };
    });

    return {
      countL0,
      countL1,
      countL2,
      countUnrated,
      totalEvaluated,
      totalCells,
      avgScore,
      l2EvalPct,
      memberRows,
      domainRows,
      radarDomains,
      teamOverallAvg,
      memberRadarCards
    };
  }, [skills, members, baselineMembers]);

  if (skills.length === 0 || members.length === 0 || (!showSummaryCharts && !showMemberRadar)) {
    return null;
  }

  // Donut Chart Geometry (viewBox 160x160)
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = [
    { key: 'L2', label: `L2 · ${defMap.L2.name}`, count: analytics.countL2, color: CHART_COLORS.L2 },
    { key: 'L1', label: `L1 · ${defMap.L1.name}`, count: analytics.countL1, color: CHART_COLORS.L1 },
    { key: 'L0', label: `L0 · ${defMap.L0.name}`, count: analytics.countL0, color: CHART_COLORS.L0 },
    { key: 'UNRATED', label: 'Chưa đánh giá', count: analytics.countUnrated, color: CHART_COLORS.UNRATED }
  ];

  let cumulativeOffset = 0;
  const renderedArcs = donutSegments.map(seg => {
    const ratio = analytics.totalCells > 0 ? seg.count / analytics.totalCells : 0;
    const dashLength = ratio * circumference;
    const arc = {
      ...seg,
      pct: analytics.totalCells > 0 ? Math.round(ratio * 100) : 0,
      dashArray: `${dashLength} ${Math.max(0, circumference - dashLength)}`,
      dashOffset: -cumulativeOffset
    };
    cumulativeOffset += dashLength;
    return arc;
  });

  // Member Proficiency SVG Chart Geometry
  const memberRowHeight = 22;
  const memberHeaderPad = 18;
  const memberFooterPad = 20;
  const memberSvgWidth = 480;
  const memberLabelWidth = 104;
  const memberRightPad = 88;
  const memberBarMaxW = memberSvgWidth - memberLabelWidth - memberRightPad;
  const memberSvgHeight =
    memberHeaderPad + analytics.memberRows.length * memberRowHeight + memberFooterPad;
  const targetX = memberLabelWidth + (1.5 / 2.0) * memberBarMaxW;

  // Domain Competency Stacked SVG Chart Geometry
  const domainRowHeight = 21;
  const domainHeaderPad = 20;
  const domainFooterPad = 20;
  const domainSvgWidth = 960;
  const domainLabelWidth = 220;
  const domainRightPad = 135;
  const domainBarMaxW = domainSvgWidth - domainLabelWidth - domainRightPad;
  const domainSvgHeight =
    domainHeaderPad + analytics.domainRows.length * domainRowHeight + domainFooterPad;
  const benchmark60X = domainLabelWidth + 0.6 * domainBarMaxW;

  // Member vs Team Radar SVG Geometry
  const numRadarAxes = analytics.radarDomains.length;
  const radarSvgW = 340;
  const radarSvgH = 258;
  const radarCx = 170;
  const radarCy = 130;
  const radarR = 76;

  return (
    <section className="mb-5 space-y-3" aria-label="Biểu đồ phân tích năng lực">
      {showSummaryCharts && (
        <>
          {/* Row 1: Distribution Donut + Member Proficiency */}
          <div className="grid grid-cols-12 gap-3 print-break-inside-avoid">
            {/* Chart 1: Level Distribution */}
            <div className="col-span-12 sm:col-span-5 print:col-span-5 border border-slate-300 rounded-lg bg-white p-3">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-1.5 mb-2.5">
                <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-900">
                  1. Phân Bổ Mức Độ Năng Lực
                </h2>
                <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                  {analytics.totalCells} lượt đánh giá
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="shrink-0 w-[124px] h-[124px]">
                  <svg
                    viewBox="0 0 160 160"
                    className="w-full h-full"
                    role="img"
                    aria-label="Biểu đồ tròn phân bổ mức độ năng lực L0, L1, L2"
                  >
                    <circle
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth="20"
                    />
                    <g transform="rotate(-90 80 80)">
                      {renderedArcs.map(arc =>
                        arc.count > 0 ? (
                          <circle
                            key={arc.key}
                            cx="80"
                            cy="80"
                            r={radius}
                            fill="none"
                            stroke={arc.color}
                            strokeWidth="20"
                            strokeDasharray={arc.dashArray}
                            strokeDashoffset={arc.dashOffset}
                          />
                        ) : null
                      )}
                    </g>
                    <text
                      x="80"
                      y="75"
                      textAnchor="middle"
                      fill="#0F172A"
                      fontSize="20"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {analytics.l2EvalPct}%
                    </text>
                    <text
                      x="80"
                      y="92"
                      textAnchor="middle"
                      fill="#475569"
                      fontSize="9.5"
                      fontWeight="700"
                    >
                      Đạt L2 (đã ĐG)
                    </text>
                  </svg>
                </div>

                <div className="flex-1 min-w-0 space-y-1.5 text-[10px]">
                  {renderedArcs.map(item => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 py-0.5 border-b border-slate-100 last:border-b-0"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-slate-700 font-medium truncate" title={item.label}>
                          {item.label}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-right shrink-0">
                        <span className="font-bold text-slate-900">{item.count}</span>
                        <span className="text-slate-500 ml-1">({item.pct}%)</span>
                      </div>
                    </div>
                  ))}
                  <div className="pt-1 flex items-center justify-between text-[10px] text-slate-600">
                    <span className="font-semibold">Điểm TB (ô đã ĐG):</span>
                    <span className="font-mono font-bold text-indigo-700 tabular-nums">
                      {analytics.totalEvaluated > 0 ? `${analytics.avgScore.toFixed(2)} / 2.00` : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Chart 2: Member Proficiency Horizontal Bar Chart */}
            <div className="col-span-12 sm:col-span-7 print:col-span-7 border border-slate-300 rounded-lg bg-white p-3">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-1.5 mb-2">
                <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-900">
                  2. Điểm Trung Bình Năng Lực Theo Thành Viên (Thang 0 – 2.0)
                </h2>
                <span className="text-[10px] font-mono text-slate-500">
                  Mốc mục tiêu: 1.50
                </span>
              </div>

              <svg
                viewBox={`0 0 ${memberSvgWidth} ${memberSvgHeight}`}
                className="w-full h-auto block"
                role="img"
                aria-label="Biểu đồ cột ngang điểm trung bình năng lực theo thành viên"
              >
                {[0, 0.5, 1.0, 1.5, 2.0].map(tick => {
                  const x = memberLabelWidth + (tick / 2.0) * memberBarMaxW;
                  return (
                    <g key={tick}>
                      <line
                        x1={x}
                        y1={memberHeaderPad - 4}
                        x2={x}
                        y2={memberSvgHeight - memberFooterPad}
                        stroke={tick === 1.5 ? CHART_COLORS.TARGET : CHART_COLORS.GRID}
                        strokeWidth={tick === 1.5 ? 1 : 0.8}
                        strokeDasharray={tick === 1.5 ? '3 3' : undefined}
                      />
                      <text
                        x={x}
                        y={memberSvgHeight - 5}
                        textAnchor="middle"
                        fill="#64748B"
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {tick.toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                <text
                  x={targetX}
                  y={10}
                  textAnchor="middle"
                  fill="#0F172A"
                  fontSize="8.5"
                  fontWeight="700"
                >
                  Mục tiêu 1.5
                </text>

                {analytics.memberRows.map((m, idx) => {
                  const yCenter = memberHeaderPad + idx * memberRowHeight + memberRowHeight / 2;
                  const barH = 12;
                  const barY = yCenter - barH / 2;
                  const barW = m.hasData ? Math.max(2, (m.avgScore / 2.0) * memberBarMaxW) : 0;
                  const barColor =
                    !m.hasData
                      ? '#CBD5E1'
                      : m.avgScore >= 1.5
                      ? CHART_COLORS.SCORE_HIGH
                      : m.avgScore >= 1.0
                      ? CHART_COLORS.SCORE_BAR
                      : CHART_COLORS.SCORE_LOW;

                  return (
                    <g key={m.name}>
                      <text
                        x={memberLabelWidth - 8}
                        y={yCenter + 3.5}
                        textAnchor="end"
                        fill="#1E293B"
                        fontSize="10"
                        fontWeight="600"
                      >
                        {truncateLabel(m.name, 14)}
                      </text>

                      <rect
                        x={memberLabelWidth}
                        y={barY}
                        width={memberBarMaxW}
                        height={barH}
                        rx={2}
                        fill="#F1F5F9"
                      />

                      {barW > 0 && (
                        <rect
                          x={memberLabelWidth}
                          y={barY}
                          width={barW}
                          height={barH}
                          rx={2}
                          fill={barColor}
                        />
                      )}

                      <text
                        x={memberLabelWidth + memberBarMaxW + 8}
                        y={yCenter + 3.5}
                        textAnchor="start"
                        fill="#0F172A"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {m.hasData ? m.avgScore.toFixed(2) : '—'}
                        <tspan fill="#047857" fontWeight="600">
                          {` (${m.l2Count} L2)`}
                        </tspan>
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Row 2: Domain Competency Breakdown Stacked Horizontal Bar Chart */}
          <div className="border border-slate-300 rounded-lg bg-white p-3 print-break-inside-avoid">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5 mb-2">
              <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-900">
                3. Tỷ Lệ Mức Năng Lực Theo Phân Khúc Kỹ Thuật ({analytics.domainRows.length} Domain)
              </h2>
              <div className="flex items-center gap-3 text-[9.5px] text-slate-600 font-medium">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: CHART_COLORS.L2 }} />
                  L2 ({defMap.L2.name})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: CHART_COLORS.L1 }} />
                  L1 ({defMap.L1.name})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: CHART_COLORS.L0 }} />
                  L0 ({defMap.L0.name})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 border-t border-dashed border-slate-900 inline-block" />
                  Ngưỡng sẵn sàng 60% L2
                </span>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${domainSvgWidth} ${domainSvgHeight}`}
              className="w-full h-auto block"
              role="img"
              aria-label="Biểu đồ thanh xếp chồng tỷ lệ L2, L1, L0 theo từng Domain"
            >
              {[0, 25, 50, 75, 100].map(pct => {
                const x = domainLabelWidth + (pct / 100) * domainBarMaxW;
                return (
                  <g key={pct}>
                    <line
                      x1={x}
                      y1={domainHeaderPad - 4}
                      x2={x}
                      y2={domainSvgHeight - domainFooterPad}
                      stroke={CHART_COLORS.GRID}
                      strokeWidth={0.8}
                    />
                    <text
                      x={x}
                      y={domainSvgHeight - 5}
                      textAnchor="middle"
                      fill="#64748B"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pct}%
                    </text>
                  </g>
                );
              })}

              <text
                x={domainLabelWidth + domainBarMaxW + 10}
                y={11}
                textAnchor="start"
                fill="#475569"
                fontSize="8.5"
                fontWeight="700"
              >
                % L2 · Đ.TB
              </text>

              {analytics.domainRows.map((d, idx) => {
                const yCenter = domainHeaderPad + idx * domainRowHeight + domainRowHeight / 2;
                const barH = 12;
                const barY = yCenter - barH / 2;
                const wL2 = d.evaluated > 0 ? (d.pctL2 / 100) * domainBarMaxW : 0;
                const wL1 = d.evaluated > 0 ? (d.pctL1 / 100) * domainBarMaxW : 0;
                const wL0 = d.evaluated > 0 ? Math.max(0, domainBarMaxW - wL2 - wL1) : 0;

                return (
                  <g key={d.domain}>
                    <text
                      x={domainLabelWidth - 10}
                      y={yCenter + 3.5}
                      textAnchor="end"
                      fill="#1E293B"
                      fontSize="10"
                      fontWeight="600"
                    >
                      {truncateLabel(d.domain, 28)}
                      <tspan fill="#64748B" fontSize="9" fontWeight="500">
                        {` (${d.skillCount})`}
                      </tspan>
                    </text>

                    {d.evaluated === 0 ? (
                      <rect
                        x={domainLabelWidth}
                        y={barY}
                        width={domainBarMaxW}
                        height={barH}
                        rx={2}
                        fill="#F1F5F9"
                      />
                    ) : (
                      <>
                        {wL2 > 0 && (
                          <rect
                            x={domainLabelWidth}
                            y={barY}
                            width={wL2}
                            height={barH}
                            fill={CHART_COLORS.L2}
                          />
                        )}
                        {wL1 > 0 && (
                          <rect
                            x={domainLabelWidth + wL2}
                            y={barY}
                            width={wL1}
                            height={barH}
                            fill={CHART_COLORS.L1}
                          />
                        )}
                        {wL0 > 0 && (
                          <rect
                            x={domainLabelWidth + wL2 + wL1}
                            y={barY}
                            width={wL0}
                            height={barH}
                            fill={CHART_COLORS.L0}
                          />
                        )}
                      </>
                    )}

                    <text
                      x={domainLabelWidth + domainBarMaxW + 10}
                      y={yCenter + 3.5}
                      textAnchor="start"
                      fill={d.pctL2 >= 60 ? '#047857' : '#0F172A'}
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {d.evaluated > 0 ? `${d.pctL2}%` : '—'}
                      <tspan fill="#475569" fontWeight="600">
                        {d.avgScore !== null ? ` · ${d.avgScore.toFixed(2)}` : ' · —'}
                      </tspan>
                    </text>
                  </g>
                );
              })}

              <line
                x1={benchmark60X}
                y1={domainHeaderPad - 4}
                x2={benchmark60X}
                y2={domainSvgHeight - domainFooterPad}
                stroke={CHART_COLORS.TARGET}
                strokeWidth={1.2}
                strokeDasharray="3 3"
              />
              <text
                x={benchmark60X}
                y={11}
                textAnchor="middle"
                fill="#0F172A"
                fontSize="8.5"
                fontWeight="700"
              >
                60% L2
              </text>
            </svg>
          </div>
        </>
      )}

      {/* Row 3: Member vs Team Average Radar Comparison Grid */}
      {showMemberRadar && (
        <div className="border border-slate-300 rounded-lg bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5 mb-2.5">
            <div>
              <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-900">
                {showSummaryCharts ? '4. ' : ''}Biểu Đồ Radar Năng Lực Từng Thành Viên So Với Mặt Bằng Chung Team ({analytics.memberRadarCards.length} Thành Viên)
              </h2>
              <p className="text-[9.5px] text-slate-500 mt-0.5">
                So sánh điểm trung bình từng phân khúc Domain (thang 0 – 2.0) của cá nhân với trung bình toàn đội ({baselineMembers.length} thành viên · Đ.TB chung:{' '}
                <strong className="font-mono text-slate-700">
                  {analytics.teamOverallAvg !== null ? analytics.teamOverallAvg.toFixed(2) : '—'}
                </strong>
                )
              </p>
            </div>
            <div className="flex items-center gap-3 text-[9.5px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-indigo-800">
                <span
                  className="w-3 h-2.5 rounded-[2px] border"
                  style={{ backgroundColor: CHART_COLORS.MEMBER_FILL, borderColor: CHART_COLORS.MEMBER_STROKE }}
                />
                Năng lực cá nhân
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span
                  className="w-3 h-2.5 rounded-[2px] border border-dashed"
                  style={{ backgroundColor: CHART_COLORS.TEAM_FILL, borderColor: CHART_COLORS.TEAM_STROKE }}
                />
                Mặt bằng chung Team
              </span>
            </div>
          </div>

          <div
            className={`grid gap-2.5 ${
              analytics.memberRadarCards.length === 1
                ? 'grid-cols-1 max-w-md mx-auto'
                : analytics.memberRadarCards.length === 2
                ? 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3'
            }`}
          >
            {analytics.memberRadarCards.map(card => {
              const delta = card.deltaVsTeam;
              const deltaText =
                delta === null
                  ? '—'
                  : delta > 0.005
                  ? `+${delta.toFixed(2)}`
                  : delta < -0.005
                  ? delta.toFixed(2)
                  : '0.00';
              const deltaColorClass =
                delta === null
                  ? 'text-slate-500 bg-slate-100 border-slate-200'
                  : delta >= 0
                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                  : 'text-amber-900 bg-amber-50 border-amber-200';

              const memberPolyPoints =
                numRadarAxes >= 3
                  ? card.axisStats
                      .map((ax, i) => {
                        const angle = (Math.PI * 2 * i) / numRadarAxes - Math.PI / 2;
                        const rVal = ax.memberAvg !== null ? (ax.memberAvg / 2.0) * radarR : 0;
                        return `${radarCx + rVal * Math.cos(angle)},${radarCy + rVal * Math.sin(angle)}`;
                      })
                      .join(' ')
                  : '';

              const teamPolyPoints =
                numRadarAxes >= 3
                  ? card.axisStats
                      .map((ax, i) => {
                        const angle = (Math.PI * 2 * i) / numRadarAxes - Math.PI / 2;
                        const rVal = ax.teamAvg !== null ? (ax.teamAvg / 2.0) * radarR : 0;
                        return `${radarCx + rVal * Math.cos(angle)},${radarCy + rVal * Math.sin(angle)}`;
                      })
                      .join(' ')
                  : '';

              return (
                <div
                  key={card.name}
                  className="border border-slate-200 rounded-md bg-slate-50/40 p-2 print-break-inside-avoid"
                >
                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-1 mb-1">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-slate-900 truncate" title={card.name}>
                        {card.name}
                      </div>
                      <div className="text-[9px] font-mono text-slate-600 tabular-nums">
                        Đ.TB: <strong className="text-indigo-700">{card.avgScore !== null ? card.avgScore.toFixed(2) : '—'}</strong>
                        {' · '}L2: <strong className="text-emerald-700">{card.l2Count}</strong>
                        {' · '}{card.evaluatedCount} ĐG
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold tabular-nums shrink-0 ${deltaColorClass}`}
                      title="Chênh lệch điểm trung bình so với mặt bằng chung team"
                    >
                      {deltaText} vs Team
                    </span>
                  </div>

                  {/* Radar Polygon (>= 3 Domains) or Comparison Bar Fallback (1-2 Domains) */}
                  {numRadarAxes >= 3 ? (
                    <svg
                      viewBox={`0 0 ${radarSvgW} ${radarSvgH}`}
                      className="w-full h-auto block"
                      role="img"
                      aria-label={`Biểu đồ Radar năng lực của ${card.name} so với mặt bằng chung team`}
                    >
                      {/* Concentric Rings */}
                      {[0.25, 0.5, 0.75, 1.0].map((step, sIdx) => {
                        const rStep = radarR * step;
                        const ringPts = analytics.radarDomains
                          .map((_, i) => {
                            const angle = (Math.PI * 2 * i) / numRadarAxes - Math.PI / 2;
                            return `${radarCx + rStep * Math.cos(angle)},${radarCy + rStep * Math.sin(angle)}`;
                          })
                          .join(' ');
                        return (
                          <g key={step}>
                            <polygon
                              points={ringPts}
                              fill="none"
                              stroke={sIdx === 3 ? '#94A3B8' : '#CBD5E1'}
                              strokeWidth={sIdx === 3 ? 1 : 0.7}
                              strokeDasharray={sIdx === 3 ? undefined : '2.5 2.5'}
                            />
                            <text
                              x={radarCx + 3}
                              y={radarCy - rStep + 2.5}
                              fill="#64748B"
                              fontSize="7.5"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {(step * 2.0).toFixed(1)}
                            </text>
                          </g>
                        );
                      })}

                      {/* Axis Spokes */}
                      {analytics.radarDomains.map((dom, i) => {
                        const angle = (Math.PI * 2 * i) / numRadarAxes - Math.PI / 2;
                        return (
                          <line
                            key={dom}
                            x1={radarCx}
                            y1={radarCy}
                            x2={radarCx + radarR * Math.cos(angle)}
                            y2={radarCy + radarR * Math.sin(angle)}
                            stroke="#E2E8F0"
                            strokeWidth={0.8}
                          />
                        );
                      })}

                      {/* Team Baseline Polygon */}
                      <polygon
                        points={teamPolyPoints}
                        fill={CHART_COLORS.TEAM_FILL}
                        stroke={CHART_COLORS.TEAM_STROKE}
                        strokeWidth={1.5}
                        strokeDasharray="3.5 2.5"
                      />

                      {/* Member Polygon + Vertex Dots */}
                      {card.evaluatedCount > 0 && (
                        <>
                          <polygon
                            points={memberPolyPoints}
                            fill={CHART_COLORS.MEMBER_FILL}
                            stroke={CHART_COLORS.MEMBER_STROKE}
                            strokeWidth={2}
                          />
                          {card.axisStats.map((ax, i) => {
                            if (ax.memberAvg === null) return null;
                            const angle = (Math.PI * 2 * i) / numRadarAxes - Math.PI / 2;
                            const rVal = (ax.memberAvg / 2.0) * radarR;
                            return (
                              <circle
                                key={ax.domain}
                                cx={radarCx + rVal * Math.cos(angle)}
                                cy={radarCy + rVal * Math.sin(angle)}
                                r={2.8}
                                fill="#3730A3"
                                stroke="#FFFFFF"
                                strokeWidth={1}
                              />
                            );
                          })}
                        </>
                      )}

                      {/* Domain Labels */}
                      {card.axisStats.map((ax, i) => {
                        const angle = (Math.PI * 2 * i) / numRadarAxes - Math.PI / 2;
                        const cosA = Math.cos(angle);
                        const sinA = Math.sin(angle);
                        const labelR = radarR + 14;
                        const lx = radarCx + labelR * cosA;
                        const ly = radarCy + labelR * sinA;
                        const textAnchor = cosA > 0.15 ? 'start' : cosA < -0.15 ? 'end' : 'middle';
                        const dy = sinA > 0.4 ? 7 : sinA < -0.4 ? -2 : 3;

                        return (
                          <text
                            key={ax.domain}
                            x={lx}
                            y={ly + dy}
                            textAnchor={textAnchor}
                            fill="#1E293B"
                            fontSize="8.2"
                            fontWeight="700"
                          >
                            {truncateLabel(ax.domain, 15)}
                            <tspan fill="#4338CA" fontFamily="JetBrains Mono, monospace" fontSize="7.8">
                              {` ${ax.memberAvg !== null ? ax.memberAvg.toFixed(1) : '—'}`}
                            </tspan>
                          </text>
                        );
                      })}
                    </svg>
                  ) : (
                    /* Fallback for 1–2 Domains when polygon cannot form >= 3 vertices */
                    <div className="space-y-2 py-2 px-1">
                      {card.axisStats.map(ax => {
                        const mPct = ax.memberAvg !== null ? (ax.memberAvg / 2.0) * 100 : 0;
                        const tPct = ax.teamAvg !== null ? (ax.teamAvg / 2.0) * 100 : 0;
                        return (
                          <div key={ax.domain} className="space-y-1 text-[9.5px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-800 truncate">{ax.domain}</span>
                              <span className="font-mono tabular-nums text-slate-600 shrink-0">
                                <strong className="text-indigo-700">
                                  {ax.memberAvg !== null ? ax.memberAvg.toFixed(2) : '—'}
                                </strong>
                                {' vs '}
                                {ax.teamAvg !== null ? ax.teamAvg.toFixed(2) : '—'}
                              </span>
                            </div>
                            <div className="space-y-0.5">
                              <div className="w-full h-2 bg-slate-200 rounded-[2px] overflow-hidden">
                                <div
                                  className="h-full bg-indigo-600"
                                  style={{ width: `${mPct}%` }}
                                />
                              </div>
                              <div className="w-full h-1.5 bg-slate-200 rounded-[2px] overflow-hidden">
                                <div
                                  className="h-full bg-slate-500"
                                  style={{ width: `${tPct}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
