import { useEffect, useState } from "react";
import { MailCheck, X } from "lucide-react";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { authService, USER_CHANGED_EVENT } from "@/shared/services/auth.service";

const HIDDEN_KEY = "uscorly:confirm-email-hidden";

/** A strip above the page while the user's e-mail address is not confirmed. Nothing is blocked. */
export function ConfirmEmailReminder() {
  const [email, setEmail] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);

  const load = () =>
    authService
      .loadUnconfirmedEmail()
      .then(setEmail)
      .catch(() => undefined);

  useEffect(() => {
    setHidden(sessionStorage.getItem(HIDDEN_KEY) === "1");
    const user = authService.getCurrentUser();
    if (user?.emailConfirmSentAt && !user.emailVerifiedAt) void load();
    // A new address has to be confirmed too.
    const changed = () => {
      setMessage("");
      void load();
    };
    window.addEventListener(USER_CHANGED_EVENT, changed);
    return () => window.removeEventListener(USER_CHANGED_EVENT, changed);
  }, []);

  useAutoRefresh(load, { every: 60_000, enabled: email !== null });

  if (!email || hidden) return null;

  const resend = async () => {
    setBusy(true);
    try {
      await authService.resendConfirmation();
      setMessage(`Sent to ${email}. Look in your spam folder too.`);
    } catch (err) {
      setMessage(getApiErrorMessage(err, "The email couldn't be sent. Please try again later."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="status"
      data-testid="confirm-email-reminder"
      className="flex shrink-0 items-center gap-3 border-b border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-4 py-2 text-sm text-[color:var(--app-text)]"
    >
      <MailCheck className="hidden h-4 w-4 shrink-0 text-primary sm:block" aria-hidden />
      <p className="min-w-0 flex-1 break-words">
        {message || (
          <>
            Please confirm your email address. We sent a link to <strong className="break-all">{email}</strong>.
          </>
        )}
      </p>
      <button
        type="button"
        onClick={resend}
        disabled={busy}
        className="shrink-0 font-semibold text-primary hover:underline disabled:opacity-60"
      >
        {busy ? "Sending…" : "Send again"}
      </button>
      <button
        type="button"
        aria-label="Hide this reminder"
        onClick={() => {
          sessionStorage.setItem(HIDDEN_KEY, "1");
          setHidden(true);
        }}
        className="shrink-0 rounded p-1 opacity-70 hover:opacity-100"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
