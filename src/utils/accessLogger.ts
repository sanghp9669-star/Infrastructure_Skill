import {
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  handleFirestoreError,
  limit,
  OperationType,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  type DocumentData,
  type QueryDocumentSnapshot
} from '../firebase';

export type DeviceCategory = 'desktop' | 'mobile' | 'tablet' | 'bot';

export interface AccessLogEntry {
  id: string;
  ip: string;
  path: string;
  userAgent: string;
  browser: string;
  os: string;
  deviceType: DeviceCategory;
  language: string;
  screenResolution: string;
  timezone: string;
  referrer: string;
  sessionId: string;
  visitorUid: string;
  visitorEmail: string;
  visitedAtIso: string;
  createdAtMs: number;
}

// Blueprint maxLength constants (synchronized with firebase-blueprint.json & firestore.rules)
const MAX_ID_LEN = 128;
const MAX_IP_LEN = 64;
const MAX_PATH_LEN = 256;
const MAX_UA_LEN = 512;
const MAX_BROWSER_LEN = 100;
const MAX_OS_LEN = 100;
const MAX_LANG_LEN = 50;
const MAX_SCREEN_LEN = 32;
const MAX_TZ_LEN = 100;
const MAX_REF_LEN = 500;
const MAX_SESSION_LEN = 64;
const MAX_UID_LEN = 128;
const MAX_EMAIL_LEN = 150;
const MAX_ISO_LEN = 40;

const RECENT_LOG_WINDOW_MS = 2500;
const recentPathTimestamps = new Map<string, number>();

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen) || fallback;
}

function generateSafeId(prefix: string): string {
  const randomBytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < randomBytes.length; i++) {
      randomBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(randomBytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now()}_${hex}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, MAX_ID_LEN);
}

function getOrCreateSessionId(): string {
  const storageKey = 'viendat_visit_session_id';
  try {
    const existing = sessionStorage.getItem(storageKey);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
      return existing;
    }
    const created = generateSafeId('sess').slice(0, MAX_SESSION_LEN);
    sessionStorage.setItem(storageKey, created);
    return created;
  } catch {
    return generateSafeId('sess').slice(0, MAX_SESSION_LEN);
  }
}

export function parseUserAgent(ua: string): {
  browser: string;
  os: string;
  deviceType: DeviceCategory;
} {
  const lower = ua.toLowerCase();

  let deviceType: DeviceCategory = 'desktop';
  if (/bot|crawl|spider|slurp|curl|wget|headless/i.test(ua)) {
    deviceType = 'bot';
  } else if (/ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) {
    deviceType = 'tablet';
  } else if (/mobile|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua)) {
    deviceType = 'mobile';
  }

  let os = 'Khác';
  if (/windows nt 10\.0/i.test(ua)) os = 'Windows 10/11';
  else if (/windows nt/i.test(ua)) os = 'Windows';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/linux/i.test(ua)) os = 'Linux';
  else if (/cros/i.test(ua)) os = 'ChromeOS';

  let browser = 'Trình duyệt khác';
  const matchEdge = ua.match(/Edg(?:A|iOS)?\/(\d+(?:\.\d+)?)/);
  const matchCocCoc = ua.match(/coc_coc_browser\/(\d+(?:\.\d+)?)/i);
  const matchOpera = ua.match(/(?:OPR|Opera)\/(\d+(?:\.\d+)?)/);
  const matchChrome = ua.match(/Chrome\/(\d+(?:\.\d+)?)/);
  const matchFirefox = ua.match(/Firefox\/(\d+(?:\.\d+)?)/);
  const matchSafari = ua.match(/Version\/(\d+(?:\.\d+)?).*Safari/);

  if (deviceType === 'bot') {
    browser = 'Bot / Automated';
  } else if (matchCocCoc) {
    browser = `Cốc Cốc ${matchCocCoc[1]}`;
  } else if (matchEdge) {
    browser = `Microsoft Edge ${matchEdge[1]}`;
  } else if (matchOpera) {
    browser = `Opera ${matchOpera[1]}`;
  } else if (matchChrome && !lower.includes('chromium')) {
    browser = `Google Chrome ${matchChrome[1]}`;
  } else if (matchFirefox) {
    browser = `Mozilla Firefox ${matchFirefox[1]}`;
  } else if (matchSafari) {
    browser = `Safari ${matchSafari[1]}`;
  } else if (lower.includes('safari')) {
    browser = 'Safari';
  }

  return {
    browser: clampString(browser, MAX_BROWSER_LEN, 'Không xác định'),
    os: clampString(os, MAX_OS_LEN, 'Không xác định'),
    deviceType
  };
}

/**
 * Records a website visit to Firebase Firestore `/access_logs/{logId}`
 * and mirrors to the local server access log endpoint for local-account /admin viewing.
 * Deduplicated briefly per path so React StrictMode double-mounts do not duplicate entries.
 */
export async function recordPageAccess(rawPath: string, authToken?: string | null): Promise<void> {
  const normalizedPath = clampString(rawPath || '/', MAX_PATH_LEN, '/');
  const now = Date.now();
  const prevAt = recentPathTimestamps.get(normalizedPath) || 0;
  if (now - prevAt < RECENT_LOG_WINDOW_MS) {
    return;
  }
  recentPathTimestamps.set(normalizedPath, now);

  let serverIp = 'unknown';
  let serverUserAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let serverLanguage = typeof navigator !== 'undefined' ? navigator.language : '';
  let serverReferrer = typeof document !== 'undefined' ? document.referrer : '';

  try {
    const res = await fetch('/api/client-info', { cache: 'no-store' });
    if (res.ok) {
      const info = await res.json();
      if (info.ip) serverIp = String(info.ip);
      if (info.userAgent) serverUserAgent = String(info.userAgent);
      if (!serverLanguage && info.language) serverLanguage = String(info.language);
      if (!serverReferrer && info.referrer) serverReferrer = String(info.referrer);
    }
  } catch {
    // Fallback to client values with serverIp='unknown'
  }

  const uaString = clampString(serverUserAgent, MAX_UA_LEN, '');
  const parsed = parseUserAgent(uaString);

  const screenRes =
    typeof window !== 'undefined' && window.screen
      ? `${window.screen.width}x${window.screen.height}`
      : 'unknown';

  let tz = 'unknown';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown';
  } catch {
    tz = 'unknown';
  }

  const currentUser = auth.currentUser;
  const visitorUid = currentUser ? clampString(currentUser.uid, MAX_UID_LEN, '') : '';
  const visitorEmail = currentUser?.email ? clampString(currentUser.email, MAX_EMAIL_LEN, '') : '';

  const logId = generateSafeId('visit');
  const sessionId = getOrCreateSessionId();
  const language = clampString(serverLanguage, MAX_LANG_LEN, 'unknown');
  const screenResolution = clampString(screenRes, MAX_SCREEN_LEN, 'unknown');
  const timezone = clampString(tz, MAX_TZ_LEN, 'unknown');
  const referrer = clampString(serverReferrer, MAX_REF_LEN, '');
  const visitedAtIso = clampString(new Date().toISOString(), MAX_ISO_LEN, '');

  const firestorePayload = {
    id: logId,
    ip: clampString(serverIp, MAX_IP_LEN, 'unknown'),
    path: normalizedPath,
    userAgent: uaString,
    browser: parsed.browser,
    os: parsed.os,
    deviceType: parsed.deviceType,
    language,
    screenResolution,
    timezone,
    referrer,
    sessionId,
    visitorUid,
    visitorEmail,
    visitedAtIso,
    createdAt: serverTimestamp()
  };

  const apiHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) {
    apiHeaders.Authorization = `Bearer ${authToken}`;
  }

  await Promise.allSettled([
    setDoc(doc(db, 'access_logs', logId), firestorePayload).catch(err => {
      console.warn('Unable to record access log to Firestore:', err);
    }),
    fetch('/api/access-logs', {
      method: 'POST',
      headers: apiHeaders,
      body: JSON.stringify({
        id: logId,
        path: normalizedPath,
        userAgent: uaString,
        browser: parsed.browser,
        os: parsed.os,
        deviceType: parsed.deviceType,
        language,
        screenResolution,
        timezone,
        referrer,
        sessionId
      })
    }).catch(err => {
      console.warn('Unable to record access log to local server store:', err);
    })
  ]);
}

function mapDocToAccessLog(snap: QueryDocumentSnapshot<DocumentData>): AccessLogEntry {
  const d = snap.data();
  let createdAtMs = 0;
  if (d.createdAt instanceof Timestamp) {
    createdAtMs = d.createdAt.toMillis();
  } else if (typeof d.visitedAtIso === 'string') {
    const parsed = Date.parse(d.visitedAtIso);
    if (!Number.isNaN(parsed)) createdAtMs = parsed;
  }

  return {
    id: String(d.id || snap.id),
    ip: String(d.ip || 'unknown'),
    path: String(d.path || '/'),
    userAgent: String(d.userAgent || ''),
    browser: String(d.browser || 'Không xác định'),
    os: String(d.os || 'Không xác định'),
    deviceType: (['desktop', 'mobile', 'tablet', 'bot'].includes(d.deviceType)
      ? d.deviceType
      : 'desktop') as DeviceCategory,
    language: String(d.language || ''),
    screenResolution: String(d.screenResolution || ''),
    timezone: String(d.timezone || ''),
    referrer: String(d.referrer || ''),
    sessionId: String(d.sessionId || ''),
    visitorUid: String(d.visitorUid || ''),
    visitorEmail: String(d.visitorEmail || ''),
    visitedAtIso: String(d.visitedAtIso || ''),
    createdAtMs
  };
}

export async function fetchAccessLogsPage(options: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
}): Promise<{
  logs: AccessLogEntry[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const pageSize = Math.min(Math.max(options.pageSize ?? 50, 1), 100);
  const path = 'access_logs';
  try {
    const constraints = options.cursor
      ? [orderBy('createdAt', 'desc'), startAfter(options.cursor), limit(pageSize)]
      : [orderBy('createdAt', 'desc'), limit(pageSize)];
    const q = query(collection(db, path), ...constraints);
    const snapshot = await getDocs(q);
    const logs = snapshot.docs.map(mapDocToAccessLog);
    const lastDoc = snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;
    return {
      logs,
      lastDoc,
      hasMore: snapshot.docs.length === pageSize
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return { logs: [], lastDoc: null, hasMore: false };
  }
}

export async function fetchTotalAccessLogsCount(): Promise<number> {
  const path = 'access_logs';
  try {
    const snap = await getCountFromServer(collection(db, path));
    return snap.data().count;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return 0;
  }
}

export async function deleteAccessLogEntry(logId: string): Promise<void> {
  const safeId = logId.replace(/[^a-zA-Z0-9_-]/g, '');
  const docPath = `access_logs/${safeId}`;
  try {
    await deleteDoc(doc(db, 'access_logs', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchLocalAdminAccessLogs(
  token: string,
  options: {
    limit?: number;
    offset?: number;
    search?: string;
    path?: string;
    device?: string;
  } = {}
): Promise<{
  logs: AccessLogEntry[];
  totalCount: number;
  filteredCount: number;
  uniqueIpCount: number;
  availablePaths: string[];
  hasMore: boolean;
}> {
  const params = new URLSearchParams();
  if (options.limit) params.set('limit', String(options.limit));
  if (options.offset) params.set('offset', String(options.offset));
  if (options.search) params.set('search', options.search);
  if (options.path && options.path !== 'all') params.set('path', options.path);
  if (options.device && options.device !== 'all') params.set('device', options.device);

  const res = await fetch(`/api/admin/access-logs?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`
    },
    cache: 'no-store'
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    const err = new Error(data?.error || 'Không thể tải lịch sử truy cập.') as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return {
    logs: Array.isArray(data.logs) ? data.logs : [],
    totalCount: Number(data.totalCount || 0),
    filteredCount: Number(data.filteredCount || 0),
    uniqueIpCount: Number(data.uniqueIpCount || 0),
    availablePaths: Array.isArray(data.availablePaths) ? data.availablePaths : [],
    hasMore: Boolean(data.hasMore)
  };
}

export async function deleteLocalAdminAccessLog(token: string, logId: string): Promise<void> {
  const safeId = encodeURIComponent(logId.replace(/[^a-zA-Z0-9_-]/g, ''));
  const res = await fetch(`/api/admin/access-logs/${safeId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    const err = new Error(data?.error || 'Không thể xóa bản ghi truy cập.') as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
}

export function exportAccessLogsToCSV(logs: AccessLogEntry[]): void {
  const headers = [
    'Thời Gian (Local)',
    'Địa Chỉ IP',
    'Đường Dẫn (Path)',
    'Thiết Bị',
    'Hệ Điều Hành',
    'Trình Duyệt',
    'Độ Phân Giải',
    'Múi Giờ',
    'Ngôn Ngữ',
    'Tài Khoản (Nếu đăng nhập)',
    'Referrer',
    'Session ID',
    'User-Agent'
  ];

  const escapeCsv = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;

  const rows = logs.map(item => {
    const timeFormatted = item.createdAtMs
      ? new Date(item.createdAtMs).toLocaleString('vi-VN')
      : item.visitedAtIso;
    return [
      escapeCsv(timeFormatted),
      escapeCsv(item.ip),
      escapeCsv(item.path),
      escapeCsv(item.deviceType),
      escapeCsv(item.os),
      escapeCsv(item.browser),
      escapeCsv(item.screenResolution),
      escapeCsv(item.timezone),
      escapeCsv(item.language),
      escapeCsv(item.visitorEmail || 'Khách vãng lai'),
      escapeCsv(item.referrer),
      escapeCsv(item.sessionId),
      escapeCsv(item.userAgent)
    ].join(',');
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Access_Logs_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
