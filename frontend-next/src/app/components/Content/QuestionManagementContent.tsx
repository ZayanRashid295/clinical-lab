import React, { useCallback, useEffect, useMemo, useState } from "react";
import useQuestions from "../../../hooks/useQuestions";
import useQuestionStats from "../../../hooks/useQuestionStats";
import { Question, QuestionQueryParams } from "../../types/question";
import DataManagementContent from "../../../shared/components/DataTable/DataManagementContent";
import { questionTableConfig } from "../../config/tables/question-table.config";
import QuestionFormModal from "./QuestionFormModal";
import QuestionViewModal from "./QuestionViewModal";
import { QuestionsService } from "../../services/questions/questions.service";
import { useContentManagementDestructiveActions } from "../../../hooks/useContentManagementDestructiveActions";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { SystemsService } from "../../services/systems/systems.service";
import { TopicsService } from "../../services/content/topics.service";
import type { System, Topic } from "../../types/content";

const rowsOf = <T,>(answer: { data: T[] } | T[]): T[] => (Array.isArray(answer) ? answer : answer.data);
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export default function QuestionManagementContent() {
  const questionsService = useMemo(() => new QuestionsService(), []);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [selectedQuestion, setSelectedQuestion] = useState<Question | null>(null);

  const {
    questions,
    loading,
    error,
    pagination,
    refetch,
    updateFilters,
    filters,
  } = useQuestions({
    page: 1,
    limit: 10,
    sortBy: "curriculum",
  });

  const [systems, setSystems] = useState<System[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);

  const loadHierarchy = useCallback(async () => {
    const [allSystems, allTopics] = await Promise.all([
      new SystemsService().getSystems({ listAll: true }),
      new TopicsService().getTopics({ listAll: true }),
    ]);
    setSystems(rowsOf(allSystems).sort(byName));
    setTopics(rowsOf(allTopics).sort(byName));
  }, []);

  useEffect(() => {
    // The list works without these two filters; the next automatic update tries again.
    loadHierarchy().catch(() => undefined);
  }, [loadHierarchy]);

  const {
    stats,
    loading: statsLoading,
    refetch: refetchStats,
  } = useQuestionStats();

  const handleFiltersChange = (newFilters: Partial<any>) => {
    // A topic of another system would leave the list empty.
    updateFilters("systemId" in newFilters ? { ...newFilters, topicId: undefined } : newFilters);
  };

  const handleClearFilters = () => {
    updateFilters({
      search: undefined,
      status: undefined,
      difficulty: undefined,
      systemId: undefined,
      topicId: undefined,
      dateFrom: undefined,
      dateTo: undefined,
      sortBy: "curriculum",
      sortOrder: "asc",
    });
  };

  const handlePageChange = (page: number) => {
    updateFilters({ page });
  };

  const handlePageSizeChange = (pageSize: number) => {
    updateFilters({ limit: pageSize, page: 1 });
  };

  const handleSortChange = (sortBy: string, sortOrder: "asc" | "desc") => {
    updateFilters({
      sortBy: sortBy as QuestionQueryParams["sortBy"],
      sortOrder,
    });
  };

  useAutoRefresh(() => Promise.all([refetch(true), refetchStats(true), loadHierarchy()]));

  const handleRefresh = () => {
    refetch();
    void refetchStats();
  };

  const handleViewQuestion = (question: Question) => {
    setSelectedQuestion(question);
    setViewModalOpen(true);
  };

  const handleEditQuestion = (question: Question) => {
    setSelectedQuestion(question);
    setFormMode("edit");
    setFormModalOpen(true);
  };

  const handleCloseFormModal = () => {
    setFormModalOpen(false);
    setSelectedQuestion(null);
  };

  const handleCloseViewModal = () => {
    setViewModalOpen(false);
    setSelectedQuestion(null);
  };

  const handleQuestionSaved = () => {
    refetch();
    void refetchStats();
    handleCloseFormModal();
  };

  const getFormModalProps = (
    question: Question | null,
    mode: "create" | "edit"
  ) => {
    return {
      question: question,
      mode: mode,
      onQuestionSaved: handleQuestionSaved,
    };
  };

  const getViewModalProps = (question: Question | null) => {
    return {
      question: question,
    };
  };

  const option = ({ id, name }: { id: string; name: string }) => ({ value: id, label: name });

  const configWithHandlers: typeof questionTableConfig = {
    ...questionTableConfig,
    filterConfig: {
      ...questionTableConfig.filterConfig,
      fields: [
        { key: "systemId", label: "Systems", type: "select", options: systems.map(option) },
        {
          key: "topicId",
          label: "Topics",
          type: "select",
          options: topics
            .filter((topic) => !filters.systemId || topic.systemId === filters.systemId)
            .map(option),
        },
        ...questionTableConfig.filterConfig.fields,
      ],
    },
    onAdd: () => {
      setFormMode("create");
      setSelectedQuestion(null);
      setFormModalOpen(true);
    },
  };

  const destructive = useContentManagementDestructiveActions<Question>({
    entitySingular: "question",
    entityPlural: "questions",
    deletePermanent: (id) => questionsService.deletePermanent(id),
    refetch,
    refetchStats,
  });

  return (
    <DataManagementContent
      config={configWithHandlers}
      data={questions}
      loading={loading}
      error={error}
      pagination={pagination}
      filters={filters}
      stats={stats}
      statsLoading={statsLoading}
      onFiltersChange={handleFiltersChange}
      onClearFilters={handleClearFilters}
      onPageChange={handlePageChange}
      onPageSizeChange={handlePageSizeChange}
      onSortChange={handleSortChange}
      onRefresh={handleRefresh}
      onView={handleViewQuestion}
      onEdit={handleEditQuestion}
      onDeletePermanent={destructive.onDeletePermanent}
      onBulkDeletePermanent={destructive.onBulkDeletePermanent}
      FormModal={QuestionFormModal}
      ViewModal={QuestionViewModal}
      formModalOpen={formModalOpen}
      viewModalOpen={viewModalOpen}
      selectedItem={selectedQuestion}
      formMode={formMode}
      onCloseFormModal={handleCloseFormModal}
      onCloseViewModal={handleCloseViewModal}
      onItemSaved={handleQuestionSaved}
      getFormModalProps={getFormModalProps}
      getViewModalProps={getViewModalProps}
    />
  );
}

