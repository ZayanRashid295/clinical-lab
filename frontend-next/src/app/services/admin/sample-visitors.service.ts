import { BaseApiService } from "../base/base-api.service";

export type VisitorStatus =
  | "FINISHED"
  | "IN_PROGRESS"
  | "STOPPED"
  | "OPENED"
  | "FORM_ONLY"
  | "NOT_RECORDED";

export type SamplePack = "fcps-medicine-and-allied" | "jcat-medicine-and-allied";

type Visit = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  graduatingYear: string | null;
  country: string | null;
  pack: SamplePack;
  createdAt: string;
  status: VisitorStatus;
  questionCount: number;
  answeredCount: number;
  correctCount: number;
  score: number | null;
};

/** One person; the visit shown is their latest one with activity. */
export type SampleVisitor = Visit & { visits: number; lastVisitAt: string; hasAccount: boolean };

export type SampleVisitorList = {
  data: SampleVisitor[];
  totals: { visitors: number; started: number; finished: number; averageScore: number | null };
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export type VisitorQuestion = {
  questionId: string;
  questionCode: string | null;
  systemName: string | null;
  topicName: string | null;
  correctLabel: string | null;
  selected: string | null;
  isCorrect: boolean | null;
  seconds: number | null;
};

export type SampleVisitorDetail = Visit & {
  startedAt: string | null;
  finishedAt: string | null;
  seconds: number;
  accountCreatedAt: string | null;
  questions: VisitorQuestion[];
  visits: Array<{ id: string; pack: SamplePack; createdAt: string }>;
};

export type SampleVisitorFilters = { pack?: SamplePack; days?: number; search?: string };

const EXPORT_PAGE = 100;

export class SampleVisitorsService extends BaseApiService {
  protected readonly endpoint = "/marketing/sample-visitors";

  list(params: SampleVisitorFilters & { page?: number; limit?: number }): Promise<SampleVisitorList> {
    return this.get(this.endpoint, { ...params, _t: Date.now() });
  }

  detail(id: string): Promise<SampleVisitorDetail> {
    return this.get(`${this.endpoint}/${encodeURIComponent(id)}`, { _t: Date.now() });
  }

  /** Everyone who matches the filters, page by page. */
  async all(filters: SampleVisitorFilters): Promise<SampleVisitor[]> {
    const people = new Map<string, SampleVisitor>();
    for (let page = 1, pages = 1; page <= pages; page++) {
      const res = await this.list({ ...filters, page, limit: EXPORT_PAGE });
      // Someone who comes in meanwhile moves the pages: nobody is listed twice.
      for (const person of res.data) people.set(person.email, person);
      pages = res.pagination.totalPages;
    }
    return [...people.values()];
  }
}
