"use client";

import React, { useState } from "react";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { useToast } from "@/shared/ui/use-toast";
import { authService } from "@/shared/services/auth.service";
import { FormDialog } from "./FormDialog";

/** What is wrong with the entries, if anything. The server checks the address too. */
function findProblem(old: string, email: string, repeat: string, password: string): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid e-mail address.";
  if (email === old.toLowerCase()) return "This is already your e-mail address.";
  if (email !== repeat) return "The two e-mail addresses aren’t the same.";
  if (!password) return "Enter your password.";
  return null;
}

export function ChangeEmailDialog({
  current,
  onChanged,
  onClose,
}: {
  current: string;
  onChanged: (email: string) => void;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [repeat, setRepeat] = useState("");
  const [password, setPassword] = useState("");
  const clean = email.trim().toLowerCase();

  const save = async () => {
    const updated = await authService.updateProfile({ email: clean, currentPassword: password });
    toast({
      title: "E-mail address changed",
      description: `Sign in with ${updated.email} from now on.`,
    });
    onChanged(updated.email);
    onClose();
  };

  return (
    <FormDialog
      heading="Change e-mail address"
      description={`You sign in with ${current} today. Check the new address carefully: you need it for your next sign-in.`}
      submitLabel="Change e-mail"
      errorFallback="Couldn’t change your e-mail address. Please try again."
      problem={findProblem(current, clean, repeat.trim().toLowerCase(), password)}
      onSubmit={save}
      onClose={onClose}
    >
      <div className="space-y-1.5">
        <Label htmlFor="new-email">New e-mail address</Label>
        <Input
          id="new-email"
          type="email"
          autoComplete="off"
          maxLength={191}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoFocus
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="repeat-email">Repeat new e-mail address</Label>
        <Input
          id="repeat-email"
          type="email"
          autoComplete="off"
          maxLength={191}
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="email-password">Your password</Label>
        <Input
          id="email-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}
