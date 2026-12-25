import { open as openExternal } from '@tauri-apps/plugin-shell';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClockIcon, ScheduledSendIcon, SentIcon } from '@/components/common/MailIcons';
import type { Folder, MailboxView } from '@/lib/api';
import { accountColorSwatchClass } from '@/lib/colors';
import { isEmailDrag, planEmailDrop, readEmailDragPayload } from '@/lib/emailDrag';
import { errorText } from '@/lib/errors';
import type { FeedbackType } from '@/lib/feedback';
import { folderLabel } from '@/lib/folderDisplay';
import { type SidebarDensity, sidebarDensityClasses } from '@/lib/sidebarDensity';
import { ALL_ACCOUNTS_ID } from '@/stores/accountStore';
import { useAiStore } from '@/stores/aiStore';
import { selectSuggestionCount, useAttachmentStore } from '@/stores/attachmentStore';
import { useEmailStore } from '@/stores/emailStore';
import { useFolderStore } from '@/stores/folderStore';
import { useLensStore } from '@/stores/lensStore';
import { useLogStore } from '@/stores/logStore';
import { useMemoryStore } from '@/stores/memoryStore';
import { useOverlay } from '@/stores/overlayStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useUpdateStore } from '@/stores/updateStore';
import type { Account, ActiveFilter, SmartFilter } from '@/types';
import { SmartFilters } from './SmartFilters';
import { VersionLabel } from './VersionLabel';

function CollapseChevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`w-3 h-3 transition-transform ${open ? 'rotate-0' : '-rotate-90'}`}
      fill="currentColor"
      viewBox="0 0 20 20"
    >
      <path
        fillRule="evenodd"
        d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export type ViewMode =
  | 'inbox'
  | 'attachments'
  | 'contacts'
  | 'drafts'
  | 'sent'
  | 'spam'
  | 'deleted'
  | 'starred'
  | 'snoozed'
  | 'scheduled'
  | 'archive'
  | 'calendar'
  | 'chat'
  | 'tasks'
  | 'memory'
  | 'lenses'
  | 'skills'
  | 'documents'
  | 'tagboard'
  | 'dashboard'
  | 'recruitment-dashboard'
  | 'recruitment-all'
  | 'recruitment-candidates'
  | 'recruitment-candidate-profile'
  | 'recruitment-assessments'
  | 'recruitment-interviews'
  | 'recruitment-screening'
  | 'recruitment-acknowledgement'
  | 'recruitment-bgv'
  | 'recruitment-rejections'
  | 'recruitment-offers'
  | 'recruitment-application-received'
  | 'recruitment-other'
  | 'recruitment-accounts'
  | 'recruitment-analytics'
  | `folder:${string}`;

interface SidebarProps {
  /** Vertical spacing of the scrolling list (Settings → Appearance). */
  sidebarDensity: SidebarDensity;
  accounts: Account[];
  activeAccount: Account | null;
  /** True when the unified "All accounts" pseudo-entry is selected. */
  isUnifiedActive: boolean;
  onSelectAccount: (accountId: string) => void;
  onAddAccount: () => void;
  onMoveAccountUp: (accountId: string) => void;
  onMoveAccountDown: (accountId: string) => void;
  onToggleAccountEnabled: (accountId: string, enabled: boolean) => void;
  onOpenAccountSettings: (accountId: string) => void;
  onSync: () => void;
  onOpenSearch: () => void;
  onCompose: () => void;
  onGiveFeedback?: (type: FeedbackType) => void;
  onOpenAppSettings: () => void;
  isSyncing: boolean;
  viewMode: ViewMode;
  onSetViewMode: (mode: ViewMode) => void;

  /** Open the full-page chat view. */
  onOpenChatView: () => void;
  smartFilters: SmartFilter[];
  activeFilter: ActiveFilter | null;
  isLoadingFilters: boolean;
  onToggleFilter: (filter: ActiveFilter) => void;
  onAppendFilter: (filter: ActiveFilter) => void;
  onClearFilter: () => void;
  onPinFilter: (filter: ActiveFilter) => void;
  onUnpinFilter: (filter: ActiveFilter) => void;
  onRemoveFilter: (filter: ActiveFilter) => void;
  onRefreshFilters: () => void;
  isFilterPinned: (filter: ActiveFilter) => boolean;
  tasksEnabled: boolean;
  memoriesEnabled: boolean;
  lensesEnabled: boolean;
  /** Skills switch (Settings → Skills); shows the Skills view entry. */
  skillsEnabled: boolean;
  /** Experimental shared-documents switch (Settings → Shared documents). */
  sharedDocsEnabled: boolean;
  /** Show the Calendar entry (any enabled account: an IMAP account without a
   *  feed gets the panel's setup prompt). */
  calendarEntry: boolean;
  /** The calendar is on screen — docked panel or full view. */
  calendarActive: boolean;
  /** Opens the right-docked calendar agenda (the calendar's default surface). */
  onOpenCalendarPanel: () => void;
  onSelectLens: (lensId: string) => void;
  /** Opens Settings on the Recruitment tab. */
  onOpenRecruitmentSettings?: () => void;
  /** Shows legacy/advanced EmailOps views (Tag Board, Snoozed, Contacts, Smart Filters, AI Chat/Lenses). Defaults true when omitted. */
  advancedViews?: boolean;
  /** Gmail-style collapsed icon rail mode. */
  collapsed?: boolean;
  /** Unread badge count displayed on Inbox. */
  unreadCount?: number;
  /** Highlights Important entry when active. */
  importantActive?: boolean;
  onOpenImportant?: () => void;
  onOpenAllMail?: () => void;
  /** Width in pixels (resizable layout). Omitted: the original fixed width. */
  width?: number;
}

export function Sidebar({
  sidebarDensity,
  accounts,
  activeAccount,
  isUnifiedActive,
  onSelectAccount,
  onAddAccount,
  onMoveAccountUp,
  onMoveAccountDown,
  onToggleAccountEnabled,
  onOpenAccountSettings,
  onSync: _onSync,
  onOpenSearch: _onOpenSearch,
  onCompose,
  onGiveFeedback: _onGiveFeedback,
  onOpenAppSettings,
  isSyncing,
  viewMode,
  onSetViewMode,
  onOpenChatView,
  smartFilters,
  activeFilter,
  isLoadingFilters,
  onToggleFilter,
  onAppendFilter,
  onClearFilter,
  onPinFilter,
  onUnpinFilter,
  onRemoveFilter,
  onRefreshFilters,
  isFilterPinned,
  tasksEnabled,
  memoriesEnabled,
  lensesEnabled,
  skillsEnabled,
  sharedDocsEnabled,
  calendarEntry,
  calendarActive,
  onOpenCalendarPanel,
  onSelectLens,
  onOpenRecruitmentSettings,
  advancedViews = true,
  collapsed = false,
  unreadCount = 0,
  importantActive = false,
  onOpenImportant,
  onOpenAllMail,
  width,
}: SidebarProps) {
  const { counts } = useMemoryStore();
  const tasksBadge = counts.totalOpen + counts.awaitingThem;
  const attachmentSuggestionCount = useAttachmentStore(selectSuggestionCount);
  // Master AI switch — when disabled, hide Chat / Tasks / Memory entries entirely.
  // Tasks and Memory are *also* gated on their per-feature experimental flags;
  // both must be on for the entry to appear. Dashboard stays visible (it shows
  // general account stats, not AI output).
  const { enabled: aiEnabled } = useAiStore();
  // Lenses sub-list under the "Lenses" entry. We load the list once when AI is
  // enabled so the sidebar shows them even before the user opens the Lenses view.
  const { lenses, activeLensId, initialize: initializeLenses, setCreateChooserOpen: openCreateLens } = useLensStore();

  const { t } = useTranslation(['common', 'sidebar', 'chat', 'tagboard', 'attachments', 'recruitment']);
  const d = sidebarDensityClasses(sidebarDensity);
  const [recruitmentOpen, setRecruitmentOpen] = useState(true);
  const [accountsOpen, setAccountsOpen] = useState(true);
  const [aiFeaturesOpen, setAiFeaturesOpen] = useState(true);
  const [otherViewsOpen, setOtherViewsOpen] = useState(false);
  const [foldersOpen, setFoldersOpen] = useState(true);
  const [lensesListOpen, setLensesListOpen] = useState(true);

  useEffect(() => {
    if (!aiEnabled || !lensesEnabled) return;
    void initializeLenses();
  }, [aiEnabled, lensesEnabled, initializeLenses]);

  // Custom IMAP folders of the selected account. Account-specific by design,
  // so the unified view clears the list (fetchFolders(null)).
  const { folders, fetchFolders, createFolder, renameFolder, deleteFolder } = useFolderStore();
  const folderAccountId = activeAccount?.id ?? null;
  useEffect(() => {
    void fetchFolders(folderAccountId);
  }, [folderAccountId, fetchFolders]);
  // Re-fetch when a sync finishes — that's when new folders appear.
  const wasSyncing = useRef(isSyncing);
  useEffect(() => {
    if (wasSyncing.current && !isSyncing) {
      void fetchFolders(folderAccountId);
    }
    wasSyncing.current = isSyncing;
  }, [isSyncing, folderAccountId, fetchFolders]);

  // Folder management + drag-and-drop move targets (IMAP accounts only).
  const isImapAccount = activeAccount?.provider === 'imap';
  const { addLog } = useLogStore();
  // Persistent new-release link in the footer — unlike the update toast it
  // stays until the user actually upgrades (store self-heals post-upgrade).
  const availableUpdate = useUpdateStore((s) => s.available);
  const moveEmail = useEmailStore((s) => s.moveEmail);
  const moveEmailsToMailbox = useEmailStore((s) => s.moveEmailsToMailbox);
  const clearSelection = useSelectionStore((s) => s.clear);
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<Folder | null>(null);
  useOverlay(confirmDeleteFolder !== null);
  const [folderBusy, setFolderBusy] = useState(false);
  /** Folder id (or 'inbox') currently hovered by an email drag. */
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  const submitCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!name || !activeAccount || folderBusy) return;
    setFolderBusy(true);
    try {
      await createFolder(activeAccount.id, name);
      setAddingFolder(false);
      setNewFolderName('');
    } catch (e) {
      addLog('error', 'sync', errorText(e));
    } finally {
      setFolderBusy(false);
    }
  };

  const submitRenameFolder = async (folder: Folder) => {
    const name = editingName.trim();
    if (!activeAccount || folderBusy) return;
    if (!name || name === folderLabel(folder.displayName, folder.delimiter)) {
      setEditingFolderId(null);
      return;
    }
    setFolderBusy(true);
    try {
      const renamed = await renameFolder(activeAccount.id, folder.id, name);
      // Follow the rename when the user is looking at this folder.
      if (viewMode === `folder:${folder.serverPath}`) {
        onSetViewMode(`folder:${renamed.serverPath}`);
      }
      setEditingFolderId(null);
    } catch (e) {
      addLog('error', 'sync', errorText(e));
    } finally {
      setFolderBusy(false);
    }
  };

  const submitDeleteFolder = async () => {
    if (!confirmDeleteFolder || !activeAccount || folderBusy) return;
    setFolderBusy(true);
    try {
      await deleteFolder(activeAccount.id, confirmDeleteFolder.id);
      if (viewMode === `folder:${confirmDeleteFolder.serverPath}`) {
        onSetViewMode('inbox');
      }
      setConfirmDeleteFolder(null);
    } catch (e) {
      addLog('error', 'sync', errorText(e));
    } finally {
      setFolderBusy(false);
    }
  };

  /** dragover must preventDefault to become a legal drop target. */
  const handleEmailDragOver = (targetKey: string) => (e: React.DragEvent) => {
    if (!isImapAccount || !isEmailDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverTarget(targetKey);
  };

  const handleEmailDrop = (targetLabel: string, targetMailbox: MailboxView) => async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverTarget(null);
    if (!activeAccount || !isImapAccount) return;
    const plan = planEmailDrop(readEmailDragPayload(e.dataTransfer), activeAccount.id, targetMailbox);
    if (plan.kind === 'ignore') return;
    if (plan.kind === 'bulk') {
      // Several checked emails dragged together: the bulk move takes them out
      // of the list, reports partial failures itself (log + toast) and puts
      // the failed rows back. The selection leaves with the rows, as it does
      // for the bulk toolbar's Move.
      clearSelection();
      await moveEmailsToMailbox(activeAccount.id, plan.emailIds, targetMailbox);
      return;
    }
    try {
      await moveEmail(activeAccount.id, plan.emailId, targetMailbox);
      addLog('success', 'sync', t('sidebar:folderActions.movedTo', { name: targetLabel }));
    } catch (err) {
      addLog('error', 'sync', errorText(err));
    }
  };

  const clearDragOver = (targetKey: string) => () => {
    setDragOverTarget((current) => (current === targetKey ? null : current));
  };

  return (
    <aside
      data-collapsed={collapsed ? 'true' : 'false'}
      className={`theme-chrome ${collapsed ? 'w-[72px]' : width === undefined ? 'w-60' : ''} bg-gray-50 text-gray-900 flex flex-col min-h-0 transition-[width] duration-150 select-none`}
      style={collapsed || width === undefined ? undefined : { width }}
    >
      {/* Gmail Compose CTA */}
      <div className={collapsed ? 'px-2 pt-3 pb-2 flex justify-center' : 'px-3 pt-3 pb-2'}>
        <button
          type="button"
          onClick={onCompose}
          title={t('sidebar:compose')}
          aria-label={t('sidebar:compose')}
          className={
            collapsed
              ? 'w-12 h-12 flex items-center justify-center bg-primary-100 hover:bg-primary-200 text-primary-900 rounded-2xl shadow-xs hover:shadow transition-all'
              : 'inline-flex items-center gap-3 px-5 py-3.5 text-sm font-medium bg-primary-100 hover:bg-primary-200 text-primary-900 rounded-2xl shadow-xs hover:shadow transition-all'
          }
        >
          <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
            />
          </svg>
          {!collapsed && <span>{t('sidebar:compose')}</span>}
        </button>
      </div>

      <nav
        data-testid="sidebar-nav"
        data-density={sidebarDensity}
        className={`flex-1 min-h-0 ${collapsed ? 'px-2 py-2 space-y-2' : d.nav} overflow-y-auto`}
      >
        {/* Primary Gmail Folders */}
        <section>
          <ul className={d.list}>
            <li>
              <button
                type="button"
                onClick={() => onSetViewMode('inbox')}
                onDragOver={handleEmailDragOver('inbox')}
                onDragLeave={clearDragOver('inbox')}
                onDrop={handleEmailDrop(t('sidebar:inbox'), 'inbox')}
                title={t('sidebar:inbox')}
                className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                  viewMode === 'inbox'
                    ? 'bg-primary-100 text-primary-900 font-semibold'
                    : 'text-gray-700 hover:bg-gray-200/60'
                } ${dragOverTarget === 'inbox' ? 'ring-1 ring-blue-400 bg-gray-100' : ''}`}
              >
                <svg className="w-4.5 h-4.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
                  />
                </svg>
                {!collapsed && <span className="flex-1 truncate">{t('sidebar:inbox')}</span>}
                {!collapsed && unreadCount > 0 && (
                  <span className="text-xs font-semibold tabular-nums">{unreadCount}</span>
                )}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onSetViewMode('starred')}
                title={t('sidebar:starred')}
                className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                  viewMode === 'starred'
                    ? 'bg-primary-100 text-primary-900 font-semibold'
                    : 'text-gray-700 hover:bg-gray-200/60'
                }`}
              >
                <svg className="w-4.5 h-4.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M11.48 3.5a.56.56 0 011.04 0l2.13 5.11a.56.56 0 00.47.35l5.52.44c.5.04.7.66.32.99l-4.2 3.6a.56.56 0 00-.18.56l1.28 5.38a.56.56 0 01-.84.61l-4.73-2.89a.56.56 0 00-.58 0l-4.73 2.89a.56.56 0 01-.84-.61l1.28-5.38a.56.56 0 00-.18-.56l-4.2-3.6a.56.56 0 01.32-.99l5.52-.44a.56.56 0 00.47-.35l2.13-5.11z"
                  />
                </svg>
                {!collapsed && <span className="truncate">{t('sidebar:starred')}</span>}
              </button>
            </li>
            <li>
              <button
                type="button"
                data-testid="sidebar-snoozed"
                onClick={() => onSetViewMode('snoozed')}
                title={t('sidebar:snoozed')}
                className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                  viewMode === 'snoozed'
                    ? 'bg-primary-100 text-primary-900 font-semibold'
                    : 'text-gray-700 hover:bg-gray-200/60'
                }`}
              >
                <ClockIcon className="w-4.5 h-4.5 flex-shrink-0" />
                {!collapsed && <span className="truncate">{t('sidebar:snoozed')}</span>}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onSetViewMode('sent')}
                title={t('sidebar:sent')}
                className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                  viewMode === 'sent'
                    ? 'bg-primary-100 text-primary-900 font-semibold'
                    : 'text-gray-700 hover:bg-gray-200/60'
                }`}
              >
                <SentIcon className="w-4.5 h-4.5 flex-shrink-0" />
                {!collapsed && <span className="truncate">{t('sidebar:sent')}</span>}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onSetViewMode('drafts')}
                title={t('sidebar:drafts')}
                className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                  viewMode === 'drafts'
                    ? 'bg-primary-100 text-primary-900 font-semibold'
                    : 'text-gray-700 hover:bg-gray-200/60'
                }`}
              >
                <svg className="w-4.5 h-4.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                  />
                </svg>
                {!collapsed && <span className="truncate">{t('sidebar:drafts')}</span>}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => (onOpenImportant ? onOpenImportant() : onSetViewMode('recruitment-all'))}
                title={t('sidebar:important')}
                className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                  importantActive
                    ? 'bg-primary-100 text-primary-900 font-semibold'
                    : 'text-gray-700 hover:bg-gray-200/60'
                }`}
              >
                <svg className="w-4.5 h-4.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
                  />
                </svg>
                {!collapsed && <span className="truncate">{t('sidebar:important')}</span>}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => (onOpenAllMail ? onOpenAllMail() : onSetViewMode('recruitment-all'))}
                title={t('sidebar:allMail')}
                className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                  viewMode === 'recruitment-all' && !importantActive
                    ? 'bg-primary-100 text-primary-900 font-semibold'
                    : 'text-gray-700 hover:bg-gray-200/60'
                }`}
              >
                <svg className="w-4.5 h-4.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                  />
                </svg>
                {!collapsed && <span className="truncate">{t('sidebar:allMail')}</span>}
              </button>
            </li>

            {/* More expandable secondary folders */}
            <li>
              <button
                type="button"
                onClick={() => setOtherViewsOpen((v) => !v)}
                title={otherViewsOpen ? t('sidebar:less') : t('sidebar:more')}
                className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 text-gray-700 hover:bg-gray-200/60`}
              >
                <CollapseChevron open={otherViewsOpen} />
                {!collapsed && (
                  <span className="truncate">{otherViewsOpen ? t('sidebar:less') : t('sidebar:more')}</span>
                )}
              </button>
              {otherViewsOpen && (
                <ul className={`${d.list} mt-0.5`}>
                  <li>
                    <button
                      type="button"
                      onClick={() => onSetViewMode('spam')}
                      title={t('sidebar:spam')}
                      className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                        viewMode === 'spam'
                          ? 'bg-primary-100 text-primary-900 font-semibold'
                          : 'text-gray-700 hover:bg-gray-200/60'
                      }`}
                    >
                      <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                        />
                      </svg>
                      {!collapsed && <span className="truncate">{t('sidebar:spam')}</span>}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onSetViewMode('deleted')}
                      title={t('sidebar:deleted')}
                      className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                        viewMode === 'deleted'
                          ? 'bg-primary-100 text-primary-900 font-semibold'
                          : 'text-gray-700 hover:bg-gray-200/60'
                      }`}
                    >
                      <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M8 7V4a1 1 0 011-1h6a1 1 0 011 1v3"
                        />
                      </svg>
                      {!collapsed && <span className="truncate">{t('sidebar:deleted')}</span>}
                    </button>
                  </li>
                  {(isUnifiedActive || activeAccount?.provider !== 'imap') && (
                    <li>
                      <button
                        type="button"
                        onClick={() => onSetViewMode('archive')}
                        title={t('sidebar:archive')}
                        className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                          viewMode === 'archive'
                            ? 'bg-primary-100 text-primary-900 font-semibold'
                            : 'text-gray-700 hover:bg-gray-200/60'
                        }`}
                      >
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"
                          />
                        </svg>
                        {!collapsed && <span className="truncate">{t('sidebar:archive')}</span>}
                      </button>
                    </li>
                  )}
                  <li>
                    <button
                      type="button"
                      data-testid="sidebar-scheduled"
                      onClick={() => onSetViewMode('scheduled')}
                      title={t('sidebar:scheduled')}
                      className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                        viewMode === 'scheduled'
                          ? 'bg-primary-100 text-primary-900 font-semibold'
                          : 'text-gray-700 hover:bg-gray-200/60'
                      }`}
                    >
                      <ScheduledSendIcon className="w-4 h-4 flex-shrink-0" />
                      {!collapsed && <span className="truncate">{t('sidebar:scheduled')}</span>}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onSetViewMode('attachments')}
                      title={t('sidebar:attachments')}
                      className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                        viewMode === 'attachments'
                          ? 'bg-primary-100 text-primary-900 font-semibold'
                          : 'text-gray-700 hover:bg-gray-200/60'
                      }`}
                    >
                      <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
                        />
                      </svg>
                      {!collapsed && <span className="flex-1 truncate">{t('sidebar:attachments')}</span>}
                      {!collapsed && attachmentSuggestionCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500 text-white">
                          {attachmentSuggestionCount}
                        </span>
                      )}
                    </button>
                  </li>
                  {advancedViews && aiEnabled && (
                    <li>
                      <button
                        type="button"
                        onClick={() => onSetViewMode('tagboard')}
                        title={t('tagboard:title')}
                        className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                          viewMode === 'tagboard'
                            ? 'bg-primary-100 text-primary-900 font-semibold'
                            : 'text-gray-700 hover:bg-gray-200/60'
                        }`}
                      >
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M4 5a1 1 0 011-1h4a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v8a1 1 0 01-1 1h-4a1 1 0 01-1-1V5z"
                          />
                        </svg>
                        {!collapsed && <span className="truncate">{t('tagboard:title')}</span>}
                      </button>
                    </li>
                  )}
                  {advancedViews && (
                    <li>
                      <button
                        type="button"
                        onClick={() => onSetViewMode('contacts')}
                        title={t('sidebar:contacts')}
                        className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                          viewMode === 'contacts'
                            ? 'bg-primary-100 text-primary-900 font-semibold'
                            : 'text-gray-700 hover:bg-gray-200/60'
                        }`}
                      >
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
                          />
                        </svg>
                        {!collapsed && <span className="truncate">{t('sidebar:contacts')}</span>}
                      </button>
                    </li>
                  )}
                  {advancedViews && calendarEntry && (
                    <li>
                      <button
                        type="button"
                        onClick={onOpenCalendarPanel}
                        aria-pressed={calendarActive}
                        title={t('sidebar:calendar')}
                        className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                          calendarActive
                            ? 'bg-primary-100 text-primary-900 font-semibold'
                            : 'text-gray-700 hover:bg-gray-200/60'
                        }`}
                      >
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                          />
                        </svg>
                        {!collapsed && <span className="truncate">{t('sidebar:calendar')}</span>}
                      </button>
                    </li>
                  )}
                  {advancedViews && sharedDocsEnabled && (
                    <li>
                      <button
                        type="button"
                        data-testid="sidebar-documents"
                        onClick={() => onSetViewMode('documents')}
                        title={t('sidebar:documents')}
                        className={`${collapsed ? 'w-12 h-10 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-3 ${
                          viewMode === 'documents'
                            ? 'bg-primary-100 text-primary-900 font-semibold'
                            : 'text-gray-700 hover:bg-gray-200/60'
                        }`}
                      >
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2"
                          />
                        </svg>
                        {!collapsed && <span className="truncate">{t('sidebar:documents')}</span>}
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </li>
          </ul>
        </section>

        {/* Recruitment Intelligence Hub */}
        <section>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setRecruitmentOpen((v) => !v)}
              className={`flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider ${d.sectionHeader} hover:text-gray-800`}
            >
              <CollapseChevron open={recruitmentOpen} />
              {t('recruitment:nav.sectionTitle')}
            </button>
          )}
          {(collapsed || recruitmentOpen) && (
            <ul className={d.list}>
              {(
                [
                  { id: 'recruitment-dashboard', label: t('recruitment:nav.dashboard'), short: 'RD' },
                  { id: 'recruitment-candidates', label: t('recruitment:nav.candidates'), short: 'CA' },
                  { id: 'recruitment-assessments', label: t('recruitment:nav.assessments'), short: 'AS' },
                  { id: 'recruitment-interviews', label: t('recruitment:nav.interviews'), short: 'IN' },
                  { id: 'recruitment-screening', label: t('recruitment:nav.screening'), short: 'SC' },
                  { id: 'recruitment-acknowledgement', label: t('recruitment:nav.acknowledgement'), short: 'AK' },
                  { id: 'recruitment-bgv', label: t('recruitment:nav.bgv'), short: 'BG' },
                  { id: 'recruitment-rejections', label: t('recruitment:nav.rejections'), short: 'RJ' },
                  { id: 'recruitment-offers', label: t('recruitment:nav.offersOnboarding'), short: 'OF' },
                  {
                    id: 'recruitment-application-received',
                    label: t('recruitment:nav.applicationReceived'),
                    short: 'AR',
                  },
                  { id: 'recruitment-other', label: t('recruitment:nav.other'), short: 'OT' },
                  { id: 'recruitment-accounts', label: t('recruitment:nav.emailAccounts'), short: 'AC' },
                  { id: 'recruitment-analytics', label: t('recruitment:nav.analytics'), short: 'AN' },
                ] as const
              ).map((item) => {
                const isActive =
                  viewMode === item.id ||
                  (item.id === 'recruitment-candidates' && viewMode === 'recruitment-candidate-profile');
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSetViewMode(item.id)}
                      title={item.label}
                      className={`${collapsed ? 'w-12 h-9 mx-auto justify-center px-0' : `w-full text-left px-3 ${d.viewRow}`} rounded-full text-sm transition-colors flex items-center gap-2.5 ${
                        isActive
                          ? 'bg-primary-100 text-primary-900 font-semibold'
                          : 'text-gray-700 hover:bg-gray-200/60'
                      }`}
                    >
                      {collapsed ? (
                        <span className="text-[11px] font-semibold">{item.short}</span>
                      ) : (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-60 flex-shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
              {!collapsed && (
                <li>
                  <button
                    type="button"
                    onClick={() => onSetViewMode('recruitment-analytics')}
                    title={t('sidebar:companies')}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-full text-sm transition-colors flex items-center gap-2.5 text-gray-700 hover:bg-gray-200/60`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-current opacity-60 flex-shrink-0" />
                    <span className="truncate">{t('sidebar:companies')}</span>
                  </button>
                </li>
              )}
              {!collapsed && onOpenRecruitmentSettings && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenRecruitmentSettings}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-full text-sm transition-colors flex items-center gap-2.5 text-gray-700 hover:bg-gray-200/60`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-current opacity-60 flex-shrink-0" />
                    <span className="truncate">{t('recruitment:nav.settings')}</span>
                  </button>
                </li>
              )}
            </ul>
          )}
        </section>

        {!collapsed && (
          <section>
            <div className={`flex items-center justify-between ${d.sectionHeader}`}>
              <button
                onClick={() => setAccountsOpen((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider hover:text-gray-700"
              >
                <CollapseChevron open={accountsOpen} />
                {t('sidebar:accounts')}
              </button>
              <button
                onClick={onAddAccount}
                className="p-0.5 text-gray-500 hover:text-primary-600 hover:bg-gray-200/60 rounded transition-colors"
                title={t('sidebar:addAccount')}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </button>
            </div>
            {accountsOpen &&
              (accounts.length === 0 ? (
                <p className="text-sm text-gray-500">{t('sidebar:noAccounts')}</p>
              ) : (
                <ul className="space-y-0.5">
                  {accounts.length > 1 && (
                    <li>
                      <div
                        className={`flex items-center rounded-full text-sm transition-colors ${
                          isUnifiedActive
                            ? 'bg-primary-100 text-primary-900 font-semibold'
                            : 'text-gray-700 hover:bg-gray-200/60'
                        }`}
                      >
                        <button
                          onClick={() => onSelectAccount(ALL_ACCOUNTS_ID)}
                          className={`flex-1 text-left px-3 ${d.accountRow} min-w-0 flex items-center gap-1.5`}
                        >
                          <svg
                            className="w-3.5 h-3.5 flex-shrink-0"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                            />
                          </svg>
                          <span className="block truncate text-xs">{t('sidebar:allAccounts')}</span>
                        </button>
                      </div>
                    </li>
                  )}
                  {accounts.map((account, idx) => (
                    <AccountItem
                      key={account.id}
                      account={account}
                      density={sidebarDensity}
                      isActive={activeAccount?.id === account.id}
                      isFirst={idx === 0}
                      isLast={idx === accounts.length - 1}
                      onSelect={() => onSelectAccount(account.id)}
                      onMoveUp={() => onMoveAccountUp(account.id)}
                      onMoveDown={() => onMoveAccountDown(account.id)}
                      onToggleEnabled={() => onToggleAccountEnabled(account.id, !account.enabled)}
                      onOpenSettings={() => onOpenAccountSettings(account.id)}
                    />
                  ))}
                </ul>
              ))}
          </section>
        )}

        {/* Views */}
        <section>
          <button
            onClick={() => setOtherViewsOpen((v) => !v)}
            className={`flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider ${d.sectionHeader} hover:text-gray-700`}
          >
            <CollapseChevron open={otherViewsOpen} />
            {advancedViews ? t('sidebar:views') : t('sidebar:mailbox')}
          </button>
          {otherViewsOpen && (
            <ul className={d.list}>
              <li>
                <button
                  onClick={() => onSetViewMode('inbox')}
                  onDragOver={handleEmailDragOver('inbox')}
                  onDragLeave={clearDragOver('inbox')}
                  onDrop={handleEmailDrop(t('sidebar:inbox'), 'inbox')}
                  className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                    viewMode === 'inbox' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                  } ${dragOverTarget === 'inbox' ? 'ring-1 ring-blue-400 bg-gray-100' : ''}`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
                    />
                  </svg>
                  {t('sidebar:inbox')}
                </button>
              </li>
              {advancedViews && aiEnabled && (
                <li>
                  <button
                    onClick={() => onSetViewMode('tagboard')}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                      viewMode === 'tagboard' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 5a1 1 0 011-1h4a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v8a1 1 0 01-1 1h-4a1 1 0 01-1-1V5z"
                      />
                    </svg>
                    {t('tagboard:title')}
                  </button>
                </li>
              )}
              <li>
                <button
                  onClick={() => onSetViewMode('attachments')}
                  className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                    viewMode === 'attachments' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
                    />
                  </svg>
                  <span className="flex-1">{t('sidebar:attachments')}</span>
                  {attachmentSuggestionCount > 0 && (
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500 text-white"
                      title={t('attachments:suggestions.badgeTitle', { count: attachmentSuggestionCount })}
                    >
                      <span aria-hidden="true">{attachmentSuggestionCount}</span>
                      <span className="sr-only">
                        {t('attachments:suggestions.badgeTitle', { count: attachmentSuggestionCount })}
                      </span>
                    </span>
                  )}
                </button>
              </li>
              <li>
                <button
                  onClick={() => onSetViewMode('drafts')}
                  className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                    viewMode === 'drafts' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                    />
                  </svg>
                  {t('sidebar:drafts')}
                </button>
              </li>
              {advancedViews && (
                <li>
                  <button
                    data-testid="sidebar-scheduled"
                    onClick={() => onSetViewMode('scheduled')}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                      viewMode === 'scheduled' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <ScheduledSendIcon className="w-4 h-4" />
                    {t('sidebar:scheduled')}
                  </button>
                </li>
              )}
              <li>
                <button
                  onClick={() => onSetViewMode('sent')}
                  className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                    viewMode === 'sent' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <SentIcon className="w-4 h-4" />
                  {t('sidebar:sent')}
                </button>
              </li>
              <li>
                <button
                  onClick={() => onSetViewMode('starred')}
                  className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                    viewMode === 'starred' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M11.48 3.5a.56.56 0 011.04 0l2.13 5.11a.56.56 0 00.47.35l5.52.44c.5.04.7.66.32.99l-4.2 3.6a.56.56 0 00-.18.56l1.28 5.38a.56.56 0 01-.84.61l-4.73-2.89a.56.56 0 00-.58 0l-4.73 2.89a.56.56 0 01-.84-.61l1.28-5.38a.56.56 0 00-.18-.56l-4.2-3.6a.56.56 0 01.32-.99l5.52-.44a.56.56 0 00.47-.35l2.13-5.11z"
                    />
                  </svg>
                  {t('sidebar:starred')}
                </button>
              </li>
              {advancedViews && (
                <li>
                  <button
                    data-testid="sidebar-snoozed"
                    onClick={() => onSetViewMode('snoozed')}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                      viewMode === 'snoozed' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <ClockIcon className="w-4 h-4" />
                    {t('sidebar:snoozed')}
                  </button>
                </li>
              )}
              {/* An IMAP account archives into its Archive folder, listed
                  under Folders; Gmail and Outlook archive here. */}
              {(isUnifiedActive || activeAccount?.provider !== 'imap') && (
                <li>
                  <button
                    onClick={() => onSetViewMode('archive')}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                      viewMode === 'archive' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"
                      />
                    </svg>
                    {t('sidebar:archive')}
                  </button>
                </li>
              )}
              {!advancedViews && (
                <>
                  <li>
                    <button
                      onClick={() => onSetViewMode('spam')}
                      className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                        viewMode === 'spam' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                        />
                      </svg>
                      {t('sidebar:spam')}
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => onSetViewMode('deleted')}
                      className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                        viewMode === 'deleted' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M8 7V4a1 1 0 011-1h6a1 1 0 011 1v3"
                        />
                      </svg>
                      {t('sidebar:deleted')}
                    </button>
                  </li>
                </>
              )}
              {advancedViews && sharedDocsEnabled && (
                <li>
                  <button
                    type="button"
                    data-testid="sidebar-documents"
                    onClick={() => onSetViewMode('documents')}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                      viewMode === 'documents' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2"
                      />
                    </svg>
                    {t('sidebar:documents')}
                  </button>
                </li>
              )}
              {advancedViews && calendarEntry && (
                <li>
                  {/* Opens the docked day agenda; the full grid is one click
                      further from the panel's header. */}
                  <button
                    onClick={onOpenCalendarPanel}
                    aria-pressed={calendarActive}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                      calendarActive ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                      />
                    </svg>
                    {t('sidebar:calendar')}
                  </button>
                </li>
              )}
            </ul>
          )}
        </section>

        {/* Other Views (only in advanced workspace mode; Spam/Trash live under Mailbox in simplified mode) */}
        {advancedViews && (
          <section>
            <button
              onClick={() => setOtherViewsOpen((v) => !v)}
              className={`flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider ${d.sectionHeader} hover:text-gray-700`}
            >
              <CollapseChevron open={otherViewsOpen} />
              {t('sidebar:otherViews')}
            </button>
            {otherViewsOpen && (
              <ul className={d.list}>
                <li>
                  <button
                    onClick={() => onSetViewMode('spam')}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                      viewMode === 'spam' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                      />
                    </svg>
                    {t('sidebar:spam')}
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => onSetViewMode('deleted')}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                      viewMode === 'deleted' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M8 7V4a1 1 0 011-1h6a1 1 0 011 1v3"
                      />
                    </svg>
                    {t('sidebar:deleted')}
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => onSetViewMode('contacts')}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                      viewMode === 'contacts' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                    </svg>
                    {t('sidebar:contacts')}
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => onSetViewMode('dashboard')}
                    className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                      viewMode === 'dashboard' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 17v-6h13M9 17H4a1 1 0 01-1-1V4a1 1 0 011-1h16a1 1 0 011 1v6M9 17v4m4-4v4m-8 0h16"
                      />
                    </svg>
                    {t('sidebar:dashboard')}
                  </button>
                </li>
              </ul>
            )}
          </section>
        )}

        {/* Labels & Secondary Sections (hidden in icon-only collapsed mode for a clean Gmail rail) */}
        {!collapsed && activeAccount && (folders.length > 0 || isImapAccount) && (
          <section>
            <div className={`flex items-center justify-between ${d.sectionHeader}`}>
              <button
                onClick={() => setFoldersOpen((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider hover:text-gray-700"
              >
                <CollapseChevron open={foldersOpen} />
                {t('sidebar:folders')}
              </button>
              {isImapAccount && (
                <button
                  onClick={() => {
                    setFoldersOpen(true);
                    setAddingFolder(true);
                  }}
                  title={t('sidebar:folderActions.newFolder')}
                  className="p-1 rounded text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                </button>
              )}
            </div>
            {foldersOpen && (
              <ul className={d.list}>
                {addingFolder && (
                  <li>
                    <div className="px-3 py-1.5">
                      <input
                        // biome-ignore lint/a11y/noAutofocus: input appears on explicit user action ("+")
                        autoFocus
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void submitCreateFolder();
                          if (e.key === 'Escape') {
                            setAddingFolder(false);
                            setNewFolderName('');
                          }
                        }}
                        placeholder={t('sidebar:folderActions.namePlaceholder')}
                        disabled={folderBusy}
                        className="w-full bg-white border border-gray-300 rounded px-2 py-1 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                      />
                    </div>
                  </li>
                )}
                {folders.map((folder) => {
                  const mode: ViewMode = `folder:${folder.serverPath}`;
                  const label = folderLabel(folder.displayName, folder.delimiter);
                  if (editingFolderId === folder.id) {
                    return (
                      <li key={folder.id}>
                        <div className="px-3 py-1.5">
                          <input
                            // biome-ignore lint/a11y/noAutofocus: input appears on explicit user action (rename)
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void submitRenameFolder(folder);
                              if (e.key === 'Escape') setEditingFolderId(null);
                            }}
                            disabled={folderBusy}
                            className="w-full bg-white border border-gray-300 rounded px-2 py-1 text-sm text-gray-900 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                          />
                        </div>
                      </li>
                    );
                  }
                  return (
                    <li key={folder.id} className="relative group">
                      <button
                        onClick={() => onSetViewMode(mode)}
                        title={folder.displayName}
                        onDragOver={handleEmailDragOver(folder.id)}
                        onDragLeave={clearDragOver(folder.id)}
                        onDrop={handleEmailDrop(label, mode)}
                        className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                          viewMode === mode ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                        } ${dragOverTarget === folder.id ? 'ring-1 ring-blue-400 bg-gray-100' : ''}`}
                      >
                        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
                          />
                        </svg>
                        <span className="truncate">{label}</span>
                      </button>
                      {isImapAccount && (
                        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center gap-0.5 bg-white/90 rounded">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingFolderId(folder.id);
                              setEditingName(label);
                            }}
                            title={t('sidebar:folderActions.rename')}
                            className="p-1 rounded hover:bg-gray-200 text-gray-500 hover:text-gray-700"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                              />
                            </svg>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteFolder(folder);
                            }}
                            title={t('common:actions.delete')}
                            className="p-1 rounded hover:bg-gray-200 text-gray-500 hover:text-red-600"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M8 7V4a1 1 0 011-1h6a1 1 0 011 1v3"
                              />
                            </svg>
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* AI Features */}
        {!collapsed && advancedViews && (
          <section>
            <button
              onClick={() => setAiFeaturesOpen((v) => !v)}
              className={`flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider ${d.sectionHeader} hover:text-gray-700`}
            >
              <CollapseChevron open={aiFeaturesOpen} />
              {t('sidebar:aiFeatures')}
            </button>
            {aiFeaturesOpen && (
              <ul className={`${d.list} mb-2`}>
                {aiEnabled && (
                  <li>
                    {/* Navigates to the full-page chat view. The docked panel is
                      a separate surface with its own close button and is
                      reopened from the header's new-chat icon, so this entry
                      does not toggle it. */}
                    <button
                      onClick={onOpenChatView}
                      aria-pressed={viewMode === 'chat'}
                      title={t('chat:panel.expand')}
                      className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                        viewMode === 'chat' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                        />
                      </svg>
                      {t('sidebar:chat')}
                    </button>
                  </li>
                )}
                {aiEnabled && tasksEnabled && (
                  <li>
                    <button
                      onClick={() => onSetViewMode('tasks')}
                      className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                        viewMode === 'tasks' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                        />
                      </svg>
                      <span className="flex-1">{t('sidebar:tasks')}</span>
                      {tasksBadge > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            counts.overdue > 0 ? 'bg-red-600 text-white' : 'bg-gray-200 text-gray-700'
                          }`}
                        >
                          {tasksBadge}
                        </span>
                      )}
                    </button>
                  </li>
                )}
                {aiEnabled && memoriesEnabled && (
                  <li>
                    <button
                      onClick={() => onSetViewMode('memory')}
                      className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                        viewMode === 'memory' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      {t('sidebar:memory')}
                    </button>
                  </li>
                )}
                {aiEnabled && skillsEnabled && (
                  <li>
                    <button
                      type="button"
                      data-testid="sidebar-skills"
                      onClick={() => onSetViewMode('skills')}
                      className={`w-full text-left px-3 ${d.viewRow} rounded-lg text-sm transition-colors flex items-center gap-2 ${
                        viewMode === 'skills' ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                        />
                      </svg>
                      {t('sidebar:skills')}
                    </button>
                  </li>
                )}
                {aiEnabled && lensesEnabled && (
                  <li>
                    <div
                      className={`group flex items-center rounded-lg text-sm transition-colors ${
                        viewMode === 'lenses' && !activeLensId
                          ? 'bg-primary-50 text-primary-700'
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <button
                        onClick={() => onSetViewMode('lenses')}
                        className={`flex-1 flex items-center gap-2 px-3 ${d.viewRow} text-left min-w-0`}
                      >
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M3 10h18M3 6h18M3 14h18M3 18h18"
                          />
                        </svg>
                        <span className="flex-1">{t('sidebar:lenses')}</span>
                        {lenses.length > 0 && <span className="text-xs text-gray-500">{lenses.length}</span>}
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetViewMode('lenses');
                          openCreateLens(true);
                        }}
                        className="p-1 rounded text-gray-500 hover:text-gray-700 hover:bg-gray-200 transition-colors flex-shrink-0"
                        title={t('sidebar:newLens')}
                        aria-label={t('sidebar:newLens')}
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                      </button>
                      {lenses.length > 0 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setLensesListOpen((v) => !v);
                          }}
                          className="px-2 py-2 text-gray-500 hover:text-gray-700 flex-shrink-0"
                          title={lensesListOpen ? t('sidebar:collapseLenses') : t('sidebar:expandLenses')}
                        >
                          <CollapseChevron open={lensesListOpen} />
                        </button>
                      )}
                    </div>
                    {lensesListOpen && lenses.length > 0 && (
                      <ul className="mt-0.5 ml-3 space-y-0.5 border-l border-gray-200 pl-2">
                        {lenses.map((l) => {
                          const isActive = viewMode === 'lenses' && activeLensId === l.id;
                          return (
                            <li key={l.id}>
                              <button
                                onClick={() => onSelectLens(l.id)}
                                className={`w-full text-left px-2 py-1 rounded text-xs truncate transition-colors ${
                                  isActive
                                    ? 'bg-primary-600 text-white'
                                    : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'
                                }`}
                                title={l.name}
                              >
                                {l.name}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                )}
              </ul>
            )}
          </section>
        )}

        {!collapsed && advancedViews && (
          <SmartFilters
            density={sidebarDensity}
            filters={smartFilters}
            activeFilter={activeFilter}
            isLoading={isLoadingFilters}
            onToggleFilter={onToggleFilter}
            onAppendFilter={onAppendFilter}
            onClearFilter={onClearFilter}
            onPinFilter={onPinFilter}
            onUnpinFilter={onUnpinFilter}
            onRemoveFilter={onRemoveFilter}
            onRefresh={onRefreshFilters}
            isPinned={isFilterPinned}
          />
        )}
      </nav>

      {!collapsed && (
        <div className="p-3 border-t border-gray-200">
          <div className="flex items-center justify-between gap-1">
            <div className="text-xs text-gray-500 truncate min-w-0 flex-1">
              {isUnifiedActive ? (
                <span>{t('sidebar:allAccountsFooter')}</span>
              ) : activeAccount ? (
                <span>{t('sidebar:signedInAs', { email: activeAccount.email })}</span>
              ) : (
                <span>{t('sidebar:noAccountSelected')}</span>
              )}
            </div>
            <button
              onClick={onOpenAppSettings}
              className="flex-shrink-0 p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-200/60 rounded-full transition-colors"
              title={t('sidebar:appSettings')}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </button>
          </div>
          <VersionLabel />
          {isSyncing && <div className="mt-1 text-xs text-primary-600">{t('sidebar:syncingEmails')}</div>}
          {availableUpdate && (
            <button
              type="button"
              onClick={() => {
                void openExternal(availableUpdate.url).catch((e) => {
                  addLog('error', 'system', `Failed to open release page: ${errorText(e)}`);
                });
              }}
              className="mt-1 block text-left text-xs text-primary-600 hover:text-primary-700 hover:underline truncate w-full"
              title={availableUpdate.url}
            >
              {t('sidebar:updateAvailable', { version: availableUpdate.version })}
            </button>
          )}
        </div>
      )}

      {/* Folder-delete confirmation — deleting removes the emails on the
          server too, so this is never a silent one-click action. */}
      {confirmDeleteFolder && (
        <div
          className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center"
          onClick={() => !folderBusy && setConfirmDeleteFolder(null)}
        >
          <div
            className="bg-white border border-gray-200 rounded-lg p-4 w-80 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-semibold text-gray-900 mb-1">{t('sidebar:folderActions.deleteTitle')}</p>
            <p className="text-xs text-gray-500 mb-4">
              {t('sidebar:folderActions.deleteConfirm', {
                name: folderLabel(confirmDeleteFolder.displayName, confirmDeleteFolder.delimiter),
              })}
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteFolder(null)}
                disabled={folderBusy}
                className="px-3 py-1.5 text-xs rounded bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-50"
              >
                {t('common:actions.cancel')}
              </button>
              <button
                onClick={() => void submitDeleteFolder()}
                disabled={folderBusy}
                className="px-3 py-1.5 text-xs rounded bg-red-600 text-white hover:bg-red-500 disabled:opacity-50"
              >
                {t('common:actions.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

export function AccountItem({
  account,
  density,
  isActive,
  isFirst,
  isLast,
  onSelect,
  onMoveUp,
  onMoveDown,
  onToggleEnabled,
  onOpenSettings,
}: {
  account: Account;
  density: SidebarDensity;
  isActive: boolean;
  isFirst: boolean;
  isLast: boolean;
  onSelect: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onToggleEnabled: () => void;
  onOpenSettings: () => void;
}) {
  const { t } = useTranslation(['sidebar']);
  const [hovered, setHovered] = useState(false);

  return (
    <li onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <div
        className={`flex items-center rounded-lg text-sm transition-colors ${
          isActive
            ? 'bg-primary-600 text-white'
            : account.enabled
              ? 'text-gray-700 hover:bg-gray-100'
              : 'text-gray-500 hover:bg-gray-100 opacity-50'
        }`}
      >
        <button
          onClick={onSelect}
          className={`flex-1 text-left px-3 ${sidebarDensityClasses(density).accountRow} min-w-0 flex items-center gap-1.5`}
        >
          <span
            data-testid="account-color-dot"
            className={`w-2 h-2 rounded-full flex-shrink-0 ${accountColorSwatchClass(account.color)}`}
            aria-hidden="true"
          />
          <span className="block truncate text-xs">
            {account.email}
            {!account.enabled && (
              <span className={`ml-1 ${isActive ? 'text-primary-200' : 'text-gray-500'}`}>
                {t('sidebar:accountDisabledSuffix')}
              </span>
            )}
          </span>
        </button>
        {hovered && (
          <div className="flex items-center gap-0.5 pr-1 flex-shrink-0">
            {!isFirst && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveUp();
                }}
                className="p-0.5 rounded hover:bg-gray-200 text-gray-500 hover:text-gray-700"
                title={t('sidebar:accountActions.moveUp')}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                </svg>
              </button>
            )}
            {!isLast && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveDown();
                }}
                className="p-0.5 rounded hover:bg-gray-200 text-gray-500 hover:text-gray-700"
                title={t('sidebar:accountActions.moveDown')}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleEnabled();
              }}
              className="p-0.5 rounded hover:bg-gray-200 text-gray-500 hover:text-gray-700"
              title={account.enabled ? 'Disable account' : 'Enable account'}
            >
              {account.enabled ? (
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                  />
                </svg>
              ) : (
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                  />
                </svg>
              )}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenSettings();
              }}
              className="p-0.5 rounded hover:bg-gray-200 text-gray-500 hover:text-gray-700"
              title={t('sidebar:accountActions.openSettings')}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
