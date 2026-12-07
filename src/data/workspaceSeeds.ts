import type {
  ChatSession,
  ProjectWorkspace,
  WorkspaceConnector,
  WorkspaceSkill,
} from '../types/harness';

export const DEFAULT_SKILLS: WorkspaceSkill[] = [
  {
    id: 'skill-frontend-design',
    name: 'Frontend UI Polish',
    description:
      'Enforces crisp visual hierarchy, accessible contrast, responsive mobile layouts, and clean Tailwind styling.',
    category: 'design',
    source: 'github',
    sourceUrl: 'https://github.com/anthropics/skills/blob/main/frontend-design/SKILL.md',
    author: 'anthropics/skills',
    enabled: true,
    instructions: `---
name: "frontend-ui-polish"
description: "Keep layouts balanced, responsive, and free of cluttered nested boxes."
---

# Frontend UI Polish
- Maintain a clear single focal point per viewport and consistent spacing rhythm.
- Ensure WCAG AA text contrast and mobile touch targets >= 44px.
- Never output placeholder buttons or unwired interactive handlers.`,
    updatedAt: '2026-12-06T18:30:00Z',
  },
  {
    id: 'skill-react-architecture',
    name: 'React & TypeScript Best Practices',
    description:
      'Keeps business logic decoupled from UI components, avoids redundant effects, and enforces strict TypeScript types.',
    category: 'coding',
    source: 'github',
    sourceUrl:
      'https://github.com/vercel-labs/agent-skills/blob/main/react-best-practices/SKILL.md',
    author: 'vercel-labs/agent-skills',
    enabled: true,
    instructions: `---
name: "react-typescript-best-practices"
description: "Modular React architecture with pure logic modules and strict typing."
---

# React & TypeScript Best Practices
- Place pure calculations and state transitions in dedicated src/lib/*.ts modules.
- Derive state directly during render instead of cascading useEffect hooks.
- Always handle empty, loading, and validation error states cleanly.`,
    updatedAt: '2026-12-06T14:15:00Z',
  },
  {
    id: 'skill-supabase-postgres',
    name: 'Supabase Schema & RLS Guard',
    description:
      'Requires row-level security policies, safe indexes, and idempotent SQL migrations for every Supabase table.',
    category: 'review',
    source: 'github',
    sourceUrl:
      'https://github.com/supabase/agent-skills/blob/main/postgres-best-practices/SKILL.md',
    author: 'supabase/agent-skills',
    enabled: true,
    instructions: `---
name: "supabase-rls-guard"
description: "Ensure Postgres schemas ship with RLS enabled and explicit access rules."
---

# Supabase Schema & RLS Guard
- Enable Row Level Security (RLS) on every user-owned table by default.
- Never expose service_role keys in frontend code.
- Include rollback or idempotent IF NOT EXISTS guards in migration scripts.`,
    updatedAt: '2026-12-05T10:00:00Z',
  },
  {
    id: 'skill-beginner-explainer',
    name: 'Beginner-Friendly Step Guide',
    description:
      'AI-authored personal skill that explains every generated code change in plain language with copy-paste steps.',
    category: 'workflow',
    source: 'ai_created',
    author: 'Personal AI Draft (Claude Pro)',
    enabled: false,
    instructions: `---
name: "beginner-friendly-step-guide"
description: "Explain technical steps simply without skipping exact file paths or commands."
---

# Beginner-Friendly Step Guide
- Start with a 2-sentence plain-language summary of what changed and why.
- Number every setup action so a non-programmer can follow without guesswork.
- Highlight any risky action before asking the user to run it.`,
    updatedAt: '2026-12-07T08:00:00Z',
  },
];

export const GITHUB_SKILL_DIRECTORY = [
  {
    repoPath: 'anthropics/skills/webapp-testing',
    name: 'Webapp Testing Checklist',
    description: 'Structured browser & edge-case verification prompts for web apps.',
    category: 'review' as const,
    instructions: `---
name: "webapp-testing"
description: "Verify critical user flows, empty states, and console cleanliness."
---

# Webapp Testing Checklist
- Verify core create/edit/delete journeys survive a full page reload.
- Check both desktop (1440px) and mobile (390px) viewports for horizontal overflow.
- Report zero console errors and verify form validation messages.`,
  },
  {
    repoPath: 'supabase/agent-skills/edge-functions',
    name: 'Supabase Edge Functions',
    description: 'TypeScript Deno Edge Function patterns with JWT verification and CORS.',
    category: 'coding' as const,
    instructions: `---
name: "supabase-edge-functions"
description: "Secure Supabase Edge Function template with CORS and auth validation."
---

# Supabase Edge Functions
- Always validate Authorization headers before mutating database rows.
- Handle OPTIONS preflight requests cleanly and return typed JSON responses.`,
  },
  {
    repoPath: 'canva/design-skills/brand-layout',
    name: 'Canva Brand & Layout Spec',
    description: 'Translates Canva brand palettes and typography into web tokens.',
    category: 'design' as const,
    instructions: `---
name: "canva-brand-layout"
description: "Map Canva brand colors, fonts, and asset aspect ratios directly to CSS."
---

# Canva Brand & Layout Spec
- Preserve exact primary, neutral, and accent roles (60-30-10 balance).
- Match exported hero/card aspect ratios to avoid image distortion.`,
  },
];

export const DEFAULT_CONNECTORS: WorkspaceConnector[] = [
  {
    id: 'conn-github',
    name: 'GitHub',
    slug: 'github',
    category: 'code',
    description:
      'Reference repositories, pull requests, issues, and sync SKILL.md files via signed-in gh CLI or repo context.',
    capabilities: ['Read repo structure', 'Review PR diffs', 'Sync SKILL.md files'],
    connected: true,
    accountLabel: 'personal-github',
    endpointOrRepo: 'github.com/personal/my-saas-app',
    permissionScope: 'read_write',
    docsUrl: 'https://github.com/settings/apps',
    updatedAt: '2026-12-06T20:10:00Z',
  },
  {
    id: 'conn-supabase',
    name: 'Supabase',
    slug: 'supabase',
    category: 'database',
    description:
      'Share Postgres table schemas, Auth rules, and Edge Function context with your planning and coding AIs.',
    capabilities: ['Schema & RLS context', 'SQL migration review', 'Auth flow config'],
    connected: true,
    accountLabel: 'prod-workspace',
    endpointOrRepo: 'https://personal-app.supabase.co',
    permissionScope: 'read',
    docsUrl: 'https://supabase.com/dashboard',
    updatedAt: '2026-12-06T19:45:00Z',
  },
  {
    id: 'conn-canva',
    name: 'Canva',
    slug: 'canva',
    category: 'design',
    description:
      'Connect Canva brand kits, social/hero layouts, and exported design assets so AIs follow your visual style.',
    capabilities: ['Brand kit palette', 'Layout references', 'Asset export links'],
    connected: true,
    accountLabel: 'Personal Brand Kit',
    endpointOrRepo: 'canva.com/folder/brand-kit-2026',
    permissionScope: 'read',
    docsUrl: 'https://www.canva.com/developers',
    updatedAt: '2026-12-06T16:20:00Z',
  },
  {
    id: 'conn-figma',
    name: 'Figma',
    slug: 'figma',
    category: 'design',
    description:
      'Pull component frames, spacing tokens, and design notes into Frontend AI handoffs.',
    capabilities: ['Frame URLs', 'Design tokens', 'Component specs'],
    connected: false,
    accountLabel: '',
    endpointOrRepo: '',
    permissionScope: 'read',
    docsUrl: 'https://www.figma.com/developers',
    updatedAt: '2026-12-05T11:00:00Z',
  },
  {
    id: 'conn-notion',
    name: 'Notion',
    slug: 'notion',
    category: 'docs',
    description:
      'Attach product requirements, meeting specs, and personal roadmap pages to any Project.',
    capabilities: ['PRD & wiki context', 'Task checklist sync'],
    connected: false,
    accountLabel: '',
    endpointOrRepo: '',
    permissionScope: 'read',
    docsUrl: 'https://www.notion.so/my-integrations',
    updatedAt: '2026-12-05T11:00:00Z',
  },
  {
    id: 'conn-vercel',
    name: 'Vercel',
    slug: 'vercel',
    category: 'deploy',
    description:
      'Pass preview URLs, build logs, and environment variable checklists into debugging workflows.',
    capabilities: ['Build log inspection', 'Preview URL checks'],
    connected: false,
    accountLabel: '',
    endpointOrRepo: '',
    permissionScope: 'read',
    docsUrl: 'https://vercel.com/dashboard',
    updatedAt: '2026-12-05T11:00:00Z',
  },
];

export const DEFAULT_PROJECTS: ProjectWorkspace[] = [
  {
    id: 'proj-saas-builder',
    name: 'Personal SaaS App Builder',
    description:
      'Gemini Pro plans the product & database, ChatGPT Plus writes the React + Supabase code, and Claude Pro audits UX & edge cases.',
    topology: 'sequential',
    maxRounds: 1,
    sharedInstructions:
      'Shared Project Rules:\n1. Build with React + TypeScript + Tailwind CSS and Supabase for personal use.\n2. Keep explanations clear and step-by-step so a non-programmer can verify each milestone.\n3. Never require paid LLM API keys — rely on consumer subscriptions and free/personal tiers.',
    brief:
      'Build a personal habit & subscription tracker website with Google login via Supabase, clean weekly progress charts, and mobile-first layout.',
    agents: [
      {
        id: 'proj1-gemini',
        name: 'Product & Architecture Planner',
        role: 'Planner (Gemini Pro)',
        providerId: 'gemini',
        modelId: 'Gemini Pro (Web / CLI)',
        systemPrompt:
          'Break down the user idea into clear user screens, Supabase Postgres tables (with RLS), and a 3-milestone implementation plan.',
        handoffPolicy: 'shared_context_only',
        thinkingDepth: 'medium',
        enabled: true,
      },
      {
        id: 'proj1-chatgpt',
        name: 'Full-Stack Code Builder',
        role: 'Builder (ChatGPT Plus)',
        providerId: 'chatgpt',
        modelId: 'GPT-4.1 / o3',
        systemPrompt:
          'Turn the approved plan into clean, modular React + TypeScript components and SQL migrations with zero placeholder TODOs.',
        handoffPolicy: 'previous_output',
        thinkingDepth: 'high',
        enabled: true,
      },
      {
        id: 'proj1-claude',
        name: 'UX & Code Review Judge',
        role: 'Reviewer (Claude Pro)',
        providerId: 'claude',
        modelId: 'Claude Sonnet 4.5',
        systemPrompt:
          'Review all generated UI and SQL for bugs, responsive layout issues, and security gaps. Deliver the final polished release checklist.',
        handoffPolicy: 'full_trace',
        thinkingDepth: 'high',
        enabled: true,
        isJudge: true,
      },
    ],
    knowledgeItems: [
      {
        id: 'kn-brand-spec',
        title: 'Canva Brand & UI Guardrails',
        kind: 'note',
        content:
          'Use crisp white cards on soft slate-50 canvas, blue-600 primary actions, emerald-600 completion indicators, and 14px–16px readable body typography.',
        includedInRuns: true,
        updatedAt: '2026-12-06T20:00:00Z',
      },
      {
        id: 'kn-supabase-schema',
        title: 'supabase/schema.sql',
        kind: 'file',
        content:
          'CREATE TABLE IF NOT EXISTS habits (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  user_id uuid NOT NULL,\n  title text NOT NULL,\n  target_per_week int DEFAULT 5,\n  created_at timestamptz DEFAULT now()\n);',
        includedInRuns: true,
        updatedAt: '2026-12-06T21:15:00Z',
      },
      {
        id: 'kn-arch-artifact',
        title: 'Milestone 1 Architecture Plan.md',
        kind: 'artifact',
        content:
          '### Screens\n1. Today Checklist & Streak Header\n2. Weekly Progress Summary\n3. Settings & Supabase Sync Status\n\n### Handoff Decision\nKeep state optimistic locally and sync to Supabase on save.',
        includedInRuns: true,
        updatedAt: '2026-12-07T07:30:00Z',
      },
    ],
    reviewTasks: [
      {
        id: 'rt-1',
        title: 'Confirm Core MVP Scope & 3-Screen Map',
        summary: 'Gemini Pro mapped all 3 core screens and Supabase habit tables.',
        kind: 'choice',
        questionPrompt: 'Which v1 scope should the team build first?',
        options: [
          {
            id: 'opt-mvp-3',
            label: '3-Screen Focused MVP (Today, Weekly Chart, Settings)',
            description: 'Ships in one weekend with clean Supabase RLS.',
            recommended: true,
          },
          {
            id: 'opt-mvp-social',
            label: 'Add Friends Leaderboard & Public Profiles',
            description: 'Requires extra auth rules and moderation tables.',
          },
        ],
        selectedOptionId: 'opt-mvp-3',
        assignedProviderId: 'gemini',
        assignedAgentName: 'Product & Architecture Planner',
        status: 'completed',
        artifactTitle: 'Milestone 1 Architecture Plan.md',
        artifactContent:
          'Defined 3 screens, Supabase RLS policy for habits table, and mobile bottom spacing rules.',
        reviewNote: 'Confirmed — 3-Screen Focused MVP selected.',
        updatedAt: '2026-12-07T07:35:00Z',
      },
      {
        id: 'rt-2',
        title: 'Choose Auth & Habit Sync Behavior',
        summary: 'ChatGPT Plus built the habit form and needs your choice on sign-in & sync flow before wiring the final hooks.',
        kind: 'choice',
        questionPrompt:
          'How should habit check-ins sign in and sync for your personal dashboard?',
        options: [
          {
            id: 'opt-auth-google',
            label: 'Supabase Google Login + Optimistic Local Sync',
            description: 'Instant tap feedback with automatic Postgres cloud backup.',
            recommended: true,
          },
          {
            id: 'opt-auth-magic',
            label: 'Email Magic Link Only',
            description: 'Zero OAuth setup, sign in via one-click inbox link.',
          },
          {
            id: 'opt-auth-local',
            label: 'Browser-Only Storage (No Login)',
            description: 'Fastest local prototype, no cross-device sync yet.',
          },
        ],
        assignedProviderId: 'chatgpt',
        assignedAgentName: 'Full-Stack Code Builder',
        status: 'in_review',
        artifactTitle: 'HabitDashboard.tsx + useHabits.ts',
        artifactContent:
          'Includes local optimistic updates, validation errors on empty habit names, and responsive 2-column desktop layout.',
        updatedAt: '2026-12-07T08:10:00Z',
      },
      {
        id: 'rt-3',
        title: 'Test Mobile Layout & Empty-State Validation',
        summary: 'Claude Pro prepared 3 quick manual checks for you to test in the live preview.',
        kind: 'test',
        questionPrompt:
          'Verify these 3 items in your browser preview, or report an issue directly back to the AI:',
        testChecklist: [
          {
            id: 'chk-1',
            label: 'Submitting an empty habit title shows a clear inline error',
            checked: true,
          },
          {
            id: 'chk-2',
            label: 'Weekly streak chart fits cleanly on 390px phone screen with zero horizontal scroll',
            checked: false,
          },
          {
            id: 'chk-3',
            label: 'Checking off a habit updates the progress counter immediately',
            checked: false,
          },
        ],
        assignedProviderId: 'claude',
        assignedAgentName: 'UX & Code Review Judge',
        status: 'in_progress',
        updatedAt: '2026-12-07T08:30:00Z',
      },
      {
        id: 'rt-4',
        title: 'Confirm Vercel Preview & Release Target',
        summary: 'Final go/no-go confirmation before pushing to GitHub and opening your live preview.',
        kind: 'choice',
        questionPrompt: 'Where should we publish once all checks pass?',
        options: [
          {
            id: 'opt-deploy-preview',
            label: 'Deploy Preview URL First (Recommended)',
            description: 'Test on your phone via private preview link before going public.',
            recommended: true,
          },
          {
            id: 'opt-deploy-prod',
            label: 'Publish Directly to Production Domain',
            description: 'Push straight to main branch and production Vercel URL.',
          },
        ],
        assignedProviderId: 'claude',
        assignedAgentName: 'UX & Code Review Judge',
        status: 'draft',
        updatedAt: '2026-12-07T08:35:00Z',
      },
    ],
    enabledSkillIds: [
      'skill-frontend-design',
      'skill-react-architecture',
      'skill-supabase-postgres',
    ],
    enabledConnectorIds: ['conn-github', 'conn-supabase', 'conn-canva'],
    autoSwitchAgents: true,
    chatAgentId: 'proj1-chatgpt',
    chatProviderId: 'chatgpt',
    chatModelId: 'GPT-4.1 / o3',
    activeThreadId: 'thread-main',
    chatMessages: [
      {
        id: 'pmsg-1',
        role: 'user',
        providerId: 'chatgpt',
        modelId: 'GPT-4.1 / o3',
        agentId: 'proj1-chatgpt',
        agentName: 'Full-Stack Code Builder',
        content:
          'I approved the 3-screen blueprint from Gemini Pro. Can you build the Habit Dashboard and ask me whenever a product decision is needed?',
        attachments: [],
        createdAt: '2026-12-07T08:25:00Z',
      },
      {
        id: 'pmsg-2',
        role: 'assistant',
        providerId: 'chatgpt',
        modelId: 'GPT-4.1 / o3',
        agentId: 'proj1-chatgpt',
        agentName: 'Full-Stack Code Builder',
        content:
          'I finished the first pass of `HabitDashboard.tsx` and `useHabits.ts`. Please pick your preferred **Auth & Habit Sync Behavior** in the confirmation card above — once you confirm, I will lock in the hook and hand off to **Claude Pro (UX & Code Review Judge)** for mobile testing.',
        attachments: [],
        createdAt: '2026-12-07T08:26:00Z',
      },
    ],
    threads: [
      {
        id: 'thread-main',
        title: 'Main Execution Flow',
        kind: 'main',
        messages: [
          {
            id: 'pmsg-1',
            role: 'user',
            providerId: 'chatgpt',
            modelId: 'GPT-4.1 / o3',
            agentId: 'proj1-chatgpt',
            agentName: 'Full-Stack Code Builder',
            content:
              'I approved the 3-screen blueprint from Gemini Pro. Can you build the Habit Dashboard and ask me whenever a product decision is needed?',
            attachments: [],
            createdAt: '2026-12-07T08:25:00Z',
          },
          {
            id: 'pmsg-2',
            role: 'assistant',
            providerId: 'chatgpt',
            modelId: 'GPT-4.1 / o3',
            agentId: 'proj1-chatgpt',
            agentName: 'Full-Stack Code Builder',
            content:
              'I finished the first pass of `HabitDashboard.tsx` and `useHabits.ts`. Please pick your preferred **Auth & Habit Sync Behavior** in the confirmation card above — once you confirm, I will lock in the hook and hand off to **Claude Pro (UX & Code Review Judge)** for mobile testing.',
            attachments: [],
            createdAt: '2026-12-07T08:26:00Z',
          },
        ],
        updatedAt: '2026-12-07T08:26:00Z',
      },
      {
        id: 'thread-lead-plan-1',
        title: 'Lead Plan · v1.1 Reminders',
        kind: 'planning',
        agentId: 'proj1-gemini',
        messages: [
          {
            id: 'lmsg-1',
            role: 'user',
            providerId: 'gemini',
            modelId: 'Gemini Pro (Web / CLI)',
            agentId: 'proj1-gemini',
            agentName: 'Product & Architecture Planner',
            content:
              'After we finish the current habit tracker tasks, help me plan daily reminder notifications and export-to-CSV for the next batch.',
            attachments: [],
            createdAt: '2026-12-07T08:28:00Z',
          },
          {
            id: 'lmsg-2',
            role: 'assistant',
            providerId: 'gemini',
            modelId: 'Gemini Pro (Web / CLI)',
            agentId: 'proj1-gemini',
            agentName: 'Product & Architecture Planner',
            content:
              '### Suggested Next Tasks for Your Queue\n1. **Choose Reminder Channel** (Browser Push vs Daily Email Digest) — quick confirmation card before coding.\n2. **Test CSV Export on Mobile Safari** — hand off to ChatGPT Plus to build and Claude Pro to verify.',
            attachments: [],
            createdAt: '2026-12-07T08:29:00Z',
          },
        ],
        updatedAt: '2026-12-07T08:29:00Z',
      },
    ],
    updatedAt: '2026-12-07T08:35:00Z',
  },
  {
    id: 'proj-debate-architecture',
    name: 'Tech Stack Debate & Review',
    description:
      'ChatGPT Plus and Claude Pro debate architecture trade-offs across rounds before Gemini Pro issues the final decision memo.',
    topology: 'debate',
    maxRounds: 2,
    sharedInstructions:
      'Always compare maintenance burden for a solo builder, zero-cost tier limits, and real failure modes. Avoid vague buzzwords.',
    brief:
      'Should my personal AI notes app store data in Supabase Postgres or local SQLite synced via GitHub?',
    agents: [
      {
        id: 'proj2-proposer',
        name: 'Supabase Advocate',
        role: 'Proposer (ChatGPT Plus)',
        providerId: 'chatgpt',
        modelId: 'GPT-4.1 / o3',
        systemPrompt:
          'Make the strongest engineering case for Supabase Postgres + Auth, addressing cross-device sync and free-tier durability.',
        handoffPolicy: 'full_trace',
        thinkingDepth: 'medium',
        enabled: true,
      },
      {
        id: 'proj2-critic',
        name: 'Local-First Challenger',
        role: 'Critic (Claude Pro)',
        providerId: 'claude',
        modelId: 'Claude Sonnet 4.5',
        systemPrompt:
          'Challenge the Supabase proposal with concrete latency, free-tier pausing, offline editing, and vendor lock-in risks.',
        handoffPolicy: 'full_trace',
        thinkingDepth: 'high',
        enabled: true,
      },
      {
        id: 'proj2-judge',
        name: 'Final Verdict Arbitrator',
        role: 'Judge (Gemini Pro)',
        providerId: 'gemini',
        modelId: 'Gemini Pro (Web / CLI)',
        systemPrompt:
          'Weigh both debate rounds objectively and output a decisive recommendation with migration escape hatches.',
        handoffPolicy: 'full_trace',
        thinkingDepth: 'high',
        enabled: true,
        isJudge: true,
      },
    ],
    knowledgeItems: [
      {
        id: 'kn-constraints-solo',
        title: 'Solo Builder Constraints',
        kind: 'note',
        content:
          'Must stay within $0/mo infrastructure tier, work on both phone and laptop, and take less than 1 weekend to ship.',
        includedInRuns: true,
        updatedAt: '2026-12-06T15:00:00Z',
      },
    ],
    reviewTasks: [
      {
        id: 'rt2-1',
        title: 'Pick Winning Architecture Direction',
        summary: 'Compare Supabase free tier vs local-first sync complexity.',
        kind: 'choice',
        questionPrompt: 'Which storage trade-off matches your solo workflow best?',
        options: [
          {
            id: 'opt-sb',
            label: 'Supabase Postgres + Auth',
            description: 'Effortless phone + desktop sync with zero manual conflict resolution.',
            recommended: true,
          },
          {
            id: 'opt-local',
            label: 'Local SQLite + GitHub Sync',
            description: 'Instant offline speed and plain-file ownership.',
          },
        ],
        assignedProviderId: 'chatgpt',
        assignedAgentName: 'Supabase Advocate',
        status: 'in_review',
        artifactTitle: 'Debate Round 1 Summary.md',
        artifactContent:
          'Supabase wins on zero-config mobile sync; local-first wins on offline speed.',
        updatedAt: '2026-12-06T16:10:00Z',
      },
      {
        id: 'rt2-2',
        title: 'Confirm Final Arbitrator Migration Plan',
        summary: 'Gemini Pro synthesizes final recommendation and setup steps.',
        kind: 'confirm',
        questionPrompt: 'Review and approve the final migration escape-hatch checklist.',
        assignedProviderId: 'gemini',
        assignedAgentName: 'Final Verdict Arbitrator',
        status: 'draft',
        updatedAt: '2026-12-06T16:12:00Z',
      },
    ],
    enabledSkillIds: ['skill-supabase-postgres'],
    enabledConnectorIds: ['conn-github', 'conn-supabase'],
    autoSwitchAgents: true,
    updatedAt: '2026-12-06T16:12:00Z',
  },
];

export const DEFAULT_CHATS: ChatSession[] = [
  {
    id: 'chat-seed-ui-review',
    title: 'Landing page hero feedback with Canva link',
    providerId: 'claude',
    modelId: 'Claude Sonnet 4.5',
    activeSkillIds: ['skill-frontend-design'],
    activeConnectorIds: ['conn-canva'],
    updatedAt: '2026-12-07T08:15:00Z',
    messages: [
      {
        id: 'msg-1',
        role: 'user',
        providerId: 'claude',
        modelId: 'Claude Sonnet 4.5',
        content:
          'Can you check my Canva hero layout link and suggest cleaner spacing for mobile screens?',
        attachments: [
          {
            id: 'att-link-1',
            kind: 'link',
            name: 'canva.com/design/hero-v2',
            url: 'https://www.canva.com/design/hero-v2',
          },
        ],
        createdAt: '2026-12-07T08:14:00Z',
      },
      {
        id: 'msg-2',
        role: 'assistant',
        providerId: 'claude',
        modelId: 'Claude Sonnet 4.5',
        content:
          '### Mobile Spacing Suggestions\n1. Reduce the hero headline size to `text-3xl` on mobile so it wraps cleanly in two lines.\n2. Keep a single primary CTA button above the fold and move secondary links below the preview card.\n3. Increase vertical gap between the headline and CTA to `20px` for comfortable thumb tapping.',
        attachments: [],
        createdAt: '2026-12-07T08:15:00Z',
      },
    ],
  },
  {
    id: 'chat-seed-supabase-sql',
    title: 'Fix Supabase RLS policy for user tasks',
    providerId: 'chatgpt',
    modelId: 'GPT-4.1 / o3',
    activeSkillIds: ['skill-supabase-postgres'],
    activeConnectorIds: ['conn-supabase'],
    updatedAt: '2026-12-06T22:40:00Z',
    messages: [
      {
        id: 'msg-3',
        role: 'user',
        providerId: 'chatgpt',
        modelId: 'GPT-4.1 / o3',
        content: 'Write a safe RLS policy so only the signed-in owner can read and update their tasks.',
        attachments: [
          {
            id: 'att-file-1',
            kind: 'file',
            name: 'tasks.sql',
            sizeBytes: 248,
            textContent: 'CREATE TABLE tasks (id uuid primary key, user_id uuid, title text);',
          },
        ],
        createdAt: '2026-12-06T22:39:00Z',
      },
      {
        id: 'msg-4',
        role: 'assistant',
        providerId: 'chatgpt',
        modelId: 'GPT-4.1 / o3',
        content:
          '```sql\nALTER TABLE tasks ENABLE ROW LEVEL SECURITY;\n\nCREATE POLICY "Owner full access"\n  ON tasks\n  FOR ALL\n  USING (auth.uid() = user_id)\n  WITH CHECK (auth.uid() = user_id);\n```',
        attachments: [],
        createdAt: '2026-12-06T22:40:00Z',
      },
    ],
  },
];
