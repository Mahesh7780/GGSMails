import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CANDIDATE_FILTER,
  DEFAULT_RECRUITMENT_SEARCH,
  INITIAL_RECRUITMENT_STATE,
  recruitmentReducer,
  selectCategoryCard,
  selectTotalRecruitmentEmails,
  selectTotalUnreadRecruitmentEmails,
  useRecruitmentStore,
} from './recruitmentStore';

const apiMock = vi.hoisted(() => ({
  getRecruitmentCategoryCards: vi.fn(),
  getAccountHealthSummaries: vi.fn(),
  listRecruitmentCandidates: vi.fn(),
  getCandidateProfile: vi.fn(),
  searchRecruitmentEmails: vi.fn(),
  getRecruitmentAnalytics: vi.fn(),
  getRecruitmentSettings: vi.fn(),
  updateRecruitmentSettings: vi.fn(),
}));

vi.mock('@/lib/api', () => apiMock);

describe('recruitmentReducer', () => {
  it('resets candidate offset when filters change unless explicitly kept', () => {
    const paged = recruitmentReducer(INITIAL_RECRUITMENT_STATE, {
      type: 'setCandidateFilter',
      patch: { offset: 50 },
      resetOffset: false,
    });
    expect(paged.candidateFilter.offset).toBe(50);

    const refiltered = recruitmentReducer(paged, {
      type: 'setCandidateFilter',
      patch: { search: 'rahul' },
    });
    expect(refiltered.candidateFilter.search).toBe('rahul');
    expect(refiltered.candidateFilter.offset).toBe(0);

    const reset = recruitmentReducer(refiltered, { type: 'resetCandidateFilter' });
    expect(reset.candidateFilter).toEqual(DEFAULT_CANDIDATE_FILTER);
  });

  it('resets search offset when search filters change and preserves when paginating', () => {
    const paged = recruitmentReducer(INITIAL_RECRUITMENT_STATE, {
      type: 'setSearchQuery',
      patch: { offset: 100 },
      resetOffset: false,
    });
    expect(paged.searchQuery.offset).toBe(100);

    const narrowed = recruitmentReducer(paged, {
      type: 'setSearchQuery',
      patch: { category: 'Assessments' },
    });
    expect(narrowed.searchQuery.category).toBe('Assessments');
    expect(narrowed.searchQuery.offset).toBe(0);

    const cleared = recruitmentReducer(narrowed, { type: 'resetSearchQuery' });
    expect(cleared.searchQuery).toEqual(DEFAULT_RECRUITMENT_SEARCH);
  });

  it('computes total and unread recruitment counts from category cards', () => {
    const state = recruitmentReducer(INITIAL_RECRUITMENT_STATE, {
      type: 'setCategoryCards',
      cards: [
        {
          category: 'Assessments',
          colorToken: 'amber',
          emailCount: 12,
          candidateCount: 8,
          unreadCount: 4,
          latestEmails: [],
        },
        {
          category: 'Interviews',
          colorToken: 'purple',
          emailCount: 5,
          candidateCount: 4,
          unreadCount: 1,
          latestEmails: [],
        },
      ],
    });
    expect(selectTotalRecruitmentEmails(state)).toBe(17);
    expect(selectTotalUnreadRecruitmentEmails(state)).toBe(5);
    expect(selectCategoryCard(state, 'Interviews')?.candidateCount).toBe(4);
  });
});

describe('useRecruitmentStore', () => {
  beforeEach(() => {
    useRecruitmentStore.setState(INITIAL_RECRUITMENT_STATE);
    vi.clearAllMocks();
  });

  it('loads category cards and candidate list via api wrappers', async () => {
    apiMock.getRecruitmentCategoryCards.mockResolvedValueOnce([
      {
        category: 'Screening',
        colorToken: 'cyan',
        emailCount: 3,
        candidateCount: 2,
        unreadCount: 2,
        latestEmails: [],
      },
    ]);
    await useRecruitmentStore.getState().refreshCategoryCards(null);
    expect(useRecruitmentStore.getState().categoryCards).toHaveLength(1);
    expect(useRecruitmentStore.getState().isLoadingCards).toBe(false);

    apiMock.listRecruitmentCandidates.mockResolvedValueOnce({
      total: 1,
      hasMore: false,
      items: [
        {
          candidateId: 'cand-1',
          applicationId: 'app-1',
          candidateName: 'Rahul Sharma',
          email: 'rahul@example.com',
          phone: null,
          company: 'Acme',
          jobRole: 'Backend Engineer',
          jobId: 'REQ-1',
          latestCategory: 'Assessments',
          accountEmail: 'hr1@company.com',
          accountId: 'acc-1',
          lastReceivedAt: 1733400000,
          status: 'Assessment Pending',
          suggestedStatus: null,
          nextAction: 'Review score',
          unreadCount: 1,
          totalEmails: 2,
          updatedAt: 1733400000,
        },
      ],
    });
    await useRecruitmentStore.getState().refreshCandidates({ search: 'Rahul' });
    expect(apiMock.listRecruitmentCandidates).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'Rahul', offset: 0 }),
    );
    expect(useRecruitmentStore.getState().candidatesPage?.items[0].candidateName).toBe('Rahul Sharma');
  });

  it('preserves pagination offset in runSearch and ignores stale out-of-order responses', async () => {
    useRecruitmentStore.getState().dispatch({ type: 'setSearchQuery', patch: { offset: 50 }, resetOffset: false });
    let resolveFirst!: (val: unknown) => void;
    const firstPromise = new Promise((res) => {
      resolveFirst = res;
    });
    apiMock.searchRecruitmentEmails.mockReturnValueOnce(firstPromise).mockResolvedValueOnce({
      total: 1,
      hasMore: false,
      items: [{ emailId: 'newest-mail' }],
    });

    const p1 = useRecruitmentStore.getState().runSearch({ category: 'Interviews' });
    const p2 = useRecruitmentStore.getState().runSearch({ category: 'Offer Letter' });

    await p2;
    resolveFirst({ total: 1, hasMore: false, items: [{ emailId: 'stale-mail' }] });
    await p1;

    expect(apiMock.searchRecruitmentEmails).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ offset: 50, category: 'Interviews' }),
    );
    expect(useRecruitmentStore.getState().searchResults?.items[0].emailId).toBe('newest-mail');
    expect(useRecruitmentStore.getState().searchQuery.offset).toBe(50);
  });
});
