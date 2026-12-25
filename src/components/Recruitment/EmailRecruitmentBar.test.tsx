import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Email, EmailRecruitmentDetail } from '@/types';

const sampleDetail: EmailRecruitmentDetail = {
  emailId: 'email-1',
  accountId: 'acct-1',
  syncStatus: 'synced',
  isImportant: false,
  gmailLabels: [{ accountId: 'acct-1', labelId: 'lbl-1', name: 'Interviews', labelType: 'user' }],
  lastSyncError: null,
  candidate: {
    id: 'cand-1',
    fullName: 'Rahul Sharma',
    normalizedEmail: 'rahul@example.com',
    email: 'rahul@example.com',
    phone: null,
    currentCompanyId: 'comp-1',
    currentCompanyName: 'Acme Corp',
    notesSummary: '',
    createdAt: 1_700_000_000,
    updatedAt: 1_700_000_000,
  },
  application: {
    id: 'app-1',
    candidateId: 'cand-1',
    companyId: 'comp-1',
    companyName: 'Acme Corp',
    jobRole: 'Senior Engineer',
    jobId: 'REQ-42',
    status: 'Interview Scheduled',
    suggestedStatus: null,
    suggestedStatusEmailId: null,
    suggestedStatusConfidence: null,
    nextAction: '',
    accountId: 'acct-1',
    latestEmailId: 'email-1',
    latestCategory: 'Interviews',
    lastReceivedAt: 1_700_000_000,
    createdAt: 1_700_000_000,
    updatedAt: 1_700_000_000,
  },
  notes: [],
  classificationHistory: [],
  classification: {
    emailId: 'email-1',
    accountId: 'acct-1',
    primaryCategory: 'Interviews',
    secondaryTags: [],
    confidence: 0.92,
    method: 'ai',
    reasoning: 'Interview scheduled.',
    priority: 'high',
    isManualOverride: false,
    modelVersion: 'local',
    classifiedAt: 1_700_000_000,
    updatedAt: 1_700_000_000,
  },
};

vi.mock('@/lib/api', () => ({
  currentPlatform: () => 'linux',
  getEmailRecruitmentDetail: vi.fn(async () => sampleDetail),
  listRecruitmentCandidates: vi.fn(async () => ({ items: [], total: 0, hasMore: false })),
  classifyRecruitmentEmail: vi.fn(async () => sampleDetail.classification),
  setEmailImportant: vi.fn(async () => {}),
  untrashEmail: vi.fn(async () => {}),
  applyGmailLabel: vi.fn(async () => {}),
  addEmailNote: vi.fn(async () => {}),
  deleteEmailNote: vi.fn(async () => {}),
  correctRecruitmentCategory: vi.fn(async () => {}),
  reassignEmailCandidate: vi.fn(async () => {}),
}));

import { EmailRecruitmentBar } from './EmailRecruitmentBar';

const email = {
  id: 'email-1',
  accountId: 'acct-1',
  threadId: 'thread-1',
  messageId: '<msg-1@example.com>',
  subject: 'Technical Interview Invite',
  sender: 'Recruiter',
  senderEmail: 'hr@example.com',
  recipients: ['rahul@example.com'],
  cc: [],
  body: 'Interview scheduled.',
  snippet: 'Interview scheduled.',
  timestamp: 1_700_000_000,
  isRead: true,
  triageStatus: null,
  category: 'primary',
  mailbox: 'inbox',
  isSent: false,
  isStarred: false,
} as unknown as Email;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('EmailRecruitmentBar collapsible layout', () => {
  it('renders compact summary strip collapsed by default and expands details on toggle', async () => {
    await act(async () => {
      root.render(<EmailRecruitmentBar email={email} onOpenCandidate={() => {}} />);
    });

    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="recruitment-bar-toggle"]');
    expect(toggle).not.toBeNull();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(container.textContent).toContain('Rahul Sharma');
    expect(container.textContent).toContain('Acme Corp');
    expect(container.textContent).toContain('Senior Engineer (REQ-42)');
    expect(container.textContent).toContain('Interview Scheduled');
    expect(container.textContent).not.toContain('recruitment:emailBar.reclassify');

    await act(async () => {
      toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(container.textContent).toContain('recruitment:emailBar.reclassify');
    expect(container.textContent).toContain('recruitment:emailBar.print');
  });
});
