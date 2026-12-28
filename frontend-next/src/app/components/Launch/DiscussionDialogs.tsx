"use client";

import React, { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import type { DiscussionContext } from "@/app/services/launch";
import { FormDialog } from "./FormDialog";
import { CATEGORIES, categoryLabel, MAX_BODY, MAX_TITLE } from "./discussion-text";

export interface DiscussionDraft {
  title: string;
  body: string;
  context: DiscussionContext;
}

export const EMPTY_DRAFT: DiscussionDraft = { title: "", body: "", context: "GENERAL" };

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
