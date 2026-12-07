import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Minus,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Square,
} from 'lucide-react';
import {
  computeSubscriptionPace,
  getEasyWorkflows,
} from '../lib/easyMode';
import { formatRunAsMarkdown } from '../lib/harnessEngine';
import { useLanguage } from '../lib/LanguageContext';
import type {
  ContextDocument,
  EasyWorkflowId,
  HarnessPreset,
  HarnessRun,
  ProviderId,
  SubscribedPlan,
  SubscriptionUsageMap,
} from '../types/harness';
import { LiveActivityVisual } from './LiveActivityVisual';
import { MarkdownOutput } from './MarkdownOutput';

interface EasyModeStudioProps {
  workflowId: EasyWorkflowId;
  onSelectWorkflow: (id: EasyWorkflowId) => void;
  easyPreset: HarnessPreset;
  plans: SubscribedPlan[];
  contextDocs: ContextDocument[];
  prompt: string;
  onChangePrompt: (val: string) => void;
  usageCounts: SubscriptionUsageMap;
  onAdjustUsage: (providerId: ProviderId, delta: number) => void;
  onResetUsage: () => void;
  onStartEasyRelay: () => void;
  onStopHarness: () => void;
  onSubmitRelayStep: (stepId: string, output: string, skipped?: boolean) => void;
  isRunning: boolean;
  activeRun: HarnessRun | null;
  validationErrors: string[];
  onNavigateContext: () => void;
  onSwitchToPro: () => void;
}

export function EasyModeStudio({
  workflowId,
  onSelectWorkflow,
  easyPreset,
  plans,
  contextDocs,
  prompt,
  onChangePrompt,
  usageCounts,
  onAdjustUsage,
  onResetUsage,
  onStartEasyRelay,
  onStopHarness,
  onSubmitRelayStep,
  isRunning,
  activeRun,
  validationErrors,
  onNavigateContext,
  onSwitchToPro,
}: EasyModeStudioProps) {
  const { locale, t } = useLanguage();
  const workflows = useMemo(() => getEasyWorkflows(locale), [locale]);
  const selectedWorkflow =
    workflows.find((wf) => wf.id === workflowId) ?? workflows[0];

  const planById = useMemo(
    () => new Map(plans.map((p) => [p.id, p])),
    [plans]
  );

  const pace = useMemo(
    () => computeSubscriptionPace(plans, usageCounts),
    [plans, usageCounts]
  );

  const [dispatchedStepIds, setDispatchedStepIds] = useState<Set<string>>(
    () => new Set()
  );
  const [copiedStepId, setCopiedStepId] = useState<string | null>(null);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [showCompletedAccordion, setShowCompletedAccordion] = useState(false);
  const [draftResponses, setDraftResponses] = useState<Record<string, string>>({});
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});
  const [copiedFinal, setCopiedFinal] = useState(false);

  useEffect(() => {
    setDispatchedStepIds(new Set());
    setShowPromptPreview(false);
    setStepErrors({});
  }, [activeRun?.id]);

  useEffect(() => {
    if (activeRun?.status === 'completed') {
      setDraftResponses({});
      setStepErrors({});
    }
  }, [activeRun?.id, activeRun?.status]);

  const markStepDispatched = (stepId: string) => {
    setDispatchedStepIds((prev) => {
      if (prev.has(stepId)) return prev;
      const next = new Set(prev);
      next.add(stepId);
      return next;
    });
  };

  const handleCopyPrompt = async (stepId: string, packet: string) => {
    markStepDispatched(stepId);
    try {
      await navigator.clipboard.writeText(packet);
      setCopiedStepId(stepId);
      setTimeout(() => setCopiedStepId(null), 1800);
    } catch {
      setCopiedStepId(null);
    }
  };

  const handleCompleteStep = (stepId: string) => {
    const text = (draftResponses[stepId] ?? '').trim();
    if (!text) {
      setStepErrors((prev) => ({
        ...prev,
        [stepId]: t('pasteRequiredError'),
      }));
      return;
    }
    setStepErrors((prev) => {
      const next = { ...prev };
      delete next[stepId];
      return next;
    });
    onSubmitRelayStep(stepId, text, false);
  };

  const handleFocusStep = (stepId: string) => {
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`easy-step-${stepId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleCopyFinal = async () => {
    if (!activeRun) return;
    try {
      await navigator.clipboard.writeText(
        activeRun.finalOutput || formatRunAsMarkdown(activeRun)
      );
      setCopiedFinal(true);
      setTimeout(() => setCopiedFinal(false), 1800);
    } catch {
      setCopiedFinal(false);
    }
  };

  const handleDownloadReport = () => {
    if (!activeRun) return;
    const blob = new Blob([formatRunAsMarkdown(activeRun)], {
      type: 'text/markdown',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tandem-easy-${activeRun.id}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeStep = activeRun?.steps.find(
    (s) => s.status === 'awaiting_input' || s.status === 'running'
  );
  const completedSteps = activeRun
    ? activeRun.steps.filter(
        (s) => s.status === 'completed' || s.status === 'skipped'
      )
    : [];
  const upcomingSteps = activeRun
    ? activeRun.steps.filter((s) => s.status === 'pending')
    : [];

  const activeStepNumber = activeStep
    ? activeRun!.steps.findIndex((s) => s.stepId === activeStep.stepId) + 1
    : 0;
  const activeDocsCount = contextDocs.filter((d) => d.includedInRuns).length;

  const recPlanName =
    planById.get(pace.recommendedProviderId)?.name ?? pace.recommendedProviderId;
  const tightPlanName = pace.tightestProviderId
    ? (planById.get(pace.tightestProviderId)?.name ?? pace.tightestProviderId)
    : '';

  return (
    <div className="space-y-6" data-testid="easy-mode-studio">
      {/* Section 1: Beginner Header + 4 Ready-to-Use Workflows */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 text-balance">
            {t('easyHeroTitle')}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed max-w-3xl">
            {t('easyHeroSubtitle')}
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              {t('easyStep1Heading')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {workflows.map((wf) => {
                const isSelected = wf.id === selectedWorkflow.id;
                return (
                  <button
                    key={wf.id}
                    type="button"
                    onClick={() => onSelectWorkflow(wf.id)}
                    aria-pressed={isSelected}
                    data-testid={`easy-wf-${wf.id}`}
                    className={`rounded-lg border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">
                      {wf.title}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      {wf.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3-AI Division Preview */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="text-xs font-medium text-slate-500 mb-3">
              {t('easyTeamOrderLabel')}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {selectedWorkflow.roles.map((role, idx) => {
                const plan = planById.get(role.providerId);
                return (
                  <div
                    key={`${selectedWorkflow.id}-${role.providerId}`}
                    className="rounded-md border border-slate-200 bg-white p-3.5 flex flex-col justify-between gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}. {plan?.name ?? role.providerId}
                      </span>
                      {idx < selectedWorkflow.roles.length - 1 && (
                        <ArrowRight
                          className="h-3.5 w-3.5 text-slate-400 hidden md:block shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-900">
                      {role.title}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {role.superpower}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Plain-Language Idea Box + Start Action */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label
            htmlFor="easy-idea-input"
            className="text-sm font-semibold text-slate-900"
          >
            {t('easyStep2Heading')}
          </label>
          <button
            type="button"
            onClick={onNavigateContext}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline self-start sm:self-auto"
          >
            {t('sharedDocsAttached', {
              count: activeDocsCount,
              docUnit: activeDocsCount === 1 ? t('docSingular') : t('docPlural'),
            })}
          </button>
        </div>

        <textarea
          id="easy-idea-input"
          rows={3}
          value={prompt}
          onChange={(e) => onChangePrompt(e.target.value)}
          placeholder={t('easyIdeaPlaceholder')}
          className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
        />

        {/* Quick 1-tap example ideas */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">{t('easyTryExampleLabel')}</span>
          {selectedWorkflow.exampleBriefs.map((example, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onChangePrompt(example)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:border-slate-300 hover:bg-slate-100 transition-colors text-left"
            >
              {example}
            </button>
          ))}
        </div>

        {validationErrors.length > 0 && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 space-y-1"
          >
            {validationErrors.map((err, idx) => (
              <div key={idx}>{err}</div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => onChangePrompt(selectedWorkflow.defaultBrief)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('loadTemplateBrief')}</span>
          </button>

          <div className="flex items-center gap-2">
            {isRunning ? (
              <button
                type="button"
                onClick={onStopHarness}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-red-600"
              >
                <Square className="h-3.5 w-3.5" />
                <span>{t('stopSession')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartEasyRelay}
                data-testid="easy-start-btn"
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <Play className="h-4 w-4" />
                <span>
                  {activeRun?.status === 'completed'
                    ? t('easyRestartBtn')
                    : t('easyStartTeamBtn')}
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Section 3: Visual n8n Workflow Canvas & Progress Card */}
      <LiveActivityVisual
        uiMode="easy"
        preset={easyPreset}
        plans={plans}
        prompt={prompt}
        activeRun={activeRun}
        dispatchedStepIds={dispatchedStepIds}
        onFocusStep={handleFocusStep}
        onSelectAgent={() => undefined}
        onMarkDispatched={markStepDispatched}
      />

      {/* Section 4: Guided Step-by-Step Relay Workbench (Only shows active step clearly) */}
      {activeRun && (
        <section
          className="rounded-lg border border-slate-200 bg-white overflow-hidden"
          data-testid="easy-guided-workbench"
        >
          {activeRun.status === 'completed' ? (
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {t('easyGuidedDoneTitle')}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {t('easyGuidedDoneSubtitle')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyFinal}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                  >
                    {copiedFinal ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedFinal ? t('copied') : t('copyMarkdown')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadReport}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('exportReport')}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50/50 p-4 sm:p-5">
                {activeRun.finalOutput ? (
                  <MarkdownOutput content={activeRun.finalOutput} />
                ) : (
                  <p className="text-sm text-slate-500">{t('deliverableEmpty')}</p>
                )}
              </div>
            </div>
          ) : activeStep ? (
            <div
              id={`easy-step-${activeStep.stepId}`}
              className="p-5 sm:p-6 space-y-5"
            >
              {(() => {
                const plan = planById.get(activeStep.providerId);
                const planName = plan?.name ?? activeStep.providerId;
                const isLastStep = upcomingSteps.length === 0;

                return (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          {t('easyGuidedActiveTitle', {
                            step: activeStepNumber,
                            total: activeRun.steps.length,
                            agent: activeStep.agentName,
                          })}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {activeStep.role} · {planName} ({activeStep.modelId})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowPromptPreview((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 self-start sm:self-auto"
                      >
                        {showPromptPreview ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {showPromptPreview
                            ? t('easyGuidedHidePrompt')
                            : t('easyGuidedShowPrompt')}
                        </span>
                      </button>
                    </div>

                    {/* Clear 2-button action row: Step 1 Copy + Step 2 Open AI */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyPrompt(activeStep.stepId, activeStep.handoffPrompt)
                        }
                        data-testid="easy-copy-prompt-btn"
                        className="flex items-center justify-center gap-2 rounded-md border border-blue-600 bg-blue-50/60 px-4 py-3 text-sm font-semibold text-blue-800 hover:bg-blue-100/70 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        {copiedStepId === activeStep.stepId ? (
                          <Check className="h-4 w-4 text-emerald-700 shrink-0" />
                        ) : (
                          <Copy className="h-4 w-4 shrink-0" />
                        )}
                        <span>
                          {copiedStepId === activeStep.stepId
                            ? t('promptCopied')
                            : t('easyGuidedAction1')}
                        </span>
                      </button>

                      {plan?.webAppUrl && (
                        <a
                          href={plan.webAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => markStepDispatched(activeStep.stepId)}
                          className="flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
                        >
                          <span>
                            {t('easyGuidedAction2', { plan: planName })}
                          </span>
                          <ExternalLink className="h-4 w-4 shrink-0" />
                        </a>
                      )}
                    </div>

                    {showPromptPreview && (
                      <pre className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 font-mono whitespace-pre-wrap max-h-52 overflow-y-auto">
                        {activeStep.handoffPrompt}
                      </pre>
                    )}

                    {/* Step 3: Paste Reply & Advance */}
                    <div className="space-y-2.5">
                      <label
                        htmlFor={`easy-reply-${activeStep.stepId}`}
                        className="block text-sm font-semibold text-slate-900"
                      >
                        {t('easyGuidedAction3', { plan: planName })}
                      </label>
                      <textarea
                        id={`easy-reply-${activeStep.stepId}`}
                        rows={5}
                        value={draftResponses[activeStep.stepId] ?? ''}
                        onChange={(e) =>
                          setDraftResponses((prev) => ({
                            ...prev,
                            [activeStep.stepId]: e.target.value,
                          }))
                        }
                        placeholder={t('step2PastePlaceholder', { plan: planName })}
                        className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
                      />

                      {stepErrors[activeStep.stepId] && (
                        <p role="alert" className="text-xs font-medium text-red-700">
                          {stepErrors[activeStep.stepId]}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onSubmitRelayStep(activeStep.stepId, '', true)
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
                        >
                          <SkipForward className="h-3.5 w-3.5" />
                          <span>{t('skipStepBtn')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCompleteStep(activeStep.stepId)}
                          data-testid="easy-complete-step-btn"
                          className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600"
                        >
                          <Check className="h-4 w-4" />
                          <span>
                            {isLastStep
                              ? t('easyGuidedFinishBtn')
                              : t('easyGuidedNextBtn')}
                          </span>
                        </button>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : null}

          {/* Completed steps collapsible & upcoming steps summary */}
          {(completedSteps.length > 0 || upcomingSteps.length > 0) &&
            activeRun.status !== 'completed' && (
              <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 space-y-3">
                {completedSteps.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowCompletedAccordion((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-900"
                    >
                      {showCompletedAccordion ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {t('easyGuidedPrevDone', { count: completedSteps.length })}
                      </span>
                    </button>

                    {showCompletedAccordion && (
                      <div className="mt-2.5 space-y-3">
                        {completedSteps.map((step) => (
                          <div
                            key={step.stepId}
                            className="rounded-md border border-slate-200 bg-white p-3.5"
                          >
                            <div className="text-xs font-semibold text-slate-900 mb-1.5">
                              {step.agentName} · {step.role}
                            </div>
                            {step.status === 'skipped' ? (
                              <p className="text-xs italic text-slate-500">
                                {t('skippedDuringRun')}
                              </p>
                            ) : (
                              <MarkdownOutput content={step.output} />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {upcomingSteps.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="font-medium text-slate-500">
                      {t('easyGuidedComingUp')}:
                    </span>
                    {upcomingSteps.map((step, idx) => (
                      <span key={step.stepId} className="inline-flex items-center gap-1.5">
                        <span className="font-medium text-slate-800">
                          {step.agentName}
                        </span>
                        {idx < upcomingSteps.length - 1 && (
                          <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
        </section>
      )}

      {/* Section 5: 3-Subscription Quota Pace Tracker (Anti-Waste) */}
      <section
        aria-label={t('easyQuotaTitle')}
        data-testid="easy-quota-pace"
        className="rounded-lg border border-slate-200 bg-white overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {t('easyQuotaTitle')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">{t('easyQuotaSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onResetUsage}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline self-start sm:self-auto whitespace-nowrap"
          >
            {t('easyQuotaResetBtn')}
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {pace.items.map((item) => {
              const levelText =
                item.level === 'near_limit'
                  ? t('easyQuotaNearLimit')
                  : item.level === 'moderate'
                    ? t('easyQuotaModerate')
                    : t('easyQuotaComfortable');
              const levelColor =
                item.level === 'near_limit'
                  ? 'text-amber-700'
                  : item.level === 'moderate'
                    ? 'text-blue-700'
                    : 'text-emerald-700';
              const barColor =
                item.level === 'near_limit'
                  ? 'bg-amber-500'
                  : item.level === 'moderate'
                    ? 'bg-blue-600'
                    : 'bg-emerald-600';

              return (
                <div
                  key={item.providerId}
                  data-testid={`quota-card-${item.providerId}`}
                  className="rounded-md border border-slate-200 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {item.planLabel}
                      </div>
                    </div>
                    <span className={`text-xs font-semibold shrink-0 ${levelColor}`}>
                      {levelText}
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${item.usedPercent}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="font-mono text-xs tabular-nums text-slate-600">
                      {t('easyQuotaUsedOf', {
                        used: item.used,
                        limit: item.limit,
                        hours: item.windowHours,
                      })}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAdjustUsage(item.providerId, -1)}
                        disabled={item.used <= 0}
                        aria-label={`Decrease ${item.name} usage`}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onAdjustUsage(item.providerId, 1)}
                        aria-label={`Increase ${item.name} usage`}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-700">
            <span>
              {pace.anyNearLimit && tightPlanName
                ? t('easyQuotaTipNear', { tight: tightPlanName, rec: recPlanName })
                : t('easyQuotaTipBalanced', { rec: recPlanName })}
            </span>
            <button
              type="button"
              onClick={onSwitchToPro}
              className="text-blue-700 hover:text-blue-800 font-medium hover:underline whitespace-nowrap self-start sm:self-auto"
            >
              {t('easySwitchToProHint')} → {t('modeProShort')}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
