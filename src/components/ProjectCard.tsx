import { Eye, Heart, Star } from 'lucide-react';
import type { ScratchProjectSummary } from '../types/scratch';
import { formatCompactNumber } from '../utils/scratchHelpers';
import { Avatar, ProjectThumb } from './Media';

interface ProjectCardProps {
  project: ScratchProjectSummary;
  onOpenProject: (id: number) => void;
  onOpenProfile: (username: string) => void;
}

export function ProjectCard({ project, onOpenProject, onOpenProfile }: ProjectCardProps) {
  return (
    <article className="glass-panel glass-card-interactive rounded-2xl overflow-hidden flex flex-col group">
      <button
        type="button"
        onClick={() => onOpenProject(project.id)}
        className="w-full text-left overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2"
        aria-label={`${project.title} projesini aç`}
      >
        <div className="relative overflow-hidden">
          <ProjectThumb
            src={project.thumbnail}
            title={project.title}
            className="transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        </div>
      </button>

      <div className="p-3.5 flex flex-col gap-2.5 flex-1">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => onOpenProject(project.id)}
            className="font-display font-semibold text-sm leading-snug line-clamp-1 text-left w-full hover:underline cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
          >
            {project.title}
          </button>

          <button
            type="button"
            onClick={() => onOpenProfile(project.author)}
            className="mt-1.5 flex items-center gap-1.5 text-xs hover:underline cursor-pointer max-w-full"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Avatar src={project.authorAvatar} username={project.author} size="xs" className="w-4 h-4 rounded-md text-[9px]" />
            <span className="truncate">{project.author}</span>
          </button>
        </div>

        <div
          className="mt-auto pt-2.5 border-t flex items-center gap-3 text-[11px] font-mono-nums"
          style={{ borderColor: 'var(--divider)', color: 'var(--text-muted)' }}
        >
          <span className="inline-flex items-center gap-1" title="Görüntülenme">
            <Eye className="w-3 h-3" aria-hidden="true" />
            {formatCompactNumber(project.views)}
          </span>
          <span className="inline-flex items-center gap-1" title="Beğeni">
            <Heart className="w-3 h-3" aria-hidden="true" />
            {formatCompactNumber(project.loves)}
          </span>
          <span className="inline-flex items-center gap-1" title="Favori">
            <Star className="w-3 h-3" aria-hidden="true" />
            {formatCompactNumber(project.favorites)}
          </span>
        </div>
      </div>
    </article>
  );
}

export function ProjectCardSkeleton() {
  return (
    <div className="glass-panel rounded-2xl overflow-hidden">
      <div className="w-full aspect-[4/3] skeleton-glass" />
      <div className="p-3.5 space-y-2.5">
        <div className="h-4 w-4/5 rounded skeleton-glass" />
        <div className="h-3 w-1/2 rounded skeleton-glass" />
        <div className="h-3 w-2/3 rounded skeleton-glass pt-2" />
      </div>
    </div>
  );
}
