import { ArrowLeft, ExternalLink, FolderOpen, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProjectThumb } from '../components/Media';
import { ProjectCard, ProjectCardSkeleton } from '../components/ProjectCard';
import type {
  ActiveRoute,
  ScratchProjectSummary,
  ScratchStudioSummary,
} from '../types/scratch';
import { scratchApi } from '../utils/api';
import { isValidScratchId } from '../utils/scratchHelpers';

interface StudiosViewProps {
  studioId?: number;
  onNavigate: (route: ActiveRoute) => void;
}

export function StudiosView({ studioId, onNavigate }: StudiosViewProps) {
  const [studioInput, setStudioInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [studios, setStudios] = useState<ScratchStudioSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState<ScratchStudioSummary | null>(null);
  const [projects, setProjects] = useState<ScratchProjectSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setInputError(null);

    if (studioId) {
      Promise.all([scratchApi.getStudio(studioId), scratchApi.getStudioProjects(studioId)])
        .then(([s, p]) => {
          if (!cancelled) {
            setDetail(s);
            setProjects(p.items);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setDetail(null);
            setProjects([]);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      scratchApi
        .exploreStudios('trending', 16)
        .then((res) => {
          if (!cancelled) setStudios(res.items);
        })
        .catch(() => {
          if (!cancelled) setStudios([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [studioId]);

  const handleOpenById = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = studioInput.replace(/.*studios\/(\d+).*/, '$1').trim();
    if (!isValidScratchId(cleaned)) {
      setInputError('Lütfen geçerli bir Scratch stüdyo ID numarası girin.');
      return;
    }
    setInputError(null);
    onNavigate({ view: 'studio', id: Number(cleaned) });
  };

  if (studioId) {
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="glass-panel rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'studios' })}
              className="btn-ghost p-2.5 rounded-xl shrink-0 cursor-pointer"
              aria-label="Stüdyolara dön"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-extrabold truncate">
                {detail?.title ?? `Stüdyo #${studioId}`}
              </h1>
              {detail?.description && (
                <p className="text-sm mt-1 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                  {detail.description}
                </p>
              )}
            </div>
          </div>
          <a
            href={`https://scratch.mit.edu/studios/${studioId}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-accent px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <span>Scratch&apos;te Aç</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <ProjectCardSkeleton key={i} />
            ))}
          </div>
        ) : projects.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {projects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                onOpenProject={(id) => onNavigate({ view: 'project', id })}
                onOpenProfile={(u) => onNavigate({ view: 'profile', username: u })}
              />
            ))}
          </div>
        ) : (
          <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
            <FolderOpen className="w-8 h-8 mx-auto accent-text opacity-80" />
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Bu stüdyodaki projeler Scratch üzerinden görüntülenebilir.
            </p>
            <a
              href={`https://scratch.mit.edu/studios/${studioId}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-accent inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold"
            >
              <span>Scratch&apos;te Aç</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">Stüdyolar</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            Bir Scratch stüdyo ID&apos;si veya bağlantısı girerek doğrudan açabilirsin.
          </p>
        </div>

        <form onSubmit={handleOpenById} className="flex items-center gap-2 max-w-lg">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
              aria-hidden="true"
            />
            <input
              type="text"
              value={studioInput}
              onChange={(e) => setStudioInput(e.target.value)}
              placeholder="Stüdyo ID veya scratch.mit.edu/studios/..."
              aria-label="Stüdyo ID"
              className="glass-input w-full rounded-2xl pl-10 pr-4 py-3 text-sm"
            />
          </div>
          <button
            type="submit"
            className="btn-accent px-5 py-3 rounded-2xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Aç
          </button>
        </form>
        {inputError && (
          <p className="text-xs text-rose-500" role="alert">
            {inputError}
          </p>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <ProjectCardSkeleton key={i} />
          ))}
        </div>
      ) : studios.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {studios.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onNavigate({ view: 'studio', id: s.id })}
              className="glass-panel glass-card-interactive rounded-2xl overflow-hidden text-left cursor-pointer"
            >
              <ProjectThumb src={s.thumbnail} title={s.title} />
              <div className="p-3.5 space-y-1">
                <p className="font-display font-semibold text-sm line-clamp-1">{s.title}</p>
                {typeof s.projectCount === 'number' && (
                  <p className="text-xs font-mono-nums" style={{ color: 'var(--text-muted)' }}>
                    {s.projectCount} proje
                  </p>
                )}
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
          <FolderOpen className="w-8 h-8 mx-auto accent-text opacity-80" />
          <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
            İstediğin stüdyonun ID numarasını yukarıya yazarak açabilirsin.
          </p>
        </div>
      )}
    </div>
  );
}
