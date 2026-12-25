import { getCurrentWindow } from '@tauri-apps/api/window';
import { create } from 'zustand';
import * as api from '@/lib/api';

export const DEFAULT_APP_NAME = 'GGSMails';
export const APP_NAME_PREF_KEY = 'ui_app_name';

function normalizeAppName(raw: string | null | undefined): string {
  const trimmed = raw?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : DEFAULT_APP_NAME;
}

function applyWindowTitle(name: string): void {
  if (typeof document !== 'undefined') {
    document.title = name;
  }
  try {
    void getCurrentWindow()
      .setTitle(name)
      .catch(() => {});
  } catch {
    // Running in unit tests / browser without a Tauri window handle.
  }
}

interface BrandingState {
  appName: string;
  isLoading: boolean;
  init: () => Promise<void>;
  setAppName: (name: string) => Promise<void>;
  resetAppName: () => Promise<void>;
}

export const useBrandingStore = create<BrandingState>((set, get) => ({
  appName: DEFAULT_APP_NAME,
  isLoading: true,

  init: async () => {
    let resolved = DEFAULT_APP_NAME;
    try {
      resolved = normalizeAppName(await api.getPref(APP_NAME_PREF_KEY));
    } catch {
      // Fall back cleanly to DEFAULT_APP_NAME when prefs cannot be read.
    }
    applyWindowTitle(resolved);
    set({ appName: resolved, isLoading: false });
  },

  setAppName: async (name: string) => {
    const previous = get().appName;
    const normalized = normalizeAppName(name);
    applyWindowTitle(normalized);
    set({ appName: normalized });
    try {
      await api.setPref(APP_NAME_PREF_KEY, normalized);
    } catch (err) {
      applyWindowTitle(previous);
      set({ appName: previous });
      throw err;
    }
  },

  resetAppName: async () => {
    await get().setAppName(DEFAULT_APP_NAME);
  },
}));
