import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import * as XLSX from 'xlsx';

const execFileAsync = promisify(execFile);

const app = express();
const isProd = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '10mb' }));

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.resolve(DATA_DIR, 'sync_state.json');
const SKILLS_FILE = path.resolve(DATA_DIR, 'skills_current.json');
const EXCEL_OUTPUT_FILE = path.resolve(DATA_DIR, 'Infrastructure_Skill_Matrix_Updated.xlsx');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function getSyncState() {
  if (fs.existsSync(STATE_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
    } catch {
      // fallback
    }
  }
  return {
    url: 'https://viendatvidaco-my.sharepoint.com/:x:/g/personal/sanghp_viendat_com/IQB36SrdN_ydQreldzHIPv0_AZRCQAFKmucHJgqTLElvuoI?download=1',
    lastChecksum: '',
    lastCheckTime: '',
    lastSyncTime: '',
    status: 'idle',
    history: []
  };
}

function saveSyncState(state: any) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

// 1. GET /api/matrix
app.get('/api/matrix', (req: Request, res: Response) => {
  const state = getSyncState();
  let skills = [];
  if (fs.existsSync(SKILLS_FILE)) {
    try {
      skills = JSON.parse(fs.readFileSync(SKILLS_FILE, 'utf-8'));
    } catch {
      // ignore
    }
  }
  const memberSet = new Set<string>();
  if (Array.isArray(state.members)) {
    state.members.forEach((m: string) => {
      const clean = (m || '').trim();
      if (clean) memberSet.add(clean);
    });
  }
  skills.forEach((s: any) => {
    if (s.ratings) {
      Object.keys(s.ratings).forEach(m => {
        const clean = (m || '').trim();
        if (clean) memberSet.add(clean);
      });
    }
  });
  res.json({
    success: true,
    skills,
    members: Array.from(memberSet),
    competencyDefinitions: Array.isArray(state.competencyDefinitions) ? state.competencyDefinitions : [],
    state
  });
});

function generateExcelBuffer(skills: any[], stateMembers?: string[], compDefs?: any[]) {
  const wb = XLSX.utils.book_new();
  
  // Dynamically extract all unique member names from SharePoint state and skills ratings
  const memberSet = new Set<string>();
  if (Array.isArray(stateMembers)) {
    stateMembers.forEach(m => {
      const clean = (m || '').trim();
      if (clean) memberSet.add(clean);
    });
  }
  skills.forEach(s => {
    if (s.ratings) {
      Object.keys(s.ratings).forEach(m => {
        const clean = (m || '').trim();
        if (clean) memberSet.add(clean);
      });
    }
  });
  const members = Array.from(memberSet);

  // Sheet 1: Team Skill Matrix
  const matrixData = skills.map((s, idx) => {
    const rowObj: Record<string, any> = {
      'No.': idx + 1,
      'Domain': s.domain || '',
      'Skill': s.skill || '',
    };
    members.forEach(m => {
      rowObj[m] = s.ratings?.[m] || '';
    });
    rowObj['Owner'] = s.owner || '';
    rowObj['Backup'] = s.backup || '';
    rowObj['SME'] = s.sme || '';
    rowObj['Evidence / Certification'] = s.evidence || '';
    return rowObj;
  });

  const ws1 = XLSX.utils.json_to_sheet(matrixData);
  XLSX.utils.book_append_sheet(wb, ws1, 'Team Skill Matrix');

  // Sheet 2: Competency Definition from SharePoint workbook (if present)
  if (Array.isArray(compDefs) && compDefs.length > 0) {
    const compData = compDefs.map((d: any) => ({
      'Level': d.level,
      'Tên mức': d.name || '',
      'Mô tả năng lực': d.description || ''
    }));
    const ws2 = XLSX.utils.json_to_sheet(compData);
    XLSX.utils.book_append_sheet(wb, ws2, 'Competency Definition');
  }

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// 2. POST /api/matrix - Disabled in read-only mode (data is strictly synced from SharePoint)
app.post('/api/matrix', (req: Request, res: Response) => {
  res.status(403).json({
    success: false,
    error: 'Hệ thống đang ở chế độ chỉ xem. Dữ liệu chỉ được cập nhật thông qua đồng bộ từ SharePoint.'
  });
});

// 2b. GET /api/download-excel (Download real Excel .xlsx file with all newly added skills)
app.get('/api/download-excel', (req: Request, res: Response) => {
  try {
    let skills = [];
    if (fs.existsSync(SKILLS_FILE)) {
      skills = JSON.parse(fs.readFileSync(SKILLS_FILE, 'utf-8'));
    }
    const state = getSyncState();
    const buffer = generateExcelBuffer(skills, state.members, state.competencyDefinitions);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Infrastructure_Skill_Matrix_15Domains_Updated.xlsx"');
    res.send(buffer);
  } catch (err: any) {
    res.status(500).send('Error generating Excel file: ' + err.message);
  }
});

// 3. POST /api/manual-sync (one-way pull sync from pre-configured SharePoint source to Web)
app.post('/api/manual-sync', async (req: Request, res: Response) => {
  const { force = true, url, fileBase64 } = req.body || {};
  try {
    let localFilePath = '';
    if (fileBase64) {
      const cleanBase64 = fileBase64.replace(/^data:.*?;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      localFilePath = path.resolve(DATA_DIR, 'manual_uploaded.xlsx');
      fs.writeFileSync(localFilePath, buffer);
    }

    const args = ['scripts/sync_sharepoint.py'];
    if (force) args.push('--force');
    const configuredUrl =
      (typeof url === 'string' && url.trim()) ||
      (process.env.SHAREPOINT_EXCEL_URL && process.env.SHAREPOINT_EXCEL_URL.trim()) ||
      '';

    if (localFilePath) {
      args.push('--file', localFilePath);
    } else if (configuredUrl) {
      if (!/^https?:\/\//i.test(configuredUrl)) {
        return res.status(400).json({ success: false, error: 'Đường dẫn SharePoint phải bắt đầu bằng http:// hoặc https://' });
      }
      args.push(configuredUrl);
    }
    const { stdout, stderr } = await execFileAsync('python3', args);

    if (stderr && !stdout) {
      return res.status(500).json({ success: false, error: stderr });
    }

    const result = JSON.parse(stdout.trim());
    let currentSkills = [];
    if (fs.existsSync(SKILLS_FILE)) {
      try {
        currentSkills = JSON.parse(fs.readFileSync(SKILLS_FILE, 'utf-8'));
      } catch {}
    }

    const state = getSyncState();

    // Refresh updated Excel file on disk
    try {
      const excelBuffer = generateExcelBuffer(currentSkills, state.members, state.competencyDefinitions);
      fs.writeFileSync(EXCEL_OUTPUT_FILE, excelBuffer);
    } catch {}
    res.json({
      ...result,
      skills: currentSkills,
      state
    });
  } catch (err: any) {
    let fallbackResult = null;
    try {
      if (err.stdout) fallbackResult = JSON.parse(err.stdout.trim());
    } catch {}
    if (fallbackResult) {
      return res.json(fallbackResult);
    }
    res.status(500).json({ success: false, error: err.message || 'Lỗi xử lý đồng bộ' });
  }
});

// Start Vite middleware in dev or static files in prod
async function startServer() {
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(process.cwd(), 'dist')));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
