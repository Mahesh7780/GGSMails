import { useCallback, useEffect, useState } from 'react';
import * as api from '@/lib/api';
import { errorText } from '@/lib/errors';
import { useAccountStore } from '@/stores/accountStore';
import { useLogStore } from '@/stores/logStore';
import { useOverlay } from '@/stores/overlayStore';

type PendingAction =
  | { kind: 'disconnect'; account: api.AccountPrivacyStatus; revokeAtProvider: boolean }
  | { kind: 'clearCache'; account: api.AccountPrivacyStatus }
  | { kind: 'deleteData'; account: api.AccountPrivacyStatus; removeAccountRecord: boolean };

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusBadge(acc: api.AccountPrivacyStatus): { label: string; className: string } {
  if (acc.isDisconnected) {
    return {
      label: 'Disconnected',
      className: 'bg-gray-100 text-gray-700 border-gray-300',
    };
  }
  if (!acc.hasStoredCredentials) {
    return {
      label: 'Needs Reconnect',
      className: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  if (!acc.enabled) {
    return {
      label: 'Sync Paused',
      className: 'bg-blue-50 text-blue-700 border-blue-200',
    };
  }
  return {
    label: 'Connected',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
}

function ConfirmActionModal({
  action,
  busy,
  onCancel,
  onConfirm,
  onChangeRevoke,
  onChangeRemoveRecord,
}: {
  action: PendingAction;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onChangeRevoke: (v: boolean) => void;
  onChangeRemoveRecord: (v: boolean) => void;
}) {
  useOverlay();
  const { account } = action;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60">
      <div className="bg-white border border-gray-300 rounded-lg p-5 shadow-xl w-full max-w-md mx-4">
        {action.kind === 'disconnect' && (
          <>
            <h3 className="text-sm font-semibold text-gray-900">Disconnect {account.email}?</h3>
            <p className="text-xs text-gray-600 mt-2 leading-relaxed">
              Disconnecting stops GGSMails from accessing this account and removes its stored OAuth credentials from
              your operating system credential store.
            </p>
            <div className="mt-3 rounded-md bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-800">
              <strong>Local emails are preserved.</strong> Disconnecting does <em>not</em> delete locally stored
              messages or recruitment records. Use <strong>Delete Local Data</strong> separately if you want to erase
              them.
            </div>
            {account.canRevokeAtProvider && (
              <label className="mt-3 flex items-start gap-2 text-xs text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={action.revokeAtProvider}
                  onChange={(e) => onChangeRevoke(e.target.checked)}
                  className="mt-0.5 rounded border-gray-300"
                />
                <span>Also revoke GGSMails&apos; access grant at Google immediately.</span>
              </label>
            )}
          </>
        )}

        {action.kind === 'clearCache' && (
          <>
            <h3 className="text-sm font-semibold text-gray-900">Clear local cache for {account.email}?</h3>
            <p className="text-xs text-gray-600 mt-2 leading-relaxed">
              This removes downloaded attachment cache files ({formatBytes(account.cacheSizeBytes)}) and resets sync
              cursors for <strong>{account.email}</strong> only. Your stored emails, OAuth connection, and other
              connected accounts will remain unaffected.
            </p>
          </>
        )}

        {action.kind === 'deleteData' && (
          <>
            <h3 className="text-sm font-semibold text-red-700">Delete local data for {account.email}?</h3>
            <p className="text-xs text-gray-600 mt-2 leading-relaxed">
              This permanently deletes <strong>{account.emailCount}</strong> locally stored email(s), drafts, labels,
              downloaded attachments ({formatBytes(account.cacheSizeBytes)}), sync logs, and recruitment records linked
              exclusively to <strong>{account.email}</strong>.
            </p>
            <div className="mt-3 rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
              Your other connected Gmail accounts and emails stored on Google&apos;s servers will <strong>not</strong>{' '}
              be affected.
            </div>
            <label className="mt-3 flex items-start gap-2 text-xs text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={action.removeAccountRecord}
                onChange={(e) => onChangeRemoveRecord(e.target.checked)}
                className="mt-0.5 rounded border-gray-300"
              />
              <span>Also remove this account entry and its stored credentials from GGSMails completely.</span>
            </label>
          </>
        )}

        <div className="flex justify-end gap-2 mt-5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-3 py-1.5 text-sm text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`px-3 py-1.5 text-sm text-white rounded transition-colors disabled:opacity-50 ${
              action.kind === 'deleteData'
                ? 'bg-red-600 hover:bg-red-500'
                : action.kind === 'disconnect'
                  ? 'bg-amber-600 hover:bg-amber-500'
                  : 'bg-primary-600 hover:bg-primary-500'
            }`}
          >
            {busy
              ? 'Working…'
              : action.kind === 'disconnect'
                ? 'Disconnect Account'
                : action.kind === 'clearCache'
                  ? 'Clear Cache'
                  : 'Delete Local Data'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConnectedAccountsPrivacySection() {
  const addLog = useLogStore((s) => s.addLog);
  const fetchAccounts = useAccountStore((s) => s.fetchAccounts);
  const [accounts, setAccounts] = useState<api.AccountPrivacyStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.getConnectedAccountsPrivacyStatus();
      setAccounts(list);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleConfirm = useCallback(async () => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (pending.kind === 'disconnect') {
        const res = await api.disconnectAccount(pending.account.accountId, pending.revokeAtProvider);
        const parts = [`Disconnected ${pending.account.email}.`];
        parts.push(
          res.credentialsCleared
            ? 'Local credentials were removed.'
            : 'Local credentials could not be cleared automatically.',
        );
        if (pending.revokeAtProvider && pending.account.canRevokeAtProvider) {
          parts.push(
            res.revokedAtProvider
              ? 'Google access was revoked.'
              : (res.revocationError ?? 'Google access could not be revoked automatically.'),
          );
        }
        if (res.manualRevocationNotice) {
          parts.push(res.manualRevocationNotice);
        }
        parts.push('Locally stored emails were preserved.');
        setNotice(parts.join(' '));
        addLog('success', 'account', parts.join(' '));
      } else if (pending.kind === 'clearCache') {
        const res = await api.clearAccountCache(pending.account.accountId);
        const msg = `Cleared ${formatBytes(res.bytesCleared)} of cached attachment data and reset sync cursors for ${pending.account.email}.`;
        setNotice(msg);
        addLog('info', 'account', msg);
      } else {
        const res = await api.deleteAccountLocalData(pending.account.accountId, pending.removeAccountRecord);
        const msg = res.accountRecordRemoved
          ? `Removed ${pending.account.email} and deleted ${res.emailsDeleted} local email(s). Other accounts were not affected.`
          : `Deleted ${res.emailsDeleted} local email(s) and ${formatBytes(res.bytesCleared)} of attachments for ${pending.account.email}. Other accounts were not affected.`;
        setNotice(msg);
        addLog('success', 'account', msg);
      }
      setPending(null);
      await Promise.all([reload(), fetchAccounts()]);
    } catch (e) {
      setError(errorText(e));
      addLog('error', 'account', errorText(e));
    } finally {
      setBusy(false);
    }
  }, [pending, reload, fetchAccounts, addLog]);

  return (
    <section>
      <h3 className="text-sm font-semibold text-gray-700 mb-1">Connected Accounts</h3>
      <p className="text-xs text-gray-500 mb-3">
        Manage each connected account independently. <strong>Disconnecting</strong> revokes access and deletes stored
        credentials while keeping local emails. <strong>Deleting local data</strong> permanently erases locally stored
        email records for that account only.
      </p>

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
      )}
      {notice && (
        <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-gray-200 bg-white px-4 py-4 text-xs text-gray-500">
          Loading connected accounts…
        </div>
      ) : accounts.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white px-4 py-4 text-xs text-gray-500">
          No email accounts are currently connected.
        </div>
      ) : (
        <div className="space-y-3">
          {accounts.map((acc) => {
            const badge = statusBadge(acc);
            return (
              <div key={acc.accountId} className="rounded-lg border border-gray-200 bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-gray-900 truncate">{acc.email}</div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      {acc.provider.toUpperCase()}
                      {acc.name && acc.name.toLowerCase() !== acc.email.toLowerCase() ? ` · ${acc.name}` : ''}
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${badge.className}`}>
                    {badge.label}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                  <span>
                    <strong>{acc.emailCount}</strong> local email(s)
                  </span>
                  <span>
                    <strong>{acc.attachmentCount}</strong> attachment record(s)
                  </span>
                  <span>
                    Cache: <strong>{formatBytes(acc.cacheSizeBytes)}</strong>
                  </span>
                  <span>
                    Credentials: <strong>{acc.hasStoredCredentials ? 'Stored in OS vault' : 'Removed'}</strong>
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
                  <button
                    type="button"
                    disabled={acc.isDisconnected && !acc.hasStoredCredentials}
                    onClick={() =>
                      setPending({
                        kind: 'disconnect',
                        account: acc,
                        revokeAtProvider: acc.canRevokeAtProvider,
                      })
                    }
                    className="px-2.5 py-1.5 text-xs font-medium rounded border border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {acc.canRevokeAtProvider ? 'Disconnect & Revoke Access' : 'Disconnect Account'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPending({ kind: 'clearCache', account: acc })}
                    className="px-2.5 py-1.5 text-xs font-medium rounded border border-gray-300 text-gray-700 bg-white hover:bg-gray-100 transition-colors"
                  >
                    Clear Cache
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPending({
                        kind: 'deleteData',
                        account: acc,
                        removeAccountRecord: false,
                      })
                    }
                    className="px-2.5 py-1.5 text-xs font-medium rounded border border-red-200 text-red-700 bg-red-50 hover:bg-red-100 transition-colors"
                  >
                    Delete Local Data
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pending && (
        <ConfirmActionModal
          action={pending}
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={() => void handleConfirm()}
          onChangeRevoke={(v) =>
            setPending((prev) => (prev?.kind === 'disconnect' ? { ...prev, revokeAtProvider: v } : prev))
          }
          onChangeRemoveRecord={(v) =>
            setPending((prev) => (prev?.kind === 'deleteData' ? { ...prev, removeAccountRecord: v } : prev))
          }
        />
      )}
    </section>
  );
}
