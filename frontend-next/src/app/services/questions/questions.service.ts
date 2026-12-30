import { BaseDataService } from "../base/base-data.service";
import {
  PaginatedResponse,
  CreateResponse,
  UpdateResponse,
} from "../base/api-types";
import { Question, QuestionQueryParams, CreateQuestionDto, UpdateQuestionDto } from "../../types/question";
import {
  compressImageForUpload,
  formatFileSize,
} from "../../utils/compress-image-for-upload";

export class QuestionsService extends BaseDataService<
  Question,
  QuestionQueryParams,
  CreateQuestionDto,
  UpdateQuestionDto
> {
  protected readonly endpoint = "/questions";

  /**
   * Get questions with optional filtering and pagination
   */
  async getQuestions(
    params?: QuestionQueryParams
  ): Promise<PaginatedResponse<Question> | Question[]> {
    return this.getAll(params);
  }

  /**
   * Get a specific question by ID
   */
  async getQuestion(id: string, questionPaperId?: string): Promise<Question> {
    return this.get(`${this.endpoint}/${id}`, questionPaperId ? { questionPaperId } : undefined);
  }

  /** All questions of a test in their order, in one request. */
  async getQuestionsOfPaper(questionPaperId: string): Promise<Question[]> {
    return this.get(`${this.endpoint}/by-paper/${encodeURIComponent(questionPaperId)}`);
  }

  /**
   * Create a new question
   */
  async createQuestion(
    questionData: CreateQuestionDto
  ): Promise<CreateResponse | Question> {
    return this.create(questionData);
  }

  /**
   * Update an existing question
   */
  async updateQuestion(
    id: string,
    questionData: UpdateQuestionDto
  ): Promise<UpdateResponse | Question> {
    return this.update(id, questionData);
  }

  /**
   * Get question statistics
   */
  async getQuestionStats(): Promise<{
    total: number;
    active: number;
    inactive: number;
    byDifficulty: Record<string, number>;
  }> {
    return this.get(`${this.endpoint}/stats`);
  }

  /**
   * Upload an image for question content
   */
  async uploadImage(file: File): Promise<{ url: string }> {
    const prepared = await compressImageForUpload(file);
    const formData = new FormData();
    formData.append("image", prepared);

    // Same-origin proxy avoids Next.js 1MB API limit and nginx/Nest routing quirks in production
    const url =
      typeof window !== "undefined"
        ? "/api/questions/upload-image"
        : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:43817"}${this.endpoint}/upload-image`;

    const token = typeof window !== "undefined" ? localStorage.getItem("authToken") : null;

    const response = await fetch(url, {
      method: "POST",
      headers: token
        ? {
            Authorization: `Bearer ${token}`,
          }
        : {},
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      if (response.status === 413) {
        throw new Error(
          `Image is too large (${formatFileSize(prepared.size)} compressed, was ${formatFileSize(file.size)}). Add nginx location for /api/questions/upload-image → port 3001, then rebuild frontend.`
        );
      }
      throw new Error(
        (errorData as { message?: string }).message ||
          `Failed to upload image: ${response.status}`
      );
    }

    return response.json();
  }

  /**
   * Get hierarchical data for test creation (systems, topics, subtopics with question counts)
   */
  async getTestCreationData(params?: {
    pool?: "unused" | "marked" | "incorrect" | "correct" | "omitted";
    marked?: boolean;
  }): Promise<{
    systems: Array<{
      id: string;
      name: string;
      description?: string;
      order: number;
      count: number;
      topics: Array<{
        id: string;
        name: string;
        description?: string;
        order: number;
        count: number;
        subtopics: Array<{
          id: string;
          name: string;
          description?: string;
          order: number;
          count: number;
        }>;
      }>;
    }>;
  }> {
    const queryParams: Record<string, string> = {};
    if (params?.pool) {
      queryParams.pool = params.pool;
    }
    if (params?.marked !== undefined) {
      queryParams.marked = params.marked.toString();
    }
    return this.get(`${this.endpoint}/test-creation-data`, queryParams);
  }

  /** Add questions to one more category, or take them out of it. */
  async assignCategory(
    questionIds: string[],
    categoryId: string,
    action: "add" | "remove"
  ): Promise<{ changed: number; category: string }> {
    return this.post(`${this.endpoint}/assign-category`, { questionIds, categoryId, action });
  }

  /**
   * Get filtered questions for test taking based on systems, topics, subtopics, and question pool
   */
  async getFilteredQuestions(params: {
    systemIds?: string[];
    topicIds?: string[];
    subtopicIds?: string[];
    pool?: "unused" | "incorrect" | "correct" | "omitted";
    marked?: boolean;
    limit?: number;
    /** For a new exam: leaves out the right answers and explanations. */
    hideAnswers?: boolean;
  }): Promise<Question[]> {
    const queryParams: Record<string, any> = {};
    
    if (params.systemIds && params.systemIds.length > 0) {
      queryParams.systemIds = params.systemIds.join(",");
    }
    if (params.topicIds && params.topicIds.length > 0) {
      queryParams.topicIds = params.topicIds.join(",");
    }
    if (params.subtopicIds && params.subtopicIds.length > 0) {
      queryParams.subtopicIds = params.subtopicIds.join(",");
    }
    if (params.pool) {
      queryParams.pool = params.pool;
    }
    if (params.marked !== undefined) {
      queryParams.marked = params.marked.toString();
    }
    if (params.limit) {
      queryParams.limit = params.limit;
    }

    if (params.hideAnswers) {
      queryParams.hideAnswers = "true";
    }

    return this.get(`${this.endpoint}/filtered`, queryParams);
  }

  /**
   * Convert DOCX text content to Markdown using OpenAI GPT-4 (backend)
   */
  async convertDocxToMarkdown(htmlContent: string, imagePlaceholders: string[] = []): Promise<{ markdown: string }> {
    const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:43817";
    const url = `${API_BASE_URL}${this.endpoint}/convert-docx-to-markdown`;

    const token = typeof window !== "undefined" ? localStorage.getItem("authToken") : null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120000); // 2 minutes

    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          htmlContent,
          imagePlaceholders,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        throw new Error("DOCX conversion timed out. Please try a smaller document.")
      }
      throw error
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      if (response.status === 413) {
        throw new Error(
          "Document is too large to process. Try splitting it into smaller files or removing embedded images."
        );
      }
      throw new Error(errorData.message || `Failed to convert DOCX: ${response.status}`);
    }

    return response.json();
  }
}

