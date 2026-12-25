import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Select } from '@/components/shared/Select';
import { useFormatters } from '@/hooks/useFormatters';
import * as api from '@/lib/api';
import { errorText } from '@/lib/errors';
import { categoryBadgeClass, statusBadgeClass, syncBadgeClass } from '@/lib/recruitmentColors';
import { useLogStore } from '@/stores/logStore';
import { type Email, type EmailRecruitmentDetail, RECRUITMENT_CATEGORIES } from '@/types';

interface EmailRecruitmentBarProps {
  email: Email;
  onOpenCandidate?: (candidateId: string) => void;
  onRefreshEmail?: () => void;
}

export function EmailRecruitmentBar({ email, onOpenCandidate, onRefreshEmail }: EmailRecruitmentBarProps) {
  const { t } = useTranslation(['recruitment', 'common']);
  const fmt = useFormatters();
  const addLog = useLogStore((s) => s.addLog);

  const [detail, setDetail] = useState<EmailRecruitmentDetail | null>(null);
  const [rawCandidates, setRawCandidates] = useState<{ candidateId: string; candidateName: string; email: string }[]>(
    [],
  );
  const [newLabel, setNewLabel] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const hasRecruitmentApi = Object.keys(api).includes('getEmailRecruitmentDetail');

  const candidateOptions = [
    { value: '', label: t('recruitment:emailBar.assignCandidate') },
    ...rawCandidates.map((c) => ({ value: c.candidateId, label: `${c.candidateName} (${c.email})` })),
  ];

  const detailReqRef = useRef(0);

  const loadDetail = useCallback(async () => {
    if (!Object.keys(api).includes('getEmailRecruitmentDetail')) return;
    const reqId = ++detailReqRef.current;
    const targetEmailId = email.id;
    try {
      const d = await api.getEmailRecruitmentDetail(targetEmailId);
      if (detailReqRef.current !== reqId) return;
      setDetail(d);
    } catch {
      if (detailReqRef.current !== reqId) return;
      setDetail(null);
    }
  }, [email.id]);

  useEffect(() => {
    if (!hasRecruitmentApi) return;
    let cancelled = false;
    setDetail(null);
    setShowNotes(false);
    setShowHistory(false);
    void loadDetail();
    if (!Object.keys(api).includes('listRecruitmentCandidates')) return;
    api
      .listRecruitmentCandidates({ limit: 100, offset: 0 })
      .then((p) => {
        if (!cancelled) setRawCandidates(p?.items ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hasRecruitmentApi, loadDetail]);

  if (!hasRecruitmentApi) return null;

  const handleCategoryChange = async (cat: string) => {
    if (!cat || busy) return;
    setBusy(true);
    try {
      await api.correctRecruitmentCategory(email.id, cat, 'Manual change from email detail');
      await loadDetail();
      addLog('success', 'ai', `Updated category to ${cat}`);
    } catch (e) {
      addLog('error', 'ai', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const handleCandidateChange = async (candId: string) => {
    if (!candId || busy) return;
    setBusy(true);
    try {
      await api.reassignEmailCandidate(email.id, candId, null);
      await loadDetail();
      addLog('success', 'system', 'Updated candidate association');
    } catch (e) {
      addLog('error', 'system', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleImportant = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.setEmailImportant(email.accountId, email.id, !(detail?.isImportant ?? false));
      await loadDetail();
      onRefreshEmail?.();
    } catch (e) {
      addLog('error', 'sync', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const handleUntrash = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.untrashEmail(email.accountId, email.id);
      await loadDetail();
      onRefreshEmail?.();
    } catch (e) {
      addLog('error', 'sync', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const handleAddLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      await api.applyGmailLabel(email.accountId, email.id, trimmed, true);
      setNewLabel('');
      await loadDetail();
    } catch (err) {
      addLog('error', 'sync', errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveLabel = async (labelName: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.applyGmailLabel(email.accountId, email.id, labelName, false);
      await loadDetail();
    } catch (err) {
      addLog('error', 'sync', errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRef = async () => {
    const refText = email.messageId || `emailops://${email.accountId}/${email.id}`;
    try {
      await navigator.clipboard.writeText(refText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleReclassify = async () => {
    if (busy || !Object.keys(api).includes('classifyRecruitmentEmail')) return;
    setBusy(true);
    try {
      await api.classifyRecruitmentEmail(email.id);
      await loadDetail();
      addLog('success', 'ai', 'Reclassified email via recruitment AI pipeline');
    } catch (e) {
      addLog('error', 'ai', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const handleAddEmailNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = noteInput.trim();
    if (!content || busy || !Object.keys(api).includes('addEmailNote')) return;
    setBusy(true);
    try {
      await api.addEmailNote(email.id, content);
      setNoteInput('');
      await loadDetail();
    } catch (err) {
      addLog('error', 'system', errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteEmailNote = async (noteId: string) => {
    if (busy || !Object.keys(api).includes('deleteEmailNote')) return;
    setBusy(true);
    try {
      await api.deleteEmailNote(noteId);
      await loadDetail();
    } catch (err) {
      addLog('error', 'system', errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const category = detail?.classification?.primaryCategory ?? 'Other';
  const confidencePct = Math.round((detail?.classification?.confidence ?? 0) * 100);
  const syncStatus = detail?.syncStatus ?? 'synced';

  return (
    <div className="px-6 py-2 border-b border-gray-200 bg-gray-50 space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`px-2 py-0.5 rounded-full font-semibold border ${categoryBadgeClass(category)}`}>
          {category}
        </span>
        {detail?.classification && (
          <span className="text-gray-500">{t('recruitment:emailBar.confidence', { pct: confidencePct })}</span>
        )}
        <span className="text-gray-300">|</span>
        <span className="text-gray-500 font-medium">{t('recruitment:emailBar.candidate')}:</span>
        {detail?.candidate ? (
          <button
            type="button"
            onClick={() => onOpenCandidate?.(detail.candidate!.id)}
            className="font-semibold text-primary-700 hover:underline"
          >
            {detail.candidate.fullName}
          </button>
        ) : (
          <span className="text-gray-400">{t('recruitment:emailBar.unassigned')}</span>
        )}
        {detail?.application?.companyName && (
          <span className="px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-700">
            {detail.application.companyName}
          </span>
        )}
        {detail?.application?.jobRole && (
          <span className="px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-600">
            {detail.application.jobRole}
            {detail.application.jobId ? ` (${detail.application.jobId})` : ''}
          </span>
        )}
        {detail?.application && (
          <span className={`px-2 py-0.5 rounded-full border ${statusBadgeClass(detail.application.status)}`}>
            {detail.application.status}
          </span>
        )}

        <button
          type="button"
          data-testid="recruitment-bar-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 transition-colors"
        >
          <span>{expanded ? t('recruitment:emailBar.collapse') : t('recruitment:emailBar.expand')}</span>
          <svg
            className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </div>

      {expanded && (
        <div className="pt-2 border-t border-gray-200 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-gray-500 font-medium">{t('recruitment:emailBar.category')}:</span>
            <Select
              value={category}
              options={RECRUITMENT_CATEGORIES.map((c) => ({ value: c, label: c }))}
              onChange={(val) => void handleCategoryChange(val)}
              ariaLabel={t('recruitment:emailBar.category')}
              size="xs"
            />
            {candidateOptions.length > 1 && (
              <>
                <span className="text-gray-500 font-medium ml-2">{t('recruitment:emailBar.candidate')}:</span>
                <Select
                  value={detail?.candidate?.id ?? ''}
                  options={candidateOptions}
                  onChange={(val) => void handleCandidateChange(val)}
                  ariaLabel={t('recruitment:emailBar.assignCandidate')}
                  size="xs"
                />
              </>
            )}

            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <span className={`px-2 py-0.5 rounded-full border ${syncBadgeClass(syncStatus)}`}>
                {t('recruitment:emailBar.syncStatus')}: {syncStatus}
              </span>
              <button
                type="button"
                onClick={() => void handleToggleImportant()}
                disabled={busy}
                className={`px-2 py-1 rounded border text-xs ${
                  detail?.isImportant
                    ? 'bg-amber-50 text-amber-700 border-amber-200 font-semibold'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
              >
                {detail?.isImportant
                  ? t('recruitment:emailBar.unmarkImportant')
                  : t('recruitment:emailBar.markImportant')}
              </button>
              {email.mailbox === 'trash' && (
                <button
                  type="button"
                  onClick={() => void handleUntrash()}
                  disabled={busy}
                  className="px-2 py-1 rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                >
                  {t('recruitment:emailBar.untrash')}
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="px-2 py-1 rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
              >
                {t('recruitment:emailBar.print')}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyRef()}
                className="px-2 py-1 rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
              >
                {copied ? t('recruitment:emailBar.copiedRef') : t('recruitment:emailBar.copyRef')}
              </button>
              <button
                type="button"
                onClick={() => void handleReclassify()}
                disabled={busy}
                className="px-2 py-1 rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              >
                {t('recruitment:emailBar.reclassify')}
              </button>
              <button
                type="button"
                onClick={() => setShowNotes((v) => !v)}
                className="px-2 py-1 rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
              >
                {t('recruitment:emailBar.notes', { count: detail?.notes?.length ?? 0 })}
              </button>
              {detail && detail.classificationHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="px-2 py-1 rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                >
                  {t('recruitment:emailBar.history')}
                </button>
              )}
            </div>
          </div>

          {/* Gmail Labels row */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-gray-500">{t('recruitment:emailBar.gmailLabels')}:</span>
            {detail?.gmailLabels.map((lbl) => (
              <span
                key={lbl.labelId}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-700"
              >
                <span>{lbl.name}</span>
                <button
                  type="button"
                  onClick={() => void handleRemoveLabel(lbl.name)}
                  className="text-gray-400 hover:text-red-600"
                >
                  ×
                </button>
              </span>
            ))}
            <form onSubmit={(e) => void handleAddLabel(e)} className="inline-flex items-center gap-1">
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder={t('recruitment:emailBar.addLabelPlaceholder')}
                className="w-32 rounded border border-gray-300 bg-white px-2 py-0.5 text-xs text-gray-900"
              />
              <button
                type="submit"
                disabled={busy || !newLabel.trim()}
                className="px-2 py-0.5 rounded bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              >
                {t('recruitment:emailBar.addLabel')}
              </button>
            </form>
          </div>

          {detail?.lastSyncError && (
            <div className="text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">{detail.lastSyncError}</div>
          )}

          {showNotes && (
            <div className="rounded border border-gray-200 bg-white p-2.5 space-y-2">
              <form onSubmit={(e) => void handleAddEmailNote(e)} className="flex gap-1.5">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={t('recruitment:emailBar.notePlaceholder')}
                  className="flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900"
                />
                <button
                  type="submit"
                  disabled={busy || !noteInput.trim()}
                  className="px-2.5 py-1 rounded bg-primary-600 text-white text-xs hover:bg-primary-700 disabled:opacity-50"
                >
                  {t('recruitment:emailBar.addNote')}
                </button>
              </form>
              {(detail?.notes?.length ?? 0) === 0 ? (
                <div className="text-[11px] text-gray-500">{t('recruitment:emailBar.noNotes')}</div>
              ) : (
                <ul className="space-y-1">
                  {detail?.notes.map((n) => (
                    <li
                      key={n.id}
                      className="flex items-start justify-between gap-2 rounded bg-gray-50 border border-gray-100 px-2 py-1 text-[11px]"
                    >
                      <div>
                        <span className="text-gray-800">{n.content}</span>
                        <span className="ml-2 text-gray-400">
                          {n.author} · {fmt.dateTime(n.createdAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteEmailNote(n.id)}
                        className="text-red-600 hover:underline flex-shrink-0"
                      >
                        {t('common:actions.delete')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {showHistory && detail && (
            <div className="rounded border border-gray-200 bg-white p-2 space-y-1">
              {detail.classificationHistory.map((h) => (
                <div key={h.id} className="flex justify-between text-[11px] text-gray-600">
                  <span>
                    {h.previousCategory ? `${h.previousCategory} → ${h.newCategory}` : h.newCategory} ({h.method})
                  </span>
                  <span>
                    {h.changedBy} · {fmt.dateTime(h.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
