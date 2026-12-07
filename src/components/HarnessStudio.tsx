import { Suspense, lazy, useEffect, useState } from 'react';
import type {
  ContextDocument,
  ExecutionMode,
  HarnessAgent,
  HarnessPreset,
  HarnessRun,
  LocalBridgeHealth,
  SubscribedPlan,
} from '../types/harness';

const LiveActivityVisual = lazy(() =>
  import('./LiveActivityVisual').then((m) => ({ default: m.LiveActivityVisual }))
);

interface HarnessStudioProps {
  preset: HarnessPreset;
  plans: SubscribedPlan[];
  contextDocs: ContextDocument[];
  prompt: string;
  onChangePrompt: (prompt: string) => void;
  sharedInstructions?: string;
  onChangeSharedInstructions?: (instructions: string) => void;
  executionMode: ExecutionMode;
  onChangeExecutionMode: (mode: ExecutionMode) => void;
  bridgeHealth: LocalBridgeHealth | null;
  onCheckLocalBridge: () => Promise<void>;
  onOpenBridgeModal: () => void;
  onUpdatePreset: (updates: Partial<HarnessPreset>) => void;
  onAddAgent: (agent: Omit<HarnessAgent, 'id'>) => void;
  onUpdateAgent: (agentId: string, updates: Partial<HarnessAgent>) => void;
  onDeleteAgent: (agentId: string) => void;
  onMoveAgent: (agentId: string, direction: 'up' | 'down') => void;
  onStartHarness: () => void;
  onStopHarness: () => void;
  onSubmitRelayStep: (stepId: string, output: string, skipped?: boolean) => void;
  isRunning: boolean;
  activeRun: HarnessRun | null;
  validationErrors: string[];
  onNavigateContext: () => void;
  onNavigatePlans: () => void;
}

export function HarnessStudio({
  preset,
  plans,
  prompt,
  onChangePrompt,
  sharedInstructions,
  onChangeSharedInstructions,
  executionMode,
  onChangeExecutionMode,
  onUpdatePreset,
  onAddAgent,
  onUpdateAgent,
  onDeleteAgent,
  onMoveAgent,
  activeRun,
}: HarnessStudioProps) {
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    preset.agents[0]?.id ?? ''
  );

  useEffect(() => {
    setSelectedAgentId(preset.agents[0]?.id ?? '');
  }, [preset.id]);

  const selectedAgent =
    preset.agents.find((agent) => agent.id === selectedAgentId) ??
    preset.agents[0] ??
    null;

  return (
    <div className="space-y-6">
      <Suspense
        fallback={
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
            Loading workflow canvas…
          </div>
        }
      >
        <LiveActivityVisual
          editable
          designOnly
          uiMode="easy"
          selectedAgentId={selectedAgent?.id}
          preset={preset}
          plans={plans}
          prompt={prompt}
          sharedInstructions={sharedInstructions}
          onChangeSharedInstructions={onChangeSharedInstructions}
          onChangePrompt={onChangePrompt}
          activeRun={activeRun}
          topologyControls={{
            topology: preset.topology,
            maxRounds: preset.maxRounds,
            executionMode,
            onUpdatePreset,
            onChangeExecutionMode,
          }}
          onAddAgent={onAddAgent}
          onUpdateAgent={onUpdateAgent}
          onDeleteAgent={onDeleteAgent}
          onMoveAgent={onMoveAgent}
          onSelectAgent={setSelectedAgentId}
        />
      </Suspense>
    </div>
  );
}
