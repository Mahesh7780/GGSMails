import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tauri-apps/plugin-shell', () => ({ open: vi.fn(async () => {}) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
vi.mock('@/lib/api', () => ({
  getConnectedAccountsPrivacyStatus: vi.fn(async () => [
    {
      accountId: 'acc-1',
      email: 'alice@gmail.com',
      name: 'Alice',
      provider: 'gmail',
      enabled: true,
      isDisconnected: false,
      hasStoredCredentials: true,
      canRevokeAtProvider: true,
      emailCount: 12,
      attachmentCount: 2,
      cacheSizeBytes: 4096,
    },
    {
      accountId: 'acc-2',
      email: 'bob@gmail.com',
      name: 'Bob',
      provider: 'gmail',
      enabled: true,
      isDisconnected: false,
      hasStoredCredentials: true,
      canRevokeAtProvider: true,
      emailCount: 5,
      attachmentCount: 0,
      cacheSizeBytes: 0,
    },
  ]),
  disconnectAccount: vi.fn(async () => ({
    accountId: 'acc-1',
    revokedAtProvider: true,
    revocationError: null,
    credentialsCleared: true,
    localDataPreserved: true,
    manualRevocationNotice: null,
  })),
  clearAccountCache: vi.fn(async () => ({
    accountId: 'acc-1',
    bytesCleared: 4096,
    syncCursorsReset: true,
  })),
  deleteAccountLocalData: vi.fn(async () => ({
    accountId: 'acc-1',
    emailsDeleted: 12,
    attachmentsDeleted: 2,
    bytesCleared: 4096,
    accountRecordRemoved: false,
  })),
  listAccounts: vi.fn(async () => []),
}));

import * as api from '@/lib/api';
import { ConnectedAccountsPrivacySection } from './ConnectedAccountsPrivacySection';
import { PrivacyDataUsageSection } from './PrivacyDataUsageSection';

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
  vi.clearAllMocks();
});

describe('ConnectedAccountsPrivacySection', () => {
  it('separates disconnect from local data deletion with confirmation dialogs', async () => {
    await act(async () => {
      root.render(<ConnectedAccountsPrivacySection />);
    });

    expect(container.textContent).toContain('alice@gmail.com');
    expect(container.textContent).toContain('bob@gmail.com');

    const disconnectBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Disconnect & Revoke Access'),
    );
    await act(async () => disconnectBtn?.click());
    expect(container.textContent).toContain('Local emails are preserved.');

    const confirmBtn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Disconnect Account');
    await act(async () => confirmBtn?.click());

    expect(api.disconnectAccount).toHaveBeenCalledWith('acc-1', true);
    expect(api.deleteAccountLocalData).not.toHaveBeenCalled();
  });

  it('requires confirmation before deleting local data', async () => {
    await act(async () => {
      root.render(<ConnectedAccountsPrivacySection />);
    });

    const deleteBtn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Delete Local Data');
    await act(async () => deleteBtn?.click());
    expect(container.textContent).toContain('Delete local data for alice@gmail.com?');
    expect(container.textContent).toContain('other connected Gmail accounts');

    const confirmBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Delete Local Data' && b.className.includes('bg-red-600'),
    );
    await act(async () => confirmBtn?.click());
    expect(api.deleteAccountLocalData).toHaveBeenCalledWith('acc-1', false);
  });
});

describe('PrivacyDataUsageSection', () => {
  it('displays the exact Google Limited Use statement verbatim', async () => {
    await act(async () => {
      root.render(<PrivacyDataUsageSection />);
    });

    expect(container.textContent).toContain(
      'The use of information received from Google Workspace APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.',
    );
    expect(container.textContent).toContain('mahesh7780376316@gmail.com');
  });
});
