// Question Management Types

export interface Question {
  id: string;
  subtopicId?: string;
  topicId?: string;
  title?: string;
  /** Holds the Question Id, see `questionIdOf`. */
  tags?: unknown;
  product?: { id: string; name: string } | null;
  system?: { id: string; name: string; product?: { id: string; name: string } | null } | null;
  question: string;
  explanation?: string;
  difficulty: "easy" | "medium" | "hard";
  points: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  topic?: {
    id: string;
    name: string;
    system?: {
      id: string;
      name: string;
      product?: {
        id: string;
        name: string;
      };
    };
  };
  subtopic?: { id: string; name: string } | null;
  choices?: QuestionChoice[];
}

export interface QuestionChoice {
  id: string;
  questionId: string;
  text: string;
  isCorrect: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
  question?: {
    id: string;
    question: string;
    topic?: {
      id: string;
      name: string;
    };
  };
}

// Query Parameters
export interface QuestionQueryParams {
  page?: number;
  limit?: number;
  /** "curriculum" is the order of the source files: subject, system, topic, Question Id. */
  sortBy?:
    | "createdAt"
    | "updatedAt"
    | "question"
    | "difficulty"
    | "points"
    | "isActive"
    | "curriculum"
    | "questionId";
  sortOrder?: "asc" | "desc";
  search?: string;
  status?: "ACTIVE" | "INACTIVE";
  difficulty?: "easy" | "medium" | "hard";
  topicId?: string;
  systemId?: string;
  systemName?: string;
  summary?: boolean;
  dateFrom?: string;
  dateTo?: string;
  _t?: string | number; // Cache buster parameter
  /** Backend returns all rows (ignores page/limit). */
  listAll?: boolean;
}

export interface QuestionChoiceQueryParams {
  page?: number;
  limit?: number;
  sortBy?: "createdAt" | "updatedAt" | "order";
  sortOrder?: "asc" | "desc";
  questionId?: string;
  isCorrect?: boolean;
  dateFrom?: string;
  dateTo?: string;
}

// Create DTOs
export interface CreateQuestionDto {
  subtopicId?: string;
  topicId?: string;
  question: string;
  explanation?: string;
  difficulty?: "easy" | "medium" | "hard";
  points?: number;
  isActive?: boolean;
  isDemo?: boolean;
  demoPack?: string | null;
  explanationBlocks?: Array<{
    type: "TEXT" | "TABLE" | "IMAGES";
    order?: number;
    data: any;
  }>;
  perAnswerExplanations?: Record<
    string,
    Array<{
      type: "TEXT" | "TABLE" | "IMAGES";
      order?: number;
      data: any;
    }>
  >;
  questionStemBlocks?: Array<{
    type: "TEXT" | "IMAGES" | "TABLE";
    order?: number;
    data: any;
  }>;
  choices?: Array<{
    text: string;
    isCorrect: boolean;
    order: number;
  }>;
  /** Unique per save; sending it again returns the question already created. */
  saveKey?: string;
}
export interface UpdateQuestionDto {
  subtopicId?: string;
  topicId?: string;
  question?: string;
  explanation?: string;
  difficulty?: "easy" | "medium" | "hard";
  points?: number;
  isActive?: boolean;
  isDemo?: boolean;
  demoPack?: string | null;
}

export interface CreateQuestionChoiceDto {
  questionId: string;
  text: string;
  isCorrect: boolean;
  order?: number;
}

export interface UpdateQuestionChoiceDto {
  text?: string;
  isCorrect?: boolean;
  order?: number;
}

// Filter interfaces
export interface QuestionFilters extends QuestionQueryParams {}
export interface QuestionChoiceFilters extends QuestionChoiceQueryParams {}

