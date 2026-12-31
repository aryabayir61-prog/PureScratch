import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AuthUser } from '../types/scratch';
import { ApiError, scratchApi } from '../utils/api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
  initialTab?: 'scratch-auth' | 'password';
}

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
  initialTab = 'scratch-auth',
}: AuthModalProps) {
  const [tab, setTab] = useState<'scratch-auth' | 'password'>(initialTab);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [authUrl, setAuthUrl] = useState('');
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [privateCode, setPrivateCode] = useState('');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [sessionId, setSessionId] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateLimitedLogin, setRateLimitedLogin] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setError(null);
    setRateLimitedLogin(false);
    setShowAdvanced(false);

    let cancelled = false;
    setLoadingUrl(true);
    scratchApi
      .getScratchAuthUrl(window.location.origin)
      .then((res) => {
        if (!cancelled) setAuthUrl(res.authUrl);
      })
      .catch(() => {
        if (!cancelled) setAuthUrl('');
      })
      .finally(() => {
        if (!cancelled) setLoadingUrl(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, initialTab]);

  if (!open) return null;

  const handleVerifyPrivateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = privateCode.trim();
    if (!trimmed) {
      setError('Scratch Auth doğrulama kodunu yapıştırın.');
      return;
    }
    setLoading(true);
    try {
      const user = await scratchApi.verifyScratchAuthCode(trimmed);
      setPrivateCode('');
      onAuthenticated(user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Doğrulama kodu onaylanamadı.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRateLimitedLogin(false);
    if (!username.trim() || !password) {
      setError('Kullanıcı adı ve şifre alanlarını doldurun.');
      return;
    }
    setLoading(true);
    try {
      const user = await scratchApi.login(username.trim(), password);
      setPassword('');
      onAuthenticated(user);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.rateLimited) {
        setRateLimitedLogin(true);
      }
      setError(err instanceof Error ? err.message : 'Giriş yapılamadı.');
    } finally {
      setLoading(false);
    }
  };

  const handleSessionLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!sessionId.trim()) {
      setError('scratchsessionsid değerini yapıştırın.');
      return;
    }
    setLoading(true);
    try {
      const user = await scratchApi.loginWithSessionToken(sessionId.trim());
      setSessionId('');
      onAuthenticated(user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Oturum doğrulanamadı.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative glass-panel-strong w-full max-w-md rounded-3xl p-6 sm:p-7 animate-fade-up max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 id="auth-modal-title" className="font-display text-xl font-bold">
              Scratch Hesabına Bağlan
            </h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              Şifresiz doğrula veya doğrudan Scratch oturumu aç.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost p-2 rounded-xl cursor-pointer shrink-0"
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode switch */}
        <div
          className="grid grid-cols-2 gap-1 p-1 rounded-xl mb-5"
          style={{ background: 'var(--input-bg)', border: '1px solid var(--divider)' }}
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'scratch-auth'}
            onClick={() => {
              setTab('scratch-auth');
              setError(null);
              setRateLimitedLogin(false);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              tab === 'scratch-auth' ? 'btn-accent' : ''
            }`}
            style={tab === 'scratch-auth' ? undefined : { color: 'var(--text-secondary)' }}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Scratch Auth</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'password'}
            onClick={() => {
              setTab('password');
              setError(null);
              setRateLimitedLogin(false);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              tab === 'password' ? 'btn-accent' : ''
            }`}
            style={tab === 'password' ? undefined : { color: 'var(--text-secondary)' }}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Şifre ile Giriş</span>
          </button>
        </div>

        {error && (
          <div
            className="mb-4 p-3 rounded-xl text-xs leading-relaxed space-y-2 text-rose-600 dark:text-rose-300"
            style={{
              background: 'rgba(244, 63, 94, 0.1)',
              border: '1px solid rgba(244, 63, 94, 0.25)',
            }}
            role="alert"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {rateLimitedLogin && tab === 'password' && (
              <button
                type="button"
                onClick={() => {
                  setTab('scratch-auth');
                  setError(null);
                  setRateLimitedLogin(false);
                }}
                className="btn-accent px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Scratch Auth ile Devam Et
              </button>
            )}
          </div>
        )}

        {tab === 'scratch-auth' ? (
          <div className="space-y-4">
            <div
              className="rounded-2xl p-4 space-y-2.5"
              style={{ background: 'var(--input-bg)', border: '1px solid var(--divider)' }}
            >
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Şifreni veya oturum çerezini paylaşmadan Scratch hesabını tarayıcıdan tek tıkla doğrula.
              </p>
              {loadingUrl ? (
                <div className="h-10 rounded-xl skeleton-glass" />
              ) : authUrl ? (
                <a
                  href={authUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-accent w-full py-2.5 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <span>Scratch ile Doğrula</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <p className="text-xs text-rose-500">Doğrulama bağlantısı hazırlanamadı.</p>
              )}
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Scratch Auth hesabını doğrular; doğrudan yorum yazma, beğenme ve mesaj okuma için Scratch şifreli oturum gerekir.
              </p>
            </div>

            <form onSubmit={handleVerifyPrivateCode} className="space-y-2.5 pt-1">
              <label
                htmlFor="scratch-auth-code"
                className="text-xs font-semibold block"
                style={{ color: 'var(--text-secondary)' }}
              >
                Doğrulama koduyla tamamla (isteğe bağlı)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="scratch-auth-code"
                  type="text"
                  value={privateCode}
                  onChange={(e) => setPrivateCode(e.target.value)}
                  placeholder="privateCode değerini yapıştır"
                  className="glass-input flex-1 min-w-0 rounded-xl px-3.5 py-2 text-xs font-mono-nums"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-ghost px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Onayla</span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="scratch-username"
                className="text-xs font-semibold block"
                style={{ color: 'var(--text-secondary)' }}
              >
                Scratch Kullanıcı Adı
              </label>
              <input
                id="scratch-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="örn. _Appleup_"
                className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="scratch-password"
                className="text-xs font-semibold block"
                style={{ color: 'var(--text-secondary)' }}
              >
                Şifre
              </label>
              <input
                id="scratch-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-accent w-full py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Scratch ile doğrulanıyor...' : 'Giriş Yap'}</span>
            </button>
          </form>
        )}

        {/* Discreet collapsible advanced session token option */}
        <div className="mt-5 pt-4 border-t" style={{ borderColor: 'var(--divider)' }}>
          <button
            type="button"
            onClick={() => {
              setShowAdvanced((v) => !v);
              setError(null);
            }}
            className="w-full flex items-center justify-between text-xs font-medium cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Gelişmiş: Oturum anahtarı ile bağlan</span>
            </span>
            {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showAdvanced && (
            <form onSubmit={handleSessionLogin} className="mt-3 space-y-3 animate-fade-up">
              <textarea
                id="scratch-session"
                rows={2}
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                placeholder="scratchsessionsid değeri"
                aria-label="scratchsessionsid değeri"
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs font-mono-nums resize-none"
              />
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Oturum bilgisi yalnızca sunucu belleğinde tutulur, tarayıcı depolamasına yazılmaz ve çıkış yaptığında silinir.
              </p>
              <button
                type="submit"
                disabled={loading}
                className="btn-ghost w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{loading ? 'Doğrulanıyor...' : 'Oturumu Bağla'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
