import {
  Bell,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  Palette,
  Search,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ActiveRoute, AuthUser } from '../types/scratch';
import { Avatar } from './Media';

interface NavbarProps {
  route: ActiveRoute;
  authUser: AuthUser | null;
  messageCount: number;
  onNavigate: (route: ActiveRoute) => void;
  onToggleThemePanel: () => void;
  onSearchSubmit: (query: string) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

const navLinks: { id: ActiveRoute['view']; label: string; route: ActiveRoute }[] = [
  { id: 'home', label: 'Ana Sayfa', route: { view: 'home' } },
  { id: 'explore', label: 'Keşfet', route: { view: 'explore', mode: 'trending' } },
  { id: 'studios', label: 'Stüdyolar', route: { view: 'studios' } },
  { id: 'messages', label: 'Mesajlar', route: { view: 'messages' } },
];

export function Navbar({
  route,
  authUser,
  messageCount,
  onNavigate,
  onToggleThemePanel,
  onSearchSubmit,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchValue.trim()) return;
    onSearchSubmit(searchValue.trim());
    setSearchOpen(false);
    setMenuOpen(false);
  };

  return (
    <header className="glass-nav sticky top-0 z-40">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-6">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            onNavigate({ view: 'home' });
            setMenuOpen(false);
          }}
          className="font-display text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 rounded-lg cursor-pointer group"
          style={{ color: 'var(--text-primary)' }}
          aria-label="PureScratch Ana Sayfa"
        >
          <span
            className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-extrabold transition-transform duration-200 group-hover:rotate-6 group-hover:scale-105"
            style={{
              background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-hover) 100%)',
              boxShadow: '0 6px 16px -6px rgba(var(--accent-rgb), 0.7)',
            }}
            aria-hidden="true"
          >
            P
          </span>
          <span>PureScratch</span>
        </button>

        {/* Zone 2: Clean single-line navigation */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Ana menü">
          {navLinks.map((item) => {
            const active =
              route.view === item.id ||
              (item.id === 'explore' && route.view === 'project') ||
              (item.id === 'studios' && route.view === 'studio');
            const isMessages = item.id === 'messages';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 group"
                style={{
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {isMessages && (
                  <Bell className="w-3.5 h-3.5 icon-hover-bell" aria-hidden="true" />
                )}
                <span>{item.label}</span>
                {isMessages && messageCount > 0 && (
                  <span
                    className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center font-mono-nums"
                    style={{ background: 'var(--accent)' }}
                  >
                    {messageCount > 99 ? '99+' : messageCount}
                  </span>
                )}
                <span
                  className="absolute left-0 right-0 bottom-0 h-0.5 rounded-full transition-all duration-200"
                  style={{
                    backgroundColor: 'var(--accent)',
                    opacity: active ? 1 : 0,
                    transform: active ? 'scaleX(1)' : 'scaleX(0.4)',
                  }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Search, Theme, Account */}
        <div className="flex items-center gap-2 shrink-0">
          {searchOpen ? (
            <form onSubmit={handleSearch} className="hidden sm:flex items-center gap-1.5 animate-fade-up">
              <input
                type="text"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Proje, ID veya @kullanıcı..."
                aria-label="Scratch içinde ara"
                autoFocus
                className="glass-input rounded-xl px-3 py-1.5 text-sm w-48 lg:w-56"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="btn-ghost p-2 rounded-xl cursor-pointer"
                aria-label="Aramayı kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="btn-ghost p-2.5 rounded-xl cursor-pointer hidden sm:flex items-center justify-center"
              aria-label="Ara"
              title="Ara"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleThemePanel}
            className="btn-ghost p-2.5 rounded-xl cursor-pointer group flex items-center justify-center shrink-0"
            aria-label="Tema ve görünüm ayarları"
            title="Tema ve görünüm"
          >
            <Palette className="w-4 h-4 icon-hover-spin" />
          </button>

          {authUser ? (
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="btn-ghost pl-1.5 pr-2.5 py-1.5 rounded-xl inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
              >
                <Avatar src={authUser.avatarUrl} username={authUser.username} size="sm" />
                <span className="hidden sm:inline text-xs font-semibold max-w-[110px] truncate">
                  {authUser.username}
                </span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </button>

              {userMenuOpen && (
                <div
                  className="absolute right-0 mt-2 w-56 glass-panel-strong rounded-2xl p-2 shadow-2xl animate-fade-up z-50"
                  role="menu"
                >
                  <div className="px-3 py-2 border-b mb-1" style={{ borderColor: 'var(--divider)' }}>
                    <p className="text-xs font-bold truncate">{authUser.username}</p>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {authUser.authMode === 'scratch-direct'
                        ? 'Doğrudan Scratch oturumu'
                        : 'Scratch Auth ile doğrulandı'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onNavigate({ view: 'profile', username: authUser.username });
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>Profilim</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onNavigate({ view: 'messages' });
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Bell className="w-3.5 h-3.5" />
                      <span>Mesajlar</span>
                    </span>
                    {messageCount > 0 && (
                      <span className="font-mono-nums text-[11px] font-bold accent-text">
                        {messageCount}
                      </span>
                    )}
                  </button>
                  <div className="border-t my-1" style={{ borderColor: 'var(--divider)' }} />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2 text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Çıkış Yap</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="btn-accent px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Giriş Yap</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="btn-ghost p-2.5 rounded-xl md:hidden cursor-pointer"
            aria-label="Menü"
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {menuOpen && (
        <div
          className="md:hidden px-4 pb-4 pt-2 border-t space-y-3 animate-fade-up"
          style={{ borderColor: 'var(--divider)' }}
        >
          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <input
              type="text"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Proje, ID veya @kullanıcı ara..."
              aria-label="Mobil arama"
              className="glass-input rounded-xl px-3.5 py-2.5 text-sm flex-1 min-w-0"
            />
            <button
              type="submit"
              className="btn-accent px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ara
            </button>
          </form>
          <div className="grid grid-cols-2 gap-2">
            {navLinks.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.route);
                  setMenuOpen(false);
                }}
                className={`px-3 py-2.5 rounded-xl text-sm font-medium text-center transition-colors cursor-pointer ${
                  route.view === item.id ? 'btn-accent' : 'btn-ghost'
                }`}
              >
                {item.label}
                {item.id === 'messages' && messageCount > 0 ? ` (${messageCount})` : ''}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
