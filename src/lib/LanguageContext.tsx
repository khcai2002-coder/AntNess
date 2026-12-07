import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  getLocaleOption,
  getReplyLanguageDirective,
  resolveLocale,
  translate,
  type LocaleCode,
  type LocaleOption,
  type ReplyLanguageMode,
  type TranslationKey,
} from './i18n';

const LOCALE_STORAGE_KEY = 'tandem_personal_locale_v1';
const REPLY_LANG_STORAGE_KEY = 'tandem_personal_reply_lang_mode_v1';

interface LanguageContextValue {
  locale: LocaleCode;
  localeOption: LocaleOption;
  setLocale: (next: LocaleCode) => void;
  replyLanguageMode: ReplyLanguageMode;
  setReplyLanguageMode: (next: ReplyLanguageMode) => void;
  replyLanguageDirective: string | undefined;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function loadInitialLocale(): LocaleCode {
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved) return resolveLocale(saved);
    if (typeof navigator !== 'undefined' && navigator.language) {
      return resolveLocale(navigator.language);
    }
  } catch {
    // Ignore storage access failures
  }
  return 'en';
}

function loadInitialReplyMode(): ReplyLanguageMode {
  try {
    const saved = window.localStorage.getItem(REPLY_LANG_STORAGE_KEY);
    if (saved === 'match_ui' || saved === 'follow_brief') return saved;
  } catch {
    // Ignore storage access failures
  }
  return 'match_ui';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(loadInitialLocale);
  const [replyLanguageMode, setReplyLanguageModeState] =
    useState<ReplyLanguageMode>(loadInitialReplyMode);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage quota errors
    }
  }, [locale]);

  useEffect(() => {
    try {
      window.localStorage.setItem(REPLY_LANG_STORAGE_KEY, replyLanguageMode);
    } catch {
      // Ignore storage quota errors
    }
  }, [replyLanguageMode]);

  const value = useMemo<LanguageContextValue>(() => {
    const localeOption = getLocaleOption(locale);
    return {
      locale,
      localeOption,
      setLocale: (next) => setLocaleState(resolveLocale(next)),
      replyLanguageMode,
      setReplyLanguageMode: setReplyLanguageModeState,
      replyLanguageDirective: getReplyLanguageDirective(locale, replyLanguageMode),
      t: (key, params) => translate(locale, key, params),
    };
  }, [locale, replyLanguageMode]);

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
