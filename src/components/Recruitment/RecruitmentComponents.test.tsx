import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_RECRUITMENT_STATE, useRecruitmentStore } from '@/stores/recruitmentStore';
import type { Account, CandidateProfile, Email, EmailRecruitmentDetail } from '@/types';
import { CandidateProfileView } from './CandidateProfileView';
import { CandidatesView } from './CandidatesView';
import { CategoryEmailsView } from './CategoryEmailsView';
import { EmailAccountsView } from './EmailAccountsView';
import { EmailRecruitmentBar } from './EmailRecruitmentBar';
import { RecruitmentSearchInput } from './RecruitmentSearchInput';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts && 'pct' in opts ? `${key}(${opts.pct}%)` : opts && 'count' in opts ? `${key}(${opts.count})` : key,
  }),
}));

vi.mock('@/hooks/useFormatters', () => ({
  useFormatters: () => ({
    dateTime: (ts: number) => `dt:${ts}`,
    shortDateTime: (ts: number) => `ts:${ts}`,
    shortDate: (ts: number) => `date:${ts}`,
  }),
}));

const apiMock = vi.hoisted(() => ({
  currentPlatform: () => 'linux',
  listRecruitmentCandidates: vi.fn(),
  getCandidateProfile: vi.fn(),
  createRecruitmentCandidate: vi.fn(),
  updateRecruitmentCandidate: vi.fn(),
  updateCandidateApplicationStatus: vi.fn(),
  addCandidateNote: vi.fn(),
  deleteCandidateNote: vi.fn(),
  mergeRecruitmentCandidates: vi.fn(),
  splitCandidateApplication: vi.fn(),
  exportRecruitmentCandidates: vi.fn(),
  saveAttachmentToDownloads: vi.fn(),
  revealInFinder: vi.fn(),
  searchRecruitmentEmails: vi.fn(),
  getEmailRecruitmentDetail: vi.fn(),
  correctRecruitmentCategory: vi.fn(),
  reassignEmailCandidate: vi.fn(),
  setEmailImportant: vi.fn(),
  applyGmailLabel: vi.fn(),
  getAccountHealthSummaries: vi.fn(),
  listRecruitmentSyncLogs: vi.fn(),
  syncAccountGmailLabels: vi.fn(),
  addEmailNote: vi.fn(),
  deleteEmailNote: vi.fn(),
  classifyRecruitmentEmail: vi.fn(),
  getRecruitmentSearchSuggestions: vi.fn(),
}));

vi.mock('@/lib/api', () => apiMock);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sampleAccounts: Account[] = [
  {
    id: 'acc-1',
    provider: 'gmail',
    email: 'hr1@company.com',
    name: 'HR 1',
    createdAt: 1733000000,
    sortOrder: 0,
    enabled: true,
    syncFromTimestamp: null,
    color: 'blue',
  },
];

const sampleProfile: CandidateProfile = {
  candidate: {
    id: 'cand-1',
    fullName: 'Rahul Sharma',
    normalizedEmail: 'rahul@example.com',
    email: 'rahul@example.com',
    phone: '+91-9999999999',
    currentCompanyId: null,
    currentCompanyName: 'Acme Corp',
    notesSummary: '',
    createdAt: 1733000000,
    updatedAt: 1733400000,
  },
  applications: [
    {
      id: 'app-1',
      candidateId: 'cand-1',
      companyId: null,
      companyName: 'Acme Corp',
      jobRole: 'Senior Backend Engineer',
      jobId: 'REQ-42',
      status: 'Assessment Pending',
      suggestedStatus: null,
      suggestedStatusEmailId: null,
      suggestedStatusConfidence: null,
      nextAction: 'Await assessment result',
      accountId: 'acc-1',
      latestEmailId: 'mail-1',
      latestCategory: 'Assessments',
      lastReceivedAt: 1733400000,
      createdAt: 1733000000,
      updatedAt: 1733400000,
    },
  ],
  timeline: [
    {
      emailId: 'mail-1',
      threadId: 'thread-1',
      accountId: 'acc-1',
      accountEmail: 'hr1@company.com',
      timestamp: 1733400000,
      category: 'Assessments',
      confidence: 0.94,
      subject: 'Technical Test Invitation',
      snippet: 'Complete your online coding test by tomorrow.',
      sender: 'HackerRank',
      senderEmail: 'tests@hackerrank.com',
      isRead: false,
      isStarred: false,
      hasAttachments: false,
      applicationId: 'app-1',
      jobRole: 'Senior Backend Engineer',
      companyName: 'Acme Corp',
    },
  ],
  notes: [
    {
      id: 'note-1',
      candidateId: 'cand-1',
      applicationId: 'app-1',
      content: 'Strong Go + Rust background.',
      author: 'Recruiter',
      createdAt: 1733410000,
      updatedAt: 1733410000,
    },
  ],
  statusHistory: [],
  attachments: [
    {
      id: 'att-1',
      emailId: 'mail-1',
      accountId: 'acc-1',
      emailSubject: 'Technical Test Invitation',
      emailTimestamp: 1733400000,
      filename: 'rahul_sharma_resume.pdf',
      mimeType: 'application/pdf',
      fileSize: 102400,
      filePath: null,
    },
  ],
};

const sampleEmail: Email = {
  id: 'mail-1',
  accountId: 'acc-1',
  threadId: 'thread-1',
  messageId: '<m1@example.com>',
  sender: 'HackerRank',
  senderEmail: 'tests@hackerrank.com',
  recipients: ['hr1@company.com'],
  cc: [],
  subject: 'Technical Test Invitation',
  snippet: 'Complete your online coding test by tomorrow.',
  body: 'Complete your online coding test by tomorrow.',
  timestamp: 1733400000,
  isRead: false,
  isStarred: false,
  triageStatus: null,
  category: 'primary',
  mailbox: 'inbox',
  isSent: false,
  hasAttachments: false,
};

const sampleEmailDetail: EmailRecruitmentDetail = {
  emailId: 'mail-1',
  accountId: 'acc-1',
  classification: {
    emailId: 'mail-1',
    accountId: 'acc-1',
    primaryCategory: 'Assessments',
    secondaryTags: ['coding-test'],
    confidence: 0.95,
    method: 'local_ai',
    reasoning: 'Invitation to complete an online coding assessment.',
    priority: 'normal',
    isManualOverride: false,
    modelVersion: '1',
    classifiedAt: 1733400100,
    updatedAt: 1733400100,
  },
  classificationHistory: [],
  candidate: sampleProfile.candidate,
  application: sampleProfile.applications[0],
  isImportant: true,
  gmailLabels: [{ accountId: 'acc-1', labelId: 'lbl-1', name: 'Recruiting/Assessments', labelType: 'user' }],
  syncStatus: 'synced',
  lastSyncError: null,
  notes: [
    {
      id: 'enote-1',
      emailId: 'mail-1',
      author: 'Recruiter',
      content: 'Follow up with hiring manager.',
      createdAt: 1733400200,
      updatedAt: 1733400200,
    },
  ],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  useRecruitmentStore.setState(INITIAL_RECRUITMENT_STATE);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function flushUi() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe('Recruitment UI Components', () => {
  it('renders CandidatesView table and opens candidate profile on row click', async () => {
    apiMock.listRecruitmentCandidates.mockResolvedValue({
      total: 1,
      hasMore: false,
      items: [
        {
          candidateId: 'cand-1',
          applicationId: 'app-1',
          candidateName: 'Rahul Sharma',
          email: 'rahul@example.com',
          phone: null,
          company: 'Acme Corp',
          jobRole: 'Senior Backend Engineer',
          jobId: 'REQ-42',
          latestCategory: 'Assessments',
          accountEmail: 'hr1@company.com',
          accountId: 'acc-1',
          lastReceivedAt: 1733400000,
          status: 'Assessment Pending',
          suggestedStatus: null,
          nextAction: 'Follow up',
          unreadCount: 1,
          totalEmails: 2,
          updatedAt: 1733400000,
        },
      ],
    });
    const onOpenProfile = vi.fn();

    await act(async () => {
      root.render(<CandidatesView accounts={sampleAccounts} onOpenProfile={onOpenProfile} />);
    });
    await flushUi();

    expect(container.textContent).toContain('Rahul Sharma');
    expect(container.textContent).toContain('Senior Backend Engineer');
    const row = container.querySelector('tbody tr');
    expect(row).not.toBeNull();
    act(() => {
      row?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onOpenProfile).toHaveBeenCalledWith('cand-1');
  });

  it('renders CandidateProfileView timeline, notes, and opens original email on click', async () => {
    apiMock.getCandidateProfile.mockResolvedValue(sampleProfile);
    const onBack = vi.fn();
    const onOpenEmail = vi.fn();

    await act(async () => {
      root.render(<CandidateProfileView candidateId="cand-1" onBack={onBack} onOpenEmail={onOpenEmail} />);
    });
    await flushUi();

    expect(container.textContent).toContain('Rahul Sharma');
    expect(container.textContent).toContain('Technical Test Invitation');
    expect(container.textContent).toContain('Strong Go + Rust background.');
    expect(container.textContent).toContain('rahul_sharma_resume.pdf');

    const attButton = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('rahul_sharma_resume.pdf'),
    );
    expect(attButton).toBeDefined();
    act(() => {
      attButton?.click();
    });
    expect(onOpenEmail).toHaveBeenCalledWith('acc-1', 'mail-1');

    const timelineRow = container.querySelector('tbody tr');
    expect(timelineRow).not.toBeNull();
    act(() => {
      timelineRow?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onOpenEmail).toHaveBeenCalledWith('acc-1', 'mail-1');
  });

  it('renders EmailAccountsView account status cards and triggers per-account sync', async () => {
    apiMock.getAccountHealthSummaries.mockResolvedValue([
      {
        accountId: 'acc-1',
        email: 'hr1@company.com',
        name: 'HR 1',
        provider: 'gmail',
        enabled: true,
        connectionStatus: 'connected',
        syncStatus: 'idle',
        lastSyncAt: 1733400000,
        lastError: null,
        totalEmails: 42,
        unreadEmails: 3,
        candidateCount: 9,
        pendingSyncActions: 0,
      },
    ]);
    apiMock.listRecruitmentSyncLogs.mockResolvedValue([]);
    const onSyncAccount = vi.fn().mockResolvedValue(undefined);

    await act(async () => {
      root.render(
        <EmailAccountsView
          onConnectGmail={vi.fn()}
          onConnectOutlook={vi.fn()}
          onConnectImap={vi.fn()}
          onSyncAccount={onSyncAccount}
          onSyncAll={vi.fn().mockResolvedValue(undefined)}
          onReconnect={vi.fn().mockResolvedValue(undefined)}
          onDisconnect={vi.fn().mockResolvedValue(undefined)}
        />,
      );
    });
    await flushUi();

    expect(container.textContent).toContain('hr1@company.com');
    const syncBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('recruitment:accounts.syncNow'),
    );
    expect(syncBtn).toBeDefined();
    await act(async () => {
      syncBtn?.click();
    });
    expect(onSyncAccount).toHaveBeenCalledWith('acc-1');
  });

  it('renders EmailRecruitmentBar metadata, candidate link, and important toggle', async () => {
    apiMock.getEmailRecruitmentDetail.mockResolvedValue(sampleEmailDetail);
    apiMock.listRecruitmentCandidates.mockResolvedValue({ items: [], total: 0, hasMore: false });
    apiMock.setEmailImportant.mockResolvedValue(undefined);
    const onOpenCandidate = vi.fn();

    await act(async () => {
      root.render(<EmailRecruitmentBar email={sampleEmail} onOpenCandidate={onOpenCandidate} />);
    });
    await flushUi();

    expect(container.textContent).toContain('95%');
    expect(container.textContent).toContain('Assessments');

    const candidateBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Rahul Sharma'),
    );
    expect(candidateBtn).toBeDefined();
    act(() => {
      candidateBtn?.click();
    });
    expect(onOpenCandidate).toHaveBeenCalledWith('cand-1');

    const expandToggle = container.querySelector<HTMLButtonElement>('[data-testid="recruitment-bar-toggle"]');
    expect(expandToggle).not.toBeNull();
    act(() => {
      expandToggle?.click();
    });

    expect(container.textContent).toContain('Recruiting/Assessments');

    const importantBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('recruitment:emailBar.unmarkImportant'),
    );
    expect(importantBtn).toBeDefined();
    await act(async () => {
      importantBtn?.click();
    });
    expect(apiMock.setEmailImportant).toHaveBeenCalledWith('acc-1', 'mail-1', false);

    // Toggle per-email notes panel and verify existing note displays
    const notesBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('recruitment:emailBar.notes(1)'),
    );
    expect(notesBtn).toBeDefined();
    act(() => {
      notesBtn?.click();
    });
    expect(container.textContent).toContain('Follow up with hiring manager.');
  });

  it('shows live search suggestions in RecruitmentSearchInput and supports clear', async () => {
    apiMock.getRecruitmentSearchSuggestions.mockResolvedValue([
      { kind: 'candidate', label: 'Rahul Sharma', value: 'Rahul Sharma', subtitle: 'rahul@example.com' },
      { kind: 'category', label: 'Assessments', value: 'Assessments', subtitle: 'Category' },
    ]);
    const onChange = vi.fn();
    const onSelectSuggestion = vi.fn();

    await act(async () => {
      root.render(
        <RecruitmentSearchInput
          value="rah"
          onChange={onChange}
          onSelectSuggestion={onSelectSuggestion}
          placeholder="Search..."
        />,
      );
    });

    const input = container.querySelector('input');
    expect(input).not.toBeNull();
    await act(async () => {
      input?.focus();
      await new Promise((r) => setTimeout(r, 200));
    });

    expect(apiMock.getRecruitmentSearchSuggestions).toHaveBeenCalledWith('rah', 10);
    expect(container.textContent).toContain('Rahul Sharma');
    expect(container.textContent).toContain('Assessments');

    const pickBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Rahul Sharma'),
    );
    expect(pickBtn).toBeDefined();
    act(() => {
      pickBtn?.click();
    });
    expect(onChange).toHaveBeenCalledWith('Rahul Sharma');
    expect(onSelectSuggestion).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'candidate', value: 'Rahul Sharma' }),
    );
  });

  it('exports candidate CSV and Excel through saveAttachmentToDownloads in Tauri runtime', async () => {
    apiMock.listRecruitmentCandidates.mockResolvedValue({ total: 1, hasMore: false, items: [] });
    apiMock.exportRecruitmentCandidates.mockResolvedValue({
      filename: 'candidates_export.csv',
      mimeType: 'text/csv;charset=utf-8',
      base64Data: btoa('Candidate Name,Email\nRahul,rahul@example.com\n'),
      rowCount: 1,
    });
    apiMock.saveAttachmentToDownloads.mockResolvedValue('C:\\Users\\test\\Downloads\\candidates_export.csv');

    await act(async () => {
      root.render(<CandidatesView accounts={sampleAccounts} onOpenProfile={vi.fn()} />);
    });

    const csvBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('recruitment:candidates.exportCsv'),
    );
    expect(csvBtn).toBeDefined();
    await act(async () => {
      csvBtn?.click();
      await Promise.resolve();
    });

    expect(apiMock.exportRecruitmentCandidates).toHaveBeenCalledWith(expect.any(Object), 'csv');
    expect(apiMock.saveAttachmentToDownloads).toHaveBeenCalledWith('candidates_export.csv', expect.any(String));
  });

  it('passes fixedCategories to backend search and paginates emails beyond one page', async () => {
    apiMock.listRecruitmentCandidates.mockResolvedValue({ total: 0, hasMore: false, items: [] });
    apiMock.searchRecruitmentEmails.mockResolvedValue({
      total: 60,
      hasMore: true,
      items: Array.from({ length: 50 }, (_, idx) => ({
        emailId: `mail-${idx}`,
        threadId: `thr-${idx}`,
        accountId: 'acc-1',
        accountEmail: 'hr1@company.com',
        subject: `Offer Letter #${idx}`,
        sender: 'HR',
        senderEmail: 'hr@acme.com',
        recipients: [],
        cc: [],
        snippet: 'Offer details',
        timestamp: 1733400000 - idx,
        isRead: false,
        isStarred: false,
        isImportant: false,
        mailbox: 'inbox',
        hasAttachments: false,
        primaryCategory: idx % 2 === 0 ? 'Offer Letter' : 'Onboarding',
        secondaryTags: [],
        confidence: 0.9,
        priority: 'high',
        syncStatus: 'synced',
        candidateId: 'cand-1',
        candidateName: 'Rahul Sharma',
        applicationId: 'app-1',
        companyName: 'Acme Corp',
        jobRole: 'Backend Engineer',
        jobId: 'REQ-42',
        candidateStatus: 'Offer Released',
        gmailLabels: [],
      })),
    });

    await act(async () => {
      root.render(
        <CategoryEmailsView
          title="Offers & Onboarding"
          fixedCategories={['Offer Letter', 'Onboarding']}
          accounts={sampleAccounts}
          onOpenEmail={vi.fn()}
          onOpenCandidate={vi.fn()}
        />,
      );
    });

    expect(apiMock.searchRecruitmentEmails).toHaveBeenCalledWith(
      expect.objectContaining({
        categories: ['Offer Letter', 'Onboarding'],
        limit: 50,
        offset: 0,
      }),
    );

    const nextBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('recruitment:candidates.nextPage'),
    );
    expect(nextBtn).toBeDefined();
    expect(nextBtn?.disabled).toBe(false);

    await act(async () => {
      nextBtn?.click();
      await Promise.resolve();
    });

    expect(apiMock.searchRecruitmentEmails).toHaveBeenLastCalledWith(
      expect.objectContaining({
        categories: ['Offer Letter', 'Onboarding'],
        offset: 50,
      }),
    );
  });

  it('visually distinguishes unread and read emails in CategoryEmailsView', async () => {
    apiMock.listRecruitmentCandidates.mockResolvedValue({ total: 0, hasMore: false, items: [] });
    apiMock.searchRecruitmentEmails.mockResolvedValue({
      total: 2,
      hasMore: false,
      items: [
        {
          emailId: 'unread-1',
          threadId: 't1',
          accountId: 'acc-1',
          accountEmail: 'hr1@company.com',
          subject: 'Unread Interview Invite',
          sender: 'Recruiter',
          senderEmail: 'hr@acme.com',
          recipients: [],
          cc: [],
          snippet: 'Unread message',
          timestamp: 1733400000,
          isRead: false,
          isStarred: false,
          isImportant: false,
          mailbox: 'inbox',
          hasAttachments: false,
          primaryCategory: 'Interviews',
          secondaryTags: [],
          confidence: 0.9,
          priority: 'normal',
          syncStatus: 'synced',
          candidateId: null,
          candidateName: null,
          applicationId: null,
          companyName: null,
          jobRole: null,
          jobId: null,
          candidateStatus: null,
          gmailLabels: [],
        },
        {
          emailId: 'read-1',
          threadId: 't2',
          accountId: 'acc-1',
          accountEmail: 'hr1@company.com',
          subject: 'Read Acknowledgement',
          sender: 'System',
          senderEmail: 'noreply@acme.com',
          recipients: [],
          cc: [],
          snippet: 'Already read',
          timestamp: 1733300000,
          isRead: true,
          isStarred: false,
          isImportant: false,
          mailbox: 'inbox',
          hasAttachments: false,
          primaryCategory: 'Acknowledgement',
          secondaryTags: [],
          confidence: 0.9,
          priority: 'normal',
          syncStatus: 'synced',
          candidateId: null,
          candidateName: null,
          applicationId: null,
          companyName: null,
          jobRole: null,
          jobId: null,
          candidateStatus: null,
          gmailLabels: [],
        },
      ],
    });

    await act(async () => {
      root.render(
        <CategoryEmailsView
          title="All Emails"
          accounts={sampleAccounts}
          onOpenEmail={vi.fn()}
          onOpenCandidate={vi.fn()}
        />,
      );
    });

    const unreadRow = container.querySelector('li[data-read="false"]');
    const readRow = container.querySelector('li[data-read="true"]');
    expect(unreadRow).not.toBeNull();
    expect(readRow).not.toBeNull();
    expect(unreadRow?.className).toContain('border-l-primary-600');
    expect(unreadRow?.className).toContain('bg-white');
    expect(readRow?.className).toContain('border-l-transparent');
    expect(readRow?.className).toContain('bg-gray-50');
  });
});
