import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatters } from '@/hooks/useFormatters';
import { categoryBadgeClass } from '@/lib/recruitmentColors';
import { useRecruitmentStore } from '@/stores/recruitmentStore';

interface RecruitmentAnalyticsViewProps {
  accountId: string | null;
  onOpenCandidate: (candidateId: string) => void;
  onOpenEmail: (accountId: string, emailId: string) => void;
}

export function RecruitmentAnalyticsView({ accountId, onOpenCandidate, onOpenEmail }: RecruitmentAnalyticsViewProps) {
  const { t } = useTranslation(['recruitment', 'common']);
  const fmt = useFormatters();

  const analytics = useRecruitmentStore((s) => s.analytics);
  const isLoading = useRecruitmentStore((s) => s.isLoadingAnalytics);
  const refreshAnalytics = useRecruitmentStore((s) => s.refreshAnalytics);

  useEffect(() => {
    void refreshAnalytics(accountId);
  }, [accountId, refreshAnalytics]);

  if (isLoading && !analytics) {
    return <div className="flex-1 p-6 bg-white text-sm text-gray-500">{t('common:state.loading')}</div>;
  }

  if (!analytics) return null;

  const maxCategory = Math.max(1, ...analytics.byCategory.map((c) => c.emailCount));
  const maxStage = Math.max(1, ...analytics.byStage.map((s) => s.count));
  const maxCompany = Math.max(1, ...analytics.byCompany.map((c) => c.count));
  const maxDaily = Math.max(1, ...analytics.dailyVolume.map((d) => d.count));

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-white text-gray-900 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl font-semibold text-gray-900">{t('recruitment:analytics.title')}</h1>
          <p className="text-sm text-gray-500">{t('recruitment:analytics.subtitle')}</p>
        </header>

        {/* Top KPIs */}
        <section className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="text-xs text-gray-500">{t('recruitment:dashboard.totalEmails')}</div>
            <div className="text-2xl font-bold mt-1">{analytics.totalEmails}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="text-xs text-gray-500">{t('recruitment:dashboard.uniqueCandidates')}</div>
            <div className="text-2xl font-bold text-primary-700 mt-1">{analytics.totalCandidates}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="text-xs text-gray-500">{t('recruitment:dashboard.pendingAssessments')}</div>
            <div className="text-2xl font-bold text-purple-700 mt-1">{analytics.pendingAssessments}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="text-xs text-gray-500">{t('recruitment:dashboard.upcomingInterviews')}</div>
            <div className="text-2xl font-bold text-blue-700 mt-1">{analytics.upcomingInterviews}</div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="text-xs text-gray-500">{t('recruitment:dashboard.pendingBgv')}</div>
            <div className="text-2xl font-bold text-amber-700 mt-1">{analytics.pendingBgv}</div>
          </div>
        </section>

        {/* Charts grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:analytics.byCategory')}
            </h2>
            <div className="space-y-2.5">
              {analytics.byCategory.map((cat) => (
                <div key={cat.category} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-gray-800">{cat.category}</span>
                    <span className="text-gray-500">
                      {cat.emailCount} · {t('recruitment:dashboard.candidatesCount', { count: cat.candidateCount })}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full bg-primary-600 rounded-full"
                      style={{ width: `${Math.round((cat.emailCount / maxCategory) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:analytics.byStage')}
            </h2>
            <div className="space-y-2.5">
              {analytics.byStage.map((st) => (
                <div key={st.name} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-gray-800">{st.name}</span>
                    <span className="text-gray-500">{st.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${Math.round((st.count / maxStage) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3 min-w-0 overflow-hidden">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:analytics.byAccount')}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500 uppercase">
                    <th className="py-2">{t('recruitment:candidates.columns.account')}</th>
                    <th className="py-2 text-right">{t('recruitment:accounts.emails')}</th>
                    <th className="py-2 text-right">{t('recruitment:accounts.unread')}</th>
                    <th className="py-2 text-right">{t('recruitment:accounts.candidates')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {analytics.byAccount.map((a) => (
                    <tr key={a.accountId}>
                      <td className="py-2 font-medium text-gray-800">{a.accountEmail}</td>
                      <td className="py-2 text-right">{a.emailCount}</td>
                      <td className="py-2 text-right">{a.unreadCount}</td>
                      <td className="py-2 text-right">{a.candidateCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:analytics.byCompany')}
            </h2>
            <div className="space-y-2">
              {analytics.byCompany.map((comp) => (
                <div key={comp.name} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-gray-800">{comp.name}</span>
                    <span className="text-gray-500">{comp.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full"
                      style={{ width: `${Math.round((comp.count / maxCompany) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Daily & Weekly volume */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:analytics.dailyVolume')}
            </h2>
            <div className="flex items-end gap-1 h-28 pt-2">
              {analytics.dailyVolume.map((b) => (
                <div
                  key={b.bucket}
                  className="flex-1 flex flex-col items-center gap-1"
                  title={`${b.bucket}: ${b.count}`}
                >
                  <div
                    className="w-full bg-primary-600 rounded-t"
                    style={{ height: `${Math.max(4, Math.round((b.count / maxDaily) * 96))}px` }}
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3 min-w-0 overflow-hidden">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
              {t('recruitment:analytics.weeklyVolume')}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <tbody className="divide-y divide-gray-100">
                  {analytics.weeklyVolume.map((w) => (
                    <tr key={w.bucket}>
                      <td className="py-1.5 font-medium text-gray-700">{w.bucket}</td>
                      <td className="py-1.5 text-right text-gray-900 font-semibold">{w.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Recent Activity */}
        <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-3 min-w-0 overflow-hidden">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-600">
            {t('recruitment:analytics.recentActivity')}
          </h2>
          <ul className="divide-y divide-gray-100">
            {analytics.recentActivity.map((act) => (
              <li key={act.emailId} className="py-2.5 flex items-start justify-between gap-3 text-sm min-w-0">
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onOpenEmail(act.accountId, act.emailId)}
                    className="w-full font-medium text-gray-900 hover:text-primary-700 truncate block text-left"
                  >
                    {act.subject}
                  </button>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500 mt-1 min-w-0">
                    <span className={`px-1.5 py-0.5 rounded border shrink-0 ${categoryBadgeClass(act.category)}`}>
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
        </section>
      </div>
    </div>
  );
}
