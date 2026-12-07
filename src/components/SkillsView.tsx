import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Github,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { GITHUB_SKILL_DIRECTORY } from '../data/workspaceSeeds';
import { useLanguage } from '../lib/LanguageContext';
import { useWorkspaceText } from '../lib/workspaceI18n';
import {
  buildSkillCreatorPrompt,
  buildSkillDraftMarkdown,
  parseGitHubSkillUrl,
} from '../lib/workspaceLogic';
import type { WorkspaceSkill } from '../types/harness';

interface SkillsViewProps {
  skills: WorkspaceSkill[];
  onToggleSkill: (skillId: string) => void;
  onAddSkill: (skill: WorkspaceSkill) => void;
  onDeleteSkill: (skillId: string) => void;
}

type SkillFilter = 'all' | 'enabled' | 'github' | 'ai_created';

export function SkillsView({
  skills,
  onToggleSkill,
  onAddSkill,
  onDeleteSkill,
}: SkillsViewProps) {
  const { t, replyLanguageDirective } = useLanguage();
  const wt = useWorkspaceText();

  const [filter, setFilter] = useState<SkillFilter>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // GitHub Import Modal State
  const [showGithubModal, setShowGithubModal] = useState(false);
  const [ghUrl, setGhUrl] = useState('');
  const [ghFetching, setGhFetching] = useState(false);
  const [ghError, setGhError] = useState('');
  const [ghNotice, setGhNotice] = useState('');
  const [ghDraftName, setGhDraftName] = useState('');
  const [ghDraftMarkdown, setGhDraftMarkdown] = useState('');
  const [ghParsedMeta, setGhParsedMeta] = useState<{
    author: string;
    htmlUrl: string;
  } | null>(null);

  // Create with AI Modal State
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiName, setAiName] = useState('');
  const [aiCategory, setAiCategory] =
    useState<WorkspaceSkill['category']>('coding');
  const [aiGoal, setAiGoal] = useState('');
  const [aiMarkdown, setAiMarkdown] = useState('');
  const [aiError, setAiError] = useState('');
  const [copiedCreatorPrompt, setCopiedCreatorPrompt] = useState(false);

  const filteredSkills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return skills.filter((skill) => {
      if (filter === 'enabled' && !skill.enabled) return false;
      if (filter === 'github' && skill.source !== 'github') return false;
      if (filter === 'ai_created' && skill.source !== 'ai_created') return false;
      if (!q) return true;
      return (
        skill.name.toLowerCase().includes(q) ||
        skill.description.toLowerCase().includes(q) ||
        skill.author.toLowerCase().includes(q)
      );
    });
  }, [skills, filter, search]);

  const handleFetchGitHubSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseGitHubSkillUrl(ghUrl);
    if (!parsed.valid) {
      setGhError(parsed.error ?? 'Invalid GitHub link.');
      return;
    }

    setGhError('');
    setGhNotice('');
    setGhFetching(true);
    setGhDraftName(parsed.suggestedName);
    setGhParsedMeta({
      author: `${parsed.owner}/${parsed.repo}`,
      htmlUrl: parsed.htmlUrl,
    });

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(parsed.rawUrl, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const text = await res.text();
        if (text.trim()) {
          setGhDraftMarkdown(text.trim());
          setGhFetching(false);
          return;
        }
      }
      throw new Error('Unavailable');
    } catch {
      setGhNotice(wt('githubFallbackNotice'));
      setGhDraftMarkdown(
        buildSkillDraftMarkdown({
          name: parsed.suggestedName,
          goal: `Imported from ${parsed.owner}/${parsed.repo} (${parsed.filePath}).`,
          category: 'coding',
        })
      );
    } finally {
      setGhFetching(false);
    }
  };

  const handleInstallGitHubDraft = () => {
    if (!ghDraftName.trim() || !ghDraftMarkdown.trim()) {
      setGhError('Provide a skill name and SKILL.md content.');
      return;
    }
    const newSkill: WorkspaceSkill = {
      id: `skill-gh-${Date.now().toString(36)}`,
      name: ghDraftName.trim(),
      description: `Imported from GitHub (${ghParsedMeta?.author ?? ghUrl.trim()})`,
      category: 'coding',
      source: 'github',
      sourceUrl: ghParsedMeta?.htmlUrl,
      author: ghParsedMeta?.author ?? 'github',
      enabled: true,
      instructions: ghDraftMarkdown.trim(),
      updatedAt: new Date().toISOString(),
    };
    onAddSkill(newSkill);
    setShowGithubModal(false);
    setGhUrl('');
    setGhDraftName('');
    setGhDraftMarkdown('');
    setGhParsedMeta(null);
    setGhNotice('');
    setGhError('');
  };

  const handleQuickInstallCurated = (
    item: (typeof GITHUB_SKILL_DIRECTORY)[number]
  ) => {
    const parsed = parseGitHubSkillUrl(item.repoPath);
    const newSkill: WorkspaceSkill = {
      id: `skill-gh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: item.name,
      description: item.description,
      category: item.category,
      source: 'github',
      sourceUrl: parsed.htmlUrl,
      author: `${parsed.owner}/${parsed.repo}`,
      enabled: true,
      instructions: item.instructions,
      updatedAt: new Date().toISOString(),
    };
    onAddSkill(newSkill);
    setShowGithubModal(false);
  };

  const handleGenerateAiDraft = () => {
    if (!aiName.trim() || !aiGoal.trim()) {
      setAiError('Enter both a Skill name and what it should teach your AIs.');
      return;
    }
    setAiError('');
    setAiMarkdown(
      buildSkillDraftMarkdown({
        name: aiName,
        goal: aiGoal,
        category: aiCategory,
      })
    );
  };

  const handleCopyAiCreatorPrompt = async () => {
    const promptText = buildSkillCreatorPrompt({
      name: aiName || 'Custom Skill',
      goal: aiGoal || 'Follow crisp engineering rules.',
      category: aiCategory,
      replyLanguageDirective,
    });
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedCreatorPrompt(true);
      setTimeout(() => setCopiedCreatorPrompt(false), 1800);
    } catch {
      setCopiedCreatorPrompt(false);
    }
  };

  const handleSaveAiSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiName.trim()) {
      setAiError('Please enter a skill name.');
      return;
    }
    const content =
      aiMarkdown.trim() ||
      buildSkillDraftMarkdown({
        name: aiName,
        goal: aiGoal || 'Reusable personal AI instructions.',
        category: aiCategory,
      });

    const newSkill: WorkspaceSkill = {
      id: `skill-ai-${Date.now().toString(36)}`,
      name: aiName.trim(),
      description:
        aiGoal.trim() || 'Custom AI-authored skill for your personal workspace.',
      category: aiCategory,
      source: 'ai_created',
      author: 'Personal AI Created',
      enabled: true,
      instructions: content,
      updatedAt: new Date().toISOString(),
    };
    onAddSkill(newSkill);
    setShowAiModal(false);
    setAiName('');
    setAiGoal('');
    setAiMarkdown('');
    setAiError('');
  };

  return (
    <div data-testid="skills-view" className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900">
            {wt('skillsTitle')}
          </h1>
          <p className="text-sm text-slate-600">{wt('skillsSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowGithubModal(true)}
            data-testid="open-github-skill-modal"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Github className="h-3.5 w-3.5" />
            <span>{wt('importFromGithubBtn')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAiModal(true)}
            data-testid="open-ai-skill-modal"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{wt('createWithAiBtn')}</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter skills"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 self-start"
        >
          {(
            [
              { id: 'all', label: wt('filterAll') },
              { id: 'enabled', label: wt('filterActive') },
              { id: 'github', label: wt('filterGithub') },
              { id: 'ai_created', label: wt('filterAiCreated') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={wt('skillSearchPlaceholder')}
            aria-label={wt('skillSearchPlaceholder')}
            className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Skills List */}
      {filteredSkills.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          {wt('noSkillsMatch')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSkills.map((skill) => {
            const expanded = expandedId === skill.id;
            return (
              <article
                key={skill.id}
                data-testid={`skill-card-${skill.id}`}
                className={`rounded-xl border bg-white p-5 flex flex-col justify-between gap-4 transition-colors ${
                  skill.enabled ? 'border-slate-200' : 'border-slate-200/80 opacity-75'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 truncate">
                        {skill.name}
                      </h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>
                          {skill.source === 'github' ? 'GitHub' : 'AI Created'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-600 truncate">
                          {skill.author}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{skill.category}</span>
                      </div>
                    </div>

                    {/* Enable / Disable Checkbox Toggle */}
                    <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={skill.enabled}
                        onChange={() => onToggleSkill(skill.id)}
                        aria-label={`Toggle skill '${skill.name}'`}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span
                        className={`text-xs font-medium whitespace-nowrap ${
                          skill.enabled ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {skill.enabled
                          ? wt('skillEnabledLabel')
                          : wt('skillDisabledLabel')}
                      </span>
                    </label>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">
                    {skill.description}
                  </p>

                  {expanded && (
                    <pre className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-mono text-slate-700 whitespace-pre-wrap max-h-52 overflow-y-auto">
                      {skill.instructions}
                    </pre>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : skill.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                    >
                      {expanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {expanded ? wt('skillHideBtn') : wt('skillPreviewBtn')}
                      </span>
                    </button>

                    {skill.sourceUrl && (
                      <a
                        href={skill.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                      >
                        <span>GitHub</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteSkill(skill.id)}
                    aria-label={`${wt('skillDeleteBtn')} '${skill.name}'`}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{wt('skillDeleteBtn')}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal 1: Import Skill from GitHub */}
      {showGithubModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gh-skill-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
        >
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <h2 id="gh-skill-title" className="text-base font-bold text-slate-900">
                  {wt('githubModalTitle')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {wt('githubModalDesc')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGithubModal(false)}
                aria-label={t('cancel')}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto">
              <form onSubmit={handleFetchGitHubSkill} className="space-y-2.5">
                <label
                  htmlFor="gh-skill-url"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {wt('githubUrlLabel')}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="gh-skill-url"
                    type="text"
                    value={ghUrl}
                    onChange={(e) => {
                      setGhUrl(e.target.value);
                      if (ghError) setGhError('');
                    }}
                    placeholder={wt('githubUrlPlaceholder')}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={ghFetching}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {ghFetching ? wt('githubFetching') : wt('githubFetchBtn')}
                    </span>
                  </button>
                </div>
                {ghError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {ghError}
                  </p>
                )}
              </form>

              {ghDraftMarkdown && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  {ghNotice && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                      {ghNotice}
                    </p>
                  )}
                  <div>
                    <label
                      htmlFor="gh-draft-name"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      {wt('skillNameLabel')}
                    </label>
                    <input
                      id="gh-draft-name"
                      type="text"
                      value={ghDraftName}
                      onChange={(e) => setGhDraftName(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="gh-draft-md"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      {wt('skillMarkdownLabel')}
                    </label>
                    <textarea
                      id="gh-draft-md"
                      rows={5}
                      value={ghDraftMarkdown}
                      onChange={(e) => setGhDraftMarkdown(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleInstallGitHubDraft}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      {wt('githubInstallBtn')}
                    </button>
                  </div>
                </div>
              )}

              {/* Curated 1-Click GitHub Skills */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <h3 className="text-xs font-semibold text-slate-700">
                  {wt('githubCuratedTitle')}
                </h3>
                <div className="space-y-2">
                  {GITHUB_SKILL_DIRECTORY.map((item) => (
                    <div
                      key={item.repoPath}
                      className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {item.repoPath}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleQuickInstallCurated(item)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        {wt('githubInstallBtn')}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Create Skill with AI */}
      {showAiModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-skill-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
        >
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <h2 id="ai-skill-title" className="text-base font-bold text-slate-900">
                  {wt('aiSkillModalTitle')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {wt('aiSkillModalDesc')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                aria-label={t('cancel')}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveAiSkill}
              className="p-5 space-y-4 overflow-y-auto"
            >
              {aiError && (
                <p
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                >
                  {aiError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="ai-skill-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {wt('skillNameLabel')}
                  </label>
                  <input
                    id="ai-skill-name"
                    type="text"
                    value={aiName}
                    onChange={(e) => {
                      setAiName(e.target.value);
                      if (aiError) setAiError('');
                    }}
                    placeholder={wt('skillNamePlaceholder')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ai-skill-cat"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {wt('skillCategoryLabel')}
                  </label>
                  <select
                    id="ai-skill-cat"
                    value={aiCategory}
                    onChange={(e) =>
                      setAiCategory(e.target.value as WorkspaceSkill['category'])
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="coding">coding</option>
                    <option value="design">design</option>
                    <option value="review">review</option>
                    <option value="research">research</option>
                    <option value="workflow">workflow</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="ai-skill-goal"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {wt('skillGoalLabel')}
                </label>
                <textarea
                  id="ai-skill-goal"
                  rows={2}
                  value={aiGoal}
                  onChange={(e) => setAiGoal(e.target.value)}
                  placeholder={wt('skillGoalPlaceholder')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateAiDraft}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{wt('generateDraftBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyAiCreatorPrompt}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  {copiedCreatorPrompt ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{wt('copyCreatorPromptBtn')}</span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="ai-skill-md"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {wt('skillMarkdownLabel')}
                </label>
                <textarea
                  id="ai-skill-md"
                  rows={6}
                  value={aiMarkdown}
                  onChange={(e) => setAiMarkdown(e.target.value)}
                  placeholder="---&#10;name: my-skill&#10;---"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAiModal(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  {wt('saveSkillBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
