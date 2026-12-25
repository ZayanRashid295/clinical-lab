import { withCurrentOption } from "@/app/utils/with-current-option";
import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  HelpCircle,
  Save,
  AlertCircle,
  CheckCircle,
  Loader2,
  Award,
} from "lucide-react";
import {
  Question,
  CreateQuestionDto,
  UpdateQuestionDto,
} from "../../types/question";
import { QuestionsService } from "../../services/questions/questions.service";
import { SubtopicsService } from "../../services/content/subtopics.service";
import { Subtopic } from "../../types/content";
import { CreateResponse } from "../../services/base/api-types";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SELECT_EMPTY_VALUE,
} from "@/shared/ui/select";

interface QuestionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  question?: Question | null;
  onQuestionSaved: (question: Question) => void;
  mode: "create" | "edit";
}

export default function QuestionFormModal({
  isOpen,
  onClose,
  question,
  onQuestionSaved,
  mode,
}: QuestionFormModalProps) {
  const [formData, setFormData] = useState<CreateQuestionDto>({
    subtopicId: "",
    question: "",
    explanation: "",
    difficulty: "medium",
    points: 1,
    isActive: true,
  });
  const [subtopics, setSubtopics] = useState<Subtopic[]>([]);
  const [loadingSubtopics, setLoadingSubtopics] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const questionsService = useMemo(() => new QuestionsService(), []);
  const subtopicsService = useMemo(() => new SubtopicsService(), []);
  const isCreateMode = mode === "create";

  useEffect(() => {
    if (isOpen) {
      // Load subtopics
      setLoadingSubtopics(true);
      subtopicsService
        .getSubtopics({ status: "ACTIVE", listAll: true })
        .then((response) => {
          if (Array.isArray(response)) {
            setSubtopics(response);
          } else {
            setSubtopics(response.data || []);
          }
        })
        .catch(() => {
          setSubtopics([]);
          setError("The list of subtopics could not be loaded. Close this window and open it again.");
        })
        .finally(() => {
          setLoadingSubtopics(false);
        });

      if (isCreateMode) {
        setFormData({
          subtopicId: "",
          question: "",
          explanation: "",
          difficulty: "medium",
          points: 1,
          isActive: true,
        });
      } else if (question) {
        setFormData({
          subtopicId: question.subtopicId || "",
          question: question.question,
          explanation: question.explanation || "",
          difficulty: question.difficulty,
          points: question.points,
          isActive: question.isActive,
        });
      }
      setError(null);
      setSuccess(false);
    }
  }, [isOpen, question, isCreateMode, subtopicsService]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]:
        type === "checkbox"
          ? (e.target as HTMLInputElement).checked
          : type === "number"
          ? value ? parseInt(value) : undefined
          : value,
    }));
  };

  const validateForm = (): string | null => {
    if (!formData.question.trim()) {
      return "Question text is required";
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      if (isCreateMode) {
        const createData: CreateQuestionDto = {
          ...(formData.subtopicId?.trim() ? { subtopicId: formData.subtopicId.trim() } : {}),
          question: formData.question,
          explanation: formData.explanation,
          difficulty: formData.difficulty,
          points: formData.points,
          isActive: formData.isActive,
        };
        const response = await questionsService.createQuestion(createData);
        setSuccess(true);
        setTimeout(() => {
          // Handle union type: response is either CreateResponse or Question
          if ("question" in response) {
            // It's a Question
            onQuestionSaved(response);
            onClose();
          } else {
            // It's a CreateResponse, refetch the created entity
            const createResponse = response as CreateResponse;
            questionsService
              .getQuestion(createResponse.id)
              .then((entity) => {
                onQuestionSaved(entity);
                onClose();
              })
              .catch(() => {
                onClose();
              });
          }
        }, 1000);
      } else if (question) {
        const updateData: UpdateQuestionDto = {
          // "" takes the question out of its subtopic; it stays in its topic.
          subtopicId: formData.subtopicId?.trim() ?? "",
          question: formData.question,
          explanation: formData.explanation,
          difficulty: formData.difficulty,
          points: formData.points,
          isActive: formData.isActive,
        };
        const response = await questionsService.updateQuestion(
          question.id,
          updateData
        );
        setSuccess(true);
        setTimeout(() => {
          // Handle union type: response is either UpdateResponse or Question
          if ("question" in response) {
            // It's a Question
            onQuestionSaved(response);
            onClose();
          } else {
            // It's an UpdateResponse, refetch the updated entity
            questionsService
              .getQuestion(question.id)
              .then((entity) => {
                onQuestionSaved(entity);
                onClose();
              })
              .catch(() => {
                onClose();
              });
          }
        }, 1000);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to save question"));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center">
            <HelpCircle className="h-6 w-6 text-purple-600 mr-2" />
            <h2 className="text-xl font-semibold text-gray-900">
              {isCreateMode ? "Create Question" : "Edit Question"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-md flex items-center">
              <AlertCircle className="h-5 w-5 text-red-500 mr-2" />
              <span className="text-red-700">{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-md flex items-center">
              <CheckCircle className="h-5 w-5 text-green-500 mr-2" />
              <span className="text-green-700">
                Question saved successfully!
              </span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Subtopic *
              </label>
              {loadingSubtopics ? (
                <div className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50">
                  Loading subtopics...
                </div>
              ) : (
                <Select
                  value={formData.subtopicId || SELECT_EMPTY_VALUE}
                  onValueChange={(v) =>
                    setFormData((prev) => ({
                      ...prev,
                      subtopicId: v === SELECT_EMPTY_VALUE ? "" : v,
                    }))
                  }
                >
                  <SelectTrigger className="h-10 w-full border-gray-300 focus:ring-2 focus:ring-purple-500">
                    <SelectValue placeholder="Select a subtopic" />
                  </SelectTrigger>
                  <SelectContent position="popper" className="w-[var(--radix-select-trigger-width)]">
                    <SelectItem value={SELECT_EMPTY_VALUE} className="text-gray-500">
                      Select a subtopic
                    </SelectItem>
                    {withCurrentOption<Pick<Subtopic, "id" | "name" | "topic">>(subtopics, isCreateMode ? null : question?.subtopic).map((subtopic) => (
                      <SelectItem key={subtopic.id} value={subtopic.id}>
                        {subtopic.name}
                        {subtopic.topic?.name ? ` (${subtopic.topic.name})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Question Text *
              </label>
              <textarea
                name="question"
                value={formData.question}
                onChange={handleInputChange}
                rows={4}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Explanation
              </label>
              <textarea
                name="explanation"
                value={formData.explanation}
                onChange={handleInputChange}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Difficulty
                </label>
                <Select
                  value={formData.difficulty}
                  onValueChange={(v) =>
                    setFormData((prev) => ({
                      ...prev,
                      difficulty: v as CreateQuestionDto["difficulty"],
                    }))
                  }
                >
                  <SelectTrigger className="h-10 w-full border-gray-300 focus:ring-2 focus:ring-purple-500">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" className="w-[var(--radix-select-trigger-width)]">
                    <SelectItem value="easy">Easy</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="hard">Hard</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Points
                </label>
                <div className="relative">
                  <Award className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
                  <input
                    type="number"
                    name="points"
                    value={formData.points || 1}
                    onChange={handleInputChange}
                    min="1"
                    className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                name="isActive"
                checked={formData.isActive}
                onChange={handleInputChange}
                className="h-4 w-4 text-purple-600 focus:ring-purple-500 border-gray-300 rounded"
              />
              <label className="ml-2 block text-sm text-gray-700">
                Active
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-3 mt-6 pt-6 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || loadingSubtopics}
              className="px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  {isCreateMode ? "Create" : "Update"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

