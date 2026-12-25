import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatters } from '@/hooks/useFormatters';
import * as api from '@/lib/api';
import { errorText } from '@/lib/errors';
import { categoryBadgeClass, syncBadgeClass } from '@/lib/recruitmentColors';
import { useLogStore } from '@/stores/logStore';
import { useRecruitmentStore } from '@/stores/recruitmentStore';
import { RecruitmentSearchInput } from './RecruitmentSearchInput';

interface RecruitmentDashboardProps {
  accountId: string | null;
  onOpenCategory: (category: string) => void;
  onOpenCandidate: (candidateId: string) => void;
  onOpenEmail: (accountId: string, emailId: string) => void;
  onOpenAccounts: () => void;
  onSyncAll: () => Promise<void>;
  onSearchSubmit: (query: string) => void;
}

export function RecruitmentDashboard({
  accountId,
  onOpenCategory,
  onOpenCandidate,
  onOpenEmail,
  onOpenAccounts,
  onSyncAll,
  onSearchSubmit,
}: RecruitmentDashboardProps) {
  const { t } = useTranslation(['recruitment', 'common']);
  const fmt = useFormatters();
  const addLog = useLogStore((s) => s.addLog);

  const categoryCards = useRecruitmentStore((s) => s.categoryCards);
  const analytics = useRecruitmentStore((s) => s.analytics);
  const accountHealth = useRecruitmentStore((s) => s.accountHealth);
  const isLoadingCards = useRecruitmentStore((s) => s.isLoadingCards);
  const refreshCategoryCards = useRecruitmentStore((s) => s.refreshCategoryCards);
  const refreshAnalytics = useRecruitmentStore((s) => s.refreshAnalytics);
  const refreshAccountHealth = useRecruitmentStore((s) => s.refreshAccountHealth);

  const [quickSearch, setQuickSearch] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void refreshCategoryCards(accountId);
    void refreshAnalytics(accountId);
    void refreshAccountHealth();
  }, [accountId, refreshCategoryCards, refreshAnalytics, refreshAccountHealth]);

  const handleProcessBacklog = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.processRecruitmentSyncBacklog(accountId);
      addLog('info', 'ai', 'Started recruitment classification and candidate extraction backlog');
      await Promise.all([refreshCategoryCards(accountId), refreshAnalytics(accountId), refreshAccountHealth()]);
    } catch (e) {
      addLog('error', 'ai', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const handleSyncAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onSyncAll();
      await Promise.all([refreshCategoryCards(accountId), refreshAnalytics(accountId), refreshAccountHealth()]);
    } catch (e) {
      addLog('error', 'sync', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const totalEmails = analytics?.totalEmails ?? categoryCards.reduce((sum, c) => sum + c.emailCount, 0);
  const totalCandidates = analytics?.totalCandidates ?? 0;
  const pendingAssessments = analytics?.pendingAssessments ?? 0;
  const upcomingInterviews = analytics?.upcomingInterviews ?? 0;
  const pendingBgv = analytics?.pendingBgv ?? 0;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-white text-gray-900 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">{t('recruitment:dashboard.title')}</h1>
            <p className="text-sm text-gray-500 mt-0.5">{t('recruitment:dashboard.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleProcessBacklog()}
              disabled={busy}
              className="px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 transition-colors"
            >
              {t('recruitment:dashboard.processBacklog')}
            </button>
            <button
              type="button"
              onClick={() => void handleSyncAll()}
              disabled={busy}
              className="px-3 py-2 text-sm font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              {t('recruitment:dashboard.syncAll')}
            </button>
          </div>
        </header>

        {/* Global recruitment search bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit(quickSearch.trim());
          }}
          className="flex gap-2"
        >
          <RecruitmentSearchInput
            value={quickSearch}
            onChange={setQuickSearch}
            onSelectSuggestion={(s) => {
              if (s.kind === 'category') onOpenCategory(s.value);
              else onSearchSubmit(s.value);
            }}
            placeholder={t('recruitment:emails.searchPlaceholder')}
            submitLabel={t('common:actions.search')}
          />
        </form>

        {/* KPI summary cards */}
        <section className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-gray-500">{t('recruitment:dashboard.totalEmails')}</div>
            <div className="text-2xl font-bold text-gray-900 mt-1">{totalEmails}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-gray-500">{t('recruitment:dashboard.uniqueCandidates')}</div>
            <div className="text-2xl font-bold text-primary-700 mt-1">{totalCandidates}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-gray-500">{t('recruitment:dashboard.pendingAssessments')}</div>
            <div className="text-2xl font-bold text-purple-700 mt-1">{pendingAssessments}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-gray-500">{t('recruitment:dashboard.upcomingInterviews')}</div>
            <div className="text-2xl font-bold text-blue-700 mt-1">{upcomingInterviews}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-gray-500">{t('recruitment:dashboard.pendingBgv')}</div>
            <div className="text-2xl font-bold text-amber-700 mt-1">{pendingBgv}</div>
          </div>
        </section>

        {/* Dynamic Category Cards */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:dashboard.categoriesHeading')}
            </h2>
          </div>
          {isLoadingCards && categoryCards.length === 0 ? (
            <div className="text-sm text-gray-500">{t('common:state.loading')}</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {categoryCards.map((card) => (
                <div
                  key={card.category}
                  className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs hover:border-primary-300 transition-colors flex flex-col justify-between min-w-0 overflow-hidden"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenCategory(card.category)}
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${categoryBadgeClass(card.category)}`}
                      >
                        {card.category}
                      </button>
                      <span className="text-xl font-bold text-gray-900">{card.emailCount}</span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-gray-500 mt-2">
                      <span>{t('recruitment:dashboard.candidatesCount', { count: card.candidateCount })}</span>
                      {card.unreadCount > 0 && (
                        <span className="font-medium text-primary-700">
                          {t('recruitment:dashboard.unreadCount', { count: card.unreadCount })}
                        </span>
                      )}
                    </div>
                    {card.latestEmails.length > 0 && (
                      <ul className="mt-3 space-y-1.5 border-t border-gray-100 pt-2.5">
                        {card.latestEmails.slice(0, 3).map((preview) => (
                          <li key={preview.emailId}>
                            <button
                              type="button"
                              onClick={() => onOpenEmail(preview.accountId, preview.emailId)}
                              className="w-full text-left group"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {!preview.isRead && (
                                  <span className="w-2 h-2 rounded-full bg-primary-600 shrink-0" aria-hidden="true" />
                                )}
                                <div
                                  className={`text-xs group-hover:text-primary-700 truncate ${
                                    preview.isRead ? 'font-normal text-gray-600' : 'font-bold text-gray-950'
                                  }`}
                                >
                                  {preview.subject}
                                </div>
                              </div>
                              <div className="text-[11px] text-gray-500 truncate">
                                {preview.candidateName || preview.senderEmail}
                                {preview.companyName ? ` · ${preview.companyName}` : ''}
                                {` · ${preview.accountEmail}`}
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="mt-3 pt-2 border-t border-gray-100 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onOpenCategory(card.category)}
                      className="text-xs font-medium text-primary-700 hover:underline"
                    >
                      {t('recruitment:dashboard.openCategory', { category: card.category })}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Connected Accounts & Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-xl border border-gray-200 bg-white p-4 space-y-3 min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600 truncate">
                {t('recruitment:dashboard.accountsHeading')}
              </h2>
              <button
                type="button"
                onClick={onOpenAccounts}
                className="text-xs font-medium text-primary-700 hover:underline shrink-0"
              >
                {t('recruitment:nav.emailAccounts')}
              </button>
            </div>
            <div className="space-y-2">
              {accountHealth.map((acc) => (
                <div
                  key={acc.accountId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 min-w-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-gray-900 truncate">{acc.email}</div>
                    <div className="text-xs text-gray-500">
                      {t('recruitment:dashboard.emailsCount', { count: acc.totalEmails })} ·{' '}
                      {t('recruitment:dashboard.candidatesCount', { count: acc.candidateCount })}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${syncBadgeClass(acc.syncStatus)}`}
                  >
                    {acc.connectionStatus}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 space-y-3 min-w-0 overflow-hidden">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:dashboard.recentActivityHeading')}
            </h2>
            {!analytics || analytics.recentActivity.length === 0 ? (
              <div className="text-sm text-gray-500 py-4">{t('recruitment:dashboard.noActivity')}</div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {analytics.recentActivity.slice(0, 8).map((act) => (
                  <li key={act.emailId} className="py-2.5 flex items-start justify-between gap-3 min-w-0">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenEmail(act.accountId, act.emailId)}
                        className="w-full text-sm font-medium text-gray-900 hover:text-primary-700 truncate block text-left"
                      >
                        {act.subject}
                      </button>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500 mt-1 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium border shrink-0 ${categoryBadgeClass(act.category)}`}
                        >
                          {act.category}
                        </span>
                        {act.candidateId && act.candidateName && (
                          <button
                            type="button"
                            onClick={() => onOpenCandidate(act.candidateId!)}
                            className="text-primary-700 hover:underline truncate max-w-[12rem]"
                          >
                            {act.candidateName}
                          </button>
                        )}
                        <span className="truncate max-w-[14rem]">{act.accountEmail}</span>
                      </div>
                    </div>
                    <span className="text-xs text-gray-400 whitespace-nowrap shrink-0 mt-0.5">
                      {fmt.dateTime(act.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
