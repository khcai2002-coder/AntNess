import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SUBSCRIBED_PLANS, SEEDED_RUN_HISTORY } from '../data/presets';
import {
  DEFAULT_CHATS,
  DEFAULT_CONNECTORS,
  DEFAULT_PROJECTS,
  DEFAULT_SKILLS,
} from '../data/workspaceSeeds';
import { createInitialWorkspaceState, workspaceReducer } from './workspaceState';

function makeState() {
  return createInitialWorkspaceState({
    plans: DEFAULT_SUBSCRIBED_PLANS,
    skills: DEFAULT_SKILLS,
    connectors: DEFAULT_CONNECTORS,
    projects: DEFAULT_PROJECTS,
    chats: DEFAULT_CHATS,
    runs: SEEDED_RUN_HISTORY,
  });
}

test('workspaceReducer creates chats, sends messages, and records assistant replies', () => {
  let state = makeState();
  const initialCount = state.chats.length;

  state = workspaceReducer(state, { type: 'NEW_CHAT', title: 'New Chat' });
  assert.equal(state.chats.length, initialCount + 1);
  const chatId = state.activeChatId!;

  state = workspaceReducer(state, {
    type: 'SEND_CHAT_MESSAGE',
    content: 'Audit our auth token validation flow',
    attachments: [],
    compiledPrompt: '[PROMPT] Audit our auth token validation flow',
  });
  const activeChat = state.chats.find((c) => c.id === chatId)!;
  assert.equal(activeChat.title, 'Audit our auth token validation flow');
  assert.equal(activeChat.messages.length, 1);
  assert.equal(activeChat.messages[0].awaitingReply, true);

  state = workspaceReducer(state, {
    type: 'SUBMIT_CHAT_REPLY',
    userMessageId: activeChat.messages[0].id,
    replyText: 'Looks solid with Origin check.',
    durationMs: 2450,
  });
  const updatedChat = state.chats.find((c) => c.id === chatId)!;
  assert.equal(updatedChat.messages.length, 2);
  assert.equal(updatedChat.messages[0].awaitingReply, false);
  assert.equal(updatedChat.messages[1].role, 'assistant');
  assert.equal(updatedChat.messages[1].durationMs, 2450);
});

test('workspaceReducer cascades skill deletion across projects and chats', () => {
  let state = makeState();
  const targetSkillId = state.skills[0].id;

  state = workspaceReducer(state, { type: 'DELETE_SKILL', skillId: targetSkillId });

  assert.equal(
    state.skills.some((s) => s.id === targetSkillId),
    false
  );
  for (const p of state.projects) {
    assert.equal(p.enabledSkillIds.includes(targetSkillId), false);
  }
  for (const c of state.chats) {
    assert.equal(c.activeSkillIds.includes(targetSkillId), false);
  }
});

test('workspaceReducer appends project artifacts and caps stored runs at 30', () => {
  let state = makeState();
  const projectId = state.activeProjectId;

  state = workspaceReducer(state, {
    type: 'APPEND_PROJECT_ARTIFACT',
    projectId,
    title: 'Deliverable.md',
    content: '# Final Plan',
  });

  const proj = state.projects.find((p) => p.id === projectId)!;
  assert.equal(proj.knowledgeItems[0].title, 'Deliverable.md');
  assert.equal(proj.knowledgeItems[0].kind, 'artifact');

  for (let i = 0; i < 35; i++) {
    state = workspaceReducer(state, {
      type: 'UPSERT_RUN',
      run: {
        ...SEEDED_RUN_HISTORY[0],
        id: `run-batch-${i}`,
      },
    });
  }
  assert.equal(state.runs.length, 30);
  assert.equal(state.selectedTraceRunId, 'run-batch-34');
});
