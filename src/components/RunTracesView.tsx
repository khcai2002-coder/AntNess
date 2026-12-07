import { memo, useEffect, useRef, useState } from 'react';
import { Columns2, Download, ListOrdered, Search, Upload } from 'lucide-react';
import { formatRunAsMarkdown, parseImportedRunJson } from '../lib/harnessEngine';
import { useLanguage } from '../lib/LanguageContext';
import type { TranslationKey } from '../lib/i18n';
import type { HarnessRun, TopologyMode } from '../types/harness';
import { MarkdownOutput } from './MarkdownOutput';

interface RunTracesViewProps {
  runs: HarnessRun[];
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
  onImportRun: (run: HarnessRun) => void;
}

const TOPOLOGY_FILTERS: Array<{ value: 'all' | TopologyMode; labelKey: TranslationKey }> = [
  { value: 'all', labelKey: 'topologyAll' },
  { value: 'sequential', labelKey: 'topologySequential' },
  { value: 'parallel_council', labelKey: 'topologyParallelCouncil' },
  { value: 'debate', labelKey: 'topologyDebate' },
  { value: 'router', labelKey: 'topologyRouter' },
];

const TOPOLOGY_LABEL_KEY: Record<TopologyMode, TranslationKey> = {
  sequential: 'topologySequential',
  parallel_council: 'topologyParallelCouncil',
  debate: 'topologyDebate',
  router: 'topologyRouter',
};

export const RunTracesView = memo(function RunTracesView({
  runs,
  selectedRunId,
  onSelectRun,
  onImportRun,
}: RunTracesViewProps) {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [topologyFilter, setTopologyFilter] = useState<'all' | TopologyMode>('all');
  const [inspectorMode, setInspectorMode] = useState<'trace' | 'compare'>('trace');
  const [leftStepId, setLeftStepId] = useState<string>('');
  const [rightStepId, setRightStepId] = useState<string>('');
  const [importError, setImportError] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredRuns = runs.filter((run) => {
    if (topologyFilter !== 'all' && run.topology !== topologyFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        run.presetName.toLowerCase().includes(q) ||
        run.prompt.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeRun =
    filteredRuns.find((run) => run.id === selectedRunId) ??
    filteredRuns[0] ??
    null;

  useEffect(() => {
    if (!activeRun || activeRun.steps.length === 0) return;
    setLeftStepId(activeRun.steps[0].stepId);
    setRightStepId(activeRun.steps[Math.min(1, activeRun.steps.length - 1)].stepId);
  }, [activeRun?.id]);

  const handleDownloadReport = (run: HarnessRun) => {
    const md = formatRunAsMarkdown(run);
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `antness-run-${run.id}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedRunJson(text);
      onImportRun(imported);
      setImportError('');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not parse run JSON.');
    } finally {
      e.target.value = '';
    }
  };

  const leftStep = activeRun?.steps.find((s) => s.stepId === leftStepId) ?? activeRun?.steps[0];
  const rightStep =
    activeRun?.steps.find((s) => s.stepId === rightStepId) ??
    activeRun?.steps[Math.min(1, (activeRun?.steps.length ?? 1) - 1)];

  const runStatusLabel = (status: HarnessRun['status']) => {
    if (status === 'completed') return t('statusCompleted');
    if (status === 'error') return t('statusError');
    if (status === 'stopped') return t('statusStopped');
    return t('statusRunning');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('tracesTitle')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('tracesSubtitle')}</p>
        </div>

        <div className="shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileImport}
            className="sr-only"
            aria-label={t('importCliRun')}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{t('importCliRun')}</span>
          </button>
        </div>
      </div>

      {importError && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
          {importError}
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label={t('searchRunsPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchRunsPlaceholder')}
              className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
            {TOPOLOGY_FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setTopologyFilter(item.value)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  topologyFilter === item.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t(item.labelKey)}
              </button>
            ))}
          </div>
        </div>

        {filteredRuns.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">{t('noMatchingRuns')}</p>
            <p className="mt-1 text-xs text-slate-500">{t('noMatchingRunsHint')}</p>
            {(search || topologyFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setTopologyFilter('all');
                }}
                className="mt-4 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t('clearFilters')}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">{t('colHarnessBrief')}</th>
                  <th className="py-2.5 px-3">{t('colMode')}</th>
                  <th className="py-2.5 px-3">{t('colTopology')}</th>
                  <th className="py-2.5 px-3 text-right">{t('colSteps')}</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">{t('colStatus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredRuns.map((run) => {
                  const selected = activeRun?.id === run.id;
                  return (
                    <tr
                      key={run.id}
                      onClick={() => onSelectRun(run.id)}
                      className={`cursor-pointer transition-colors ${
                        selected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 pl-5 pr-3 max-w-md">
                        <button
                          type="button"
                          onClick={() => onSelectRun(run.id)}
                          className="text-left w-full focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
                        >
                          <div className="font-semibold text-slate-900 truncate">
                            {run.presetName}
                          </div>
                          <div className="text-xs text-slate-500 truncate">{run.prompt}</div>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {run.executionMode === 'local_cli'
                          ? t('modeLocalCliShort')
                          : t('modeWebRelayShort')}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {t(TOPOLOGY_LABEL_KEY[run.topology])}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-700">
                        {run.steps.length}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            run.status === 'completed'
                              ? 'text-emerald-700'
                              : run.status === 'error'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }
                        >
                          {runStatusLabel(run.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {activeRun && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{activeRun.presetName}</h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono">{activeRun.id}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeRun.executionMode === 'local_cli'
                    ? t('modeLocalCli')
                    : t('modeWebRelay')}
                </span>
                <span aria-hidden="true">·</span>
                <span>{t(TOPOLOGY_LABEL_KEY[activeRun.topology])}</span>
                <span aria-hidden="true">·</span>
                <span>{new Date(activeRun.startedAt).toLocaleString()}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setInspectorMode('trace')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded whitespace-nowrap ${
                    inspectorMode === 'trace'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListOrdered className="h-3.5 w-3.5" />
                  <span>{t('handoffTraceTab')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorMode('compare')}
                  disabled={activeRun.steps.length < 2}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded whitespace-nowrap disabled:opacity-50 ${
                    inspectorMode === 'compare'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  <span>{t('compareAgentsTab')}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleDownloadReport(activeRun)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('reportMdBtn')}</span>
              </button>
            </div>
          </div>

          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200">
            <div className="text-xs font-medium text-slate-500">{t('taskBriefHeading')}</div>
            <p className="mt-1 text-sm text-slate-800">{activeRun.prompt}</p>
          </div>

          {inspectorMode === 'trace' ? (
            <div className="divide-y divide-slate-200">
              {activeRun.steps.map((step, index) => (
                <div key={step.stepId} className="p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {step.agentName}
                      </span>
                      <span className="text-xs text-slate-500">
                        {t('stepMeta', {
                          role: step.role,
                          stage: step.stageIndex + 1,
                          round: step.round,
                        })}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-500">
                      <span>
                        {step.providerId} / {step.modelId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>~{step.estimatedTokens} tok</span>
                    </div>
                  </div>

                  <div className="mt-3">
                    {step.status === 'error' ? (
                      <p className="text-sm text-red-700 font-medium">{step.error}</p>
                    ) : step.status === 'skipped' ? (
                      <p className="text-xs italic text-slate-500">{t('stepSkipped')}</p>
                    ) : (
                      <MarkdownOutput content={step.output} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="compare-left" className="block text-xs font-medium text-slate-700 mb-1.5">
                    {t('leftAgentOutput')}
                  </label>
                  <select
                    id="compare-left"
                    value={leftStep?.stepId ?? ''}
                    onChange={(e) => setLeftStepId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {activeRun.steps.map((step, idx) => (
                      <option key={step.stepId} value={step.stepId}>
                        {idx + 1}. {step.agentName} ({step.modelId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="compare-right" className="block text-xs font-medium text-slate-700 mb-1.5">
                    {t('rightAgentOutput')}
                  </label>
                  <select
                    id="compare-right"
                    value={rightStep?.stepId ?? ''}
                    onChange={(e) => setRightStepId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {activeRun.steps.map((step, idx) => (
                      <option key={step.stepId} value={step.stepId}>
                        {idx + 1}. {step.agentName} ({step.modelId})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                {[leftStep, rightStep].map((step, colIdx) => (
                  <div key={colIdx} className="p-5">
                    {step ? (
                      <>
                        <div className="pb-3 mb-3 border-b border-slate-200">
                          <div className="text-sm font-semibold text-slate-900">{step.agentName}</div>
                          <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                            {step.role} · {step.providerId} / {step.modelId} · ~{step.estimatedTokens} tok
                          </div>
                        </div>
                        <MarkdownOutput content={step.output} compact />
                      </>
                    ) : (
                      <p className="text-sm text-slate-500">{t('selectStepCompare')}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
