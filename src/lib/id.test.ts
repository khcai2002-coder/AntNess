import test from 'node:test';
import assert from 'node:assert/strict';
import { createId } from './id';

test('createId generates prefixed unique IDs with zero collisions across tight loops', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    const id = createId('msg');
    assert.match(id, /^msg-[a-z0-9-]+$/);
    assert.equal(seen.has(id), false);
    seen.add(id);
  }
  assert.equal(seen.size, 1000);
});
