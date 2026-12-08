import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getReplyLanguageDirective,
  LOCALE_OPTIONS,
  resolveLocale,
  translate,
  TRANSLATIONS,
  type TranslationKey,
} from './i18n';
import { ensureLocaleLoaded } from './localeLoader';
import { buildSubscriptionHandoffPacket } from './harnessEngine';

test('every supported locale defines 100% of translation keys with non-empty values', async () => {
  await Promise.all(LOCALE_OPTIONS.map((option) => ensureLocaleLoaded(option.code)));
  const baseKeys = Object.keys(TRANSLATIONS.en) as TranslationKey[];
  assert.ok(baseKeys.length > 100);

  for (const option of LOCALE_OPTIONS) {
    const dict = TRANSLATIONS[option.code];
    assert.ok(dict, `Missing dictionary for ${option.code}`);
    for (const key of baseKeys) {
      assert.equal(
        typeof dict[key],
        'string',
        `Missing key "${key}" in locale "${option.code}"`
      );
      assert.ok(
        dict[key].trim().length > 0,
        `Empty translation for "${key}" in locale "${option.code}"`
      );
    }
  }
});

test('resolveLocale normalizes browser language tags and falls back to English', () => {
  assert.equal(resolveLocale('zh-CN'), 'zh-CN');
  assert.equal(resolveLocale('zh-Hans'), 'zh-CN');
  assert.equal(resolveLocale('zh-TW'), 'zh-TW');
  assert.equal(resolveLocale('zh-HK'), 'zh-TW');
  assert.equal(resolveLocale('ja-JP'), 'ja');
  assert.equal(resolveLocale('ko-KR'), 'ko');
  assert.equal(resolveLocale('es-MX'), 'es');
  assert.equal(resolveLocale('fr-FR'), 'en');
  assert.equal(resolveLocale(undefined), 'en');
});

test('translate interpolates placeholders cleanly across locales', async () => {
  await Promise.all([ensureLocaleLoaded('zh-CN'), ensureLocaleLoaded('ja')]);
  assert.equal(
    translate('en', 'handoffStepsTab', { done: 2, total: 3 }),
    'Handoff Steps (2/3)'
  );
  assert.equal(
    translate('zh-CN', 'handoffStepsTab', { done: 2, total: 3 }),
    '交接步骤 (2/3)'
  );
  assert.equal(
    translate('ja', 'openPlanWeb', { plan: 'Claude' }),
    'Claude を開く'
  );
});

test('reply language directive integrates into subscription handoff packets when enabled', () => {
  const zhDirective = getReplyLanguageDirective('zh-CN', 'match_ui');
  assert.ok(zhDirective?.includes('简体中文'));

  const followBriefDirective = getReplyLanguageDirective('zh-CN', 'follow_brief');
  assert.equal(followBriefDirective, undefined);

  const packetWithLang = buildSubscriptionHandoffPacket({
    taskBrief: 'Review the authentication middleware.',
    agent: {
      name: 'Auditor',
      role: 'Security Reviewer',
      systemPrompt: 'Identify auth bugs.',
      handoffPolicy: 'full_trace',
    },
    topology: 'sequential',
    stageLabel: '1. Auditor',
    round: 1,
    contextDocs: [],
    completedSteps: [],
    replyLanguageDirective: zhDirective,
  });

  assert.ok(packetWithLang.includes('Write your response in 简体中文 (Simplified Chinese).'));

  const packetWithoutLang = buildSubscriptionHandoffPacket({
    taskBrief: 'Review the authentication middleware.',
    agent: {
      name: 'Auditor',
      role: 'Security Reviewer',
      systemPrompt: 'Identify auth bugs.',
      handoffPolicy: 'full_trace',
    },
    topology: 'sequential',
    stageLabel: '1. Auditor',
    round: 1,
    contextDocs: [],
    completedSteps: [],
    replyLanguageDirective: followBriefDirective,
  });

  assert.ok(!packetWithoutLang.includes('Write your response in'));
});

test('all supported locales localize chat step-card, dropzone, and upload limit workspace keys', async () => {
  const [zhCN, zhTW, ja, ko, es] = await Promise.all([
    import('./locales/zh-CN'),
    import('./locales/zh-TW'),
    import('./locales/ja'),
    import('./locales/ko'),
    import('./locales/es'),
  ]);

  const localeWorkspaceDicts = [
    { code: 'zh-CN', dict: zhCN.workspaceMessages },
    { code: 'zh-TW', dict: zhTW.workspaceMessages },
    { code: 'ja', dict: ja.workspaceMessages },
    { code: 'ko', dict: ko.workspaceMessages },
    { code: 'es', dict: es.workspaceMessages },
  ];

  const requiredWorkspaceKeys = [
    'cardBadgeAction',
    'cardBadgeOutput',
    'cardBadgeRequestYou',
    'cardStatusStreaming',
    'cardStatusRunning',
    'cardStatusNeedsYouManual',
    'cardStatusNeedsYouQuestion',
    'cardStatusCompleted',
    'cardTokensCount',
    'cardQuickReplyBtn',
    'dropZoneTitle',
    'dropZoneSubtitle',
    'composerPlaceholderDrop',
    'uploadTooLargeError',
    'uploadMaxCountError',
  ] as const;

  for (const { code, dict } of localeWorkspaceDicts) {
    for (const key of requiredWorkspaceKeys) {
      assert.equal(
        typeof dict[key],
        'string',
        `Missing workspace key "${key}" in locale "${code}"`
      );
      assert.ok(
        dict[key]!.trim().length > 0,
        `Empty workspace translation for "${key}" in locale "${code}"`
      );
    }
  }
});
