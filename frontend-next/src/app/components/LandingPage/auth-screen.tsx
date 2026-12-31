"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { BrandLogo } from "@/shared/components/BrandLogo";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { authService } from "@/shared/services/auth.service";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { useRouter } from "next/router";
import { routeAfterLogin } from "@/lib/auth/post-login-route";
import { PASSWORD_HINT, passwordProblem } from "@/app/utils/password-rule";
import { ConfirmEmail, ForgotPasswordForm, ResetPasswordForm } from "./auth-recovery";

export type AuthModalView = "login" | "signup" | "forgot" | "reset" | "confirm";

const HEADINGS: Record<AuthModalView, [title: string, lead: string]> = {
  login: ["Welcome back", "Sign in to continue your question bank and progress."],
  signup: ["Create your account", "Start preparing with full explanations for every answer option."],
  forgot: ["Forgot your password?", "Enter your email and we'll send you a link to choose a new one."],
  reset: ["Choose a new password", "You'll use it the next time you sign in, on every device."],
  confirm: ["Confirm your email", "So you can always get back into your account."],
};

const isDev = process.env.NODE_ENV === "development";

export interface AuthScreenProps {
  initialView: AuthModalView;
  pendingPackageId?: string | null;
  onNavigateMode?: (view: AuthModalView) => void;
}

export function AuthScreen({
  initialView,
  pendingPackageId,
  onNavigateMode,
}: AuthScreenProps) {
  const router = useRouter();
  const [view, setView] = useState<AuthModalView>(initialView);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [canEmailLinks, setCanEmailLinks] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    authService
      .canEmailLinks()
      .then(setCanEmailLinks)
      .catch(() => undefined);
  }, []);

  const goToView = (v: AuthModalView) => {
    setView(v);
    setError("");
    setNotice("");
    onNavigateMode?.(v);
  };

  const afterAuthSuccess = () => {
    if (pendingPackageId) {
      router.replace(`/checkout?planId=${encodeURIComponent(pendingPackageId)}`);
      return;
    }
    const user = authService.getCurrentUser() as { roles?: string[] } | null;
    router.replace(routeAfterLogin(user?.roles));
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const result = await authService.login(email, password);
      if (pendingPackageId) {
        router.replace(`/checkout?planId=${encodeURIComponent(pendingPackageId)}`);
        return;
      }
      const roles = (result?.user as { roles?: string[] })?.roles;
      router.replace(routeAfterLogin(roles));
    } catch (err) {
      setError(getApiErrorMessage(err, "Sign-in failed. Check your details and try again."));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!firstName.trim() || !lastName.trim()) {
      setError("Please enter your first and last name.");
      return;
    }
    const problem = passwordProblem(password);
    if (problem) {
      setError(problem);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      await authService.registerAndSignIn({
        email: email.trim(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      });
      afterAuthSuccess();
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not create your account. Please try again."));
    } finally {
      setIsLoading(false);
    }
  };

  const fillTestCredentials = () => {
    setEmail("admin@clinicallab.test");
    setPassword("password123");
    setError("");
  };

  const isSignup = view === "signup";
  const showTabs = isSignup || view === "login";
  const inputClass = "mkt-auth-input w-full !shadow-none disabled:opacity-50";

  return (
    <div className="mkt-auth-layout">
      <div className="mkt-auth-bg" aria-hidden />

      <div className={cn("mkt-auth-card", isSignup && "mkt-auth-card--signup")}>
        <div className="mkt-auth-card-header">
          <Link href="/landing-page" className="mkt-auth-brand">
            <BrandLogo size={52} />
          </Link>

          <h1 className="mkt-auth-card-title">
            {HEADINGS[view][0]}
          </h1>
          <p className="mkt-auth-card-lead">
            {HEADINGS[view][1]}
          </p>
        </div>

        {showTabs && (
          <div className="mkt-auth-tabs" role="tablist" aria-label="Sign in or create account">
            <button
              type="button"
              role="tab"
              aria-selected={!isSignup}
              className={cn("mkt-auth-tab", !isSignup && "mkt-auth-tab--active")}
              onClick={() => goToView("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignup}
              className={cn("mkt-auth-tab", isSignup && "mkt-auth-tab--active")}
              onClick={() => goToView("signup")}
            >
              Create account
            </button>
          </div>
        )}

        {notice && !error && (
          <p className="mkt-auth-notice" role="status">
            {notice}
          </p>
        )}

        {error && (
          <div className="mkt-auth-alert" role="alert">
            {error}
          </div>
        )}

        {view === "forgot" ? (
          <ForgotPasswordForm email={email} onEmail={setEmail} />
        ) : view === "reset" ? (
          <ResetPasswordForm
            onDone={(address) => {
              setEmail(address);
              setPassword("");
              goToView("login");
              setNotice("Your password is changed. Sign in with the new one.");
            }}
            onNewLink={() => goToView("forgot")}
          />
        ) : view === "confirm" ? (
          <ConfirmEmail
            onContinue={() => (authService.isAuthenticated() ? void router.replace("/") : goToView("login"))}
          />
        ) : isSignup ? (
          <form onSubmit={handleSignupSubmit} className="mkt-auth-form-stack">
            <div className="mkt-auth-name-row">
              <div className="mkt-auth-field">
                <Label htmlFor="auth-first-name" className="mkt-auth-label">
                  First name
                </Label>
                <Input
                  id="auth-first-name"
                  name="given-name"
                  autoComplete="given-name"
                  placeholder="Jane"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                  disabled={isLoading}
                  className={inputClass}
                />
              </div>
              <div className="mkt-auth-field">
                <Label htmlFor="auth-last-name" className="mkt-auth-label">
                  Last name
                </Label>
                <Input
                  id="auth-last-name"
                  name="family-name"
                  autoComplete="family-name"
                  placeholder="Doe"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                  disabled={isLoading}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="mkt-auth-field">
              <Label htmlFor="auth-signup-email" className="mkt-auth-label">
                Email
              </Label>
              <Input
                id="auth-signup-email"
                type="email"
                name="email"
                autoComplete="email"
                placeholder="you@school.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading}
                className={inputClass}
              />
            </div>

            <div className="mkt-auth-field">
              <Label htmlFor="auth-phone" className="mkt-auth-label">
                Phone <span className="mkt-auth-label-optional">(optional)</span>
              </Label>
              <Input
                id="auth-phone"
                type="tel"
                name="phone"
                autoComplete="tel"
                placeholder="+1 (555) 000-0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={isLoading}
                className={inputClass}
              />
            </div>

            <div className="mkt-auth-field">
              <Label htmlFor="auth-signup-password" className="mkt-auth-label">
                Password
              </Label>
              <div className="relative">
                <Input
                  id="auth-signup-password"
                  name="new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Create a password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={isLoading}
                  className={cn(inputClass, "!pr-10")}
                />
                <button
                  type="button"
                  className="mkt-auth-input-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isLoading}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </button>
              </div>
              <p className="mkt-auth-hint">{PASSWORD_HINT}</p>
            </div>

            <div className="mkt-auth-field">
              <Label htmlFor="auth-confirm-password" className="mkt-auth-label">
                Confirm password
              </Label>
              <Input
                id="auth-confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={isLoading}
                className={inputClass}
              />
            </div>

            <button type="submit" disabled={isLoading} className="mkt-auth-btn-primary">
              {isLoading ? "Creating account…" : "Create account"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLoginSubmit} className="mkt-auth-form-stack">
            <div className="mkt-auth-field">
              <Label htmlFor="auth-email" className="mkt-auth-label">
                Email
              </Label>
              <Input
                id="auth-email"
                type="email"
                name="email"
                autoComplete="email"
                placeholder="you@school.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading}
                className={inputClass}
              />
            </div>

            <div className="mkt-auth-field">
              <Label htmlFor="auth-password" className="mkt-auth-label">
                Password
              </Label>
              <div className="relative">
                <Input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={isLoading}
                  className={cn(inputClass, "!pr-10")}
                />
                <button
                  type="button"
                  className="mkt-auth-input-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isLoading}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </button>
              </div>
              {canEmailLinks && (
                <button type="button" className="mkt-auth-link mkt-auth-forgot" onClick={() => goToView("forgot")}>
                  Forgot password?
                </button>
              )}
            </div>

            <button type="submit" disabled={isLoading} className="mkt-auth-btn-primary">
              {isLoading ? "Signing in…" : "Sign in"}
            </button>
          </form>
        )}

        <p className="mkt-auth-switch">
          {!showTabs ? (
            <button type="button" className="mkt-auth-link" onClick={() => goToView("login")}>
              Back to sign in
            </button>
          ) : isSignup ? (
            <>
              Already have an account?{" "}
              <button type="button" className="mkt-auth-link" onClick={() => goToView("login")}>
                Sign in
              </button>
            </>
          ) : (
            <>
              New to UScorly?{" "}
              <button type="button" className="mkt-auth-link" onClick={() => goToView("signup")}>
                Create an account
              </button>
            </>
          )}
        </p>

        {isDev && view === "login" && (
          <div className="mkt-auth-dev">
            <button
              type="button"
              onClick={fillTestCredentials}
              disabled={isLoading}
              className="mkt-auth-btn-secondary"
            >
              Fill demo credentials
            </button>
          </div>
        )}

        <p className="mkt-auth-fine-print">
          Your data is encrypted in transit and at rest. Never share your password with anyone.
        </p>
      </div>
    </div>
  );
}
