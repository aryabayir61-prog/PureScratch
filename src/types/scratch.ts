export interface ScratchProjectSummary {
  id: number;
  title: string;
  author: string;
  authorId?: number;
  authorAvatar?: string;
  thumbnail: string;
  views: number;
  loves: number;
  favorites: number;
  remixes: number;
  sharedAt?: string;
  modifiedAt?: string;
  source?: 'scratch' | 'trampoline';
}

export interface ScratchProjectDetail extends ScratchProjectSummary {
  instructions: string;
  description: string;
  commentsAllowed: boolean;
  isPublished: boolean;
  createdAt?: string;
  remixParent?: number | null;
  remixRoot?: number | null;
  authorJoined?: string;
  authorScratchTeam?: boolean;
}

export interface ScratchUserProfile {
  id: number;
  username: string;
  scratchteam: boolean;
  joined: string;
  country: string;
  bio: string;
  status: string;
  avatarUrl: string;
  ocularStatus?: string;
  ocularColor?: string | null;
  source?: 'scratch' | 'trampoline';
}

export interface ScratchStudioSummary {
  id: number;
  title: string;
  description?: string;
  thumbnail: string;
  projectCount?: number;
  followerCount?: number;
  commentCount?: number;
  host?: number;
  openToAll?: boolean;
  createdAt?: string;
  modifiedAt?: string;
}

export interface ScratchNewsItem {
  id: number;
  headline: string;
  copy: string;
  url: string;
  image?: string;
  stamp?: string;
}

export interface ScratchComment {
  id: string;
  author: string;
  authorId?: number;
  avatarUrl: string;
  content: string;
  datetime: string;
  parentId?: string | null;
  replyCount?: number;
  replies: ScratchComment[];
}

export interface ScratchMessageItem {
  id: number;
  type: string;
  actorUsername: string;
  datetimeCreated: string;
  projectId?: number;
  projectTitle?: string;
  studioId?: number;
  studioTitle?: string;
  commentFragment?: string;
  commentObjTitle?: string;
  commentObjId?: number;
  commentType?: number;
}

export interface AuthUser {
  username: string;
  id: number;
  avatarUrl: string;
  scratchteam: boolean;
  authMode: 'scratch-auth' | 'scratch-direct';
  token: string;
}

export interface FeaturedPayload {
  featuredProjects: ScratchProjectSummary[];
  trendingProjects: ScratchProjectSummary[];
  featuredStudios: ScratchStudioSummary[];
  featuredCreators: ScratchUserProfile[];
  source: 'scratch' | 'trampoline';
}

export type ThemeAccentId =
  | 'crimson'
  | 'violet'
  | 'ocean'
  | 'emerald'
  | 'amber'
  | 'slate';

export type ThemeMode = 'dark' | 'light';

export interface ThemeConfig {
  mode: ThemeMode;
  accent: ThemeAccentId;
  glassBlur: number;
  glassOpacity: number;
  reducedMotion: boolean;
}

export type ActiveRoute =
  | { view: 'home' }
  | { view: 'explore'; query?: string; mode?: 'trending' | 'popular' | 'recent' }
  | { view: 'project'; id: number }
  | { view: 'profile'; username: string }
  | { view: 'studio'; id: number }
  | { view: 'studios' }
  | { view: 'messages' };
