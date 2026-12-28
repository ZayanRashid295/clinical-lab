import { BaseDataService } from "../base/base-data.service";
import {
  PaginatedResponse,
  CreateResponse,
  UpdateResponse,
} from "../base/api-types";
import { QuestionPaper } from "../../types/assessment";
import {
  QuestionPaperQueryParams,
  CreateQuestionPaperDto,
  UpdateQuestionPaperDto,
} from "./question-papers.types";

export interface QuestionPoolStats {
  unused: number;
  incorrect: number;
  marked: number;
  omitted: number;
  correct: number;
  total: number;
}

/** The student's answers on one topic, over all finished tests. */
export interface TopicPerformance {
  topic: string;
  system: string | null;
  answered: number;
  correct: number;
}

export class QuestionPapersService extends BaseDataService<
  QuestionPaper,
  QuestionPaperQueryParams,
  CreateQuestionPaperDto,
  UpdateQuestionPaperDto
> {
  protected readonly endpoint = "/assessments";

  /**
   * Get question papers with optional filtering and pagination
   */
  async getQuestionPapers(
    params?: QuestionPaperQueryParams
  ): Promise<PaginatedResponse<QuestionPaper> | QuestionPaper[]> {
    return this.getAll(params);
  }

  /**
   * Get every matching question paper, not just the first page (latest first).
   */
  async getAllQuestionPapers(
    params?: Omit<QuestionPaperQueryParams, "page" | "limit">
  ): Promise<QuestionPaper[]> {
    const papers = new Map<string, QuestionPaper>();
    for (let page = 1; ; page++) {
      const response = await this.getQuestionPapers({ ...params, page, limit: 100 });
      const rows = Array.isArray(response) ? response : response.data ?? [];
      rows.forEach((paper) => papers.set(paper.id, paper));
      const totalPages = Array.isArray(response) ? 1 : response.pagination?.totalPages ?? 1;
      if (rows.length === 0 || page >= totalPages) return [...papers.values()];
    }
  }

  /**
   * Get a specific question paper by ID
   */
  async getQuestionPaper(id: string): Promise<QuestionPaper> {
    return this.getById(id);
  }

  /**
   * Create a new question paper
   */
  async createQuestionPaper(
    questionPaperData: CreateQuestionPaperDto
  ): Promise<CreateResponse | QuestionPaper> {
    return this.create(questionPaperData);
  }

  /**
   * Update an existing question paper
   */
  async updateQuestionPaper(
    id: string,
    questionPaperData: UpdateQuestionPaperDto
  ): Promise<UpdateResponse | QuestionPaper> {
    return this.update(id, questionPaperData);
  }

  /**
   * Get question paper statistics
   */
  async getQuestionPaperStats(): Promise<{
    total: number;
    active: number;
    inactive: number;
    byType: Record<string, number>;
  }> {
    return this.get(`${this.endpoint}/stats`);
  }

  async getTopicPerformance(): Promise<TopicPerformance[]> {
    return this.get(`${this.endpoint}/topic-performance`);
  }

  /**
   * Get user question pool statistics (unused, incorrect, marked, omitted, correct)
   */
  async getUserQuestionPoolStats(filters?: {
    systemIds?: string[];
    topicIds?: string[];
    subtopicIds?: string[];
    marked?: boolean;
  }): Promise<QuestionPoolStats> {
    const queryParams: Record<string, string> = {};
    
    if (filters?.systemIds && filters.systemIds.length > 0) {
      queryParams.systemIds = filters.systemIds.join(",");
    }
    if (filters?.topicIds && filters.topicIds.length > 0) {
      queryParams.topicIds = filters.topicIds.join(",");
    }
    if (filters?.subtopicIds && filters.subtopicIds.length > 0) {
      queryParams.subtopicIds = filters.subtopicIds.join(",");
    }
    if (filters?.marked !== undefined) {
      queryParams.marked = filters.marked.toString();
    }

    return this.get(`${this.endpoint}/question-pool/stats`, queryParams);
  }

  /**
   * Finish a test: saves the given answers, scores the whole test (skipped
   * questions count as wrong) and closes it for further answers.
   */
  async submitAssessment(
    id: string,
    payload: {
      userId: string;
      answers: Array<{
        questionPaperQuestionId: string;
        userAnswer: string;
        timeSpent?: number;
        markedForReview?: boolean;
      }>;
      notes?: string;
    }
  ): Promise<{
    message: string;
    results: {
      totalQuestions: number;
      correctAnswers: number;
      incorrectAnswers: number;
      score: number;
      percentage: number;
    };
    submittedAt: string;
  }> {
    return this.post(`${this.endpoint}/${id}/submit`, payload);
  }

  /**
   * Get assessment results for a question paper
   */
  async getAssessmentResults(id: string): Promise<{
    questionPaper: {
      id: string;
      name: string;
      type: string;
      timeLimit?: number;
      completedAt?: string | null;
      createdAt: string;
    };
    results: {
      totalQuestions: number;
      answeredQuestions: number;
      unansweredQuestions: number;
      correctAnswers: number;
      incorrectAnswers: number;
      score: number;
      percentage: number;
    };
    questions: Array<{
      id: string;
      order: number;
      question: any;
      userAnswer?: string;
      isCorrect?: boolean;
      timeSpent?: number;
      markedForReview: boolean;
    }>;
  }> {
    return this.get(`${this.endpoint}/${id}/results`);
  }
}

