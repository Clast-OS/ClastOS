import { useShallow } from 'zustand/react/shallow';
import { useThemeStore } from '../stores/themeStore';
import { getAllThemes } from '../lib/themes';

export function ThemeSelector() {
  const { activeThemeId, setTheme } = useThemeStore(
    useShallow((s) => ({ activeThemeId: s.activeThemeId, setTheme: s.setTheme }))
  );
  const themes = getAllThemes();

  return (
    <div className="flex flex-wrap gap-3">
      {themes.map((t) => {
        const active = t.id === activeThemeId;
        return (
          <button
            key={t.id}
            onClick={() => setTheme(t.id)}
            className={`flex flex-col items-center gap-2 px-4 py-3 rounded-[6px] border transition-all ${
              active
                ? 'border-[var(--color-accent)] bg-[var(--color-accent-muted)]'
                : 'hover:bg-[var(--color-hover)]'
            }`}
            style={{ borderColor: active ? 'var(--color-accent)' : 'var(--color-border)' }}
          >
            <div className="flex gap-[3px]">
              <div className="w-5 h-5 rounded-[3px]" style={{ background: 'var(--color-base)' }} />
              <div className="w-5 h-5 rounded-[3px]" style={{ background: 'var(--color-surface)' }} />
              <div className="w-5 h-5 rounded-[3px]" style={{ background: 'var(--color-elevated)' }} />
            </div>
            <div className="text-xs" style={{
              color: active ? 'var(--color-accent)' : 'var(--color-text-secondary)',
              fontWeight: active ? 600 : 400,
            }}>
              {t.name}
            </div>
          </button>
        );
      })}
    </div>
  );
}