import { describe, expect, it } from 'vitest';
import { CANDIDATE_STATUSES, RECRUITMENT_CATEGORIES } from '@/types';
import { categoryBadgeClass, statusBadgeClass, syncBadgeClass } from './recruitmentColors';

describe('recruitmentColors', () => {
  it('returns distinct badge styling classes for every primary recruitment category', () => {
    for (const category of RECRUITMENT_CATEGORIES) {
      const cls = categoryBadgeClass(category);
      expect(cls).toContain('bg-');
      expect(cls).toContain('text-');
    }
    expect(categoryBadgeClass('Assessments')).toContain('purple');
    expect(categoryBadgeClass('Interviews')).toContain('blue');
    expect(categoryBadgeClass('Background Verification')).toContain('amber');
    expect(categoryBadgeClass('Rejection')).toContain('rose');
    expect(categoryBadgeClass('Offer Letter')).toContain('green');
  });

  it('falls back gracefully for unknown categories and statuses', () => {
    expect(categoryBadgeClass('CustomUnknown')).toContain('gray');
    expect(statusBadgeClass('CustomStatus')).toContain('gray');
    expect(syncBadgeClass('unknown')).toContain('emerald');
  });

  it('maps every candidate status to valid Tailwind classes', () => {
    for (const status of CANDIDATE_STATUSES) {
      const cls = statusBadgeClass(status);
      expect(cls.length).toBeGreaterThan(0);
      expect(cls).toContain('bg-');
    }
  });

  it('maps Gmail sync health states to semantic colors', () => {
    expect(syncBadgeClass('synced')).toContain('emerald');
    expect(syncBadgeClass('pending')).toContain('amber');
    expect(syncBadgeClass('syncing')).toContain('blue');
    expect(syncBadgeClass('failed')).toContain('red');
    expect(syncBadgeClass('reauth_required')).toContain('rose');
  });
});
