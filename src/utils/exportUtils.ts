import * as XLSX from 'xlsx';
import { SharePointCompetencyDef, SkillItem, TeamMember } from '../types/skills';
import { buildCompetencyDefMap, computeSkillStats, getEvaluatedScore, normalizeRating } from './competencyUtils';

/**
 * Exports skills matrix to CSV with UTF-8 BOM using strictly actual SharePoint values
 */
export function exportSkillsToCSV(
  skills: SkillItem[],
  members: TeamMember[],
  competencyDefs?: SharePointCompetencyDef[],
  filename: string = 'Viendat_Infrastructure_Skill_Matrix.csv'
) {
  const defMap = buildCompetencyDefMap(competencyDefs);
  const headers = [
    'STT',
    'Domain',
    'Skill',
    ...members.map(m => m.name),
    'Owner',
    'Backup',
    'SME',
    'Evidence / Certification',
    'Điểm TB (Đã đánh giá)'
  ];

  const rows = skills.map((item, index) => {
    const scores = members.map(m => {
      const lvl = normalizeRating(item.ratings?.[m.name]);
      if (!lvl) return '';
      const score = getEvaluatedScore(lvl);
      const label = defMap[lvl]?.name || lvl;
      return `${lvl} (${label}: ${score})`;
    });

    const { avgScore } = computeSkillStats(item, members);
    const avg = avgScore !== null ? avgScore.toFixed(2) : '';

    return [
      String(index + 1),
      `"${(item.domain || '').replace(/"/g, '""')}"`,
      `"${(item.skill || '').replace(/"/g, '""')}"`,
      ...scores.map(s => `"${s.replace(/"/g, '""')}"`),
      `"${(item.owner || '').replace(/"/g, '""')}"`,
      `"${(item.backup || '').replace(/"/g, '""')}"`,
      `"${(item.sme || '').replace(/"/g, '""')}"`,
      `"${(item.evidence || '').replace(/"/g, '""')}"`,
      avg
    ];
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exports skills matrix to Excel .xlsx preserving strictly actual SharePoint sheets and blank cells
 */
export function exportSkillsToExcel(
  skills: SkillItem[],
  members: TeamMember[],
  competencyDefs?: SharePointCompetencyDef[],
  filename: string = 'Viendat_Infrastructure_Skill_Matrix.xlsx'
) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Team Skill Matrix
  const matrixData = skills.map((s, idx) => {
    const rowObj: Record<string, string | number> = {
      'No.': idx + 1,
      'Domain': s.domain || '',
      'Skill': s.skill || '',
    };
    members.forEach(m => {
      rowObj[m.name] = normalizeRating(s.ratings?.[m.name]);
    });
    rowObj['Owner'] = s.owner || '';
    rowObj['Backup'] = s.backup || '';
    rowObj['SME'] = s.sme || '';
    rowObj['Evidence / Certification'] = s.evidence || '';
    return rowObj;
  });

  const ws1 = XLSX.utils.json_to_sheet(matrixData);
  XLSX.utils.book_append_sheet(wb, ws1, 'Team Skill');

  // Sheet 2: Actual Competency Definition from SharePoint (if present)
  if (Array.isArray(competencyDefs) && competencyDefs.length > 0) {
    const compData = competencyDefs.map(d => ({
      'Level': d.level,
      'Tên mức': d.name || '',
      'Mô tả năng lực': d.description || ''
    }));
    const ws2 = XLSX.utils.json_to_sheet(compData);
    ws2['!cols'] = [{ wch: 12 }, { wch: 36 }, { wch: 80 }];
    XLSX.utils.book_append_sheet(wb, ws2, 'Competency Definition');
  }

  XLSX.writeFile(wb, filename);
}
