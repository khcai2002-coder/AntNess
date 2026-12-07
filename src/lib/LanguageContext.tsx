import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  getLocaleOption,
  getReplyLanguageDirective,
  isLocaleLoaded,
  resolveLocale,
  translate,
  type LocaleCode,
  type LocaleOption,
  type ReplyLanguageMode,
  type TranslationKey,
} from './i18n';
import { ensureLocaleLoaded } from './localeLoader';

const LOCALE_STORAGE_KEY = 'tandem_personal_locale_v1';
const REPLY_LANG_STORAGE_KEY = 'tandem_personal_reply_lang_mode_v1';

interface LanguageContextValue {
  locale: LocaleCode;
  dictVersion: number;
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
  const [dictVersion, setDictVersion] = useState(0);
  const [replyLanguageMode, setReplyLanguageModeState] =
    useState<ReplyLanguageMode>(loadInitialReplyMode);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage quota errors
    }

    if (isLocaleLoaded(locale)) return;
    let cancelled = false;
    void ensureLocaleLoaded(locale).then(() => {
      if (!cancelled) {
        setDictVersion((v) => v + 1);
      }
    });
    return () => {
      cancelled = true;
    };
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
      dictVersion,
      localeOption,
      setLocale: (next) => setLocaleState(resolveLocale(next)),
      replyLanguageMode,
      setReplyLanguageMode: setReplyLanguageModeState,
      replyLanguageDirective: getReplyLanguageDirective(locale, replyLanguageMode),
      t: (key, params) => {
        void dictVersion;
        return translate(locale, key, params);
      },
    };
  }, [locale, dictVersion, replyLanguageMode]);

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
