import type { ThemeAccentId, ThemeConfig } from '../types/scratch';

export interface ThemeAccentPreset {
  id: ThemeAccentId;
  label: string;
  accent: string;
  hover: string;
  contrast: string;
  rgb: string;
  orb1: string;
  orb2: string;
  orb3: string;
}

export const THEME_PRESETS: ThemeAccentPreset[] = [
  {
    id: 'crimson',
    label: 'Kırmızı',
    accent: '#e11d48',
    hover: '#be123c',
    contrast: '#ffffff',
    rgb: '225, 29, 72',
    orb1: 'rgba(225, 29, 72, 0.26)',
    orb2: 'rgba(244, 63, 94, 0.18)',
    orb3: 'rgba(251, 113, 133, 0.13)',
  },
  {
    id: 'violet',
    label: 'Scratch Moru',
    accent: '#7c3aed',
    hover: '#6d28d9',
    contrast: '#ffffff',
    rgb: '124, 58, 237',
    orb1: 'rgba(124, 58, 237, 0.26)',
    orb2: 'rgba(168, 85, 247, 0.18)',
    orb3: 'rgba(99, 102, 241, 0.14)',
  },
  {
    id: 'ocean',
    label: 'Okyanus',
    accent: '#0284c7',
    hover: '#0369a1',
    contrast: '#ffffff',
    rgb: '2, 132, 199',
    orb1: 'rgba(2, 132, 199, 0.25)',
    orb2: 'rgba(56, 189, 248, 0.16)',
    orb3: 'rgba(14, 165, 233, 0.14)',
  },
  {
    id: 'emerald',
    label: 'Zümrüt',
    accent: '#059669',
    hover: '#047857',
    contrast: '#ffffff',
    rgb: '5, 150, 105',
    orb1: 'rgba(5, 150, 105, 0.24)',
    orb2: 'rgba(16, 185, 129, 0.16)',
    orb3: 'rgba(52, 211, 153, 0.12)',
  },
  {
    id: 'amber',
    label: 'Kehribar',
    accent: '#d97706',
    hover: '#b45309',
    contrast: '#ffffff',
    rgb: '217, 119, 6',
    orb1: 'rgba(217, 119, 6, 0.24)',
    orb2: 'rgba(245, 158, 11, 0.16)',
    orb3: 'rgba(251, 146, 60, 0.12)',
  },
  {
    id: 'slate',
    label: 'Grafit',
    accent: '#475569',
    hover: '#334155',
    contrast: '#ffffff',
    rgb: '71, 85, 105',
    orb1: 'rgba(100, 116, 139, 0.22)',
    orb2: 'rgba(148, 163, 184, 0.14)',
    orb3: 'rgba(71, 85, 105, 0.14)',
  },
];

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  mode: 'dark',
  accent: 'violet',
  glassBlur: 20,
  glassOpacity: 0.64,
  reducedMotion: false,
};

const STORAGE_KEY = 'purescratch:theme:v1';

export function loadThemeConfig(): ThemeConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ThemeConfig>;
    const validAccent = THEME_PRESETS.some((p) => p.id === parsed.accent)
      ? (parsed.accent as ThemeAccentId)
      : DEFAULT_THEME_CONFIG.accent;
    return {
      mode: parsed.mode === 'light' ? 'light' : 'dark',
      accent: validAccent,
      glassBlur: Math.min(36, Math.max(8, Number(parsed.glassBlur) || 20)),
      glassOpacity: Math.min(0.92, Math.max(0.35, Number(parsed.glassOpacity) || 0.64)),
      reducedMotion: Boolean(parsed.reducedMotion),
    };
  } catch {
    return DEFAULT_THEME_CONFIG;
  }
}

export function saveThemeConfig(config: ThemeConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyThemeConfig(config: ThemeConfig): void {
  const root = document.documentElement;
  const preset = THEME_PRESETS.find((p) => p.id === config.accent) ?? THEME_PRESETS[1];

  root.classList.toggle('dark', config.mode === 'dark');
  root.classList.toggle('reduce-motion', config.reducedMotion);

  root.style.setProperty('--accent', preset.accent);
  root.style.setProperty('--accent-hover', preset.hover);
  root.style.setProperty('--accent-contrast', preset.contrast);
  root.style.setProperty('--accent-rgb', preset.rgb);
  root.style.setProperty('--orb-1', preset.orb1);
  root.style.setProperty('--orb-2', preset.orb2);
  root.style.setProperty('--orb-3', preset.orb3);
  root.style.setProperty('--glass-blur', `${config.glassBlur}px`);
  root.style.setProperty('--glass-opacity', String(config.glassOpacity));
}
