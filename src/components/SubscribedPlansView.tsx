import { memo, useState } from 'react';
import { Download, ExternalLink, RefreshCw, Terminal } from 'lucide-react';
import { useLanguage } from '../lib/LanguageContext';
import type { TranslationKey } from '../lib/i18n';
import type {
  LocalBridgeHealth,
  PlanTier,
  ProviderId,
  SubscribedPlan,
  SubscriptionConnectionMode,
} from '../types/harness';

interface SubscribedPlansViewProps {
  plans: SubscribedPlan[];
  bridgeHealth: LocalBridgeHealth | null;
  onUpdatePlan: (id: ProviderId, updates: Partial<SubscribedPlan>) => void;
  onCheckLocalBridge: () => Promise<void>;
  onOpenBridgeModal: () => void;
}

const TIER_KEYS: Record<PlanTier, TranslationKey> = {
  plus_pro: 'tierPlusPro',
  max_ultra: 'tierMaxUltra',
  team_workspace: 'tierWorkspace',
  local_free: 'tierLocalFree',
};

export const SubscribedPlansView = memo(function SubscribedPlansView({
  plans,
  bridgeHealth,
  onUpdatePlan,
  onCheckLocalBridge,
  onOpenBridgeModal,
}: SubscribedPlansViewProps) {
  const { t } = useLanguage();
  const visiblePlans = plans;
  const [selectedPlanId, setSelectedPlanId] = useState<ProviderId>('claude');
  const [checkingBridge, setCheckingBridge] = useState(false);

  const selectedPlan =
    visiblePlans.find((plan) => plan.id === selectedPlanId) ?? visiblePlans[0];
  const activePlans = visiblePlans.filter((plan) => plan.subscribed);
  const monthlySpend = activePlans.reduce((sum, plan) => sum + plan.monthlyPlanCostUsd, 0);

  const handleCheckBridge = async () => {
    setCheckingBridge(true);
    try {
      await onCheckLocalBridge();
    } finally {
      setCheckingBridge(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('subsTitle')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('subsSubtitle')}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCheckBridge}
            disabled={checkingBridge}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingBridge ? 'animate-spin' : ''}`} />
            <span>{checkingBridge ? t('checkingBridge') : t('checkLocalCliBridge')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenBridgeModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t('getLocalCliRunner')}</span>
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Terminal className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {t('twoWaysTitle')}
            </div>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed max-w-2xl">
              {t('twoWaysBodyWeb')} {t('twoWaysBodyCli')}
            </p>
            {bridgeHealth && (
              <p className="mt-1.5 text-xs font-medium">
                <span className={bridgeHealth.reachable ? 'text-emerald-700' : 'text-slate-600'}>
                  {bridgeHealth.reachable
                    ? t('bridgeDetectedLine')
                    : t('bridgeNotRunningLine')}
                </span>
                <span className="text-slate-400 font-mono font-normal">
                  {' '}· {t('checkedAt', { time: new Date(bridgeHealth.checkedAt).toLocaleTimeString() })}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-6 shrink-0 text-right border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-200">
          <div>
            <div className="text-xs text-slate-500">{t('activeSubscriptionsStat')}</div>
            <div className="font-mono text-base font-bold tabular-nums text-slate-900">
              {activePlans.length} / {visiblePlans.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{t('monthlyPlansStat')}</div>
            <div className="font-mono text-base font-bold tabular-nums text-slate-900">
              ${monthlySpend}{t('perMonthUnit')}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">{t('subscriptionRosterTitle')}</h2>
            <span className="text-xs text-slate-500">{t('subscriptionRosterHint')}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">{t('colActive')}</th>
                  <th className="py-2.5 px-3">{t('colSubscriptionPlan')}</th>
                  <th className="py-2.5 px-3">{t('colConnectionMode')}</th>
                  <th className="py-2.5 px-3 text-right">{t('colQuotaCap')}</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">{t('colCliDetected')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {visiblePlans.map((plan) => {
                  const isSelected = plan.id === selectedPlan.id;
                  const cliDetected = bridgeHealth?.detectedClis?.[plan.id];
                  return (
                    <tr
                      key={plan.id}
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td
                        className="py-3.5 pl-5 pr-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Mark ${plan.name} as subscribed`}
                          checked={plan.subscribed}
                          onChange={(e) =>
                            onUpdatePlan(plan.id, { subscribed: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => setSelectedPlanId(plan.id)}
                          className="text-left focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
                        >
                          <div className="font-semibold text-slate-900">{plan.name}</div>
                          <div className="text-xs text-slate-500">
                            {plan.planLabel} · ${plan.monthlyPlanCostUsd}{t('perMonthUnit')}
                          </div>
                        </button>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                        {plan.connectionMode === 'local_cli'
                          ? `${t('modeLocalCliShort')} (${plan.cliBinary || 'n/a'})`
                          : t('modeWebRelay')}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {plan.windowMessageLimit >= 999
                          ? t('unlimited')
                          : `${plan.windowMessageLimit} / ${plan.windowHours}h`}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right text-xs font-medium whitespace-nowrap">
                        {!plan.supportsLocalCli ? (
                          <span className="text-slate-500">{t('webOnly')}</span>
                        ) : cliDetected ? (
                          <span className="text-emerald-700">{t('cliSignedInReady')}</span>
                        ) : bridgeHealth?.reachable ? (
                          <span className="text-amber-700">{t('cliNotInstalled')}</span>
                        ) : (
                          <span className="text-slate-500">{t('webRelayReady')}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-lg border border-slate-200 bg-white">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{selectedPlan.name}</h2>
              <p className="text-xs text-slate-500">
                {t(TIER_KEYS[selectedPlan.tier])} ·{' '}
                {selectedPlan.subscribed ? t('subscribedStatus') : t('notSubscribedStatus')}
              </p>
            </div>
            <a
              href={selectedPlan.webAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <span>{t('openWebApp')}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="p-5 space-y-4">
            <div className="rounded-md bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed space-y-1">
              <div className="font-medium text-slate-900">{t('howPlanConnects')}</div>
              <p className="text-slate-600">{selectedPlan.notes}</p>
              {selectedPlan.supportsLocalCli && (
                <p className="font-mono text-[11px] text-slate-700 pt-1">
                  {t('oauthSignIn')} {selectedPlan.cliLoginCommand}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="plan-connection-mode" className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t('preferredModeLabel')}
                </label>
                <select
                  id="plan-connection-mode"
                  value={selectedPlan.connectionMode}
                  onChange={(e) =>
                    onUpdatePlan(selectedPlan.id, {
                      connectionMode: e.target.value as SubscriptionConnectionMode,
                    })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="web_relay">{t('modeWebRelay')}</option>
                  {selectedPlan.supportsLocalCli && (
                    <option value="local_cli">
                      {t('modeLocalCliShort')} ({selectedPlan.cliBinary})
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="plan-tier" className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t('subscriptionTierLabel')}
                </label>
                <select
                  id="plan-tier"
                  value={selectedPlan.tier}
                  onChange={(e) =>
                    onUpdatePlan(selectedPlan.id, { tier: e.target.value as PlanTier })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="plus_pro">{t('tierPlusPro')}</option>
                  <option value="max_ultra">{t('tierMaxUltra')}</option>
                  <option value="team_workspace">{t('tierWorkspace')}</option>
                  <option value="local_free">{t('tierLocalFree')}</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="plan-default-model" className="block text-xs font-medium text-slate-700 mb-1.5">
                {t('defaultModelLabel')}
              </label>
              <select
                id="plan-default-model"
                value={selectedPlan.defaultModel}
                onChange={(e) =>
                  onUpdatePlan(selectedPlan.id, { defaultModel: e.target.value })
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {selectedPlan.availableModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label} ({model.contextWindow} ctx)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="plan-cost" className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t('monthlySubCostLabel')}
                </label>
                <input
                  id="plan-cost"
                  type="number"
                  min={0}
                  max={500}
                  value={selectedPlan.monthlyPlanCostUsd}
                  onChange={(e) =>
                    onUpdatePlan(selectedPlan.id, {
                      monthlyPlanCostUsd: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="plan-window-cap" className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t('rollingCapLabel', { hours: selectedPlan.windowHours })}
                </label>
                <input
                  id="plan-window-cap"
                  type="number"
                  min={1}
                  max={999}
                  value={selectedPlan.windowMessageLimit}
                  onChange={(e) =>
                    onUpdatePlan(selectedPlan.id, {
                      windowMessageLimit: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200">
              <div className="text-xs font-medium text-slate-700 mb-2">
                {t('modelsIncludedTitle')}
              </div>
              <div className="divide-y divide-slate-100">
                {selectedPlan.availableModels.map((model) => (
                  <div key={model.id} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-900">{model.label}</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {model.contextWindow}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{model.roleHint}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
