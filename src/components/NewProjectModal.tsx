import { useState } from 'react';
import { FolderPlus, X } from 'lucide-react';
import { createId } from '../lib/id';
import { useLanguage } from '../lib/LanguageContext';
import { useWorkspaceText } from '../lib/workspaceI18n';
import type {
  HarnessAgent,
  ProjectWorkspace,
  SubscribedPlan,
  TopologyMode,
  WorkspaceConnector,
  WorkspaceSkill,
} from '../types/harness';

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
  plans: SubscribedPlan[];
  skills: WorkspaceSkill[];
  connectors: WorkspaceConnector[];
  onCreateProject: (project: ProjectWorkspace) => void;
}

type TeamTemplateId = 'builder' | 'debate' | 'council';

export function NewProjectModal({
  open,
  onClose,
  plans,
  skills,
  connectors,
  onCreateProject,
}: NewProjectModalProps) {
  const { t } = useLanguage();
  const wt = useWorkspaceText();

  const [name, setName] = useState('');
  const [topology, setTopology] = useState<TopologyMode>('sequential');
  const [template, setTemplate] = useState<TeamTemplateId>('builder');
  const [sharedInstructions, setSharedInstructions] = useState('');
  const [brief, setBrief] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const modelFor = (providerId: 'gemini' | 'chatgpt' | 'claude') =>
    plans.find((p) => p.id === providerId)?.defaultModel ??
    (providerId === 'gemini'
      ? 'Gemini Pro (Web / CLI)'
      : providerId === 'chatgpt'
        ? 'GPT-4.1 / o3'
        : 'Claude Sonnet 4.5');

  const buildAgents = (tpl: TeamTemplateId): HarnessAgent[] => {
    const batchId = createId('ag');
    if (tpl === 'debate') {
      return [
        {
          id: `${batchId}-1`,
          name: 'Lead Proposer',
          role: 'Proposer (ChatGPT Plus)',
          providerId: 'chatgpt',
          modelId: modelFor('chatgpt'),
          systemPrompt:
            'Present the strongest practical implementation plan and address counterarguments directly.',
          handoffPolicy: 'full_trace',
          thinkingDepth: 'medium',
          enabled: true,
        },
        {
          id: `${batchId}-2`,
          name: 'Red-Team Critic',
          role: 'Critic (Claude Pro)',
          providerId: 'claude',
          modelId: modelFor('claude'),
          systemPrompt:
            'Stress-test the proposal for bugs, maintenance costs, edge cases, and simpler alternatives.',
          handoffPolicy: 'full_trace',
          thinkingDepth: 'high',
          enabled: true,
        },
        {
          id: `${batchId}-3`,
          name: 'Final Arbitrator',
          role: 'Judge (Gemini Pro)',
          providerId: 'gemini',
          modelId: modelFor('gemini'),
          systemPrompt:
            'Synthesize the debate into a clear, actionable final plan with concrete milestones.',
          handoffPolicy: 'full_trace',
          thinkingDepth: 'high',
          enabled: true,
          isJudge: true,
        },
      ];
    }
    if (tpl === 'council') {
      return [
        {
          id: `${batchId}-1`,
          name: 'Architecture Analyst',
          role: 'Systems Panelist (Gemini Pro)',
          providerId: 'gemini',
          modelId: modelFor('gemini'),
          systemPrompt:
            'Propose the cleanest system architecture, data model, and screen structure.',
          handoffPolicy: 'shared_context_only',
          thinkingDepth: 'medium',
          enabled: true,
        },
        {
          id: `${batchId}-2`,
          name: 'Implementation Specialist',
          role: 'Code Panelist (ChatGPT Plus)',
          providerId: 'chatgpt',
          modelId: modelFor('chatgpt'),
          systemPrompt:
            'Propose modular frontend/backend implementation details and edge-case tests.',
          handoffPolicy: 'shared_context_only',
          thinkingDepth: 'medium',
          enabled: true,
        },
        {
          id: `${batchId}-3`,
          name: 'Council Judge',
          role: 'Consensus Synthesizer (Claude Pro)',
          providerId: 'claude',
          modelId: modelFor('claude'),
          systemPrompt:
            'Merge the strongest points from all panelists and resolve any contradictions cleanly.',
          handoffPolicy: 'full_trace',
          thinkingDepth: 'high',
          enabled: true,
          isJudge: true,
        },
      ];
    }
    return [
      {
        id: `${batchId}-1`,
        name: 'Product & Architecture Planner',
        role: 'Planner (Gemini Pro)',
        providerId: 'gemini',
        modelId: modelFor('gemini'),
        systemPrompt:
          'Break down the goal into user flows, database schema, and clear implementation milestones.',
        handoffPolicy: 'shared_context_only',
        thinkingDepth: 'medium',
        enabled: true,
      },
      {
        id: `${batchId}-2`,
        name: 'Full-Stack Code Builder',
        role: 'Builder (ChatGPT Plus)',
        providerId: 'chatgpt',
        modelId: modelFor('chatgpt'),
        systemPrompt:
          'Write complete, clean code for each milestone following the shared project instructions.',
        handoffPolicy: 'previous_output',
        thinkingDepth: 'high',
        enabled: true,
      },
      {
        id: `${batchId}-3`,
        name: 'UX & Code Review Judge',
        role: 'Reviewer (Claude Pro)',
        providerId: 'claude',
        modelId: modelFor('claude'),
        systemPrompt:
          'Inspect code quality, responsive design, and edge cases, then produce the final verified deliverable.',
        handoffPolicy: 'full_trace',
        thinkingDepth: 'high',
        enabled: true,
        isJudge: true,
      },
    ];
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(wt('projectNameRequired'));
      return;
    }

    const now = new Date().toISOString();
    const agents = buildAgents(template);
    const projectId = createId('proj');

    const newProject: ProjectWorkspace = {
      id: projectId,
      name: name.trim(),
      description:
        brief.trim().slice(0, 140) ||
        sharedInstructions.trim().slice(0, 140) ||
        wt('defaultProjectDesc'),
      topology,
      maxRounds: topology === 'debate' ? 2 : 1,
      sharedInstructions:
        sharedInstructions.trim() ||
        'Follow clean modular architecture, keep explanations clear, and avoid requiring paid API keys.',
      brief:
        brief.trim() ||
        `Plan, build, and review the core v1 deliverables for "${name.trim()}".`,
      agents,
      knowledgeItems: [],
      reviewTasks: agents.map((ag, idx) => ({
        id: `${projectId}-t${idx + 1}`,
        title: `${ag.name} Deliverable`,
        summary: ag.systemPrompt.slice(0, 110),
        assignedProviderId: ag.providerId,
        assignedAgentName: ag.name,
        status: idx === 0 ? 'in_progress' : 'draft',
        updatedAt: now,
      })),
      enabledSkillIds: skills.filter((s) => s.enabled).map((s) => s.id),
      enabledConnectorIds: connectors.filter((c) => c.connected).map((c) => c.id),
      updatedAt: now,
    };

    onCreateProject(newProject);
    setName('');
    setSharedInstructions('');
    setBrief('');
    setError('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 shrink-0 mt-0.5">
              <FolderPlus className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="new-project-modal-title"
                className="text-base font-bold text-slate-900"
              >
                {wt('createProjectTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {wt('createProjectSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('cancel')}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 space-y-4 overflow-y-auto"
        >
          {error && (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              {error}
            </p>
          )}

          <div>
            <label
              htmlFor="new-proj-name"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {wt('projectNameLabel')}
            </label>
            <input
              id="new-proj-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder={wt('projectNamePlaceholder')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-proj-topology"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {wt('projectModeLabel')}
              </label>
              <select
                id="new-proj-topology"
                value={topology}
                onChange={(e) => {
                  const val = e.target.value as TopologyMode;
                  setTopology(val);
                  if (val === 'debate') setTemplate('debate');
                  else if (val === 'parallel_council') setTemplate('council');
                  else setTemplate('builder');
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="sequential">{t('topologySequential')}</option>
                <option value="debate">{t('topologyDebate')}</option>
                <option value="parallel_council">{t('topologyParallelCouncil')}</option>
                <option value="router">{t('topologyRouter')}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="new-proj-team"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {wt('projectTeamTemplateLabel')}
              </label>
              <select
                id="new-proj-team"
                value={template}
                onChange={(e) => setTemplate(e.target.value as TeamTemplateId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="builder">{wt('template3AiBuilder')}</option>
                <option value="debate">{wt('templateDebateTeam')}</option>
                <option value="council">{wt('templateCouncilTeam')}</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="new-proj-shared"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {wt('projectSharedInstrLabel')}
            </label>
            <textarea
              id="new-proj-shared"
              rows={3}
              value={sharedInstructions}
              onChange={(e) => setSharedInstructions(e.target.value)}
              placeholder={wt('projectSharedInstrPlaceholder')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="new-proj-brief"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {wt('projectBriefLabel')}
            </label>
            <textarea
              id="new-proj-brief"
              rows={2}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder={wt('projectBriefPlaceholder')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              {wt('createProjectBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
