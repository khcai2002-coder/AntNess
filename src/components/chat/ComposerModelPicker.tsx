import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useWorkspaceText } from '../../lib/workspaceI18n';
import type { HarnessAgent, ProviderId, SubscribedPlan } from '../../types/harness';
import { PROVIDER_SHORT } from './chatConstants';

interface ComposerModelPickerProps {
  currentPlan: SubscribedPlan;
  subscribedPlans: SubscribedPlan[];
  plans: SubscribedPlan[];
  providerId: ProviderId;
  modelId: string;
  onChangeProviderModel: (providerId: ProviderId, modelId: string) => void;
  projectAgents?: HarnessAgent[];
  selectedProjectAgent?: HarnessAgent | null;
  onSelectProjectAgent?: (agentId: string) => void;
}

export function ComposerModelPicker({
  currentPlan,
  subscribedPlans,
  plans,
  providerId,
  modelId,
  onChangeProviderModel,
  projectAgents,
  selectedProjectAgent,
  onSelectProjectAgent,
}: ComposerModelPickerProps) {
  const wt = useWorkspaceText();
  const [showModelPicker, setShowModelPicker] = useState(false);

  const modelPickerRef = useRef<HTMLDivElement | null>(null);
  const modelTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showModelPicker) return;
    const focusTimer = window.requestAnimationFrame(() => {
      const selectedOption =
        modelMenuRef.current?.querySelector<HTMLButtonElement>(
          '[role="option"][aria-selected="true"]'
        ) ??
        modelMenuRef.current?.querySelector<HTMLButtonElement>('[role="option"]');
      selectedOption?.focus();
    });
    const handlePointerDown = (e: MouseEvent) => {
      if (
        modelPickerRef.current &&
        !modelPickerRef.current.contains(e.target as Node)
      ) {
        setShowModelPicker(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowModelPicker(false);
        modelTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showModelPicker]);

  const badge = PROVIDER_SHORT[currentPlan.id] ?? PROVIDER_SHORT.claude;
  const hasProjectAgents =
    Boolean(projectAgents && projectAgents.length > 0) &&
    Boolean(selectedProjectAgent) &&
    Boolean(onSelectProjectAgent);

  return (
    <div ref={modelPickerRef} className="relative">
      <button
        ref={modelTriggerRef}
        type="button"
        data-testid="composer-model-pill"
        aria-haspopup="listbox"
        aria-expanded={showModelPicker}
        onClick={() => setShowModelPicker((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setShowModelPicker(true);
          }
        }}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50/90 hover:bg-slate-100/80 px-2.5 py-1 text-xs transition-colors max-w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <span
          className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold shrink-0 ${badge.cls}`}
        >
          {badge.short}
        </span>

        {hasProjectAgents && selectedProjectAgent ? (
          <span
            data-testid="project-chat-agent-select"
            className="font-semibold text-slate-800 truncate max-w-[230px]"
          >
            {selectedProjectAgent.name}:{' '}
            <span className="font-medium text-slate-600">
              {selectedProjectAgent.modelId}
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 min-w-0">
            <span className="font-semibold text-slate-900">
              {currentPlan.planLabel.replace(/\s*Subscription$/i, '')}
            </span>
            <span className="text-slate-400 font-medium">:</span>
            <span className="font-medium text-slate-700 truncate max-w-[165px]">
              {currentPlan.availableModels.find((m) => m.id === modelId)?.label ??
                modelId}
            </span>
          </span>
        )}
        <ChevronDown
          className={`h-3 w-3 text-slate-400 shrink-0 transition-transform ${
            showModelPicker ? 'rotate-180' : ''
          }`}
        />
      </button>

      {showModelPicker && (
        <div
          ref={modelMenuRef}
          role="listbox"
          aria-label={wt('chatModelLabel')}
          data-testid="composer-model-menu"
          onKeyDown={(e) => {
            const options = Array.from(
              modelMenuRef.current?.querySelectorAll<HTMLButtonElement>(
                '[role="option"]'
              ) ?? []
            );
            if (options.length === 0) return;
            const activeIdx = options.indexOf(
              document.activeElement as HTMLButtonElement
            );
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              const next = options[(activeIdx + 1) % options.length] ?? options[0];
              next.focus();
              next.scrollIntoView({ block: 'nearest' });
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              const prev =
                options[(activeIdx - 1 + options.length) % options.length] ??
                options[options.length - 1];
              prev.focus();
              prev.scrollIntoView({ block: 'nearest' });
            } else if (e.key === 'Home') {
              e.preventDefault();
              options[0].focus();
              options[0].scrollIntoView({ block: 'nearest' });
            } else if (e.key === 'End') {
              e.preventDefault();
              const last = options[options.length - 1];
              last.focus();
              last.scrollIntoView({ block: 'nearest' });
            } else if (e.key === 'Tab') {
              setShowModelPicker(false);
            }
          }}
          className="absolute bottom-full left-0 mb-2 w-72 max-w-[calc(100vw-2rem)] max-h-[min(20rem,45vh)] overflow-y-auto rounded-xl border border-slate-200 bg-white text-slate-900 shadow-lg p-1.5 z-50 space-y-1"
        >
          {hasProjectAgents && projectAgents && selectedProjectAgent && onSelectProjectAgent
            ? projectAgents.map((agent) => {
                const agentPlan = plans.find((p) => p.id === agent.providerId);
                const agentBadge =
                  PROVIDER_SHORT[agent.providerId] ?? PROVIDER_SHORT.claude;
                const isSelected = agent.id === selectedProjectAgent.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelectProjectAgent(agent.id);
                      setShowModelPicker(false);
                      modelTriggerRef.current?.focus();
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isSelected
                        ? 'bg-indigo-500/15 text-indigo-600 font-semibold'
                        : 'text-slate-800 hover:bg-slate-50 focus:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold shrink-0 ${agentBadge.cls}`}
                      >
                        {agentBadge.short}
                      </span>
                      <span className="truncate">
                        {agent.name} ·{' '}
                        <span className="font-mono text-[11px] text-slate-500">
                          {agentPlan?.name ?? agent.providerId} / {agent.modelId}
                        </span>
                        {!agent.enabled ? ` [${wt('mindmapPausedTag')}]` : ''}
                      </span>
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })
            : subscribedPlans.map((plan) => {
                const planBadge =
                  PROVIDER_SHORT[plan.id] ?? PROVIDER_SHORT.claude;
                return (
                  <div key={plan.id} className="py-1">
                    <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold ${planBadge.cls}`}
                      >
                        {planBadge.short}
                      </span>
                      <span>
                        {plan.planLabel.replace(/\s*Subscription$/i, '')}
                      </span>
                    </div>
                    <div className="space-y-0.5 mt-0.5">
                      {plan.availableModels.map((model) => {
                        const isSelected =
                          providerId === plan.id && modelId === model.id;
                        return (
                          <button
                            key={model.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              onChangeProviderModel(plan.id, model.id);
                              setShowModelPicker(false);
                              modelTriggerRef.current?.focus();
                            }}
                            className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                              isSelected
                                ? 'bg-indigo-500/15 text-indigo-600 font-semibold'
                                : 'text-slate-800 hover:bg-slate-50 focus:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">{model.label}</span>
                            {isSelected && (
                              <Check className="h-3.5 w-3.5 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
        </div>
      )}
    </div>
  );
}
