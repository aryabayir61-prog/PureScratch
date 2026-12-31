import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProjectCard, ProjectCardSkeleton } from '../components/ProjectCard';
import type { ActiveRoute, ScratchProjectSummary } from '../types/scratch';
import { scratchApi } from '../utils/api';

interface ExploreViewProps {
  initialQuery?: string;
  initialMode?: 'trending' | 'popular' | 'recent';
  onNavigate: (route: ActiveRoute) => void;
  onSearchSubmit: (query: string) => void;
}

const modes: { id: 'trending' | 'popular' | 'recent'; label: string }[] = [
  { id: 'trending', label: 'Trend' },
  { id: 'popular', label: 'Popüler' },
  { id: 'recent', label: 'Yeni' },
];

export function ExploreView({
  initialQuery = '',
  initialMode = 'trending',
  onNavigate,
  onSearchSubmit,
}: ExploreViewProps) {
  const [mode, setMode] = useState<'trending' | 'popular' | 'recent'>(initialMode);
  const [inputValue, setInputValue] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [items, setItems] = useState<ScratchProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setInputValue(initialQuery);
    setActiveQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    scratchApi
      .exploreProjects(mode, activeQuery || '*', 24)
      .then((res) => {
        if (!cancelled) setItems(res.items);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Projeler getirilemedi.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, activeQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) {
      setActiveQuery('');
      return;
    }
    onSearchSubmit(trimmed);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">Keşfet</h1>
            <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
              İsimle proje ara, doğrudan proje ID gir veya @kullanıcı ile profile git.
            </p>
          </div>

          <div
            className="flex items-center gap-1 p-1 rounded-xl self-start"
            style={{ background: 'var(--input-bg)', border: '1px solid var(--divider)' }}
            role="tablist"
            aria-label="Sıralama"
          >
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={mode === m.id}
                onClick={() => setMode(m.id)}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  mode === m.id ? 'btn-accent' : ''
                }`}
                style={mode === m.id ? undefined : { color: 'var(--text-secondary)' }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
              aria-hidden="true"
            />
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Örn. Minecraft, 10128407 veya @griffpatch"
              aria-label="Keşfet arama kutusu"
              className="glass-input w-full rounded-2xl pl-10 pr-4 py-3 text-sm"
            />
          </div>
          <button
            type="submit"
            className="btn-accent px-5 py-3 rounded-2xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ara
          </button>
          {activeQuery && (
            <button
              type="button"
              onClick={() => {
                setInputValue('');
                setActiveQuery('');
              }}
              className="btn-ghost px-4 py-3 rounded-2xl text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              Temizle
            </button>
          )}
        </form>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <ProjectCardSkeleton key={i} />
          ))}
        </div>
      ) : error ? (
        <div className="glass-panel rounded-3xl p-10 text-center">
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {error}
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="glass-panel rounded-3xl p-10 text-center space-y-2">
          <p className="font-display font-semibold">Sonuç bulunamadı</p>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            &ldquo;{activeQuery}&rdquo; aramasına uygun proje bulunamadı.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {items.map((proj) => (
            <ProjectCard
              key={proj.id}
              project={proj}
              onOpenProject={(id) => onNavigate({ view: 'project', id })}
              onOpenProfile={(username) => onNavigate({ view: 'profile', username })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
