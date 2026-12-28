// Assessment Management Types (Question Papers)

/**
 * "timed" has a time limit. "exam" and "mock" reveal nothing until they are
 * finished; "exam" may have a time limit, "mock" always does.
 */
export type QuestionPaperType = "practice" | "timed" | "exam" | "mock" | "assessment";

export interface QuestionPaper {
  id: string;
  userId: string;
  name: string;
  description?: string;
  type: QuestionPaperType;
  totalQuestions: number;
  timeLimit?: number;
  isActive: boolean;
  /** When the student finished the test; skipped questions then count as wrong. */
  completedAt?: string | null;
  /** Time left in an open test with a clock; null for every other test. */
  remainingSeconds?: number | null;
  /** Questions with an answer; sent with the list of tests. */
  answeredCount?: number;
  /** Right answers; sent with the list of tests, null while an exam is open. */
  correctCount?: number | null;
  /** Names of the subjects and systems its questions are from; sent with the list of tests. */
  subjects?: string[];
  systems?: string[];
  /** When the time of an open test runs out; sent with the list of tests. */
  endsAt?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  _count?: {
    questionPaperQuestions: number;
  };
}

// Query Parameters
export interface QuestionPaperQueryParams {
  page?: number;
  limit?: number;
  sortBy?: "createdAt" | "updatedAt" | "name" | "type" | "isActive";
  sortOrder?: "asc" | "desc";
  search?: string;
  status?: "ACTIVE" | "INACTIVE";
  type?: QuestionPaperType;
  userId?: string;
  dateFrom?: string;
  dateTo?: string;
}

// Create DTOs
export interface CreateQuestionPaperDto {
  userId: string;
  name: string;
  description?: string;
  type?: QuestionPaperType;
  totalQuestions?: number;
  timeLimit?: number;
  isActive?: boolean;
}

export interface UpdateQuestionPaperDto {
  userId?: string;
  name?: string;
  description?: string;
  type?: QuestionPaperType;
  totalQuestions?: number;
  timeLimit?: number;
  isActive?: boolean;
}

// Filter interfaces
export interface QuestionPaperFilters extends QuestionPaperQueryParams {}

