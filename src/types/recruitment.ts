export const RECRUITMENT_CATEGORIES = [
  'Assessments',
  'Interviews',
  'Screening',
  'Acknowledgement',
  'Background Verification',
  'Rejection',
  'Offer Letter',
  'Onboarding',
  'Application Received',
  'Other',
] as const;

export type RecruitmentCategory = (typeof RECRUITMENT_CATEGORIES)[number];

export const CANDIDATE_STATUSES = [
  'Application Received',
  'Screening',
  'Assessment Pending',
  'Assessment Completed',
  'Interview Scheduled',
  'Interview Completed',
  'BGV Pending',
  'BGV Completed',
  'Offer Released',
  'Onboarding',
  'Rejected',
  'On Hold',
] as const;

export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];

export type EmailSyncState = 'syncing' | 'synced' | 'pending' | 'failed' | 'reauth_required';

export interface RecruitmentClassification {
  emailId: string;
  accountId: string;
  primaryCategory: RecruitmentCategory;
  secondaryTags: string[];
  confidence: number;
  method: string;
  reasoning: string;
  priority: string;
  isManualOverride: boolean;
  modelVersion: string;
  classifiedAt: number;
  updatedAt: number;
}

export interface ClassificationHistoryEntry {
  id: string;
  emailId: string;
  previousCategory: string | null;
  newCategory: string;
  confidence: number;
  method: string;
  changedBy: string;
  reason: string;
  createdAt: number;
}

export interface Candidate {
  id: string;
  fullName: string;
  normalizedEmail: string;
  email: string;
  phone: string | null;
  currentCompanyId: string | null;
  currentCompanyName: string | null;
  notesSummary: string;
  createdAt: number;
  updatedAt: number;
}

export interface CandidateApplication {
  id: string;
  candidateId: string;
  companyId: string | null;
  companyName: string;
  jobRole: string;
  jobId: string;
  status: CandidateStatus;
  suggestedStatus: string | null;
  suggestedStatusEmailId: string | null;
  suggestedStatusConfidence: number | null;
  nextAction: string;
  accountId: string | null;
  latestEmailId: string | null;
  latestCategory: string;
  lastReceivedAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface CandidateListRow {
  candidateId: string;
  applicationId: string | null;
  candidateName: string;
  email: string;
  phone: string | null;
  company: string;
  jobRole: string;
  jobId: string;
  latestCategory: string;
  accountId: string | null;
  accountEmail: string | null;
  lastReceivedAt: number;
  status: string;
  suggestedStatus: string | null;
  nextAction: string;
  unreadCount: number;
  totalEmails: number;
  updatedAt: number;
}

export interface CandidateFilterQuery {
  search?: string;
  category?: string;
  status?: string;
  accountId?: string;
  company?: string;
  jobRole?: string;
  jobId?: string;
  dateFrom?: number;
  dateTo?: number;
  unreadOnly?: boolean;
  sortBy?: 'newest' | 'oldest' | 'updated';
  limit?: number;
  offset?: number;
}

export interface CandidatePage {
  items: CandidateListRow[];
  total: number;
  hasMore: boolean;
}

export interface CandidateTimelineEntry {
  emailId: string;
  threadId: string;
  accountId: string;
  accountEmail: string;
  timestamp: number;
  category: string;
  confidence: number;
  subject: string;
  snippet: string;
  sender: string;
  senderEmail: string;
  isRead: boolean;
  isStarred: boolean;
  hasAttachments: boolean;
  applicationId: string | null;
  jobRole: string | null;
  companyName: string | null;
}

export interface CandidateNote {
  id: string;
  candidateId: string;
  applicationId: string | null;
  author: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface StatusHistoryEntry {
  id: string;
  candidateId: string;
  applicationId: string | null;
  previousStatus: string | null;
  newStatus: string;
  sourceEmailId: string | null;
  changedBy: string;
  note: string;
  createdAt: number;
}

export interface CandidateAttachmentItem {
  id: string;
  emailId: string;
  accountId: string;
  emailSubject: string;
  emailTimestamp: number;
  filename: string;
  mimeType: string;
  fileSize: number;
  filePath: string | null;
}

export interface CandidateProfile {
  candidate: Candidate;
  applications: CandidateApplication[];
  timeline: CandidateTimelineEntry[];
  notes: CandidateNote[];
  statusHistory: StatusHistoryEntry[];
  attachments: CandidateAttachmentItem[];
}

export interface CategoryEmailPreview {
  emailId: string;
  accountId: string;
  accountEmail: string;
  subject: string;
  senderEmail: string;
  candidateId: string | null;
  candidateName: string | null;
  companyName: string | null;
  timestamp: number;
  isRead: boolean;
  confidence: number;
}

export interface CategorySummaryCard {
  category: string;
  colorToken: string;
  emailCount: number;
  candidateCount: number;
  unreadCount: number;
  latestEmails: CategoryEmailPreview[];
}

export interface RecruitmentSearchQuery {
  query?: string;
  dateFrom?: number;
  dateTo?: number;
  accountId?: string;
  category?: string;
  categories?: string[];
  company?: string;
  candidateId?: string;
  jobRole?: string;
  jobId?: string;
  recruitmentStage?: string;
  candidateStatus?: string;
  readState?: 'all' | 'read' | 'unread';
  priority?: string;
  hasAttachment?: boolean;
  minConfidence?: number;
  sender?: string;
  recipient?: string;
  subject?: string;
  starredOnly?: boolean;
  limit?: number;
  offset?: number;
}

export interface RecruitmentEmailItem {
  emailId: string;
  threadId: string;
  accountId: string;
  accountEmail: string;
  subject: string;
  sender: string;
  senderEmail: string;
  recipients: string[];
  cc: string[];
  snippet: string;
  timestamp: number;
  isRead: boolean;
  isStarred: boolean;
  isImportant: boolean;
  mailbox: string;
  hasAttachments: boolean;
  primaryCategory: string;
  secondaryTags: string[];
  confidence: number;
  priority: string;
  syncStatus: EmailSyncState;
  candidateId: string | null;
  candidateName: string | null;
  applicationId: string | null;
  companyName: string | null;
  jobRole: string | null;
  jobId: string | null;
  candidateStatus: string | null;
  gmailLabels: string[];
}

export interface RecruitmentSearchPage {
  items: RecruitmentEmailItem[];
  total: number;
  hasMore: boolean;
}

export interface NameCountStat {
  name: string;
  count: number;
}

export interface AccountVolumeStat {
  accountId: string;
  accountEmail: string;
  emailCount: number;
  unreadCount: number;
  candidateCount: number;
}

export interface TimeBucketStat {
  bucket: string;
  count: number;
}

export interface RecentRecruitmentActivity {
  emailId: string;
  accountId: string;
  accountEmail: string;
  category: string;
  subject: string;
  candidateId: string | null;
  candidateName: string | null;
  companyName: string | null;
  timestamp: number;
}

export interface RecruitmentAnalytics {
  totalEmails: number;
  totalCandidates: number;
  totalApplications: number;
  pendingAssessments: number;
  upcomingInterviews: number;
  pendingBgv: number;
  byCategory: CategorySummaryCard[];
  byStage: NameCountStat[];
  byAccount: AccountVolumeStat[];
  byCompany: NameCountStat[];
  dailyVolume: TimeBucketStat[];
  weeklyVolume: TimeBucketStat[];
  recentActivity: RecentRecruitmentActivity[];
}

export interface GmailLabelInfo {
  accountId: string;
  labelId: string;
  name: string;
  labelType: string;
}

export interface AccountHealthSummary {
  accountId: string;
  email: string;
  name: string;
  provider: string;
  enabled: boolean;
  connectionStatus: string;
  syncStatus: EmailSyncState | string;
  lastSyncAt: number | null;
  lastError: string | null;
  totalEmails: number;
  unreadEmails: number;
  candidateCount: number;
  pendingSyncActions: number;
}

export interface SyncLogEntry {
  id: string;
  accountId: string;
  status: string;
  emailsSynced: number;
  emailsClassified: number;
  candidatesUpdated: number;
  errorMessage: string | null;
  startedAt: number;
  finishedAt: number | null;
}

export interface AuditLogEntry {
  id: string;
  accountId: string | null;
  actor: string;
  action: string;
  targetType: string;
  targetId: string;
  detailsJson: string;
  createdAt: number;
}

export interface RecruitmentSettings {
  autoClassifyOnSync: boolean;
  autoExtractCandidates: boolean;
  confidenceThreshold: number;
  syncRecruitmentLabelsToGmail: boolean;
  gmailPubsubTopic: string;
}

export interface EmailNote {
  id: string;
  emailId: string;
  author: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface RecruitmentSearchSuggestion {
  kind: string;
  label: string;
  value: string;
  subtitle: string;
}

export interface EmailRecruitmentDetail {
  emailId: string;
  accountId: string;
  classification: RecruitmentClassification | null;
  classificationHistory: ClassificationHistoryEntry[];
  candidate: Candidate | null;
  application: CandidateApplication | null;
  isImportant: boolean;
  syncStatus: EmailSyncState;
  lastSyncError: string | null;
  gmailLabels: GmailLabelInfo[];
  notes: EmailNote[];
}

export interface CandidateInput {
  fullName: string;
  email: string;
  phone?: string | null;
  companyName?: string | null;
  jobRole?: string | null;
  jobId?: string | null;
  status?: string | null;
  nextAction?: string | null;
  accountId?: string | null;
}

export interface CandidateExportResult {
  filename: string;
  mimeType: string;
  base64Data: string;
  rowCount: number;
}
