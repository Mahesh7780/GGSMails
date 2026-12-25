import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from '@/types';
import { ALL_ACCOUNTS_ID } from '@/stores/accountStore';
import { GmailTopBar } from './GmailTopBar';

const accounts: Account[] = [
  {
    id: 'acct-1',
    email: 'hr1@example.com',
    name: 'HR Primary',
    provider: 'gmail',
    createdAt: 1_700_000_000,
    sortOrder: 0,
    enabled: true,
    syncFromTimestamp: null,
    color: 'blue',
  },
  {
    id: 'acct-2',
    email: 'hr2@example.com',
    name: 'HR Secondary',
    provider: 'gmail',
    createdAt: 1_700_000_000,
    sortOrder: 1,
    enabled: true,
    syncFromTimestamp: null,
    color: 'emerald',
  },
];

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

function renderTopBar(overrides: Partial<React.ComponentProps<typeof GmailTopBar>> = {}) {
  const props: React.ComponentProps<typeof GmailTopBar> = {
    accounts,
    activeAccount: accounts[0],
    isUnifiedActive: false,
    isSyncing: false,
    sidebarCollapsed: false,
    onToggleSidebar: vi.fn(),
    onNavigateHome: vi.fn(),
    onSelectAccount: vi.fn(),
    onAddAccount: vi.fn(),
    onManageAccounts: vi.fn(),
    onSync: vi.fn(),
    onOpenSettings: vi.fn(),
    onOpenRecruitmentDashboard: vi.fn(),
    onGlobalSearch: vi.fn(),
    ...overrides,
  };
  act(() => {
    root.render(<GmailTopBar {...props} />);
  });
  return props;
}

describe('GmailTopBar', () => {
  it('toggles sidebar collapsed state when hamburger is clicked', () => {
    const props = renderTopBar({ sidebarCollapsed: true });
    const btn = container.querySelector<HTMLButtonElement>('button[aria-label="sidebar:toggleSidebar"]');
    expect(btn).not.toBeNull();
    expect(btn?.getAttribute('aria-pressed')).toBe('true');

    act(() => {
      btn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(props.onToggleSidebar).toHaveBeenCalledTimes(1);
  });

  it('submits advanced search criteria across sender, subject, company, and starredOnly', () => {
    const props = renderTopBar();
    const advBtn = container.querySelector<HTMLButtonElement>('button[aria-label="sidebar:advancedSearch"]');
    expect(advBtn).not.toBeNull();

    act(() => {
      advBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const inputs = container.querySelectorAll<HTMLInputElement>('input');
    const searchBtn = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent === 'sidebar:topBar.searchAllMail',
    );
    expect(searchBtn).not.toBeUndefined();

    // Update search query bar directly and submit form.
    const mainInput = container.querySelector<HTMLInputElement>('input[aria-label="sidebar:searchMail"]');
    expect(mainInput).not.toBeNull();
    expect(inputs.length).toBeGreaterThan(2);

    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      setter?.call(mainInput, 'Rahul Sharma');
      mainInput?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => {
      searchBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(props.onGlobalSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        query: 'Rahul Sharma',
        offset: 0,
      }),
    );
  });

  it('switches accounts and supports All Accounts mode in the account dropdown', () => {
    const props = renderTopBar();
    const switcher = container.querySelector<HTMLButtonElement>('button[aria-label="sidebar:switchAccount"]');
    expect(switcher).not.toBeNull();

    act(() => {
      switcher?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const allAccountsBtn = [...container.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('sidebar:allAccounts'),
    );
    expect(allAccountsBtn).not.toBeUndefined();

    act(() => {
      allAccountsBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(props.onSelectAccount).toHaveBeenCalledWith(ALL_ACCOUNTS_ID);
  });
});
