import { useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { estimateTokens } from '../lib/harnessEngine';
import { useLanguage } from '../lib/LanguageContext';
import type { TranslationKey } from '../lib/i18n';
import type { ContextDocument } from '../types/harness';

interface SharedContextViewProps {
  documents: ContextDocument[];
  onAddDocument: (doc: Omit<ContextDocument, 'id' | 'updatedAt'>) => void;
  onUpdateDocument: (id: string, updates: Partial<ContextDocument>) => void;
  onDeleteDocument: (id: string) => void;
}

const CATEGORIES: Array<{ value: 'all' | ContextDocument['category']; labelKey: TranslationKey }> = [
  { value: 'all', labelKey: 'catAll' },
  { value: 'architecture', labelKey: 'catArchitecture' },
  { value: 'constraints', labelKey: 'catConstraints' },
  { value: 'code_snippet', labelKey: 'catCodeSnippet' },
  { value: 'rubric', labelKey: 'catRubric' },
];

const CATEGORY_LABEL_KEY: Record<ContextDocument['category'], TranslationKey> = {
  architecture: 'catArchitecture',
  constraints: 'catConstraints',
  code_snippet: 'catCodeSnippet',
  rubric: 'catRubric',
};

export function SharedContextView({
  documents,
  onAddDocument,
  onUpdateDocument,
  onDeleteDocument,
}: SharedContextViewProps) {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ContextDocument['category']>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<ContextDocument['category']>('constraints');
  const [newContent, setNewContent] = useState('');
  const [formError, setFormError] = useState('');

  const filteredDocs = documents.filter((doc) => {
    if (categoryFilter !== 'all' && doc.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.content.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeTokenTotal = documents
    .filter((doc) => doc.includedInRuns)
    .reduce((sum, doc) => sum + estimateTokens(doc.content), 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) {
      setFormError(t('contextFormError'));
      return;
    }
    onAddDocument({
      title: newTitle.trim(),
      category: newCategory,
      content: newContent.trim(),
      includedInRuns: true,
    });
    setNewTitle('');
    setNewContent('');
    setFormError('');
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('contextTitle')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('contextSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0 self-start sm:self-auto focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <Plus className="h-4 w-4" />
          <span>{showCreateForm ? t('closeForm') : t('addContextDoc')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">{t('totalDocsStat')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {documents.length}
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">{t('injectedIntoRunsStat')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {documents.filter((doc) => doc.includedInRuns).length}
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">{t('activeContextPayloadStat')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            ~{activeTokenTotal} <span className="text-sm font-normal text-slate-500">{t('tokensUnit')}</span>
          </div>
        </div>
      </div>

      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-lg border border-slate-200 bg-white p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">{t('newContextDocTitle')}</h2>
          {formError && (
            <p role="alert" className="text-sm text-red-700 font-medium">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="ctx-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                {t('docTitleLabel')}
              </label>
              <input
                id="ctx-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t('docTitlePlaceholder')}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ctx-category" className="block text-xs font-medium text-slate-700 mb-1.5">
                {t('categoryLabel')}
              </label>
              <select
                id="ctx-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as ContextDocument['category'])}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="architecture">{t('catArchitecture')}</option>
                <option value="constraints">{t('catConstraints')}</option>
                <option value="code_snippet">{t('catCodeSnippet')}</option>
                <option value="rubric">{t('catRubric')}</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ctx-content" className="block text-xs font-medium text-slate-700 mb-1.5">
              {t('contextBodyLabel')}
            </label>
            <textarea
              id="ctx-content"
              rows={4}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder={t('contextBodyPlaceholder')}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowCreateForm(false);
                setFormError('');
              }}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              {t('saveContextDoc')}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label={t('filterDocsPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('filterDocsPlaceholder')}
              className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategoryFilter(cat.value)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t(cat.labelKey)}
              </button>
            ))}
          </div>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">{t('noMatchingDocs')}</p>
            <p className="mt-1 text-xs text-slate-500">{t('noMatchingDocsHint')}</p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {(search || categoryFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('all');
                  }}
                  className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t('clearFilters')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                {t('addContextDoc')}
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredDocs.map((doc) => (
              <div key={doc.id} className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <h3 className="text-sm font-semibold text-slate-900">{doc.title}</h3>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{t(CATEGORY_LABEL_KEY[doc.category])}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {t('tokensApprox', { count: estimateTokens(doc.content) })}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={doc.includedInRuns ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                      {doc.includedInRuns ? t('includedInRuns') : t('excludedFromRuns')}
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">
                    {doc.content}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={doc.includedInRuns}
                      onChange={(e) => onUpdateDocument(doc.id, { includedInRuns: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <span>{t('injectLabel')}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc.id)}
                    aria-label={`Delete context document ${doc.title}`}
                    className="rounded-md p-2 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
