import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import * as XLSX from 'xlsx';

const execFileAsync = promisify(execFile);

const app = express();
app.set('trust proxy', true);
const isProd = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '10mb' }));

// Allow Firebase Auth Google popup window.closed communication across reverse proxies / deployed servers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// Never expose internal server data files via static or Vite middleware
app.use('/data', (_req: Request, res: Response) => {
  res.status(403).json({ success: false, error: 'Forbidden' });
});

function resolveClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  let rawIp = '';
  if (typeof forwarded === 'string' && forwarded.trim()) {
    rawIp = forwarded.split(',')[0].trim();
  } else if (Array.isArray(forwarded) && forwarded.length > 0) {
    rawIp = String(forwarded[0]).split(',')[0].trim();
  } else if (typeof req.headers['x-real-ip'] === 'string' && req.headers['x-real-ip'].trim()) {
    rawIp = req.headers['x-real-ip'].trim();
  } else {
    rawIp = (req.ip || req.socket?.remoteAddress || '').trim();
  }

  if (rawIp.startsWith('::ffff:')) {
    rawIp = rawIp.slice(7);
  }

  return (rawIp || 'unknown').slice(0, 64);
}

app.get('/api/client-info', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const userAgentHeader = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  const langHeader = typeof req.headers['accept-language'] === 'string' ? req.headers['accept-language'].split(',')[0].trim() : '';
  const refererHeader = typeof req.headers['referer'] === 'string' ? req.headers['referer'] : '';

  res.json({
    success: true,
    ip: resolveClientIp(req),
    userAgent: userAgentHeader.slice(0, 512),
    language: langHeader.slice(0, 50),
    referrer: refererHeader.slice(0, 500),
    serverTime: new Date().toISOString()
  });
});

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.resolve(DATA_DIR, 'sync_state.json');
const SKILLS_FILE = path.resolve(DATA_DIR, 'skills_current.json');
const EXCEL_OUTPUT_FILE = path.resolve(DATA_DIR, 'Infrastructure_Skill_Matrix_Updated.xlsx');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin_auth.json');
const USERS_FILE = path.resolve(DATA_DIR, 'users.json');
const ACCESS_LOGS_FILE = path.resolve(DATA_DIR, 'access_logs.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// --- Multi-User Local Authentication & Multi-Level RBAC ---
const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const MAX_STORED_LOGS = 5000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 10;

type UserRole = 'viewer' | 'manager' | 'admin' | 'super_admin';
type UserApprovalStatus = 'pending' | 'approved' | 'rejected';
type AuthProviderType = 'local' | 'google' | 'both';

const ROLE_LEVELS: Record<UserRole, number> = {
  viewer: 1,
  manager: 2,
  admin: 3,
  super_admin: 4
};

interface StoredUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  status?: UserApprovalStatus;
  authProvider?: AuthProviderType;
  googleUid?: string;
  photoURL?: string;
  salt: string;
  passwordHash: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
}

interface PublicUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: UserApprovalStatus;
  authProvider: AuthProviderType;
  hasLocalPassword: boolean;
  photoURL?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  source?: 'env' | 'local_file';
}

interface StoredAccessLog {
  id: string;
  ip: string;
  path: string;
  userAgent: string;
  browser: string;
  os: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'bot';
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

interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
  authTokenId?: string;
}

const revokedTokenIds = new Set<string>();
const failedLoginAttempts = new Map<string, number[]>();

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen) || fallback;
}

function isValidRole(val: unknown): val is UserRole {
  return val === 'viewer' || val === 'manager' || val === 'admin' || val === 'super_admin';
}

function isValidUsername(val: string): boolean {
  return /^[a-zA-Z0-9._@-]{3,64}$/.test(val);
}

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) && val.length <= 150;
}

function hashPasswordScrypt(password: string, existingSalt?: string): { salt: string; hashHex: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return { salt, hashHex: derived.toString('hex') };
}

function verifyPasswordScrypt(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function safeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function isValidApprovalStatus(val: unknown): val is UserApprovalStatus {
  return val === 'pending' || val === 'approved' || val === 'rejected';
}

function getEffectiveUserStatus(user: Pick<StoredUser, 'status'>): UserApprovalStatus {
  return isValidApprovalStatus(user.status) ? user.status : 'approved';
}

function sanitizeHttpsUrl(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim().slice(0, 500);
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return undefined;
}

function sanitizePublicUser(user: StoredUser, source: 'env' | 'local_file' = 'local_file'): PublicUser {
  const hasLocalPassword = Boolean(user.passwordHash && user.salt);
  const authProvider: AuthProviderType =
    user.authProvider || (user.googleUid ? (hasLocalPassword ? 'both' : 'google') : 'local');

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    status: getEffectiveUserStatus(user),
    authProvider,
    hasLocalPassword,
    photoURL: sanitizeHttpsUrl(user.photoURL),
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastLoginAt: user.lastLoginAt,
    approvedAt: user.approvedAt,
    approvedBy: user.approvedBy,
    rejectedAt: user.rejectedAt,
    rejectedBy: user.rejectedBy,
    rejectionReason: user.rejectionReason,
    source
  };
}

// --- Google Firebase ID Token Verification (RS256 via Google Public X.509 Certs) ---
const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedFirebaseProjectId: string | null = null;
function getFirebaseProjectId(): string {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  const envProjectId = (process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '').trim();
  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(path.dirname(new URL(import.meta.url).pathname), 'firebase-applet-config.json')
  ];
  for (const cfgPath of candidatePaths) {
    try {
      if (fs.existsSync(cfgPath)) {
        const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
        if (typeof cfg?.projectId === 'string' && cfg.projectId.trim()) {
          const trimmed = cfg.projectId.trim();
          cachedFirebaseProjectId = trimmed;
          return trimmed;
        }
      }
    } catch {
      // try next path
    }
  }
  if (envProjectId) {
    cachedFirebaseProjectId = envProjectId;
    return envProjectId;
  }
  console.warn('[auth/google] Missing projectId in firebase-applet-config.json and FIREBASE_PROJECT_ID');
  return '';
}

let googleCertsCache: { certs: Record<string, string>; expiresAtMs: number } = {
  certs: {},
  expiresAtMs: 0
};

async function fetchGoogleSecureTokenCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && now < googleCertsCache.expiresAtMs && Object.keys(googleCertsCache.certs).length > 0) {
    return googleCertsCache.certs;
  }

  const response = await fetch(GOOGLE_SECURETOKEN_CERTS_URL, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    throw new Error(`Không thể tải chứng chỉ xác thực Google (HTTP ${response.status}).`);
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(Math.max(parseInt(maxAgeMatch[1], 10), 60), 86400) : 3600;

  googleCertsCache = {
    certs,
    expiresAtMs: now + maxAgeSec * 1000
  };
  return certs;
}

interface VerifiedGoogleUser {
  uid: string;
  email: string;
  name: string;
  picture?: string;
}

interface GoogleVerifyResult {
  user?: VerifiedGoogleUser;
  httpStatus?: number;
  code?: string;
  error?: string;
}

async function verifyGoogleFirebaseIdToken(idToken: string): Promise<GoogleVerifyResult> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    return {
      httpStatus: 500,
      code: 'SERVER_FIREBASE_NOT_CONFIGURED',
      error: 'Máy chủ thiếu cấu hình Firebase projectId (firebase-applet-config.json).'
    };
  }
  if (!idToken || typeof idToken !== 'string' || idToken.length > 8192) {
    console.warn('[auth/google] Invalid token length');
    return {
      httpStatus: 401,
      code: 'INVALID_TOKEN',
      error: 'Mã xác thực Google không hợp lệ.'
    };
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    console.warn('[auth/google] Malformed JWT format');
    return {
      httpStatus: 401,
      code: 'INVALID_TOKEN',
      error: 'Định dạng mã xác thực Google không hợp lệ.'
    };
  }
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) {
    return { httpStatus: 401, code: 'INVALID_TOKEN', error: 'Mã xác thực Google bị thiếu dữ liệu.' };
  }

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    console.warn('[auth/google] Failed to decode JWT base64url segments');
    return { httpStatus: 401, code: 'INVALID_TOKEN', error: 'Không thể giải mã phiên đăng nhập Google.' };
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    console.warn('[auth/google] Unsupported JWT header alg/kid');
    return { httpStatus: 401, code: 'INVALID_TOKEN', error: 'Thuật toán chữ ký Google không hợp lệ.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId || payload.iss !== expectedIssuer) {
    console.warn('[auth/google] JWT audience/issuer mismatch', { aud: payload.aud, expected: projectId });
    return {
      httpStatus: 401,
      code: 'PROJECT_MISMATCH',
      error: 'Cấu hình Firebase project giữa giao diện và máy chủ không khớp.'
    };
  }

  if (
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    (payload.auth_time !== undefined &&
      (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300))
  ) {
    console.warn('[auth/google] JWT timing/subject claim validation failed');
    return {
      httpStatus: 401,
      code: 'TOKEN_EXPIRED',
      error: 'Phiên xác thực Google đã hết hạn hoặc đồng hồ máy chủ bị lệch giờ. Vui lòng thử lại.'
    };
  }

  if (payload.email_verified !== true || typeof payload.email !== 'string') {
    console.warn('[auth/google] Unverified or missing email claim');
    return {
      httpStatus: 403,
      code: 'EMAIL_NOT_VERIFIED',
      error: 'Email Google chưa được xác minh. Vui lòng sử dụng tài khoản Google đã xác thực email.'
    };
  }
  const normalizedEmail = payload.email.trim().toLowerCase();
  if (!isValidEmail(normalizedEmail)) {
    return { httpStatus: 400, code: 'INVALID_EMAIL', error: 'Địa chỉ email Google không hợp lệ.' };
  }

  let certs = await fetchGoogleSecureTokenCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGoogleSecureTokenCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem || typeof certPem !== 'string') {
    console.warn('[auth/google] Unknown signing key kid');
    return { httpStatus: 401, code: 'UNKNOWN_SIGNING_KEY', error: 'Không tìm thấy khóa xác thực chữ ký Google.' };
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  let signatureValid = false;
  try {
    signatureValid = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
  } catch {
    signatureValid = false;
  }
  if (!signatureValid) {
    console.warn('[auth/google] JWT RSA-SHA256 signature verification failed');
    return { httpStatus: 401, code: 'INVALID_SIGNATURE', error: 'Chữ ký xác thực Google không hợp lệ.' };
  }

  const fallbackName = normalizedEmail.split('@')[0] || 'Google User';
  const displayName = clampStr(payload.name, 100, fallbackName);

  return {
    user: {
      uid: payload.sub,
      email: normalizedEmail,
      name: displayName.length >= 2 ? displayName : fallbackName.padEnd(2, '_'),
      picture: sanitizeHttpsUrl(payload.picture)
    }
  };
}

function generateUniqueUsernameFromEmail(email: string, existingUsers: StoredUser[]): string {
  const localPart = (email.split('@')[0] || 'user')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '')
    .slice(0, 48);
  const base = localPart.length >= 3 ? localPart : `${localPart || 'usr'}_gg`.slice(0, 48);
  const taken = new Set(existingUsers.map(u => u.username.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; i < 10000; i++) {
    const candidate = `${base.slice(0, 56)}_${i}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `user_${crypto.randomBytes(4).toString('hex')}`;
}

function migrateLegacyAdminIfNeeded(): void {
  if (fs.existsSync(USERS_FILE) || !fs.existsSync(ADMIN_AUTH_FILE)) return;
  try {
    const legacy = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf-8'));
    if (
      legacy &&
      typeof legacy.username === 'string' &&
      typeof legacy.salt === 'string' &&
      typeof legacy.passwordHash === 'string'
    ) {
      const migratedUser: StoredUser = {
        id: `usr_${crypto.randomBytes(8).toString('hex')}`,
        username: legacy.username,
        email: `${legacy.username.replace(/[^a-zA-Z0-9._-]/g, '') || 'admin'}@local.internal`,
        fullName: 'Quản trị viên hệ thống',
        role: 'super_admin',
        salt: legacy.salt,
        passwordHash: legacy.passwordHash,
        isActive: true,
        createdAt: legacy.createdAt || new Date().toISOString(),
        updatedAt: legacy.updatedAt || new Date().toISOString()
      };
      fs.writeFileSync(USERS_FILE, JSON.stringify([migratedUser], null, 2), {
        encoding: 'utf-8',
        mode: 0o600
      });
    }
  } catch {
    // ignore migration error
  }
}

function readStoredUsers(): StoredUser[] {
  migrateLegacyAdminIfNeeded();
  if (!fs.existsSync(USERS_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8'));
    if (Array.isArray(parsed)) {
      return parsed
        .filter(u => u && typeof u.id === 'string' && typeof u.username === 'string' && isValidRole(u.role))
        .map(u => ({
          ...u,
          email: typeof u.email === 'string' ? u.email : '',
          fullName: typeof u.fullName === 'string' ? u.fullName : u.username,
          salt: typeof u.salt === 'string' ? u.salt : '',
          passwordHash: typeof u.passwordHash === 'string' ? u.passwordHash : '',
          isActive: typeof u.isActive === 'boolean' ? u.isActive : true
        }));
    }
  } catch {
    // ignore corrupted file
  }
  return [];
}

function writeStoredUsers(users: StoredUser[]): void {
  const dir = path.dirname(USERS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), {
    encoding: 'utf-8',
    mode: 0o600
  });
}

function getEnvSuperAdminUser(): PublicUser | null {
  const envPass = process.env.ADMIN_PASSWORD;
  if (typeof envPass !== 'string' || envPass.length === 0) return null;
  const envUsername = (process.env.ADMIN_USERNAME || 'admin').trim() || 'admin';
  const nowIso = new Date().toISOString();
  return {
    id: 'env_super_admin',
    username: envUsername,
    email: `${envUsername}@env.local`,
    fullName: 'Super Admin (Environment)',
    role: 'super_admin',
    status: 'approved',
    authProvider: 'local',
    hasLocalPassword: true,
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    source: 'env'
  };
}

function getAuthBootstrapState(): {
  configured: boolean;
  needsSetup: boolean;
  source: 'env' | 'local_file' | 'unconfigured';
  totalUsers: number;
  googleAuthReady: boolean;
} {
  const envAdmin = getEnvSuperAdminUser();
  const users = readStoredUsers();
  const hasApprovedAdmin = users.some(
    u =>
      (u.role === 'admin' || u.role === 'super_admin') &&
      u.isActive &&
      getEffectiveUserStatus(u) === 'approved'
  );
  const googleAuthReady = Boolean(getFirebaseProjectId());

  if (hasApprovedAdmin) {
    return {
      configured: true,
      needsSetup: false,
      source: 'local_file',
      totalUsers: users.length,
      googleAuthReady
    };
  }
  if (envAdmin) {
    return {
      configured: true,
      needsSetup: false,
      source: 'env',
      totalUsers: Math.max(1, users.length),
      googleAuthReady
    };
  }
  return {
    configured: false,
    needsSetup: true,
    source: 'unconfigured',
    totalUsers: users.length,
    googleAuthReady
  };
}

function signAuthToken(user: PublicUser): string {
  const now = Date.now();
  const payload = {
    uid: user.id,
    sub: user.username,
    role: user.role,
    source: user.source || 'local_file',
    iat: now,
    exp: now + TOKEN_TTL_MS,
    jti: crypto.randomBytes(16).toString('hex')
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifyAuthToken(token: string): { user: PublicUser; jti: string } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      !payload ||
      typeof payload.uid !== 'string' ||
      typeof payload.sub !== 'string' ||
      typeof payload.exp !== 'number' ||
      typeof payload.jti !== 'string'
    ) {
      return null;
    }
    if (payload.exp <= Date.now()) return null;
    if (revokedTokenIds.has(payload.jti)) return null;

    if (payload.uid === 'env_super_admin') {
      const envAdmin = getEnvSuperAdminUser();
      if (!envAdmin) return null;
      const storedUsers = readStoredUsers();
      if (storedUsers.some(u => u.username.toLowerCase() === envAdmin.username.toLowerCase())) {
        return null;
      }
      return { user: envAdmin, jti: payload.jti };
    }

    const users = readStoredUsers();
    const matched = users.find(u => u.id === payload.uid);
    if (!matched || !matched.isActive || getEffectiveUserStatus(matched) !== 'approved') {
      return null;
    }

    return { user: sanitizePublicUser(matched, 'local_file'), jti: payload.jti };
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return '';
  }
  return authHeader.slice(7).trim();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  const verified = verifyAuthToken(token);
  if (!verified) {
    return res.status(401).json({
      success: false,
      error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'
    });
  }
  req.authUser = verified.user;
  req.authTokenId = verified.jti;
  next();
}

function requireMinRole(minRole: UserRole) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({
        success: false,
        error: 'Chưa xác thực người dùng.'
      });
    }
    if (ROLE_LEVELS[req.authUser.role] < ROLE_LEVELS[minRole]) {
      return res.status(403).json({
        success: false,
        error: 'Tài khoản của bạn không đủ cấp độ quyền để thực hiện thao tác này.'
      });
    }
    next();
  };
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const attempts = (failedLoginAttempts.get(ip) || []).filter(ts => now - ts < LOGIN_WINDOW_MS);
  failedLoginAttempts.set(ip, attempts);
  return attempts.length >= MAX_LOGIN_FAILURES;
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const attempts = (failedLoginAttempts.get(ip) || []).filter(ts => now - ts < LOGIN_WINDOW_MS);
  attempts.push(now);
  failedLoginAttempts.set(ip, attempts);
}

function clearFailedLogins(ip: string): void {
  failedLoginAttempts.delete(ip);
}

function readStoredAccessLogs(): StoredAccessLog[] {
  if (!fs.existsSync(ACCESS_LOGS_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(ACCESS_LOGS_FILE, 'utf-8'));
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function writeStoredAccessLogs(logs: StoredAccessLog[]): void {
  const trimmed = logs.slice(0, MAX_STORED_LOGS);
  fs.writeFileSync(ACCESS_LOGS_FILE, JSON.stringify(trimmed, null, 2), 'utf-8');
}

function handleAuthStatus(_req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  const status = getAuthBootstrapState();
  res.json({ success: true, ...status });
}

function handleAuthSetup(req: Request, res: Response) {
  const state = getAuthBootstrapState();
  if (!state.needsSetup) {
    return res.status(409).json({
      success: false,
      error: 'Hệ thống đã có tài khoản quản trị được thiết lập trước đó.'
    });
  }

  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const rawFullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';

  if (!isValidUsername(rawUsername)) {
    return res.status(400).json({
      success: false,
      error: 'Tên đăng nhập phải dài 3–64 ký tự (chữ, số hoặc . _ @ -).'
    });
  }
  if (rawPassword.length < 8 || rawPassword.length > 128) {
    return res.status(400).json({
      success: false,
      error: 'Mật khẩu phải từ 8 đến 128 ký tự.'
    });
  }
  if (!isValidEmail(rawEmail)) {
    return res.status(400).json({
      success: false,
      error: 'Địa chỉ email không hợp lệ.'
    });
  }
  if (rawFullName.length < 2 || rawFullName.length > 100) {
    return res.status(400).json({
      success: false,
      error: 'Họ và tên phải từ 2 đến 100 ký tự.'
    });
  }

  const existingUsers = readStoredUsers();
  if (existingUsers.some(u => u.username.toLowerCase() === rawUsername.toLowerCase())) {
    return res.status(409).json({
      success: false,
      error: 'Tên đăng nhập này đã được đăng ký trước đó. Vui lòng chọn username khác.'
    });
  }
  if (existingUsers.some(u => u.email.toLowerCase() === rawEmail)) {
    return res.status(409).json({
      success: false,
      error: 'Email này đã tồn tại trong danh sách đăng ký. Vui lòng dùng email khác.'
    });
  }

  const { salt, hashHex } = hashPasswordScrypt(rawPassword);
  const nowIso = new Date().toISOString();
  const initialUser: StoredUser = {
    id: `usr_${crypto.randomBytes(8).toString('hex')}`,
    username: rawUsername,
    email: rawEmail,
    fullName: rawFullName,
    role: 'super_admin',
    status: 'approved',
    authProvider: 'local',
    salt,
    passwordHash: hashHex,
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    lastLoginAt: nowIso,
    approvedAt: nowIso,
    approvedBy: rawUsername
  };

  try {
    writeStoredUsers([initialUser, ...existingUsers]);
  } catch (err) {
    console.error('[auth/setup] Failed to write users file:', err);
    return res.status(500).json({ success: false, error: 'Không thể lưu tài khoản quản trị đầu tiên.' });
  }

  const publicUser = sanitizePublicUser(initialUser, 'local_file');
  const token = signAuthToken(publicUser);
  res.status(201).json({
    success: true,
    token,
    user: publicUser,
    username: publicUser.username,
    source: 'local_file'
  });
}

function handleAuthLogin(req: Request, res: Response) {
  const clientIp = resolveClientIp(req);
  if (isRateLimited(clientIp)) {
    return res.status(429).json({
      success: false,
      error: 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.'
    });
  }

  const state = getAuthBootstrapState();
  if (state.needsSetup) {
    return res.status(400).json({
      success: false,
      error: 'Chưa có tài khoản quản trị nào được tạo. Vui lòng thiết lập tài khoản đầu tiên.'
    });
  }

  const identifier = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!identifier || !password || identifier.length > 150 || password.length > 128) {
    return res.status(400).json({
      success: false,
      error: 'Vui lòng nhập đầy đủ tên đăng nhập (hoặc email) và mật khẩu.'
    });
  }

  const lowerId = identifier.toLowerCase();
  const users = readStoredUsers();
  const matchedIdx = users.findIndex(
    u => u.username.toLowerCase() === lowerId || u.email.toLowerCase() === lowerId
  );

  if (matchedIdx !== -1) {
    const candidate = users[matchedIdx];
    if (!candidate.passwordHash || !candidate.salt) {
      return res.status(401).json({
        success: false,
        error: 'Tài khoản này đăng ký bằng Google. Vui lòng nhấn "Đăng nhập bằng Google".'
      });
    }
    const passOk = verifyPasswordScrypt(password, candidate.salt, candidate.passwordHash);
    if (!passOk) {
      recordFailedLogin(clientIp);
      return res.status(401).json({
        success: false,
        error: 'Tên đăng nhập hoặc mật khẩu không chính xác.'
      });
    }
    const effectiveStatus = getEffectiveUserStatus(candidate);
    if (effectiveStatus === 'pending') {
      return res.status(403).json({
        success: false,
        error: 'Tài khoản của bạn đang chờ Admin phê duyệt.'
      });
    }
    if (effectiveStatus === 'rejected') {
      return res.status(403).json({
        success: false,
        error: 'Tài khoản này đã bị từ chối truy cập.'
      });
    }
    if (!candidate.isActive) {
      return res.status(403).json({
        success: false,
        error: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên.'
      });
    }

    users[matchedIdx] = {
      ...candidate,
      lastLoginAt: new Date().toISOString()
    };
    writeStoredUsers(users);
    clearFailedLogins(clientIp);

    const publicUser = sanitizePublicUser(users[matchedIdx], 'local_file');
    const token = signAuthToken(publicUser);
    return res.json({
      success: true,
      token,
      user: publicUser,
      username: publicUser.username,
      source: 'local_file'
    });
  }

  // Fallback check against env-configured super admin (if defined)
  const envAdmin = getEnvSuperAdminUser();
  if (envAdmin) {
    const expectedPass = process.env.ADMIN_PASSWORD || '';
    const userOk = safeEqualStrings(lowerId, envAdmin.username.toLowerCase());
    const passOk = safeEqualStrings(password, expectedPass);
    if (userOk && passOk) {
      clearFailedLogins(clientIp);
      const token = signAuthToken(envAdmin);
      return res.json({
        success: true,
        token,
        user: envAdmin,
        username: envAdmin.username,
        source: 'env'
      });
    }
  }

  recordFailedLogin(clientIp);
  return res.status(401).json({
    success: false,
    error: 'Tên đăng nhập hoặc mật khẩu không chính xác.'
  });
}

function handleAuthMe(req: AuthenticatedRequest, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    success: true,
    user: req.authUser,
    username: req.authUser?.username,
    source: req.authUser?.source || 'local_file'
  });
}

function handleAuthLogout(req: AuthenticatedRequest, res: Response) {
  if (req.authTokenId) {
    revokedTokenIds.add(req.authTokenId);
  }
  res.json({ success: true });
}

function handleChangePassword(req: AuthenticatedRequest, res: Response) {
  const actor = req.authUser;
  if (!actor) {
    return res.status(401).json({ success: false, error: 'Chưa đăng nhập.' });
  }

  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!currentPassword) {
    return res.status(400).json({
      success: false,
      error: 'Vui lòng nhập mật khẩu hiện tại.'
    });
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({
      success: false,
      error: 'Mật khẩu mới phải từ 8 đến 128 ký tự.'
    });
  }
  if (newPassword === currentPassword) {
    return res.status(400).json({
      success: false,
      error: 'Mật khẩu mới phải khác mật khẩu hiện tại.'
    });
  }

  if (actor.source === 'env' || actor.id === 'env_super_admin') {
    const envPass = process.env.ADMIN_PASSWORD || '';
    if (!envPass || !safeEqualStrings(currentPassword, envPass)) {
      return res.status(400).json({
        success: false,
        error: 'Mật khẩu hiện tại không chính xác.'
      });
    }

    const users = readStoredUsers();
    const { salt, hashHex } = hashPasswordScrypt(newPassword);
    const nowIso = new Date().toISOString();
    const existingIdx = users.findIndex(
      u => u.username.toLowerCase() === actor.username.toLowerCase()
    );

    let persistedUser: StoredUser;
    if (existingIdx !== -1) {
      persistedUser = {
        ...users[existingIdx],
        role: 'super_admin',
        isActive: true,
        salt,
        passwordHash: hashHex,
        updatedAt: nowIso
      };
      users[existingIdx] = persistedUser;
    } else {
      persistedUser = {
        id: `usr_${crypto.randomBytes(8).toString('hex')}`,
        username: actor.username,
        email: actor.email,
        fullName: 'Quản trị viên hệ thống',
        role: 'super_admin',
        salt,
        passwordHash: hashHex,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastLoginAt: nowIso
      };
      users.unshift(persistedUser);
    }

    writeStoredUsers(users);
    if (req.authTokenId) {
      revokedTokenIds.add(req.authTokenId);
    }
    const publicUser = sanitizePublicUser(persistedUser, 'local_file');
    const freshToken = signAuthToken(publicUser);

    return res.json({
      success: true,
      token: freshToken,
      user: publicUser,
      message: 'Đã cập nhật mật khẩu thành công.'
    });
  }

  const users = readStoredUsers();
  const idx = users.findIndex(u => u.id === actor.id);
  if (idx === -1 || !users[idx].isActive || getEffectiveUserStatus(users[idx]) !== 'approved') {
    return res.status(401).json({
      success: false,
      error: 'Tài khoản không còn tồn tại hoặc đã bị khóa. Vui lòng đăng nhập lại.'
    });
  }
  if (!users[idx].passwordHash || !users[idx].salt) {
    return res.status(400).json({
      success: false,
      error: 'Tài khoản Google không sử dụng mật khẩu nội bộ để đổi tại đây.'
    });
  }
  if (!verifyPasswordScrypt(currentPassword, users[idx].salt, users[idx].passwordHash)) {
    return res.status(400).json({
      success: false,
      error: 'Mật khẩu hiện tại không chính xác.'
    });
  }

  const { salt, hashHex } = hashPasswordScrypt(newPassword);
  users[idx] = {
    ...users[idx],
    salt,
    passwordHash: hashHex,
    updatedAt: new Date().toISOString()
  };
  writeStoredUsers(users);

  res.json({ success: true, message: 'Đã cập nhật mật khẩu thành công.' });
}

async function handleGoogleAuth(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  if (!idToken) {
    return res.status(400).json({
      success: false,
      code: 'MISSING_ID_TOKEN',
      error: 'Thiếu mã xác thực Google (idToken).'
    });
  }

  let verifyResult: GoogleVerifyResult;
  try {
    verifyResult = await verifyGoogleFirebaseIdToken(idToken);
  } catch (err) {
    console.error('[auth/google] Google ID token verification error:', err);
    return res.status(503).json({
      success: false,
      code: 'GOOGLE_CERTS_UNREACHABLE',
      error: 'Máy chủ không thể kết nối tới googleapis.com để xác thực chứng chỉ Google. Vui lòng kiểm tra mạng/tường lửa máy chủ.'
    });
  }

  if (!verifyResult.user) {
    return res.status(verifyResult.httpStatus || 401).json({
      success: false,
      code: verifyResult.code || 'INVALID_TOKEN',
      error:
        verifyResult.error ||
        'Phiên xác thực Google không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'
    });
  }

  const verified = verifyResult.user;
  const users = readStoredUsers();
  const nowIso = new Date().toISOString();

  // Match by googleUid first, then verified email
  let idx = users.findIndex(u => u.googleUid && u.googleUid === verified.uid);
  if (idx === -1) {
    idx = users.findIndex(u => u.email.toLowerCase() === verified.email);
  }

  // First-time Google sign-in -> auto-register with pending approval
  if (idx === -1) {
    const username = generateUniqueUsernameFromEmail(verified.email, users);
    const created: StoredUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      username,
      email: verified.email,
      fullName: verified.name,
      role: 'viewer',
      status: 'pending',
      authProvider: 'google',
      googleUid: verified.uid,
      photoURL: verified.picture,
      salt: '',
      passwordHash: '',
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    users.unshift(created);
    try {
      writeStoredUsers(users);
    } catch (err) {
      console.error('[auth/google] Failed to persist new Google user:', err);
      return res.status(500).json({
        success: false,
        code: 'STORAGE_WRITE_FAILED',
        error: 'Máy chủ không thể lưu dữ liệu tài khoản vào thư mục data/. Vui lòng kiểm tra quyền ghi trên server.'
      });
    }

    // Use HTTP 202 Accepted for pending registrations so reverse proxies/CDNs do not intercept 403 bodies
    return res.status(202).json({
      success: false,
      code: 'ACCOUNT_PENDING_APPROVAL',
      status: 'pending',
      isNewRegistration: true,
      account: {
        fullName: created.fullName,
        email: created.email,
        username: created.username,
        photoURL: created.photoURL,
        status: 'pending'
      },
      error: 'Đăng ký tài khoản Google thành công! Tài khoản mới đang chờ Admin phê duyệt và cấp quyền.'
    });
  }

  const existing = users[idx];
  const effectiveStatus = getEffectiveUserStatus(existing);

  // Sync verified Google profile metadata cleanly
  const nextProvider: AuthProviderType =
    existing.passwordHash && existing.salt ? 'both' : 'google';

  if (effectiveStatus === 'pending') {
    users[idx] = {
      ...existing,
      googleUid: existing.googleUid || verified.uid,
      photoURL: verified.picture || existing.photoURL,
      authProvider: nextProvider,
      updatedAt: nowIso
    };
    try {
      writeStoredUsers(users);
    } catch (err) {
      console.error('[auth/google] Failed to update pending Google user:', err);
    }

    return res.status(202).json({
      success: false,
      code: 'ACCOUNT_PENDING_APPROVAL',
      status: 'pending',
      isNewRegistration: false,
      account: {
        fullName: existing.fullName,
        email: existing.email,
        username: existing.username,
        photoURL: verified.picture || existing.photoURL,
        status: 'pending'
      },
      error: 'Tài khoản của bạn đang chờ Admin phê duyệt. Vui lòng quay lại sau khi được cấp quyền.'
    });
  }

  if (effectiveStatus === 'rejected') {
    return res.status(403).json({
      success: false,
      code: 'ACCOUNT_REJECTED',
      status: 'rejected',
      account: {
        fullName: existing.fullName,
        email: existing.email,
        username: existing.username,
        photoURL: verified.picture || existing.photoURL,
        status: 'rejected',
        rejectionReason: existing.rejectionReason || ''
      },
      error: existing.rejectionReason
        ? `Yêu cầu tài khoản đã bị từ chối: ${existing.rejectionReason}`
        : 'Yêu cầu đăng ký tài khoản của bạn đã bị Admin từ chối.'
    });
  }

  if (!existing.isActive) {
    return res.status(403).json({
      success: false,
      code: 'ACCOUNT_LOCKED',
      status: 'locked',
      account: {
        fullName: existing.fullName,
        email: existing.email,
        username: existing.username,
        photoURL: verified.picture || existing.photoURL,
        status: 'locked'
      },
      error: 'Tài khoản này đang bị Admin tạm khóa. Vui lòng liên hệ quản trị viên.'
    });
  }

  // Approved & active user -> issue Bearer token immediately with no re-approval needed
  users[idx] = {
    ...existing,
    googleUid: existing.googleUid || verified.uid,
    photoURL: verified.picture || existing.photoURL,
    authProvider: nextProvider,
    lastLoginAt: nowIso,
    updatedAt: nowIso
  };
  try {
    writeStoredUsers(users);
  } catch (err) {
    console.error('[auth/google] Failed to update login timestamp for Google user:', err);
  }

  const publicUser = sanitizePublicUser(users[idx], 'local_file');
  const token = signAuthToken(publicUser);
  return res.json({
    success: true,
    token,
    user: publicUser,
    username: publicUser.username,
    source: 'local_file'
  });
}

// Auth routes (primary + legacy admin aliases)
app.get('/api/auth/status', handleAuthStatus);
app.get('/api/admin/auth/status', handleAuthStatus);
app.post('/api/auth/setup', handleAuthSetup);
app.post('/api/admin/auth/setup', handleAuthSetup);
app.post('/api/auth/login', handleAuthLogin);
app.post('/api/admin/auth/login', handleAuthLogin);
app.post('/api/auth/google', handleGoogleAuth);
app.get('/api/auth/me', requireAuth, handleAuthMe);
app.get('/api/admin/auth/me', requireAuth, handleAuthMe);
app.post('/api/auth/logout', requireAuth, handleAuthLogout);
app.post('/api/admin/auth/logout', requireAuth, handleAuthLogout);
app.post('/api/auth/change-password', requireAuth, handleChangePassword);
app.post('/api/admin/auth/change-password', requireAuth, handleChangePassword);

// --- Admin User & Role Management APIs ---
app.get(
  '/api/admin/users',
  requireAuth,
  requireMinRole('admin'),
  (_req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const allUsers = readStoredUsers().map(u => sanitizePublicUser(u, 'local_file'));
    const statusOrder: Record<UserApprovalStatus, number> = {
      pending: 0,
      approved: 1,
      rejected: 2
    };
    const sorted = [...allUsers].sort((a, b) => {
      const diff = statusOrder[a.status] - statusOrder[b.status];
      if (diff !== 0) return diff;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
    const pendingCount = allUsers.filter(u => u.status === 'pending').length;
    res.json({ success: true, users: sorted, pendingCount });
  }
);

app.post(
  '/api/admin/users',
  requireAuth,
  requireMinRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawFullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const rawRole = req.body?.role;

    if (!isValidUsername(rawUsername)) {
      return res.status(400).json({
        success: false,
        error: 'Tên đăng nhập phải dài 3–64 ký tự (chữ, số hoặc . _ @ -).'
      });
    }
    if (rawPassword.length < 8 || rawPassword.length > 128) {
      return res.status(400).json({
        success: false,
        error: 'Mật khẩu phải từ 8 đến 128 ký tự.'
      });
    }
    if (!isValidEmail(rawEmail)) {
      return res.status(400).json({
        success: false,
        error: 'Địa chỉ email không hợp lệ.'
      });
    }
    if (rawFullName.length < 2 || rawFullName.length > 100) {
      return res.status(400).json({
        success: false,
        error: 'Họ và tên phải từ 2 đến 100 ký tự.'
      });
    }
    if (!isValidRole(rawRole)) {
      return res.status(400).json({
        success: false,
        error: 'Cấp độ phân quyền không hợp lệ.'
      });
    }

    // Strict RBAC escalation check: only super_admin can create admin/super_admin
    if (actor.role !== 'super_admin' && ROLE_LEVELS[rawRole] >= ROLE_LEVELS['admin']) {
      return res.status(403).json({
        success: false,
        error: 'Chỉ Super Admin mới có quyền tạo tài khoản cấp Admin hoặc Super Admin.'
      });
    }

    const users = readStoredUsers();
    if (users.some(u => u.username.toLowerCase() === rawUsername.toLowerCase())) {
      return res.status(409).json({
        success: false,
        error: 'Tên đăng nhập này đã tồn tại.'
      });
    }
    if (users.some(u => u.email.toLowerCase() === rawEmail)) {
      return res.status(409).json({
        success: false,
        error: 'Email này đã được sử dụng cho một tài khoản khác.'
      });
    }

    const { salt, hashHex } = hashPasswordScrypt(rawPassword);
    const nowIso = new Date().toISOString();
    const created: StoredUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      username: rawUsername,
      email: rawEmail,
      fullName: rawFullName,
      role: rawRole,
      status: 'approved',
      authProvider: 'local',
      salt,
      passwordHash: hashHex,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      approvedAt: nowIso,
      approvedBy: actor.username
    };

    users.unshift(created);
    writeStoredUsers(users);

    res.status(201).json({
      success: true,
      user: sanitizePublicUser(created, 'local_file')
    });
  }
);

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  requireMinRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const targetId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(targetId)) {
      return res.status(400).json({ success: false, error: 'ID tài khoản không hợp lệ.' });
    }

    const users = readStoredUsers();
    const idx = users.findIndex(u => u.id === targetId);
    if (idx === -1) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy tài khoản.' });
    }

    const target = users[idx];

    // Prevent regular admin from modifying equal/higher role users
    if (actor.role !== 'super_admin' && ROLE_LEVELS[target.role] >= ROLE_LEVELS['admin']) {
      return res.status(403).json({
        success: false,
        error: 'Chỉ Super Admin mới có quyền chỉnh sửa tài khoản cấp Admin hoặc Super Admin.'
      });
    }

    const nextRole = req.body?.role !== undefined ? req.body.role : target.role;
    if (!isValidRole(nextRole)) {
      return res.status(400).json({ success: false, error: 'Cấp độ phân quyền không hợp lệ.' });
    }
    if (actor.role !== 'super_admin' && ROLE_LEVELS[nextRole] >= ROLE_LEVELS['admin']) {
      return res.status(403).json({
        success: false,
        error: 'Chỉ Super Admin mới có quyền gán cấp độ Admin hoặc Super Admin.'
      });
    }

    const currentStatus = getEffectiveUserStatus(target);
    const nextStatus =
      req.body?.status !== undefined ? req.body.status : currentStatus;
    if (!isValidApprovalStatus(nextStatus)) {
      return res.status(400).json({ success: false, error: 'Trạng thái phê duyệt không hợp lệ.' });
    }
    if (target.id === actor.id && nextStatus !== 'approved') {
      return res.status(400).json({
        success: false,
        error: 'Không thể tự chuyển trạng thái tài khoản đang đăng nhập.'
      });
    }

    const nextActive =
      typeof req.body?.isActive === 'boolean'
        ? req.body.isActive
        : nextStatus === 'approved' && currentStatus !== 'approved'
          ? true
          : target.isActive;

    if (target.id === actor.id && !nextActive) {
      return res.status(400).json({
        success: false,
        error: 'Không thể tự khóa tài khoản đang đăng nhập.'
      });
    }

    // Ensure at least one active & approved super_admin remains (unless env admin exists)
    const hasEnvAdmin = Boolean(getEnvSuperAdminUser());
    if (
      !hasEnvAdmin &&
      target.role === 'super_admin' &&
      (nextRole !== 'super_admin' || !nextActive || nextStatus !== 'approved')
    ) {
      const otherActiveSuperAdmins = users.filter(
        u =>
          u.id !== target.id &&
          u.role === 'super_admin' &&
          u.isActive &&
          getEffectiveUserStatus(u) === 'approved'
      );
      if (otherActiveSuperAdmins.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'Hệ thống phải giữ lại ít nhất 1 tài khoản Super Admin đang hoạt động.'
        });
      }
    }

    const nextFullName =
      typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : target.fullName;
    if (nextFullName.length < 2 || nextFullName.length > 100) {
      return res.status(400).json({
        success: false,
        error: 'Họ và tên phải từ 2 đến 100 ký tự.'
      });
    }

    const nextEmail =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : target.email;
    if (!isValidEmail(nextEmail)) {
      return res.status(400).json({ success: false, error: 'Địa chỉ email không hợp lệ.' });
    }
    if (users.some(u => u.id !== target.id && u.email.toLowerCase() === nextEmail)) {
      return res.status(409).json({
        success: false,
        error: 'Email này đã được sử dụng cho một tài khoản khác.'
      });
    }

    let nextSalt = target.salt;
    let nextPasswordHash = target.passwordHash;
    let nextAuthProvider: AuthProviderType =
      target.authProvider || (target.googleUid ? (target.passwordHash ? 'both' : 'google') : 'local');
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
      if (req.body.newPassword.length < 8 || req.body.newPassword.length > 128) {
        return res.status(400).json({
          success: false,
          error: 'Mật khẩu mới phải từ 8 đến 128 ký tự.'
        });
      }
      const hashed = hashPasswordScrypt(req.body.newPassword);
      nextSalt = hashed.salt;
      nextPasswordHash = hashed.hashHex;
      if (target.googleUid) nextAuthProvider = 'both';
    }

    const nowIso = new Date().toISOString();
    const rawRejectionReason =
      typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim().slice(0, 250) : '';

    users[idx] = {
      ...target,
      fullName: nextFullName,
      email: nextEmail,
      role: nextRole,
      status: nextStatus,
      authProvider: nextAuthProvider,
      isActive: nextActive,
      salt: nextSalt,
      passwordHash: nextPasswordHash,
      updatedAt: nowIso,
      ...(nextStatus === 'approved'
        ? {
            approvedAt: currentStatus !== 'approved' ? nowIso : target.approvedAt || nowIso,
            approvedBy: currentStatus !== 'approved' ? actor.username : target.approvedBy || actor.username,
            rejectedAt: undefined,
            rejectedBy: undefined,
            rejectionReason: undefined
          }
        : nextStatus === 'rejected'
          ? {
              rejectedAt: nowIso,
              rejectedBy: actor.username,
              rejectionReason: rawRejectionReason || target.rejectionReason || ''
            }
          : {})
    };
    writeStoredUsers(users);

    res.json({
      success: true,
      user: sanitizePublicUser(users[idx], 'local_file')
    });
  }
);

app.delete(
  '/api/admin/users/:id',
  requireAuth,
  requireMinRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const targetId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(targetId)) {
      return res.status(400).json({ success: false, error: 'ID tài khoản không hợp lệ.' });
    }

    if (targetId === actor.id) {
      return res.status(400).json({
        success: false,
        error: 'Không thể tự xóa tài khoản đang đăng nhập.'
      });
    }

    const users = readStoredUsers();
    const target = users.find(u => u.id === targetId);
    if (!target) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy tài khoản.' });
    }

    if (actor.role !== 'super_admin' && ROLE_LEVELS[target.role] >= ROLE_LEVELS['admin']) {
      return res.status(403).json({
        success: false,
        error: 'Chỉ Super Admin mới có quyền xóa tài khoản Admin hoặc Super Admin.'
      });
    }

    const hasEnvAdmin = Boolean(getEnvSuperAdminUser());
    if (!hasEnvAdmin && target.role === 'super_admin') {
      const remainingSuperAdmins = users.filter(
        u =>
          u.id !== target.id &&
          u.role === 'super_admin' &&
          u.isActive &&
          getEffectiveUserStatus(u) === 'approved'
      );
      if (remainingSuperAdmins.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'Không thể xóa tài khoản Super Admin cuối cùng của hệ thống.'
        });
      }
    }

    const nextUsers = users.filter(u => u.id !== targetId);
    writeStoredUsers(nextUsers);
    res.json({ success: true });
  }
);

app.post('/api/access-logs', (req: Request, res: Response) => {
  const body = req.body || {};
  const rawId = clampStr(body.id, 128, '');
  const id = /^[a-zA-Z0-9_-]{4,128}$/.test(rawId)
    ? rawId
    : `visit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  const visitedPath = clampStr(body.path, 256, '/');
  const sessionId = clampStr(body.sessionId, 64, 'unknown');
  const rawDevice = clampStr(body.deviceType, 20, 'desktop');
  const deviceType: StoredAccessLog['deviceType'] =
    rawDevice === 'mobile' || rawDevice === 'tablet' || rawDevice === 'bot' ? rawDevice : 'desktop';

  const headerUa = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  const headerLang =
    typeof req.headers['accept-language'] === 'string'
      ? req.headers['accept-language'].split(',')[0].trim()
      : '';
  const headerRef = typeof req.headers['referer'] === 'string' ? req.headers['referer'] : '';

  const token = extractBearerToken(req);
  const verified = token ? verifyAuthToken(token) : null;
  const authUser = verified?.user;

  const nowMs = Date.now();
  const logs = readStoredAccessLogs();

  // Deduplicate rapid double-mount calls for the same session + path + user within 2 seconds
  const expectedUid = authUser ? authUser.id : '';
  const isDuplicate = logs.some(
    entry =>
      entry.sessionId === sessionId &&
      entry.path === visitedPath &&
      entry.visitorUid === expectedUid &&
      Math.abs(nowMs - entry.createdAtMs) < 2000
  );
  if (isDuplicate) {
    return res.json({ success: true, deduplicated: true });
  }

  const newEntry: StoredAccessLog = {
    id,
    ip: resolveClientIp(req),
    path: visitedPath,
    userAgent: clampStr(body.userAgent || headerUa, 512, ''),
    browser: clampStr(body.browser, 100, 'Không xác định'),
    os: clampStr(body.os, 100, 'Không xác định'),
    deviceType,
    language: clampStr(body.language || headerLang, 50, 'unknown'),
    screenResolution: clampStr(body.screenResolution, 32, 'unknown'),
    timezone: clampStr(body.timezone, 100, 'unknown'),
    referrer: clampStr(body.referrer || headerRef, 500, ''),
    sessionId,
    visitorUid: authUser ? authUser.id : '',
    visitorEmail: authUser ? `${authUser.fullName} (@${authUser.username} · ${authUser.role})` : '',
    visitedAtIso: new Date(nowMs).toISOString(),
    createdAtMs: nowMs
  };

  logs.unshift(newEntry);
  writeStoredAccessLogs(logs);

  res.status(201).json({ success: true, id: newEntry.id });
});

app.get(
  '/api/admin/access-logs',
  requireAuth,
  requireMinRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const allLogs = readStoredAccessLogs();

    const limitParam = Math.min(Math.max(parseInt(String(req.query.limit || '50'), 10) || 50, 1), 200);
    const offsetParam = Math.max(parseInt(String(req.query.offset || '0'), 10) || 0, 0);
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const pathFilter = typeof req.query.path === 'string' ? req.query.path.trim() : 'all';
    const deviceFilter = typeof req.query.device === 'string' ? req.query.device.trim() : 'all';

    const availablePaths = Array.from(new Set(allLogs.map(l => l.path).filter(Boolean))).sort();
    const uniqueIpCount = new Set(allLogs.map(l => l.ip).filter(ip => ip && ip !== 'unknown')).size;

    const filtered = allLogs.filter(item => {
      if (pathFilter && pathFilter !== 'all' && item.path !== pathFilter) return false;
      if (deviceFilter && deviceFilter !== 'all' && item.deviceType !== deviceFilter) return false;
      if (!search) return true;
      return (
        item.ip.toLowerCase().includes(search) ||
        item.path.toLowerCase().includes(search) ||
        item.browser.toLowerCase().includes(search) ||
        item.os.toLowerCase().includes(search) ||
        item.visitorEmail.toLowerCase().includes(search) ||
        item.timezone.toLowerCase().includes(search)
      );
    });

    const sliced = filtered.slice(offsetParam, offsetParam + limitParam);

    res.json({
      success: true,
      logs: sliced,
      totalCount: allLogs.length,
      filteredCount: filtered.length,
      uniqueIpCount,
      availablePaths,
      hasMore: offsetParam + sliced.length < filtered.length
    });
  }
);

app.delete(
  '/api/admin/access-logs/:id',
  requireAuth,
  requireMinRole('super_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) {
      return res.status(400).json({ success: false, error: 'ID bản ghi không hợp lệ.' });
    }

    const allLogs = readStoredAccessLogs();
    const nextLogs = allLogs.filter(entry => entry.id !== id);
    if (nextLogs.length === allLogs.length) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy bản ghi cần xóa.' });
    }

    writeStoredAccessLogs(nextLogs);
    res.json({ success: true });
  }
);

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

// 1. GET /api/matrix (Protected: requires authenticated user)
app.get('/api/matrix', requireAuth, (req: AuthenticatedRequest, res: Response) => {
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

// 2b. GET /api/download-excel (Protected: requires Manager level or above)
app.get('/api/download-excel', requireAuth, requireMinRole('manager'), (req: AuthenticatedRequest, res: Response) => {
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

// 3. POST /api/manual-sync (Protected: requires Manager level or above)
app.post('/api/manual-sync', requireAuth, requireMinRole('manager'), async (req: AuthenticatedRequest, res: Response) => {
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

app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ success: false, error: 'API endpoint không tồn tại.' });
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
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndex = path.resolve(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
    }
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(distIndex)) {
        res.sendFile(distIndex);
      } else {
        res.status(503).send('Ứng dụng chưa được build (thiếu thư mục dist). Vui lòng chạy npm run build trước khi khởi động.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
