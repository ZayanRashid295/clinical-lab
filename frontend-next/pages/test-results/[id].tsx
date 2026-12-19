import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { MenuSystem, authService } from "../../src/shared";
import { appContentRegistry } from "../../src/app/config/content.registry";
import TestResultsPage from "../../src/app/components/test-results/TestResultsPage";

export default function TestResults() {
  const router = useRouter();
  const raw = router.query.id;
  const id = typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] : "";
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      router.replace("/");
      return;
    }
    setAuthReady(true);
  }, [router]);

  // Render inside the app shell (sidebar + top bar), like Previous Tests.
  const customContent = useMemo(() => {
    if (!id) return {};
    return { [`/test-results/${id}`]: () => <TestResultsPage /> };
  }, [id]);

  if (!router.isReady || !authReady || !id) {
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
        <title>Test Results - MedPrepAI</title>
        <meta name="description" content="View your test results" />
      </Head>
      <MenuSystem contentRegistry={appContentRegistry} applicationTitle="MedPrepAI" customContent={customContent} />
    </>
  );
}
