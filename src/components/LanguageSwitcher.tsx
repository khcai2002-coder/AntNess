import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { LOCALE_OPTIONS } from '../lib/i18n';
import { useLanguage } from '../lib/LanguageContext';

export function LanguageSwitcher() {
  const {
    locale,
    localeOption,
    setLocale,
    replyLanguageMode,
    setReplyLanguageMode,
    t,
  } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${t('languageSettingLabel')}: ${localeOption.nativeName}`}
        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
      >
        <Globe className="h-3.5 w-3.5 text-slate-500 shrink-0" />
        <span>{localeOption.shortLabel}</span>
        <ChevronDown
          className={`h-3 w-3 text-slate-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30 bg-slate-900/20 sm:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label={t('languageMenuTitle')}
            className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-72 max-h-[calc(100vh-5rem)] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg z-40"
          >
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
            <div className="text-xs font-semibold text-slate-900">
              {t('languageMenuTitle')}
            </div>
          </div>

          <div className="p-3 space-y-3">
            <div>
              <div className="px-1.5 mb-1.5 text-[11px] font-medium text-slate-500">
                {t('interfaceLanguage')}
              </div>
              <div
                role="radiogroup"
                aria-label={t('interfaceLanguage')}
                className="grid grid-cols-2 gap-1"
              >
                {LOCALE_OPTIONS.map((option) => {
                  const selected = option.code === locale;
                  return (
                    <button
                      key={option.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setLocale(option.code)}
                      className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs font-medium transition-colors text-left focus-visible:outline-2 focus-visible:outline-blue-600 ${
                        selected
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">{option.nativeName}</span>
                      {selected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3">
              <div className="px-1.5 mb-1.5 text-[11px] font-medium text-slate-500">
                {t('aiReplyLanguage')}
              </div>
              <div
                role="radiogroup"
                aria-label={t('aiReplyLanguage')}
                className="space-y-1.5"
              >
                <label className="flex items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="ai-reply-language"
                    checked={replyLanguageMode === 'match_ui'}
                    onChange={() => setReplyLanguageMode('match_ui')}
                    className="mt-0.5 h-3.5 w-3.5 border-slate-300 text-blue-600 focus:ring-blue-600 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-slate-900">
                      {t('aiReplyMatchUi', { language: localeOption.nativeName })}
                    </span>
                    <span className="block text-[11px] text-slate-500 leading-snug">
                      {t('aiReplyMatchUiDesc')}
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="ai-reply-language"
                    checked={replyLanguageMode === 'follow_brief'}
                    onChange={() => setReplyLanguageMode('follow_brief')}
                    className="mt-0.5 h-3.5 w-3.5 border-slate-300 text-blue-600 focus:ring-blue-600 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-slate-900">
                      {t('aiReplyFollowBrief')}
                    </span>
                    <span className="block text-[11px] text-slate-500 leading-snug">
                      {t('aiReplyFollowBriefDesc')}
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </div>
          </div>
        </>
      )}
    </div>
  );
}
