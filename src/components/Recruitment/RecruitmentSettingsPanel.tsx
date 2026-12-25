import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatters } from '@/hooks/useFormatters';
import * as api from '@/lib/api';
import { errorText } from '@/lib/errors';
import { useLogStore } from '@/stores/logStore';
import { useRecruitmentStore } from '@/stores/recruitmentStore';
import type { AuditLogEntry, RecruitmentSettings } from '@/types';

export function RecruitmentSettingsPanel() {
  const { t } = useTranslation(['recruitment', 'common']);
  const fmt = useFormatters();
  const addLog = useLogStore((s) => s.addLog);

  const storedSettings = useRecruitmentStore((s) => s.settings);
  const loadSettings = useRecruitmentStore((s) => s.loadSettings);
  const saveSettings = useRecruitmentStore((s) => s.saveSettings);

  const [form, setForm] = useState<RecruitmentSettings>({
    autoClassifyOnSync: true,
    autoExtractCandidates: true,
    confidenceThreshold: 0.55,
    syncRecruitmentLabelsToGmail: false,
    gmailPubsubTopic: '',
  });
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    void loadSettings();
    api
      .listRecruitmentAuditLogs(25)
      .then(setAuditLogs)
      .catch(() => undefined);
  }, [loadSettings]);

  useEffect(() => {
    if (storedSettings) setForm(storedSettings);
  }, [storedSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveSettings(form);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
      addLog('success', 'system', 'Saved recruitment & Gmail sync settings');
    } catch (err) {
      addLog('error', 'system', errorText(err));
    }
  };

  const handleReclassifyAll = async () => {
    try {
      await api.reclassifyRecruitmentEmails(null, true);
      addLog('info', 'ai', 'Started background recruitment reclassification');
    } catch (err) {
      addLog('error', 'ai', errorText(err));
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-gray-900">{t('recruitment:settings.title')}</h3>
        <p className="text-sm text-gray-500 mt-1">{t('recruitment:settings.subtitle')}</p>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <label className="flex items-center gap-3 text-sm text-gray-800 cursor-pointer">
          <input
            type="checkbox"
            checked={form.autoClassifyOnSync}
            onChange={(e) => setForm({ ...form, autoClassifyOnSync: e.target.checked })}
            className="rounded border-gray-300"
          />
          <span>{t('recruitment:settings.autoClassify')}</span>
        </label>

        <label className="flex items-center gap-3 text-sm text-gray-800 cursor-pointer">
          <input
            type="checkbox"
            checked={form.autoExtractCandidates}
            onChange={(e) => setForm({ ...form, autoExtractCandidates: e.target.checked })}
            className="rounded border-gray-300"
          />
          <span>{t('recruitment:settings.autoExtract')}</span>
        </label>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('recruitment:settings.confidenceThreshold')}
          </label>
          <input
            type="number"
            min={0.1}
            max={0.95}
            step={0.05}
            value={form.confidenceThreshold}
            onChange={(e) => setForm({ ...form, confidenceThreshold: Number(e.target.value) })}
            className="w-32 rounded border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900"
          />
        </div>

        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 space-y-2">
          <label className="flex items-center gap-3 text-sm font-medium text-gray-900 cursor-pointer">
            <input
              type="checkbox"
              checked={form.syncRecruitmentLabelsToGmail}
              onChange={(e) => setForm({ ...form, syncRecruitmentLabelsToGmail: e.target.checked })}
              className="rounded border-gray-300"
            />
            <span>{t('recruitment:settings.syncLabels')}</span>
          </label>
          <p className="text-xs text-gray-500 pl-7">{t('recruitment:settings.syncLabelsHelp')}</p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('recruitment:settings.pubsubTopic')}
          </label>
          <input
            type="text"
            value={form.gmailPubsubTopic}
            onChange={(e) => setForm({ ...form, gmailPubsubTopic: e.target.value })}
            placeholder={t('recruitment:settings.pubsubPlaceholder')}
            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
          />
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700"
          >
            {t('recruitment:settings.save')}
          </button>
          <button
            type="button"
            onClick={() => void handleReclassifyAll()}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
          >
            {t('recruitment:settings.reclassifyAll')}
          </button>
          {savedNotice && (
            <span className="text-xs text-emerald-700 font-medium">{t('recruitment:settings.saved')}</span>
          )}
        </div>
      </form>

      <section className="space-y-2 pt-4 border-t border-gray-200">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          {t('recruitment:settings.auditLogs')}
        </h4>
        <div className="max-h-56 overflow-y-auto rounded border border-gray-200 bg-gray-50 divide-y divide-gray-100 text-xs">
          {auditLogs.map((a) => (
            <div key={a.id} className="px-3 py-2 flex items-center justify-between gap-2">
              <span className="font-medium text-gray-800">
                {a.action} ({a.targetType})
              </span>
              <span className="text-gray-500">{fmt.dateTime(a.createdAt)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
