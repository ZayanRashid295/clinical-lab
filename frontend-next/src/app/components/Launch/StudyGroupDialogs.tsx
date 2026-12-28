"use client";

import React, { useState } from "react";
import { Users } from "lucide-react";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { displayName } from "@/shared/components/Common/UserIdentity";
import { cn } from "@/shared/utils/cn";
import type { StudyGroup, StudyGroupMember } from "@/app/services/launch";
import { FormDialog } from "./FormDialog";

export const MAX_MESSAGE = 5_000;

const COLORS = [
  { value: "bg-emerald-500", name: "Green" },
  { value: "bg-blue-500", name: "Blue" },
  { value: "bg-rose-500", name: "Red" },
  { value: "bg-amber-500", name: "Yellow" },
  { value: "bg-violet-500", name: "Violet" },
  { value: "bg-teal-500", name: "Teal" },
  { value: "bg-orange-500", name: "Orange" },
  { value: "bg-indigo-500", name: "Indigo" },
];
const ICONS = ["📚", "🩺", "🧬", "🧠", "💉", "🦠", "🩻", "⚕️"];

export const memberCountLabel = (n: number) => `${n} ${n === 1 ? "member" : "members"}`;

export function GroupIcon({
  group,
  className,
}: {
  group: Pick<StudyGroup, "icon" | "color">;
  className?: string;
}) {
  // Groups made without choosing have the names "users" and "emerald" instead.
  const color = group.color.startsWith("bg-") ? group.color : COLORS[0].value;
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl text-white",
        color,
        className
      )}
    >
      {/^[a-z-]+$/i.test(group.icon) ? <Users className="h-5 w-5" /> : group.icon}
    </span>
  );
}

export interface GroupDraft {
  name: string;
  description: string;
  category: string;
  icon: string;
  color: string;
  isPrivate: boolean;
}

export const EMPTY_GROUP: GroupDraft = {
  name: "",
  description: "",
  category: "General",
  icon: ICONS[0],
  color: COLORS[0].value,
  isPrivate: false,
};

/** Create a group or change one. `value` lives in the page, so a draft survives closing. */
export function GroupFormDialog({
  value,
  onChange,
  onSubmit,
  ...frame
}: {
  heading: string;
  description: string;
  submitLabel: string;
  value: GroupDraft;
  onChange: (value: GroupDraft) => void;
  onSubmit: (value: GroupDraft) => Promise<void>;
  onClose: () => void;
}) {
  const set = (change: Partial<GroupDraft>) => onChange({ ...value, ...change });
  return (
    <FormDialog
      {...frame}
      problem={!value.name.trim() ? "Enter a name for the group." : null}
      onSubmit={() => onSubmit(value)}
    >
      <div className="space-y-1.5">
        <Label htmlFor="group-name">Name</Label>
        <Input
          id="group-name"
          value={value.name}
          maxLength={80}
          onChange={(e) => set({ name: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="group-description">Description (optional)</Label>
        <Textarea
          id="group-description"
          rows={3}
          value={value.description}
          maxLength={1000}
          onChange={(e) => set({ description: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="group-category">Category</Label>
        <Input
          id="group-category"
          placeholder="e.g. Cardiology"
          value={value.category}
          maxLength={50}
          onChange={(e) => set({ category: e.target.value })}
        />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Color</legend>
        <div className="flex flex-wrap gap-2.5">
          {COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-label={c.name}
              aria-pressed={value.color === c.value}
              onClick={() => set({ color: c.value })}
              className={cn(
                "h-8 w-8 rounded-full ring-offset-2 ring-offset-[color:var(--app-surface)]",
                c.value,
                value.color === c.value && "ring-2 ring-[color:var(--app-text)]"
              )}
            />
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Icon</legend>
        <div className="flex flex-wrap gap-1.5">
          {ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              aria-label={`Icon ${icon}`}
              aria-pressed={value.icon === icon}
              onClick={() => set({ icon })}
              className={cn(
                "h-10 w-10 rounded-lg border border-transparent text-lg hover:bg-[color:var(--app-elevated)]",
                value.icon === icon &&
                  "border-primary-500 bg-[rgba(var(--color-primary-500-rgb),0.12)]"
              )}
            >
              {icon}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex items-start gap-2">
        <Checkbox
          id="group-private"
          className="mt-0.5"
          checked={value.isPrivate}
          onCheckedChange={(checked) => set({ isPrivate: checked === true })}
        />
        <Label htmlFor="group-private" className="leading-snug">
          Private: only members can read it, and joining needs an invite code
        </Label>
      </div>
    </FormDialog>
  );
}

export function JoinByCodeDialog({
  onSubmit,
  onClose,
}: {
  onSubmit: (code: string) => Promise<void>;
  onClose: () => void;
}) {
  const [code, setCode] = useState("");
  return (
    <FormDialog
      heading="Join with a code"
      description="Members of the group can give you its invite code."
      submitLabel="Join"
      errorFallback="Couldn’t join with that code."
      problem={!code.trim() ? "Enter the invite code." : null}
      onSubmit={() => onSubmit(code.trim())}
      onClose={onClose}
    >
      <div className="space-y-1.5">
        <Label htmlFor="invite-code">Invite code</Label>
        <Input
          id="invite-code"
          autoComplete="off"
          value={code}
          maxLength={20}
          className="font-mono uppercase"
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}

export function TransferDialog({
  members,
  onSubmit,
  onClose,
}: {
  /** Everyone but the current owner. */
  members: StudyGroupMember[];
  onSubmit: (userId: string) => Promise<void>;
  onClose: () => void;
}) {
  const [userId, setUserId] = useState("");
  return (
    <FormDialog
      heading="Transfer ownership"
      description="The new owner manages the group. You stay in it as a member."
      submitLabel="Transfer"
      problem={!userId ? "Choose the new owner." : null}
      onSubmit={() => onSubmit(userId)}
      onClose={onClose}
    >
      <div className="space-y-1.5">
        <Label htmlFor="new-owner">New owner</Label>
        <Select value={userId} onValueChange={setUserId}>
          <SelectTrigger id="new-owner" className="w-full">
            <SelectValue placeholder="Choose a member" />
          </SelectTrigger>
          <SelectContent className="z-[110]">
            {members.map((m) => (
              <SelectItem key={m.userId} value={m.userId}>
                {displayName(m.user, m.userId)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </FormDialog>
  );
}

export function EditMessageDialog({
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
      heading="Edit message"
      description="Everyone in the group sees the new text."
      submitLabel="Save"
      problem={!body.trim() ? "Enter some text." : null}
      onSubmit={() => onSubmit(body)}
      onClose={onClose}
    >
      <div className="space-y-1.5">
        <Label htmlFor="message-body">Message</Label>
        <Textarea
          id="message-body"
          rows={5}
          value={body}
          maxLength={MAX_MESSAGE}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}
