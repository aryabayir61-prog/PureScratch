import { useCallback, useEffect, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { Navbar } from './components/Navbar';
import { ThemePanel } from './components/ThemePanel';
import type { ActiveRoute, AuthUser, ThemeConfig } from './types/scratch';
import { scratchApi } from './utils/api';
import { classifySearchQuery } from './utils/scratchHelpers';
import { applyThemeConfig, loadThemeConfig, saveThemeConfig } from './utils/theme';
import { ExploreView } from './views/ExploreView';
import { HomeView } from './views/HomeView';
import { MessagesView } from './views/MessagesView';
import { ProfileView } from './views/ProfileView';
import { ProjectView } from './views/ProjectView';
import { StudiosView } from './views/StudiosView';

function parseHashRoute(): ActiveRoute {
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash || hash === '/') return { view: 'home' };

  const projMatch = hash.match(/^\/project\/(\d+)$/);
  if (projMatch) return { view: 'project', id: Number(projMatch[1]) };

  const userMatch = hash.match(/^\/user\/([a-zA-Z0-9_-]{1,25})$/);
  if (userMatch) return { view: 'profile', username: userMatch[1] };

  const studioMatch = hash.match(/^\/studio\/(\d+)$/);
  if (studioMatch) return { view: 'studio', id: Number(studioMatch[1]) };

  if (hash === '/studios') return { view: 'studios' };
  if (hash === '/messages') return { view: 'messages' };
  if (hash.startsWith('/explore')) {
    const q = new URLSearchParams(hash.split('?')[1] ?? '');
    const modeRaw = q.get('mode');
    const mode = modeRaw === 'popular' || modeRaw === 'recent' ? modeRaw : 'trending';
    return { view: 'explore', mode, query: q.get('q') ?? undefined };
  }
  return { view: 'home' };
}

function toHash(route: ActiveRoute): string {
  switch (route.view) {
    case 'home':
      return '#/';
    case 'explore': {
      const p = new URLSearchParams();
      if (route.mode && route.mode !== 'trending') p.set('mode', route.mode);
      if (route.query) p.set('q', route.query);
      const qs = p.toString();
      return qs ? `#/explore?${qs}` : '#/explore';
    }
    case 'project':
      return `#/project/${route.id}`;
    case 'profile':
      return `#/user/${route.username}`;
    case 'studio':
      return `#/studio/${route.id}`;
    case 'studios':
      return '#/studios';
    case 'messages':
      return '#/messages';
  }
}

export default function App() {
  const [route, setRoute] = useState<ActiveRoute>(() => parseHashRoute());
  const [theme, setTheme] = useState<ThemeConfig>(() => loadThemeConfig());
  const [themePanelOpen, setThemePanelOpen] = useState(false);

  // Kept strictly in React memory — never persisted to localStorage/sessionStorage
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'scratch-auth' | 'password'>('scratch-auth');
  const [messageCount, setMessageCount] = useState(0);

  useEffect(() => {
    applyThemeConfig(theme);
    saveThemeConfig(theme);
  }, [theme]);

  // Exchange one-time Scratch Auth redirect ticket (?sa=...) on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ticket = params.get('sa');
    if (!ticket) return;

    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl || '/');

    scratchApi
      .exchangeScratchAuthTicket(ticket)
      .then((user) => {
        setAuthUser(user);
      })
      .catch(() => {
        // Invalid or expired ticket; ignore silently
      });
  }, []);

  // Poll unread messages count only when authenticated with a direct Scratch session
  useEffect(() => {
    if (!authUser || authUser.authMode !== 'scratch-direct') {
      setMessageCount(0);
      return;
    }
    let cancelled = false;
    const refresh = () => {
      scratchApi
        .getMessagesCount(authUser.token)
        .then((res) => {
          if (!cancelled) setMessageCount(res.count);
        })
        .catch(() => {
          if (!cancelled) setMessageCount(0);
        });
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authUser]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: ActiveRoute) => {
    const hash = toHash(next);
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenAuth = useCallback((tab: 'scratch-auth' | 'password' = 'scratch-auth') => {
    setAuthInitialTab(tab);
    setAuthModalOpen(true);
  }, []);

  const handleLogout = useCallback(async () => {
    const token = authUser?.token;
    setAuthUser(null);
    setMessageCount(0);
    if (token) {
      await scratchApi.logout(token).catch(() => undefined);
    }
  }, [authUser]);

  const handleSearchSubmit = useCallback(
    (raw: string) => {
      const c = classifySearchQuery(raw);
      if (c.kind === 'project') {
        navigate({ view: 'project', id: c.id });
      } else if (c.kind === 'studio') {
        navigate({ view: 'studio', id: c.id });
      } else if (c.kind === 'user') {
        navigate({ view: 'profile', username: c.username });
      } else {
        navigate({ view: 'explore', mode: 'trending', query: c.query });
      }
    },
    [navigate]
  );

  return (
    <div className="min-h-screen flex flex-col relative">
      {/* Ambient liquid glass gradient orbs */}
      <div className="liquid-backdrop" aria-hidden="true">
        <div className="liquid-orb liquid-orb-1" />
        <div className="liquid-orb liquid-orb-2" />
        <div className="liquid-orb liquid-orb-3" />
      </div>

      <Navbar
        route={route}
        authUser={authUser}
        messageCount={messageCount}
        onNavigate={navigate}
        onToggleThemePanel={() => setThemePanelOpen((v) => !v)}
        onSearchSubmit={handleSearchSubmit}
        onOpenAuth={() => handleOpenAuth('scratch-auth')}
        onLogout={handleLogout}
      />

      <main className="relative z-10 flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {route.view === 'home' && (
          <HomeView onNavigate={navigate} onSearchSubmit={handleSearchSubmit} />
        )}
        {route.view === 'explore' && (
          <ExploreView
            initialQuery={route.query}
            initialMode={route.mode}
            onNavigate={navigate}
            onSearchSubmit={handleSearchSubmit}
          />
        )}
        {route.view === 'project' && (
          <ProjectView
            projectId={route.id}
            authUser={authUser}
            onOpenAuth={handleOpenAuth}
            onNavigate={navigate}
          />
        )}
        {route.view === 'profile' && (
          <ProfileView
            username={route.username}
            authUser={authUser}
            onOpenAuth={handleOpenAuth}
            onNavigate={navigate}
          />
        )}
        {route.view === 'studios' && <StudiosView onNavigate={navigate} />}
        {route.view === 'studio' && <StudiosView studioId={route.id} onNavigate={navigate} />}
        {route.view === 'messages' && (
          <MessagesView
            authUser={authUser}
            onOpenAuth={() => handleOpenAuth('password')}
            onNavigate={navigate}
          />
        )}
      </main>

      <footer
        className="relative z-10 border-t py-6 px-4 sm:px-6 mt-8"
        style={{ borderColor: 'var(--divider)' }}
      >
        <div
          className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs"
          style={{ color: 'var(--text-muted)' }}
        >
          <p>
            PureScratch — Scratch, MIT Media Lab tarafından geliştirilen bağımsız bir topluluk platformudur.
          </p>
          <div className="flex items-center gap-4">
            <a
              href="https://scratch.mit.edu"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              scratch.mit.edu
            </a>
            <a
              href="https://turbowarp.org"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              TurboWarp
            </a>
          </div>
        </div>
      </footer>

      <ThemePanel
        open={themePanelOpen}
        config={theme}
        onChange={setTheme}
        onClose={() => setThemePanelOpen(false)}
      />

      <AuthModal
        open={authModalOpen}
        initialTab={authInitialTab}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(user) => setAuthUser(user)}
      />
    </div>
  );
}
