import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMock = vi.hoisted(() => ({
  getPref: vi.fn(),
  setPref: vi.fn(),
}));

vi.mock('@/lib/api', () => apiMock);
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ setTitle: vi.fn().mockResolvedValue(undefined) }),
}));

import { APP_NAME_PREF_KEY, DEFAULT_APP_NAME, useBrandingStore } from './brandingStore';

describe('useBrandingStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useBrandingStore.setState({ appName: DEFAULT_APP_NAME, isLoading: true });
  });

  it('defaults to GGSMails when preference is empty or missing', async () => {
    apiMock.getPref.mockResolvedValue(null);
    await useBrandingStore.getState().init();
    expect(useBrandingStore.getState().appName).toBe('GGSMails');
    expect(document.title).toBe('GGSMails');
  });

  it('persists custom workspace name and resets cleanly back to GGSMails', async () => {
    apiMock.setPref.mockResolvedValue(undefined);
    await useBrandingStore.getState().setAppName('Acme Recruiting');
    expect(apiMock.setPref).toHaveBeenCalledWith(APP_NAME_PREF_KEY, 'Acme Recruiting');
    expect(useBrandingStore.getState().appName).toBe('Acme Recruiting');
    expect(document.title).toBe('Acme Recruiting');

    await useBrandingStore.getState().resetAppName();
    expect(apiMock.setPref).toHaveBeenLastCalledWith(APP_NAME_PREF_KEY, 'GGSMails');
    expect(useBrandingStore.getState().appName).toBe('GGSMails');
  });
});
