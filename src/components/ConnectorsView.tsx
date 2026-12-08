import { memo, useState } from 'react';
import {
  Check,
  Database,
  ExternalLink,
  FileText,
  Github,
  Globe,
  Loader2,
  Palette,
  Pin,
  Plug,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import type { GitHubRepoSnapshot } from '../lib/githubConnector';
import { createId } from '../lib/id';
import { useLanguage } from '../lib/LanguageContext';
import { useWorkspaceText } from '../lib/workspaceI18n';
import type {
  ConnectorCategory,
  WorkspaceConnector,
} from '../types/harness';

interface ConnectorsViewProps {
  connectors: WorkspaceConnector[];
  onUpdateConnector: (
    connectorId: string,
    updates: Partial<WorkspaceConnector>
  ) => void;
  onAddCustomConnector: (connector: WorkspaceConnector) => void;
  onDeleteConnector: (connectorId: string) => void;
  onPinRepoKnowledge?: (title: string, content: string) => void;
}

function GitHubConnectorPanel({
  connector,
  onUpdateConnector,
  onPinRepoKnowledge,
}: {
  connector: WorkspaceConnector;
  onUpdateConnector: (
    connectorId: string,
    updates: Partial<WorkspaceConnector>
  ) => void;
  onPinRepoKnowledge?: (title: string, content: string) => void;
}) {
  const [probing, setProbing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [repoInput, setRepoInput] = useState(connector.endpointOrRepo ?? '');
  const [ghStatus, setGhStatus] = useState<{
    installed: boolean;
    loggedIn: boolean;
    accountLabel?: string;
  } | null>(null);
  const [snapshotData, setSnapshotData] = useState<{
    snapshot: GitHubRepoSnapshot;
    markdown: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);

  const effectiveRepo = (connector.endpointOrRepo || repoInput).trim();

  const handleDetectGh = async () => {
    setProbing(true);
    setError(null);
    try {
      const res = await fetch('/api/connectors/github/status', {
        headers: { 'X-Tandem-Client': 'web-app' },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        installed?: boolean;
        loggedIn?: boolean;
        accountLabel?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || 'Failed to probe gh CLI status.');
        return;
      }
      setGhStatus({
        installed: Boolean(data.installed),
        loggedIn: Boolean(data.loggedIn),
        accountLabel: data.accountLabel,
      });
      if (data.loggedIn) {
        onUpdateConnector(connector.id, {
          connected: true,
          accountLabel: data.accountLabel ?? connector.accountLabel,
        });
      }
    } catch {
      setError('Server unreachable while detecting gh CLI.');
    } finally {
      setProbing(false);
    }
  };

  const handleSyncRepo = async () => {
    if (!effectiveRepo) {
      setError('Enter an owner/repo slug (e.g. octocat/Hello-World) first.');
      return;
    }
    setSyncing(true);
    setError(null);
    setPinned(false);
    try {
      const res = await fetch('/api/connectors/github/inspect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tandem-Client': 'web-app',
        },
        body: JSON.stringify({ repo: effectiveRepo }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        snapshot?: GitHubRepoSnapshot;
        markdown?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.snapshot || !data.markdown) {
        setError(data.error || 'Failed to sync GitHub repository snapshot.');
        return;
      }
      setSnapshotData({ snapshot: data.snapshot, markdown: data.markdown });
      onUpdateConnector(connector.id, {
        connected: true,
        endpointOrRepo: data.snapshot.repo,
      });
    } catch {
      setError('Server unreachable while syncing repository.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div
      data-testid="github-connector-panel"
      className="rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 space-y-2 text-xs"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => void handleDetectGh()}
          disabled={probing}
          data-testid="github-detect-cli-btn"
          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          {probing ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <RefreshCw className="h-3 w-3" />
          )}
          <span>Detect gh CLI</span>
        </button>

        <button
          type="button"
          onClick={() => void handleSyncRepo()}
          disabled={syncing || !effectiveRepo}
          data-testid="github-sync-repo-btn"
          className="inline-flex items-center gap-1 rounded border border-slate-900 bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 disabled:opacity-40"
        >
          {syncing ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Github className="h-3 w-3" />
          )}
          <span>Sync Repo Snapshot</span>
        </button>
      </div>

      {!connector.endpointOrRepo && (
        <input
          type="text"
          value={repoInput}
          onChange={(e) => setRepoInput(e.target.value)}
          placeholder="owner/repo (e.g. khcai2002-coder/AntNess)"
          className="w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
        />
      )}

      {ghStatus && (
        <div
          className={`text-[11px] ${
            ghStatus.loggedIn ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          {!ghStatus.installed
            ? 'gh CLI not found on host.'
            : ghStatus.loggedIn
              ? `Signed in via gh CLI${ghStatus.accountLabel ? ` (${ghStatus.accountLabel})` : ''}.`
              : 'gh CLI installed, but not logged in (run gh auth login).'}
        </div>
      )}

      {error && <div className="text-[11px] text-red-600">{error}</div>}

      {snapshotData && (
        <div
          data-testid="github-repo-snapshot"
          className="rounded border border-slate-200 bg-white p-2 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono font-semibold text-slate-900 truncate">
              {snapshotData.snapshot.repo}
            </span>
            <span className="text-[10px] text-slate-500 shrink-0">
              {snapshotData.snapshot.defaultBranch}
            </span>
          </div>
          {snapshotData.snapshot.description && (
            <p className="text-[11px] text-slate-600 line-clamp-2">
              {snapshotData.snapshot.description}
            </p>
          )}
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500">
              {snapshotData.snapshot.openPrs.length} open PRs ·{' '}
              {snapshotData.snapshot.openIssues.length} open Issues
            </span>
            {onPinRepoKnowledge && (
              <button
                type="button"
                data-testid="github-pin-knowledge-btn"
                onClick={() => {
                  onPinRepoKnowledge(
                    `GitHub: ${snapshotData.snapshot.repo}`,
                    snapshotData.markdown
                  );
                  setPinned(true);
                }}
                className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
              >
                {pinned ? (
                  <>
                    <Check className="h-3 w-3" />
                    <span>Pinned</span>
                  </>
                ) : (
                  <>
                    <Pin className="h-3 w-3" />
                    <span>Pin to Project Knowledge</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const TOOL_ICON: Record<
  string,
  { bg: string; icon: typeof Github }
> = {
  github: { bg: 'bg-slate-900 text-white', icon: Github },
  supabase: { bg: 'bg-emerald-600 text-white', icon: Database },
  canva: { bg: 'bg-cyan-600 text-white', icon: Palette },
  figma: { bg: 'bg-indigo-600 text-white', icon: Palette },
  notion: { bg: 'bg-slate-700 text-white', icon: FileText },
  vercel: { bg: 'bg-black text-white', icon: Globe },
};

export const ConnectorsView = memo(function ConnectorsView({
  connectors,
  onUpdateConnector,
  onAddCustomConnector,
  onDeleteConnector,
  onPinRepoKnowledge,
}: ConnectorsViewProps) {
  const { t } = useLanguage();
  const wt = useWorkspaceText();

  const [categoryFilter, setCategoryFilter] = useState<'all' | ConnectorCategory>(
    'all'
  );
  const [editingConnector, setEditingConnector] =
    useState<WorkspaceConnector | null>(null);
  const [accountLabel, setAccountLabel] = useState('');
  const [endpointOrRepo, setEndpointOrRepo] = useState('');
  const [permissionScope, setPermissionScope] =
    useState<'read' | 'read_write'>('read');

  // Custom Connector Modal
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customEndpoint, setCustomEndpoint] = useState('');
  const [customError, setCustomError] = useState('');

  const connectedCount = connectors.filter((c) => c.connected).length;

  const filtered = connectors.filter(
    (c) => categoryFilter === 'all' || c.category === categoryFilter
  );

  const openConfigModal = (conn: WorkspaceConnector) => {
    setEditingConnector(conn);
    setAccountLabel(conn.accountLabel ?? '');
    setEndpointOrRepo(conn.endpointOrRepo ?? '');
    setPermissionScope(conn.permissionScope);
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingConnector) return;
    onUpdateConnector(editingConnector.id, {
      connected: true,
      accountLabel: accountLabel.trim() || `${editingConnector.name} Personal`,
      endpointOrRepo: endpointOrRepo.trim(),
      permissionScope,
      updatedAt: new Date().toISOString(),
    });
    setEditingConnector(null);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) {
      setCustomError('Enter a tool or MCP server name.');
      return;
    }
    const nextConn: WorkspaceConnector = {
      id: createId('conn-custom'),
      name: customName.trim(),
      slug: customName.trim().toLowerCase().replace(/\s+/g, '-'),
      category: 'custom',
      description:
        customDesc.trim() ||
        'Custom external tool or MCP connector shared with your AI workflows.',
      capabilities: ['Custom tool context', 'Prompt & CLI handoff'],
      connected: true,
      accountLabel: 'Personal',
      endpointOrRepo: customEndpoint.trim(),
      permissionScope: 'read',
      docsUrl: customEndpoint.trim().startsWith('http')
        ? customEndpoint.trim()
        : 'https://modelcontextprotocol.io',
      isCustom: true,
      updatedAt: new Date().toISOString(),
    };
    onAddCustomConnector(nextConn);
    setShowCustomModal(false);
    setCustomName('');
    setCustomDesc('');
    setCustomEndpoint('');
    setCustomError('');
  };

  return (
    <div data-testid="connectors-view" className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900">
              {wt('connectorsTitle')}
            </h1>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {wt('connectorsConnectedSummary', {
                connected: connectedCount,
                total: connectors.length,
              })}
            </span>
          </div>
          <p className="text-sm text-slate-600">{wt('connectorsSubtitle')}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomModal(true)}
          data-testid="add-custom-connector-btn"
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{wt('addCustomConnectorBtn')}</span>
        </button>
      </div>

      {/* Category Filter Bar */}
      <div
        role="group"
        aria-label="Filter connectors by category"
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70"
      >
        {(
          ['all', 'code', 'database', 'design', 'docs', 'deploy', 'custom'] as const
        ).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
              categoryFilter === cat
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat === 'all' ? wt('filterAll') : cat}
          </button>
        ))}
      </div>

      {/* Connector Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((conn) => {
          const visual = TOOL_ICON[conn.slug] ?? {
            bg: 'bg-blue-600 text-white',
            icon: Plug,
          };
          const Icon = visual.icon;

          return (
            <article
              key={conn.id}
              data-testid={`connector-card-${conn.slug}`}
              className={`rounded-xl border bg-white p-5 flex flex-col justify-between gap-4 transition-colors ${
                conn.connected ? 'border-slate-300' : 'border-slate-200'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${visual.bg}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 truncate">
                        {conn.name}
                      </h2>
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <span
                          className={
                            conn.connected
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-400'
                          }
                        >
                          {conn.connected
                            ? wt('connectorConnected')
                            : wt('connectorDisconnected')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{conn.category}</span>
                      </div>
                    </div>
                  </div>

                  {conn.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteConnector(conn.id)}
                      aria-label={`Delete connector '${conn.name}'`}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {conn.description}
                </p>

                <div className="text-[11px] text-slate-500">
                  {conn.capabilities.join(' · ')}
                </div>

                {conn.connected && (conn.accountLabel || conn.endpointOrRepo) && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs space-y-0.5">
                    {conn.accountLabel && (
                      <div className="font-medium text-slate-800 truncate">
                        {conn.accountLabel}
                      </div>
                    )}
                    {conn.endpointOrRepo && (
                      <div className="font-mono text-[11px] text-slate-500 truncate">
                        {conn.endpointOrRepo}
                      </div>
                    )}
                  </div>
                )}

                {conn.slug === 'github' && (
                  <GitHubConnectorPanel
                    connector={conn}
                    onUpdateConnector={onUpdateConnector}
                    onPinRepoKnowledge={onPinRepoKnowledge}
                  />
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <a
                  href={conn.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                >
                  <span>Docs</span>
                  <ExternalLink className="h-3 w-3" />
                </a>

                <div className="flex items-center gap-1.5">
                  {conn.connected && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateConnector(conn.id, { connected: false })
                      }
                      className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
                    >
                      {wt('disconnectBtn')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openConfigModal(conn)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      conn.connected
                        ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {conn.connected ? (
                      <Settings2 className="h-3.5 w-3.5" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {conn.connected ? wt('configureBtn') : wt('connectBtn')}
                    </span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Configure Connector Modal */}
      {editingConnector && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="config-connector-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <h2
                id="config-connector-title"
                className="text-base font-bold text-slate-900"
              >
                {wt('connectorConfigTitle', { name: editingConnector.name })}
              </h2>
              <button
                type="button"
                onClick={() => setEditingConnector(null)}
                aria-label={t('cancel')}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="p-5 space-y-4">
              <div>
                <label
                  htmlFor="conn-account"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {wt('connectorAccountLabel')}
                </label>
                <input
                  id="conn-account"
                  type="text"
                  value={accountLabel}
                  onChange={(e) => setAccountLabel(e.target.value)}
                  placeholder={wt('connectorAccountPlaceholder')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="conn-endpoint"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {wt('connectorEndpointLabel')}
                </label>
                <input
                  id="conn-endpoint"
                  type="text"
                  value={endpointOrRepo}
                  onChange={(e) => setEndpointOrRepo(e.target.value)}
                  placeholder={wt('connectorEndpointPlaceholder')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="conn-scope"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {wt('connectorScopeLabel')}
                </label>
                <select
                  id="conn-scope"
                  value={permissionScope}
                  onChange={(e) =>
                    setPermissionScope(e.target.value as 'read' | 'read_write')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="read">{wt('scopeReadOnly')}</option>
                  <option value="read_write">{wt('scopeReadWrite')}</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingConnector(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  {wt('saveConnectorBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Connector / MCP Modal */}
      {showCustomModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-conn-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <h2
                id="custom-conn-title"
                className="text-base font-bold text-slate-900"
              >
                {wt('addCustomConnectorBtn')}
              </h2>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                aria-label={t('cancel')}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustom} className="p-5 space-y-4">
              {customError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {customError}
                </p>
              )}
              <div>
                <label
                  htmlFor="custom-conn-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {wt('customConnectorName')}
                </label>
                <input
                  id="custom-conn-name"
                  type="text"
                  value={customName}
                  onChange={(e) => {
                    setCustomName(e.target.value);
                    if (customError) setCustomError('');
                  }}
                  placeholder="e.g., Linear, Slack, or Local MCP"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-conn-desc"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {wt('customConnectorDesc')}
                </label>
                <textarea
                  id="custom-conn-desc"
                  rows={2}
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-conn-endpoint"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {wt('connectorEndpointLabel')}
                </label>
                <input
                  id="custom-conn-endpoint"
                  type="text"
                  value={customEndpoint}
                  onChange={(e) => setCustomEndpoint(e.target.value)}
                  placeholder="https://... or mcp://localhost:8080"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  {wt('saveConnectorBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
});
