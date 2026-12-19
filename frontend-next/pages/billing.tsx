import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { MenuSystem, authService } from "../src/shared";
import { appContentRegistry } from "../src/app/config/content.registry";
import BillingPage from "../src/app/components/Billing/BillingPage";

export default function Billing() {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      router.replace("/");
      return;
    }
    setAuthReady(true);
  }, [router]);

  // Render inside the app shell (sidebar + top bar) like every other signed-in page.
  const customContent = useMemo(() => ({ "/billing": () => <BillingPage /> }), []);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100 dark:bg-gray-950">
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-b-2 border-primary-600" />
          <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>Billing - MedPrepAI</title>
        <meta name="description" content="Manage your subscription, payment method, and invoices" />
      </Head>
      <MenuSystem contentRegistry={appContentRegistry} applicationTitle="MedPrepAI" customContent={customContent} />
    </>
  );
}
