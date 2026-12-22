"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { useConfirm } from "@/hooks/useConfirm";
import { useToast } from "@/shared/ui/use-toast";
import Link from "next/link";
import { Loader2, FileText, Upload, X, FileQuestion, History } from "lucide-react";
import { QuestionBuilderService } from "@/app/services/questions/question-builder.service";
import { QuestionsService } from "@/app/services/questions/questions.service";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { isConnectionError, withRetry } from "@/app/services/base/with-retry";
import type { ConvertFileResult, QuestionData } from "./question-builder/types";
import { BatchReviewSidebar } from "./question-builder/BatchReviewSidebar";
import type { BatchItemStatus } from "./question-builder/batch-review-utils";
import {
  initialStatuses,
  mergeBatchResults,
  nextPendingId,
  rejectIdClashes,
} from "./question-builder/batch-review-utils";
import { convertQuestionBuilderToCreatorData } from "./question-builder/question-builder-to-question";
import {
  mergeResolvedMetadata,
  resolveCreatorMetadataIds,
} from "./resolve-creator-metadata";
import type { QuestionCreatorData } from "./question-creator/types";
import QuestionCreator from "./question-creator/QuestionCreator";
import { convertOldQuestionToNew } from "./migration-utils";
import { coerceLabelString } from "./metadata-label-utils";

export interface SaveQuestionOptions {
  batchReview?: boolean;
  /** Upload history record to link the saved question to. */
  uploadId?: string;
  /** Question Id printed in the document, used to spot duplicates. */
  questionCode?: string;
  /** Called with the reason when the question was not saved. */
  onFailure?: (reason: string) => void;
}

interface QuestionBuilderUploaderProps {
  onSave: (
    questionData: QuestionCreatorData,
    options?: SaveQuestionOptions,
  ) => Promise<boolean>;
  onCancel?: () => void;
}

const BATCH_STORAGE_KEY = "question-builder-batch-v1";

type PersistedBatch = {
  batchResults: ConvertFileResult[];
  statuses: Record<string, BatchItemStatus>;
  activeId: string | null;
};

function readPersistedBatch(): PersistedBatch | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(BATCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedBatch;
    if (!parsed.batchResults?.length) return null;
    return parsed;
  } catch {
    sessionStorage.removeItem(BATCH_STORAGE_KEY);
    return null;
  }
}

function persistBatch(data: PersistedBatch | null) {
  if (typeof window === "undefined") return;
  if (!data?.batchResults?.length) {
    sessionStorage.removeItem(BATCH_STORAGE_KEY);
    return;
  }
  sessionStorage.setItem(BATCH_STORAGE_KEY, JSON.stringify(data));
}

export default function QuestionBuilderUploader({
  onSave,
  onCancel,
}: QuestionBuilderUploaderProps) {
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [phase, setPhase] = useState<"upload" | "batch">("upload");
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [batchResults, setBatchResults] = useState<ConvertFileResult[]>([]);
  const [statuses, setStatuses] = useState<Record<string, BatchItemStatus>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [creatorData, setCreatorData] = useState<Partial<QuestionCreatorData> | null>(
    null,
  );
  const dataCacheRef = useRef<Record<string, Partial<QuestionCreatorData>>>({});
  /** Images that could not be loaded or stored, by question id. */
  const missingImagesRef = useRef<Record<string, string[]>>({});
  const restoredRef = useRef(false);

  const questionBuilderService = useMemo(() => new QuestionBuilderService(), []);
  const questionsService = useMemo(() => new QuestionsService(), []);

  const addFiles = (incoming: FileList | File[]) => {
    const docxFiles = Array.from(incoming).filter((file) =>
      file.name.toLowerCase().endsWith(".docx"),
    );
    if (!docxFiles.length) {
      toast({
        title: "Invalid files",
        description: "Please select .docx files only",
        variant: "destructive",
      });
      return;
    }
    setSelectedFiles((prev) => {
      const names = new Set(prev.map((f) => f.name));
      const merged = [...prev];
      for (const file of docxFiles) {
        if (!names.has(file.name)) merged.push(file);
      }
      return merged;
    });
  };

  /** Shown while a request is being repeated; returns how to take it away. */
  const showReconnecting = useCallback(
    () =>
      toast({
        title: "Connection lost",
        description: "Trying again by itself. Keep this page open.",
        duration: Infinity,
      }).dismiss,
    [toast],
  );

  const uploadImagesForQuestion = async (
    questionId: string,
    data: QuestionData,
  ): Promise<{ imageUrls: Record<string, string>; missing: string[] }> => {
    const imageUrls: Record<string, string> = {};
    const missing: string[] = [];
    const diagramSources =
      data.diagrams?.length
        ? data.diagrams
        : data.diagram
          ? [data.diagram]
          : [];
    for (const diagram of diagramSources) {
      for (const img of diagram.images ?? []) {
        try {
          const blob = await withRetry(
            () => questionBuilderService.fetchImageBlob(questionId, img.filename),
            { onWaiting: showReconnecting },
          );
          const file = new File([blob], img.filename, {
            type: blob.type || "image/png",
          });
          // Never fall back to a blob: address. It only works in this browser
          // tab, so the saved question would show a broken image to students.
          const store = () => questionsService.uploadImage(file);
          const result = await withRetry(
            () => store().catch((err) => (isConnectionError(err) ? Promise.reject(err) : store())),
            { onWaiting: showReconnecting },
          );
          imageUrls[img.filename] = result.url;
        } catch {
          missing.push(img.filename);
        }
      }
    }
    return { imageUrls, missing };
  };

  const batchResultsRef = useRef<ConvertFileResult[]>([]);
  const uploadIdFor = (questionId: string) =>
    batchResultsRef.current.find((r) => r.success && r.questionId === questionId)?.uploadId;

  /** Single place the batch list changes, so the ref is right before the next load. */
  const applyResults = (results: ConvertFileResult[]) => {
    batchResultsRef.current = results;
    setBatchResults(results);
  };

  const loadQuestionForEdit = useCallback(
    async (questionId: string) => {
      setShowUploadPanel(false);

      if (dataCacheRef.current[questionId]) {
        setActiveId(questionId);
        setCreatorData(dataCacheRef.current[questionId]);
        return;
      }

      setLoadingId(questionId);
      try {
        const data = await withRetry(() => questionBuilderService.getQuestion(questionId), {
          onWaiting: showReconnecting,
        });
        const { imageUrls, missing } = await uploadImagesForQuestion(questionId, data);
        missingImagesRef.current[questionId] = missing;
        const parsed = convertQuestionBuilderToCreatorData(data, imageUrls);
        if (parsed.metadata) {
          const resolved = await resolveCreatorMetadataIds(parsed.metadata).catch(
            () => ({}),
          );
          parsed.metadata = mergeResolvedMetadata(parsed.metadata, resolved);
        }
        const warnings: string[] = [];
        if (missing.length) {
          warnings.push(
            `${missing.length} image(s) could not be stored: ${missing.join(", ")}.`,
          );
        }
        const topicName = coerceLabelString(parsed.metadata?.parsedTopicName);
        if (!parsed.metadata?.topicId) {
          warnings.push(
            topicName
              ? `No topic is named "${topicName}". Select the right topic before saving.`
              : "The document has no topic. Select one before saving.",
          );
        }
        if (warnings.length) {
          toast({
            title: `Check question ${questionId}`,
            description: warnings.join(" "),
            variant: "destructive",
          });
          void questionBuilderService.updateUpload(uploadIdFor(questionId), { warnings });
        }

        // Not cached when images are missing, so opening it again retries them.
        if (!missing.length) dataCacheRef.current[questionId] = parsed;
        setActiveId(questionId);
        setCreatorData(parsed);
      } catch (err) {
        toast({
          title: "Error",
          description: getApiErrorMessage(err, "Failed to load question"),
          variant: "destructive",
        });
      } finally {
        setLoadingId(null);
      }
    },
    [questionBuilderService, questionsService, showReconnecting, toast],
  );

  // Leaving now would lose the work that is still on its way to the server.
  useEffect(() => {
    if (!saving && !uploading) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving, uploading]);

  useEffect(() => {
    if (phase !== "batch" || !batchResults.length) return;
    persistBatch({ batchResults, statuses, activeId });
  }, [phase, batchResults, statuses, activeId]);

  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const saved = readPersistedBatch();
    if (!saved) return;
    applyResults(saved.batchResults);
    setStatuses(saved.statuses ?? initialStatuses(saved.batchResults));
    setPhase("batch");
    const openId =
      saved.activeId && saved.statuses?.[saved.activeId] !== "saved"
        ? saved.activeId
        : nextPendingId(saved.batchResults, saved.statuses ?? initialStatuses(saved.batchResults));
    if (openId) {
      void loadQuestionForEdit(openId);
    }
  }, [loadQuestionForEdit]);

  const startBatch = (results: ConvertFileResult[]) => {
    const nextStatuses = initialStatuses(results);
    applyResults(results);
    setStatuses(nextStatuses);
    setPhase("batch");
    setShowUploadPanel(false);
    setActiveId(null);
    setCreatorData(null);

    const first = nextPendingId(results, nextStatuses);
    if (first) {
      void loadQuestionForEdit(first);
    }
  };

  const handleUpload = async () => {
    if (!selectedFiles.length || uploading) return;
    setUploading(true);

    try {
      const response = await questionBuilderService.convertFiles(
        selectedFiles,
        showReconnecting,
      );
      setSelectedFiles([]);

      const { results, rejected } = rejectIdClashes(
        phase === "batch"
          ? mergeBatchResults(batchResults, response.results)
          : response.results,
        phase === "batch" ? statuses : {},
      );
      for (const clash of rejected) {
        void questionBuilderService.updateUpload(clash.uploadId, {
          status: "FAILED",
          error: clash.error,
        });
      }
      const newNames = new Set(response.results.map((r) => r.sourceName));
      const accepted = results.filter((r) => newNames.has(r.sourceName));
      const failedCount = accepted.filter((r) => !r.success).length;

      if (phase === "batch") {
        const newStatuses = initialStatuses(accepted);
        // Converted again, so the earlier copy in memory is out of date.
        for (const id of Object.keys(newStatuses)) delete dataCacheRef.current[id];
        applyResults(results);
        setStatuses((prev) => ({ ...prev, ...newStatuses }));
        setShowUploadPanel(false);

        const firstNew = accepted.find((r) => r.success && r.questionId);
        if (firstNew?.questionId) {
          void loadQuestionForEdit(firstNew.questionId);
        }
      } else {
        startBatch(results);
      }

      toast({
        title: failedCount > 0 ? "Some files were not accepted" : "Files ready to review",
        description:
          failedCount > 0
            ? `${accepted.length - failedCount} ready to review, ${failedCount} failed. The reasons are in the list.`
            : `${accepted.length} question(s) ready. Each one still has to be saved.`,
        ...(failedCount > 0 ? { variant: "destructive" as const } : {}),
      });
    } catch (err) {
      toast({
        title: "Upload failed",
        description: getApiErrorMessage(err, "Failed to convert files"),
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleEditorSave = async (questionData: QuestionCreatorData): Promise<boolean> => {
    if (!activeId || saving) return false;
    const savedId = activeId;
    const uploadId = uploadIdFor(savedId);

    const missing = missingImagesRef.current[savedId] ?? [];
    if (missing.length) {
      const proceed = await confirm({
        title: "Save without all images?",
        message: `${missing.length} image(s) from the document could not be stored: ${missing.join(", ")}. Go back and open the question again to retry, or save without them.`,
        confirmText: "Save without images",
        variant: "danger",
      });
      if (!proceed) return false;
    }

    setSaving(true);
    try {
      const ok = await onSave(questionData, {
        batchReview: true,
        uploadId,
        questionCode: savedId,
        onFailure: (reason) =>
          void questionBuilderService.updateUpload(uploadId, {
            status: "SAVE_FAILED",
            error: reason,
          }),
      });
      if (!ok) return false;

      dataCacheRef.current[savedId] = {
        ...questionData,
        metadata: {
          ...questionData.metadata,
          parsedCategoryName: coerceLabelString(questionData.metadata.parsedCategoryName),
          parsedProductName: coerceLabelString(questionData.metadata.parsedProductName),
          parsedTopicName: coerceLabelString(questionData.metadata.parsedTopicName),
          parsedSubtopicName: coerceLabelString(questionData.metadata.parsedSubtopicName),
          parsedMcqTitle: coerceLabelString(questionData.metadata.parsedMcqTitle),
          subject: coerceLabelString(questionData.metadata.subject),
          system: coerceLabelString(questionData.metadata.system),
        },
      };
      const updatedStatuses = { ...statuses, [savedId]: "saved" as const };
      setStatuses(updatedStatuses);

      toast({
        title: "Saved",
        description: `Question ${savedId} saved to the bank.`,
      });

      const nextId = nextPendingId(batchResults, updatedStatuses, savedId);
      if (nextId) {
        await loadQuestionForEdit(nextId);
      } else {
        setActiveId(null);
        setCreatorData(null);
        persistBatch(null);
        toast({
          title: "Batch complete",
          description: "All questions in this batch have been saved.",
        });
      }
      return true;
    } finally {
      setSaving(false);
    }
  };

  const handleEditorCancel = () => {
    setActiveId(null);
    setCreatorData(null);
  };

  const handleFinishBatch = async () => {
    const pending = Object.entries(statuses).filter(([, s]) => s === "pending");
    if (pending.length > 0) {
      const proceed = await confirm({
        title: "Leave batch review?",
        message: `${pending.length} question(s) are not saved yet. Leave batch review anyway?`,
        confirmText: "Leave",
        variant: "danger",
      });
      if (!proceed) return;
    }
    persistBatch(null);
    onCancel?.();
  };

  const handleUploadMore = () => {
    setShowUploadPanel(true);
    setActiveId(null);
    setCreatorData(null);
    setSelectedFiles([]);
  };

  const renderUploadDropzone = (compact = false) => (
    <div
      className={`rounded-lg border-2 border-dashed text-center transition-colors ${
        compact ? "p-6" : "p-8"
      } ${
        dragOver
          ? "border-primary bg-primary/5"
          : "border-border dark:border-gray-600"
      } ${uploading ? "pointer-events-none opacity-60" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        addFiles(e.dataTransfer.files);
      }}
    >
      <Upload className={`mx-auto text-muted-foreground ${compact ? "mb-2 h-8 w-8" : "mb-3 h-10 w-10"}`} />
      <p className={`font-medium ${compact ? "text-sm" : "text-sm mb-1"}`}>
        Drop .docx files here
      </p>
      <p className={`text-muted-foreground ${compact ? "text-xs mb-2" : "text-xs mb-3"}`}>
        Multiple files supported
      </p>
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx"
        multiple
        hidden
        disabled={uploading}
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
      >
        Browse files
      </Button>
      {selectedFiles.length > 0 && (
        <div className="mt-4 space-y-3 text-left">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              {selectedFiles.length} file(s) ready
            </span>
            <Button
              type="button"
              size="sm"
              disabled={uploading}
              onClick={() => void handleUpload()}
            >
              {uploading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Converting…
                </>
              ) : (
                `Convert ${selectedFiles.length} file(s)`
              )}
            </Button>
          </div>
          <ul className="max-h-40 space-y-1 overflow-y-auto">
            {selectedFiles.map((file) => (
              <li
                key={file.name}
                className="flex items-center gap-2 rounded bg-muted/50 px-2 py-1 text-sm dark:bg-gray-700/50"
              >
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="flex-1 truncate">{file.name}</span>
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground"
                  disabled={uploading}
                  onClick={() =>
                    setSelectedFiles((prev) => prev.filter((f) => f.name !== file.name))
                  }
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  const editorInitialData = useMemo(() => {
    if (!creatorData) return undefined;
    return Array.isArray(creatorData.stem)
      ? creatorData
      : convertOldQuestionToNew(creatorData as Parameters<typeof convertOldQuestionToNew>[0]);
  }, [creatorData]);

  if (phase === "batch") {
    const succeededCount = batchResults.filter((r) => r.success).length;
    const isBatchBusy = saving || !!loadingId;
    const saveBusyLabel = saving
      ? loadingId
        ? "Loading next…"
        : "Saving…"
      : loadingId
        ? "Loading…"
        : undefined;

    return (
      <div className="flex h-[calc(100vh-12rem)] min-h-[520px] overflow-hidden rounded-xl border border-border bg-card dark:border-gray-700 dark:bg-gray-800">
        <BatchReviewSidebar
          results={batchResults}
          statuses={statuses}
          activeId={activeId}
          loadingId={loadingId}
          saving={isBatchBusy}
          onSelect={(id) => {
            if (isBatchBusy) return;
            void loadQuestionForEdit(id);
          }}
          onUploadMore={handleUploadMore}
          onFinish={() => void handleFinishBatch()}
        />

        <div className="relative flex min-w-0 flex-1 flex-col">
          {isBatchBusy && activeId && creatorData && (
            <div
              className="absolute inset-0 z-20 flex items-center justify-center bg-background/75 backdrop-blur-[2px] dark:bg-gray-950/75"
              aria-live="polite"
              aria-busy="true"
            >
              <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card px-8 py-6 shadow-lg dark:border-gray-700 dark:bg-gray-800">
                <Loader2 className="h-8 w-8 animate-spin text-primary dark:text-blue-400" />
                <div className="text-center">
                  <p className="text-sm font-semibold text-foreground dark:text-gray-100">
                    {saving ? (loadingId ? "Loading next question" : "Saving question") : "Loading question"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground dark:text-gray-400">
                    Please wait — do not save again until this finishes.
                  </p>
                </div>
              </div>
            </div>
          )}
          {showUploadPanel ? (
            <div className="flex flex-1 flex-col overflow-y-auto p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Add more files to this batch</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowUploadPanel(false)}
                >
                  Cancel
                </Button>
              </div>
              {renderUploadDropzone(true)}
            </div>
          ) : activeId && creatorData ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2 dark:border-gray-700">
                <p className="text-sm text-muted-foreground dark:text-gray-400">
                  Reviewing{" "}
                  <span className="font-semibold text-foreground">{activeId}</span>
                  {statuses[activeId] === "saved" && (
                    <span className="ml-2 text-green-600 dark:text-green-400">(saved)</span>
                  )}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBatchBusy}
                  onClick={handleEditorCancel}
                >
                  Back to list
                </Button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <QuestionCreator
                  key={activeId}
                  initialData={editorInitialData}
                  onSave={handleEditorSave}
                  onCancel={handleEditorCancel}
                  isSavingExternal={isBatchBusy}
                  saveBusyLabel={saveBusyLabel}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <FileQuestion className="h-12 w-12 text-muted-foreground/60" />
              <div>
                <p className="font-medium">Select a question to review</p>
                <p className="mt-1 text-sm text-muted-foreground dark:text-gray-400">
                  {succeededCount > 0
                    ? "Choose an item from the batch list on the left, then review and save."
                    : "No questions converted successfully. Upload more files or finish."}
                </p>
              </div>
              {succeededCount === 0 && (
                <Button type="button" variant="outline" onClick={handleUploadMore}>
                  Upload files
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="border-border bg-card p-6 dark:border-gray-700 dark:bg-gray-800">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Question Builder</h2>
            <p className="text-sm text-muted-foreground dark:text-gray-400">
              Upload structured .docx files — validated and converted without AI
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href="/admin/content/upload-history">
                <History className="mr-1.5 h-4 w-4" />
                Upload history
              </Link>
            </Button>
            {onCancel && (
              <Button type="button" variant="outline" size="sm" onClick={onCancel}>
                Back to list
              </Button>
            )}
          </div>
        </div>

        <div
          className={`rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
            dragOver
              ? "border-primary bg-primary/5"
              : "border-border dark:border-gray-600"
          } ${uploading ? "pointer-events-none opacity-60" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addFiles(e.dataTransfer.files);
          }}
        >
          <Upload className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
          <p className="mb-1 text-sm font-medium">Drop .docx files here</p>
          <p className="mb-3 text-xs text-muted-foreground">
            or browse — multiple files supported (MCQ template format)
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx"
            multiple
            hidden
            disabled={uploading}
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            Browse files
          </Button>
        </div>

        {selectedFiles.length > 0 && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                {selectedFiles.length} file(s) ready
              </span>
              <Button
                type="button"
                disabled={uploading}
                onClick={() => void handleUpload()}
              >
                {uploading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Validating & converting…
                  </>
                ) : (
                  `Convert ${selectedFiles.length} file(s)`
                )}
              </Button>
            </div>
            <ul className="space-y-1">
              {selectedFiles.map((file) => (
                <li
                  key={file.name}
                  className="flex items-center gap-2 rounded bg-muted/50 px-2 py-1 text-sm dark:bg-gray-700/50"
                >
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="flex-1 truncate">{file.name}</span>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground"
                    disabled={uploading}
                    onClick={() =>
                      setSelectedFiles((prev) => prev.filter((f) => f.name !== file.name))
                    }
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
