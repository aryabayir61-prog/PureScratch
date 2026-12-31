import type {
  AuthUser,
  FeaturedPayload,
  ScratchComment,
  ScratchMessageItem,
  ScratchNewsItem,
  ScratchProjectDetail,
  ScratchProjectSummary,
  ScratchStudioSummary,
  ScratchUserProfile,
} from '../types/scratch';

export class ApiError extends Error {
  status: number;
  code?: string;
  rateLimited: boolean;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.rateLimited = status === 429 || code === 'RATE_LIMITED';
  }
}

interface ClientCacheEntry {
  data: unknown;
  expiresAt: number;
}

const clientCache = new Map<string, ClientCacheEntry>();

function invalidateClientCachePrefix(prefix: string): void {
  for (const key of clientCache.keys()) {
    if (key.startsWith(prefix)) {
      clientCache.delete(key);
    }
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
    cacheTtlMs?: number;
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const cacheTtl = method === 'GET' && !options.token ? options.cacheTtlMs ?? 0 : 0;

  if (cacheTtl > 0) {
    const cached = clientCache.get(path);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data as T;
    }
  }

  const headers: Record<string, string> = {
    'X-Requested-With': 'PureScratch',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(path, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({} as Record<string, unknown>));
  if (!res.ok) {
    const errMsg =
      typeof (data as { error?: string }).error === 'string'
        ? (data as { error: string }).error
        : 'İstek tamamlanamadı.';
    const code =
      typeof (data as { code?: string }).code === 'string'
        ? (data as { code: string }).code
        : undefined;
    throw new ApiError(errMsg, res.status, code);
  }

  if (cacheTtl > 0) {
    clientCache.set(path, { data, expiresAt: Date.now() + cacheTtl });
  }
  return data as T;
}

export const scratchApi = {
  getFeatured: () => apiRequest<FeaturedPayload>('/api/featured', { cacheTtlMs: 3 * 60 * 1000 }),
  getNews: () =>
    apiRequest<{ items: ScratchNewsItem[]; rateLimited?: boolean; error?: string }>('/api/news', {
      cacheTtlMs: 5 * 60 * 1000,
    }),
  exploreProjects: (mode: string, q: string, limit = 24) =>
    apiRequest<{ items: ScratchProjectSummary[]; source: 'scratch' | 'trampoline' }>(
      `/api/explore/projects?mode=${encodeURIComponent(mode)}&q=${encodeURIComponent(q)}&limit=${limit}`,
      { cacheTtlMs: 2 * 60 * 1000 }
    ),
  exploreStudios: (mode: string, limit = 16) =>
    apiRequest<{ items: ScratchStudioSummary[]; rateLimited?: boolean; error?: string }>(
      `/api/explore/studios?mode=${encodeURIComponent(mode)}&limit=${limit}`,
      { cacheTtlMs: 3 * 60 * 1000 }
    ),
  getProject: (id: number) =>
    apiRequest<ScratchProjectDetail>(`/api/projects/${id}`, { cacheTtlMs: 2 * 60 * 1000 }),
  getProjectComments: (id: number, author: string) =>
    apiRequest<{ items: ScratchComment[]; rateLimited?: boolean; error?: string }>(
      `/api/projects/${id}/comments?author=${encodeURIComponent(author)}`,
      { cacheTtlMs: 45 * 1000 }
    ),
  getProjectRemixes: (id: number) =>
    apiRequest<{ items: ScratchProjectSummary[] }>(`/api/projects/${id}/remixes`, {
      cacheTtlMs: 3 * 60 * 1000,
    }),
  getUser: (username: string) =>
    apiRequest<ScratchUserProfile>(`/api/users/${encodeURIComponent(username)}`, {
      cacheTtlMs: 2 * 60 * 1000,
    }),
  getUserProjects: (username: string) =>
    apiRequest<{ items: ScratchProjectSummary[]; source: string; rateLimited?: boolean; notice?: string }>(
      `/api/users/${encodeURIComponent(username)}/projects?limit=16`,
      { cacheTtlMs: 2 * 60 * 1000 }
    ),
  getUserFavorites: (username: string) =>
    apiRequest<{ items: ScratchProjectSummary[]; rateLimited?: boolean }>(
      `/api/users/${encodeURIComponent(username)}/favorites`,
      { cacheTtlMs: 2 * 60 * 1000 }
    ),
  getUserComments: (username: string, page = 1) =>
    apiRequest<{ items: ScratchComment[]; rateLimited?: boolean; error?: string }>(
      `/api/users/${encodeURIComponent(username)}/comments?page=${page}`,
      { cacheTtlMs: 45 * 1000 }
    ),
  getStudio: (id: number) =>
    apiRequest<ScratchStudioSummary>(`/api/studios/${id}`, { cacheTtlMs: 3 * 60 * 1000 }),
  getStudioProjects: (id: number) =>
    apiRequest<{ items: ScratchProjectSummary[] }>(`/api/studios/${id}/projects`, {
      cacheTtlMs: 2 * 60 * 1000,
    }),

  // Passwordless Scratch Auth (zero rate limits, zero sessionid!)
  getScratchAuthUrl: (origin: string) =>
    apiRequest<{ authUrl: string; callbackUrl: string }>(
      `/api/auth/scratch-auth/url?origin=${encodeURIComponent(origin)}`
    ),
  verifyScratchAuthCode: async (privateCode: string): Promise<AuthUser> => {
    const res = await apiRequest<{ token: string; user: Omit<AuthUser, 'token'> }>(
      '/api/auth/scratch-auth/verify',
      {
        method: 'POST',
        body: { privateCode },
      }
    );
    return { ...res.user, token: res.token };
  },
  exchangeScratchAuthTicket: async (ticket: string): Promise<AuthUser> => {
    const res = await apiRequest<{ token: string; user: Omit<AuthUser, 'token'> }>(
      '/api/auth/scratch-auth/exchange',
      {
        method: 'POST',
        body: { ticket },
      }
    );
    return { ...res.user, token: res.token };
  },

  // Direct Scratch Login (username + password straight to scratch.mit.edu)
  login: async (username: string, password: string): Promise<AuthUser> => {
    const res = await apiRequest<{ token: string; user: Omit<AuthUser, 'token'> }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: { username, password },
      }
    );
    return { ...res.user, token: res.token };
  },
  loginWithSessionToken: async (sessionId: string): Promise<AuthUser> => {
    const res = await apiRequest<{ token: string; user: Omit<AuthUser, 'token'> }>(
      '/api/auth/session-token',
      {
        method: 'POST',
        body: { sessionId },
      }
    );
    return { ...res.user, token: res.token };
  },
  logout: (token: string) =>
    apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST', token }),

  // Authenticated direct Scratch POST/DELETE actions
  setProjectLove: async (id: number, love: boolean, token: string) => {
    const res = await apiRequest<{ ok: boolean; userLoved: boolean }>(`/api/projects/${id}/love`, {
      method: love ? 'POST' : 'DELETE',
      token,
    });
    invalidateClientCachePrefix(`/api/projects/${id}`);
    return res;
  },
  setProjectFavorite: async (id: number, fav: boolean, token: string) => {
    const res = await apiRequest<{ ok: boolean; userFavorited: boolean }>(
      `/api/projects/${id}/favorite`,
      {
        method: fav ? 'POST' : 'DELETE',
        token,
      }
    );
    invalidateClientCachePrefix(`/api/projects/${id}`);
    return res;
  },
  setFollowUser: (username: string, follow: boolean, token: string) =>
    apiRequest<{ ok: boolean; following: boolean }>(
      `/api/users/${encodeURIComponent(username)}/follow`,
      {
        method: follow ? 'POST' : 'DELETE',
        token,
      }
    ),
  postProjectComment: async (id: number, content: string, token: string, parentId?: string) => {
    const res = await apiRequest<{ ok: boolean }>(`/api/projects/${id}/comments`, {
      method: 'POST',
      token,
      body: { content, parentId },
    });
    invalidateClientCachePrefix(`/api/projects/${id}/comments`);
    return res;
  },
  postUserComment: async (username: string, content: string, token: string, parentId?: string) => {
    const res = await apiRequest<{ ok: boolean }>(
      `/api/users/${encodeURIComponent(username)}/comments`,
      {
        method: 'POST',
        token,
        body: { content, parentId },
      }
    );
    invalidateClientCachePrefix(`/api/users/${encodeURIComponent(username)}/comments`);
    return res;
  },
  getMessages: (token: string) =>
    apiRequest<{ items: ScratchMessageItem[]; rateLimited?: boolean; error?: string }>(
      '/api/messages',
      { token }
    ),
  getMessagesCount: (token: string) =>
    apiRequest<{ count: number }>('/api/messages/count', { token }),
};
