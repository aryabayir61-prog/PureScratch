import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  MapPin,
  Radio,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CommentsSection } from '../components/CommentsSection';
import { Avatar, ProjectThumb } from '../components/Media';
import { ProjectCard, ProjectCardSkeleton } from '../components/ProjectCard';
import type {
  ActiveRoute,
  AuthUser,
  ScratchComment,
  ScratchProjectSummary,
  ScratchUserProfile,
} from '../types/scratch';
import { ApiError, scratchApi } from '../utils/api';
import { formatDateTr, parseCommentTokens } from '../utils/scratchHelpers';

interface ProfileViewProps {
  username: string;
  authUser: AuthUser | null;
  onOpenAuth: (tab?: 'scratch-auth' | 'password') => void;
  onNavigate: (route: ActiveRoute) => void;
}

export function ProfileView({
  username,
  authUser,
  onOpenAuth,
  onNavigate,
}: ProfileViewProps) {
  const [profile, setProfile] = useState<ScratchUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [projects, setProjects] = useState<ScratchProjectSummary[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [favorites, setFavorites] = useState<ScratchProjectSummary[]>([]);

  const [following, setFollowing] = useState(false);
  const [followNotice, setFollowNotice] = useState<string | null>(null);

  const [comments, setComments] = useState<ScratchComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState<string | null>(null);

  const loadComments = useCallback(async () => {
    setCommentsLoading(true);
    setCommentsError(null);
    try {
      const res = await scratchApi.getUserComments(username, 1);
      setComments(res.items);
      if (res.error && res.items.length === 0) {
        setCommentsError(res.error);
      }
    } catch {
      setComments([]);
      setCommentsError('Profil yorumları şu anda yüklenemedi.');
    } finally {
      setCommentsLoading(false);
    }
  }, [username]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setProjectsLoading(true);
    setFollowing(false);
    setFollowNotice(null);

    scratchApi
      .getUser(username)
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Profil bulunamadı.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    scratchApi
      .getUserProjects(username)
      .then((res) => {
        if (!cancelled) setProjects(res.items);
      })
      .catch(() => {
        if (!cancelled) setProjects([]);
      })
      .finally(() => {
        if (!cancelled) setProjectsLoading(false);
      });

    scratchApi
      .getUserFavorites(username)
      .then((res) => {
        if (!cancelled) setFavorites(res.items);
      })
      .catch(() => {
        if (!cancelled) setFavorites([]);
      });

    loadComments();

    return () => {
      cancelled = true;
    };
  }, [username, loadComments]);

  const handleToggleFollow = async () => {
    if (!profile) return;
    if (!authUser) {
      onOpenAuth('scratch-auth');
      return;
    }
    if (authUser.authMode === 'scratch-auth') {
      setFollowNotice(
        'Takip işlemi için şifreli Scratch oturumu gerekir veya Scratch profilinden takip edebilirsin.'
      );
      return;
    }
    setFollowNotice(null);
    try {
      const res = await scratchApi.setFollowUser(profile.username, !following, authUser.token);
      setFollowing(res.following);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DIRECT_AUTH_REQUIRED') {
        onOpenAuth('password');
      } else {
        setFollowNotice(err instanceof Error ? err.message : 'Takip işlemi tamamlanamadı.');
      }
    }
  };

  const handleSubmitComment = async (content: string, parentId?: string) => {
    if (!authUser || !profile) return;
    await scratchApi.postUserComment(profile.username, content, authUser.token, parentId);
    await loadComments();
  };

  const renderBio = (text: string) => {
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
        <div className="glass-panel rounded-3xl p-6 h-36 skeleton-glass" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-48 rounded-3xl skeleton-glass" />
          <div className="h-48 rounded-3xl skeleton-glass" />
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="glass-panel rounded-3xl p-10 text-center space-y-4">
        <h1 className="font-display text-xl font-bold">Kullanıcı bulunamadı</h1>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          {error || `${username} adlı Scratch kullanıcısı bulunamadı.`}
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

  const featuredProject = projects[0];
  const isOwnProfile = authUser?.username.toLowerCase() === profile.username.toLowerCase();
  const safeOcularColor =
    profile.ocularColor && /^#[0-9a-fA-F]{3,8}$/.test(profile.ocularColor)
      ? profile.ocularColor
      : null;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header card */}
      <section className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="btn-ghost p-2.5 rounded-xl shrink-0 cursor-pointer"
              aria-label="Geri dön"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <Avatar
              src={profile.avatarUrl}
              username={profile.username}
              size="xl"
              className="w-20 h-20 sm:w-24 sm:h-24"
            />
            <div className="min-w-0 space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight truncate">
                {profile.username}
              </h1>
              <div
                className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>{profile.scratchteam ? 'Scratch Takımı' : "Scratch'çi"}</span>
                {profile.joined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" aria-hidden="true" />
                      {formatDateTr(profile.joined)}
                    </span>
                  </>
                )}
                {profile.country && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" aria-hidden="true" />
                      {profile.country}
                    </span>
                  </>
                )}
              </div>

              {profile.ocularStatus && (
                <div
                  className="inline-flex items-center gap-2 text-xs pt-1 max-w-full"
                  style={{ color: 'var(--text-secondary)' }}
                  title="Ocular canlı durum"
                >
                  <Radio
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: safeOcularColor ?? 'var(--accent)' }}
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium">{profile.ocularStatus}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center flex-wrap">
            {!isOwnProfile && (
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  following ? 'btn-ghost' : 'btn-accent'
                }`}
              >
                {following ? (
                  <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" />
                )}
                <span>{following ? 'Takip Ediliyor' : 'Takip Et'}</span>
              </button>
            )}
            <a
              href={`https://scratch.mit.edu/users/${profile.username}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Scratch&apos;te Aç</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {followNotice && (
          <div
            className="pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ borderColor: 'var(--divider)', color: 'var(--text-secondary)' }}
            role="status"
          >
            <span>{followNotice}</span>
            <button
              type="button"
              onClick={() => onOpenAuth('password')}
              className="accent-text font-semibold hover:underline cursor-pointer"
            >
              Şifre ile giriş yap
            </button>
          </div>
        )}
      </section>

      {/* Bio / Working On / Featured Project */}
      <div
        className={`grid grid-cols-1 ${
          featuredProject ? 'lg:grid-cols-12' : 'lg:grid-cols-2'
        } gap-6 items-stretch`}
      >
        <div className={`${featuredProject ? 'lg:col-span-4' : ''} glass-panel rounded-3xl p-5 sm:p-6 space-y-2`}>
          <h2 className="font-display text-sm font-bold">Hakkımda</h2>
          <p
            className="text-sm leading-relaxed whitespace-pre-wrap break-words max-h-60 overflow-y-auto"
            style={{ color: 'var(--text-secondary)' }}
          >
            {profile.bio ? renderBio(profile.bio) : 'Henüz bilgi eklenmemiş.'}
          </p>
        </div>

        <div className={`${featuredProject ? 'lg:col-span-4' : ''} glass-panel rounded-3xl p-5 sm:p-6 space-y-2`}>
          <h2 className="font-display text-sm font-bold">Üzerinde çalıştığım proje</h2>
          <p
            className="text-sm leading-relaxed whitespace-pre-wrap break-words max-h-60 overflow-y-auto"
            style={{ color: 'var(--text-secondary)' }}
          >
            {profile.status ? renderBio(profile.status) : 'Henüz paylaşım yapılmamış.'}
          </p>
        </div>

        {featuredProject && (
          <div className="lg:col-span-4 glass-panel rounded-3xl p-5 sm:p-6 space-y-3 flex flex-col">
            <h2 className="font-display text-sm font-bold">Dikkat Çeken Proje</h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'project', id: featuredProject.id })}
              className="group text-left space-y-2 cursor-pointer flex-1 flex flex-col"
            >
              <div className="rounded-2xl overflow-hidden border" style={{ borderColor: 'var(--divider)' }}>
                <ProjectThumb
                  src={featuredProject.thumbnail}
                  title={featuredProject.title}
                  className="transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <p className="text-sm font-semibold group-hover:underline accent-text line-clamp-1">
                {featuredProject.title}
              </p>
            </button>
          </div>
        )}
      </div>

      {/* Shared Projects */}
      {projectsLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <ProjectCardSkeleton key={i} />
          ))}
        </div>
      ) : (
        projects.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold">
              Paylaştığı Projeler
              <span
                className="ml-2 text-base font-mono-nums font-normal"
                style={{ color: 'var(--text-muted)' }}
              >
                ({projects.length})
              </span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {projects.map((proj) => (
                <ProjectCard
                  key={proj.id}
                  project={proj}
                  onOpenProject={(id) => onNavigate({ view: 'project', id })}
                  onOpenProfile={(u) => onNavigate({ view: 'profile', username: u })}
                />
              ))}
            </div>
          </section>
        )
      )}

      {/* Favorites */}
      {favorites.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold">Gözde Projeler</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {favorites.slice(0, 8).map((proj) => (
              <ProjectCard
                key={`fav-${proj.id}`}
                project={proj}
                onOpenProject={(id) => onNavigate({ view: 'project', id })}
                onOpenProfile={(u) => onNavigate({ view: 'profile', username: u })}
              />
            ))}
          </div>
        </section>
      )}

      {/* Profile Comments */}
      <CommentsSection
        comments={comments}
        loading={commentsLoading}
        error={commentsError}
        authUser={authUser}
        onOpenAuth={onOpenAuth}
        onOpenProfile={(u) => onNavigate({ view: 'profile', username: u })}
        onOpenProject={(id) => onNavigate({ view: 'project', id })}
        onSubmitComment={handleSubmitComment}
        externalUrl={`https://scratch.mit.edu/users/${profile.username}/#comments`}
      />
    </div>
  );
}
