import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { AddImapAccountModal } from '@/components/AddImapAccountModal';
import { DataLocationLine } from '@/components/DataLocation/DataLocationLine';
import { LanguageSelect } from '@/components/shared/LanguageSelect';
import { useUiLanguage } from '@/i18n';
import * as api from '@/lib/api';
import { errorText } from '@/lib/errors';
import { useAccountStore } from '@/stores/accountStore';
import { useLogStore } from '@/stores/logStore';
import { useOverlay } from '@/stores/overlayStore';
import type { Account, InboxLayout } from '@/types';
import { StepLayout } from './StepLayout';

/**
 * 5-Screen First-Run Onboarding Flow:
 *   1. Welcome (Get Started + Learn About GGSMails + local storage overview)
 *   2. Connect Your Gmail Accounts (official OAuth 2.0 PKCE + multi-account + secondary providers)
 *   3. Import Email History (7d / 30d / 90d / 1y / All / Custom date range + sync progress)
 *   4. AI Classification (initializes local AI recruitment classification & candidate extraction)
 *   5. Dashboard Ready (summary + Open Dashboard)
 */
interface OnboardingWizardProps {
  currentLayout: InboxLayout;
  onChangeLayout: (layout: InboxLayout) => void;
  onComplete: () => Promise<void> | void;
}

type Step = 1 | 2 | 3 | 4 | 5;
type HistoryRange = '7d' | '30d' | '90d' | '365d' | 'all' | 'custom';

function formatDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function rangeToTimestamp(range: HistoryRange, customDate: string): number | null {
  if (range === 'all') return null;
  if (range === 'custom') {
    const parsed = new Date(`${customDate}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? null : Math.floor(parsed.getTime() / 1000);
  }
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : 365;
  d.setDate(d.getDate() - days);
  return Math.floor(d.getTime() / 1000);
}

export function OnboardingWizard({ currentLayout, onChangeLayout, onComplete }: OnboardingWizardProps) {
  useOverlay();
  const { t } = useTranslation(['auth', 'common']);
  const addLog = useLogStore((s) => s.addLog);

  const { accounts, syncProgress, addAccount, registerImapAccount, syncAccount, fetchAccounts } = useAccountStore(
    useShallow((s) => ({
      accounts: s.accounts,
      syncProgress: s.syncProgress,
      addAccount: s.addAccount,
      registerImapAccount: s.registerImapAccount,
      syncAccount: s.syncAccount,
      fetchAccounts: s.fetchAccounts,
    })),
  );

  const [step, setStep] = useState<Step>(1);
  const [learnMoreOpen, setLearnMoreOpen] = useState(false);

  // Step 2: Gmail Connection
  const [oauthReadiness, setOauthReadiness] = useState<api.OAuthReadiness | null>(null);
  const [oauthInFlight, setOauthInFlight] = useState<'gmail' | 'outlook' | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [showOtherProviders, setShowOtherProviders] = useState(false);
  const [showImapModal, setShowImapModal] = useState(false);

  // Step 3: Import Email History
  const [historyRange, setHistoryRange] = useState<HistoryRange>('30d');
  const [customDate, setCustomDate] = useState(() => formatDateInput(new Date()));
  const [importing, setImporting] = useState(false);
  const [importDoneCount, setImportDoneCount] = useState<number | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Step 4: AI Classification & optional appearance tweak
  const [classifying, setClassifying] = useState(false);
  const [classificationDone, setClassificationDone] = useState(false);
  const [classificationError, setClassificationError] = useState<string | null>(null);
  const [showLayoutSettings, setShowLayoutSettings] = useState(false);

  useEffect(() => {
    api
      .getOAuthReadiness()
      .then(setOauthReadiness)
      .catch(() => setOauthReadiness(null));
  }, []);

  const rangeOptions = useMemo(
    () =>
      [
        { id: '7d', label: t('auth:onboarding.flow.range7d') },
        { id: '30d', label: t('auth:onboarding.flow.range30d') },
        { id: '90d', label: t('auth:onboarding.flow.range90d') },
        { id: '365d', label: t('auth:onboarding.flow.range365d') },
        { id: 'all', label: t('auth:onboarding.flow.rangeAll') },
        { id: 'custom', label: t('auth:onboarding.flow.rangeCustom') },
      ] as const,
    [t],
  );

  const selectedRangeLabel = rangeOptions.find((r) => r.id === historyRange)?.label ?? historyRange;

  const startOAuth = async (provider: 'gmail' | 'outlook') => {
    if (oauthInFlight) return;
    setConnectError(null);
    setOauthInFlight(provider);
    try {
      const account = await addAccount(provider, null, { deferSetup: false });
      addLog('success', 'account', `Connected ${account.email}`);
      await fetchAccounts();
    } catch (err) {
      const msg = errorText(err);
      setConnectError(msg);
      addLog('error', 'account', `Failed to connect ${provider}: ${msg}`);
    } finally {
      setOauthInFlight(null);
    }
  };

  const handleImapAdded = async (account: Account) => {
    registerImapAccount(account, { deferSetup: false });
    setShowImapModal(false);
    await fetchAccounts();
  };

  const handleStartImport = async () => {
    setImportError(null);
    if (accounts.length === 0) {
      setImportDoneCount(0);
      setStep(4);
      return;
    }
    setImporting(true);
    try {
      const syncFrom = rangeToTimestamp(historyRange, customDate);
      let totalSynced = 0;
      for (const acc of accounts) {
        await api.updateAccountSyncFrom(acc.id, syncFrom);
        await syncAccount(acc.id);
        totalSynced += 1;
      }
      setImportDoneCount(totalSynced);
      setStep(4);
    } catch (err) {
      const msg = errorText(err);
      setImportError(msg);
      addLog('error', 'sync', `Onboarding import issue: ${msg}`);
    } finally {
      setImporting(false);
    }
  };

  const handleRunClassification = async () => {
    setClassificationError(null);
    setClassifying(true);
    try {
      await api.processRecruitmentSyncBacklog(null);
      setClassificationDone(true);
      setStep(5);
    } catch (err) {
      const msg = errorText(err);
      setClassificationError(msg);
      addLog('error', 'ai', `Classification init failed: ${msg}`);
    } finally {
      setClassifying(false);
    }
  };

  const activeProgress = syncProgress;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-100 p-6">
      <div className="bg-white border border-gray-200 rounded-2xl shadow-xl w-full max-w-2xl flex flex-col max-h-[90vh] overflow-hidden">
        <Header step={step} />

        <div className="flex-1 overflow-y-auto px-8 py-6">
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <h2 className="text-2xl font-semibold text-gray-900">{t('auth:onboarding.flow.welcomeHeading')}</h2>
                <p className="text-sm text-gray-600">{t('auth:onboarding.flow.welcomeSubtitle')}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <FeatureCard
                  title={t('auth:onboarding.flow.feature1Title')}
                  description={t('auth:onboarding.flow.feature1Desc')}
                />
                <FeatureCard
                  title={t('auth:onboarding.flow.feature2Title')}
                  description={t('auth:onboarding.flow.feature2Desc')}
                />
                <FeatureCard
                  title={t('auth:onboarding.flow.feature3Title')}
                  description={t('auth:onboarding.flow.feature3Desc')}
                />
              </div>

              {learnMoreOpen && (
                <div className="rounded-xl border border-primary-200 bg-primary-50 p-4 space-y-2 text-xs text-gray-700">
                  <p>{t('auth:onboarding.flow.learnMoreLocal')}</p>
                  <p>{t('auth:onboarding.flow.learnMoreMulti')}</p>
                  <p>{t('auth:onboarding.flow.learnMoreAi')}</p>
                </div>
              )}

              <DataLocationLine />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setLearnMoreOpen((v) => !v)}
                  className="px-4 py-2 text-sm font-medium rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  {learnMoreOpen ? t('auth:onboarding.flow.hideLearnMore') : t('auth:onboarding.flow.learnMore')}
                </button>
                <button
                  type="button"
                  data-testid="onboarding-get-started"
                  onClick={() => setStep(2)}
                  className="px-6 py-2.5 text-sm font-medium rounded-full bg-primary-600 text-white hover:bg-primary-700 transition-colors"
                >
                  {t('auth:onboarding.flow.getStarted')}
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-1.5">
                <div className="text-sm font-medium text-gray-900">{t('auth:onboarding.flow.gmailExplainTitle')}</div>
                <p className="text-xs text-gray-600">{t('auth:onboarding.flow.gmailExplainBody')}</p>
              </div>

              {oauthReadiness && !oauthReadiness.gmailConfigured && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
                  <div className="font-semibold">{t('auth:onboarding.flow.oauthPendingTitle')}</div>
                  <p>{oauthReadiness.verificationStatusNote}</p>
                </div>
              )}

              <button
                type="button"
                data-testid="onboarding-connect-gmail"
                disabled={oauthInFlight !== null}
                onClick={() => void startOAuth('gmail')}
                className="w-full py-3 px-4 rounded-xl bg-primary-600 text-white font-medium text-sm hover:bg-primary-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                <span>
                  {oauthInFlight === 'gmail'
                    ? t('auth:onboarding.flow.connectingGmail')
                    : t('auth:onboarding.flow.connectGmailBtn')}
                </span>
              </button>

              {accounts.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-1.5">
                  <div className="text-xs font-semibold text-emerald-800">
                    {t('auth:onboarding.flow.connectedAccountsTitle', { count: accounts.length })}
                  </div>
                  <ul className="space-y-1">
                    {accounts.map((acc) => (
                      <li key={acc.id} className="text-xs text-emerald-900 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-600" />
                        <span>{acc.email}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {connectError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {connectError}
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={() => setShowOtherProviders((v) => !v)}
                  className="text-xs text-gray-500 hover:text-gray-800 underline"
                >
                  {t('auth:onboarding.flow.otherProviders')}
                </button>
                {showOtherProviders && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={oauthInFlight !== null}
                      onClick={() => void startOAuth('outlook')}
                      className="px-3 py-2 text-xs font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
                    >
                      {t('auth:onboarding.addAccount.outlookLabel')}
                    </button>
                    <button
                      type="button"
                      disabled={oauthInFlight !== null}
                      onClick={() => setShowImapModal(true)}
                      className="px-3 py-2 text-xs font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
                    >
                      {t('auth:onboarding.addAccount.imapLabel')}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                >
                  {t('common:actions.back')}
                </button>
                <div className="flex items-center gap-3">
                  {accounts.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="text-xs text-gray-500 hover:text-gray-800 underline"
                    >
                      {t('auth:onboarding.addAccount.skipForNow')}
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="onboarding-next-3"
                    disabled={accounts.length === 0}
                    onClick={() => setStep(3)}
                    className="px-6 py-2 text-sm font-medium rounded-full bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-40 transition-colors"
                  >
                    {t('auth:onboarding.layout.continue')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <p className="text-sm text-gray-600">{t('auth:onboarding.flow.historyIntro')}</p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {rangeOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setHistoryRange(opt.id)}
                    className={`p-3 rounded-xl border text-left text-xs font-medium transition-colors ${
                      historyRange === opt.id
                        ? 'border-primary-600 bg-primary-50 text-primary-700'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {historyRange === 'custom' && (
                <div>
                  <input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
                  />
                </div>
              )}

              {importing && (
                <div className="rounded-xl border border-primary-200 bg-primary-50 p-4 space-y-2 text-xs text-primary-800">
                  <div className="font-medium">{t('auth:onboarding.flow.importing')}</div>
                  {activeProgress && activeProgress.total > 0 && (
                    <div>
                      {t('auth:onboarding.flow.importProgress', {
                        current: activeProgress.current,
                        total: activeProgress.total,
                      })}
                    </div>
                  )}
                </div>
              )}

              {importError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">{importError}</div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => setStep(2)}
                  className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                >
                  {t('common:actions.back')}
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => setStep(4)}
                    className="text-xs text-gray-500 hover:text-gray-800 underline"
                  >
                    {t('auth:onboarding.addAccount.skipForNow')}
                  </button>
                  <button
                    type="button"
                    data-testid="onboarding-start-import"
                    disabled={importing}
                    onClick={() => void handleStartImport()}
                    className="px-6 py-2 text-sm font-medium rounded-full bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50 transition-colors"
                  >
                    {t('auth:onboarding.flow.startImport')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <p className="text-sm text-gray-600">{t('auth:onboarding.flow.aiIntro')}</p>

              {classificationDone ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 font-medium">
                  {t('auth:onboarding.flow.aiDone')}
                </div>
              ) : classifying ? (
                <div className="rounded-xl border border-primary-200 bg-primary-50 p-4 text-xs text-primary-800 font-medium">
                  {t('auth:onboarding.flow.aiRunning')}
                </div>
              ) : null}

              {classificationError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {classificationError}
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={() => setShowLayoutSettings((v) => !v)}
                  className="text-xs text-primary-700 hover:underline"
                >
                  {t('auth:onboarding.flow.aiOptionalLocal')}
                </button>
                {showLayoutSettings && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <StepLayout
                      currentLayout={currentLayout}
                      onChangeLayout={onChangeLayout}
                      onBack={() => setShowLayoutSettings(false)}
                      onNext={() => setShowLayoutSettings(false)}
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={classifying}
                  onClick={() => setStep(3)}
                  className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                >
                  {t('common:actions.back')}
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={classifying}
                    onClick={() => setStep(5)}
                    className="text-xs text-gray-500 hover:text-gray-800 underline"
                  >
                    {t('auth:onboarding.addAccount.skipForNow')}
                  </button>
                  <button
                    type="button"
                    data-testid="onboarding-run-ai"
                    disabled={classifying}
                    onClick={() => void handleRunClassification()}
                    className="px-6 py-2 text-sm font-medium rounded-full bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50 transition-colors"
                  >
                    {t('auth:onboarding.flow.aiRunBtn')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6 text-center py-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-primary-100 text-primary-700 flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div className="space-y-1.5">
                <h2 className="text-2xl font-semibold text-gray-900">{t('auth:onboarding.flow.readyHeading')}</h2>
                <p className="text-sm text-gray-600">{t('auth:onboarding.flow.readySubtitle')}</p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs text-gray-700 max-w-md mx-auto space-y-1.5 text-left">
                <div>{t('auth:onboarding.flow.summaryAccounts', { count: accounts.length })}</div>
                <div>{t('auth:onboarding.flow.summaryRange', { range: selectedRangeLabel })}</div>
                {importDoneCount !== null && (
                  <div>{t('auth:onboarding.flow.importDone', { count: importDoneCount })}</div>
                )}
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                >
                  {t('common:actions.back')}
                </button>
                <button
                  type="button"
                  data-testid="onboarding-open-dashboard"
                  onClick={() => void onComplete()}
                  className="px-7 py-2.5 text-sm font-medium rounded-full bg-primary-600 text-white hover:bg-primary-700 transition-colors"
                >
                  {t('auth:onboarding.flow.openDashboard')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {showImapModal && (
        <AddImapAccountModal onSuccess={(acc) => void handleImapAdded(acc)} onCancel={() => setShowImapModal(false)} />
      )}
    </div>
  );
}

function FeatureCard({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 space-y-1">
      <div className="text-xs font-semibold text-gray-900">{title}</div>
      <div className="text-xs text-gray-600 leading-relaxed">{description}</div>
    </div>
  );
}

function Header({ step }: { step: Step }) {
  const { t } = useTranslation(['auth']);
  const titles: Record<Step, string> = {
    1: t('auth:onboarding.flow.step1Title'),
    2: t('auth:onboarding.flow.step2Title'),
    3: t('auth:onboarding.flow.step3Title'),
    4: t('auth:onboarding.flow.step4Title'),
    5: t('auth:onboarding.flow.step5Title'),
  };
  const steps: Step[] = [1, 2, 3, 4, 5];
  return (
    <div className="px-8 py-5 border-b border-gray-200 flex items-center justify-between gap-4">
      <div>
        <div className="text-xs uppercase tracking-wider text-gray-500">
          {t('auth:onboarding.wizard.stepOf', { current: step, total: 5 })}
        </div>
        <h1 className="text-lg font-semibold text-gray-900 mt-0.5">{titles[step]}</h1>
      </div>
      <div className="flex items-center gap-4">
        <LanguagePicker />
        <div className="flex items-center gap-1.5">
          {steps.map((n) => (
            <div key={n} className={`h-1.5 w-5 rounded-full ${n <= step ? 'bg-primary-600' : 'bg-gray-200'}`} />
          ))}
        </div>
      </div>
    </div>
  );
}

function LanguagePicker() {
  const { t } = useTranslation(['common']);
  const { language, setLanguage } = useUiLanguage();
  return (
    <LanguageSelect
      ariaLabel={t('common:language.selectLabel')}
      value={language}
      onChange={(next) => void setLanguage(next)}
      size="xs"
    />
  );
}
