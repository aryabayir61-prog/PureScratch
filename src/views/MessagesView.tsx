import {
  Bell,
  ExternalLink,
  Heart,
  Lock,
  MessageSquare,
  Repeat2,
  Star,
  UserPlus,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ActiveRoute, AuthUser, ScratchMessageItem } from '../types/scratch';
import { scratchApi } from '../utils/api';
import { formatRelativeTr } from '../utils/scratchHelpers';

interface MessagesViewProps {
  authUser: AuthUser | null;
  onOpenAuth: () => void;
  onNavigate: (route: ActiveRoute) => void;
}

export function MessagesView({ authUser, onOpenAuth, onNavigate }: MessagesViewProps) {
  const [items, setItems] = useState<ScratchMessageItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authUser || authUser.authMode !== 'scratch-direct') {
      setItems([]);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    scratchApi
      .getMessages(authUser.token)
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        if (res.error && res.items.length === 0) {
          setError(res.error);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Mesajlar alınamadı.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authUser]);

  if (!authUser) {
    return (
      <div className="glass-panel rounded-3xl p-10 sm:p-12 text-center space-y-4 animate-fade-up max-w-xl mx-auto mt-8">
        <div
          className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center accent-soft-bg accent-text"
          aria-hidden="true"
        >
          <Bell className="w-6 h-6" />
        </div>
        <h1 className="font-display text-2xl font-extrabold">Mesajlar</h1>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Scratch bildirimlerini, yorumlarını ve takipçi haberlerini görüntülemek için hesabınla giriş yap.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenAuth}
            className="btn-accent px-6 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
          >
            Scratch ile Giriş Yap
          </button>
          <a
            href="https://scratch.mit.edu/messages/"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <span>Scratch&apos;te Aç</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>
    );
  }

  if (authUser.authMode === 'scratch-auth') {
    return (
      <div className="glass-panel rounded-3xl p-10 sm:p-12 text-center space-y-4 animate-fade-up max-w-xl mx-auto mt-8">
        <div
          className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center accent-soft-bg accent-text"
          aria-hidden="true"
        >
          <Bell className="w-6 h-6" />
        </div>
        <h1 className="font-display text-2xl font-extrabold">Merhaba, {authUser.username}</h1>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Hesabın Scratch Auth ile doğrulandı. Özel mesaj kutusunu doğrudan burada okumak için şifreli Scratch oturumu gerekir; dilersen tek tıkla Scratch mesaj kutunu açabilirsin.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <a
            href="https://scratch.mit.edu/messages/"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-accent px-6 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
          >
            <span>Mesaj Kutumu Scratch&apos;te Aç</span>
            <ExternalLink className="w-4 h-4" />
          </a>
          <button
            type="button"
            onClick={onOpenAuth}
            className="btn-ghost px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>Şifre ile Giriş Yap</span>
          </button>
        </div>
      </div>
    );
  }

  const getIcon = (type: string) => {
    switch (type) {
      case 'loveproject':
        return <Heart className="w-4 h-4 text-rose-500" />;
      case 'favoriteproject':
        return <Star className="w-4 h-4 text-amber-500" />;
      case 'followuser':
        return <UserPlus className="w-4 h-4 accent-text" />;
      case 'remixproject':
        return <Repeat2 className="w-4 h-4 text-emerald-500" />;
      default:
        return <MessageSquare className="w-4 h-4 accent-text" />;
    }
  };

  const describe = (m: ScratchMessageItem) => {
    switch (m.type) {
      case 'loveproject':
        return `${m.actorUsername}, ${m.projectTitle ?? 'projeni'} beğendi`;
      case 'favoriteproject':
        return `${m.actorUsername}, ${m.projectTitle ?? 'projeni'} favorilerine ekledi`;
      case 'followuser':
        return `${m.actorUsername} seni takip etmeye başladı`;
      case 'remixproject':
        return `${m.actorUsername}, ${m.projectTitle ?? 'projene'} katkı yaptı`;
      case 'addcomment':
        return `${m.actorUsername}: ${m.commentFragment ?? 'yorum yaptı'}`;
      default:
        return `${m.actorUsername} — ${m.type}`;
    }
  };

  return (
    <div className="space-y-6 animate-fade-up max-w-3xl mx-auto">
      <div className="glass-panel rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Mesajlar</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            {authUser.username} hesabına gelen bildirimler
          </p>
        </div>
        <a
          href="https://scratch.mit.edu/messages/"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ghost px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <span>Scratch&apos;te Aç</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      <section className="glass-panel rounded-3xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-xl skeleton-glass" />
            ))}
          </div>
        ) : error ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {error}
            </p>
            <a
              href="https://scratch.mit.edu/messages/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-accent inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
            >
              <span>Mesajları Scratch&apos;te Aç</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Yeni mesajın bulunmuyor.
            </p>
          </div>
        ) : (
          <ul className="divide-glass">
            {items.map((m) => (
              <li
                key={m.id}
                className="p-4 sm:p-5 flex items-start gap-3.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <div className="w-9 h-9 rounded-xl accent-soft-bg flex items-center justify-center shrink-0">
                  {getIcon(m.type)}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    {describe(m)}
                  </p>
                  <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span>{formatRelativeTr(m.datetimeCreated)}</span>
                    {m.projectId && (
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: 'project', id: m.projectId! })}
                        className="accent-text hover:underline cursor-pointer"
                      >
                        Projeyi Aç
                      </button>
                    )}
                    {m.actorUsername && (
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: 'profile', username: m.actorUsername })}
                        className="accent-text hover:underline cursor-pointer"
                      >
                        Profili Aç
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
