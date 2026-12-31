import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Newspaper,
  Search,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Avatar, ProjectThumb } from '../components/Media';
import { ProjectCard, ProjectCardSkeleton } from '../components/ProjectCard';
import type { ActiveRoute, FeaturedPayload, ScratchNewsItem } from '../types/scratch';
import { scratchApi } from '../utils/api';
import { safeExternalUrl } from '../utils/scratchHelpers';

interface HomeViewProps {
  onNavigate: (route: ActiveRoute) => void;
  onSearchSubmit: (query: string) => void;
}

export function HomeView({ onNavigate, onSearchSubmit }: HomeViewProps) {
  const [featured, setFeatured] = useState<FeaturedPayload | null>(null);
  const [loadingFeatured, setLoadingFeatured] = useState(true);
  const [featuredError, setFeaturedError] = useState<string | null>(null);
  const [news, setNews] = useState<ScratchNewsItem[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const carouselRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingFeatured(true);
    scratchApi
      .getFeatured()
      .then((data) => {
        if (!cancelled) {
          setFeatured(data);
          setFeaturedError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFeaturedError(err instanceof Error ? err.message : 'Projeler yüklenemedi.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingFeatured(false);
      });

    scratchApi
      .getNews()
      .then((data) => {
        if (!cancelled) setNews(data.items);
      })
      .catch(() => {
        if (!cancelled) setNews([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const scrollCarousel = (dir: -1 | 1) => {
    carouselRef.current?.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    onSearchSubmit(searchInput.trim());
  };

  const hasNews = news.length > 0;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Hero + Search */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-xl">
          <h1
            className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Scratch topluluğunu modern cam arayüzle keşfet
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Projeleri anında oynat, üreticilerin profillerini incele ve istediğin temayla özelleştir.
          </p>
        </div>

        <form onSubmit={handleSearch} className="w-full lg:w-[420px] flex items-center gap-2 shrink-0">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Proje adı, ID veya @kullanıcı..."
              aria-label="Proje, ID veya kullanıcı ara"
              className="glass-input w-full rounded-2xl pl-10 pr-4 py-3 text-sm"
            />
          </div>
          <button
            type="submit"
            className="btn-accent px-5 py-3 rounded-2xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ara
          </button>
        </form>
      </section>

      {/* Featured Projects Carousel (right up front!) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-xl font-bold">Öne Çıkan Projeler</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollCarousel(-1)}
              className="btn-ghost p-2 rounded-xl cursor-pointer hidden sm:flex"
              aria-label="Önceki projeler"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollCarousel(1)}
              className="btn-ghost p-2 rounded-xl cursor-pointer hidden sm:flex"
              aria-label="Sonraki projeler"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'explore', mode: 'trending' })}
              className="btn-ghost px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Tümünü Keşfet</span>
            </button>
          </div>
        </div>

        {loadingFeatured ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <ProjectCardSkeleton key={i} />
            ))}
          </div>
        ) : featuredError ? (
          <div className="glass-panel rounded-3xl p-8 text-center">
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {featuredError}
            </p>
          </div>
        ) : (
          <div
            ref={carouselRef}
            className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth"
            style={{ scrollbarWidth: 'thin' }}
          >
            {(featured?.featuredProjects ?? []).map((proj) => (
              <div key={proj.id} className="w-[260px] sm:w-[275px] shrink-0 snap-start">
                <ProjectCard
                  project={proj}
                  onOpenProject={(id) => onNavigate({ view: 'project', id })}
                  onOpenProfile={(username) => onNavigate({ view: 'profile', username })}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Creators + Optional Scratch News (zero empty rate-limit boxes!) */}
      <div className={`grid grid-cols-1 ${hasNews ? 'lg:grid-cols-12' : ''} gap-6 items-stretch`}>
        <section className={`${hasNews ? 'lg:col-span-7' : ''} glass-panel rounded-3xl p-5 sm:p-6 space-y-4`}>
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <Users className="w-4.5 h-4.5 accent-text" aria-hidden="true" />
              <span>Öne Çıkan Üreticiler</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'explore', mode: 'popular' })}
              className="text-xs font-semibold accent-text hover:underline inline-flex items-center gap-1 cursor-pointer group whitespace-nowrap"
            >
              <span>Projeler</span>
              <ArrowRight className="w-3.5 h-3.5 icon-hover-arrow" />
            </button>
          </div>

          {loadingFeatured ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-16 rounded-2xl skeleton-glass" />
              ))}
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 ${
                hasNews ? '' : 'lg:grid-cols-3'
              } gap-3`}
            >
              {(featured?.featuredCreators ?? []).map((creator) => (
                <button
                  key={creator.id}
                  type="button"
                  onClick={() => onNavigate({ view: 'profile', username: creator.username })}
                  className="p-3 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer group hover:-translate-y-0.5"
                  style={{
                    background: 'var(--glass-bg-subtle)',
                    border: '1px solid var(--divider)',
                  }}
                >
                  <Avatar src={creator.avatarUrl} username={creator.username} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold group-hover:underline truncate">
                      {creator.username}
                    </p>
                    <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                      {creator.country || (creator.scratchteam ? 'Scratch Takımı' : "Scratch'çi")}
                    </p>
                  </div>
                  <ArrowRight
                    className="w-3.5 h-3.5 shrink-0 opacity-60 icon-hover-arrow"
                    style={{ color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          )}
        </section>

        {hasNews && (
          <section className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                <Newspaper className="w-4.5 h-4.5 accent-text" aria-hidden="true" />
                <span>Scratch Haberleri</span>
              </h2>
              <a
                href="https://scratch.mit.edu/discuss/5/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold accent-text hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Tümü</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <ul className="divide-glass">
              {news.slice(0, 4).map((item) => {
                const href = safeExternalUrl(item.url) ?? 'https://scratch.mit.edu/discuss/';
                return (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block group space-y-1"
                    >
                      <h3 className="text-sm font-semibold group-hover:underline accent-text">
                        {item.headline}
                      </h3>
                      <p className="text-xs leading-relaxed line-clamp-3" style={{ color: 'var(--text-secondary)' }}>
                        {item.copy}
                      </p>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      {/* Most Viewed / Trending Grid */}
      {(featured?.trendingProjects?.length ?? 0) > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-bold">En Çok İlgi Görenler</h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'explore', mode: 'popular' })}
              className="text-xs font-semibold accent-text hover:underline inline-flex items-center gap-1 cursor-pointer group whitespace-nowrap"
            >
              <span>Popülerler</span>
              <ArrowRight className="w-3.5 h-3.5 icon-hover-arrow" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featured!.trendingProjects.slice(0, 8).map((proj) => (
              <ProjectCard
                key={`trend-${proj.id}`}
                project={proj}
                onOpenProject={(id) => onNavigate({ view: 'project', id })}
                onOpenProfile={(username) => onNavigate({ view: 'profile', username })}
              />
            ))}
          </div>
        </section>
      )}

      {/* Featured Studios (when available) */}
      {(featured?.featuredStudios?.length ?? 0) > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-bold">Öne Çıkan Stüdyolar</h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'studios' })}
              className="text-xs font-semibold accent-text hover:underline inline-flex items-center gap-1 cursor-pointer group whitespace-nowrap"
            >
              <span>Tüm Stüdyolar</span>
              <ArrowRight className="w-3.5 h-3.5 icon-hover-arrow" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featured!.featuredStudios.slice(0, 4).map((studio) => (
              <button
                key={studio.id}
                type="button"
                onClick={() => onNavigate({ view: 'studio', id: studio.id })}
                className="glass-panel glass-card-interactive rounded-2xl overflow-hidden text-left cursor-pointer"
              >
                <ProjectThumb src={studio.thumbnail} title={studio.title} />
                <div className="p-3.5">
                  <p className="font-display font-semibold text-sm line-clamp-1">{studio.title}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
