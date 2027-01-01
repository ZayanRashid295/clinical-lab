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

/** Since then the server records what visitors do in the sample. */
const RECORDING_SINCE = Date.parse("2026-12-31T05:50:00Z");

/** The server takes a visit without a contact number for one from before the recording. The number is optional now. */
function withStatus<T extends Visit>(visit: T): T {
  return visit.status === "NOT_RECORDED" && Date.parse(visit.createdAt) >= RECORDING_SINCE
    ? { ...visit, status: "FORM_ONLY" }
    : visit;
}

export class SampleVisitorsService extends BaseApiService {
  protected readonly endpoint = "/marketing/sample-visitors";

  async list(params: SampleVisitorFilters & { page?: number; limit?: number }): Promise<SampleVisitorList> {
    const res: SampleVisitorList = await this.get(this.endpoint, { ...params, _t: Date.now() });
    return { ...res, data: res.data.map(withStatus) };
  }

  async detail(id: string): Promise<SampleVisitorDetail> {
    return withStatus(await this.get(`${this.endpoint}/${encodeURIComponent(id)}`, { _t: Date.now() }));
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
