import { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

type StoredScheme = 'light' | 'dark' | null;

const STORAGE_KEY = 'color-scheme';

function readStoredScheme(): StoredScheme {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function getSystemScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function applyMetaColorScheme(content: 'light' | 'dark' | 'light dark'): void {
  if (typeof document === 'undefined') return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    document.head.appendChild(meta);
  }
  meta.content = content;
}

export function ThemeToggle() {
  const [stored, setStored] = useState<StoredScheme>(() =>
    typeof window !== 'undefined' ? readStoredScheme() : null
  );
  const [systemScheme, setSystemScheme] = useState<'light' | 'dark'>(() =>
    getSystemScheme()
  );

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = (e: MediaQueryListEvent) => {
      // Never delete stored preference on OS change; only update resolved system state.
      setSystemScheme(e.matches ? 'dark' : 'light');
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next =
          e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null;
        setStored(next);
        applyMetaColorScheme(next ?? 'light dark');
      }
    };

    mql.addEventListener('change', handleMediaChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      mql.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const renderedScheme: 'light' | 'dark' = stored ?? systemScheme;

  const handleToggle = useCallback(() => {
    const currentSystem = getSystemScheme();
    const currentRendered = stored ?? currentSystem;
    const target: 'light' | 'dark' =
      currentRendered === 'dark' ? 'light' : 'dark';

    if (target === currentSystem) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors and still apply scheme to meta tag.
      }
      setStored(null);
      applyMetaColorScheme('light dark');
    } else {
      try {
        window.localStorage.setItem(STORAGE_KEY, target);
      } catch {
        // Ignore storage errors and still apply scheme to meta tag.
      }
      setStored(target);
      applyMetaColorScheme(target);
    }
  }, [stored]);

  const isDark = renderedScheme === 'dark';
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <button
      type="button"
      data-testid="theme-toggle-btn"
      onClick={handleToggle}
      aria-label={label}
      title={label}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
    >
      {isDark ? (
        <Sun className="h-3.5 w-3.5 text-amber-400" />
      ) : (
        <Moon className="h-3.5 w-3.5" />
      )}
    </button>
  );
}
