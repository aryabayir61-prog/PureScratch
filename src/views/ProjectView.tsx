import {
  ArrowLeft,
  Check,
  Code2,
  ExternalLink,
  Eye,
  Flag,
  Heart,
  Link2,
  Maximize2,
  Play,
  Repeat2,
  Star,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CommentsSection } from '../components/CommentsSection';
import { Avatar, ProjectThumb } from '../components/Media';
import { ProjectCard } from '../components/ProjectCard';
import type {
  ActiveRoute,
  AuthUser,
  ScratchComment,
  ScratchProjectDetail,
  ScratchProjectSummary,
} from '../types/scratch';
import { ApiError, scratchApi } from '../utils/api';
import { formatCompactNumber, formatDateTr, parseCommentTokens } from '../utils/scratchHelpers';

interface ProjectViewProps {
  projectId: number;
  authUser: AuthUser | null;
  onOpenAuth: (tab?: 'scratch-auth' | 'password') => void;
  onNavigate: (route: ActiveRoute) => void;
}

export function ProjectView({
  projectId,
  authUser,
  onOpenAuth,
  onNavigate,
}: ProjectViewProps) {
  const [project, setProject] = useState<ScratchProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [playerActive, setPlayerActive] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [remixes, setRemixes] = useState<ScratchProjectSummary[]>([]);

  const [loved, setLoved] = useState(false);
  const [favorited, setFavorited] = useState(false);
  const [lovePulse, setLovePulse] = useState(false);
  const [favPulse, setFavPulse] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [comments, setComments] = useState<ScratchComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState<string | null>(null);

  const loadComments = useCallback(
    async (author: string) => {
      setCommentsLoading(true);
      setCommentsError(null);
      try {
        const res = await scratchApi.getProjectComments(projectId, author);
        setComments(res.items);
        if (res.error && res.items.length === 0) {
          setCommentsError(res.error);
        }
      } catch {
        setComments([]);
        setCommentsError('Yorumlar şu anda yüklenemedi.');
      } finally {
        setCommentsLoading(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPlayerActive(false);
    setRemixes([]);
    setLoved(false);
    setFavorited(false);
    setActionNotice(null);
    setComments([]);
    setCommentsLoading(true);
    setCommentsError(null);

    scratchApi
      .getProject(projectId)
      .then((detail) => {
        if (cancelled) return;
        setProject(detail);
        loadComments(detail.author);
        scratchApi
          .getProjectRemixes(projectId)
          .then((res) => {
            if (!cancelled) setRemixes(res.items);
          })
          .catch(() => {
            if (!cancelled) setRemixes([]);
          });
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Proje yüklenemedi.');
          setCommentsLoading(false);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, loadComments]);

  const handleToggleLove = async () => {
    if (!project) return;
    if (!authUser) {
      onOpenAuth('scratch-auth');
      return;
    }
    if (authUser.authMode === 'scratch-auth') {
      setActionNotice(
        'Beğeni göndermek için şifreli Scratch oturumu gerekir veya projeyi Scratch üzerinde beğenebilirsin.'
      );
      return;
    }
    const next = !loved;
    setActionNotice(null);
    try {
      const res = await scratchApi.setProjectLove(project.id, next, authUser.token);
      setLoved(res.userLoved);
      setLovePulse(true);
      setTimeout(() => setLovePulse(false), 450);
      setProject((prev) =>
        prev ? { ...prev, loves: Math.max(0, prev.loves + (res.userLoved ? 1 : -1)) } : prev
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DIRECT_AUTH_REQUIRED') {
        onOpenAuth('password');
      } else {
        setActionNotice(err instanceof Error ? err.message : 'Beğeni işlemi tamamlanamadı.');
      }
    }
  };

  const handleToggleFavorite = async () => {
    if (!project) return;
    if (!authUser) {
      onOpenAuth('scratch-auth');
      return;
    }
    if (authUser.authMode === 'scratch-auth') {
      setActionNotice(
        'Favoriye eklemek için şifreli Scratch oturumu gerekir veya projeyi Scratch üzerinde ekleyebilirsin.'
      );
      return;
    }
    const next = !favorited;
    setActionNotice(null);
    try {
      const res = await scratchApi.setProjectFavorite(project.id, next, authUser.token);
      setFavorited(res.userFavorited);
      setFavPulse(true);
      setTimeout(() => setFavPulse(false), 450);
      setProject((prev) =>
        prev
          ? { ...prev, favorites: Math.max(0, prev.favorites + (res.userFavorited ? 1 : -1)) }
          : prev
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DIRECT_AUTH_REQUIRED') {
        onOpenAuth('password');
      } else {
        setActionNotice(err instanceof Error ? err.message : 'Favori işlemi tamamlanamadı.');
      }
    }
  };

  const handleCopyLink = async () => {
    const url = `https://scratch.mit.edu/projects/${projectId}/`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmitComment = async (content: string, parentId?: string) => {
    if (!authUser || !project) return;
    await scratchApi.postProjectComment(project.id, content, authUser.token, parentId);
    await loadComments(project.author);
  };

  const renderRichText = (text: string) => {
    return parseCommentTokens(text).map((token, idx) => {
      if (token.type === 'mention') {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onNavigate({ view: 'profile', username: token.username })}
            className="accent-text font-medium hover:underline cursor-pointer"
          >
            @{token.username}
          </button>
        );
      }
      if (token.type === 'projectLink') {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onNavigate({ view: 'project', id: token.id })}
            className="accent-text font-medium hover:underline cursor-pointer"
          >
            {token.label}
          </button>
        );
      }
      return <span key={idx}>{token.value}</span>;
    });
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="h-12 w-72 rounded-2xl skeleton-glass" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 aspect-[4/3] rounded-3xl skeleton-glass" />
          <div className="lg:col-span-5 h-80 rounded-3xl skeleton-glass" />
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="glass-panel rounded-3xl p-10 text-center space-y-4">
        <h1 className="font-display text-xl font-bold">Proje açılamadı</h1>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          {error || 'Bu proje mevcut değil veya gizli.'}
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'home' })}
          className="btn-accent px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
        >
          Ana Sayfaya Dön
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'home' })}
            className="btn-ghost p-2.5 rounded-xl shrink-0 cursor-pointer mt-0.5"
            aria-label="Geri dön"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'profile', username: project.author })}
            className="shrink-0 cursor-pointer"
            aria-label={`${project.author} profili`}
          >
            <Avatar src={project.authorAvatar} username={project.author} size="lg" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight break-words">
              {project.title}
            </h1>
            <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              yazan{' '}
              <button
                type="button"
                onClick={() => onNavigate({ view: 'profile', username: project.author })}
                className="font-semibold accent-text hover:underline cursor-pointer"
              >
                {project.author}
              </button>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <a
            href={`https://scratch.mit.edu/projects/${project.id}/remixtree/`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Repeat2 className="w-3.5 h-3.5" />
            <span>Katkı Yap</span>
          </a>
          <a
            href={`https://turbowarp.org/${project.id}/editor`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-accent px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>İçine Bak</span>
          </a>
        </div>
      </div>

      {/* Player + Instructions split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            fullscreen ? 'fixed inset-4 z-50 flex flex-col' : 'lg:col-span-7'
          } glass-panel rounded-3xl overflow-hidden`}
        >
          <div
            className="px-4 py-2.5 flex items-center justify-between gap-3 border-b"
            style={{ borderColor: 'var(--divider)' }}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlayerActive(true)}
                className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-emerald-500/15 text-emerald-500 cursor-pointer"
                aria-label="Projeyi başlat"
                title="Yeşil Bayrak"
              >
                <Flag className="w-4 h-4 fill-current" />
              </button>
              <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                {playerActive ? 'TurboWarp Oynatıcı' : 'Başlatmak için tıkla'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              className="btn-ghost p-2 rounded-lg cursor-pointer"
              aria-label={fullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className={`relative w-full bg-black/90 ${fullscreen ? 'flex-1' : 'aspect-[4/3]'}`}>
            {playerActive ? (
              <iframe
                title={project.title}
                src={`https://turbowarp.org/${project.id}/embed?auto-start=true`}
                allowFullScreen
                className="w-full h-full border-0 bg-transparent"
              />
            ) : (
              <button
                type="button"
                onClick={() => setPlayerActive(true)}
                className="relative w-full h-full group cursor-pointer block overflow-hidden"
                aria-label="Projeyi oynat"
              >
                <ProjectThumb src={project.thumbnail} title={project.title} className="w-full h-full" />
                <div className="absolute inset-0 bg-black/35 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                  <div className="w-16 h-16 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-2xl transition-transform duration-200 group-hover:scale-110">
                    <Play className="w-7 h-7 fill-current ml-0.5" />
                  </div>
                </div>
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="glass-panel rounded-3xl p-5 space-y-2">
            <h2 className="font-display text-sm font-bold">Talimatlar</h2>
            <p
              className="text-sm leading-relaxed whitespace-pre-wrap break-words max-h-52 overflow-y-auto"
              style={{ color: 'var(--text-secondary)' }}
            >
              {project.instructions
                ? renderRichText(project.instructions)
                : 'Bu proje için talimat eklenmemiş.'}
            </p>
          </div>

          <div className="glass-panel rounded-3xl p-5 space-y-2">
            <h2 className="font-display text-sm font-bold">Notlar ve Emeği Geçenler</h2>
            <p
              className="text-sm leading-relaxed whitespace-pre-wrap break-words max-h-60 overflow-y-auto"
              style={{ color: 'var(--text-secondary)' }}
            >
              {project.description
                ? renderRichText(project.description)
                : 'Bu proje için not eklenmemiş.'}
            </p>
          </div>
        </div>
      </div>

      {fullscreen && (
        <div
          className="fixed inset-0 bg-black/75 z-40"
          onClick={() => setFullscreen(false)}
          aria-hidden="true"
        />
      )}

      {/* Interactive stats & actions bar */}
      <div className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            className="flex flex-wrap items-center gap-2 sm:gap-3 text-sm font-mono-nums"
            style={{ color: 'var(--text-secondary)' }}
          >
            <button
              type="button"
              onClick={handleToggleLove}
              className={`px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                loved ? 'bg-rose-500/15 text-rose-500' : 'btn-ghost'
              }`}
              aria-pressed={loved}
              title={loved ? 'Beğeniyi kaldır' : 'Beğen'}
            >
              <Heart
                className={`w-4 h-4 text-rose-500 transition-transform ${
                  loved ? 'fill-rose-500' : ''
                } ${lovePulse ? 'animate-heart-pop' : ''}`}
              />
              <span>{formatCompactNumber(project.loves)}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleFavorite}
              className={`px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                favorited ? 'bg-amber-500/15 text-amber-500' : 'btn-ghost'
              }`}
              aria-pressed={favorited}
              title={favorited ? 'Favorilerden çıkar' : 'Favorilere ekle'}
            >
              <Star
                className={`w-4 h-4 text-amber-500 transition-transform ${
                  favorited ? 'fill-amber-500' : ''
                } ${favPulse ? 'animate-star-bounce' : ''}`}
              />
              <span>{formatCompactNumber(project.favorites)}</span>
            </button>

            <span className="inline-flex items-center gap-1.5 px-2" title="Katkı">
              <Repeat2 className="w-4 h-4" aria-hidden="true" />
              <span>{formatCompactNumber(project.remixes)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2" title="Görüntülenme">
              <Eye className="w-4 h-4" aria-hidden="true" />
              <span>{formatCompactNumber(project.views)}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {project.sharedAt && (
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {formatDateTr(project.sharedAt)}
              </span>
            )}
            <button
              type="button"
              onClick={handleCopyLink}
              className="btn-ghost px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'Kopyalandı' : 'Linki Kopyala'}</span>
            </button>
            <a
              href={`https://scratch.mit.edu/projects/${project.id}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <span>Scratch&apos;te Aç</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {actionNotice && (
          <div
            className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ borderColor: 'var(--divider)', color: 'var(--text-secondary)' }}
            role="status"
          >
            <span>{actionNotice}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth('password')}
                className="accent-text font-semibold hover:underline cursor-pointer"
              >
                Şifre ile giriş yap
              </button>
              <a
                href={`https://scratch.mit.edu/projects/${project.id}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold hover:underline"
              >
                Scratch&apos;te aç
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Comments */}
      <CommentsSection
        comments={comments}
        loading={commentsLoading}
        error={commentsError}
        commentsAllowed={project.commentsAllowed}
        authUser={authUser}
        onOpenAuth={onOpenAuth}
        onOpenProfile={(username) => onNavigate({ view: 'profile', username })}
        onOpenProject={(id) => onNavigate({ view: 'project', id })}
        onSubmitComment={handleSubmitComment}
        externalUrl={`https://scratch.mit.edu/projects/${project.id}/#comments`}
      />

      {/* Remixes (when available) */}
      {remixes.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold">Katkılar</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {remixes.slice(0, 4).map((r) => (
              <ProjectCard
                key={r.id}
                project={r}
                onOpenProject={(id) => onNavigate({ view: 'project', id })}
                onOpenProfile={(username) => onNavigate({ view: 'profile', username })}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
