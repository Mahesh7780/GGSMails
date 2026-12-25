import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Select } from '@/components/shared/Select';
import { ALL_ACCOUNTS_ID, isUnifiedMode } from '@/stores/accountStore';
import { useBrandingStore } from '@/stores/brandingStore';
import { useShortcutStore } from '@/stores/shortcutStore';
import { useThemeStore } from '@/stores/themeStore';
import { type Account, RECRUITMENT_CATEGORIES, type RecruitmentSearchQuery } from '@/types';

interface GmailTopBarProps {
  accounts: Account[];
  activeAccount: Account | null;
  isUnifiedActive: boolean;
  isSyncing: boolean;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onNavigateHome: () => void;
  onSelectAccount: (accountId: string) => void;
  onAddAccount: () => void;
  onManageAccounts: () => void;
  onSync: () => void;
  onOpenSettings: () => void;
  onOpenRecruitmentDashboard: () => void;
  /** Runs global search across connected accounts (opens All Mail / recruitment-all). */
  onGlobalSearch: (patch: Partial<RecruitmentSearchQuery>) => void;
  /** Filters the currently open mailbox inbox directly when requested. */
  onInboxSearch?: (query: string) => void;
  initialQuery?: string;
}

export function GmailTopBar({
  accounts,
  activeAccount,
  isUnifiedActive,
  isSyncing,
  sidebarCollapsed,
  onToggleSidebar,
  onNavigateHome,
  onSelectAccount,
  onAddAccount,
  onManageAccounts,
  onSync,
  onOpenSettings,
  onOpenRecruitmentDashboard,
  onGlobalSearch,
  onInboxSearch,
  initialQuery = '',
}: GmailTopBarProps) {
  const { t } = useTranslation(['sidebar', 'common', 'recruitment', 'inbox']);
  const appName = useBrandingStore((s) => s.appName);
  const themeScheme = useThemeStore((s) => s.scheme);
  const setThemePreference = useThemeStore((s) => s.setPreference);

  const [queryText, setQueryText] = useState(initialQuery);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  // Advanced search form state
  const [advFrom, setAdvFrom] = useState('');
  const [advTo, setAdvTo] = useState('');
  const [advSubject, setAdvSubject] = useState('');
  const [advCompany, setAdvCompany] = useState('');
  const [advJobRole, setAdvJobRole] = useState('');
  const [advJobId, setAdvJobId] = useState('');
  const [advCategory, setAdvCategory] = useState('');
  const [advAccountId, setAdvAccountId] = useState('');
  const [advReadState, setAdvReadState] = useState<'all' | 'unread' | 'read'>('all');
  const [advStarredOnly, setAdvStarredOnly] = useState(false);
  const [advHasAttachment, setAdvHasAttachment] = useState(false);
  const [advDateFrom, setAdvDateFrom] = useState('');
  const [advDateTo, setAdvDateTo] = useState('');

  const searchWrapRef = useRef<HTMLDivElement>(null);
  const accountWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQueryText(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (!advancedOpen && !accountMenuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (advancedOpen && searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setAdvancedOpen(false);
      }
      if (accountMenuOpen && accountWrapRef.current && !accountWrapRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAdvancedOpen(false);
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [advancedOpen, accountMenuOpen]);

  const submitGlobal = (e?: React.FormEvent) => {
    e?.preventDefault();
    setAdvancedOpen(false);
    const patch: Partial<RecruitmentSearchQuery> = {
      query: queryText.trim() || undefined,
      sender: advFrom.trim() || undefined,
      recipient: advTo.trim() || undefined,
      subject: advSubject.trim() || undefined,
      company: advCompany.trim() || undefined,
      jobRole: advJobRole.trim() || undefined,
      jobId: advJobId.trim() || undefined,
      category: advCategory || undefined,
      accountId: advAccountId || undefined,
      readState: advReadState === 'all' ? undefined : advReadState,
      starredOnly: advStarredOnly || undefined,
      hasAttachment: advHasAttachment || undefined,
      dateFrom: advDateFrom ? Math.floor(new Date(`${advDateFrom}T00:00:00`).getTime() / 1000) : undefined,
      dateTo: advDateTo ? Math.floor(new Date(`${advDateTo}T00:00:00`).getTime() / 1000) + 86399 : undefined,
      offset: 0,
    };
    onGlobalSearch(patch);
  };

  const clearAdvanced = () => {
    setQueryText('');
    setAdvFrom('');
    setAdvTo('');
    setAdvSubject('');
    setAdvCompany('');
    setAdvJobRole('');
    setAdvJobId('');
    setAdvCategory('');
    setAdvAccountId('');
    setAdvReadState('all');
    setAdvStarredOnly(false);
    setAdvHasAttachment(false);
    setAdvDateFrom('');
    setAdvDateTo('');
  };

  const activeEmailLabel = isUnifiedActive
    ? t('sidebar:allAccounts')
    : activeAccount?.email || t('sidebar:noAccountSelected');
  const avatarInitial = isUnifiedActive
    ? 'A'
    : (activeAccount?.name?.trim() || activeAccount?.email || 'G').charAt(0).toUpperCase();

  return (
    <header
      data-gmail-topbar=""
      className="h-16 px-3 flex items-center gap-3 bg-gray-50 border-b border-gray-200 flex-shrink-0 select-none z-30"
    >
      {/* Left: Hamburger + Brand Logo */}
      <div className="flex items-center gap-2 min-w-0 sm:min-w-[13.5rem]">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={t('sidebar:toggleSidebar')}
          aria-pressed={sidebarCollapsed}
          title={t('sidebar:toggleSidebar')}
          className="p-2.5 rounded-full text-gray-600 hover:bg-gray-200/70 transition-colors flex-shrink-0"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <button
          type="button"
          onClick={onNavigateHome}
          className="flex items-center gap-2.5 pr-2 py-1 rounded-lg hover:bg-gray-200/50 transition-colors min-w-0"
        >
          <span className="w-8 h-8 rounded-xl bg-primary-600 text-white flex items-center justify-center shadow-xs flex-shrink-0">
            <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
              />
            </svg>
          </span>
          <span className="text-[19px] font-medium tracking-tight text-gray-800 truncate">
            {appName || t('sidebar:appName')}
          </span>
        </button>
      </div>

      {/* Center: Large Rounded Gmail Search Bar + Advanced Search Popover */}
      <div ref={searchWrapRef} className="relative flex-1 max-w-[45rem]">
        <form
          onSubmit={submitGlobal}
          className="flex items-center h-11 rounded-full bg-gray-100 hover:bg-gray-200/70 focus-within:bg-white focus-within:shadow-md focus-within:ring-1 focus-within:ring-gray-200 px-3 gap-2 transition-all"
        >
          <button
            type="submit"
            aria-label={t('common:actions.search')}
            title={t('common:actions.search')}
            className="p-1.5 rounded-full text-gray-500 hover:bg-gray-200/60 hover:text-gray-800 transition-colors flex-shrink-0"
          >
            <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </button>

          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t('sidebar:searchMail')}
            aria-label={t('sidebar:searchMail')}
            className="flex-1 min-w-0 bg-transparent text-sm text-gray-900 placeholder:text-gray-500 focus:outline-none"
          />

          {queryText && (
            <button
              type="button"
              onClick={() => setQueryText('')}
              aria-label={t('common:actions.clear')}
              title={t('common:actions.clear')}
              className="p-1.5 rounded-full text-gray-500 hover:bg-gray-200/70 hover:text-gray-800 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            aria-expanded={advancedOpen}
            aria-label={t('sidebar:advancedSearch')}
            title={t('sidebar:advancedSearch')}
            className={`p-1.5 rounded-full transition-colors flex-shrink-0 ${
              advancedOpen
                ? 'bg-primary-100 text-primary-700'
                : 'text-gray-500 hover:bg-gray-200/70 hover:text-gray-800'
            }`}
          >
            <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
              />
            </svg>
          </button>
        </form>

        {advancedOpen && (
          <div className="absolute left-0 right-0 top-full mt-1.5 rounded-2xl bg-white border border-gray-200 shadow-xl p-5 z-50 space-y-3 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.from')}</span>
                <input
                  type="text"
                  value={advFrom}
                  onChange={(e) => setAdvFrom(e.target.value)}
                  className="flex-1 min-w-0 border-b border-gray-300 bg-transparent px-1 py-1 text-sm text-gray-900 focus:border-primary-600 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.to')}</span>
                <input
                  type="text"
                  value={advTo}
                  onChange={(e) => setAdvTo(e.target.value)}
                  className="flex-1 min-w-0 border-b border-gray-300 bg-transparent px-1 py-1 text-sm text-gray-900 focus:border-primary-600 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.subject')}</span>
                <input
                  type="text"
                  value={advSubject}
                  onChange={(e) => setAdvSubject(e.target.value)}
                  className="flex-1 min-w-0 border-b border-gray-300 bg-transparent px-1 py-1 text-sm text-gray-900 focus:border-primary-600 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.keywords')}</span>
                <input
                  type="text"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  className="flex-1 min-w-0 border-b border-gray-300 bg-transparent px-1 py-1 text-sm text-gray-900 focus:border-primary-600 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.company')}</span>
                <input
                  type="text"
                  value={advCompany}
                  onChange={(e) => setAdvCompany(e.target.value)}
                  className="flex-1 min-w-0 border-b border-gray-300 bg-transparent px-1 py-1 text-sm text-gray-900 focus:border-primary-600 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.jobRole')}</span>
                <input
                  type="text"
                  value={advJobRole}
                  onChange={(e) => setAdvJobRole(e.target.value)}
                  className="flex-1 min-w-0 border-b border-gray-300 bg-transparent px-1 py-1 text-sm text-gray-900 focus:border-primary-600 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.jobId')}</span>
                <input
                  type="text"
                  value={advJobId}
                  onChange={(e) => setAdvJobId(e.target.value)}
                  className="flex-1 min-w-0 border-b border-gray-300 bg-transparent px-1 py-1 text-sm text-gray-900 focus:border-primary-600 focus:outline-none"
                />
              </label>
              <div className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.category')}</span>
                <div className="flex-1 min-w-0">
                  <Select
                    value={advCategory}
                    options={[
                      { value: '', label: t('recruitment:candidates.allCategories') },
                      ...RECRUITMENT_CATEGORIES.map((c) => ({ value: c, label: c })),
                    ]}
                    onChange={setAdvCategory}
                    ariaLabel={t('sidebar:topBar.category')}
                    size="xs"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.account')}</span>
                <div className="flex-1 min-w-0">
                  <Select
                    value={advAccountId}
                    options={[
                      { value: '', label: t('recruitment:candidates.allAccounts') },
                      ...accounts.map((a) => ({ value: a.id, label: a.email })),
                    ]}
                    onChange={setAdvAccountId}
                    ariaLabel={t('sidebar:topBar.account')}
                    size="xs"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.readState')}</span>
                <div className="flex-1 min-w-0">
                  <Select
                    value={advReadState}
                    options={[
                      { value: 'all', label: t('recruitment:emails.filters.readAll') },
                      { value: 'unread', label: t('recruitment:emails.filters.unreadOnly') },
                      { value: 'read', label: t('recruitment:emails.filters.readOnly') },
                    ]}
                    onChange={(v) => setAdvReadState(v as 'all' | 'unread' | 'read')}
                    ariaLabel={t('sidebar:topBar.readState')}
                    size="xs"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.dateFrom')}</span>
                <input
                  type="date"
                  value={advDateFrom}
                  onChange={(e) => setAdvDateFrom(e.target.value)}
                  className="flex-1 min-w-0 rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-24 text-xs text-gray-500 flex-shrink-0">{t('sidebar:topBar.dateTo')}</span>
                <input
                  type="date"
                  value={advDateTo}
                  onChange={(e) => setAdvDateTo(e.target.value)}
                  className="flex-1 min-w-0 rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={advStarredOnly}
                  onChange={(e) => setAdvStarredOnly(e.target.checked)}
                  className="rounded border-gray-300"
                />
                <span>{t('sidebar:topBar.starredOnly')}</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={advHasAttachment}
                  onChange={(e) => setAdvHasAttachment(e.target.checked)}
                  className="rounded border-gray-300"
                />
                <span>{t('sidebar:topBar.hasAttachment')}</span>
              </label>

              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={clearAdvanced}
                  className="px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  {t('sidebar:topBar.clearFilters')}
                </button>
                {onInboxSearch && queryText.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setAdvancedOpen(false);
                      onInboxSearch(queryText.trim());
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-gray-700 border border-gray-300 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    {t('sidebar:topBar.searchInbox')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => submitGlobal()}
                  className="px-4 py-1.5 text-xs font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700 transition-colors"
                >
                  {t('sidebar:topBar.searchAllMail')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right Utility Icons + Account Switcher */}
      <div className="ml-auto flex items-center gap-1 flex-shrink-0">
        <button
          type="button"
          onClick={onSync}
          disabled={isSyncing}
          title={t('sidebar:accountActions.syncEmails')}
          aria-label={t('sidebar:accountActions.syncEmails')}
          className="p-2 rounded-full text-gray-600 hover:bg-gray-200/70 transition-colors disabled:opacity-50"
        >
          <svg
            className={`w-5 h-5 ${isSyncing ? 'animate-spin text-primary-600' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
        </button>

        <button
          type="button"
          onClick={onOpenRecruitmentDashboard}
          title={t('sidebar:recruitmentHub')}
          aria-label={t('sidebar:recruitmentHub')}
          className="p-2 rounded-full text-gray-600 hover:bg-gray-200/70 transition-colors"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 17.657l.707.707M12 21v-1m-3-7a3 3 0 116 0c0 1.657-1.5 2.5-1.5 4h-3c0-1.5-1.5-2.343-1.5-4z"
            />
          </svg>
        </button>

        <button
          type="button"
          onClick={() => useShortcutStore.getState().setHelpOpen(true)}
          title={t('sidebar:help')}
          aria-label={t('sidebar:help')}
          className="hidden sm:inline-flex p-2 rounded-full text-gray-600 hover:bg-gray-200/70 transition-colors"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        </button>

        <button
          type="button"
          onClick={() => void setThemePreference(themeScheme === 'dark' ? 'light' : 'dark')}
          title={t('sidebar:toggleTheme', { scheme: themeScheme === 'dark' ? 'Light' : 'Dark' })}
          aria-label={t('sidebar:toggleTheme', { scheme: themeScheme === 'dark' ? 'Light' : 'Dark' })}
          className="p-2 rounded-full text-gray-600 hover:bg-gray-200/70 transition-colors"
        >
          {themeScheme === 'dark' ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
              />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
              />
            </svg>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title={t('sidebar:appSettings')}
          aria-label={t('sidebar:appSettings')}
          className="p-2 rounded-full text-gray-600 hover:bg-gray-200/70 transition-colors"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
            />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>

        {/* Account Switcher Pill & Dropdown */}
        <div ref={accountWrapRef} className="relative ml-1">
          <button
            type="button"
            onClick={() => setAccountMenuOpen((v) => !v)}
            title={activeEmailLabel}
            aria-label={t('sidebar:switchAccount')}
            aria-expanded={accountMenuOpen}
            className="flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-full border border-gray-200 bg-white hover:bg-gray-100 transition-colors"
          >
            <span className="hidden lg:inline max-w-[11rem] truncate text-xs font-medium text-gray-700">
              {activeEmailLabel}
            </span>
            <span className="w-7 h-7 rounded-full bg-primary-600 text-white text-xs font-semibold flex items-center justify-center flex-shrink-0">
              {avatarInitial}
            </span>
          </button>

          {accountMenuOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-72 rounded-2xl bg-white border border-gray-200 shadow-xl py-2 z-50 text-sm">
              <div className="px-4 py-2 border-b border-gray-100">
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  {t('sidebar:switchAccount')}
                </div>
              </div>
              <div className="py-1 max-h-64 overflow-y-auto">
                {accounts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectAccount(ALL_ACCOUNTS_ID);
                      setAccountMenuOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2 text-xs flex items-center gap-2.5 hover:bg-gray-100 ${
                      isUnifiedActive ? 'bg-primary-100 font-semibold text-primary-700' : 'text-gray-700'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-full bg-gray-200 text-gray-700 flex items-center justify-center font-semibold flex-shrink-0">
                      ∞
                    </span>
                    <span className="truncate">{t('sidebar:allAccounts')}</span>
                  </button>
                )}
                {accounts.map((acc) => {
                  const selected = !isUnifiedMode(activeAccount?.id ?? null) && activeAccount?.id === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => {
                        onSelectAccount(acc.id);
                        setAccountMenuOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2 text-xs flex items-center gap-2.5 hover:bg-gray-100 ${
                        selected ? 'bg-primary-100 font-semibold text-primary-700' : 'text-gray-700'
                      }`}
                    >
                      <span className="w-6 h-6 rounded-full bg-primary-600 text-white flex items-center justify-center font-semibold flex-shrink-0">
                        {(acc.name?.trim() || acc.email).charAt(0).toUpperCase()}
                      </span>
                      <span className="truncate flex-1">{acc.email}</span>
                    </button>
                  );
                })}
              </div>
              <div className="border-t border-gray-100 pt-1 px-2 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onAddAccount();
                  }}
                  className="w-full text-left px-3 py-2 text-xs rounded-lg text-gray-700 hover:bg-gray-100 flex items-center gap-2"
                >
                  <span>+</span>
                  <span>{t('sidebar:addAccount')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onManageAccounts();
                  }}
                  className="w-full text-left px-3 py-2 text-xs rounded-lg text-gray-700 hover:bg-gray-100"
                >
                  {t('sidebar:manageAccounts')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
