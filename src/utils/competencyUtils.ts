import {
  CompetencyDef,
  CompetencyLevel,
  SharePointCompetencyDef,
  SkillItem,
  TeamMember
} from '../types/skills';

const LEVEL_STYLES: Record<CompetencyLevel, { bgClass: string; textClass: string; borderClass: string; score: number }> = {
  L0: {
    bgClass: 'bg-slate-100/80',
    textClass: 'text-slate-600',
    borderClass: 'border-slate-200/80',
    score: 0
  },
  L1: {
    bgClass: 'bg-orange-100/90',
    textClass: 'text-orange-900',
    borderClass: 'border-orange-200/90',
    score: 1
  },
  L2: {
    bgClass: 'bg-emerald-100/90',
    textClass: 'text-emerald-900',
    borderClass: 'border-emerald-300/80',
    score: 2
  },
  L3: {
    bgClass: 'bg-emerald-100/90',
    textClass: 'text-emerald-900',
    borderClass: 'border-emerald-300/80',
    score: 3
  },
  L4: {
    bgClass: 'bg-emerald-100/90',
    textClass: 'text-emerald-900',
    borderClass: 'border-emerald-300/80',
    score: 4
  },
  L5: {
    bgClass: 'bg-emerald-100/90',
    textClass: 'text-emerald-900',
    borderClass: 'border-emerald-300/80',
    score: 5
  }
};

/**
 * Checks whether a SharePoint rating cell contains an explicit evaluated level (not blank).
 */
export function isRatedLevel(level?: string | null): level is CompetencyLevel {
  if (!level) return false;
  const norm = level.trim().toUpperCase();
  return norm === 'L0' || norm === 'L1' || norm === 'L2' || norm === 'L3' || norm === 'L4' || norm === 'L5';
}

/**
 * Normalizes a rating value: returns 'L0'..'L5' if rated, or '' if unrated/blank in SharePoint.
 */
export function normalizeRating(level?: string | null): CompetencyLevel | '' {
  if (!level) return '';
  const norm = level.trim().toUpperCase();
  return isRatedLevel(norm) ? norm : '';
}

/**
 * Returns numeric score ONLY when the SharePoint cell is explicitly rated; null if blank/unrated.
 */
export function getEvaluatedScore(level?: string | null): number | null {
  const norm = normalizeRating(level);
  if (!norm) return null;
  return LEVEL_STYLES[norm]?.score ?? null;
}

/**
 * Builds the competency level definitions map directly from Sheet 2 of the SharePoint file.
 */
export function buildCompetencyDefMap(
  sharepointDefs?: SharePointCompetencyDef[]
): Record<CompetencyLevel, CompetencyDef> {
  const base: Record<CompetencyLevel, CompetencyDef> = {
    L0: { level: 'L0', name: 'L0', description: '', ...LEVEL_STYLES.L0 },
    L1: { level: 'L1', name: 'L1', description: '', ...LEVEL_STYLES.L1 },
    L2: { level: 'L2', name: 'L2', description: '', ...LEVEL_STYLES.L2 },
    L3: { level: 'L3', name: 'L3', description: '', ...LEVEL_STYLES.L3 },
    L4: { level: 'L4', name: 'L4', description: '', ...LEVEL_STYLES.L4 },
    L5: { level: 'L5', name: 'L5', description: '', ...LEVEL_STYLES.L5 }
  };

  if (Array.isArray(sharepointDefs)) {
    sharepointDefs.forEach(d => {
      const lvl = normalizeRating(d.level);
      if (!lvl) return;
      base[lvl] = {
        ...base[lvl],
        level: lvl,
        name: d.name || lvl,
        description: d.description || '',
        score: typeof d.score === 'number' ? d.score : base[lvl].score
      };
    });
  }

  return base;
}

/**
 * Computes actual evaluated statistics for a single skill across SharePoint members.
 * Blank cells in SharePoint are tracked as unrated and excluded from averages.
 */
export function computeSkillStats(skill: SkillItem, members: TeamMember[]) {
  let evaluatedCount = 0;
  let unratedCount = 0;
  let scoreSum = 0;
  let l2Count = 0;

  members.forEach(m => {
    const lvl = normalizeRating(skill.ratings?.[m.name]);
    if (!lvl) {
      unratedCount++;
      return;
    }
    evaluatedCount++;
    const score = getEvaluatedScore(lvl) ?? 0;
    scoreSum += score;
    if (score >= 2) l2Count++;
  });

  const avgScore = evaluatedCount > 0 ? scoreSum / evaluatedCount : null;
  const l2Rate = evaluatedCount > 0 ? Math.round((l2Count / evaluatedCount) * 100) : null;

  return { evaluatedCount, unratedCount, scoreSum, l2Count, avgScore, l2Rate };
}

/**
 * Computes actual evaluated statistics for a single member across all SharePoint skills.
 */
export function computeMemberStats(skills: SkillItem[], memberName: string) {
  let evaluatedCount = 0;
  let unratedCount = 0;
  let l0Count = 0;
  let l1Count = 0;
  let l2Count = 0;
  let scoreSum = 0;

  skills.forEach(s => {
    const lvl = normalizeRating(s.ratings?.[memberName]);
    if (!lvl) {
      unratedCount++;
      return;
    }
    evaluatedCount++;
    const score = getEvaluatedScore(lvl) ?? 0;
    scoreSum += score;
    if (score >= 2) l2Count++;
    else if (lvl === 'L1') l1Count++;
    else if (lvl === 'L0') l0Count++;
  });

  const avgScore = evaluatedCount > 0 ? scoreSum / evaluatedCount : null;
  const coveragePct = skills.length > 0 ? Math.round((evaluatedCount / skills.length) * 100) : 0;

  return {
    evaluatedCount,
    unratedCount,
    l0Count,
    l1Count,
    l2Count,
    scoreSum,
    avgScore,
    coveragePct
  };
}
