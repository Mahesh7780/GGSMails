import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAccountStore } from '@/stores/accountStore';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/components/DataLocation/DataLocationLine', () => ({ DataLocationLine: () => null }));
vi.mock('@/components/shared/LanguageSelect', () => ({ LanguageSelect: () => null }));
vi.mock('@/i18n', () => ({
  useUiLanguage: () => ({ language: 'en', setLanguage: vi.fn() }),
}));
vi.mock('@/lib/api', () => ({
  currentPlatform: () => 'windows',
  getOAuthReadiness: vi.fn(async () => ({
    gmailConfigured: true,
    outlookConfigured: false,
    pkceEnforced: true,
    loopbackRedirectValidated: true,
    gmailScopes: [],
    verificationStatusNote: 'Configured',
  })),
  updateAccountSyncFrom: vi.fn(async (id: string) => ({ id, email: 'user@example.com' })),
  processRecruitmentSyncBacklog: vi.fn(async () => ({ classified: 3, candidatesUpdated: 2 })),
}));

import * as api from '@/lib/api';
import { OnboardingWizard } from './OnboardingWizard';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  useAccountStore.setState({
    accounts: [],
    syncProgress: null,
    addAccount: vi.fn(async () => {
      const account = {
        id: 'acct-1',
        provider: 'gmail' as const,
        email: 'hr@example.com',
        name: 'HR',
        createdAt: 1,
        sortOrder: 0,
        enabled: true,
        syncFromTimestamp: null,
        color: 'blue' as const,
      };
      useAccountStore.setState({ accounts: [account] });
      return account;
    }),
    syncAccount: vi.fn(async () => {}),
    fetchAccounts: vi.fn(async () => {}),
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('OnboardingWizard 5-screen flow', () => {
  it('walks Welcome -> Gmail Connect -> Import History -> AI Classification -> Dashboard', async () => {
    const onComplete = vi.fn();
    await act(async () => {
      root.render(<OnboardingWizard currentLayout="full-width" onChangeLayout={() => {}} onComplete={onComplete} />);
    });

    // Screen 1: Welcome
    expect(container.textContent).toContain('auth:onboarding.flow.welcomeHeading');
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="onboarding-get-started"]')?.click();
    });

    // Screen 2: Gmail Connection
    expect(container.textContent).toContain('auth:onboarding.flow.gmailExplainTitle');
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="onboarding-connect-gmail"]')?.click();
    });
    expect(container.textContent).toContain('hr@example.com');
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="onboarding-next-3"]')?.click();
    });

    // Screen 3: Import History
    expect(container.textContent).toContain('auth:onboarding.flow.historyIntro');
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="onboarding-start-import"]')?.click();
    });
    expect(api.updateAccountSyncFrom).toHaveBeenCalled();

    // Screen 4: AI Classification
    expect(container.textContent).toContain('auth:onboarding.flow.aiIntro');
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="onboarding-run-ai"]')?.click();
    });
    expect(api.processRecruitmentSyncBacklog).toHaveBeenCalled();

    // Screen 5: Dashboard Ready
    expect(container.textContent).toContain('auth:onboarding.flow.readyHeading');
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="onboarding-open-dashboard"]')?.click();
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
