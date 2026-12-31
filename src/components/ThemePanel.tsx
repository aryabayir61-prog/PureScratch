import { Check, Moon, Sun, X } from 'lucide-react';
import type { ThemeConfig } from '../types/scratch';
import { DEFAULT_THEME_CONFIG, THEME_PRESETS } from '../utils/theme';

interface ThemePanelProps {
  open: boolean;
  config: ThemeConfig;
  onChange: (next: ThemeConfig) => void;
  onClose: () => void;
}

export function ThemePanel({ open, config, onChange, onClose }: ThemePanelProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Tema ve cam ayarları">
      <div
        className="absolute inset-0 bg-black/30 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="relative glass-panel-strong w-full max-w-sm h-full p-6 flex flex-col gap-6 overflow-y-auto animate-fade-up border-l"
        style={{ borderColor: 'var(--divider)' }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold">Görünüm ve Tema</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Renk paletini ve sıvı cam efektini özelleştir
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost p-2 rounded-xl cursor-pointer"
            aria-label="Tema panelini kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Light / Dark segmented switch */}
        <section className="space-y-2.5">
          <label className="text-xs font-semibold block" style={{ color: 'var(--text-secondary)' }}>
            Mod
          </label>
          <div
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl"
            style={{ background: 'var(--input-bg)', border: '1px solid var(--divider)' }}
          >
            <button
              type="button"
              onClick={() => onChange({ ...config, mode: 'light' })}
              className={`py-2 px-3 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-all cursor-pointer ${
                config.mode === 'light' ? 'btn-accent' : ''
              }`}
              style={config.mode === 'light' ? undefined : { color: 'var(--text-secondary)' }}
            >
              <Sun className="w-4 h-4" />
              <span>Açık</span>
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...config, mode: 'dark' })}
              className={`py-2 px-3 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-all cursor-pointer ${
                config.mode === 'dark' ? 'btn-accent' : ''
              }`}
              style={config.mode === 'dark' ? undefined : { color: 'var(--text-secondary)' }}
            >
              <Moon className="w-4 h-4" />
              <span>Koyu</span>
            </button>
          </div>
        </section>

        {/* Accent colors */}
        <section className="space-y-2.5">
          <label className="text-xs font-semibold block" style={{ color: 'var(--text-secondary)' }}>
            Vurgu Rengi
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            {THEME_PRESETS.map((preset) => {
              const selected = config.accent === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChange({ ...config, accent: preset.id })}
                  className="px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-sm font-medium transition-all cursor-pointer"
                  style={{
                    background: selected ? 'rgba(var(--accent-rgb), 0.14)' : 'var(--input-bg)',
                    border: selected
                      ? `1px solid ${preset.accent}`
                      : '1px solid var(--divider)',
                  }}
                  aria-pressed={selected}
                >
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                    style={{ background: preset.accent }}
                  >
                    {selected && <Check className="w-3 h-3 text-white" />}
                  </span>
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Glass blur slider */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="glass-blur-range" className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Cam Bulanıklığı
            </label>
            <span className="font-mono-nums" style={{ color: 'var(--text-muted)' }}>
              {config.glassBlur}px
            </span>
          </div>
          <input
            id="glass-blur-range"
            type="range"
            min={8}
            max={34}
            step={2}
            value={config.glassBlur}
            onChange={(e) => onChange({ ...config, glassBlur: Number(e.target.value) })}
            className="w-full glass-slider cursor-pointer"
          />
        </section>

        {/* Glass opacity slider */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="glass-opacity-range" className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Cam Yoğunluğu
            </label>
            <span className="font-mono-nums" style={{ color: 'var(--text-muted)' }}>
              %{Math.round(config.glassOpacity * 100)}
            </span>
          </div>
          <input
            id="glass-opacity-range"
            type="range"
            min={0.4}
            max={0.9}
            step={0.05}
            value={config.glassOpacity}
            onChange={(e) => onChange({ ...config, glassOpacity: Number(e.target.value) })}
            className="w-full glass-slider cursor-pointer"
          />
        </section>

        {/* Reduced motion */}
        <section
          className="pt-4 border-t flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--divider)' }}
        >
          <div>
            <p className="text-sm font-medium">Animasyonları azalt</p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Geçiş ve arka plan hareketlerini durdurur
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.reducedMotion}
            onClick={() => onChange({ ...config, reducedMotion: !config.reducedMotion })}
            className="w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0"
            style={{
              backgroundColor: config.reducedMotion ? 'var(--accent)' : 'var(--divider)',
            }}
            aria-label="Animasyonları azalt"
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
                config.reducedMotion ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </section>

        <div className="mt-auto pt-4 border-t" style={{ borderColor: 'var(--divider)' }}>
          <button
            type="button"
            onClick={() => onChange(DEFAULT_THEME_CONFIG)}
            className="btn-ghost w-full py-2.5 rounded-xl text-sm font-medium cursor-pointer"
          >
            Varsayılana Dön
          </button>
        </div>
      </aside>
    </div>
  );
}
