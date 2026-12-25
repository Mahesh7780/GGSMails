const CATEGORY_BADGES: Record<string, string> = {
  Assessments: 'bg-purple-50 text-purple-700 border-purple-200',
  Interviews: 'bg-blue-50 text-blue-700 border-blue-200',
  Screening: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  Acknowledgement: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Background Verification': 'bg-amber-50 text-amber-700 border-amber-200',
  Rejection: 'bg-rose-50 text-rose-700 border-rose-200',
  'Offer Letter': 'bg-green-50 text-green-700 border-green-200',
  Onboarding: 'bg-teal-50 text-teal-700 border-teal-200',
  'Application Received': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Other: 'bg-gray-100 text-gray-700 border-gray-200',
};

const STATUS_BADGES: Record<string, string> = {
  'Application Received': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Screening: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  'Assessment Pending': 'bg-purple-50 text-purple-700 border-purple-200',
  'Assessment Completed': 'bg-purple-100 text-purple-800 border-purple-200',
  'Interview Scheduled': 'bg-blue-50 text-blue-700 border-blue-200',
  'Interview Completed': 'bg-blue-100 text-blue-800 border-blue-200',
  'BGV Pending': 'bg-amber-50 text-amber-700 border-amber-200',
  'BGV Completed': 'bg-amber-100 text-amber-800 border-amber-200',
  'Offer Released': 'bg-green-50 text-green-700 border-green-200',
  Onboarding: 'bg-teal-50 text-teal-700 border-teal-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  'On Hold': 'bg-gray-100 text-gray-700 border-gray-200',
};

const SYNC_BADGES: Record<string, string> = {
  synced: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  syncing: 'bg-blue-50 text-blue-700 border-blue-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  reauth_required: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function categoryBadgeClass(category: string): string {
  return CATEGORY_BADGES[category] ?? CATEGORY_BADGES.Other;
}

export function statusBadgeClass(status: string): string {
  return STATUS_BADGES[status] ?? 'bg-gray-100 text-gray-700 border-gray-200';
}

export function syncBadgeClass(syncStatus: string): string {
  return SYNC_BADGES[syncStatus] ?? SYNC_BADGES.synced;
}
