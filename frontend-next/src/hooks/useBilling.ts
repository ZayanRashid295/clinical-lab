import { useCallback, useEffect, useState } from "react";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { billingService, BillingSummary, BillingPlan } from "@/app/services/billing/billing.service";

/** `enabled` is false for visitors, who have no subscription to load. */
export function useBilling(enabled = true) {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await billingService.getMyBilling();
      setSummary(data);
    } catch (e: unknown) {
      setError(getApiErrorMessage(e, "Please try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) void refresh();
  }, [refresh, enabled]);

  return { summary, loading, error, refresh };
}

export function useBillingPlans(publicOnly = true) {
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPlans(
        publicOnly ? await billingService.getPublicPlans() : await billingService.getAdminPlans()
      );
    } catch (e: unknown) {
      setError(getApiErrorMessage(e, "Please try again."));
    } finally {
      setLoading(false);
    }
  }, [publicOnly]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { plans, loading, error, reload };
}
