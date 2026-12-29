"use client";

import React, { useState } from "react";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { useToast } from "@/shared/ui/use-toast";
import { authService } from "@/shared/services/auth.service";
import { MUTED } from "@/shared/ui/page";
import { cn } from "@/shared/utils/cn";
import { FormDialog } from "./FormDialog";

/** What is wrong with the entries, if anything. The server checks the same rules. */
function findProblem(current: string, next: string, repeat: string): string | null {
  if (!current) return "Enter your current password.";
  if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) {
    return "The new password needs at least 8 characters, with a letter and a number.";
  }
  if (next === current) return "Choose a password that differs from the current one.";
  if (next !== repeat) return "The two new passwords aren’t the same.";
  return null;
}

export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [visible, setVisible] = useState(false);
  const type = visible ? "text" : "password";

  const save = async () => {
    await authService.changePassword(current, next);
    toast({
      title: "Password changed",
      description: "Use the new password the next time you sign in.",
    });
    onClose();
  };

  return (
    <FormDialog
      heading="Change password"
      description="You stay signed in here. Other devices will have to sign in again."
      submitLabel="Change password"
      errorFallback="Couldn’t change your password. Please try again."
      problem={findProblem(current, next, repeat)}
      onSubmit={save}
      onClose={onClose}
    >
      {/* Tells password managers which account this is. */}
      <input
        type="text"
        name="username"
        autoComplete="username"
        value={authService.getCurrentUser()?.email ?? ""}
        readOnly
        hidden
      />
      <div className="space-y-1.5">
        <Label htmlFor="current-password">Current password</Label>
        <Input
          id="current-password"
          type={type}
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          autoFocus
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-password">New password</Label>
        <Input
          id="new-password"
          type={type}
          autoComplete="new-password"
          maxLength={72}
          aria-describedby="new-password-hint"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
        <p id="new-password-hint" className={cn("text-xs", MUTED)}>
          At least 8 characters, with a letter and a number.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="repeat-password">Repeat new password</Label>
        <Input
          id="repeat-password"
          type={type}
          autoComplete="new-password"
          maxLength={72}
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
        />
      </div>
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[color:var(--color-primary-600)]"
          checked={visible}
          onChange={(e) => setVisible(e.target.checked)}
        />
        Show passwords
      </label>
    </FormDialog>
  );
}
