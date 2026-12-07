import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SUBSCRIBED_PLANS } from '../data/presets';
import { LOCALE_OPTIONS } from './i18n';
import {
  buildEasyPreset,
  computeSubscriptionPace,
  EASY_CORE_PROVIDERS,
  getEasyWorkflows,
  incrementUsageCount,
} from './easyMode';

test('every locale exposes all 4 beginner workflows using only Gemini, ChatGPT, and Claude', () => {
  for (const opt of LOCALE_OPTIONS) {
    const workflows = getEasyWorkflows(opt.code);
    assert.equal(workflows.length, 4, `Expected 4 workflows for ${opt.code}`);
    for (const wf of workflows) {
      assert.ok(wf.title.trim().length > 0);
      assert.ok(wf.exampleBriefs.length >= 3);
      assert.equal(wf.roles.length, 3);
      for (const role of wf.roles) {
        assert.ok(
          EASY_CORE_PROVIDERS.includes(role.providerId),
          `Unexpected provider ${role.providerId} in ${opt.code}/${wf.id}`
        );
      }
    }
  }
});

test('buildEasyPreset maps each agent to the user default model for its subscribed plan', () => {
  const preset = buildEasyPreset('build_from_scratch', 'zh-CN', DEFAULT_SUBSCRIBED_PLANS);
  assert.equal(preset.topology, 'sequential');
  assert.equal(preset.agents.length, 3);
  assert.equal(preset.agents[0].providerId, 'gemini');
  assert.equal(preset.agents[1].providerId, 'chatgpt');
  assert.equal(preset.agents[2].providerId, 'claude');
  assert.equal(preset.agents[2].isJudge, true);
  assert.equal(preset.agents[2].modelId, 'Claude Sonnet 4.5');
});

test('computeSubscriptionPace detects near-limit Claude Pro and recommends highest-headroom AI', () => {
  // Claude Pro cap is 45 / 5h -> 36 used = 80% (near_limit)
  const summary = computeSubscriptionPace(DEFAULT_SUBSCRIBED_PLANS, {
    gemini: 4,
    chatgpt: 16,
    claude: 36,
  });

  assert.equal(summary.items.length, 3);
  assert.equal(summary.anyNearLimit, true);
  assert.equal(summary.recommendedProviderId, 'gemini');
  assert.equal(summary.tightestProviderId, 'claude');

  const claudeItem = summary.items.find((i) => i.providerId === 'claude');
  assert.ok(claudeItem);
  assert.equal(claudeItem.level, 'near_limit');
  assert.equal(claudeItem.remaining, 9);
});

test('incrementUsageCount clamps at zero and increments cleanly', () => {
  let usage = incrementUsageCount({}, 'claude', 1);
  assert.equal(usage.claude, 1);
  usage = incrementUsageCount(usage, 'claude', -5);
  assert.equal(usage.claude, 0);
});
