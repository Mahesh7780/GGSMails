import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/common/Modal';
import { useFormatters } from '@/hooks/useFormatters';
import * as api from '@/lib/api';
import { errorText } from '@/lib/errors';
import { syncBadgeClass } from '@/lib/recruitmentColors';
import { useLogStore } from '@/stores/logStore';
import { useRecruitmentStore } from '@/stores/recruitmentStore';
import type { SyncLogEntry } from '@/types';

interface EmailAccountsViewProps {
  onConnectGmail: () => void;
  onConnectOutlook: () => void;
  onConnectImap: () => void;
  onSyncAccount: (accountId: string) => Promise<void>;
  onSyncAll: () => Promise<void>;
  onReconnect: (accountId: string) => Promise<void>;
  onDisconnect: (accountId: string) => Promise<void>;
}

export function EmailAccountsView({
  onConnectGmail,
  onConnectOutlook,
  onConnectImap,
  onSyncAccount,
  onSyncAll,
  onReconnect,
  onDisconnect,
}: EmailAccountsViewProps) {
  const { t } = useTranslation(['recruitment', 'common']);
  const fmt = useFormatters();
  const addLog = useLogStore((s) => s.addLog);

  const summaries = useRecruitmentStore((s) => s.accountHealth);
  const refreshAccountHealth = useRecruitmentStore((s) => s.refreshAccountHealth);

  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState<{ id: string; email: string } | null>(null);
  const [moreProvidersOpen, setMoreProvidersOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const handleSaveLabel = async (accountId: string) => {
    try {
      await api.updateAccountName(accountId, draftName.trim());
      setEditingId(null);
      await reload();
    } catch (e) {
      addLog('error', 'account', errorText(e));
    }
  };

  const reload = useCallback(async () => {
    await refreshAccountHealth();
    try {
      const logs = await api.listRecruitmentSyncLogs(null, 30);
      setSyncLogs(logs);
    } catch (e) {
      addLog('error', 'sync', errorText(e));
    }
  }, [refreshAccountHealth, addLog]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleSyncOne = async (accountId: string) => {
    setBusyId(accountId);
    try {
      await onSyncAccount(accountId);
      await reload();
    } catch (e) {
      addLog('error', 'sync', errorText(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncAll = async () => {
    setBusyId('all');
    try {
      await onSyncAll();
      await reload();
    } catch (e) {
      addLog('error', 'sync', errorText(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-white text-gray-900 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">{t('recruitment:accounts.title')}</h1>
            <p className="text-sm text-gray-500 mt-0.5">{t('recruitment:accounts.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSyncAll()}
              disabled={busyId !== null || summaries.length === 0}
              className="px-3.5 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 transition-colors"
            >
              {t('recruitment:accounts.syncAll')}
            </button>
            <button
              type="button"
              onClick={onConnectGmail}
              className="px-3.5 py-2 text-sm font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700 shadow-xs transition-colors"
            >
              {t('recruitment:accounts.connectGmail')}
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreProvidersOpen((v) => !v)}
                aria-expanded={moreProvidersOpen}
                className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors flex items-center gap-1"
              >
                <span>{t('recruitment:accounts.moreProviders')}</span>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {moreProvidersOpen && (
                <div className="absolute right-0 mt-1 w-48 rounded-lg border border-gray-200 bg-white shadow-lg py-1 z-20">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreProvidersOpen(false);
                      onConnectOutlook();
                    }}
                    className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
                  >
                    {t('recruitment:accounts.connectOutlook')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreProvidersOpen(false);
                      onConnectImap();
                    }}
                    className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
                  >
                    {t('recruitment:accounts.connectImap')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {summaries.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
            {t('recruitment:accounts.noAccounts')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {summaries.map((acc) => (
              <div key={acc.accountId} className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-semibold text-gray-900 truncate">{acc.email}</div>
                    {editingId === acc.accountId ? (
                      <div className="mt-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleSaveLabel(acc.accountId);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="rounded border border-gray-300 bg-white px-2 py-0.5 text-xs text-gray-900"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveLabel(acc.accountId)}
                          className="px-2 py-0.5 text-xs font-medium rounded bg-primary-600 text-white hover:bg-primary-700"
                        >
                          {t('recruitment:accounts.saveLabel')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2 py-0.5 text-xs text-gray-500 hover:text-gray-800"
                        >
                          {t('common:actions.cancel')}
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs text-gray-500 uppercase tracking-wider mt-0.5 flex items-center gap-2">
                        <span>
                          {acc.provider} · {acc.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(acc.accountId);
                            setDraftName(acc.name);
                          }}
                          className="normal-case tracking-normal text-primary-700 hover:underline font-medium"
                        >
                          {t('recruitment:accounts.renameLabel')}
                        </button>
                      </div>
                    )}
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${syncBadgeClass(acc.syncStatus)}`}
                  >
                    {acc.connectionStatus}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center rounded-lg bg-gray-50 p-3">
                  <div>
                    <div className="text-[11px] text-gray-500">{t('recruitment:accounts.emails')}</div>
                    <div className="text-sm font-bold text-gray-900">{acc.totalEmails}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-gray-500">{t('recruitment:accounts.unread')}</div>
                    <div className="text-sm font-bold text-primary-700">{acc.unreadEmails}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-gray-500">{t('recruitment:accounts.candidates')}</div>
                    <div className="text-sm font-bold text-gray-900">{acc.candidateCount}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-gray-500">{t('recruitment:accounts.pendingActions')}</div>
                    <div className="text-sm font-bold text-amber-700">{acc.pendingSyncActions}</div>
                  </div>
                </div>

                <div className="text-xs text-gray-500 flex items-center justify-between">
                  <span>
                    {t('recruitment:accounts.lastSync')}:{' '}
                    {acc.lastSyncAt ? fmt.dateTime(acc.lastSyncAt) : t('recruitment:accounts.neverSynced')}
                  </span>
                  <span>
                    {t('recruitment:accounts.syncStatus')}: {acc.syncStatus}
                  </span>
                </div>

                {acc.lastError && (
                  <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                    {acc.lastError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-gray-100">
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void handleSyncOne(acc.accountId)}
                    className="px-3 py-1.5 text-xs font-medium rounded bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50"
                  >
                    {acc.lastError || acc.syncStatus === 'failed'
                      ? t('recruitment:accounts.retrySync')
                      : t('recruitment:accounts.syncNow')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onReconnect(acc.accountId).then(() => reload())}
                    className="px-3 py-1.5 text-xs font-medium rounded border border-gray-300 text-gray-700 hover:bg-gray-100"
                  >
                    {t('recruitment:accounts.reconnect')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect({ id: acc.accountId, email: acc.email })}
                    className="ml-auto px-3 py-1.5 text-xs font-medium rounded border border-red-200 text-red-700 hover:bg-red-50"
                  >
                    {t('recruitment:accounts.disconnect')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Sync Logs */}
        <section className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-200">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:accounts.syncLogsTitle')}
            </h2>
          </div>
          {syncLogs.length === 0 ? (
            <div className="p-6 text-sm text-gray-500">{t('recruitment:accounts.noLogs')}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-gray-500 uppercase">
                    <th className="py-2 px-4">{t('recruitment:accounts.syncStatus')}</th>
                    <th className="py-2 px-4">{t('recruitment:accounts.emails')}</th>
                    <th className="py-2 px-4">{t('recruitment:accounts.candidates')}</th>
                    <th className="py-2 px-4">{t('recruitment:accounts.lastSync')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {syncLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2 px-4">
                        <span className={`px-2 py-0.5 rounded-full border ${syncBadgeClass(log.status)}`}>
                          {log.status}
                        </span>
                      </td>
                      <td className="py-2 px-4">{log.emailsClassified}</td>
                      <td className="py-2 px-4">{log.candidatesUpdated}</td>
                      <td className="py-2 px-4 text-gray-500">{fmt.dateTime(log.startedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {confirmDisconnect && (
        <Modal
          open={confirmDisconnect !== null}
          onClose={() => setConfirmDisconnect(null)}
          title={t('recruitment:accounts.confirmDisconnectTitle')}
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              {t('recruitment:accounts.confirmDisconnectBody', { email: confirmDisconnect.email })}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDisconnect(null)}
                className="px-3 py-1.5 text-sm rounded border border-gray-300 text-gray-700"
              >
                {t('common:actions.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmDisconnect.id;
                  setConfirmDisconnect(null);
                  void onDisconnect(id).then(() => reload());
                }}
                className="px-4 py-1.5 text-sm font-medium rounded bg-red-600 text-white hover:bg-red-700"
              >
                {t('recruitment:accounts.disconnect')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
