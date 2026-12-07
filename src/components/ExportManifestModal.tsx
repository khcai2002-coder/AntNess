import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Chrome,
  Copy,
  Download,
  FileJson,
  RefreshCw,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import {
  buildChromeExtensionFiles,
  buildZipUint8Array,
} from '../lib/automationBridge';
import { useLanguage } from '../lib/LanguageContext';
import { useWorkspaceText } from '../lib/workspaceI18n';
import type {
  AutomationChannel,
  AutomationStatusSnapshot,
  SubscribedPlan,
} from '../types/harness';

interface ExportManifestModalProps {
  open: boolean;
  onClose: () => void;
  manifestJson: string;
  runnerScript: string;
  presetName: string;
  plans: SubscribedPlan[];
  automationStatus: AutomationStatusSnapshot | null;
  checkingAutomation: boolean;
  preferredChannel: AutomationChannel;
  onChangePreferredChannel: (channel: AutomationChannel) => void;
  onRedetectAutomation: (includeDaemon?: boolean) => void;
}

export function ExportManifestModal({
  open,
  onClose,
  manifestJson,
  runnerScript,
  presetName,
  plans,
  automationStatus,
  checkingAutomation,
  preferredChannel,
  onChangePreferredChannel,
  onRedetectAutomation,
}: ExportManifestModalProps) {
  const { t } = useLanguage();
  const wt = useWorkspaceText();

  const [activeTab, setActiveTab] = useState<'runner' | 'extension' | 'manifest'>('runner');
  const [selectedExtFile, setSelectedExtFile] = useState<string>('manifest.json');
  const [copied, setCopied] = useState(false);

  const extensionFiles = useMemo(() => buildChromeExtensionFiles(), []);
  const onCloseRef = useRef(onClose);
  const onRedetectRef = useRef(onRedetectAutomation);
  onCloseRef.current = onClose;
  onRedetectRef.current = onRedetectAutomation;

  useEffect(() => {
    if (!open) return;
    onRedetectRef.current(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open]);

  if (!open) return null;

  const activeExtEntry =
    extensionFiles.find((f) => f.filename === selectedExtFile) ?? extensionFiles[0];

  const activeText =
    activeTab === 'runner'
      ? runnerScript
      : activeTab === 'extension'
        ? activeExtEntry.content
        : manifestJson;

  const detectedCliCount = Object.values(automationStatus?.detectedClis ?? {}).filter(
    Boolean
  ).length;
  const detectedTabCount = Object.values(automationStatus?.detectedWebTabs ?? {}).filter(
    Boolean
  ).length;
  const cliBridgeOnline = Boolean(
    automationStatus?.localDaemonReachable || automationStatus?.localServerCliReachable
  );
  const extOnline = Boolean(automationStatus?.extensionInstalled);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadPrimary = () => {
    if (activeTab === 'extension') {
      const zipBytes = buildZipUint8Array(extensionFiles);
      const blob = new Blob([zipBytes as unknown as BlobPart], {
        type: 'application/zip',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'tandem-harness-chrome-extension.zip';
      link.click();
      URL.revokeObjectURL(url);
      return;
    }

    const isRunner = activeTab === 'runner';
    const blob = new Blob([isRunner ? runnerScript : manifestJson], {
      type: isRunner ? 'text/javascript' : 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = isRunner
      ? 'tandem-runner.mjs'
      : `tandem-harness-${presetName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manifest-modal-title"
      data-testid="automation-bridge-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
    >
      <div className="w-full max-w-4xl rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h2
              id="manifest-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              {wt('autoBridgeModalTitle')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {wt('autoBridgeModalSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeDialog')}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-slate-200">
          {/* Live Auto-Detection Matrix */}
          <section
            data-testid="automation-status-matrix"
            className="px-5 py-4 bg-slate-50/70 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Two Live Transport Summary Cards */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  data-testid="status-card-cli"
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                    cliBridgeOnline && detectedCliCount > 0
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : cliBridgeOnline
                        ? 'border-blue-200 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-semibold">{wt('autoStatusCliServer')}</span>
                  <span className="font-mono text-[11px] opacity-85">
                    {detectedCliCount > 0
                      ? wt('autoStatusDetectedCount', { count: detectedCliCount })
                      : cliBridgeOnline
                        ? wt('autoStatusDetectedCount', { count: 0 })
                        : wt('autoStatusOffline')}
                  </span>
                </div>

                <div
                  data-testid="status-card-extension"
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                    extOnline
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <Chrome className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-semibold">{wt('autoStatusExtBridge')}</span>
                  <span className="font-mono text-[11px] opacity-85">
                    {extOnline
                      ? wt('autoStatusReadyTabsCount', { count: detectedTabCount })
                      : wt('autoStatusOffline')}
                  </span>
                </div>
              </div>

              {/* Preferred Dispatch Channel + Re-Detect Button */}
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="preferred-automation-channel"
                  className="text-[11px] font-medium text-slate-600"
                >
                  {wt('autoBridgePreferredLabel')}
                </label>
                <select
                  id="preferred-automation-channel"
                  data-testid="preferred-channel-select"
                  value={preferredChannel}
                  onChange={(e) =>
                    onChangePreferredChannel(e.target.value as AutomationChannel)
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="auto">{wt('autoChannelAuto')}</option>
                  <option value="local_cli">{wt('autoChannelCli')}</option>
                  <option value="browser_extension">{wt('autoChannelExtension')}</option>
                  <option value="manual_relay">{wt('autoChannelManual')}</option>
                </select>

                <button
                  type="button"
                  data-testid="redetect-automation-btn"
                  onClick={() => onRedetectAutomation(activeTab === 'runner')}
                  disabled={checkingAutomation}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${checkingAutomation ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {checkingAutomation
                      ? wt('autoBridgeChecking')
                      : wt('autoBridgeRedetectBtn')}
                  </span>
                </button>
              </div>
            </div>

            {/* Per-AI Connection Matrix */}
            <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">{wt('autoTableProvider')}</th>
                    <th className="px-3 py-2">{wt('autoTableCli')}</th>
                    <th className="px-3 py-2">{wt('autoTableExtension')}</th>
                    <th className="px-3 py-2">{wt('autoTableActiveRoute')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {plans.map((plan) => {
                    const st = automationStatus?.providers[plan.id];
                    const cliOk = Boolean(st?.cliDetected);
                    const extOk = Boolean(st?.webTabReady);
                    const activeRoute = st?.activeChannel ?? 'manual_relay';
                    return (
                      <tr
                        key={plan.id}
                        data-testid={`matrix-row-${plan.id}`}
                        className="hover:bg-slate-50/60"
                      >
                        <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                          {plan.name}{' '}
                          <span className="text-[11px] font-normal text-slate-400">
                            · {plan.planLabel.replace(/\s*Subscription$/i, '')}
                          </span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {plan.cliBinary ? (
                            <span
                              className={`inline-flex items-center gap-1 font-mono text-[11px] ${
                                cliOk ? 'text-emerald-700 font-semibold' : 'text-slate-400'
                              }`}
                            >
                              {cliOk ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                              )}
                              <span>
                                {plan.cliBinary}{' '}
                                {cliOk ? `(${wt('autoStatusConnected')})` : ''}
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] ${
                              extOk ? 'text-emerald-700 font-semibold' : 'text-slate-400'
                            }`}
                          >
                            {extOk ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                            )}
                            <span>
                              {extOk ? wt('autoStatusConnected') : wt('autoStatusOffline')}
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                              activeRoute === 'local_cli'
                                ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                                : activeRoute === 'browser_extension'
                                  ? 'bg-blue-50 border border-blue-200 text-blue-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {activeRoute !== 'manual_relay' && (
                              <Zap className="h-3 w-3" />
                            )}
                            <span>
                              {activeRoute === 'local_cli'
                                ? wt('autoRouteCli')
                                : activeRoute === 'browser_extension'
                                  ? wt('autoRouteExt')
                                  : wt('autoRouteManual')}
                            </span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Setup Tabs: Local CLI Auto-Relay | Chrome Extension (Auto-Fill) | Workflow Manifest */}
          <section className="px-5 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Automation bridge setup tabs"
                className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'runner'}
                  data-testid="bridge-tab-cli"
                  onClick={() => {
                    setActiveTab('runner');
                    setCopied(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    activeTab === 'runner'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  <span>{wt('autoCliTabLabel')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'extension'}
                  data-testid="bridge-tab-extension"
                  onClick={() => {
                    setActiveTab('extension');
                    setCopied(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    activeTab === 'extension'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Chrome className="h-3.5 w-3.5" />
                  <span>{wt('autoExtTabLabel')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'manifest'}
                  data-testid="bridge-tab-manifest"
                  onClick={() => {
                    setActiveTab('manifest');
                    setCopied(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    activeTab === 'manifest'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileJson className="h-3.5 w-3.5" />
                  <span>{wt('autoManifestTabLabel')}</span>
                </button>
              </div>

              {activeTab === 'runner' && (
                <code className="rounded bg-slate-100 px-2.5 py-1 text-xs font-mono text-slate-800">
                  node tandem-runner.mjs --serve
                </code>
              )}
            </div>

            {activeTab === 'runner' && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
                <p>
                  <strong>{t('quickStartPrefix')}</strong> {t('quickStartBody')}
                </p>
                <p className="font-mono text-[11px] text-slate-500">
                  {wt('autoCliLoginHint')}
                </p>
              </div>
            )}

            {activeTab === 'extension' && (
              <div className="space-y-2.5">
                <div className="rounded-lg border border-blue-200 bg-blue-50/50 px-3.5 py-2.5 text-xs text-blue-950 space-y-1">
                  <div className="font-semibold">{wt('autoExtQuickStartTitle')}</div>
                  <p>{wt('autoExtStep1')}</p>
                  <p>{wt('autoExtStep2')}</p>
                  <p>{wt('autoExtStep3')}</p>
                </div>

                {/* Inspectable Extension Files */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {extensionFiles.map((file) => (
                    <button
                      key={file.filename}
                      type="button"
                      onClick={() => {
                        setSelectedExtFile(file.filename);
                        setCopied(false);
                      }}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-mono transition-colors ${
                        selectedExtFile === file.filename
                          ? 'border-blue-600 bg-blue-50 text-blue-800 font-semibold'
                          : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {file.filename}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <pre className="rounded-lg border border-slate-200 bg-slate-950 p-4 text-xs leading-relaxed text-slate-100 font-mono overflow-x-auto max-h-60">
              <code>{activeText}</code>
            </pre>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200 bg-slate-50 rounded-b-xl">
          <span className="text-xs text-slate-500">
            {t('bridgeModalFooterNote')}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copied ? t('copied') : t('copy')}</span>
            </button>
            <button
              type="button"
              data-testid="download-bridge-artifact-btn"
              onClick={handleDownloadPrimary}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {activeTab === 'extension'
                  ? wt('autoExtDownloadZipBtn')
                  : activeTab === 'runner'
                    ? t('downloadRunnerBtn')
                    : t('downloadManifestBtn')}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
