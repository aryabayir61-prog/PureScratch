import { useState } from 'react';
import { Code2, User } from 'lucide-react';

interface AvatarProps {
  src?: string;
  username: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeMap = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-24 h-24 text-2xl',
};

export function Avatar({ src, username, size = 'md', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const initial = username?.trim().charAt(0).toUpperCase() || '?';

  if (!src || failed) {
    return (
      <div
        className={`${sizeMap[size]} rounded-xl flex items-center justify-center font-display font-semibold shrink-0 select-none ${className}`}
        style={{
          background: 'linear-gradient(135deg, rgba(var(--accent-rgb), 0.25), rgba(var(--accent-rgb), 0.08))',
          border: '1px solid rgba(var(--accent-rgb), 0.25)',
          color: 'var(--text-primary)',
        }}
        aria-label={username}
      >
        {initial || <User className="w-1/2 h-1/2 opacity-70" />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={username}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeMap[size]} rounded-xl object-cover shrink-0 bg-black/5 dark:bg-white/5 ${className}`}
    />
  );
}

interface ProjectThumbProps {
  src: string;
  title: string;
  className?: string;
}

export function ProjectThumb({ src, title, className = '' }: ProjectThumbProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`w-full aspect-[4/3] flex flex-col items-center justify-center gap-2 p-4 text-center ${className}`}
        style={{
          background:
            'radial-gradient(circle at 25% 20%, rgba(var(--accent-rgb), 0.22), transparent 65%), var(--glass-bg-subtle)',
        }}
      >
        <Code2 className="w-7 h-7 accent-text opacity-80" />
        <span className="text-xs font-medium line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full aspect-[4/3] object-cover bg-black/5 dark:bg-white/5 ${className}`}
    />
  );
}
