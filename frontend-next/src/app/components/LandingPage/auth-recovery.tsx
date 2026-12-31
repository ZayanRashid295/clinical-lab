"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { authService } from "@/shared/services/auth.service";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { PASSWORD_HINT, passwordProblem } from "@/app/utils/password-rule";

const INPUT = "mkt-auth-input w-full !shadow-none disabled:opacity-50";

/** The token from the link in the e-mail. It is taken out of the address bar and the history. */
function useLinkToken(): string {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "");
  useEffect(() => {
    if (!window.location.hash) return;
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }, []);
  return token;
}

function Problem({ children }: { children: ReactNode }) {
  return children ? (
    <div role="alert" className="mkt-auth-alert">
      {children}
    </div>
  ) : null;
}

export function ForgotPasswordForm({ email, onEmail }: { email: string; onEmail: (email: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await authService.forgotPassword(email.trim());
      setSentTo(email.trim());
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not send the email. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  if (sentTo) {
    return (
      <div className="mkt-auth-form-stack" role="status">
        <p className="mkt-auth-notice">
          If <strong>{sentTo}</strong> has a UScorly account, we sent a link to it. Open the link to choose a new
          password. It works for one hour.
        </p>
        <p className="mkt-auth-hint">
          Nothing after a few minutes? Look in your spam folder, and check that the address is right.
        </p>
        <button type="button" className="mkt-auth-btn-secondary" onClick={() => setSentTo("")}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mkt-auth-form-stack">
      <Problem>{error}</Problem>
      <div className="mkt-auth-field">
        <Label htmlFor="auth-forgot-email" className="mkt-auth-label">
          Email
        </Label>
        <Input
          id="auth-forgot-email"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@school.edu"
          value={email}
          onChange={(e) => onEmail(e.target.value)}
          required
          autoFocus
          disabled={busy}
          className={INPUT}
        />
      </div>
      <button type="submit" disabled={busy} className="mkt-auth-btn-primary">
        {busy ? "Sending…" : "Send me a link"}
      </button>
    </form>
  );
}

export function ResetPasswordForm({ onDone, onNewLink }: { onDone: (email: string) => void; onNewLink: () => void }) {
  const token = useLinkToken();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const type = visible ? "text" : "password";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password) ?? (password === repeat ? null : "The two passwords are not the same.");
    setError(problem ?? "");
    if (problem) return;
    setBusy(true);
    try {
      onDone(await authService.resetPassword(token, password));
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not change your password. Please try again."));
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <div className="mkt-auth-form-stack">
        <Problem>This link is not complete. Open it from the email again, or ask for a new one.</Problem>
        <button type="button" className="mkt-auth-btn-primary" onClick={onNewLink}>
          Ask for a new link
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mkt-auth-form-stack">
      <Problem>{error}</Problem>
      <div className="mkt-auth-field">
        <Label htmlFor="auth-reset-password" className="mkt-auth-label">
          New password
        </Label>
        <Input
          id="auth-reset-password"
          type={type}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoFocus
          disabled={busy}
          className={INPUT}
        />
        <p className="mkt-auth-hint">{PASSWORD_HINT}</p>
      </div>
      <div className="mkt-auth-field">
        <Label htmlFor="auth-reset-repeat" className="mkt-auth-label">
          New password again
        </Label>
        <Input
          id="auth-reset-repeat"
          type={type}
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          required
          disabled={busy}
          className={INPUT}
        />
      </div>
      <label className="mkt-auth-check">
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> Show password
      </label>
      <button type="submit" disabled={busy} className="mkt-auth-btn-primary">
        {busy ? "Saving…" : "Save new password"}
      </button>
      <button type="button" className="mkt-auth-link" onClick={onNewLink}>
        Ask for a new link
      </button>
    </form>
  );
}

export function ConfirmEmail({ onContinue }: { onContinue: () => void }) {
  const token = useLinkToken();
  const [state, setState] = useState<{ email?: string; error?: string }>(
    token ? {} : { error: "This link is not complete. Open it from the email again." },
  );

  useEffect(() => {
    if (!token) return;
    let left = false;
    authService
      .confirmEmail(token)
      .then((email) => !left && setState({ email }))
      .catch(
        (err) =>
          !left && setState({ error: getApiErrorMessage(err, "Could not confirm your address. Please try again.") }),
      );
    return () => {
      left = true;
    };
  }, [token]);

  if (!state.email && !state.error) {
    return (
      <p className="mkt-auth-notice" role="status">
        Confirming your address…
      </p>
    );
  }
  return (
    <div className="mkt-auth-form-stack">
      <Problem>{state.error}</Problem>
      {state.email ? (
        <p className="mkt-auth-notice" role="status">
          Thank you. <strong>{state.email}</strong> is confirmed.
        </p>
      ) : null}
      <button type="button" className="mkt-auth-btn-primary" onClick={onContinue}>
        Continue to UScorly
      </button>
    </div>
  );
}
