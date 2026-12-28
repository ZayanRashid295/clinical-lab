"use client";

import React, { useState } from "react";
import { Loader2 } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import type { DiscussionContext } from "@/app/services/launch";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { CATEGORIES, categoryLabel, MAX_BODY, MAX_TITLE } from "./discussion-text";

export interface DiscussionDraft {
  title: string;
  body: string;
  context: DiscussionContext;
}

export const EMPTY_DRAFT: DiscussionDraft = { title: "", body: "", context: "GENERAL" };

/** Shared frame: errors stay next to the form, and the window can't close while saving. */
function FormDialog({
  heading,
  description,
  submitLabel,
  problem,
  onSubmit,
  onClose,
  children,
}: {
  heading: string;
  description: string;
  submitLabel: string;
  /** What is missing in the form, if anything. */
  problem: string | null;
  onSubmit: () => Promise<void>;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await onSubmit();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, "Couldn’t save. Please try again."));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto border-[color:var(--app-border)] bg-[color:var(--app-surface)] text-[color:var(--app-text)] sm:max-w-2xl"
        // A click beside the window must not throw away what was written.
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="min-w-0 space-y-4">
          {children}
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BodyField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="discussion-body">Text</Label>
      <Textarea
        id="discussion-body"
        rows={7}
        value={value}
        maxLength={MAX_BODY}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function DiscussionFormDialog({
  value,
  onChange,
  onSubmit,
  ...frame
}: {
  heading: string;
  description: string;
  submitLabel: string;
  value: DiscussionDraft;
  onChange: (value: DiscussionDraft) => void;
  onSubmit: (value: DiscussionDraft) => Promise<void>;
  onClose: () => void;
}) {
  // An older discussion keeps its category as a choice.
  const categories = CATEGORIES.some((c) => c.value === value.context)
    ? CATEGORIES
    : [...CATEGORIES, { value: value.context, label: categoryLabel(value.context) }];

  return (
    <FormDialog
      {...frame}
      problem={!value.title.trim() ? "Enter a title." : !value.body.trim() ? "Enter some text." : null}
      onSubmit={() => onSubmit(value)}
    >
      <div className="space-y-1.5">
        <Label htmlFor="discussion-title">Title</Label>
        <Input
          id="discussion-title"
          value={value.title}
          maxLength={MAX_TITLE}
          onChange={(e) => onChange({ ...value, title: e.target.value })}
        />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Category</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <Button
              key={c.value}
              type="button"
              size="sm"
              variant={value.context === c.value ? "default" : "outline"}
              aria-pressed={value.context === c.value}
              onClick={() => onChange({ ...value, context: c.value })}
            >
              {c.label}
            </Button>
          ))}
        </div>
      </fieldset>
      <BodyField value={value.body} onChange={(body) => onChange({ ...value, body })} />
    </FormDialog>
  );
}

export function EditReplyDialog({
  initial,
  onSubmit,
  onClose,
}: {
  initial: string;
  onSubmit: (body: string) => Promise<void>;
  onClose: () => void;
}) {
  const [body, setBody] = useState(initial);
  return (
    <FormDialog
      heading="Edit reply"
      description="Everyone sees the new text."
      submitLabel="Save"
      problem={!body.trim() ? "Enter some text." : null}
      onSubmit={() => onSubmit(body)}
      onClose={onClose}
    >
      <BodyField value={body} onChange={setBody} />
    </FormDialog>
  );
}

export function DeleteDialog({
  heading,
  description,
  onDelete,
  onClose,
}: {
  heading: string;
  description: string;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await onDelete();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, "Couldn’t delete. Please try again."));
      setBusy(false);
    }
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{heading}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button variant="destructive" onClick={remove} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
