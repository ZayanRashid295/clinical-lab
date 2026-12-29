"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, CreditCard, Loader2, Settings, User } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { EmptyState, MUTED, PageHeader, PageShell, Panel, Section } from "@/shared/ui/page";
import { useToast } from "@/shared/ui/use-toast";
import { authService } from "@/shared/services/auth.service";
import { cn } from "@/shared/utils/cn";
import { isAdminUser } from "@/app/utils/is-admin-user";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { ChangeEmailDialog } from "./ChangeEmailDialog";
import { ChangePasswordDialog } from "./ChangePasswordDialog";

type Profile = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  roles?: ({ role?: { name?: string } } | string)[];
};

const FIELDS = ["firstName", "lastName", "phone"] as const;
type Field = (typeof FIELDS)[number];
type Values = Record<Field, string>;

const FIELD_INFO: Record<
  Field,
  { label: string; type: string; autoComplete: string; max: number; hint?: string }
> = {
  firstName: { label: "First name", type: "text", autoComplete: "given-name", max: 100 },
  lastName: { label: "Last name", type: "text", autoComplete: "family-name", max: 100 },
  phone: {
    label: "Phone (optional)",
    type: "tel",
    autoComplete: "tel",
    max: 40,
    hint: "Best with the country code, for example +92 300 1234567.",
  },
};

const valuesOf = (p: Profile): Values => ({
  firstName: p.firstName ?? "",
  lastName: p.lastName ?? "",
  phone: p.phone ?? "",
});

function findProblem(field: Field, value: string): string | null {
  const text = value.trim();
  if (field === "firstName") return text ? null : "Enter your first name.";
  if (field === "lastName") return text ? null : "Enter your last name.";
  if (text && !/^\+?\d{10,15}$/.test(text.replace(/[\s\-().]/g, ""))) {
    return "Enter a valid phone number, with 10 to 15 digits.";
  }
  return null;
}

function roleNames(roles: Profile["roles"]): string[] {
  return (roles ?? [])
    .map((r) => (typeof r === "string" ? r : r.role?.name ?? ""))
    .filter(Boolean)
    .map((name) => name.charAt(0) + name.slice(1).toLowerCase().replace(/_/g, " "));
}

/** One line of the account: what it is, its value, and what can be done with it. */
function AccountRow({
  label,
  value,
  children,
}: {
  label: string;
  value: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <div className={cn("break-words text-sm", MUTED)}>{value}</div>
      </div>
      {children}
    </div>
  );
}

function DetailsForm({
  profile,
  onSaved,
}: {
  profile: Profile;
  onSaved: (changes: Partial<Profile>) => void;
}) {
  const { toast } = useToast();
  const saved = valuesOf(profile);
  const [values, setValues] = useState<Values>(saved);
  const [errors, setErrors] = useState<Partial<Record<Field | "form", string>>>({});
  const [busy, setBusy] = useState(false);

  const changed = FIELDS.filter((f) => values[f].trim() !== saved[f].trim());

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || changed.length === 0) return;
    const problems: Partial<Record<Field, string>> = {};
    for (const field of changed) {
      const problem = findProblem(field, values[field]);
      if (problem) problems[field] = problem;
    }
    setErrors(problems);
    const first = changed.find((f) => problems[f]);
    if (first) {
      document.getElementById(`profile-${first}`)?.focus();
      return;
    }

    setBusy(true);
    try {
      // Only what was changed, so nothing newer from another device is overwritten.
      const updated = await authService.updateProfile(
        Object.fromEntries(changed.map((f) => [f, values[f].trim() || null]))
      );
      setValues(valuesOf(updated));
      onSaved(updated);
      toast({ title: "Profile saved" });
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, "Couldn’t save your profile. Please try again.");
      setErrors(/phone/i.test(message) ? { phone: message } : { form: message });
    } finally {
      setBusy(false);
    }
  };

  const undo = () => {
    setValues(saved);
    setErrors({});
  };

  return (
    <form onSubmit={save} noValidate>
      <Panel className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((field) => {
            const { label, type, autoComplete, max, hint } = FIELD_INFO[field];
            const error = errors[field];
            const noteId = `profile-${field}-note`;
            return (
              <div key={field} className={cn("space-y-1.5", field === "phone" && "sm:col-span-2")}>
                <Label htmlFor={`profile-${field}`}>{label}</Label>
                <Input
                  id={`profile-${field}`}
                  type={type}
                  autoComplete={autoComplete}
                  maxLength={max}
                  value={values[field]}
                  onChange={(e) => {
                    setValues({ ...values, [field]: e.target.value });
                    setErrors({ ...errors, [field]: undefined, form: undefined });
                  }}
                  aria-invalid={!!error}
                  aria-describedby={error || hint ? noteId : undefined}
                />
                {error ? (
                  <p id={noteId} role="alert" className="text-sm text-red-600 dark:text-red-400">
                    {error}
                  </p>
                ) : (
                  hint && (
                    <p id={noteId} className={cn("text-xs", MUTED)}>
                      {hint}
                    </p>
                  )
                )}
              </div>
            );
          })}
        </div>
        {errors.form && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {errors.form}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || changed.length === 0}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            Save changes
          </Button>
          {changed.length > 0 && (
            <Button type="button" variant="outline" onClick={undo} disabled={busy}>
              Undo changes
            </Button>
          )}
        </div>
      </Panel>
    </form>
  );
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"email" | "password" | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setProfile(await authService.getProfile());
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, "Please try again."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const update = (changes: Partial<Profile>) =>
    setProfile((current) => current && { ...current, ...changes, roles: current.roles });

  return (
    <PageShell width="narrow">
      <PageHeader
        icon={User}
        title="Profile"
        description="Your name, how you sign in, and how we can reach you."
      />

      {error && (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn’t load your profile"
          description={error}
          action={<Button onClick={() => void load()}>Try again</Button>}
        />
      )}

      {!profile && !error && (
        <div role="status" className={cn("flex items-center gap-2 py-16 text-sm", MUTED)}>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading your profile…
        </div>
      )}

      {profile && (
        <>
          <Section title="Your details">
            <DetailsForm profile={profile} onSaved={update} />
          </Section>

          <Section title="Sign-in">
            <Panel padded={false} className="divide-y divide-[color:var(--app-border)]">
              <AccountRow label="E-mail address" value={profile.email}>
                <Button variant="outline" size="sm" onClick={() => setDialog("email")}>
                  Change e-mail
                </Button>
              </AccountRow>
              <AccountRow label="Password" value="Other devices are signed out when you change it.">
                <Button variant="outline" size="sm" onClick={() => setDialog("password")}>
                  Change password
                </Button>
              </AccountRow>
              <AccountRow
                label="Role"
                value={
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    {roleNames(profile.roles).map((name) => (
                      <Badge key={name} variant="secondary" className="font-normal">
                        {name}
                      </Badge>
                    ))}
                  </span>
                }
              />
            </Panel>
          </Section>

          <Section title="More">
            <Panel padded={false} className="divide-y divide-[color:var(--app-border)]">
              {[
                ...(isAdminUser()
                  ? [{ href: "/settings", label: "Settings", icon: Settings }]
                  : []),
                { href: "/billing", label: "My subscription", icon: CreditCard },
              ].map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex items-center gap-3 px-5 py-4 text-sm font-medium transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-[color:var(--app-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--color-primary-500)]"
                >
                  <Icon className={cn("h-4 w-4", MUTED)} aria-hidden />
                  <span className="flex-1">{label}</span>
                  <ChevronRight className={cn("h-4 w-4", MUTED)} aria-hidden />
                </Link>
              ))}
            </Panel>
          </Section>

          <p className={cn("break-all text-xs", MUTED)}>
            If support asks for your user ID: <span className="font-mono">{profile.id}</span>
          </p>

          {dialog === "email" && (
            <ChangeEmailDialog
              current={profile.email}
              onChanged={(email) => update({ email })}
              onClose={() => setDialog(null)}
            />
          )}
          {dialog === "password" && <ChangePasswordDialog onClose={() => setDialog(null)} />}
        </>
      )}
    </PageShell>
  );
}
