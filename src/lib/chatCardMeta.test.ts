import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyChatReplyStage,
  estimateTokenCount,
  formatCardDurationSec,
  summarizePromptSnippet,
} from './chatCardMeta';

test('classifyChatReplyStage distinguishes Action, Request You, and Output cards', () => {
  assert.equal(
    classifyChatReplyStage({ content: '', isDispatching: true }),
    'action'
  );
  assert.equal(
    classifyChatReplyStage({ content: '', awaitingReply: true }),
    'request_you'
  );
  assert.equal(
    classifyChatReplyStage({ content: 'Some text', hasError: true }),
    'request_you'
  );
  assert.equal(
    classifyChatReplyStage({
      content: 'I drafted two database schemas.\n\nWhich option would you like to use?',
    }),
    'request_you'
  );
  assert.equal(
    classifyChatReplyStage({
      content: '已完成第一步分析，请选择你偏好的方案：\n1. 轻量 SQLite\n2. 完整 Postgres',
    }),
    'request_you'
  );
  assert.equal(
    classifyChatReplyStage({
      content: '为什么这样做？因为这样可以避免重复渲染。',
    }),
    'output'
  );
  assert.equal(
    classifyChatReplyStage({
      content: '你可能会问：要不要拆组件？答案是肯定的，我们已经拆分完成。',
    }),
    'output'
  );
  assert.equal(
    classifyChatReplyStage({
      content: '### Why use Context?\nSee https://example.com/docs?tab=state for benchmarks.',
    }),
    'output'
  );
  assert.equal(
    classifyChatReplyStage({
      content: 'Here is the complete refactored implementation:\n```ts\nconst ok = x ? 1 : 0;\n```\nAll checks passed.',
    }),
    'output'
  );
});

test('estimateTokenCount, formatCardDurationSec, and summarizePromptSnippet format card metadata', () => {
  assert.equal(estimateTokenCount(''), 0);
  assert.equal(estimateTokenCount('abcd'), 1);
  assert.equal(estimateTokenCount('12345678'), 2);

  assert.equal(formatCardDurationSec(undefined), '0.0 sec');
  assert.equal(formatCardDurationSec(1350), '1.4 sec');

  assert.equal(
    summarizePromptSnippet('hello   world\nfrom   antness', 20),
    'hello world from an…'
  );
});
