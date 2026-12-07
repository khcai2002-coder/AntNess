import { Code2, Sparkles } from 'lucide-react';
import { useLanguage } from '../lib/LanguageContext';
import type { UiMode } from '../types/harness';

interface WorkspaceModeBarProps {
  uiMode: UiMode;
  onChangeMode: (mode: UiMode) => void;
}

export function WorkspaceModeBar({ uiMode, onChangeMode }: WorkspaceModeBarProps) {
  const { t } = useLanguage();

  return (
    <div
      data-testid="workspace-mode-bar"
      className="mb-5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xs font-semibold text-slate-900 whitespace-nowrap">
          {t('uiModeLabel')}
        </span>
        <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
          ·
        </span>
        <span className="text-xs text-slate-600 truncate hidden sm:inline">
          {uiMode === 'easy' ? t('modeEasyTagline') : t('modeProTagline')}
        </span>
      </div>

      <div
        role="group"
        aria-label={t('uiModeLabel')}
        className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start sm:self-auto shrink-0"
      >
        <button
          type="button"
          onClick={() => onChangeMode('easy')}
          aria-pressed={uiMode === 'easy'}
          data-testid="mode-btn-easy"
          className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
            uiMode === 'easy'
              ? 'bg-white text-blue-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>{t('modeEasy')}</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMode('pro')}
          aria-pressed={uiMode === 'pro'}
          data-testid="mode-btn-pro"
          className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
            uiMode === 'pro'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Code2 className="h-3.5 w-3.5 shrink-0" />
          <span>{t('modePro')}</span>
        </button>
      </div>
    </div>
  );
}
