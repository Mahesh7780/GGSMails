import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArchiveIcon } from '@/components/common/MailIcons';
import { Modal } from '@/components/common/Modal';
import { Select } from '@/components/shared/Select';
import { useFormatters } from '@/hooks/useFormatters';
import * as api from '@/lib/api';
import { errorText } from '@/lib/errors';
import { categoryBadgeClass, statusBadgeClass, syncBadgeClass } from '@/lib/recruitmentColors';
import { useEmailStore } from '@/stores/emailStore';
import { useLogStore } from '@/stores/logStore';
import { useRecruitmentStore } from '@/stores/recruitmentStore';
import { type Account, CANDIDATE_STATUSES, RECRUITMENT_CATEGORIES, type RecruitmentEmailItem } from '@/types';
import { RecruitmentSearchInput } from './RecruitmentSearchInput';

interface CategoryEmailsViewProps {
  title: string;
  fixedCategory?: string;
  fixedCategories?: string[];
  accounts: Account[];
  onOpenEmail: (accountId: string, emailId: string, orderedIds?: { accountId: string; emailId: string }[]) => void;
  onOpenCandidate: (candidateId: string) => void;
}

function formatDateInput(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function CategoryEmailsView({
  title,
  fixedCategory,
  fixedCategories,
  accounts,
  onOpenEmail,
  onOpenCandidate,
}: CategoryEmailsViewProps) {
  const { t } = useTranslation(['recruitment', 'common']);
  const fmt = useFormatters();
  const addLog = useLogStore((s) => s.addLog);

  const searchQuery = useRecruitmentStore((s) => s.searchQuery);
  const searchResults = useRecruitmentStore((s) => s.searchResults);
  const isLoading = useRecruitmentStore((s) => s.isLoadingSearch);
  const dispatch = useRecruitmentStore((s) => s.dispatch);
  const runSearch = useRecruitmentStore((s) => s.runSearch);

  const setThreadsRead = useEmailStore((s) => s.setThreadsRead);
  const setThreadsStarred = useEmailStore((s) => s.setThreadsStarred);
  const archiveThreads = useEmailStore((s) => s.archiveThreads);
  const deleteThreads = useEmailStore((s) => s.deleteThreads);

  const [queryText, setQueryText] = useState(searchQuery.query ?? '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [bulkLabelText, setBulkLabelText] = useState('');
  const [rawCandidates, setRawCandidates] = useState<{ candidateId: string; candidateName: string; email: string }[]>(
    [],
  );

  const candidateList = useMemo(
    () => [
      { value: '', label: t('recruitment:emails.bulk.assignCandidate') },
      ...rawCandidates.map((c) => ({ value: c.candidateId, label: `${c.candidateName} (${c.email})` })),
    ],
    [rawCandidates, t],
  );

  const fixedCategoriesKey = fixedCategories?.join('|') ?? '';

  const effectiveQuery = useMemo(
    () => ({
      ...searchQuery,
      category: fixedCategory ?? (fixedCategories ? undefined : searchQuery.category),
      categories: fixedCategories && fixedCategories.length > 0 ? fixedCategories : undefined,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searchQuery, fixedCategory, fixedCategoriesKey],
  );

  const reload = useCallback(async () => {
    await runSearch(effectiveQuery);
  }, [effectiveQuery, runSearch]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [fixedCategory, fixedCategoriesKey]);

  useEffect(() => {
    setQueryText(searchQuery.query ?? '');
  }, [searchQuery.query]);

  useEffect(() => {
    api
      .listRecruitmentCandidates({ limit: 100, offset: 0 })
      .then((p) => setRawCandidates(p?.items ?? []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      if ((searchQuery.query ?? '') !== queryText.trim()) {
        dispatch({ type: 'setSearchQuery', patch: { query: queryText.trim() || undefined } });
      }
    }, 250);
    return () => clearTimeout(id);
  }, [queryText, searchQuery.query, dispatch]);

  const displayedItems: RecruitmentEmailItem[] = useMemo(() => searchResults?.items ?? [], [searchResults]);

  const orderedRefs = useMemo(
    () => displayedItems.map((i) => ({ accountId: i.accountId, emailId: i.emailId })),
    [displayedItems],
  );

  const selectedRows = useMemo(
    () => displayedItems.filter((i) => selectedIds.has(i.emailId)),
    [displayedItems, selectedIds],
  );

  const toggleOne = (emailId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(emailId)) next.delete(emailId);
      else next.add(emailId);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedRows.length === displayedItems.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(displayedItems.map((i) => i.emailId)));
  };

  const selectedThreadRefs = useMemo(
    () => selectedRows.map((r) => ({ accountId: r.accountId, threadId: r.threadId })),
    [selectedRows],
  );

  const handleBulkCategory = async (category: string) => {
    if (!category || selectedRows.length === 0) return;
    try {
      await Promise.all(selectedRows.map((r) => api.correctRecruitmentCategory(r.emailId, category, 'Bulk update')));
      addLog('success', 'ai', `Updated ${selectedRows.length} email(s) to ${category}`);
      setSelectedIds(new Set());
      await reload();
    } catch (e) {
      addLog('error', 'ai', errorText(e));
    }
  };

  const handleBulkCandidate = async (candidateId: string) => {
    if (!candidateId || selectedRows.length === 0) return;
    try {
      await Promise.all(selectedRows.map((r) => api.reassignEmailCandidate(r.emailId, candidateId, null)));
      addLog('success', 'system', `Assigned ${selectedRows.length} email(s) to candidate`);
      setSelectedIds(new Set());
      await reload();
    } catch (e) {
      addLog('error', 'system', errorText(e));
    }
  };

  const handleBulkImportant = async (important: boolean) => {
    if (selectedRows.length === 0) return;
    try {
      await Promise.all(selectedRows.map((r) => api.setEmailImportant(r.accountId, r.emailId, important)));
      await reload();
    } catch (e) {
      addLog('error', 'sync', errorText(e));
    }
  };

  const handleBulkLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = bulkLabelText.trim();
    if (!label || selectedRows.length === 0) return;
    try {
      await Promise.all(selectedRows.map((r) => api.applyGmailLabel(r.accountId, r.emailId, label, true)));
      setBulkLabelText('');
      await reload();
    } catch (err) {
      addLog('error', 'sync', errorText(err));
    }
  };

  const limit = searchQuery.limit ?? 50;
  const offset = searchQuery.offset ?? 0;
  const total = searchResults?.total ?? 0;
  const fromRow = total === 0 ? 0 : offset + 1;
  const toRow = Math.min(offset + displayedItems.length, total);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-white text-gray-900 p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">{title}</h1>
            <p className="text-xs text-gray-500">
              {t('recruitment:dashboard.emailsCount', { count: searchResults?.total ?? displayedItems.length })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
            >
              {t('recruitment:emails.toggleFilters')}
            </button>
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                dispatch({ type: 'resetSearchQuery' });
              }}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
            >
              {t('recruitment:emails.resetFilters')}
            </button>
          </div>
        </header>

        {/* Search Input with live suggestions */}
        <div className="flex gap-2">
          <RecruitmentSearchInput
            value={queryText}
            onChange={setQueryText}
            onSelectSuggestion={(s) => {
              if (s.kind === 'category' && !fixedCategory && !fixedCategories) {
                setQueryText('');
                dispatch({ type: 'setSearchQuery', patch: { category: s.value, query: undefined } });
              } else {
                dispatch({ type: 'setSearchQuery', patch: { query: s.value } });
              }
            }}
            placeholder={t('recruitment:emails.searchPlaceholder')}
          />
        </div>

        {/* Advanced 12-option Filter Panel */}
        {filtersOpen && (
          <div className="rounded-xl border border-gray-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.account')}</div>
              <Select
                value={searchQuery.accountId ?? ''}
                options={[
                  { value: '', label: t('recruitment:candidates.allAccounts') },
                  ...accounts.map((a) => ({ value: a.id, label: a.email })),
                ]}
                onChange={(val) => dispatch({ type: 'setSearchQuery', patch: { accountId: val || undefined } })}
                ariaLabel={t('recruitment:emails.filters.account')}
                size="sm"
              />
            </div>
            {!fixedCategory && !fixedCategories && (
              <div>
                <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.category')}</div>
                <Select
                  value={searchQuery.category ?? ''}
                  options={[
                    { value: '', label: t('recruitment:candidates.allCategories') },
                    ...RECRUITMENT_CATEGORIES.map((c) => ({ value: c, label: c })),
                  ]}
                  onChange={(val) => dispatch({ type: 'setSearchQuery', patch: { category: val || undefined } })}
                  ariaLabel={t('recruitment:emails.filters.category')}
                  size="sm"
                />
              </div>
            )}
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.stage')}</div>
              <Select
                value={searchQuery.candidateStatus ?? ''}
                options={[
                  { value: '', label: t('recruitment:candidates.allStatuses') },
                  ...CANDIDATE_STATUSES.map((s) => ({ value: s, label: s })),
                ]}
                onChange={(val) => dispatch({ type: 'setSearchQuery', patch: { candidateStatus: val || undefined } })}
                ariaLabel={t('recruitment:emails.filters.stage')}
                size="sm"
              />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.readState')}</div>
              <Select
                value={searchQuery.readState ?? 'all'}
                options={[
                  { value: 'all', label: t('recruitment:emails.filters.readAll') },
                  { value: 'unread', label: t('recruitment:emails.filters.unreadOnly') },
                  { value: 'read', label: t('recruitment:emails.filters.readOnly') },
                ]}
                onChange={(val) =>
                  dispatch({ type: 'setSearchQuery', patch: { readState: val as 'all' | 'read' | 'unread' } })
                }
                ariaLabel={t('recruitment:emails.filters.readState')}
                size="sm"
              />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.company')}</div>
              <input
                type="text"
                value={searchQuery.company ?? ''}
                onChange={(e) =>
                  dispatch({ type: 'setSearchQuery', patch: { company: e.target.value.trim() || undefined } })
                }
                placeholder={t('recruitment:emails.filters.company')}
                className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900"
              />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.jobRole')}</div>
              <input
                type="text"
                value={searchQuery.jobRole ?? ''}
                onChange={(e) =>
                  dispatch({ type: 'setSearchQuery', patch: { jobRole: e.target.value.trim() || undefined } })
                }
                placeholder={t('recruitment:emails.filters.jobRole')}
                className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900"
              />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.jobId')}</div>
              <input
                type="text"
                value={searchQuery.jobId ?? ''}
                onChange={(e) =>
                  dispatch({ type: 'setSearchQuery', patch: { jobId: e.target.value.trim() || undefined } })
                }
                placeholder={t('recruitment:emails.filters.jobId')}
                className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900"
              />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.priority')}</div>
              <Select
                value={searchQuery.priority ?? ''}
                options={[
                  { value: '', label: t('recruitment:emails.filters.readAll') },
                  { value: 'urgent', label: 'urgent' },
                  { value: 'high', label: 'high' },
                  { value: 'normal', label: 'normal' },
                  { value: 'low', label: 'low' },
                ]}
                onChange={(val) => dispatch({ type: 'setSearchQuery', patch: { priority: val || undefined } })}
                ariaLabel={t('recruitment:emails.filters.priority')}
                size="sm"
              />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.attachment')}</div>
              <Select
                value={searchQuery.hasAttachment === undefined ? '' : String(searchQuery.hasAttachment)}
                options={[
                  { value: '', label: t('recruitment:emails.filters.hasAttachmentAny') },
                  { value: 'true', label: t('recruitment:emails.filters.hasAttachmentYes') },
                  { value: 'false', label: t('recruitment:emails.filters.hasAttachmentNo') },
                ]}
                onChange={(val) =>
                  dispatch({
                    type: 'setSearchQuery',
                    patch: { hasAttachment: val === '' ? undefined : val === 'true' },
                  })
                }
                ariaLabel={t('recruitment:emails.filters.attachment')}
                size="sm"
              />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.minConfidence')}</div>
              <input
                type="number"
                min={0}
                max={1}
                step={0.05}
                value={searchQuery.minConfidence ?? ''}
                onChange={(e) =>
                  dispatch({
                    type: 'setSearchQuery',
                    patch: { minConfidence: e.target.value ? Number(e.target.value) : undefined },
                  })
                }
                className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900"
              />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.dateFrom')}</div>
              <input
                type="date"
                value={formatDateInput(searchQuery.dateFrom)}
                onChange={(e) =>
                  dispatch({
                    type: 'setSearchQuery',
                    patch: {
                      dateFrom: e.target.value
                        ? Math.floor(new Date(`${e.target.value}T00:00:00`).getTime() / 1000)
                        : undefined,
                    },
                  })
                }
                className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900"
              />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">{t('recruitment:emails.filters.dateTo')}</div>
              <input
                type="date"
                value={formatDateInput(searchQuery.dateTo)}
                onChange={(e) =>
                  dispatch({
                    type: 'setSearchQuery',
                    patch: {
                      dateTo: e.target.value
                        ? Math.floor(new Date(`${e.target.value}T00:00:00`).getTime() / 1000) + 86399
                        : undefined,
                    },
                  })
                }
                className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900"
              />
            </div>
          </div>
        )}

        {/* Bulk Actions Toolbar */}
        {selectedRows.length > 0 && (
          <div className="rounded-xl border border-primary-200 bg-primary-50 p-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-primary-800 mr-2">
              {t('recruitment:emails.bulk.selected', { count: selectedRows.length })}
            </span>
            <button
              type="button"
              onClick={() => void setThreadsRead(selectedThreadRefs, true).then(() => reload())}
              className="px-2.5 py-1 rounded bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
            >
              {t('recruitment:emails.bulk.markRead')}
            </button>
            <button
              type="button"
              onClick={() => void setThreadsRead(selectedThreadRefs, false).then(() => reload())}
              className="px-2.5 py-1 rounded bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
            >
              {t('recruitment:emails.bulk.markUnread')}
            </button>
            <button
              type="button"
              onClick={() => void setThreadsStarred(selectedThreadRefs, true).then(() => reload())}
              className="px-2.5 py-1 rounded bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
            >
              {t('recruitment:emails.bulk.star')}
            </button>
            <button
              type="button"
              onClick={() => void handleBulkImportant(true)}
              className="px-2.5 py-1 rounded bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
            >
              {t('recruitment:emails.bulk.important')}
            </button>
            <button
              type="button"
              onClick={() =>
                void archiveThreads(selectedThreadRefs).then(() => {
                  setSelectedIds(new Set());
                  return reload();
                })
              }
              className="px-2.5 py-1 rounded bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
            >
              {t('recruitment:emails.bulk.archive')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="px-2.5 py-1 rounded bg-red-50 border border-red-200 text-red-700 hover:bg-red-100"
            >
              {t('recruitment:emails.bulk.delete')}
            </button>
            <Select
              value=""
              options={[
                { value: '', label: t('recruitment:emails.bulk.changeCategory') },
                ...RECRUITMENT_CATEGORIES.map((c) => ({ value: c, label: c })),
              ]}
              onChange={(val) => void handleBulkCategory(val)}
              ariaLabel={t('recruitment:emails.bulk.changeCategory')}
              size="xs"
            />
            {candidateList.length > 1 && (
              <Select
                value=""
                options={candidateList}
                onChange={(val) => void handleBulkCandidate(val)}
                ariaLabel={t('recruitment:emails.bulk.assignCandidate')}
                size="xs"
              />
            )}
            <form onSubmit={(e) => void handleBulkLabel(e)} className="inline-flex items-center gap-1">
              <input
                type="text"
                value={bulkLabelText}
                onChange={(e) => setBulkLabelText(e.target.value)}
                placeholder={t('recruitment:emails.bulk.applyLabel')}
                className="w-36 rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900"
              />
            </form>
          </div>
        )}

        {/* Email List */}
        <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <div className="px-4 py-2 border-b border-gray-200 bg-gray-50 flex items-center gap-3 text-xs text-gray-500">
            <input
              type="checkbox"
              checked={displayedItems.length > 0 && selectedRows.length === displayedItems.length}
              onChange={toggleAll}
              aria-label={t('common:actions.selectAll')}
              className="rounded border-gray-300"
            />
            <span>{t('recruitment:emails.title')}</span>
          </div>

          {isLoading && displayedItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-500">{t('common:state.loading')}</div>
          ) : displayedItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-500">{t('recruitment:emails.empty')}</div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {displayedItems.map((item) => (
                <li
                  key={item.emailId}
                  data-read={item.isRead ? 'true' : 'false'}
                  className={`group px-4 py-2.5 flex items-start gap-3 transition-colors border-l-4 ${
                    item.isRead
                      ? 'bg-gray-50 border-l-transparent hover:bg-gray-100'
                      : 'bg-white border-l-primary-600 hover:bg-primary-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.has(item.emailId)}
                    onChange={() => toggleOne(item.emailId)}
                    className="mt-1 rounded border-gray-300"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void setThreadsStarred(
                        [{ accountId: item.accountId, threadId: item.threadId }],
                        !item.isStarred,
                      ).then(() => reload())
                    }
                    className={`mt-0.5 text-sm ${item.isStarred ? 'text-amber-600' : 'text-gray-300 hover:text-gray-500'}`}
                    title={t('recruitment:emails.bulk.star')}
                  >
                    ★
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void api.setEmailImportant(item.accountId, item.emailId, !item.isImportant).then(() => reload())
                    }
                    className={`mt-0.5 text-xs px-1 rounded border ${
                      item.isImportant
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'text-gray-400 border-transparent hover:border-gray-200'
                    }`}
                    title={t('recruitment:emailBar.important')}
                  >
                    !
                  </button>
                  <div
                    onClick={() => onOpenEmail(item.accountId, item.emailId, orderedRefs)}
                    className="flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          item.isRead ? 'bg-transparent' : 'bg-primary-600 ring-2 ring-primary-100'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`text-sm ${item.isRead ? 'font-normal text-gray-600' : 'font-bold text-gray-950'}`}
                      >
                        {item.sender || item.senderEmail}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${categoryBadgeClass(item.primaryCategory)}`}
                      >
                        {item.primaryCategory} ({Math.round(item.confidence * 100)}%)
                      </span>
                      {item.candidateId && item.candidateName && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenCandidate(item.candidateId!);
                          }}
                          className="text-xs font-medium text-primary-700 hover:underline"
                        >
                          {item.candidateName}
                        </button>
                      )}
                      {item.candidateStatus && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${statusBadgeClass(item.candidateStatus)}`}
                        >
                          {item.candidateStatus}
                        </span>
                      )}
                      <span
                        className={`ml-auto text-xs whitespace-nowrap group-hover:hidden group-focus-within:hidden ${
                          item.isRead ? 'text-gray-400' : 'font-semibold text-primary-700'
                        }`}
                      >
                        {fmt.dateTime(item.timestamp)}
                      </span>
                      <div
                        className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 ml-auto flex-shrink-0"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          title={t('recruitment:emails.bulk.archive')}
                          aria-label={t('recruitment:emails.bulk.archive')}
                          onClick={(e) => {
                            e.stopPropagation();
                            void archiveThreads([{ accountId: item.accountId, threadId: item.threadId }]).then(() =>
                              reload(),
                            );
                          }}
                          className="p-1 rounded-full text-gray-500 hover:text-gray-900 hover:bg-gray-200 transition-colors"
                        >
                          <ArchiveIcon className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title={t('recruitment:emails.bulk.delete')}
                          aria-label={t('recruitment:emails.bulk.delete')}
                          onClick={(e) => {
                            e.stopPropagation();
                            void deleteThreads([{ accountId: item.accountId, threadId: item.threadId }]).then(() =>
                              reload(),
                            );
                          }}
                          className="p-1 rounded-full text-gray-500 hover:text-red-600 hover:bg-gray-200 transition-colors"
                        >
                          <svg
                            className="w-3.5 h-3.5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            strokeWidth={1.8}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                        <button
                          type="button"
                          title={
                            item.isRead
                              ? t('recruitment:emails.bulk.markUnread')
                              : t('recruitment:emails.bulk.markRead')
                          }
                          aria-label={
                            item.isRead
                              ? t('recruitment:emails.bulk.markUnread')
                              : t('recruitment:emails.bulk.markRead')
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            void setThreadsRead(
                              [{ accountId: item.accountId, threadId: item.threadId }],
                              !item.isRead,
                            ).then(() => reload());
                          }}
                          className="p-1 rounded-full text-gray-500 hover:text-gray-900 hover:bg-gray-200 transition-colors"
                        >
                          <svg
                            className="w-3.5 h-3.5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            strokeWidth={1.8}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>
                    <div
                      className={`text-sm mt-0.5 ${item.isRead ? 'font-normal text-gray-600' : 'font-bold text-gray-950'}`}
                    >
                      {item.subject}
                      {item.hasAttachments && <span className="ml-2 text-xs text-gray-400">📎</span>}
                    </div>
                    <div className="text-xs text-gray-500 truncate mt-0.5">{item.snippet}</div>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-gray-400">
                      <span>{item.accountEmail}</span>
                      {item.companyName && <span>· {item.companyName}</span>}
                      {item.jobRole && <span>· {item.jobRole}</span>}
                      {item.gmailLabels.map((lbl) => (
                        <span key={lbl} className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                          {lbl}
                        </span>
                      ))}
                      <span
                        className={`ml-auto px-1.5 py-0.5 rounded border text-[10px] ${syncBadgeClass(item.syncStatus)}`}
                      >
                        {item.syncStatus}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-600">
          <span>
            {t('recruitment:candidates.pagination', {
              from: fromRow,
              to: toRow,
              total,
            })}
          </span>
          <div className="flex items-center gap-2">
            <Select
              value={String(limit)}
              options={[
                { value: '25', label: '25' },
                { value: '50', label: '50' },
                { value: '100', label: '100' },
              ]}
              onChange={(val) =>
                dispatch({
                  type: 'setSearchQuery',
                  patch: { limit: Number(val) || 50, offset: 0 },
                })
              }
              ariaLabel="Emails per page"
              size="xs"
            />
            <button
              type="button"
              disabled={offset === 0}
              onClick={() =>
                dispatch({
                  type: 'setSearchQuery',
                  patch: { offset: Math.max(0, offset - limit) },
                  resetOffset: false,
                })
              }
              className="px-3 py-1 rounded border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-40"
            >
              {t('recruitment:candidates.prevPage')}
            </button>
            <button
              type="button"
              disabled={!searchResults?.hasMore}
              onClick={() =>
                dispatch({
                  type: 'setSearchQuery',
                  patch: { offset: offset + limit },
                  resetOffset: false,
                })
              }
              className="px-3 py-1 rounded border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-40"
            >
              {t('recruitment:candidates.nextPage')}
            </button>
          </div>
        </div>
      </div>

      {confirmDeleteOpen && (
        <Modal
          open={confirmDeleteOpen}
          onClose={() => setConfirmDeleteOpen(false)}
          title={t('recruitment:emails.bulk.confirmDeleteTitle')}
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              {t('recruitment:emails.bulk.confirmDeleteBody', { count: selectedRows.length })}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-3 py-1.5 text-sm rounded border border-gray-300 text-gray-700"
              >
                {t('common:actions.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  void deleteThreads(selectedThreadRefs).then(() => {
                    setSelectedIds(new Set());
                    return reload();
                  });
                }}
                className="px-4 py-1.5 text-sm font-medium rounded bg-red-600 text-white hover:bg-red-700"
              >
                {t('recruitment:emails.bulk.delete')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
