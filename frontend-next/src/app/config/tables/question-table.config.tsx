import React from "react";
import { HelpCircle, Award, TrendingUp } from "lucide-react";
import {
  TableConfig,
  ColumnConfig,
  FilterConfig,
  StatsConfig,
} from "../../../shared/components/DataTable/types";
import { Question, QuestionFilters } from "../../types/question";
import { questionIdOf } from "../../utils/question-tags";

export const subjectOf = (question: Question) =>
  question.product?.name || question.system?.product?.name || "";

const questionColumns: ColumnConfig<Question>[] = [
  {
    key: "questionId",
    label: "Question ID",
    sortable: true,
    width: "nowrap",
    render: (_value, row) => (
      <span className="text-sm font-semibold tabular-nums text-gray-900">{questionIdOf(row) || "-"}</span>
    ),
  },
  {
    key: "subject",
    label: "Subject",
    sortable: false,
    render: (_value, row) => <span className="text-sm text-gray-900">{subjectOf(row) || "-"}</span>,
  },
  {
    key: "system",
    label: "System",
    sortable: true,
    sortKey: "curriculum",
    render: (_value, row) => <span className="text-sm text-gray-900">{row.system?.name || "-"}</span>,
  },
  {
    key: "topic",
    label: "Topic",
    sortable: false,
    render: (_value, row) => (
      <div className="min-w-[11rem]">
        <div className="text-sm text-gray-900">{row.topic?.name || "-"}</div>
        {row.subtopic?.name && <div className="text-xs text-gray-500">{row.subtopic.name}</div>}
      </div>
    ),
  },
  {
    key: "question",
    label: "Question",
    sortable: true,
    render: (value) => (
      <div className="min-w-[16rem] max-w-lg text-sm font-medium text-gray-900 line-clamp-3">{value}</div>
    ),
  },
  {
    key: "difficulty",
    label: "Difficulty",
    sortable: true,
    render: (value) => {
      const difficultyColors: Record<string, string> = {
        easy: "bg-green-100 text-green-800",
        medium: "bg-yellow-100 text-yellow-800",
        hard: "bg-red-100 text-red-800",
      };
      return (
        <span
          className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
            difficultyColors[value] || "bg-gray-100 text-gray-800"
          }`}
        >
          {value}
        </span>
      );
    },
  },
  {
    key: "points",
    label: "Points",
    sortable: true,
    render: (value) => (
      <div className="flex items-center">
        <Award className="h-4 w-4 text-gray-400 mr-1" />
        <span className="text-sm font-medium text-gray-900">{value}</span>
      </div>
    ),
  },
  {
    key: "choices",
    label: "Choices",
    sortable: false,
    render: (value) => {
      const choices = Array.isArray(value) ? value : [];
      return (
        <span className="text-sm text-gray-900">{choices.length}</span>
      );
    },
  },
  {
    key: "isActive",
    label: "Status",
    sortable: true,
    render: (value) => {
      return (
        <span
          className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
            value
              ? "bg-green-100 text-green-800"
              : "bg-red-100 text-red-800"
          }`}
        >
          {value ? "Active" : "Inactive"}
        </span>
      );
    },
  },
  {
    key: "createdAt",
    label: "Created",
    sortable: true,
    render: (value) => {
      return new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(new Date(value));
    },
  },
];

const questionFilterConfig: FilterConfig<QuestionFilters> = {
  fields: [
    {
      key: "status",
      label: "Status",
      type: "select",
      options: [
        { value: "ACTIVE", label: "Active" },
        { value: "INACTIVE", label: "Inactive" },
      ],
    },
    {
      key: "difficulty",
      label: "Difficulty",
      type: "select",
      options: [
        { value: "easy", label: "Easy" },
        { value: "medium", label: "Medium" },
        { value: "hard", label: "Hard" },
      ],
    },
    {
      key: "dateFrom",
      label: "Date",
      type: "dateRange",
    },
  ],
  layout: "grid",
  showActiveFilters: true,
};

const getQuestionStats = async () => {
  const { QuestionsService } = await import("../../services/questions/questions.service");
  const service = new QuestionsService();
  return service.getQuestionStats();
};

const questionStatsConfig: StatsConfig = {
  cards: [
    {
      key: "total",
      label: "Total Questions",
      icon: <HelpCircle className="h-8 w-8" />,
      getValue: (stats) => stats?.total || 0,
    },
    {
      key: "active",
      label: "Active",
      icon: <TrendingUp className="h-8 w-8" />,
      getValue: (stats) => stats?.active || 0,
    },
    {
      key: "inactive",
      label: "Inactive",
      icon: <HelpCircle className="h-8 w-8" />,
      getValue: (stats) => stats?.inactive || 0,
    },
  ],
  getStats: getQuestionStats,
};

export const questionTableConfig: TableConfig<Question, QuestionFilters> = {
  title: "Question Management",
  description: "Manage questions and their answers",
  columns: questionColumns,
  searchPlaceholder: "Search by Question ID, system, topic, title or any word of the question",
  rowGroups: {
    sortKey: "curriculum",
    path: (row) => [
      subjectOf(row) || "No subject",
      row.system?.name || "No system",
      row.topic?.name || "No topic",
    ],
  },
  filterConfig: questionFilterConfig,
  stats: questionStatsConfig,
  emptyStateIcon: (
    <HelpCircle className="mx-auto h-12 w-12 text-gray-400 mb-4" />
  ),
  emptyStateMessage: "No questions found",
  addButtonLabel: "Add Question",
};

