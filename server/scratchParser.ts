import type {
  ScratchComment,
  ScratchProjectDetail,
  ScratchProjectSummary,
  ScratchStudioSummary,
  ScratchUserProfile,
} from '../src/types/scratch';

export function isScratchRateLimited(status: number, bodyText: string): boolean {
  if (status === 429) return true;
  if (!bodyText) return false;
  const trimmed = bodyText.trim();
  if (trimmed.startsWith('{') && trimmed.includes('Too many requests')) {
    try {
      const parsed = JSON.parse(trimmed) as { response?: string };
      if (parsed.response && parsed.response.toLowerCase().includes('too many requests')) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export function extractCookieValue(setCookieHeaders: string[], name: string): string | null {
  for (const header of setCookieHeaders) {
    const parts = header.split(';');
    const first = parts[0]?.trim() ?? '';
    const eqIdx = first.indexOf('=');
    if (eqIdx === -1) continue;
    const key = first.slice(0, eqIdx).trim();
    const value = first.slice(eqIdx + 1).trim();
    if (key === name && value && value !== '""') {
      return value.replace(/^"|"$/g, '');
    }
  }
  return null;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, '')
  ).trim();
}

export function parseSiteApiCommentsHtml(html: string): ScratchComment[] {
  const topLevel: ScratchComment[] = [];
  const threadBlocks = html.split(/<li\s+class=["']top-level-reply["'][^>]*>/i).slice(1);

  for (const block of threadBlocks) {
    const commentChunks = block.split(/<div\s+id=["']comments-(\d+)["'][^>]*class=["'][^"']*comment\b[^"']*["'][^>]*>/i);
    if (commentChunks.length < 3) continue;

    let parent: ScratchComment | null = null;
    for (let i = 1; i < commentChunks.length; i += 2) {
      const id = commentChunks[i] ?? '';
      const chunk = commentChunks[i + 1] ?? '';

      const userMatch = chunk.match(/data-comment-user=["']([a-zA-Z0-9_-]{1,25})["']/i)
        || chunk.match(/href=["']\/users\/([a-zA-Z0-9_-]{1,25})\/?["']/i);
      const author = userMatch?.[1] ?? 'Scratch Kullanıcısı';

      const avatarMatch = chunk.match(/<img[^>]+src=["']([^"']+)["']/i);
      let avatarUrl = avatarMatch?.[1] ?? '';
      if (avatarUrl.startsWith('//')) {
        avatarUrl = `https:${avatarUrl}`;
      }
      const idFromAvatar = avatarUrl.match(/\/user\/(\d+)_/);
      const authorId = idFromAvatar ? Number(idFromAvatar[1]) : undefined;

      const contentMatch = chunk.match(/<div\s+class=["']content["'][^>]*>([\s\S]*?)<\/div>/i);
      const content = contentMatch ? stripTags(contentMatch[1]) : '';

      const timeMatch = chunk.match(/<span\s+class=["']time["'][^>]*title=["']([^"']+)["'][^>]*>/i)
        || chunk.match(/<span\s+class=["']time["'][^>]*>([\s\S]*?)<\/span>/i);
      const datetime = timeMatch ? stripTags(timeMatch[1]) : '';

      const parsed: ScratchComment = {
        id,
        author,
        authorId,
        avatarUrl: authorId ? `/api/media/avatar/${authorId}` : '',
        content,
        datetime,
        parentId: parent ? parent.id : null,
        replies: [],
      };

      if (!parent) {
        parent = parsed;
        topLevel.push(parent);
      } else {
        parent.replies.push(parsed);
      }
    }
  }

  return topLevel;
}

export function normalizeProjectSummary(
  raw: Record<string, unknown>,
  source: 'scratch' | 'trampoline'
): ScratchProjectSummary | null {
  const id = Number(raw.id);
  if (!Number.isFinite(id) || id <= 0) return null;

  const authorObj = (raw.author ?? {}) as Record<string, unknown>;
  const stats = (raw.stats ?? {}) as Record<string, unknown>;
  const history = (raw.history ?? {}) as Record<string, unknown>;
  const authorId = Number(authorObj.id ?? raw.author_id);

  return {
    id,
    title: String(raw.title ?? `Proje #${id}`),
    author: String(authorObj.username ?? raw.creator ?? 'scratch'),
    authorId: Number.isFinite(authorId) && authorId > 0 ? authorId : undefined,
    authorAvatar: Number.isFinite(authorId) && authorId > 0 ? `/api/media/avatar/${authorId}` : undefined,
    thumbnail: `/api/media/thumbnail/${id}`,
    views: Number(stats.views ?? raw.views ?? 0),
    loves: Number(stats.loves ?? raw.loves ?? 0),
    favorites: Number(stats.favorites ?? raw.favorites ?? 0),
    remixes: Number(stats.remixes ?? raw.remixes ?? 0),
    sharedAt: typeof history.shared === 'string' ? history.shared : undefined,
    modifiedAt: typeof history.modified === 'string' ? history.modified : undefined,
    source,
  };
}

export function normalizeProjectDetail(
  raw: Record<string, unknown>,
  source: 'scratch' | 'trampoline'
): ScratchProjectDetail | null {
  const base = normalizeProjectSummary(raw, source);
  if (!base) return null;

  const authorObj = (raw.author ?? {}) as Record<string, unknown>;
  const authorHistory = (authorObj.history ?? {}) as Record<string, unknown>;
  const history = (raw.history ?? {}) as Record<string, unknown>;
  const remix = (raw.remix ?? {}) as Record<string, unknown>;

  return {
    ...base,
    instructions: String(raw.instructions ?? ''),
    description: String(raw.description ?? ''),
    commentsAllowed: Boolean(raw.comments_allowed ?? true),
    isPublished: Boolean(raw.is_published ?? true),
    createdAt: typeof history.created === 'string' ? history.created : undefined,
    remixParent: typeof remix.parent === 'number' ? remix.parent : null,
    remixRoot: typeof remix.root === 'number' ? remix.root : null,
    authorJoined: typeof authorHistory.joined === 'string' ? authorHistory.joined : undefined,
    authorScratchTeam: Boolean(authorObj.scratchteam),
  };
}

export function normalizeUserProfile(
  raw: Record<string, unknown>,
  source: 'scratch' | 'trampoline'
): ScratchUserProfile | null {
  const id = Number(raw.id);
  const username = typeof raw.username === 'string' ? raw.username : '';
  if (!Number.isFinite(id) || id <= 0 || !username) return null;

  const history = (raw.history ?? {}) as Record<string, unknown>;
  const profile = (raw.profile ?? {}) as Record<string, unknown>;

  return {
    id,
    username,
    scratchteam: Boolean(raw.scratchteam),
    joined: typeof history.joined === 'string' ? history.joined : '',
    country: typeof profile.country === 'string' ? profile.country : '',
    bio: typeof profile.bio === 'string' ? profile.bio : '',
    status: typeof profile.status === 'string' ? profile.status : '',
    avatarUrl: `/api/media/avatar/${id}`,
    source,
  };
}

export function normalizeStudioSummary(raw: Record<string, unknown>): ScratchStudioSummary | null {
  const id = Number(raw.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  const stats = (raw.stats ?? {}) as Record<string, unknown>;
  const history = (raw.history ?? {}) as Record<string, unknown>;

  return {
    id,
    title: String(raw.title ?? `Stüdyo #${id}`),
    description: typeof raw.description === 'string' ? raw.description : undefined,
    thumbnail: `https://uploads.scratch.mit.edu/get_image/gallery/${id}_280x216.png`,
    projectCount: typeof stats.projects === 'number' ? stats.projects : undefined,
    followerCount: typeof stats.followers === 'number' ? stats.followers : undefined,
    commentCount: typeof stats.comments === 'number' ? stats.comments : undefined,
    host: typeof raw.host === 'number' ? raw.host : undefined,
    openToAll: typeof raw.open_to_all === 'boolean' ? raw.open_to_all : undefined,
    createdAt: typeof history.created === 'string' ? history.created : undefined,
    modifiedAt: typeof history.modified === 'string' ? history.modified : undefined,
  };
}
