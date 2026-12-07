import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceProjectTaskWorkflow,
  buildProjectExecutionContext,
  buildSkillDraftMarkdown,
  compileChatSubscriptionPrompt,
  compileLeadPlanningPrompt,
  compileProjectChatPrompt,
  computeProjectKnowledgeUsage,
  normalizeLinkUrl,
  parseGitHubSkillUrl,
  resolveAutoActiveAgent,
  summarizeReviewBoard,
} from './workspaceLogic';
import type {
  ProjectWorkspace,
  WorkspaceConnector,
  WorkspaceSkill,
} from '../types/harness';

test('parseGitHubSkillUrl handles short repo, blob URL, and raw URL', () => {
  const shortRes = parseGitHubSkillUrl('anthropics/skills/frontend-design');
  assert.equal(shortRes.valid, true);
  assert.equal(shortRes.owner, 'anthropics');
  assert.equal(shortRes.repo, 'skills');
  assert.equal(
    shortRes.rawUrl,
    'https://raw.githubusercontent.com/anthropics/skills/main/frontend-design/SKILL.md'
  );
  assert.equal(shortRes.suggestedName, 'Frontend Design');

  const blobRes = parseGitHubSkillUrl(
    'https://github.com/vercel-labs/agent-skills/blob/main/react-best-practices/SKILL.md'
  );
  assert.equal(blobRes.valid, true);
  assert.equal(
    blobRes.rawUrl,
    'https://raw.githubusercontent.com/vercel-labs/agent-skills/main/react-best-practices/SKILL.md'
  );

  const invalidRes = parseGitHubSkillUrl('not a valid github link');
  assert.equal(invalidRes.valid, false);
});

test('normalizeLinkUrl adds https protocol and rejects bare invalid strings', () => {
  const ok = normalizeLinkUrl('supabase.com/docs/guides/auth');
  assert.equal(ok.valid, true);
  assert.equal(ok.url, 'https://supabase.com/docs/guides/auth');

  const bad = normalizeLinkUrl('localhost_without_dot');
  assert.equal(bad.valid, false);
});

test('compileChatSubscriptionPrompt embeds attachments, active skills, and connected tools', () => {
  const skills: WorkspaceSkill[] = [
    {
      id: 'sk-1',
      name: 'Clean UI Design',
      description: 'Keep UI minimal',
      category: 'design',
      source: 'github',
      author: 'anthropics',
      enabled: true,
      instructions: 'Always keep layouts accessible and responsive.',
      updatedAt: '2026-12-07T00:00:00Z',
    },
  ];
  const connectors: WorkspaceConnector[] = [
    {
      id: 'conn-gh',
      name: 'GitHub',
      slug: 'github',
      category: 'code',
      description: 'Repos and PRs',
      capabilities: ['Read repository files', 'Open PR review'],
      connected: true,
      endpointOrRepo: 'me/tandem-app',
      permissionScope: 'read_write',
      docsUrl: 'https://github.com',
      updatedAt: '2026-12-07T00:00:00Z',
    },
  ];

  const packet = compileChatSubscriptionPrompt({
    message: 'Review this landing page mockup and schema.',
    attachments: [
      { id: 'a1', kind: 'image', name: 'mockup.png', mimeType: 'image/png' },
      {
        id: 'a2',
        kind: 'file',
        name: 'schema.sql',
        textContent: 'CREATE TABLE users (id uuid primary key);',
      },
      { id: 'a3', kind: 'link', name: 'supabase.com', url: 'https://supabase.com/docs' },
    ],
    priorMessages: [{ role: 'user', content: 'Hi Claude' }],
    activeSkills: skills,
    activeConnectors: connectors,
    replyLanguageDirective: 'Reply in Simplified Chinese.',
  });

  assert.match(packet, /\[ACTIVE SKILLS\]/);
  assert.match(packet, /Clean UI Design/);
  assert.match(packet, /\[CONNECTED TOOLS CONTEXT\]/);
  assert.match(packet, /me\/tandem-app/);
  assert.match(packet, /Photo Attached: mockup\.png/);
  assert.match(packet, /CREATE TABLE users/);
  assert.match(packet, /https:\/\/supabase\.com\/docs/);
  assert.match(packet, /Reply in Simplified Chinese\./);
});

test('buildProjectExecutionContext injects shared instructions, knowledge, skills, and connectors', () => {
  const project: ProjectWorkspace = {
    id: 'proj-1',
    name: 'Personal SaaS Builder',
    description: 'Multi-AI app builder',
    topology: 'sequential',
    maxRounds: 1,
    sharedInstructions: 'Always write TypeScript strict code with zero external paid APIs.',
    brief: 'Build a habit tracker app.',
    agents: [
      {
        id: 'ag-1',
        name: 'Planner',
        role: 'Architect',
        providerId: 'gemini',
        modelId: 'Gemini Pro',
        systemPrompt: 'Design the plan.',
        handoffPolicy: 'shared_context_only',
        thinkingDepth: 'medium',
        enabled: true,
      },
    ],
    knowledgeItems: [
      {
        id: 'kn-1',
        title: 'Design Spec',
        kind: 'note',
        content: 'Use clean neutral slate surfaces.',
        includedInRuns: true,
        updatedAt: '2026-12-07T00:00:00Z',
      },
      {
        id: 'kn-2',
        title: 'Old Notes',
        kind: 'note',
        content: 'Ignore this.',
        includedInRuns: false,
        updatedAt: '2026-12-07T00:00:00Z',
      },
    ],
    reviewTasks: [
      {
        id: 't1',
        title: 'Plan UI',
        summary: 'Draft layout',
        assignedProviderId: 'gemini',
        assignedAgentName: 'Planner',
        status: 'completed',
        updatedAt: '2026-12-07T00:00:00Z',
      },
      {
        id: 't2',
        title: 'Review Code',
        summary: 'Audit PR',
        assignedProviderId: 'claude',
        assignedAgentName: 'Reviewer',
        status: 'in_review',
        updatedAt: '2026-12-07T00:00:00Z',
      },
    ],
    enabledSkillIds: ['sk-1'],
    enabledConnectorIds: ['conn-sb'],
    updatedAt: '2026-12-07T00:00:00Z',
  };

  const skills: WorkspaceSkill[] = [
    {
      id: 'sk-1',
      name: 'React Best Practices',
      description: 'Clean hooks',
      category: 'coding',
      source: 'github',
      author: 'vercel-labs',
      enabled: true,
      instructions: 'Avoid unnecessary effects.',
      updatedAt: '2026-12-07T00:00:00Z',
    },
  ];
  const connectors: WorkspaceConnector[] = [
    {
      id: 'conn-sb',
      name: 'Supabase',
      slug: 'supabase',
      category: 'database',
      description: 'Postgres & Auth',
      capabilities: ['Inspect tables'],
      connected: true,
      endpointOrRepo: 'my-project.supabase.co',
      permissionScope: 'read',
      docsUrl: 'https://supabase.com',
      updatedAt: '2026-12-07T00:00:00Z',
    },
  ];

  const { preset, contextDocs } = buildProjectExecutionContext(project, skills, connectors);
  assert.equal(preset.name, 'Personal SaaS Builder');
  assert.equal(contextDocs.length, 4); // Shared Instructions + kn-1 + sk-1 + conn-sb
  assert.ok(contextDocs.some((d) => d.content.includes('TypeScript strict code')));
  assert.ok(contextDocs.some((d) => d.title.includes('React Best Practices')));
  assert.ok(contextDocs.some((d) => d.content.includes('my-project.supabase.co')));
  assert.ok(!contextDocs.some((d) => d.title.includes('Old Notes')));

  const board = summarizeReviewBoard(project.reviewTasks);
  assert.equal(board.total, 2);
  assert.equal(board.completionPercent, 50);
  assert.equal(board.pendingReviewCount, 1);

  const usage = computeProjectKnowledgeUsage(project);
  assert.ok(usage.totalTokens > 0);
  assert.ok(usage.percentUsed >= 1);
});

test('buildSkillDraftMarkdown produces valid YAML frontmatter and sections', () => {
  const md = buildSkillDraftMarkdown({
    name: 'Canva Brand Check',
    goal: 'Ensure typography and spacing match brand rules.',
    category: 'design',
  });
  assert.match(md, /^---/);
  assert.match(md, /name: "canva-brand-check"/);
  assert.match(md, /## Mandatory Rules/);
});

test('compileProjectChatPrompt embeds project shared instructions, knowledge, and review board tasks', () => {
  const project: ProjectWorkspace = {
    id: 'proj-chat-test',
    name: 'Habit App',
    description: 'Track habits',
    topology: 'sequential',
    maxRounds: 1,
    sharedInstructions: 'Always explain changes in plain language.',
    brief: 'Build a habit tracker.',
    agents: [],
    knowledgeItems: [
      {
        id: 'kn-1',
        title: 'schema.sql',
        kind: 'file',
        content: 'CREATE TABLE habits (id uuid primary key);',
        includedInRuns: true,
        updatedAt: '2026-12-07T00:00:00Z',
      },
    ],
    reviewTasks: [
      {
        id: 'rt-1',
        title: 'Supabase Auth Modal',
        summary: 'Add sign-in',
        assignedProviderId: 'chatgpt',
        assignedAgentName: 'Builder',
        status: 'in_review',
        updatedAt: '2026-12-07T00:00:00Z',
      },
    ],
    enabledSkillIds: [],
    enabledConnectorIds: [],
    updatedAt: '2026-12-07T00:00:00Z',
  };

  const targetAgent = {
    id: 'ag-review',
    name: 'UX & Security Reviewer',
    role: 'Reviewer (Claude Pro)',
    providerId: 'claude' as const,
    modelId: 'Claude Sonnet 4.5',
    systemPrompt: 'Audit every auth modal for missing validation and RLS gaps.',
    handoffPolicy: 'full_trace' as const,
    thinkingDepth: 'high' as const,
    enabled: true,
  };

  const compiled = compileProjectChatPrompt({
    project,
    targetAgent,
    message: 'Help me review the auth modal before approving.',
    attachments: [],
    priorMessages: [],
    activeSkills: [],
    activeConnectors: [],
    replyLanguageDirective: 'Reply in Simplified Chinese.',
  });

  assert.match(compiled, /\[PROJECT CONTEXT: Habit App\]/);
  assert.match(compiled, /\[ASSIGNED AGENT: UX & Security Reviewer — Reviewer \(Claude Pro\)\]/);
  assert.match(compiled, /Audit every auth modal for missing validation/);
  assert.match(compiled, /Always explain changes in plain language\./);
  assert.match(compiled, /CREATE TABLE habits/);
  assert.match(compiled, /\[in_review\] Supabase Auth Modal/);
  assert.match(compiled, /Help me review the auth modal before approving\./);
  assert.match(compiled, /Reply in Simplified Chinese\./);
});

test('resolveAutoActiveAgent and advanceProjectTaskWorkflow auto-switch agents as user confirms Nuphos cards', () => {
  const project: ProjectWorkspace = {
    id: 'proj-auto',
    name: 'Habit SaaS',
    description: 'Auto-switch test',
    topology: 'sequential',
    maxRounds: 1,
    sharedInstructions: 'Keep UI simple.',
    brief: 'Build habit tracker.',
    agents: [
      {
        id: 'ag-plan',
        name: 'Planner',
        role: 'Lead Planner',
        providerId: 'gemini',
        modelId: 'Gemini Pro',
        systemPrompt: 'Plan tasks.',
        handoffPolicy: 'shared_context_only',
        thinkingDepth: 'medium',
        enabled: true,
      },
      {
        id: 'ag-build',
        name: 'Builder',
        role: 'Code Builder',
        providerId: 'chatgpt',
        modelId: 'GPT-4.1',
        systemPrompt: 'Write code.',
        handoffPolicy: 'previous_output',
        thinkingDepth: 'high',
        enabled: true,
      },
      {
        id: 'ag-judge',
        name: 'Judge',
        role: 'UX Auditor',
        providerId: 'claude',
        modelId: 'Claude Sonnet 4.5',
        systemPrompt: 'Audit UX.',
        handoffPolicy: 'full_trace',
        thinkingDepth: 'high',
        enabled: true,
        isJudge: true,
      },
    ],
    knowledgeItems: [],
    reviewTasks: [
      {
        id: 't1',
        title: 'Choose Auth Mode',
        summary: 'Pick login strategy',
        kind: 'choice',
        assignedProviderId: 'chatgpt',
        assignedAgentName: 'Builder',
        status: 'in_review',
        updatedAt: '2026-12-07T00:00:00Z',
      },
      {
        id: 't2',
        title: 'Test Mobile Layout',
        summary: 'Verify 390px view',
        kind: 'test',
        assignedProviderId: 'claude',
        assignedAgentName: 'Judge',
        status: 'draft',
        updatedAt: '2026-12-07T00:00:00Z',
      },
    ],
    enabledSkillIds: [],
    enabledConnectorIds: [],
    autoSwitchAgents: true,
    updatedAt: '2026-12-07T00:00:00Z',
  };

  // Before confirmation: active agent automatically resolves to Builder (in_review task)
  const before = resolveAutoActiveAgent(project);
  assert.equal(before.agent?.id, 'ag-build');
  assert.equal(before.activeTask?.id, 't1');

  // Confirming t1 marks it completed, promotes t2 from draft -> in_progress, and switches nextAgent to Judge
  const advanced = advanceProjectTaskWorkflow({
    tasks: project.reviewTasks,
    agents: project.agents,
    completedTaskId: 't1',
    selectedOptionId: 'opt-google',
    reviewNote: 'Confirmed Google login',
  });
  assert.equal(advanced.completedTask?.status, 'completed');
  assert.equal(advanced.completedTask?.selectedOptionId, 'opt-google');
  assert.equal(advanced.nextTask?.id, 't2');
  assert.equal(advanced.nextTask?.status, 'in_progress');
  assert.equal(advanced.nextAgent?.id, 'ag-judge');

  // Lead Agent planning prompt includes completed & remaining task lists
  const planPrompt = compileLeadPlanningPrompt({
    project: { ...project, reviewTasks: advanced.tasks },
    leadAgent: project.agents[0],
    message: 'Plan the next analytics milestone.',
    attachments: [],
    priorMessages: [],
    activeSkills: [],
    activeConnectors: [],
  });
  assert.match(planPrompt, /LEAD AGENT PLANNING THREAD/);
  assert.match(planPrompt, /Choose Auth Mode/);
  assert.match(planPrompt, /Test Mobile Layout/);
});
