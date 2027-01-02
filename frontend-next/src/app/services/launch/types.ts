// Shared TypeScript types for the launch modules.
// Mirrors the backend Prisma models.

// ─── Notifications ──────────────────────────────────────────────────────────
export interface AppNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  data?: Record<string, any> | null;
  isRead: boolean;
  isSent: boolean;
  sentAt?: string | null;
  readAt?: string | null;
  createdAt: string;
}

// ─── Achievements ───────────────────────────────────────────────────────────
export type AchievementMetric =
  | "QUESTIONS_ANSWERED"
  | "CORRECT_ANSWERS"
  | "TESTS_COMPLETED"
  | "STREAK_DAYS"
  | "STUDY_MINUTES"
  | "DISCUSSION_POSTS"
  | "AI_TUTOR_MESSAGES"
  | "STUDY_TASKS_COMPLETED"
  | "STUDY_GROUP_POSTS"
  | "MEDPREP_CONVERSATIONS"
  | "QUESTION_REPORTS_SUBMITTED"
  | "FEEDBACK_TICKETS_SUBMITTED"
  | "MOCK_EXAMS_COMPLETED"
  | "STUDY_GROUPS_JOINED";

export interface Achievement {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string;
  icon: string;
  points: number;
  threshold: number;
  metric: AchievementMetric;
  isActive: boolean;
}

export interface AchievementWithProgress extends Achievement {
  unlocked: boolean;
  unlockedAt: string | null;
  progress: number;
}

/** Points / level snapshot from GET /achievements/me */
export interface AchievementsOverview {
  points: {
    total: number;
    level: number;
    /** Points earned within the current level band (0 … pointsPerLevel-1) */
    pointsIntoLevel: number;
    pointsPerLevel: number;
    /** 0–100 progress toward the next level */
    progressToNextLevel: number;
    /** Total points required to reach the next level */
    nextLevelTotalPoints: number;
  };
  streak: {
    current: number;
    longest: number;
    lastActiveDate: string | null;
    /** Whether today already counts for the streak. */
    studiedToday?: boolean;
  };
  counts: { unlocked: number; total: number };
  /** Place on the leaderboard, also when it is below the rows shown. */
  /** Null for staff and for students without points. */
  rank?: number | null;
  items: AchievementWithProgress[];
  recent: Array<{
    id: string;
    unlockedAt: string;
    achievement: Achievement | null;
  }>;
}

export interface LeaderboardEntry {
  id?: string;
  userId: string;
  total: number;
  level: number;
  user?: UserLite;
}

// ─── Shared user shape (for display) ─────────────────────────────────────────
export interface UserLite {
  id: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  avatar?: string | null;
}

// ─── Discussions ────────────────────────────────────────────────────────────
export type DiscussionContext =
  | "GENERAL"
  | "QUESTION"
  | "TOPIC"
  | "SYSTEM"
  | "PRODUCT";

export type DiscussionVoteValue = 1 | 0 | -1;

export interface Discussion {
  id: string;
  authorId: string;
  author?: UserLite;
  title: string;
  body: string;
  context: DiscussionContext;
  questionId?: string | null;
  topicId?: string | null;
  systemId?: string | null;
  productId?: string | null;
  pinned: boolean;
  isClosed: boolean;
  upvotes: number;
  replyCount: number;
  lastActivityAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiscussionReply {
  id: string;
  discussionId: string;
  authorId: string;
  author?: UserLite;
  body: string;
  upvotes: number;
  isAnswer: boolean;
  createdAt: string;
}

export interface DiscussionWithReplies extends Discussion {
  replies: DiscussionReply[];
  /** The signed-in user's own vote; 0 when they have none. */
  myVote: DiscussionVoteValue;
}

// ─── AI Tutor ───────────────────────────────────────────────────────────────
export type AiTutorRole = "USER" | "ASSISTANT" | "SYSTEM";
export type AiTutorContext =
  | "GENERAL"
  | "QUESTION"
  | "TOPIC"
  | "SYSTEM"
  | "PRODUCT"
  | "STUDY_PLAN";

export interface AiTutorScore {
  id: string;
  name: string;
  /** The area it is part of, e.g. the system of a topic. */
  parent: string | null;
  answered: number;
  correct: number;
  percent: number;
  /** False while there are too few answers to call it strong or weak. */
  enough: boolean;
}

export interface AiTutorTrendPoint {
  at: string;
  answered: number;
  correct: number;
  percent: number;
}

export interface AiTutorPractice {
  name: string;
  detail: string;
  href: string;
}

/** What a reply shows below its text. */
export type AiTutorAttachment =
  | { type: "scores"; title: string; rows: Omit<AiTutorScore, "id">[] }
  | { type: "trend"; title: string; points: AiTutorTrendPoint[] }
  | ({ type: "practice" } & AiTutorPractice)
  | { type: "sources"; items: { label: string; href: string | null }[] }
  | { type: "general" };

/** Where the student stands, before they ask anything. */
export interface AiTutorStanding {
  overall: Pick<AiTutorScore, "answered" | "correct" | "percent" | "enough">;
  tests: number;
  trend: AiTutorTrendPoint[];
  systems: AiTutorScore[];
  weak: (AiTutorScore & { practice: AiTutorPractice | null })[];
  strong: AiTutorScore[];
}

export interface AiTutorConversation {
  id: string;
  userId: string;
  title: string;
  context: AiTutorContext;
  contextId?: string | null;
  pinned: boolean;
  archivedAt?: string | null;
  lastMessageAt: string;
  createdAt: string;
}

export interface AiTutorMessage {
  id: string;
  conversationId: string;
  role: AiTutorRole;
  content: string;
  attachments?: AiTutorAttachment[] | null;
  model?: string | null;
  tokensIn?: number | null;
  tokensOut?: number | null;
  createdAt: string;
}

export interface AiTutorConversationDetail extends AiTutorConversation {
  messages: AiTutorMessage[];
}

// ─── Mock Exams ─────────────────────────────────────────────────────────────
export interface MockExam {
  id: string;
  title: string;
  description?: string | null;
  totalQuestions: number;
  durationMinutes: number;
  /** What a student gets now; fewer than planned while questions are missing. */
  actualQuestions?: number;
  actualMinutes?: number;
  difficulty: string;
  productId?: string | null;
  systemIds?: string[] | null;
  topicIds?: string[] | null;
  isPublished: boolean;
  createdAt: string;
}

export type MockExamAttemptStatus = "IN_PROGRESS" | "COMPLETED" | "ABANDONED";

export interface MockExamAttempt {
  id: string;
  mockExamId: string;
  userId: string;
  questionPaperId?: string | null;
  status: MockExamAttemptStatus;
  startedAt: string;
  completedAt?: string | null;
  totalQuestions: number;
  correctAnswers: number;
  scorePercent: number;
  timeSpentSeconds: number;
  /** Null when the attempt has no saved test. */
  answeredQuestions?: number | null;
  /** When the time of an open exam runs out. */
  endsAt?: string | null;
  mockExam?: MockExam;
}

// ─── Study Groups ───────────────────────────────────────────────────────────
export interface StudyGroup {
  id: string;
  name: string;
  description?: string | null;
  category: string;
  icon: string;
  color: string;
  isPrivate: boolean;
  inviteCode?: string | null;
  ownerId: string;
  owner?: UserLite;
  memberCount: number;
  /** Whether the signed-in user is in the group. */
  isMember: boolean;
  createdAt: string;
}

export interface StudyGroupMember {
  id: string;
  groupId: string;
  userId: string;
  user?: UserLite;
  role: "OWNER" | "ADMIN" | "MEMBER";
  joinedAt: string;
}

export interface StudyGroupPost {
  id: string;
  groupId: string;
  authorId: string;
  author?: UserLite;
  body: string;
  attachmentUrl?: string | null;
  pinned: boolean;
  createdAt: string;
}

export interface StudyGroupDetail extends StudyGroup {
  members: StudyGroupMember[];
  /** The newest messages; older ones come from `listPosts`. */
  posts: StudyGroupPost[];
  pinnedPosts: StudyGroupPost[];
}

// ─── Goals ──────────────────────────────────────────────────────────────────
export type GoalMetric =
  | "QUESTIONS_ANSWERED"
  | "CORRECT_ANSWERS"
  | "STUDY_MINUTES"
  | "NOTES_CREATED"
  | "TESTS_COMPLETED";

export type GoalPeriod = "DAILY" | "WEEKLY" | "MONTHLY";

export interface Goal {
  id: string;
  userId: string;
  title: string;
  description?: string | null;
  metric: GoalMetric;
  target: number;
  period: GoalPeriod;
  startDate: string;
  endDate?: string | null;
  isActive: boolean;
  reminderEnabled: boolean;
  reminderHour: number;
  createdAt: string;
}

export interface GoalWithProgress extends Goal {
  currentBucket: string;
  currentValue: number;
  achievedThisBucket: boolean;
}

export interface GoalProgressEntry {
  id: string;
  goalId: string;
  userId: string;
  bucket: string;
  value: number;
  achieved: boolean;
  achievedAt?: string | null;
}

export interface GoalDetail extends Goal {
  history: GoalProgressEntry[];
}

// ─── Feedback ───────────────────────────────────────────────────────────────
export type FeedbackCategory =
  | "GENERAL"
  | "BUG"
  | "FEATURE_REQUEST"
  | "CONTENT"
  | "BILLING"
  | "ACCOUNT";

export type FeedbackPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export type FeedbackStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "WAITING_USER"
  | "RESOLVED"
  | "CLOSED";

export interface FeedbackTicket {
  id: string;
  userId: string;
  user?: UserLite;
  subject: string;
  body: string;
  category: FeedbackCategory;
  priority: FeedbackPriority;
  status: FeedbackStatus;
  attachmentUrl?: string | null;
  assigneeId?: string | null;
  assignee?: UserLite | null;
  closedAt?: string | null;
  lastReplyAt: string;
  createdAt: string;
}

export interface FeedbackReply {
  id: string;
  ticketId: string;
  authorId: string;
  author?: UserLite;
  isStaff: boolean;
  body: string;
  attachmentUrl?: string | null;
  createdAt: string;
}

export interface FeedbackTicketDetail extends FeedbackTicket {
  replies: FeedbackReply[];
}

// ─── Question Reports ───────────────────────────────────────────────────────
export type QuestionReportReason =
  | "INCORRECT_ANSWER"
  | "TYPO"
  | "UNCLEAR"
  | "OUTDATED"
  | "DUPLICATE"
  | "OFFENSIVE"
  | "OTHER";

export type QuestionReportStatus =
  | "OPEN"
  | "TRIAGED"
  | "ACCEPTED"
  | "REJECTED"
  | "RESOLVED";

export interface QuestionReport {
  id: string;
  questionId: string;
  /** The start of the question; null when it was deleted. */
  question: { text: string; number: string | null } | null;
  reporterId: string;
  reporter?: UserLite;
  reason: QuestionReportReason;
  details?: string | null;
  status: QuestionReportStatus;
  resolverId?: string | null;
  resolution?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
}
