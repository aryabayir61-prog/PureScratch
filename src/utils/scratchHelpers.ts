export function isValidScratchId(raw: string | number): boolean {
  const s = String(raw).trim();
  return /^\d{1,12}$/.test(s) && Number(s) > 0;
}

export function isValidScratchUsername(raw: string): boolean {
  const s = raw.trim();
  return /^[a-zA-Z0-9_-]{1,25}$/.test(s);
}

export function safeExternalUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatCompactNumber(num: number): string {
  if (!Number.isFinite(num) || num < 0) return '0';
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')}M`;
  }
  if (num >= 10_000) {
    return `${(num / 1_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} bin`;
  }
  return num.toLocaleString('tr-TR');
}

export function formatDateTr(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelativeTr(iso?: string, nowMs = Date.now()): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffSec = Math.max(0, Math.floor((nowMs - d.getTime()) / 1000));
  if (diffSec < 60) return 'Az önce';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} dk önce`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} sa önce`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} gün önce`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} ay önce`;
  const years = Math.floor(months / 12);
  return `${years} yıl önce`;
}

export type CommentToken =
  | { type: 'text'; value: string }
  | { type: 'mention'; username: string }
  | { type: 'projectLink'; id: number; label: string };

export function parseCommentTokens(text: string): CommentToken[] {
  if (!text) return [];
  const pattern = /(@[a-zA-Z0-9_-]{1,25}|https?:\/\/scratch\.mit\.edu\/projects\/(\d{1,12})\/?)/g;
  const tokens: CommentToken[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, start) });
    }
    const full = match[0];
    if (full.startsWith('@')) {
      tokens.push({ type: 'mention', username: full.slice(1) });
    } else if (match[2] && isValidScratchId(match[2])) {
      tokens.push({
        type: 'projectLink',
        id: Number(match[2]),
        label: `scratch.mit.edu/projects/${match[2]}`,
      });
    } else {
      tokens.push({ type: 'text', value: full });
    }
    lastIndex = start + full.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return tokens;
}

export type SearchClassification =
  | { kind: 'project'; id: number }
  | { kind: 'studio'; id: number }
  | { kind: 'user'; username: string }
  | { kind: 'query'; query: string };

export function classifySearchQuery(input: string): SearchClassification {
  const trimmed = input.trim();
  if (!trimmed) return { kind: 'query', query: '' };

  const projectUrlMatch = trimmed.match(/scratch\.mit\.edu\/projects\/(\d{1,12})/i);
  if (projectUrlMatch && isValidScratchId(projectUrlMatch[1])) {
    return { kind: 'project', id: Number(projectUrlMatch[1]) };
  }

  const studioUrlMatch = trimmed.match(/scratch\.mit\.edu\/studios\/(\d{1,12})/i);
  if (studioUrlMatch && isValidScratchId(studioUrlMatch[1])) {
    return { kind: 'studio', id: Number(studioUrlMatch[1]) };
  }

  const userUrlMatch = trimmed.match(/scratch\.mit\.edu\/users\/([a-zA-Z0-9_-]{1,25})/i);
  if (userUrlMatch && isValidScratchUsername(userUrlMatch[1])) {
    return { kind: 'user', username: userUrlMatch[1] };
  }

  if (trimmed.startsWith('@')) {
    const candidate = trimmed.slice(1);
    if (isValidScratchUsername(candidate)) {
      return { kind: 'user', username: candidate };
    }
  }

  if (isValidScratchId(trimmed)) {
    return { kind: 'project', id: Number(trimmed) };
  }

  return { kind: 'query', query: trimmed };
}

export function getThumbnailFallbackUrl(projectId: number): string {
  return `/api/media/thumbnail/${projectId}`;
}

export function getAvatarFallbackUrl(userId?: number): string {
  if (!userId || !Number.isFinite(userId)) {
    return '';
  }
  return `/api/media/avatar/${userId}`;
}
