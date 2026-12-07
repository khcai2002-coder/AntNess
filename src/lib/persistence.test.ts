import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CHATS, DEFAULT_PROJECTS } from '../data/workspaceSeeds';
import {
  safeWriteStorage,
  stripHeavyAttachmentPreviewsFromChats,
  stripHeavyAttachmentPreviewsFromProjects,
} from './persistence';

test('safeWriteStorage compacts heavy image previews on QuotaExceededError and emits warning', () => {
  const chatsWithImage = [
    {
      ...DEFAULT_CHATS[0],
      messages: [
        {
          id: 'm1',
          role: 'user' as const,
          providerId: 'claude' as const,
          modelId: 'Claude Sonnet 4.5',
          content: 'Inspect mockup',
          attachments: [
            {
              id: 'img-1',
              kind: 'image' as const,
              name: 'mockup.png',
              mimeType: 'image/png',
              sizeBytes: 900_000,
              previewUrl: 'data:image/png;base64,' + 'A'.repeat(250_000),
            },
          ],
          createdAt: '2026-12-07T00:00:00Z',
        },
      ],
    },
  ];

  const store = new Map<string, string>();
  const warnings: string[] = [];

  const quotaStorage = {
    setItem(key: string, value: string) {
      if (value.length > 50_000) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(key, value);
    },
  };

  const ok = safeWriteStorage('chats', chatsWithImage, {
    storage: quotaStorage,
    compact: stripHeavyAttachmentPreviewsFromChats,
    onWarning: (msg) => warnings.push(msg),
  });

  assert.equal(ok, true);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /omitted from saved history/);

  const saved = JSON.parse(store.get('chats')!);
  assert.equal(saved[0].messages[0].content, 'Inspect mockup');
  assert.equal(saved[0].messages[0].attachments[0].previewUrl, undefined);
  assert.equal(saved[0].messages[0].attachments[0].previewStripped, true);
});

test('safeWriteStorage surfaces warning when even compacted payload fails to write', () => {
  const warnings: string[] = [];
  const alwaysFailingStorage = {
    setItem() {
      throw new Error('Disk full');
    },
  };

  const ok = safeWriteStorage('projects', DEFAULT_PROJECTS, {
    storage: alwaysFailingStorage,
    compact: stripHeavyAttachmentPreviewsFromProjects,
    onWarning: (msg) => warnings.push(msg),
  });

  assert.equal(ok, false);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Disk full/);
});
