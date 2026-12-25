import { create } from 'zustand';
import * as api from '@/lib/api';
import type {
  AccountHealthSummary,
  CandidateFilterQuery,
  CandidatePage,
  CandidateProfile,
  CategorySummaryCard,
  RecruitmentAnalytics,
  RecruitmentSearchPage,
  RecruitmentSearchQuery,
  RecruitmentSettings,
} from '@/types';

export interface RecruitmentState {
  categoryCards: CategorySummaryCard[];
  analytics: RecruitmentAnalytics | null;
  accountHealth: AccountHealthSummary[];
  candidatesPage: CandidatePage | null;
  candidateFilter: CandidateFilterQuery;
  selectedCandidateId: string | null;
  selectedCandidateProfile: CandidateProfile | null;
  searchQuery: RecruitmentSearchQuery;
  searchResults: RecruitmentSearchPage | null;
  settings: RecruitmentSettings | null;
  isLoadingCards: boolean;
  isLoadingCandidates: boolean;
  isLoadingProfile: boolean;
  isLoadingSearch: boolean;
  isLoadingAnalytics: boolean;
  error: string | null;
}

export type RecruitmentAction =
  | { type: 'setCategoryCards'; cards: CategorySummaryCard[] }
  | { type: 'setAnalytics'; analytics: RecruitmentAnalytics }
  | { type: 'setAccountHealth'; summaries: AccountHealthSummary[] }
  | { type: 'setCandidateFilter'; patch: Partial<CandidateFilterQuery>; resetOffset?: boolean }
  | { type: 'resetCandidateFilter' }
  | { type: 'setCandidatesPage'; page: CandidatePage }
  | { type: 'selectCandidate'; candidateId: string | null }
  | { type: 'setCandidateProfile'; profile: CandidateProfile | null }
  | { type: 'setSearchQuery'; patch: Partial<RecruitmentSearchQuery>; resetOffset?: boolean }
  | { type: 'resetSearchQuery' }
  | { type: 'setSearchResults'; page: RecruitmentSearchPage }
  | { type: 'setSettings'; settings: RecruitmentSettings }
  | { type: 'setError'; error: string | null };

export const DEFAULT_CANDIDATE_FILTER: CandidateFilterQuery = {
  sortBy: 'newest',
  limit: 25,
  offset: 0,
};

export const DEFAULT_RECRUITMENT_SEARCH: RecruitmentSearchQuery = {
  readState: 'all',
  limit: 50,
  offset: 0,
};

export const INITIAL_RECRUITMENT_STATE: RecruitmentState = {
  categoryCards: [],
  analytics: null,
  accountHealth: [],
  candidatesPage: null,
  candidateFilter: { ...DEFAULT_CANDIDATE_FILTER },
  selectedCandidateId: null,
  selectedCandidateProfile: null,
  searchQuery: { ...DEFAULT_RECRUITMENT_SEARCH },
  searchResults: null,
  settings: null,
  isLoadingCards: false,
  isLoadingCandidates: false,
  isLoadingProfile: false,
  isLoadingSearch: false,
  isLoadingAnalytics: false,
  error: null,
};

export function recruitmentReducer(state: RecruitmentState, action: RecruitmentAction): RecruitmentState {
  switch (action.type) {
    case 'setCategoryCards':
      return { ...state, categoryCards: action.cards, error: null };
    case 'setAnalytics':
      return { ...state, analytics: action.analytics, error: null };
    case 'setAccountHealth':
      return { ...state, accountHealth: action.summaries, error: null };
    case 'setCandidateFilter':
      return {
        ...state,
        candidateFilter: {
          ...state.candidateFilter,
          ...action.patch,
          offset: action.resetOffset === false ? (action.patch.offset ?? state.candidateFilter.offset ?? 0) : 0,
        },
      };
    case 'resetCandidateFilter':
      return { ...state, candidateFilter: { ...DEFAULT_CANDIDATE_FILTER } };
    case 'setCandidatesPage':
      return { ...state, candidatesPage: action.page, error: null };
    case 'selectCandidate':
      return {
        ...state,
        selectedCandidateId: action.candidateId,
        selectedCandidateProfile:
          action.candidateId === null
            ? null
            : state.selectedCandidateProfile?.candidate.id === action.candidateId
              ? state.selectedCandidateProfile
              : null,
      };
    case 'setCandidateProfile':
      return { ...state, selectedCandidateProfile: action.profile, error: null };
    case 'setSearchQuery':
      return {
        ...state,
        searchQuery: {
          ...state.searchQuery,
          ...action.patch,
          offset: action.resetOffset === false ? (action.patch.offset ?? state.searchQuery.offset ?? 0) : 0,
        },
      };
    case 'resetSearchQuery':
      return { ...state, searchQuery: { ...DEFAULT_RECRUITMENT_SEARCH } };
    case 'setSearchResults':
      return { ...state, searchResults: action.page, error: null };
    case 'setSettings':
      return { ...state, settings: action.settings, error: null };
    case 'setError':
      return { ...state, error: action.error };
  }
}

export const selectTotalRecruitmentEmails = (state: RecruitmentState): number =>
  state.categoryCards.reduce((sum, c) => sum + c.emailCount, 0);

export const selectTotalUnreadRecruitmentEmails = (state: RecruitmentState): number =>
  state.categoryCards.reduce((sum, c) => sum + c.unreadCount, 0);

export const selectCategoryCard = (state: RecruitmentState, category: string): CategorySummaryCard | undefined =>
  state.categoryCards.find((c) => c.category === category);

export interface RecruitmentStore extends RecruitmentState {
  dispatch: (action: RecruitmentAction) => void;
  refreshCategoryCards: (accountId?: string | null) => Promise<void>;
  refreshAccountHealth: () => Promise<void>;
  refreshCandidates: (override?: Partial<CandidateFilterQuery>) => Promise<void>;
  openCandidateProfile: (candidateId: string) => Promise<void>;
  closeCandidateProfile: () => void;
  runSearch: (override?: Partial<RecruitmentSearchQuery>) => Promise<void>;
  refreshAnalytics: (accountId?: string | null) => Promise<void>;
  loadSettings: () => Promise<void>;
  saveSettings: (settings: RecruitmentSettings) => Promise<void>;
}

let cardsReqSeq = 0;
let candidatesReqSeq = 0;
let profileReqSeq = 0;
let searchReqSeq = 0;
let analyticsReqSeq = 0;

export const useRecruitmentStore = create<RecruitmentStore>((set, get) => ({
  ...INITIAL_RECRUITMENT_STATE,
  dispatch: (action) => set((state) => recruitmentReducer(state, action)),
  refreshCategoryCards: async (accountId) => {
    const seq = ++cardsReqSeq;
    set({ isLoadingCards: true });
    try {
      const cards = await api.getRecruitmentCategoryCards(accountId);
      if (seq !== cardsReqSeq) return;
      set((s) => ({ ...recruitmentReducer(s, { type: 'setCategoryCards', cards }), isLoadingCards: false }));
    } catch (e) {
      if (seq !== cardsReqSeq) return;
      set({ isLoadingCards: false, error: e instanceof Error ? e.message : String(e) });
    }
  },
  refreshAccountHealth: async () => {
    try {
      const summaries = await api.getAccountHealthSummaries();
      set((s) => recruitmentReducer(s, { type: 'setAccountHealth', summaries }));
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    }
  },
  refreshCandidates: async (override) => {
    const seq = ++candidatesReqSeq;
    if (override) {
      set((s) => recruitmentReducer(s, { type: 'setCandidateFilter', patch: override }));
    }
    set({ isLoadingCandidates: true });
    try {
      const page = await api.listRecruitmentCandidates(get().candidateFilter);
      if (seq !== candidatesReqSeq) return;
      set((s) => ({ ...recruitmentReducer(s, { type: 'setCandidatesPage', page }), isLoadingCandidates: false }));
    } catch (e) {
      if (seq !== candidatesReqSeq) return;
      set({ isLoadingCandidates: false, error: e instanceof Error ? e.message : String(e) });
    }
  },
  openCandidateProfile: async (candidateId) => {
    const seq = ++profileReqSeq;
    set((s) => ({ ...recruitmentReducer(s, { type: 'selectCandidate', candidateId }), isLoadingProfile: true }));
    try {
      const profile = await api.getCandidateProfile(candidateId);
      if (seq !== profileReqSeq || get().selectedCandidateId !== candidateId) return;
      set((s) => ({
        ...recruitmentReducer(
          s,
          profile ? { type: 'setCandidateProfile', profile } : { type: 'selectCandidate', candidateId: null },
        ),
        isLoadingProfile: false,
      }));
    } catch (e) {
      if (seq !== profileReqSeq) return;
      set({ isLoadingProfile: false, error: e instanceof Error ? e.message : String(e) });
    }
  },
  closeCandidateProfile: () => {
    profileReqSeq += 1;
    set((s) => recruitmentReducer(s, { type: 'selectCandidate', candidateId: null }));
  },
  runSearch: async (override) => {
    const seq = ++searchReqSeq;
    const queryToRun: RecruitmentSearchQuery = override ? { ...get().searchQuery, ...override } : get().searchQuery;
    set({ isLoadingSearch: true });
    try {
      const page = await api.searchRecruitmentEmails(queryToRun);
      if (seq !== searchReqSeq) return;
      set((s) => ({ ...recruitmentReducer(s, { type: 'setSearchResults', page }), isLoadingSearch: false }));
    } catch (e) {
      if (seq !== searchReqSeq) return;
      set({ isLoadingSearch: false, error: e instanceof Error ? e.message : String(e) });
    }
  },
  refreshAnalytics: async (accountId) => {
    const seq = ++analyticsReqSeq;
    set({ isLoadingAnalytics: true });
    try {
      const analytics = await api.getRecruitmentAnalytics(accountId);
      if (seq !== analyticsReqSeq) return;
      set((s) => ({ ...recruitmentReducer(s, { type: 'setAnalytics', analytics }), isLoadingAnalytics: false }));
    } catch (e) {
      if (seq !== analyticsReqSeq) return;
      set({ isLoadingAnalytics: false, error: e instanceof Error ? e.message : String(e) });
    }
  },
  loadSettings: async () => {
    try {
      const settings = await api.getRecruitmentSettings();
      set((s) => recruitmentReducer(s, { type: 'setSettings', settings }));
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    }
  },
  saveSettings: async (settings) => {
    await api.setRecruitmentSettings(settings);
    set((s) => recruitmentReducer(s, { type: 'setSettings', settings }));
  },
}));
