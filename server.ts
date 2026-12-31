import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  extractCookieValue,
  isScratchRateLimited,
  normalizeProjectDetail,
  normalizeProjectSummary,
  normalizeStudioSummary,
  normalizeUserProfile,
  parseSiteApiCommentsHtml,
} from './server/scratchParser';
import { escapeHtml, isValidAuthCode, SmartCache } from './server/smartCache';
import type {
  ScratchComment,
  ScratchNewsItem,
  ScratchProjectDetail,
  ScratchProjectSummary,
  ScratchStudioSummary,
  ScratchUserProfile,
} from './src/types/scratch';
import { isValidScratchId, isValidScratchUsername } from './src/utils/scratchHelpers';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Verified live public Scratch project IDs & creators fetched in real time via
// TurboWarp trampoline (fast, heavily cached, zero rate limits) with direct
// api.scratch.mit.edu preferred whenever not rate-limited.
const REAL_FEATURED_PROJECT_IDS = [
  10128407,
  60917032,
  389464290,
  612229554,
  322341152,
  196684240,
  21554369,
  10118230,
  113321949,
  15832807,
  1012383,
  10015059,
  177224273,
  104,
  424071525,
  1000,
  66666,
  55555,
  761282658,
];

const REAL_CREATOR_USERNAMES = [
  'griffpatch',
  'Will_Wam',
  'FunnyAnimatorJimTV',
  '_Appleup_',
  'YusfernBackk',
  'ceebee',
  'Scratchteam',
];

const BROWSER_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const cache = new SmartCache({
  maxEntries: 500,
  diskPath: '/tmp/purescratch-cache.json',
});

interface StoredSession {
  username: string;
  userId: number;
  avatarUrl: string;
  scratchteam: boolean;
  authMode: 'scratch-auth' | 'scratch-direct';
  xToken?: string;
  csrfToken?: string;
  sessionCookie?: string;
  createdAt: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const sessions = new Map<string, StoredSession>();
const exchangeTickets = new Map<string, { bearerSid: string; expiresAt: number }>();

function getSessionFromRequest(req: Request): { sid: string; session: StoredSession } | null {
  const authHeader = req.headers.authorization ?? '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const sid = authHeader.slice(7).trim();
  if (!sid) return null;
  const session = sessions.get(sid);
  if (!session) return null;
  if (Date.now() - session.createdAt > SESSION_TTL_MS) {
    sessions.delete(sid);
    return null;
  }
  return { sid, session };
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const found = getSessionFromRequest(req);
  if (!found) {
    res.status(401).json({ error: 'Bu işlem için Scratch hesabınızla giriş yapmalısınız.' });
    return;
  }
  (req as Request & { scratchSession: StoredSession; scratchSid: string }).scratchSession =
    found.session;
  (req as Request & { scratchSession: StoredSession; scratchSid: string }).scratchSid = found.sid;
  next();
}

function requireDirectScratchAuth(req: Request, res: Response, next: NextFunction): void {
  const found = getSessionFromRequest(req);
  if (!found) {
    res.status(401).json({ error: 'Bu işlem için Scratch hesabınızla giriş yapmalısınız.' });
    return;
  }
  if (found.session.authMode !== 'scratch-direct' || !found.session.xToken) {
    res.status(403).json({
      error:
        'Bu işlem Scratch sunucusuna doğrudan yazma izni gerektirir. Kullanıcı adı ve şifrenizle giriş yapabilir veya Scratch üzerinde tamamlayabilirsiniz.',
      code: 'DIRECT_AUTH_REQUIRED',
    });
    return;
  }
  (req as Request & { scratchSession: StoredSession; scratchSid: string }).scratchSession =
    found.session;
  (req as Request & { scratchSession: StoredSession; scratchSid: string }).scratchSid = found.sid;
  next();
}

function getSetCookies(headers: Headers): string[] {
  const anyHeaders = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof anyHeaders.getSetCookie === 'function') {
    return anyHeaders.getSetCookie();
  }
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

function getHostKey(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'unknown';
  }
}

async function fetchJsonSafe(
  url: string,
  options?: { init?: RequestInit; timeoutMs?: number; skipCooldown?: boolean }
): Promise<{ ok: boolean; status: number; rateLimited: boolean; data: unknown; rawText: string }> {
  const hostKey = getHostKey(url);
  if (!options?.skipCooldown && cache.isCoolingDown(hostKey)) {
    return { ok: false, status: 429, rateLimited: true, data: null, rawText: '' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 6000);
  try {
    const res = await fetch(url, {
      ...options?.init,
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'application/json',
        ...(options?.init?.headers ?? {}),
      },
    });
    const rawText = await res.text();
    const rateLimited = isScratchRateLimited(res.status, rawText);
    if (rateLimited) {
      if (!options?.skipCooldown) {
        cache.tripCooldown(hostKey, 90_000);
      }
      return { ok: false, status: 429, rateLimited: true, data: null, rawText };
    }
    let data: unknown = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }
    }
    if (res.ok && data !== null && !options?.skipCooldown) {
      cache.clearCooldown(hostKey);
    }
    return {
      ok: res.ok && data !== null,
      status: res.status,
      rateLimited: false,
      data,
      rawText,
    };
  } catch {
    return { ok: false, status: 502, rateLimited: false, data: null, rawText: '' };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOcularStatus(
  username: string
): Promise<{ status: string; color: string | null } | null> {
  const cacheKey = `ocular:${username.toLowerCase()}`;
  const cached = cache.getFresh<{ status: string; color: string | null } | null>(cacheKey);
  if (cached !== undefined) return cached;

  return cache.coalesce(cacheKey, async () => {
    const res = await fetchJsonSafe(
      `https://my-ocular.jeffalo.net/api/user/${encodeURIComponent(username)}`,
      { timeoutMs: 4000, skipCooldown: true }
    );
    if (res.ok && res.data && typeof res.data === 'object') {
      const d = res.data as Record<string, unknown>;
      if (typeof d.status === 'string' && d.status.trim()) {
        const val = {
          status: d.status.trim(),
          color: typeof d.color === 'string' && d.color.trim() ? d.color.trim() : null,
        };
        cache.set(cacheKey, val, 10 * 60 * 1000, 60 * 60 * 1000);
        return val;
      }
    }
    cache.set(cacheKey, null, 10 * 60 * 1000, 15 * 60 * 1000);
    return null;
  });
}

async function fetchProjectLive(id: number): Promise<ScratchProjectDetail | null> {
  const cacheKey = `project:${id}`;
  const fresh = cache.getFresh<ScratchProjectDetail>(cacheKey);
  if (fresh) return fresh;

  return cache.coalesce(cacheKey, async () => {
    // TurboWarp trampoline first: heavily cached, instant, zero rate limits
    const tw = await fetchJsonSafe(`https://trampoline.turbowarp.org/api/projects/${id}`, {
      timeoutMs: 5000,
    });
    if (tw.ok && tw.data && typeof tw.data === 'object') {
      const norm = normalizeProjectDetail(tw.data as Record<string, unknown>, 'trampoline');
      if (norm) {
        cache.set(cacheKey, norm, 10 * 60 * 1000, 24 * 60 * 60 * 1000);
        return norm;
      }
    }

    const direct = await fetchJsonSafe(`https://api.scratch.mit.edu/projects/${id}`, {
      timeoutMs: 4500,
    });
    if (direct.ok && direct.data && typeof direct.data === 'object') {
      const norm = normalizeProjectDetail(direct.data as Record<string, unknown>, 'scratch');
      if (norm) {
        cache.set(cacheKey, norm, 10 * 60 * 1000, 24 * 60 * 60 * 1000);
        return norm;
      }
    }

    return cache.getStale<ScratchProjectDetail>(cacheKey) ?? null;
  });
}

async function fetchUserLive(username: string): Promise<ScratchUserProfile | null> {
  const cacheKey = `user:${username.toLowerCase()}`;
  const fresh = cache.getFresh<ScratchUserProfile>(cacheKey);
  if (fresh) return fresh;

  return cache.coalesce(cacheKey, async () => {
    const [tw, ocular] = await Promise.all([
      fetchJsonSafe(`https://trampoline.turbowarp.org/api/users/${encodeURIComponent(username)}`, {
        timeoutMs: 5000,
      }),
      fetchOcularStatus(username),
    ]);

    if (tw.ok && tw.data && typeof tw.data === 'object') {
      const norm = normalizeUserProfile(tw.data as Record<string, unknown>, 'trampoline');
      if (norm) {
        const enriched: ScratchUserProfile = {
          ...norm,
          ocularStatus: ocular?.status,
          ocularColor: ocular?.color,
        };
        cache.set(cacheKey, enriched, 10 * 60 * 1000, 24 * 60 * 60 * 1000);
        return enriched;
      }
    }

    const direct = await fetchJsonSafe(
      `https://api.scratch.mit.edu/users/${encodeURIComponent(username)}`,
      { timeoutMs: 4500 }
    );
    if (direct.ok && direct.data && typeof direct.data === 'object') {
      const norm = normalizeUserProfile(direct.data as Record<string, unknown>, 'scratch');
      if (norm) {
        const enriched: ScratchUserProfile = {
          ...norm,
          ocularStatus: ocular?.status,
          ocularColor: ocular?.color,
        };
        cache.set(cacheKey, enriched, 10 * 60 * 1000, 24 * 60 * 60 * 1000);
        return enriched;
      }
    }

    return cache.getStale<ScratchUserProfile>(cacheKey) ?? null;
  });
}

async function verifyScratchAuthPrivateCode(
  privateCode: string
): Promise<{ valid: boolean; username: string | null }> {
  try {
    const res = await fetch(
      `https://auth.itinerary.eu.org/api/auth/verifyToken?privateCode=${encodeURIComponent(privateCode)}`,
      {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'application/json',
        },
        redirect: 'follow',
      }
    );
    if (!res.ok) return { valid: false, username: null };
    const data = (await res.json()) as { valid?: boolean; username?: string | null };
    return {
      valid: Boolean(data.valid && typeof data.username === 'string' && data.username),
      username: typeof data.username === 'string' ? data.username : null,
    };
  } catch {
    return { valid: false, username: null };
  }
}

function getPublicBaseOrigin(req: Request): string {
  if (process.env.APP_URL && /^https?:\/\//i.test(process.env.APP_URL)) {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() || req.protocol;
  const host = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

// Verify Origin / X-Requested-With on state-changing API routes
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const xReq = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host && xReq !== 'PureScratch') {
          res.status(403).json({ error: 'Geçersiz istek kaynağı.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Geçersiz origin başlığı.' });
        return;
      }
    } else if (xReq !== 'PureScratch') {
      res.status(403).json({ error: 'İstek doğrulaması başarısız.' });
      return;
    }
  }
  next();
});

// ---------------- MEDIA PROXY (validated numeric IDs only) ----------------

app.get('/api/media/thumbnail/:id', async (req, res) => {
  const { id } = req.params;
  if (!isValidScratchId(id)) {
    res.status(400).end();
    return;
  }
  try {
    const upstream = await fetch(`https://trampoline.turbowarp.org/thumbnails/${id}`, {
      headers: { 'User-Agent': BROWSER_UA },
    });
    if (upstream.ok) {
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.from(await upstream.arrayBuffer()));
      return;
    }
  } catch {
    // Fallback redirect to official Scratch CDN
  }
  res.redirect(302, `https://uploads.scratch.mit.edu/get_image/project/${id}_480x360.png`);
});

app.get('/api/media/avatar/:id', async (req, res) => {
  const { id } = req.params;
  if (!isValidScratchId(id)) {
    res.status(400).end();
    return;
  }
  try {
    const upstream = await fetch(`https://trampoline.turbowarp.org/avatars/${id}`, {
      headers: { 'User-Agent': BROWSER_UA },
    });
    if (upstream.ok) {
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.from(await upstream.arrayBuffer()));
      return;
    }
  } catch {
    // Fallback redirect to official Scratch CDN
  }
  res.redirect(302, `https://uploads.scratch.mit.edu/get_image/user/${id}_90x90.png`);
});

// ---------------- AUTHENTICATION: Passwordless Scratch Auth ----------------

app.get('/api/auth/scratch-auth/url', (req, res) => {
  const baseOrigin = getPublicBaseOrigin(req);
  const callbackUrl = `${baseOrigin}/api/auth/scratch-auth/callback`;
  const redirectB64 = Buffer.from(callbackUrl, 'utf8').toString('base64');
  const authUrl = `https://auth.itinerary.eu.org/auth/?redirect=${encodeURIComponent(redirectB64)}&name=PureScratch`;
  res.json({ authUrl, callbackUrl });
});

app.get('/api/auth/scratch-auth/callback', async (req, res) => {
  const rawCode = typeof req.query.privateCode === 'string' ? req.query.privateCode.trim() : '';
  if (!rawCode || !isValidAuthCode(rawCode)) {
    res
      .status(400)
      .type('html')
      .send(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>PureScratch Doğrulama</title></head><body style="font-family:system-ui;background:#0c0e14;color:#f4f6fb;padding:40px;text-align:center"><h2>Doğrulama kodu geçersiz</h2><p>Lütfen PureScratch üzerinden tekrar giriş yapmayı deneyin.</p><a href="/" style="color:#a78bfa">PureScratch'e Dön</a></body></html>`);
    return;
  }

  const verified = await verifyScratchAuthPrivateCode(rawCode);
  if (!verified.valid || !verified.username) {
    res
      .status(401)
      .type('html')
      .send(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>PureScratch Doğrulama</title></head><body style="font-family:system-ui;background:#0c0e14;color:#f4f6fb;padding:40px;text-align:center"><h2>Scratch doğrulaması tamamlanamadı</h2><p>Kod geçersiz veya süresi dolmuş olabilir.</p><a href="/" style="color:#a78bfa">PureScratch'e Dön</a></body></html>`);
    return;
  }

  const userInfo = await fetchUserLive(verified.username);
  const userId = userInfo?.id ?? 0;
  const bearerSid = crypto.randomBytes(32).toString('hex');
  sessions.set(bearerSid, {
    username: verified.username,
    userId,
    avatarUrl: userId ? `/api/media/avatar/${userId}` : '',
    scratchteam: Boolean(userInfo?.scratchteam),
    authMode: 'scratch-auth',
    createdAt: Date.now(),
  });

  const ticket = crypto.randomBytes(16).toString('hex');
  exchangeTickets.set(ticket, {
    bearerSid,
    expiresAt: Date.now() + 2 * 60 * 1000,
  });

  const safeUser = escapeHtml(verified.username);
  res
    .status(200)
    .type('html')
    .send(
      `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>PureScratch Giriş Tamamlandı</title><meta http-equiv="refresh" content="1;url=/?sa=${encodeURIComponent(ticket)}"></head><body style="font-family:system-ui;background:#0c0e14;color:#f4f6fb;padding:48px;text-align:center"><h2>Hoş geldin, ${safeUser}</h2><p style="color:#b7bfd0">PureScratch hesabın doğrulandı, yönlendiriliyorsun...</p><p style="margin-top:20px"><a href="/?sa=${encodeURIComponent(ticket)}" style="color:#f43f5e;font-weight:600">Hemen Devam Et</a></p></body></html>`
    );
});

app.post('/api/auth/scratch-auth/exchange', (req, res) => {
  const ticket = typeof req.body?.ticket === 'string' ? req.body.ticket.trim() : '';
  if (!ticket || !/^[a-f0-9]{32}$/.test(ticket)) {
    res.status(400).json({ error: 'Geçersiz doğrulama bileti.' });
    return;
  }
  const entry = exchangeTickets.get(ticket);
  exchangeTickets.delete(ticket);
  if (!entry || Date.now() > entry.expiresAt) {
    res.status(401).json({ error: 'Doğrulama biletinin süresi doldu.' });
    return;
  }
  const session = sessions.get(entry.bearerSid);
  if (!session) {
    res.status(401).json({ error: 'Oturum bulunamadı.' });
    return;
  }
  res.json({
    token: entry.bearerSid,
    user: {
      username: session.username,
      id: session.userId,
      avatarUrl: session.avatarUrl,
      scratchteam: session.scratchteam,
      authMode: session.authMode,
    },
  });
});

app.post('/api/auth/scratch-auth/verify', async (req, res) => {
  const privateCode = typeof req.body?.privateCode === 'string' ? req.body.privateCode.trim() : '';
  if (!privateCode || !isValidAuthCode(privateCode)) {
    res.status(400).json({ error: 'Geçerli bir Scratch Auth doğrulama kodu girin.' });
    return;
  }
  const verified = await verifyScratchAuthPrivateCode(privateCode);
  if (!verified.valid || !verified.username) {
    res.status(401).json({ error: 'Doğrulama kodu geçersiz veya süresi dolmuş.' });
    return;
  }
  const userInfo = await fetchUserLive(verified.username);
  const userId = userInfo?.id ?? 0;
  const bearerSid = crypto.randomBytes(32).toString('hex');
  sessions.set(bearerSid, {
    username: verified.username,
    userId,
    avatarUrl: userId ? `/api/media/avatar/${userId}` : '',
    scratchteam: Boolean(userInfo?.scratchteam),
    authMode: 'scratch-auth',
    createdAt: Date.now(),
  });
  res.json({
    token: bearerSid,
    user: {
      username: verified.username,
      id: userId,
      avatarUrl: userId ? `/api/media/avatar/${userId}` : '',
      scratchteam: Boolean(userInfo?.scratchteam),
      authMode: 'scratch-auth',
    },
  });
});

// ---------------- AUTHENTICATION: Direct Scratch Login ----------------

async function fetchScratchCsrf(): Promise<{ csrfToken: string; rateLimited: boolean }> {
  try {
    const res = await fetch('https://scratch.mit.edu/csrf_token/', {
      headers: {
        'User-Agent': BROWSER_UA,
        Referer: 'https://scratch.mit.edu/',
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
    const cookies = getSetCookies(res.headers);
    const token = extractCookieValue(cookies, 'scratchcsrftoken');
    return { csrfToken: token ?? '', rateLimited: res.status === 429 };
  } catch {
    return { csrfToken: '', rateLimited: false };
  }
}

app.post('/api/auth/login', async (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: 'Kullanıcı adı ve şifre zorunludur.' });
    return;
  }
  if (!isValidScratchUsername(username)) {
    res.status(400).json({ error: 'Geçerli bir Scratch kullanıcı adı girin.' });
    return;
  }

  const csrf = await fetchScratchCsrf();
  if (csrf.rateLimited || !csrf.csrfToken) {
    res.status(429).json({
      error:
        'Scratch şu anda bu paylaşımlı bulut sunucusunun IP adresinden doğrudan şifreli girişi sınırlıyor (429). Hemen "Scratch Auth" sekmesinden şifresiz ve hız limitsiz giriş yapabilirsin.',
      code: 'RATE_LIMITED',
    });
    return;
  }

  try {
    const loginRes = await fetch('https://scratch.mit.edu/accounts/login/', {
      method: 'POST',
      headers: {
        'User-Agent': BROWSER_UA,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Referer: 'https://scratch.mit.edu/',
        Origin: 'https://scratch.mit.edu',
        'X-Requested-With': 'XMLHttpRequest',
        'X-CSRFToken': csrf.csrfToken,
        Cookie: `scratchcsrftoken=${csrf.csrfToken}; scratchlanguage=tr`,
      },
      body: JSON.stringify({ username, password, useMessages: true }),
    });

    const rawText = await loginRes.text();
    if (isScratchRateLimited(loginRes.status, rawText)) {
      res.status(429).json({
        error:
          'Scratch giriş sunucusu bu sunucu IP adresine geçici hız limiti uyguluyor. "Scratch Auth" ile anında giriş yapabilirsin.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const cookies = getSetCookies(loginRes.headers);
    const sessionIdCookie = extractCookieValue(cookies, 'scratchsessionsid');
    const newCsrf = extractCookieValue(cookies, 'scratchcsrftoken') || csrf.csrfToken;

    let parsed: unknown = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
    const arr = Array.isArray(parsed) ? parsed : [];
    const entry = (arr[0] ?? {}) as Record<string, unknown>;
    if (!loginRes.ok || !sessionIdCookie || !entry.success) {
      const msg =
        typeof entry.msg === 'string' && entry.msg
          ? entry.msg
          : 'Kullanıcı adı veya şifre doğrulanamadı.';
      res.status(401).json({ error: msg });
      return;
    }

    const xToken = typeof entry.token === 'string' ? entry.token : '';
    const resolvedUsername = typeof entry.username === 'string' ? entry.username : username;
    const userInfo = await fetchUserLive(resolvedUsername);
    const userId = userInfo?.id ?? Number(entry.id ?? 0);

    const bearerSid = crypto.randomBytes(32).toString('hex');
    sessions.set(bearerSid, {
      username: resolvedUsername,
      userId,
      avatarUrl: userId ? `/api/media/avatar/${userId}` : '',
      scratchteam: Boolean(userInfo?.scratchteam),
      authMode: 'scratch-direct',
      xToken,
      csrfToken: newCsrf,
      sessionCookie: sessionIdCookie,
      createdAt: Date.now(),
    });

    res.json({
      token: bearerSid,
      user: {
        username: resolvedUsername,
        id: userId,
        avatarUrl: userId ? `/api/media/avatar/${userId}` : '',
        scratchteam: Boolean(userInfo?.scratchteam),
        authMode: 'scratch-direct',
      },
    });
  } catch {
    res.status(502).json({ error: 'Scratch sunucusuna şu anda ulaşılamıyor.' });
  }
});

app.post('/api/auth/session-token', async (req, res) => {
  const rawSession = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  const cleanSession = rawSession.replace(/^scratchsessionsid=/i, '').replace(/^"|"$/g, '').trim();
  if (!cleanSession || cleanSession.length < 16 || /[\s;\r\n]/.test(cleanSession)) {
    res.status(400).json({ error: 'Geçerli bir oturum değeri girin.' });
    return;
  }

  const csrf = await fetchScratchCsrf();
  const csrfToken = csrf.csrfToken || 'a';
  try {
    const sessRes = await fetch('https://scratch.mit.edu/session/', {
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'application/json',
        Referer: 'https://scratch.mit.edu/',
        'X-Requested-With': 'XMLHttpRequest',
        'X-CSRFToken': csrfToken,
        Cookie: `scratchsessionsid="${cleanSession}"; scratchcsrftoken=${csrfToken}`,
      },
    });
    const text = await sessRes.text();
    if (isScratchRateLimited(sessRes.status, text)) {
      res.status(429).json({
        error: 'Scratch oturum doğrulama sunucusu şu anda hız limitinde (429).',
        code: 'RATE_LIMITED',
      });
      return;
    }
    const data = JSON.parse(text) as {
      user?: { id?: number; username?: string; token?: string; scratchteam?: boolean };
    };
    if (!data?.user?.username || !data?.user?.token) {
      res.status(401).json({ error: 'Oturum anahtarı geçerli değil veya süresi dolmuş.' });
      return;
    }
    const userId = Number(data.user.id ?? 0);
    const bearerSid = crypto.randomBytes(32).toString('hex');
    sessions.set(bearerSid, {
      username: data.user.username,
      userId,
      avatarUrl: userId ? `/api/media/avatar/${userId}` : '',
      scratchteam: Boolean(data.user.scratchteam),
      authMode: 'scratch-direct',
      xToken: data.user.token,
      csrfToken,
      sessionCookie: cleanSession,
      createdAt: Date.now(),
    });
    res.json({
      token: bearerSid,
      user: {
        username: data.user.username,
        id: userId,
        avatarUrl: userId ? `/api/media/avatar/${userId}` : '',
        scratchteam: Boolean(data.user.scratchteam),
        authMode: 'scratch-direct',
      },
    });
  } catch {
    res.status(502).json({ error: 'Scratch oturumu doğrulanamadı.' });
  }
});

app.get('/api/auth/me', (req, res) => {
  const found = getSessionFromRequest(req);
  if (!found) {
    res.status(401).json({ error: 'Oturum açık değil.' });
    return;
  }
  res.json({
    user: {
      username: found.session.username,
      id: found.session.userId,
      avatarUrl: found.session.avatarUrl,
      scratchteam: found.session.scratchteam,
      authMode: found.session.authMode,
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  const found = getSessionFromRequest(req);
  if (found) sessions.delete(found.sid);
  res.json({ ok: true });
});

// ---------------- PUBLIC LIVE DATA ROUTES (Coalesced + SWR Cached) ----------------

app.get('/api/featured', async (_req, res) => {
  const cacheKey = 'home:featured';
  const fresh = cache.getFresh<Record<string, unknown>>(cacheKey);
  if (fresh) {
    res.json(fresh);
    return;
  }

  const payload = await cache.coalesce(cacheKey, async () => {
    const [projectsRaw, creatorsRaw, directFeatured] = await Promise.all([
      Promise.all(REAL_FEATURED_PROJECT_IDS.map((id) => fetchProjectLive(id))),
      Promise.all(REAL_CREATOR_USERNAMES.map((u) => fetchUserLive(u))),
      fetchJsonSafe('https://api.scratch.mit.edu/proxy/featured', { timeoutMs: 3500 }),
    ]);

    let featuredProjects: ScratchProjectSummary[] = [];
    let trendingProjects: ScratchProjectSummary[] = [];
    let featuredStudios: ScratchStudioSummary[] = [];
    const creators = creatorsRaw.filter((c): c is ScratchUserProfile => c !== null);

    if (directFeatured.ok && directFeatured.data && typeof directFeatured.data === 'object') {
      const raw = directFeatured.data as Record<string, unknown>;
      const pickProjects = (key: string): ScratchProjectSummary[] => {
        const list = Array.isArray(raw[key]) ? (raw[key] as Record<string, unknown>[]) : [];
        return list
          .map((item) => normalizeProjectSummary(item, 'scratch'))
          .filter((p): p is ScratchProjectSummary => p !== null);
      };
      const pickStudios = (key: string): ScratchStudioSummary[] => {
        const list = Array.isArray(raw[key]) ? (raw[key] as Record<string, unknown>[]) : [];
        return list
          .map((item) => normalizeStudioSummary(item))
          .filter((s): s is ScratchStudioSummary => s !== null);
      };
      featuredProjects = pickProjects('community_featured_projects');
      trendingProjects = pickProjects('community_most_loved_projects');
      featuredStudios = pickStudios('community_featured_studios');
    }

    const livePool = projectsRaw.filter((p): p is ScratchProjectDetail => p !== null);
    if (featuredProjects.length === 0) {
      featuredProjects = livePool.slice(0, 12);
    }
    if (trendingProjects.length === 0) {
      trendingProjects = [...livePool].sort((a, b) => b.views - a.views).slice(0, 8);
    }

    const out = {
      featuredProjects,
      trendingProjects,
      featuredStudios,
      featuredCreators: creators,
      source: directFeatured.ok ? ('scratch' as const) : ('trampoline' as const),
    };
    cache.set(cacheKey, out, 10 * 60 * 1000, 24 * 60 * 60 * 1000);
    return out;
  });

  res.json(payload);
});

app.get('/api/news', async (_req, res) => {
  const cacheKey = 'home:news';
  const fresh = cache.getFresh<{ items: ScratchNewsItem[] }>(cacheKey);
  if (fresh) {
    res.json(fresh);
    return;
  }

  const direct = await fetchJsonSafe('https://api.scratch.mit.edu/news?limit=6', { timeoutMs: 3500 });
  if (direct.ok && Array.isArray(direct.data)) {
    const items = (direct.data as Record<string, unknown>[]).map((n) => ({
      id: Number(n.id ?? 0),
      headline: String(n.headline ?? ''),
      copy: String(n.copy ?? ''),
      url: String(n.url ?? 'https://scratch.mit.edu/discuss/'),
      image: typeof n.image === 'string' ? n.image : undefined,
      stamp: typeof n.stamp === 'string' ? n.stamp : undefined,
    }));
    const out = { items };
    cache.set(cacheKey, out, 20 * 60 * 1000, 24 * 60 * 60 * 1000);
    res.json(out);
    return;
  }

  const stale = cache.getStale<{ items: ScratchNewsItem[] }>(cacheKey);
  res.json(stale ?? { items: [], rateLimited: direct.rateLimited });
});

app.get('/api/explore/projects', async (req, res) => {
  const modeRaw = typeof req.query.mode === 'string' ? req.query.mode : 'trending';
  const mode = ['trending', 'popular', 'recent'].includes(modeRaw) ? modeRaw : 'trending';
  const q = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : '*';
  const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 24));

  const cacheKey = `explore:p:${mode}:${q}:${limit}`;
  const fresh = cache.getFresh<Record<string, unknown>>(cacheKey);
  if (fresh) {
    res.json(fresh);
    return;
  }

  const endpoint =
    q === '*'
      ? `https://api.scratch.mit.edu/explore/projects?limit=${limit}&offset=0&language=tr&mode=${mode}&q=*`
      : `https://api.scratch.mit.edu/search/projects?limit=${limit}&offset=0&language=tr&mode=${mode}&q=${encodeURIComponent(q)}`;

  const direct = await fetchJsonSafe(endpoint, { timeoutMs: 3500 });
  if (direct.ok && Array.isArray(direct.data) && direct.data.length > 0) {
    const items = (direct.data as Record<string, unknown>[])
      .map((item) => normalizeProjectSummary(item, 'scratch'))
      .filter((p): p is ScratchProjectSummary => p !== null);
    const payload = { items, source: 'scratch' as const };
    cache.set(cacheKey, payload, 5 * 60 * 1000, 60 * 60 * 1000);
    res.json(payload);
    return;
  }

  const fetched = await Promise.all(REAL_FEATURED_PROJECT_IDS.map((id) => fetchProjectLive(id)));
  let items = fetched.filter((p): p is ScratchProjectDetail => p !== null);
  if (q !== '*') {
    const lower = q.toLowerCase();
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(lower) ||
        p.author.toLowerCase().includes(lower) ||
        p.instructions.toLowerCase().includes(lower) ||
        p.description.toLowerCase().includes(lower)
    );
  }
  if (mode === 'popular') {
    items.sort((a, b) => b.loves - a.loves);
  } else if (mode === 'recent') {
    items.sort((a, b) => (b.modifiedAt ?? '').localeCompare(a.modifiedAt ?? ''));
  } else {
    items.sort((a, b) => b.views - a.views);
  }

  const payload = { items: items.slice(0, limit), source: 'trampoline' as const };
  cache.set(cacheKey, payload, 5 * 60 * 1000, 60 * 60 * 1000);
  res.json(payload);
});

app.get('/api/explore/studios', async (req, res) => {
  const modeRaw = typeof req.query.mode === 'string' ? req.query.mode : 'trending';
  const mode = ['trending', 'popular', 'recent'].includes(modeRaw) ? modeRaw : 'trending';
  const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 16));
  const cacheKey = `explore:s:${mode}:${limit}`;
  const fresh = cache.getFresh<{ items: ScratchStudioSummary[] }>(cacheKey);
  if (fresh) {
    res.json(fresh);
    return;
  }

  const direct = await fetchJsonSafe(
    `https://api.scratch.mit.edu/explore/studios?limit=${limit}&offset=0&language=tr&mode=${mode}&q=*`,
    { timeoutMs: 3500 }
  );
  if (direct.ok && Array.isArray(direct.data)) {
    const items = (direct.data as Record<string, unknown>[])
      .map((item) => normalizeStudioSummary(item))
      .filter((s): s is ScratchStudioSummary => s !== null);
    const out = { items };
    cache.set(cacheKey, out, 10 * 60 * 1000, 60 * 60 * 1000);
    res.json(out);
    return;
  }

  const stale = cache.getStale<{ items: ScratchStudioSummary[] }>(cacheKey);
  res.json(
    stale ?? {
      items: [],
      rateLimited: direct.rateLimited,
      error: 'Scratch stüdyo keşfet şu anda yoğunluk nedeniyle sınırlı. Stüdyo ID girerek doğrudan açabilirsin.',
    }
  );
});

app.get('/api/projects/:id', async (req, res) => {
  const { id } = req.params;
  if (!isValidScratchId(id)) {
    res.status(400).json({ error: 'Geçersiz proje ID.' });
    return;
  }
  const project = await fetchProjectLive(Number(id));
  if (!project) {
    res.status(404).json({ error: 'Proje bulunamadı.' });
    return;
  }
  res.json(project);
});

app.get('/api/projects/:id/comments', async (req, res) => {
  const { id } = req.params;
  const author = typeof req.query.author === 'string' ? req.query.author.trim() : '';
  if (!isValidScratchId(id)) {
    res.status(400).json({ error: 'Geçersiz proje ID.' });
    return;
  }

  let resolvedAuthor = author;
  if (!resolvedAuthor || !isValidScratchUsername(resolvedAuthor)) {
    const proj = await fetchProjectLive(Number(id));
    resolvedAuthor = proj?.author ?? '';
  }
  if (!resolvedAuthor) {
    res.json({ items: [] });
    return;
  }

  const cacheKey = `comments:p:${id}`;
  const fresh = cache.getFresh<{ items: ScratchComment[] }>(cacheKey);
  if (fresh) {
    res.json(fresh);
    return;
  }

  const direct = await fetchJsonSafe(
    `https://api.scratch.mit.edu/users/${encodeURIComponent(resolvedAuthor)}/projects/${id}/comments?limit=20&offset=0`,
    { timeoutMs: 4500 }
  );
  if (direct.ok && Array.isArray(direct.data)) {
    const items: ScratchComment[] = (direct.data as Record<string, unknown>[]).map((c) => {
      const a = (c.author ?? {}) as Record<string, unknown>;
      const authorId = Number(a.id ?? 0);
      return {
        id: String(c.id ?? ''),
        author: String(a.username ?? 'scratch'),
        authorId: authorId > 0 ? authorId : undefined,
        avatarUrl: authorId > 0 ? `/api/media/avatar/${authorId}` : '',
        content: String(c.content ?? ''),
        datetime: String(c.datetime_created ?? ''),
        parentId: typeof c.parent_id === 'number' ? String(c.parent_id) : null,
        replyCount: Number(c.reply_count ?? 0),
        replies: [],
      };
    });
    const out = { items };
    cache.set(cacheKey, out, 90 * 1000, 15 * 60 * 1000);
    res.json(out);
    return;
  }

  const stale = cache.getStale<{ items: ScratchComment[] }>(cacheKey);
  res.json(
    stale ?? {
      items: [],
      rateLimited: direct.rateLimited,
      error: direct.rateLimited
        ? 'Scratch yorum akışı şu anda bu sunucu için hız limitinde. Yorumları doğrudan Scratch üzerinden görüntüleyebilirsin.'
        : undefined,
    }
  );
});

app.get('/api/projects/:id/remixes', async (req, res) => {
  const { id } = req.params;
  if (!isValidScratchId(id)) {
    res.status(400).json({ error: 'Geçersiz proje ID.' });
    return;
  }
  const cacheKey = `remixes:${id}`;
  const fresh = cache.getFresh<{ items: ScratchProjectSummary[] }>(cacheKey);
  if (fresh) {
    res.json(fresh);
    return;
  }
  const direct = await fetchJsonSafe(`https://api.scratch.mit.edu/projects/${id}/remixes?limit=8`, {
    timeoutMs: 3500,
  });
  if (direct.ok && Array.isArray(direct.data)) {
    const items = (direct.data as Record<string, unknown>[])
      .map((item) => normalizeProjectSummary(item, 'scratch'))
      .filter((p): p is ScratchProjectSummary => p !== null);
    const out = { items };
    cache.set(cacheKey, out, 10 * 60 * 1000, 60 * 60 * 1000);
    res.json(out);
    return;
  }
  res.json(cache.getStale<{ items: ScratchProjectSummary[] }>(cacheKey) ?? { items: [] });
});

app.get('/api/users/:username', async (req, res) => {
  const { username } = req.params;
  if (!isValidScratchUsername(username)) {
    res.status(400).json({ error: 'Geçersiz kullanıcı adı.' });
    return;
  }
  const user = await fetchUserLive(username);
  if (!user) {
    res.status(404).json({ error: 'Scratch kullanıcısı bulunamadı.' });
    return;
  }
  res.json(user);
});

app.get('/api/users/:username/projects', async (req, res) => {
  const { username } = req.params;
  if (!isValidScratchUsername(username)) {
    res.status(400).json({ error: 'Geçersiz kullanıcı adı.' });
    return;
  }
  const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 16));
  const cacheKey = `uproj:${username.toLowerCase()}:${limit}`;
  const fresh = cache.getFresh<{ items: ScratchProjectSummary[]; source: string }>(cacheKey);
  if (fresh) {
    res.json(fresh);
    return;
  }

  const direct = await fetchJsonSafe(
    `https://api.scratch.mit.edu/users/${encodeURIComponent(username)}/projects?limit=${limit}&offset=0`,
    { timeoutMs: 3500 }
  );
  if (direct.ok && Array.isArray(direct.data)) {
    const items = (direct.data as Record<string, unknown>[])
      .map((item) => normalizeProjectSummary(item, 'scratch'))
      .filter((p): p is ScratchProjectSummary => p !== null);
    const out = { items, source: 'scratch' };
    cache.set(cacheKey, out, 5 * 60 * 1000, 60 * 60 * 1000);
    res.json(out);
    return;
  }

  const pool = await Promise.all(REAL_FEATURED_PROJECT_IDS.map((id) => fetchProjectLive(id)));
  const mine = pool.filter(
    (p): p is ScratchProjectDetail =>
      p !== null && p.author.toLowerCase() === username.toLowerCase()
  );
  res.json({ items: mine, source: 'trampoline', rateLimited: direct.rateLimited });
});

app.get('/api/users/:username/favorites', async (req, res) => {
  const { username } = req.params;
  if (!isValidScratchUsername(username)) {
    res.status(400).json({ error: 'Geçersiz kullanıcı adı.' });
    return;
  }
  const direct = await fetchJsonSafe(
    `https://api.scratch.mit.edu/users/${encodeURIComponent(username)}/favorites?limit=12`,
    { timeoutMs: 3500 }
  );
  if (direct.ok && Array.isArray(direct.data)) {
    const items = (direct.data as Record<string, unknown>[])
      .map((item) => normalizeProjectSummary(item, 'scratch'))
      .filter((p): p is ScratchProjectSummary => p !== null);
    res.json({ items });
    return;
  }
  res.json({ items: [], rateLimited: direct.rateLimited });
});

app.get('/api/users/:username/comments', async (req, res) => {
  const { username } = req.params;
  if (!isValidScratchUsername(username)) {
    res.status(400).json({ error: 'Geçersiz kullanıcı adı.' });
    return;
  }
  const page = Math.max(1, Number(req.query.page) || 1);
  const cacheKey = `comments:u:${username.toLowerCase()}:${page}`;
  const fresh = cache.getFresh<{ items: ScratchComment[] }>(cacheKey);
  if (fresh) {
    res.json(fresh);
    return;
  }

  if (cache.isCoolingDown('scratch.mit.edu')) {
    res.json(
      cache.getStale<{ items: ScratchComment[] }>(cacheKey) ?? {
        items: [],
        rateLimited: true,
        error: 'Scratch yorum sunucusu şu anda bu sunucu için hız limitinde.',
      }
    );
    return;
  }

  try {
    const upstream = await fetch(
      `https://scratch.mit.edu/site-api/comments/user/${encodeURIComponent(username)}/?page=${page}`,
      {
        headers: {
          'User-Agent': BROWSER_UA,
          Referer: `https://scratch.mit.edu/users/${username}/`,
        },
      }
    );
    const html = await upstream.text();
    if (isScratchRateLimited(upstream.status, html)) {
      cache.tripCooldown('scratch.mit.edu', 90_000);
      res.json(
        cache.getStale<{ items: ScratchComment[] }>(cacheKey) ?? {
          items: [],
          rateLimited: true,
          error: 'Scratch yorum sunucusu şu anda bu sunucu için hız limitinde.',
        }
      );
      return;
    }
    if (!upstream.ok) {
      res.json({ items: [] });
      return;
    }
    const items = parseSiteApiCommentsHtml(html);
    const out = { items };
    cache.set(cacheKey, out, 90 * 1000, 15 * 60 * 1000);
    res.json(out);
  } catch {
    res.json({ items: [] });
  }
});

app.get('/api/studios/:id', async (req, res) => {
  const { id } = req.params;
  if (!isValidScratchId(id)) {
    res.status(400).json({ error: 'Geçersiz stüdyo ID.' });
    return;
  }
  const cacheKey = `studio:${id}`;
  const fresh = cache.getFresh<ScratchStudioSummary>(cacheKey);
  if (fresh) {
    res.json(fresh);
    return;
  }
  const direct = await fetchJsonSafe(`https://api.scratch.mit.edu/studios/${id}`, {
    timeoutMs: 4000,
  });
  if (direct.ok && direct.data && typeof direct.data === 'object') {
    const studio = normalizeStudioSummary(direct.data as Record<string, unknown>);
    if (studio) {
      cache.set(cacheKey, studio, 10 * 60 * 1000, 60 * 60 * 1000);
      res.json(studio);
      return;
    }
  }
  const stale = cache.getStale<ScratchStudioSummary>(cacheKey);
  if (stale) {
    res.json(stale);
    return;
  }
  res.status(404).json({ error: 'Stüdyo şu anda yüklenemedi.' });
});

app.get('/api/studios/:id/projects', async (req, res) => {
  const { id } = req.params;
  if (!isValidScratchId(id)) {
    res.status(400).json({ error: 'Geçersiz stüdyo ID.' });
    return;
  }
  const direct = await fetchJsonSafe(`https://api.scratch.mit.edu/studios/${id}/projects?limit=24`, {
    timeoutMs: 4000,
  });
  if (direct.ok && Array.isArray(direct.data)) {
    const items = (direct.data as Record<string, unknown>[])
      .map((item) => normalizeProjectSummary(item, 'scratch'))
      .filter((p): p is ScratchProjectSummary => p !== null);
    res.json({ items });
    return;
  }
  res.json({ items: [] });
});

// ---------------- AUTHENTICATED REAL SCRATCH MUTATIONS ----------------

app.post('/api/projects/:id/love', requireDirectScratchAuth, async (req, res) => {
  const { id } = req.params;
  if (!isValidScratchId(id)) {
    res.status(400).json({ error: 'Geçersiz proje ID.' });
    return;
  }
  const s = (req as Request & { scratchSession: StoredSession }).scratchSession;
  try {
    const upstream = await fetch(
      `https://api.scratch.mit.edu/proxy/projects/${id}/loves/user/${encodeURIComponent(s.username)}`,
      {
        method: 'POST',
        headers: {
          'User-Agent': BROWSER_UA,
          'X-Token': s.xToken!,
          'X-CSRFToken': s.csrfToken ?? '',
          Referer: `https://scratch.mit.edu/projects/${id}/`,
          Origin: 'https://scratch.mit.edu',
        },
      }
    );
    const text = await upstream.text();
    if (!upstream.ok || isScratchRateLimited(upstream.status, text)) {
      res.status(upstream.status || 502).json({ error: 'Beğeni Scratch sunucusuna iletilemedi.' });
      return;
    }
    cache.delete(`project:${id}`);
    res.json({ ok: true, userLoved: true });
  } catch {
    res.status(502).json({ error: 'Scratch sunucusuna bağlanılamadı.' });
  }
});

app.delete('/api/projects/:id/love', requireDirectScratchAuth, async (req, res) => {
  const { id } = req.params;
  if (!isValidScratchId(id)) {
    res.status(400).json({ error: 'Geçersiz proje ID.' });
    return;
  }
  const s = (req as Request & { scratchSession: StoredSession }).scratchSession;
  try {
    const upstream = await fetch(
      `https://api.scratch.mit.edu/proxy/projects/${id}/loves/user/${encodeURIComponent(s.username)}`,
      {
        method: 'DELETE',
        headers: {
          'User-Agent': BROWSER_UA,
          'X-Token': s.xToken!,
          'X-CSRFToken': s.csrfToken ?? '',
          Referer: `https://scratch.mit.edu/projects/${id}/`,
          Origin: 'https://scratch.mit.edu',
        },
      }
    );
    const text = await upstream.text();
    if (!upstream.ok || isScratchRateLimited(upstream.status, text)) {
      res.status(upstream.status || 502).json({ error: 'Beğeni kaldırılamadı.' });
      return;
    }
    cache.delete(`project:${id}`);
    res.json({ ok: true, userLoved: false });
  } catch {
    res.status(502).json({ error: 'Scratch sunucusuna bağlanılamadı.' });
  }
});

app.post('/api/projects/:id/favorite', requireDirectScratchAuth, async (req, res) => {
  const { id } = req.params;
  if (!isValidScratchId(id)) {
    res.status(400).json({ error: 'Geçersiz proje ID.' });
    return;
  }
  const s = (req as Request & { scratchSession: StoredSession }).scratchSession;
  try {
    const upstream = await fetch(
      `https://api.scratch.mit.edu/proxy/projects/${id}/favorites/user/${encodeURIComponent(s.username)}`,
      {
        method: 'POST',
        headers: {
          'User-Agent': BROWSER_UA,
          'X-Token': s.xToken!,
          'X-CSRFToken': s.csrfToken ?? '',
          Referer: `https://scratch.mit.edu/projects/${id}/`,
          Origin: 'https://scratch.mit.edu',
        },
      }
    );
    const text = await upstream.text();
    if (!upstream.ok || isScratchRateLimited(upstream.status, text)) {
      res.status(upstream.status || 502).json({ error: 'Favori eklenemedi.' });
      return;
    }
    cache.delete(`project:${id}`);
    res.json({ ok: true, userFavorited: true });
  } catch {
    res.status(502).json({ error: 'Scratch sunucusuna bağlanılamadı.' });
  }
});

app.delete('/api/projects/:id/favorite', requireDirectScratchAuth, async (req, res) => {
  const { id } = req.params;
  if (!isValidScratchId(id)) {
    res.status(400).json({ error: 'Geçersiz proje ID.' });
    return;
  }
  const s = (req as Request & { scratchSession: StoredSession }).scratchSession;
  try {
    const upstream = await fetch(
      `https://api.scratch.mit.edu/proxy/projects/${id}/favorites/user/${encodeURIComponent(s.username)}`,
      {
        method: 'DELETE',
        headers: {
          'User-Agent': BROWSER_UA,
          'X-Token': s.xToken!,
          'X-CSRFToken': s.csrfToken ?? '',
          Referer: `https://scratch.mit.edu/projects/${id}/`,
          Origin: 'https://scratch.mit.edu',
        },
      }
    );
    const text = await upstream.text();
    if (!upstream.ok || isScratchRateLimited(upstream.status, text)) {
      res.status(upstream.status || 502).json({ error: 'Favori kaldırılamadı.' });
      return;
    }
    cache.delete(`project:${id}`);
    res.json({ ok: true, userFavorited: false });
  } catch {
    res.status(502).json({ error: 'Scratch sunucusuna bağlanılamadı.' });
  }
});

app.post('/api/users/:username/follow', requireDirectScratchAuth, async (req, res) => {
  const { username } = req.params;
  if (!isValidScratchUsername(username)) {
    res.status(400).json({ error: 'Geçersiz kullanıcı adı.' });
    return;
  }
  const s = (req as Request & { scratchSession: StoredSession }).scratchSession;
  try {
    const upstream = await fetch(
      `https://scratch.mit.edu/site-api/users/followers/${encodeURIComponent(username)}/add/?usernames=${encodeURIComponent(s.username)}`,
      {
        method: 'PUT',
        headers: {
          'User-Agent': BROWSER_UA,
          'X-CSRFToken': s.csrfToken ?? '',
          'X-Requested-With': 'XMLHttpRequest',
          Referer: `https://scratch.mit.edu/users/${username}/`,
          Origin: 'https://scratch.mit.edu',
          Cookie: `scratchsessionsid="${s.sessionCookie}"; scratchcsrftoken=${s.csrfToken}`,
        },
      }
    );
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: 'Takip isteği Scratch tarafından kabul edilmedi.' });
      return;
    }
    res.json({ ok: true, following: true });
  } catch {
    res.status(502).json({ error: 'Scratch sunucusuna bağlanılamadı.' });
  }
});

app.delete('/api/users/:username/follow', requireDirectScratchAuth, async (req, res) => {
  const { username } = req.params;
  if (!isValidScratchUsername(username)) {
    res.status(400).json({ error: 'Geçersiz kullanıcı adı.' });
    return;
  }
  const s = (req as Request & { scratchSession: StoredSession }).scratchSession;
  try {
    const upstream = await fetch(
      `https://scratch.mit.edu/site-api/users/followers/${encodeURIComponent(username)}/remove/?usernames=${encodeURIComponent(s.username)}`,
      {
        method: 'PUT',
        headers: {
          'User-Agent': BROWSER_UA,
          'X-CSRFToken': s.csrfToken ?? '',
          'X-Requested-With': 'XMLHttpRequest',
          Referer: `https://scratch.mit.edu/users/${username}/`,
          Origin: 'https://scratch.mit.edu',
          Cookie: `scratchsessionsid="${s.sessionCookie}"; scratchcsrftoken=${s.csrfToken}`,
        },
      }
    );
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: 'Takipten çıkma isteği kabul edilmedi.' });
      return;
    }
    res.json({ ok: true, following: false });
  } catch {
    res.status(502).json({ error: 'Scratch sunucusuna bağlanılamadı.' });
  }
});

app.post('/api/projects/:id/comments', requireDirectScratchAuth, async (req, res) => {
  const { id } = req.params;
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const parentId = req.body?.parentId ? String(req.body.parentId) : '';
  if (!isValidScratchId(id)) {
    res.status(400).json({ error: 'Geçersiz proje ID.' });
    return;
  }
  if (!content || content.length > 500) {
    res.status(400).json({ error: 'Yorum 1 ile 500 karakter arasında olmalıdır.' });
    return;
  }
  const s = (req as Request & { scratchSession: StoredSession }).scratchSession;
  try {
    const upstream = await fetch(`https://api.scratch.mit.edu/proxy/comments/project/${id}`, {
      method: 'POST',
      headers: {
        'User-Agent': BROWSER_UA,
        'Content-Type': 'application/json',
        'X-Token': s.xToken!,
        'X-CSRFToken': s.csrfToken ?? '',
        Referer: `https://scratch.mit.edu/projects/${id}/`,
        Origin: 'https://scratch.mit.edu',
      },
      body: JSON.stringify({ content, parent_id: parentId, commentee_id: '' }),
    });
    const text = await upstream.text();
    if (!upstream.ok || isScratchRateLimited(upstream.status, text)) {
      res.status(upstream.status || 502).json({ error: 'Yorum Scratch sunucusuna gönderilemedi.' });
      return;
    }
    cache.delete(`comments:p:${id}`);
    res.json({ ok: true });
  } catch {
    res.status(502).json({ error: 'Scratch sunucusuna bağlanılamadı.' });
  }
});

app.post('/api/users/:username/comments', requireDirectScratchAuth, async (req, res) => {
  const { username } = req.params;
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const parentId = req.body?.parentId ? String(req.body.parentId) : '';
  if (!isValidScratchUsername(username)) {
    res.status(400).json({ error: 'Geçersiz kullanıcı adı.' });
    return;
  }
  if (!content || content.length > 500) {
    res.status(400).json({ error: 'Yorum 1 ile 500 karakter arasında olmalıdır.' });
    return;
  }
  const s = (req as Request & { scratchSession: StoredSession }).scratchSession;
  try {
    const upstream = await fetch(
      `https://scratch.mit.edu/site-api/comments/user/${encodeURIComponent(username)}/add/`,
      {
        method: 'POST',
        headers: {
          'User-Agent': BROWSER_UA,
          'Content-Type': 'application/json',
          'X-CSRFToken': s.csrfToken ?? '',
          'X-Requested-With': 'XMLHttpRequest',
          Referer: `https://scratch.mit.edu/users/${username}/`,
          Origin: 'https://scratch.mit.edu',
          Cookie: `scratchsessionsid="${s.sessionCookie}"; scratchcsrftoken=${s.csrfToken}`,
        },
        body: JSON.stringify({ content, parent_id: parentId, commentee_id: '' }),
      }
    );
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: 'Profil yorumu gönderilemedi.' });
      return;
    }
    cache.delete(`comments:u:${username.toLowerCase()}:1`);
    res.json({ ok: true });
  } catch {
    res.status(502).json({ error: 'Scratch sunucusuna bağlanılamadı.' });
  }
});

app.get('/api/messages', requireAuth, async (req, res) => {
  const s = (req as Request & { scratchSession: StoredSession }).scratchSession;
  if (s.authMode !== 'scratch-direct' || !s.xToken) {
    res.json({
      items: [],
      rateLimited: false,
      error:
        'Mesaj kutusunu doğrudan burada okumak için kullanıcı adı & şifre ile Scratch oturumu açabilir veya Scratch mesaj kutunu tek tıkla açabilirsin.',
    });
    return;
  }
  const direct = await fetchJsonSafe(
    `https://api.scratch.mit.edu/users/${encodeURIComponent(s.username)}/messages?limit=30&offset=0`,
    {
      timeoutMs: 6000,
      skipCooldown: true,
      init: {
        headers: {
          'X-Token': s.xToken,
          Referer: 'https://scratch.mit.edu/messages/',
        },
      },
    }
  );
  if (direct.ok && Array.isArray(direct.data)) {
    const items = (direct.data as Record<string, unknown>[]).map((m) => ({
      id: Number(m.id ?? 0),
      type: String(m.type ?? ''),
      actorUsername: String(m.actor_username ?? ''),
      datetimeCreated: String(m.datetime_created ?? ''),
      projectId: typeof m.project_id === 'number' ? m.project_id : undefined,
      projectTitle: typeof m.project_title === 'string' ? m.project_title : undefined,
      studioId: typeof m.gallery_id === 'number' ? m.gallery_id : undefined,
      studioTitle: typeof m.title === 'string' ? m.title : undefined,
      commentFragment: typeof m.comment_fragment === 'string' ? m.comment_fragment : undefined,
      commentObjTitle: typeof m.comment_obj_title === 'string' ? m.comment_obj_title : undefined,
      commentObjId: typeof m.comment_obj_id === 'number' ? m.comment_obj_id : undefined,
      commentType: typeof m.comment_type === 'number' ? m.comment_type : undefined,
    }));
    res.json({ items });
    return;
  }
  res.json({
    items: [],
    rateLimited: direct.rateLimited,
    error: 'Mesajlar Scratch sunucusundan şu anda alınamıyor.',
  });
});

app.get('/api/messages/count', requireAuth, async (req, res) => {
  const s = (req as Request & { scratchSession: StoredSession }).scratchSession;
  if (s.authMode !== 'scratch-direct') {
    res.json({ count: 0 });
    return;
  }
  const direct = await fetchJsonSafe(
    `https://api.scratch.mit.edu/users/${encodeURIComponent(s.username)}/messages/count`,
    { timeoutMs: 4000, skipCooldown: true }
  );
  if (direct.ok && direct.data && typeof direct.data === 'object') {
    const count = Number((direct.data as Record<string, unknown>).count ?? 0);
    res.json({ count: Number.isFinite(count) ? count : 0 });
    return;
  }
  res.json({ count: 0 });
});

// ---------------- VITE MIDDLEWARE / STATIC ----------------

async function start(): Promise<void> {
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PureScratch server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
