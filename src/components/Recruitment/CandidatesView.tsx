import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/common/Modal';
import { Select } from '@/components/shared/Select';
import { useFormatters } from '@/hooks/useFormatters';
import * as api from '@/lib/api';
import { notifyDownloadComplete } from '@/lib/download';
import { errorText } from '@/lib/errors';
import { categoryBadgeClass, statusBadgeClass } from '@/lib/recruitmentColors';
import { useLogStore } from '@/stores/logStore';
import { useRecruitmentStore } from '@/stores/recruitmentStore';
import { useToastStore } from '@/stores/toastStore';
import { type Account, CANDIDATE_STATUSES, type CandidateInput, RECRUITMENT_CATEGORIES } from '@/types';

interface CandidatesViewProps {
  accounts: Account[];
  onOpenProfile: (candidateId: string) => void;
}

async function saveExportResult(base64Data: string, mimeType: string, filename: string): Promise<void> {
  try {
    const savedPath = await api.saveAttachmentToDownloads(filename, base64Data);
    notifyDownloadComplete(savedPath, filename);
    return;
  } catch (tauriErr) {
    // Only fall back to browser blob download outside the Tauri WebView runtime.
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      throw tauriErr;
    }
  }
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function CandidatesView({ accounts, onOpenProfile }: CandidatesViewProps) {
  const { t } = useTranslation(['recruitment', 'common']);
  const fmt = useFormatters();
  const addLog = useLogStore((s) => s.addLog);

  const page = useRecruitmentStore((s) => s.candidatesPage);
  const filter = useRecruitmentStore((s) => s.candidateFilter);
  const isLoading = useRecruitmentStore((s) => s.isLoadingCandidates);
  const dispatch = useRecruitmentStore((s) => s.dispatch);
  const refreshCandidates = useRecruitmentStore((s) => s.refreshCandidates);

  const [searchText, setSearchText] = useState(filter.search ?? '');
  const [companyText, setCompanyText] = useState(filter.company ?? '');
  const [dateFromText, setDateFromText] = useState('');
  const [dateToText, setDateToText] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');

  const [newCandidate, setNewCandidate] = useState<CandidateInput>({
    fullName: '',
    email: '',
    phone: '',
    companyName: '',
    jobRole: '',
    jobId: '',
    status: 'Application Received',
    nextAction: '',
    accountId: accounts[0]?.id ?? null,
  });

  useEffect(() => {
    void refreshCandidates();
  }, [filter, refreshCandidates]);

  useEffect(() => {
    const id = setTimeout(() => {
      if ((filter.search ?? '') !== searchText.trim()) {
        dispatch({ type: 'setCandidateFilter', patch: { search: searchText.trim() || undefined } });
      }
    }, 250);
    return () => clearTimeout(id);
  }, [searchText, filter.search, dispatch]);

  const categoryOptions = useMemo(
    () => [
      { value: '', label: t('recruitment:candidates.allCategories') },
      ...RECRUITMENT_CATEGORIES.map((c) => ({ value: c, label: c })),
    ],
    [t],
  );

  const statusOptions = useMemo(
    () => [
      { value: '', label: t('recruitment:candidates.allStatuses') },
      ...CANDIDATE_STATUSES.map((s) => ({ value: s, label: s })),
    ],
    [t],
  );

  const accountOptions = useMemo(
    () => [
      { value: '', label: t('recruitment:candidates.allAccounts') },
      ...accounts.map((a) => ({ value: a.id, label: a.email })),
    ],
    [accounts, t],
  );

  const sortOptions = useMemo(
    () => [
      { value: 'newest', label: t('recruitment:candidates.sortNewest') },
      { value: 'oldest', label: t('recruitment:candidates.sortOldest') },
      { value: 'updated', label: t('recruitment:candidates.sortUpdated') },
    ],
    [t],
  );

  const handleExport = async (format: 'csv' | 'xlsx') => {
    try {
      const res = await api.exportRecruitmentCandidates(filter, format);
      await saveExportResult(res.base64Data, res.mimeType, res.filename);
      addLog('success', 'system', `Exported ${res.rowCount} candidate row(s) as ${format.toUpperCase()}`);
    } catch (e) {
      const msg = errorText(e);
      addLog('error', 'system', msg);
      useToastStore.getState().addToast({ message: msg });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const profile = await api.createRecruitmentCandidate(newCandidate);
      setCreateOpen(false);
      setNewCandidate({
        fullName: '',
        email: '',
        phone: '',
        companyName: '',
        jobRole: '',
        jobId: '',
        status: 'Application Received',
        nextAction: '',
        accountId: accounts[0]?.id ?? null,
      });
      await refreshCandidates();
      onOpenProfile(profile.candidate.id);
    } catch (err) {
      addLog('error', 'system', errorText(err));
    }
  };

  const handleMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId) return;
    try {
      await api.mergeRecruitmentCandidates(mergeSourceId, mergeTargetId);
      setMergeOpen(false);
      setMergeSourceId('');
      setMergeTargetId('');
      await refreshCandidates();
      addLog('success', 'system', 'Merged candidate records');
    } catch (err) {
      addLog('error', 'system', errorText(err));
    }
  };

  const limit = filter.limit ?? 25;
  const offset = filter.offset ?? 0;
  const total = page?.total ?? 0;
  const items = page?.items ?? [];
  const fromRow = total === 0 ? 0 : offset + 1;
  const toRow = Math.min(offset + items.length, total);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-white text-gray-900 p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">{t('recruitment:candidates.title')}</h1>
            <p className="text-sm text-gray-500">{t('recruitment:candidates.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExport('csv')}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
            >
              {t('recruitment:candidates.exportCsv')}
            </button>
            <button
              type="button"
              onClick={() => void handleExport('xlsx')}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
            >
              {t('recruitment:candidates.exportXlsx')}
            </button>
            <button
              type="button"
              onClick={() => setMergeOpen(true)}
              disabled={items.length < 2}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              {t('recruitment:candidates.mergeCandidates')}
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-3 py-1.5 text-sm font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700"
            >
              {t('recruitment:candidates.newCandidate')}
            </button>
          </div>
        </header>

        {/* Search & Filters */}
        <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap gap-3">
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t('recruitment:candidates.searchPlaceholder')}
              className="flex-1 min-w-[260px] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-primary-500"
            />
            <input
              type="text"
              value={companyText}
              onChange={(e) => {
                setCompanyText(e.target.value);
                dispatch({ type: 'setCandidateFilter', patch: { company: e.target.value.trim() || undefined } });
              }}
              placeholder={t('recruitment:candidates.companyPlaceholder')}
              className="w-48 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-primary-500"
            />
            <Select
              value={filter.category ?? ''}
              options={categoryOptions}
              onChange={(val) => dispatch({ type: 'setCandidateFilter', patch: { category: val || undefined } })}
              ariaLabel={t('recruitment:candidates.columns.latestCategory')}
              size="sm"
            />
            <Select
              value={filter.status ?? ''}
              options={statusOptions}
              onChange={(val) => dispatch({ type: 'setCandidateFilter', patch: { status: val || undefined } })}
              ariaLabel={t('recruitment:candidates.columns.status')}
              size="sm"
            />
            <Select
              value={filter.accountId ?? ''}
              options={accountOptions}
              onChange={(val) => dispatch({ type: 'setCandidateFilter', patch: { accountId: val || undefined } })}
              ariaLabel={t('recruitment:candidates.columns.account')}
              size="sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-1.5 text-xs text-gray-600">
              <span>{t('recruitment:candidates.dateFrom')}</span>
              <input
                type="date"
                value={dateFromText}
                onChange={(e) => {
                  setDateFromText(e.target.value);
                  const ts = e.target.value ? Math.floor(new Date(e.target.value).getTime() / 1000) : undefined;
                  dispatch({ type: 'setCandidateFilter', patch: { dateFrom: ts } });
                }}
                className="rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-gray-600">
              <span>{t('recruitment:candidates.dateTo')}</span>
              <input
                type="date"
                value={dateToText}
                onChange={(e) => {
                  setDateToText(e.target.value);
                  const ts = e.target.value ? Math.floor(new Date(e.target.value).getTime() / 1000) + 86399 : undefined;
                  dispatch({ type: 'setCandidateFilter', patch: { dateTo: ts } });
                }}
                className="rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(filter.unreadOnly)}
                onChange={(e) => dispatch({ type: 'setCandidateFilter', patch: { unreadOnly: e.target.checked } })}
                className="rounded border-gray-300"
              />
              <span>{t('recruitment:candidates.unreadOnly')}</span>
            </label>
            <Select
              value={filter.sortBy ?? 'newest'}
              options={sortOptions}
              onChange={(val) =>
                dispatch({
                  type: 'setCandidateFilter',
                  patch: { sortBy: val as 'newest' | 'oldest' | 'updated' },
                })
              }
              ariaLabel={t('recruitment:candidates.sortNewest')}
              size="xs"
            />
            <button
              type="button"
              onClick={() => {
                setSearchText('');
                setCompanyText('');
                setDateFromText('');
                setDateToText('');
                dispatch({ type: 'resetCandidateFilter' });
              }}
              className="ml-auto text-xs font-medium text-gray-600 hover:text-gray-900 underline"
            >
              {t('recruitment:candidates.resetFilters')}
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="rounded-xl border border-gray-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
                <th className="py-3 px-4">{t('recruitment:candidates.columns.name')}</th>
                <th className="py-3 px-4">{t('recruitment:candidates.columns.email')}</th>
                <th className="py-3 px-4">{t('recruitment:candidates.columns.company')}</th>
                <th className="py-3 px-4">{t('recruitment:candidates.columns.jobRole')}</th>
                <th className="py-3 px-4">{t('recruitment:candidates.columns.latestCategory')}</th>
                <th className="py-3 px-4">{t('recruitment:candidates.columns.account')}</th>
                <th className="py-3 px-4">{t('recruitment:candidates.columns.lastReceived')}</th>
                <th className="py-3 px-4">{t('recruitment:candidates.columns.status')}</th>
                <th className="py-3 px-4 text-right">{t('recruitment:candidates.columns.action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {isLoading && items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-gray-500">
                    {t('common:state.loading')}
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-gray-500">
                    {t('recruitment:candidates.empty')}
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr
                    key={`${row.candidateId}-${row.applicationId ?? 'base'}`}
                    onClick={() => onOpenProfile(row.candidateId)}
                    className="hover:bg-gray-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-gray-900">
                      <div className="flex items-center gap-2">
                        <span>{row.candidateName}</span>
                        {row.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary-100 text-primary-700">
                            {row.unreadCount}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-gray-600">{row.email}</td>
                    <td className="py-3 px-4 text-gray-700">{row.company || '—'}</td>
                    <td className="py-3 px-4 text-gray-700">
                      <div>{row.jobRole || '—'}</div>
                      {row.jobId && <div className="text-xs text-gray-400">{row.jobId}</div>}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${categoryBadgeClass(row.latestCategory)}`}
                      >
                        {row.latestCategory}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-gray-600">{row.accountEmail || '—'}</td>
                    <td className="py-3 px-4 text-xs text-gray-500 whitespace-nowrap">
                      {row.lastReceivedAt > 0 ? fmt.dateTime(row.lastReceivedAt) : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${statusBadgeClass(row.status)}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenProfile(row.candidateId);
                        }}
                        className="text-xs font-medium text-primary-700 hover:underline"
                      >
                        {t('recruitment:candidates.viewProfile')}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between text-xs text-gray-600">
          <span>{t('recruitment:candidates.pagination', { from: fromRow, to: toRow, total })}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={offset <= 0}
              onClick={() =>
                dispatch({
                  type: 'setCandidateFilter',
                  patch: { offset: Math.max(0, offset - limit) },
                  resetOffset: false,
                })
              }
              className="px-3 py-1 rounded border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-50"
            >
              {t('recruitment:candidates.prevPage')}
            </button>
            <button
              type="button"
              disabled={!page?.hasMore}
              onClick={() =>
                dispatch({
                  type: 'setCandidateFilter',
                  patch: { offset: offset + limit },
                  resetOffset: false,
                })
              }
              className="px-3 py-1 rounded border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-50"
            >
              {t('recruitment:candidates.nextPage')}
            </button>
          </div>
        </div>
      </div>

      {createOpen && (
        <Modal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          title={t('recruitment:candidates.createModal.title')}
        >
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
            <input
              type="text"
              required
              value={newCandidate.fullName}
              onChange={(e) => setNewCandidate({ ...newCandidate, fullName: e.target.value })}
              placeholder={t('recruitment:candidates.createModal.fullName')}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
            <input
              type="email"
              required
              value={newCandidate.email}
              onChange={(e) => setNewCandidate({ ...newCandidate, email: e.target.value })}
              placeholder={t('recruitment:candidates.createModal.email')}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
            <input
              type="text"
              value={newCandidate.phone ?? ''}
              onChange={(e) => setNewCandidate({ ...newCandidate, phone: e.target.value })}
              placeholder={t('recruitment:candidates.createModal.phone')}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newCandidate.companyName ?? ''}
                onChange={(e) => setNewCandidate({ ...newCandidate, companyName: e.target.value })}
                placeholder={t('recruitment:candidates.createModal.company')}
                className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              />
              <input
                type="text"
                value={newCandidate.jobRole ?? ''}
                onChange={(e) => setNewCandidate({ ...newCandidate, jobRole: e.target.value })}
                placeholder={t('recruitment:candidates.createModal.jobRole')}
                className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newCandidate.jobId ?? ''}
                onChange={(e) => setNewCandidate({ ...newCandidate, jobId: e.target.value })}
                placeholder={t('recruitment:candidates.createModal.jobId')}
                className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              />
              <Select
                value={newCandidate.status ?? 'Application Received'}
                options={CANDIDATE_STATUSES.map((s) => ({ value: s, label: s }))}
                onChange={(val) => setNewCandidate({ ...newCandidate, status: val })}
                ariaLabel={t('recruitment:candidates.createModal.status')}
                size="sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3 py-1.5 text-sm rounded border border-gray-300 text-gray-700"
              >
                {t('recruitment:candidates.createModal.cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-sm font-medium rounded bg-primary-600 text-white hover:bg-primary-700"
              >
                {t('recruitment:candidates.createModal.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {mergeOpen && (
        <Modal
          open={mergeOpen}
          onClose={() => setMergeOpen(false)}
          title={t('recruitment:candidates.mergeModal.title')}
        >
          <form onSubmit={(e) => void handleMerge(e)} className="space-y-3">
            <p className="text-xs text-gray-500">{t('recruitment:candidates.mergeModal.description')}</p>
            <div>
              <div className="text-xs font-medium text-gray-600 mb-1">
                {t('recruitment:candidates.mergeModal.source')}
              </div>
              <Select
                value={mergeSourceId}
                options={[
                  { value: '', label: '—' },
                  ...items.map((r) => ({ value: r.candidateId, label: `${r.candidateName} (${r.email})` })),
                ]}
                onChange={setMergeSourceId}
                ariaLabel={t('recruitment:candidates.mergeModal.source')}
                size="sm"
              />
            </div>
            <div>
              <div className="text-xs font-medium text-gray-600 mb-1">
                {t('recruitment:candidates.mergeModal.target')}
              </div>
              <Select
                value={mergeTargetId}
                options={[
                  { value: '', label: '—' },
                  ...items.map((r) => ({ value: r.candidateId, label: `${r.candidateName} (${r.email})` })),
                ]}
                onChange={setMergeTargetId}
                ariaLabel={t('recruitment:candidates.mergeModal.target')}
                size="sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMergeOpen(false)}
                className="px-3 py-1.5 text-sm rounded border border-gray-300 text-gray-700"
              >
                {t('recruitment:candidates.mergeModal.cancel')}
              </button>
              <button
                type="submit"
                disabled={!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId}
                className="px-4 py-1.5 text-sm font-medium rounded bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50"
              >
                {t('recruitment:candidates.mergeModal.confirm')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
