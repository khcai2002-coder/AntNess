import type {
  ChatAttachment,
  ContextDocument,
  HarnessAgent,
  HarnessPreset,
  ProjectReviewTask,
  ProjectWorkspace,
  ReviewTaskStatus,
  WorkspaceConnector,
  WorkspaceSkill,
} from '../types/harness';
import { estimateTokens } from './harnessEngine';

export interface ParsedGitHubSkillSource {
  valid: boolean;
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  rawUrl: string;
  htmlUrl: string;
  suggestedName: string;
  error?: string;
}

export function parseGitHubSkillUrl(input: string): ParsedGitHubSkillSource {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      valid: false,
      owner: '',
      repo: '',
      branch: 'main',
      filePath: 'SKILL.md',
      rawUrl: '',
      htmlUrl: '',
      suggestedName: '',
      error: 'Enter a GitHub repository (owner/repo) or SKILL.md URL.',
    };
  }

  // Raw GitHub URL
  const rawMatch = trimmed.match(
    /^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i
  );
  if (rawMatch) {
    const [, owner, repo, branch, filePath] = rawMatch;
    const baseName = filePath.split('/').slice(-2, -1)[0] || repo;
    return {
      valid: true,
      owner,
      repo,
      branch,
      filePath,
      rawUrl: trimmed,
      htmlUrl: `https://github.com/${owner}/${repo}/blob/${branch}/${filePath}`,
      suggestedName: formatSkillTitle(baseName),
    };
  }

  // Standard github.com/owner/repo(/blob/branch/path)?
  const ghBlobMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/#?]+)(?:\/(?:blob|tree)\/([^/]+)\/([^#?]+))?/i
  );
  if (ghBlobMatch) {
    const [, owner, rawRepo, branch = 'main', rawPath] = ghBlobMatch;
    const repo = rawRepo.replace(/\.git$/i, '');
    const cleanPath = rawPath
      ? rawPath.endsWith('.md')
        ? rawPath
        : `${rawPath.replace(/\/+$/, '')}/SKILL.md`
      : 'SKILL.md';
    const pathParts = cleanPath.split('/').filter(Boolean);
    const folderOrRepo =
      pathParts.length > 1 ? pathParts[pathParts.length - 2] : repo;
    return {
      valid: true,
      owner,
      repo,
      branch,
      filePath: cleanPath,
      rawUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${cleanPath}`,
      htmlUrl: `https://github.com/${owner}/${repo}/blob/${branch}/${cleanPath}`,
      suggestedName: formatSkillTitle(folderOrRepo),
    };
  }

  // Short form: owner/repo or owner/repo/path/to/skill
  const shortMatch = trimmed.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)(?:\/(.+))?$/);
  if (shortMatch) {
    const [, owner, rawRepo, subPath] = shortMatch;
    const repo = rawRepo.replace(/\.git$/i, '');
    const cleanPath = subPath
      ? subPath.endsWith('.md')
        ? subPath
        : `${subPath.replace(/\/+$/, '')}/SKILL.md`
      : 'SKILL.md';
    const pathParts = cleanPath.split('/').filter(Boolean);
    const folderOrRepo =
      pathParts.length > 1 ? pathParts[pathParts.length - 2] : repo;
    return {
      valid: true,
      owner,
      repo,
      branch: 'main',
      filePath: cleanPath,
      rawUrl: `https://raw.githubusercontent.com/${owner}/${repo}/main/${cleanPath}`,
      htmlUrl: `https://github.com/${owner}/${repo}/blob/main/${cleanPath}`,
      suggestedName: formatSkillTitle(folderOrRepo),
    };
  }

  return {
    valid: false,
    owner: '',
    repo: '',
    branch: 'main',
    filePath: 'SKILL.md',
    rawUrl: '',
    htmlUrl: '',
    suggestedName: '',
    error: 'Use owner/repo or a https://github.com/... link.',
  };
}

function formatSkillTitle(slug: string): string {
  return slug
    .replace(/\.md$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

export function buildSkillDraftMarkdown(input: {
  name: string;
  goal: string;
  category: WorkspaceSkill['category'];
}): string {
  const safeName = input.name.trim() || 'Custom AI Skill';
  const safeGoal = input.goal.trim() || 'Follow consistent high-quality engineering standards.';
  const slug = safeName
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return [
    '---',
    `name: "${slug || 'custom-skill'}"`,
    `category: "${input.category}"`,
    `description: "${safeGoal.replace(/"/g, "'")}"`,
    '---',
    '',
    `# ${safeName}`,
    '',
    '## Core Objective',
    safeGoal,
    '',
    '## Mandatory Rules',
    '1. Verify assumptions against the user brief and attached project knowledge before outputting code or plans.',
    '2. Keep outputs modular, actionable, and free of placeholder stubs or unverified claims.',
    '3. Flag edge cases, missing inputs, or trade-offs explicitly in a short review checklist.',
    '',
    '## Output Checklist',
    '- Clear step-by-step deliverable ready for direct handoff',
    '- Concrete verification steps the user can confirm immediately',
  ].join('\n');
}

export function buildSkillCreatorPrompt(input: {
  name: string;
  goal: string;
  category: WorkspaceSkill['category'];
  replyLanguageDirective?: string;
}): string {
  const lines = [
    '[SKILL AUTHORING REQUEST]',
    `Create a concise, reusable SKILL.md instruction file named "${input.name.trim() || 'Custom Skill'}" (category: ${input.category}).`,
    '',
    '[USER GOAL]',
    input.goal.trim(),
    '',
    '[FORMAT REQUIREMENTS]',
    '- Include YAML frontmatter (`name`, `description`).',
    '- Include clear sections: Core Principles, Do/Don’t Rules, and Verification Checklist.',
    '- Keep it under 400 words so it fits cleanly inside multi-AI subscription handoffs.',
  ];
  if (input.replyLanguageDirective) {
    lines.push('', input.replyLanguageDirective);
  }
  return lines.join('\n');
}

export function normalizeLinkUrl(raw: string): { valid: boolean; url: string; label: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, url: '', label: '' };
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!parsed.hostname.includes('.')) {
      return { valid: false, url: '', label: '' };
    }
    const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname;
    const label = `${parsed.hostname.replace(/^www\./, '')}${cleanPath}`.slice(0, 48);
    return { valid: true, url: parsed.toString(), label };
  } catch {
    return { valid: false, url: '', label: '' };
  }
}

export function compileChatSubscriptionPrompt(input: {
  message: string;
  attachments: ChatAttachment[];
  priorMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
  activeSkills: WorkspaceSkill[];
  activeConnectors: WorkspaceConnector[];
  replyLanguageDirective?: string;
}): string {
  const sections: string[] = [];

  if (input.activeSkills.length > 0) {
    const skillsBlock = input.activeSkills
      .map((s) => `### Skill: ${s.name}\n${s.instructions.trim()}`)
      .join('\n\n');
    sections.push(`[ACTIVE SKILLS]\n${skillsBlock}`);
  }

  if (input.activeConnectors.length > 0) {
    const connBlock = input.activeConnectors
      .map(
        (c) =>
          `- **${c.name}** (${c.permissionScope === 'read_write' ? 'Read/Write' : 'Read-only'})${
            c.endpointOrRepo ? ` — Target: ${c.endpointOrRepo}` : ''
          }: ${c.capabilities.join(', ')}`
      )
      .join('\n');
    sections.push(`[CONNECTED TOOLS CONTEXT]\n${connBlock}`);
  }

  const recentHistory = input.priorMessages.slice(-4);
  if (recentHistory.length > 0) {
    const histBlock = recentHistory
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content.trim()}`)
      .join('\n\n');
    sections.push(`[RECENT CONVERSATION CONTEXT]\n${histBlock}`);
  }

  if (input.attachments.length > 0) {
    const attLines = input.attachments.map((att) => {
      if (att.kind === 'image') {
        return `- [Photo Attached: ${att.name}] (Also attach this image directly in your subscribed AI web tab for vision analysis.)`;
      }
      if (att.kind === 'link') {
        return `- [Reference Link]: ${att.url ?? att.name}`;
      }
      const excerpt = att.textContent
        ? `\n\`\`\`\n${att.textContent.slice(0, 3000)}\n\`\`\``
        : ' (Binary file — upload directly in your AI web tab if needed.)';
      return `- [File Attached: ${att.name}]${excerpt}`;
    });
    sections.push(`[ATTACHMENTS]\n${attLines.join('\n')}`);
  }

  sections.push(`[USER MESSAGE]\n${input.message.trim()}`);

  if (input.replyLanguageDirective) {
    sections.push(`[LANGUAGE]\n${input.replyLanguageDirective}`);
  }

  return sections.join('\n\n');
}

export function compileProjectChatPrompt(input: {
  project: ProjectWorkspace;
  targetAgent?: HarnessAgent;
  message: string;
  attachments: ChatAttachment[];
  priorMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
  activeSkills: WorkspaceSkill[];
  activeConnectors: WorkspaceConnector[];
  replyLanguageDirective?: string;
}): string {
  const { project, targetAgent } = input;
  const projectHeader: string[] = [
    `[PROJECT CONTEXT: ${project.name}]`,
    `Workflow Mode: ${project.topology}`,
  ];

  if (targetAgent) {
    projectHeader.push(
      `[ASSIGNED AGENT: ${targetAgent.name} — ${targetAgent.role}]\nModel: ${targetAgent.modelId}\nAgent Instructions:\n${targetAgent.systemPrompt.trim()}`
    );
  }

  if (project.sharedInstructions.trim()) {
    projectHeader.push(`Shared Instructions:\n${project.sharedInstructions.trim()}`);
  }

  const includedKnowledge = project.knowledgeItems.filter((k) => k.includedInRuns);
  if (includedKnowledge.length > 0) {
    const knLines = includedKnowledge
      .slice(0, 6)
      .map(
        (k) =>
          `- ${k.title} [${k.kind}]: ${k.content.trim().slice(0, 400)}${
            k.content.trim().length > 400 ? '...' : ''
          }`
      );
    projectHeader.push(`Project Knowledge:\n${knLines.join('\n')}`);
  }

  if (project.reviewTasks.length > 0) {
    const taskLines = project.reviewTasks.map(
      (rt) => `- [${rt.status}] ${rt.title} (${rt.assignedAgentName})`
    );
    projectHeader.push(`Review Board Tasks:\n${taskLines.join('\n')}`);
  }

  const basePrompt = compileChatSubscriptionPrompt({
    message: input.message,
    attachments: input.attachments,
    priorMessages: input.priorMessages,
    activeSkills: input.activeSkills,
    activeConnectors: input.activeConnectors,
    replyLanguageDirective: input.replyLanguageDirective,
  });

  return `${projectHeader.join('\n\n')}\n\n${basePrompt}`;
}

/**
 * Converts a ProjectWorkspace (Claude Project Beta + Antigravity Agent Board)
 * into a HarnessPreset + ContextDocument[] so all shared instructions, project knowledge,
 * active skills, and connected tools flow cleanly into every AI's handoff packet.
 */
export function buildProjectExecutionContext(
  project: ProjectWorkspace,
  allSkills: WorkspaceSkill[],
  allConnectors: WorkspaceConnector[]
): { preset: HarnessPreset; contextDocs: ContextDocument[] } {
  const preset: HarnessPreset = {
    id: project.id,
    name: project.name,
    summary: project.description,
    topology: project.topology,
    maxRounds: project.maxRounds,
    defaultPrompt: project.brief,
    agents: project.agents,
  };

  const contextDocs: ContextDocument[] = [];

  if (project.sharedInstructions.trim()) {
    contextDocs.push({
      id: `${project.id}-shared-instructions`,
      title: 'Shared Project Instructions (Applies to Every AI)',
      category: 'constraints',
      content: project.sharedInstructions.trim(),
      includedInRuns: true,
      updatedAt: project.updatedAt,
    });
  }

  for (const item of project.knowledgeItems) {
    if (!item.includedInRuns) continue;
    const body = item.url
      ? `Reference URL: ${item.url}\n\n${item.content.trim()}`
      : item.content.trim();
    contextDocs.push({
      id: item.id,
      title: `${item.title} [${item.kind}]`,
      category: item.kind === 'artifact' ? 'code_snippet' : 'architecture',
      content: body,
      includedInRuns: true,
      updatedAt: item.updatedAt,
    });
  }

  const activeSkills = allSkills.filter(
    (s) => s.enabled && project.enabledSkillIds.includes(s.id)
  );
  if (activeSkills.length > 0) {
    contextDocs.push({
      id: `${project.id}-skills`,
      title: `Active Project Skills (${activeSkills.map((s) => s.name).join(', ')})`,
      category: 'rubric',
      content: activeSkills
        .map((s) => `### ${s.name}\n${s.instructions.trim()}`)
        .join('\n\n'),
      includedInRuns: true,
      updatedAt: project.updatedAt,
    });
  }

  const activeConnectors = allConnectors.filter(
    (c) => c.connected && project.enabledConnectorIds.includes(c.id)
  );
  if (activeConnectors.length > 0) {
    contextDocs.push({
      id: `${project.id}-connectors`,
      title: `Connected Tools (${activeConnectors.map((c) => c.name).join(', ')})`,
      category: 'architecture',
      content: activeConnectors
        .map(
          (c) =>
            `- **${c.name}**${c.endpointOrRepo ? ` (${c.endpointOrRepo})` : ''}: ${c.capabilities.join(', ')}`
        )
        .join('\n'),
      includedInRuns: true,
      updatedAt: project.updatedAt,
    });
  }

  return { preset, contextDocs };
}

export interface ReviewBoardSummary {
  total: number;
  byStatus: Record<ReviewTaskStatus, number>;
  completionPercent: number;
  pendingReviewCount: number;
}

export function summarizeReviewBoard(tasks: ProjectReviewTask[]): ReviewBoardSummary {
  const byStatus: Record<ReviewTaskStatus, number> = {
    draft: 0,
    in_progress: 0,
    in_review: 0,
    completed: 0,
  };
  for (const task of tasks) {
    byStatus[task.status] += 1;
  }
  const total = tasks.length;
  const completionPercent =
    total === 0 ? 0 : Math.round((byStatus.completed / total) * 100);
  return {
    total,
    byStatus,
    completionPercent,
    pendingReviewCount: byStatus.in_review,
  };
}

export function computeProjectKnowledgeUsage(
  project: ProjectWorkspace,
  contextCapacityTokens = 200000
): { totalTokens: number; percentUsed: number } {
  const includedText = [
    project.sharedInstructions,
    ...project.knowledgeItems
      .filter((k) => k.includedInRuns)
      .map((k) => `${k.title}\n${k.content}\n${k.url ?? ''}`),
  ].join('\n');
  const totalTokens = estimateTokens(includedText);
  const percentUsed = Math.min(
    100,
    Math.max(totalTokens > 0 ? 1 : 0, Math.round((totalTokens / contextCapacityTokens) * 100))
  );
  return { totalTokens, percentUsed };
}

export interface AutoActiveAgentResolution {
  agent: HarnessAgent | undefined;
  activeTask: ProjectReviewTask | undefined;
  reason: 'in_review_task' | 'in_progress_task' | 'next_draft_task' | 'judge_synthesis' | 'lead_agent';
}

function matchAgentForTask(
  agents: HarnessAgent[],
  task: ProjectReviewTask
): HarnessAgent | undefined {
  const enabled = agents.filter((a) => a.enabled);
  const pool = enabled.length > 0 ? enabled : agents;
  const byName = pool.find(
    (a) => a.name.trim().toLowerCase() === task.assignedAgentName.trim().toLowerCase()
  );
  if (byName) return byName;
  return pool.find((a) => a.providerId === task.assignedProviderId) ?? pool[0];
}

/**
 * Automatically selects which Project Agent should lead the Review Board Chat
 * based on the chosen workflow mode (Sequential, Parallel Council, Debate, Router)
 * and the current task progression.
 */
export function resolveAutoActiveAgent(
  project: ProjectWorkspace
): AutoActiveAgentResolution {
  const enabledAgents = project.agents.filter((a) => a.enabled);
  const pool = enabledAgents.length > 0 ? enabledAgents : project.agents;
  const leadAgent = pool[0];
  const judgeAgent = pool.find((a) => a.isJudge) ?? pool[pool.length - 1];

  // Prioritize items waiting for user confirmation/review, then active in_progress, then next draft
  const inReviewTask = project.reviewTasks.find((t) => t.status === 'in_review');
  if (inReviewTask) {
    return {
      agent: matchAgentForTask(pool, inReviewTask),
      activeTask: inReviewTask,
      reason: 'in_review_task',
    };
  }

  const inProgressTask = project.reviewTasks.find((t) => t.status === 'in_progress');
  if (inProgressTask) {
    return {
      agent: matchAgentForTask(pool, inProgressTask),
      activeTask: inProgressTask,
      reason: 'in_progress_task',
    };
  }

  const nextDraftTask = project.reviewTasks.find((t) => t.status === 'draft');
  if (nextDraftTask) {
    if (
      (project.topology === 'parallel_council' || project.topology === 'debate') &&
      project.reviewTasks.some((t) => t.status === 'completed') &&
      judgeAgent
    ) {
      return {
        agent: judgeAgent,
        activeTask: nextDraftTask,
        reason: 'judge_synthesis',
      };
    }
    return {
      agent: matchAgentForTask(pool, nextDraftTask),
      activeTask: nextDraftTask,
      reason: 'next_draft_task',
    };
  }

  // All tasks completed: route to Judge for final synthesis in council/debate, or Lead Agent for next planning
  if (
    (project.topology === 'parallel_council' || project.topology === 'debate') &&
    judgeAgent
  ) {
    return {
      agent: judgeAgent,
      activeTask: undefined,
      reason: 'judge_synthesis',
    };
  }

  return {
    agent: leadAgent,
    activeTask: undefined,
    reason: 'lead_agent',
  };
}

export interface AdvanceTaskWorkflowResult {
  tasks: ProjectReviewTask[];
  completedTask: ProjectReviewTask | undefined;
  nextTask: ProjectReviewTask | undefined;
  nextAgent: HarnessAgent | undefined;
}

/**
 * Confirms/completes a user decision or test card, then automatically promotes the next
 * pending task (draft -> in_progress, or next in_progress -> in_review) and determines
 * the next AI agent to switch the chat to.
 */
export function advanceProjectTaskWorkflow(input: {
  tasks: ProjectReviewTask[];
  agents: HarnessAgent[];
  completedTaskId: string;
  selectedOptionId?: string;
  customAnswer?: string;
  reviewNote?: string;
  nowIso?: string;
}): AdvanceTaskWorkflowResult {
  const now = input.nowIso ?? new Date().toISOString();
  let completedTask: ProjectReviewTask | undefined;

  const updated = input.tasks.map((task) => {
    if (task.id !== input.completedTaskId) return task;
    const nextTask: ProjectReviewTask = {
      ...task,
      status: 'completed',
      selectedOptionId: input.selectedOptionId ?? task.selectedOptionId,
      customAnswer:
        input.customAnswer !== undefined ? input.customAnswer : task.customAnswer,
      reviewNote: input.reviewNote ?? task.reviewNote,
      testChecklist: task.testChecklist
        ? task.testChecklist.map((item) => ({ ...item, checked: true }))
        : task.testChecklist,
      updatedAt: now,
    };
    completedTask = nextTask;
    return nextTask;
  });

  // Find next actionable item; if only draft tasks remain, promote the first draft to in_review/in_progress
  let nextTask =
    updated.find((t) => t.status === 'in_review') ??
    updated.find((t) => t.status === 'in_progress');

  let finalTasks = updated;
  if (!nextTask) {
    const firstDraft = updated.find((t) => t.status === 'draft');
    if (firstDraft) {
      const promotedStatus: ReviewTaskStatus =
        firstDraft.kind === 'choice' || firstDraft.kind === 'confirm'
          ? 'in_review'
          : 'in_progress';
      finalTasks = updated.map((t) =>
        t.id === firstDraft.id ? { ...t, status: promotedStatus, updatedAt: now } : t
      );
      nextTask = finalTasks.find((t) => t.id === firstDraft.id);
    }
  }

  const enabled = input.agents.filter((a) => a.enabled);
  const pool = enabled.length > 0 ? enabled : input.agents;
  const nextAgent = nextTask ? matchAgentForTask(pool, nextTask) : pool[0];

  return {
    tasks: finalTasks,
    completedTask,
    nextTask,
    nextAgent,
  };
}

export function compileLeadPlanningPrompt(input: {
  project: ProjectWorkspace;
  leadAgent?: HarnessAgent;
  message: string;
  attachments: ChatAttachment[];
  priorMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
  activeSkills: WorkspaceSkill[];
  activeConnectors: WorkspaceConnector[];
  replyLanguageDirective?: string;
}): string {
  const { project, leadAgent } = input;
  const completed = project.reviewTasks.filter((t) => t.status === 'completed');
  const remaining = project.reviewTasks.filter((t) => t.status !== 'completed');

  const planningBrief = [
    `[LEAD AGENT PLANNING THREAD — ${project.name}]`,
    `You are acting as the Lead Planning Agent (${leadAgent?.name ?? 'Lead Planner'}) coordinating a ${project.topology} multi-AI team.`,
    `Completed Milestones (${completed.length}): ${
      completed.map((t) => t.title).join('; ') || 'None yet'
    }`,
    `Remaining Confirmation / Test Tasks (${remaining.length}): ${
      remaining.map((t) => `[${t.status}] ${t.title}`).join('; ') || 'All current tasks finished'
    }`,
    `Instructions: Help the user plan the remaining tasks, propose clear decision choices or test checklists for user confirmation, and specify which team agent should execute each step.`,
  ].join('\n');

  const compiled = compileProjectChatPrompt({
    project,
    targetAgent: leadAgent,
    message: input.message,
    attachments: input.attachments,
    priorMessages: input.priorMessages,
    activeSkills: input.activeSkills,
    activeConnectors: input.activeConnectors,
    replyLanguageDirective: input.replyLanguageDirective,
  });

  return `${planningBrief}\n\n${compiled}`;
}
