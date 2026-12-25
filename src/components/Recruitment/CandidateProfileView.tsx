import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/common/Modal';
import { Select } from '@/components/shared/Select';
import { useFormatters } from '@/hooks/useFormatters';
import * as api from '@/lib/api';
import { errorText } from '@/lib/errors';
import { categoryBadgeClass, statusBadgeClass } from '@/lib/recruitmentColors';
import { useLogStore } from '@/stores/logStore';
import { useRecruitmentStore } from '@/stores/recruitmentStore';
import { CANDIDATE_STATUSES } from '@/types';

interface CandidateProfileViewProps {
  candidateId: string;
  onBack: () => void;
  onOpenEmail: (accountId: string, emailId: string) => void;
}

export function CandidateProfileView({ candidateId, onBack, onOpenEmail }: CandidateProfileViewProps) {
  const { t } = useTranslation(['recruitment', 'common']);
  const fmt = useFormatters();
  const addLog = useLogStore((s) => s.addLog);

  const profile = useRecruitmentStore((s) => s.selectedCandidateProfile);
  const isLoading = useRecruitmentStore((s) => s.isLoadingProfile);
  const openCandidateProfile = useRecruitmentStore((s) => s.openCandidateProfile);

  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);

  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCompany, setEditCompany] = useState('');

  const [splitName, setSplitName] = useState('');
  const [splitEmail, setSplitEmail] = useState('');

  useEffect(() => {
    void openCandidateProfile(candidateId);
  }, [candidateId, openCandidateProfile]);

  useEffect(() => {
    if (!profile) return;
    if (!selectedAppId || !profile.applications.some((a) => a.id === selectedAppId)) {
      setSelectedAppId(profile.applications[0]?.id ?? null);
    }
    setEditName(profile.candidate.fullName);
    setEditEmail(profile.candidate.email);
    setEditPhone(profile.candidate.phone ?? '');
    setEditCompany(profile.candidate.currentCompanyName ?? '');
  }, [profile, selectedAppId]);

  if (isLoading && !profile) {
    return <div className="flex-1 p-6 bg-white text-gray-500 text-sm">{t('common:state.loading')}</div>;
  }

  if (!profile) {
    return (
      <div className="flex-1 p-6 bg-white space-y-3">
        <button type="button" onClick={onBack} className="text-sm text-primary-700 hover:underline">
          {t('recruitment:profile.back')}
        </button>
        <div className="text-sm text-gray-500">{t('recruitment:candidates.empty')}</div>
      </div>
    );
  }

  const activeApp = profile.applications.find((a) => a.id === selectedAppId) ?? profile.applications[0] ?? null;

  const handleStatusChange = async (newStatus: string) => {
    if (!activeApp) return;
    try {
      await api.updateCandidateApplicationStatus(activeApp.id, newStatus, activeApp.latestEmailId, null, null);
      await openCandidateProfile(candidateId);
      addLog('success', 'system', `Updated candidate status to ${newStatus}`);
    } catch (e) {
      addLog('error', 'system', errorText(e));
    }
  };

  const handleAcceptSuggested = async () => {
    if (!activeApp?.suggestedStatus) return;
    try {
      await api.updateCandidateApplicationStatus(
        activeApp.id,
        activeApp.suggestedStatus,
        activeApp.suggestedStatusEmailId,
        'Accepted AI status suggestion',
        null,
      );
      await openCandidateProfile(candidateId);
    } catch (e) {
      addLog('error', 'system', errorText(e));
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    try {
      await api.addCandidateNote(candidateId, noteInput.trim(), activeApp?.id);
      setNoteInput('');
      await openCandidateProfile(candidateId);
    } catch (err) {
      addLog('error', 'system', errorText(err));
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await api.deleteCandidateNote(noteId);
      await openCandidateProfile(candidateId);
    } catch (err) {
      addLog('error', 'system', errorText(err));
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateRecruitmentCandidate(candidateId, {
        fullName: editName,
        email: editEmail,
        phone: editPhone || null,
        companyName: editCompany || null,
      });
      setEditOpen(false);
      await openCandidateProfile(candidateId);
    } catch (err) {
      addLog('error', 'system', errorText(err));
    }
  };

  const handleSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeApp) return;
    try {
      const created = await api.splitCandidateApplication(activeApp.id, splitName, splitEmail);
      setSplitOpen(false);
      setSplitName('');
      setSplitEmail('');
      await openCandidateProfile(created.candidate.id);
    } catch (err) {
      addLog('error', 'system', errorText(err));
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-white text-gray-900 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
            >
              {t('recruitment:profile.back')}
            </button>
            <div>
              <h1 className="text-2xl font-semibold text-gray-900">{profile.candidate.fullName}</h1>
              <div className="text-sm text-gray-500">{profile.candidate.email}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {activeApp && (
              <button
                type="button"
                onClick={() => setSplitOpen(true)}
                className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
              >
                {t('recruitment:profile.splitApplication')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="px-3 py-1.5 text-sm font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700"
            >
              {t('recruitment:profile.edit')}
            </button>
          </div>
        </div>

        {/* Multiple Applications Switcher */}
        {profile.applications.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              {t('recruitment:profile.applications', { count: profile.applications.length })}
            </span>
            {profile.applications.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => setSelectedAppId(app.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  activeApp?.id === app.id
                    ? 'bg-primary-50 text-primary-700 border-primary-300'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                }`}
              >
                {app.jobRole || app.companyName || app.id.slice(0, 8)}
                {app.jobId ? ` (${app.jobId})` : ''}
              </button>
            ))}
          </div>
        )}

        {/* Candidate Information & Recruitment Tracker */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3 lg:col-span-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500">
              {t('recruitment:profile.information')}
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
              <div>
                <div className="text-xs text-gray-500">{t('recruitment:profile.name')}</div>
                <div className="font-medium text-gray-900 mt-0.5">{profile.candidate.fullName}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">{t('recruitment:profile.email')}</div>
                <div className="font-medium text-gray-900 mt-0.5 break-all">{profile.candidate.email}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">{t('recruitment:profile.phone')}</div>
                <div className="font-medium text-gray-900 mt-0.5">{profile.candidate.phone || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">{t('recruitment:profile.company')}</div>
                <div className="font-medium text-gray-900 mt-0.5">
                  {activeApp?.companyName || profile.candidate.currentCompanyName || '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">{t('recruitment:profile.jobRole')}</div>
                <div className="font-medium text-gray-900 mt-0.5">{activeApp?.jobRole || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">{t('recruitment:profile.applicationId')}</div>
                <div className="font-medium text-gray-900 mt-0.5">
                  {activeApp?.jobId || activeApp?.id.slice(0, 8) || '—'}
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              {t('recruitment:profile.status')}
            </div>
            {activeApp ? (
              <>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold border ${statusBadgeClass(activeApp.status)}`}
                  >
                    {activeApp.status}
                  </span>
                </div>
                <Select
                  value={activeApp.status}
                  options={CANDIDATE_STATUSES.map((s) => ({ value: s, label: s }))}
                  onChange={(val) => void handleStatusChange(val)}
                  ariaLabel={t('recruitment:profile.status')}
                  size="sm"
                />
                {activeApp.suggestedStatus && activeApp.suggestedStatus !== activeApp.status && (
                  <div className="rounded-lg bg-primary-50 border border-primary-200 p-2.5 text-xs space-y-1.5">
                    <div className="font-medium text-primary-800">
                      {t('recruitment:profile.suggestedStatus')}: {activeApp.suggestedStatus}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleAcceptSuggested()}
                      className="px-2.5 py-1 rounded bg-primary-600 text-white text-xs font-medium hover:bg-primary-700"
                    >
                      {t('recruitment:profile.acceptSuggested')}
                    </button>
                  </div>
                )}
                {activeApp.nextAction && (
                  <div className="text-xs text-gray-600">
                    <span className="font-medium">{t('recruitment:profile.nextAction')}: </span>
                    {activeApp.nextAction}
                  </div>
                )}
              </>
            ) : (
              <div className="text-sm text-gray-500">—</div>
            )}
          </section>
        </div>

        {/* Recruitment Timeline */}
        <section className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-200">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:profile.timeline')}
            </h2>
          </div>
          {profile.timeline.length === 0 ? (
            <div className="p-6 text-sm text-gray-500">{t('recruitment:profile.noTimeline')}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    <th className="py-2.5 px-4">{t('recruitment:profile.timelineColumns.date')}</th>
                    <th className="py-2.5 px-4">{t('recruitment:profile.timelineColumns.category')}</th>
                    <th className="py-2.5 px-4">{t('recruitment:profile.timelineColumns.subject')}</th>
                    <th className="py-2.5 px-4">{t('recruitment:profile.timelineColumns.account')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {profile.timeline.map((item) => (
                    <tr
                      key={item.emailId}
                      onClick={() => onOpenEmail(item.accountId, item.emailId)}
                      className="hover:bg-gray-50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 text-xs text-gray-500 whitespace-nowrap">
                        {fmt.dateTime(item.timestamp)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${categoryBadgeClass(item.category)}`}
                        >
                          {item.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-medium ${item.isRead ? 'text-gray-800' : 'text-gray-900 font-semibold'}`}
                          >
                            {item.subject}
                          </span>
                          {item.hasAttachments && (
                            <span className="px-1.5 py-0.5 text-[10px] rounded bg-gray-100 border border-gray-200 text-gray-600">
                              {t('recruitment:emails.filters.hasAttachmentYes')}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-gray-500 truncate max-w-xl">{item.snippet}</div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-gray-600">{item.accountEmail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Notes & Status History */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:profile.notes')}
            </h2>
            <form onSubmit={(e) => void handleAddNote(e)} className="flex gap-2">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={t('recruitment:profile.notePlaceholder')}
                className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400"
              />
              <button
                type="submit"
                className="px-3 py-2 text-sm font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700"
              >
                {t('recruitment:profile.addNote')}
              </button>
            </form>
            {profile.notes.length === 0 ? (
              <div className="text-xs text-gray-500">{t('recruitment:profile.noNotes')}</div>
            ) : (
              <ul className="space-y-2">
                {profile.notes.map((n) => (
                  <li key={n.id} className="rounded-lg bg-gray-50 border border-gray-100 p-3 text-sm">
                    <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
                      <span>
                        {n.author} · {fmt.dateTime(n.createdAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteNote(n.id)}
                        className="text-red-600 hover:underline"
                      >
                        {t('recruitment:profile.deleteNote')}
                      </button>
                    </div>
                    <p className="text-gray-800 whitespace-pre-wrap">{n.content}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:profile.statusHistory')}
            </h2>
            <ul className="space-y-2 text-xs">
              {profile.statusHistory.map((h) => (
                <li key={h.id} className="rounded-lg bg-gray-50 border border-gray-100 p-2.5">
                  <div className="font-medium text-gray-900">
                    {h.previousStatus ? `${h.previousStatus} → ${h.newStatus}` : h.newStatus}
                  </div>
                  <div className="text-gray-500 mt-0.5">
                    {h.changedBy} · {fmt.dateTime(h.createdAt)}
                    {h.note ? ` · ${h.note}` : ''}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Candidate Attachments across linked emails */}
        <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
            {t('recruitment:profile.attachments', { count: profile.attachments.length })}
          </h2>
          {profile.attachments.length === 0 ? (
            <div className="text-xs text-gray-500">{t('recruitment:profile.noAttachments')}</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {profile.attachments.map((att) => (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => onOpenEmail(att.accountId, att.emailId)}
                  className="text-left rounded-lg border border-gray-200 bg-gray-50 hover:border-primary-300 hover:bg-white p-3 transition-colors"
                >
                  <div className="font-medium text-sm text-gray-900 truncate">{att.filename}</div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    {att.mimeType} · {Math.max(1, Math.round(att.fileSize / 1024))} KB
                  </div>
                  <div className="text-xs text-primary-700 truncate mt-1">
                    {t('recruitment:profile.attachmentEmail')}: {att.emailSubject}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {editOpen && (
        <Modal open={editOpen} onClose={() => setEditOpen(false)} title={t('recruitment:profile.edit')}>
          <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-3">
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder={t('recruitment:profile.name')}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
            <input
              type="email"
              required
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              placeholder={t('recruitment:profile.email')}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
            <input
              type="text"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              placeholder={t('recruitment:profile.phone')}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
            <input
              type="text"
              value={editCompany}
              onChange={(e) => setEditCompany(e.target.value)}
              placeholder={t('recruitment:profile.company')}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="px-3 py-1.5 text-sm rounded border border-gray-300 text-gray-700"
              >
                {t('common:actions.cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-sm font-medium rounded bg-primary-600 text-white hover:bg-primary-700"
              >
                {t('common:actions.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {splitOpen && (
        <Modal open={splitOpen} onClose={() => setSplitOpen(false)} title={t('recruitment:profile.splitModal.title')}>
          <form onSubmit={(e) => void handleSplit(e)} className="space-y-3">
            <input
              type="text"
              required
              value={splitName}
              onChange={(e) => setSplitName(e.target.value)}
              placeholder={t('recruitment:profile.splitModal.newName')}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
            <input
              type="email"
              required
              value={splitEmail}
              onChange={(e) => setSplitEmail(e.target.value)}
              placeholder={t('recruitment:profile.splitModal.newEmail')}
              className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSplitOpen(false)}
                className="px-3 py-1.5 text-sm rounded border border-gray-300 text-gray-700"
              >
                {t('recruitment:profile.splitModal.cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-sm font-medium rounded bg-primary-600 text-white hover:bg-primary-700"
              >
                {t('recruitment:profile.splitModal.confirm')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
