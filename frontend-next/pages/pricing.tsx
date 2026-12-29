import React, { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { BrandLogo } from "@/shared/components/BrandLogo";
import { MenuSystem, authService } from "../src/shared";
import { appContentRegistry } from "../src/app/config/content.registry";
import PricingPage from "../src/app/components/Billing/PricingPage";

/** Plans: inside the app with its menu for users, on its own for visitors. */
export default function Pricing() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => setSignedIn(authService.isAuthenticated()), []);
  const customContent = useMemo(() => ({ "/pricing": () => <PricingPage /> }), []);

  return (
    <>
      <Head>
        <title>Plans - UScorly</title>
      </Head>
      {signedIn && (
        <MenuSystem
          contentRegistry={appContentRegistry}
          applicationTitle="UScorly"
          customContent={customContent}
        />
      )}
      {signedIn === false && (
        <div className="min-h-screen bg-[color:var(--app-bg)] text-[color:var(--app-text)]">
          <header className="flex items-center justify-between border-b border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-4 py-3 sm:px-6 lg:px-8">
            <Link href="/">
              <BrandLogo size={40} />
            </Link>
            <Link href="/auth" className="text-sm font-medium underline-offset-2 hover:underline">
              Sign in
            </Link>
          </header>
          <PricingPage />
        </div>
      )}
    </>
  );
}
