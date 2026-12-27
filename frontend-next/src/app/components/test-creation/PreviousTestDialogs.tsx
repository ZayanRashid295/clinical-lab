"use client";

import React, { useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { hidesAnswers } from "@/app/utils/test-completion";

interface TestDialogProps<Result extends unknown[] = []> {
  test: { id: string; name: string; type?: string; answeredCount: number };
  onClose: () => void;
  /** Saves the change; the dialog stays open with a message if it fails. */
  onConfirm: (...result: Result) => Promise<void>;
}

const contentClass = "border-slate-200/90 bg-white dark:border-white/10 dark:bg-zinc-950";

function useSaving(onClose: () => void) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async (save: () => Promise<void>) => {
    setSaving(true);
    setFailed(false);
    try {
      await save();
      onClose();
    } catch (error) {
      console.error("Failed to change the test:", error);
      setFailed(true);
      setSaving(false);
    }
  };
  return { saving, failed, run };
}

function FailedNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-sm text-red-600 dark:text-red-400" role="alert">
      {children}
    </p>
  );
}

export function DeleteTestDialog({ test, onClose, onConfirm }: TestDialogProps) {
  const { saving, failed, run } = useSaving(onClose);
  return (
    <AlertDialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <AlertDialogContent className={contentClass} data-testid="dialog-delete-test">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this test?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{test.name}&rdquo; will be removed from your tests and your performance scores. You can&apos;t undo
            this. Its questions still count as used.
            {test.type === "mock" && " The exam stays in your Mock Exams history."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failed && <FailedNote>The test could not be deleted. Check your connection and try again.</FailedNote>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={saving}
            onClick={() => run(() => onConfirm())}
            data-testid="button-confirm-delete"
          >
            {saving ? "Deleting…" : "Delete test"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function EditTestModeDialog({ test, onClose, onConfirm }: TestDialogProps<[tutor: boolean]>) {
  const { saving, failed, run } = useSaving(onClose);
  const wasTutor = !hidesAnswers(test.type);
  const [tutor, setTutor] = useState(wasTutor);
  return (
    <AlertDialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <AlertDialogContent className={contentClass} data-testid="dialog-edit-mode">
        <AlertDialogHeader>
          <AlertDialogTitle>Edit test mode</AlertDialogTitle>
          <AlertDialogDescription>{test.name}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200/90 p-4 dark:border-white/10">
          <div>
            <Label htmlFor="edit-tutor-mode">Tutor mode</Label>
            <p className="mt-1 text-sm text-muted-foreground">
              {tutor
                ? "The correct answer and explanation appear after each question."
                : "Answers and explanations stay hidden until you finish the test."}
            </p>
          </div>
          <Switch
            id="edit-tutor-mode"
            checked={tutor}
            disabled={saving}
            onCheckedChange={setTutor}
            data-testid="switch-tutor-mode"
          />
        </div>
        {tutor && !wasTutor && test.answeredCount > 0 && (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            This shows the answers to the questions you have already answered, so you can&apos;t turn tutor mode off
            again.
          </p>
        )}
        {failed && <FailedNote>The mode could not be changed. Reload the page and try again.</FailedNote>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
          <Button
            disabled={saving || tutor === wasTutor}
            onClick={() => run(() => onConfirm(tutor))}
            data-testid="button-save-mode"
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
