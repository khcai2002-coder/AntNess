import {
  isLocaleLoaded,
  registerLocaleMessages,
  type LocaleCode,
  type TranslationDict,
} from './i18n';
import {
  registerWorkspaceMessages,
  type WorkspaceTextKey,
} from './workspaceI18n';

type LocaleBundle = {
  messages: TranslationDict;
  workspaceMessages: Partial<Record<WorkspaceTextKey, string>>;
};

const inflightLoads = new Map<LocaleCode, Promise<void>>();

const LOCALE_IMPORTERS: Partial<
  Record<LocaleCode, () => Promise<LocaleBundle>>
> = {
  'zh-CN': () => import('./locales/zh-CN'),
  'zh-TW': () => import('./locales/zh-TW'),
  ja: () => import('./locales/ja'),
  ko: () => import('./locales/ko'),
  es: () => import('./locales/es'),
};

export function ensureLocaleLoaded(locale: LocaleCode): Promise<void> {
  if (locale === 'en' || isLocaleLoaded(locale)) {
    return Promise.resolve();
  }
  const existing = inflightLoads.get(locale);
  if (existing) return existing;

  const importer = LOCALE_IMPORTERS[locale];
  if (!importer) return Promise.resolve();

  const promise = importer()
    .then((bundle) => {
      registerLocaleMessages(locale, bundle.messages);
      registerWorkspaceMessages(locale, bundle.workspaceMessages);
    })
    .finally(() => {
      inflightLoads.delete(locale);
    });

  inflightLoads.set(locale, promise);
  return promise;
}
