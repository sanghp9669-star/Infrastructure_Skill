import {
  CompetencyDef,
  CompetencyLevel,
  SharePointCompetencyDef,
  SkillItem,
  TeamMember
} from '../types/skills';

export interface LevelVisualMeta {
  bgClass: string;
  textClass: string;
  borderClass: string;
  cardClass: string;
  dotClass: string;
  barClass: string;
  hex: string;
  score: number;
}

const LEVEL_STYLES: Record<CompetencyLevel, LevelVisualMeta> = {
  L0: {
    bgClass: 'bg-rose-100',
    textClass: 'text-rose-900',
    borderClass: 'border-rose-300',
    cardClass: 'bg-rose-50/45 border-rose-200/90',
    dotClass: 'bg-rose-500',
    barClass: 'bg-rose-500',
    hex: '#F43F5E',
    score: 0
  },
  L1: {
    bgClass: 'bg-amber-100',
    textClass: 'text-amber-950',
    borderClass: 'border-amber-300',
    cardClass: 'bg-amber-50/50 border-amber-200/90',
    dotClass: 'bg-amber-500',
    barClass: 'bg-amber-400',
    hex: '#F59E0B',
    score: 1
  },
  L2: {
    bgClass: 'bg-emerald-100',
    textClass: 'text-emerald-950',
    borderClass: 'border-emerald-400',
    cardClass: 'bg-emerald-50/50 border-emerald-200/90',
    dotClass: 'bg-emerald-600',
    barClass: 'bg-emerald-500',
    hex: '#10B981',
    score: 2
  },
  L3: {
    bgClass: 'bg-sky-100',
    textClass: 'text-sky-950',
    borderClass: 'border-sky-400',
    cardClass: 'bg-sky-50/50 border-sky-200/90',
    dotClass: 'bg-sky-600',
    barClass: 'bg-sky-500',
    hex: '#0EA5E9',
    score: 3
  },
  L4: {
    bgClass: 'bg-indigo-100',
    textClass: 'text-indigo-950',
    borderClass: 'border-indigo-400',
    cardClass: 'bg-indigo-50/50 border-indigo-200/90',
    dotClass: 'bg-indigo-600',
    barClass: 'bg-indigo-500',
    hex: '#6366F1',
    score: 4
  },
  L5: {
    bgClass: 'bg-purple-100',
    textClass: 'text-purple-950',
    borderClass: 'border-purple-400',
    cardClass: 'bg-purple-50/50 border-purple-200/90',
    dotClass: 'bg-purple-600',
    barClass: 'bg-purple-500',
    hex: '#9333EA',
    score: 5
  }
};

export const UNRATED_STYLE = {
  bgClass: 'bg-white',
  textClass: 'text-slate-400',
  borderClass: 'border-dashed border-slate-300',
  cardClass: 'bg-slate-50/40 border-dashed border-slate-200',
  dotClass: 'bg-slate-300',
  barClass: 'bg-slate-200'
};

export function getLevelVisualMeta(level?: string | null): LevelVisualMeta | null {
  const norm = normalizeRating(level);
  if (!norm) return null;
  return LEVEL_STYLES[norm] || null;
}

export function getActiveCompetencyLevels(
  sharepointDefs?: SharePointCompetencyDef[],
  skills?: SkillItem[]
): CompetencyLevel[] {
  const ordered: CompetencyLevel[] = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'];
  const present = new Set<CompetencyLevel>(['L0', 'L1', 'L2']);

  if (Array.isArray(sharepointDefs)) {
    sharepointDefs.forEach(d => {
      const lvl = normalizeRating(d.level);
      if (lvl) present.add(lvl);
    });
  }

  if (Array.isArray(skills)) {
    skills.forEach(s => {
      Object.values(s.ratings || {}).forEach(val => {
        const lvl = normalizeRating(val);
        if (lvl) present.add(lvl);
      });
    });
  }

  return ordered.filter(l => present.has(l));
}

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
  const makeEntry = (lvl: CompetencyLevel): CompetencyDef => ({
    level: lvl,
    name: lvl,
    description: '',
    score: LEVEL_STYLES[lvl].score,
    bgClass: LEVEL_STYLES[lvl].bgClass,
    textClass: LEVEL_STYLES[lvl].textClass,
    borderClass: LEVEL_STYLES[lvl].borderClass
  });

  const base: Record<CompetencyLevel, CompetencyDef> = {
    L0: makeEntry('L0'),
    L1: makeEntry('L1'),
    L2: makeEntry('L2'),
    L3: makeEntry('L3'),
    L4: makeEntry('L4'),
    L5: makeEntry('L5')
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
